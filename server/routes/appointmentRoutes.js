import express from 'express';
import { run, query, getOne } from '../db/database.js';
import { authenticate } from '../middleware/auth.js';
import { generatePreVisitSummary, generatePostVisitSummary } from '../services/llmService.js';
import { sendEmailNotification } from '../services/notificationService.js';
import { createCalendarEvent, deleteCalendarEvent } from '../services/gcalService.js';

const router = express.Router();

// 1. Create Appointment (Patient)
router.post('/', authenticate, async (req, res) => {
  try {
    const { doctorId, appointmentDate, startTime, endTime, symptoms } = req.body;
    const patientId = req.user.id;

    if (!doctorId || !appointmentDate || !startTime || !endTime || !symptoms) {
      return res.status(400).json({ error: 'All fields (doctorId, appointmentDate, startTime, endTime, symptoms) are required.' });
    }

    // A. Check if Doctor is on leave on this date
    const leave = await getOne(
      `SELECT reason FROM doctor_leaves WHERE doctor_id = ? AND leave_date = ?`,
      [doctorId, appointmentDate]
    );
    if (leave) {
      return res.status(400).json({ error: `Doctor is on leave on ${appointmentDate} (${leave.reason}). Please select another date.` });
    }

    // B. Check for existing active booking
    const existing = await getOne(
      `SELECT id FROM appointments 
       WHERE doctor_id = ? AND appointment_date = ? AND start_time = ? 
       AND status NOT IN ('CANCELLED', 'CANCELLED_DUE_TO_LEAVE')`,
      [doctorId, appointmentDate, startTime]
    );
    if (existing) {
      return res.status(409).json({ error: 'DOUBLE_BOOKING_PREVENTED: This time slot was just booked by another patient. Please choose another slot.' });
    }

    // C. Check hold status
    const hold = await getOne(
      `SELECT patient_id FROM slot_holds 
       WHERE doctor_id = ? AND slot_date = ? AND start_time = ? AND expires_at > CURRENT_TIMESTAMP`,
      [doctorId, appointmentDate, startTime]
    );
    if (hold && hold.patient_id !== patientId) {
      return res.status(409).json({ error: 'SLOT_HELD_BY_OTHER: This slot is currently reserved by another user filling symptoms. Please try another slot.' });
    }

    // D. Create Appointment Record (Atomic Unique Constraint on doctor_id, appointment_date, start_time)
    let apptResult;
    try {
      apptResult = await run(
        `INSERT INTO appointments (patient_id, doctor_id, appointment_date, start_time, end_time, status, symptoms)
         VALUES (?, ?, ?, ?, ?, 'BOOKED', ?)`,
        [patientId, doctorId, appointmentDate, startTime, endTime, symptoms]
      );
    } catch (dbErr) {
      if (dbErr.message.includes('UNIQUE')) {
        return res.status(409).json({ error: 'DOUBLE_BOOKING_PREVENTED: Concurrent booking attempt detected. The slot has already been taken.' });
      }
      throw dbErr;
    }

    const appointmentId = apptResult.lastID;

    // E. Clear any slot hold by this patient
    await run(
      `DELETE FROM slot_holds WHERE patient_id = ? AND doctor_id = ? AND slot_date = ?`,
      [patientId, doctorId, appointmentDate]
    );

    // F. Fetch Patient & Doctor details for notifications & GCal
    const patient = await getOne(`SELECT name, email FROM users WHERE id = ?`, [patientId]);
    const doctor = await getOne(`SELECT name, email FROM users WHERE id = ?`, [doctorId]);

    // G. Generate Pre-Visit AI Summary (Graceful handling)
    let preVisitData;
    try {
      preVisitData = await generatePreVisitSummary(symptoms);
      await run(
        `INSERT INTO pre_visit_summaries (appointment_id, urgency_level, chief_complaint, suggested_questions_json, raw_llm_response)
         VALUES (?, ?, ?, ?, ?)`,
        [
          appointmentId,
          preVisitData.urgency_level,
          preVisitData.chief_complaint,
          JSON.stringify(preVisitData.suggested_questions),
          preVisitData.raw_llm_response || 'Generated'
        ]
      );
    } catch (aiErr) {
      console.warn('Pre-visit AI Summary generation issue:', aiErr.message);
    }

    // H. Create Google Calendar Event
    let gcalResult = { eventId: null };
    try {
      gcalResult = await createCalendarEvent({
        doctorName: doctor.name,
        patientName: patient.name,
        patientEmail: patient.email,
        dateStr: appointmentDate,
        startTime,
        endTime,
        symptoms
      });
      if (gcalResult.eventId) {
        await run(`UPDATE appointments SET gcal_event_id = ? WHERE id = ?`, [gcalResult.eventId, appointmentId]);
      }
    } catch (gcalErr) {
      console.warn('GCal sync issue:', gcalErr.message);
    }

    // I. Send Confirmation Emails
    const emailContent = `
      Hi ${patient.name},

      Your appointment with <strong>${doctor.name}</strong> is CONFIRMED.

      <strong>Date:</strong> ${appointmentDate}<br/>
      <strong>Time:</strong> ${startTime} - ${endTime}<br/>
      <strong>AI Pre-visit Urgency:</strong> <span style="color: ${preVisitData?.urgency_level === 'High' ? '#ef4444' : preVisitData?.urgency_level === 'Medium' ? '#f59e0b' : '#10b981'}; font-weight: bold;">${preVisitData?.urgency_level || 'Normal'}</span><br/>
      <strong>Chief Complaint:</strong> ${preVisitData?.chief_complaint || symptoms}<br/>

      A Google Calendar invite has been scheduled for your visit.
    `;

    await sendEmailNotification({
      userId: patientId,
      eventType: 'BOOKING_CONFIRMATION',
      recipientEmail: patient.email,
      subject: `Appointment Confirmed with ${doctor.name} on ${appointmentDate}`,
      body: emailContent
    });

    // Notify doctor as well
    await sendEmailNotification({
      userId: doctorId,
      eventType: 'BOOKING_CONFIRMATION',
      recipientEmail: doctor.email,
      subject: `New Patient Appointment: ${patient.name} on ${appointmentDate} at ${startTime}`,
      body: `New booking received from ${patient.name} (${patient.email}).\nSymptoms: ${symptoms}\nUrgency: ${preVisitData?.urgency_level || 'Normal'}`
    });

    res.status(201).json({
      message: 'Appointment booked successfully.',
      appointmentId,
      preVisitSummary: preVisitData,
      gcalEventId: gcalResult.eventId
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 2. Get Appointments for current logged in user (Patient or Doctor)
router.get('/', authenticate, async (req, res) => {
  try {
    const { role, id } = req.user;
    let sql = '';
    let params = [];

    if (role === 'PATIENT') {
      sql = `
        SELECT a.*, d.name as doctor_name, d.email as doctor_email, dp.specialization,
               pvs.urgency_level, pvs.chief_complaint, pvs.suggested_questions_json,
               post.clinical_notes, post.prescription_text, post.patient_summary, post.medication_schedule_json, post.follow_up_steps_json
        FROM appointments a
        JOIN users d ON a.doctor_id = d.id
        LEFT JOIN doctor_profiles dp ON d.id = dp.user_id
        LEFT JOIN pre_visit_summaries pvs ON a.id = pvs.appointment_id
        LEFT JOIN post_visit_summaries post ON a.id = post.appointment_id
        WHERE a.patient_id = ?
        ORDER BY a.appointment_date DESC, a.start_time DESC
      `;
      params = [id];
    } else if (role === 'DOCTOR') {
      sql = `
        SELECT a.*, p.name as patient_name, p.email as patient_email, p.phone as patient_phone,
               pvs.urgency_level, pvs.chief_complaint, pvs.suggested_questions_json,
               post.clinical_notes, post.prescription_text, post.patient_summary, post.medication_schedule_json, post.follow_up_steps_json
        FROM appointments a
        JOIN users p ON a.patient_id = p.id
        LEFT JOIN pre_visit_summaries pvs ON a.id = pvs.appointment_id
        LEFT JOIN post_visit_summaries post ON a.id = post.appointment_id
        WHERE a.doctor_id = ?
        ORDER BY a.appointment_date ASC, a.start_time ASC
      `;
      params = [id];
    } else { // ADMIN
      sql = `
        SELECT a.*, p.name as patient_name, d.name as doctor_name, dp.specialization,
               pvs.urgency_level, pvs.chief_complaint, post.patient_summary
        FROM appointments a
        JOIN users p ON a.patient_id = p.id
        JOIN users d ON a.doctor_id = d.id
        LEFT JOIN doctor_profiles dp ON d.id = dp.user_id
        LEFT JOIN pre_visit_summaries pvs ON a.id = pvs.appointment_id
        LEFT JOIN post_visit_summaries post ON a.id = post.appointment_id
        ORDER BY a.appointment_date DESC, a.start_time DESC
      `;
    }

    const appointments = await query(sql, params);

    // Parse JSON fields safely
    const formatted = appointments.map(appt => {
      return {
        ...appt,
        suggested_questions: appt.suggested_questions_json ? JSON.parse(appt.suggested_questions_json) : [],
        medication_schedule: appt.medication_schedule_json ? JSON.parse(appt.medication_schedule_json) : [],
        follow_up_steps: appt.follow_up_steps_json ? JSON.parse(appt.follow_up_steps_json) : []
      };
    });

    res.json({ appointments: formatted });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 3. Submit Post-Visit Consultation Notes & Prescription (Doctor)
router.post('/:id/complete', authenticate, async (req, res) => {
  try {
    const { clinicalNotes, prescriptionText } = req.body;
    const appointmentId = parseInt(req.params.id);

    if (!clinicalNotes) {
      return res.status(400).json({ error: 'Clinical notes are required.' });
    }

    const appt = await getOne(`SELECT * FROM appointments WHERE id = ?`, [appointmentId]);
    if (!appt) {
      return res.status(404).json({ error: 'Appointment not found.' });
    }

    if (req.user.role !== 'DOCTOR' && req.user.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Forbidden. Only doctors can submit post-visit consultation notes.' });
    }

    // A. Generate Post-Visit AI Summary
    const postVisitData = await generatePostVisitSummary(clinicalNotes, prescriptionText || '');

    // B. Save to post_visit_summaries table
    await run(
      `INSERT OR REPLACE INTO post_visit_summaries 
       (appointment_id, clinical_notes, prescription_text, patient_summary, medication_schedule_json, follow_up_steps_json)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        appointmentId,
        clinicalNotes,
        prescriptionText || '',
        postVisitData.patient_summary,
        JSON.stringify(postVisitData.medication_schedule),
        JSON.stringify(postVisitData.follow_up_steps)
      ]
    );

    // C. Update appointment status to COMPLETED
    await run(`UPDATE appointments SET status = 'COMPLETED' WHERE id = ?`, [appointmentId]);

    // D. Schedule Medication Reminders
    if (postVisitData.medication_schedule && Array.isArray(postVisitData.medication_schedule)) {
      for (const item of postVisitData.medication_schedule) {
        const reminderTime = item.time || '09:00';
        const today = new Date().toISOString().split('T')[0];
        const nextRun = `${today} ${reminderTime}:00`;

        await run(
          `INSERT INTO medication_reminders (appointment_id, patient_id, medication_name, dosage, reminder_time, frequency, status, next_run_at)
           VALUES (?, ?, ?, ?, ?, 'DAILY', 'PENDING', ?)`,
          [appointmentId, appt.patient_id, item.med || 'Medication', item.dosage || '1 dose', reminderTime, nextRun]
        );
      }
    }

    // E. Email Patient the AI Post-Visit Summary & Care Plan
    const patient = await getOne(`SELECT name, email FROM users WHERE id = ?`, [appt.patient_id]);
    const doctor = await getOne(`SELECT name FROM users WHERE id = ?`, [appt.doctor_id]);

    const medScheduleHTML = postVisitData.medication_schedule.map(m =>
      `<li><strong>${m.med}</strong> (${m.dosage}) at <strong>${m.time}</strong> - ${m.instruction}</li>`
    ).join('');

    const followUpHTML = postVisitData.follow_up_steps.map(s => `<li>${s}</li>`).join('');

    const emailBody = `
      Dear ${patient.name},

      Thank you for visiting <strong>${doctor.name}</strong> today. Below is your post-visit summary and personalized care plan:

      <h3>Summary of Visit</h3>
      <p>${postVisitData.patient_summary}</p>

      <h3>Medication Schedule</h3>
      <ul>${medScheduleHTML || '<li>No oral medications prescribed.</li>'}</ul>

      <h3>Follow-Up Steps</h3>
      <ul>${followUpHTML}</ul>

      You can view your complete visit records and prescription anytime in your CareSync AI Patient Portal.
    `;

    await sendEmailNotification({
      userId: appt.patient_id,
      eventType: 'REMINDER',
      recipientEmail: patient.email,
      subject: `Post-Visit Summary & Care Plan from ${doctor.name}`,
      body: emailBody
    });

    res.json({
      message: 'Post-visit consultation notes submitted successfully.',
      postVisitSummary: postVisitData
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 4. Cancel Appointment
router.post('/:id/cancel', authenticate, async (req, res) => {
  try {
    const { reason } = req.body;
    const appointmentId = parseInt(req.params.id);

    const appt = await getOne(`SELECT * FROM appointments WHERE id = ?`, [appointmentId]);
    if (!appt) {
      return res.status(404).json({ error: 'Appointment not found.' });
    }

    // Auth check: Patient, Doctor, or Admin can cancel
    if (req.user.role === 'PATIENT' && appt.patient_id !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden.' });
    }

    await run(`UPDATE appointments SET status = 'CANCELLED' WHERE id = ?`, [appointmentId]);

    if (appt.gcal_event_id) {
      await deleteCalendarEvent(appt.gcal_event_id);
    }

    const patient = await getOne(`SELECT name, email FROM users WHERE id = ?`, [appt.patient_id]);
    const doctor = await getOne(`SELECT name, email FROM users WHERE id = ?`, [appt.doctor_id]);

    const cancelBody = `Your appointment on ${appt.appointment_date} at ${appt.start_time} has been cancelled.\nReason: ${reason || 'Requested by user.'}`;

    await sendEmailNotification({
      userId: appt.patient_id,
      eventType: 'LEAVE_CANCELLATION',
      recipientEmail: patient.email,
      subject: `Appointment Cancelled: ${appt.appointment_date}`,
      body: cancelBody
    });

    res.json({ message: 'Appointment cancelled successfully.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
