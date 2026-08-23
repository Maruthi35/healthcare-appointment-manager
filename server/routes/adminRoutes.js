import express from 'express';
import bcrypt from 'bcryptjs';
import { query, getOne, run } from '../db/database.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { recordDoctorLeaveAndNotify } from '../services/leaveService.js';

const router = express.Router();

// Middleware: All routes require ADMIN role
router.use(authenticate, authorize(['ADMIN']));

// 1. Create New Doctor Profile
router.post('/doctors', async (req, res) => {
  try {
    const { name, email, password, phone, specialization, bio, working_start, working_end, slot_duration_mins, break_start, break_end, days_of_week } = req.body;

    if (!name || !email || !password || !specialization) {
      return res.status(400).json({ error: 'Name, email, password, and specialization are required.' });
    }

    const existing = await getOne(`SELECT id FROM users WHERE email = ?`, [email]);
    if (existing) {
      return res.status(400).json({ error: 'User with this email already exists.' });
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    const userRes = await run(
      `INSERT INTO users (name, email, password_hash, role, phone) VALUES (?, ?, ?, 'DOCTOR', ?)`,
      [name, email, passwordHash, phone || '']
    );
    const doctorId = userRes.lastID;

    await run(
      `INSERT INTO doctor_profiles (user_id, specialization, bio, working_start, working_end, slot_duration_mins, break_start, break_end, days_of_week)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        doctorId,
        specialization,
        bio || '',
        working_start || '09:00',
        working_end || '17:00',
        slot_duration_mins || 30,
        break_start || '13:00',
        break_end || '14:00',
        days_of_week || '1,2,3,4,5'
      ]
    );

    res.status(201).json({ message: 'Doctor created successfully.', doctorId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 2. Mark Doctor On Leave (Triggers Conflict Detection & Automatic Patient Notifications)
router.post('/doctors/:id/leave', async (req, res) => {
  try {
    const doctorId = parseInt(req.params.id);
    const { leaveDate, reason } = req.body;

    if (!leaveDate) {
      return res.status(400).json({ error: 'leaveDate is required.' });
    }

    const result = await recordDoctorLeaveAndNotify({
      doctorId,
      leaveDate,
      reason
    });

    res.json({
      message: `Doctor leave recorded for ${leaveDate}. ${result.affectedCount} patient booking(s) cancelled and notified automatically.`,
      result
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// 3. Remove Doctor Leave
router.delete('/doctors/:id/leave', async (req, res) => {
  try {
    const doctorId = parseInt(req.params.id);
    const { leaveDate } = req.body;

    await run(`DELETE FROM doctor_leaves WHERE doctor_id = ? AND leave_date = ?`, [doctorId, leaveDate]);
    res.json({ message: `Doctor leave removed for ${leaveDate}.` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 4. View System Notifications Audit Log (Emails & Retries)
router.get('/notifications', async (req, res) => {
  try {
    const notifications = await query(`
      SELECT n.*, u.name as user_name
      FROM notifications n
      LEFT JOIN users u ON n.user_id = u.id
      ORDER BY n.created_at DESC
      LIMIT 100
    `);
    res.json({ notifications });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 5. System Analytics Dashboard Summary
router.get('/stats', async (req, res) => {
  try {
    const totalDoctors = await getOne(`SELECT COUNT(*) as count FROM users WHERE role = 'DOCTOR'`);
    const totalPatients = await getOne(`SELECT COUNT(*) as count FROM users WHERE role = 'PATIENT'`);
    const totalAppointments = await getOne(`SELECT COUNT(*) as count FROM appointments`);
    const completedAppointments = await getOne(`SELECT COUNT(*) as count FROM appointments WHERE status = 'COMPLETED'`);
    const cancelledAppointments = await getOne(`SELECT COUNT(*) as count FROM appointments WHERE status LIKE 'CANCELLED%'`);
    const pendingNotifications = await getOne(`SELECT COUNT(*) as count FROM notifications WHERE status = 'PENDING'`);
    const failedNotifications = await getOne(`SELECT COUNT(*) as count FROM notifications WHERE status = 'FAILED'`);

    res.json({
      stats: {
        totalDoctors: totalDoctors.count,
        totalPatients: totalPatients.count,
        totalAppointments: totalAppointments.count,
        completedAppointments: completedAppointments.count,
        cancelledAppointments: cancelledAppointments.count,
        pendingNotifications: pendingNotifications.count,
        failedNotifications: failedNotifications.count
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
