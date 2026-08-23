import express from 'express';
import { query, getOne, run } from '../db/database.js';
import { authenticate, authorize } from '../middleware/auth.js';

const router = express.Router();

// List all active doctors (Public / Patient)
router.get('/', async (req, res) => {
  try {
    const { specialization, search } = req.query;
    let sql = `
      SELECT u.id, u.name, u.email, u.phone, dp.specialization, dp.bio, dp.working_start, dp.working_end, dp.slot_duration_mins, dp.break_start, dp.break_end, dp.days_of_week
      FROM users u
      JOIN doctor_profiles dp ON u.id = dp.user_id
      WHERE u.role = 'DOCTOR'
    `;
    const params = [];

    if (specialization) {
      sql += ` AND dp.specialization LIKE ?`;
      params.push(`%${specialization}%`);
    }

    if (search) {
      sql += ` AND (u.name LIKE ? OR dp.specialization LIKE ?)`;
      params.push(`%${search}%`, `%${search}%`);
    }

    sql += ` ORDER BY u.name ASC`;
    const doctors = await query(sql, params);
    res.json({ doctors });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get unique specializations list
router.get('/specializations', async (req, res) => {
  try {
    const rows = await query(`SELECT DISTINCT specialization FROM doctor_profiles ORDER BY specialization ASC`);
    res.json({ specializations: rows.map(r => r.specialization) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get doctor by ID
router.get('/:id', async (req, res) => {
  try {
    const doctor = await getOne(`
      SELECT u.id, u.name, u.email, u.phone, dp.specialization, dp.bio, dp.working_start, dp.working_end, dp.slot_duration_mins, dp.break_start, dp.break_end, dp.days_of_week
      FROM users u
      JOIN doctor_profiles dp ON u.id = dp.user_id
      WHERE u.id = ? AND u.role = 'DOCTOR'
    `, [req.params.id]);

    if (!doctor) {
      return res.status(404).json({ error: 'Doctor not found.' });
    }

    const leaves = await query(
      `SELECT leave_date, reason FROM doctor_leaves WHERE doctor_id = ? ORDER BY leave_date ASC`,
      [req.params.id]
    );

    res.json({ doctor, leaves });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update Doctor Working Hours / Profile (Admin or Doctor self)
router.put('/:id', authenticate, async (req, res) => {
  try {
    if (req.user.role !== 'ADMIN' && req.user.id !== parseInt(req.params.id)) {
      return res.status(403).json({ error: 'Forbidden. Cannot edit another doctor profile.' });
    }

    const { specialization, bio, working_start, working_end, slot_duration_mins, break_start, break_end, days_of_week } = req.body;

    await run(`
      UPDATE doctor_profiles
      SET specialization = COALESCE(?, specialization),
          bio = COALESCE(?, bio),
          working_start = COALESCE(?, working_start),
          working_end = COALESCE(?, working_end),
          slot_duration_mins = COALESCE(?, slot_duration_mins),
          break_start = COALESCE(?, break_start),
          break_end = COALESCE(?, break_end),
          days_of_week = COALESCE(?, days_of_week)
      WHERE user_id = ?
    `, [specialization, bio, working_start, working_end, slot_duration_mins, break_start, break_end, days_of_week, req.params.id]);

    res.json({ message: 'Doctor profile updated successfully.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
