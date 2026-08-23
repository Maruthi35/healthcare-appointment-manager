import { run, query, getOne } from '../db/database.js';
import { sendEmailNotification } from './notificationService.js';
import { deleteCalendarEvent } from './gcalService.js';

/**
 * Record Doctor Leave and automatically process conflict resolution for affected bookings.
 */
export const recordDoctorLeaveAndNotify = async ({ doctorId, leaveDate, reason }) => {
  // 1. Insert leave entry (fails if duplicate doctor_id + leave_date)
  let leaveRes;
  try {
    leaveRes = await run(
      `INSERT INTO doctor_leaves (doctor_id, leave_date, reason) VALUES (?, ?, ?)`,
      [doctorId, leaveDate, reason || 'Medical Leave / Personal Emergency']
    );
  } catch (err) {
    if (err.message.includes('UNIQUE')) {
      throw new Error(`Doctor is already marked on leave for date ${leaveDate}.`);
    }
    throw err;
  }

  // 2. Fetch Doctor details
  const doctor = await getOne(`SELECT name, email FROM users WHERE id = ?`, [doctorId]);

  // 3. Find all affected active bookings on that leave date
  const affectedAppointments = await query(
    `SELECT a.id, a.patient_id, a.start_time, a.end_time, a.gcal_event_id, u.name as patient_name, u.email as patient_email 
     FROM appointments a
     JOIN users u ON a.patient_id = u.id
     WHERE a.doctor_id = ? AND a.appointment_date = ? AND a.status = 'BOOKED'`,
    [doctorId, leaveDate]
  );

  const notificationsSent = [];

  // 4. Cancel affected bookings & notify patients
  for (const appt of affectedAppointments) {
    // Update appointment status to CANCELLED_DUE_TO_LEAVE
    await run(
      `UPDATE appointments SET status = 'CANCELLED_DUE_TO_LEAVE' WHERE id = ?`,
      [appt.id]
    );

    // Delete GCal event if present
    if (appt.gcal_event_id) {
      await deleteCalendarEvent(appt.gcal_event_id);
    }

    // Compose notification email body
    const emailSubject = `URGENT: Your Appointment on ${leaveDate} with ${doctor.name} has been Cancelled (Doctor On Leave)`;
    const emailBody = `
      Dear ${appt.patient_name},

      We regret to inform you that your appointment with <strong>${doctor.name}</strong> scheduled for <strong>${leaveDate} at ${appt.start_time}</strong> has been cancelled due to unexpected doctor leave (${reason || 'Personal Emergency'}).

      We sincerely apologize for any inconvenience caused. 

      <strong>What you can do next:</strong>
      - Log into your CareSync AI Patient Portal to pick a new available time slot or choose another specialist.
      - Our clinic coordinator is available at support@caresync.clinic if you require urgent assistance.

      Warm regards,
      CareSync Health Administration
    `;

    // Send email notification
    const notifResult = await sendEmailNotification({
      userId: appt.patient_id,
      eventType: 'LEAVE_CANCELLATION',
      recipientEmail: appt.patient_email,
      subject: emailSubject,
      body: emailBody,
    });

    notificationsSent.push({
      appointmentId: appt.id,
      patientName: appt.patient_name,
      patientEmail: appt.patient_email,
      notificationStatus: notifResult.status
    });
  }

  return {
    leaveId: leaveRes.lastID,
    doctorId,
    leaveDate,
    affectedCount: affectedAppointments.length,
    notifications: notificationsSent
  };
};
