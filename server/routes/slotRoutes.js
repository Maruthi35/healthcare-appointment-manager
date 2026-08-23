import express from 'express';
import { getAvailableSlots, holdSlot } from '../services/slotService.js';
import { authenticate } from '../middleware/auth.js';
import { run } from '../db/database.js';

const router = express.Router();

// Get available slots for a doctor on a given date
router.get('/', async (req, res) => {
  try {
    const { doctorId, date, patientId } = req.query;
    if (!doctorId || !date) {
      return res.status(400).json({ error: 'doctorId and date query parameters are required.' });
    }

    const currentPatient = patientId ? parseInt(patientId) : (req.user ? req.user.id : null);
    const result = await getAvailableSlots(parseInt(doctorId), date, currentPatient);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Hold a slot temporarily (5 minutes TTL lock)
router.post('/hold', authenticate, async (req, res) => {
  try {
    const { doctorId, date, startTime, endTime } = req.body;
    if (!doctorId || !date || !startTime || !endTime) {
      return res.status(400).json({ error: 'doctorId, date, startTime, and endTime are required.' });
    }

    const holdResult = await holdSlot(
      parseInt(doctorId),
      date,
      startTime,
      endTime,
      req.user.id
    );

    res.json({
      message: 'Slot held successfully for 5 minutes.',
      hold: holdResult
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Release a slot hold
router.post('/release', authenticate, async (req, res) => {
  try {
    const { doctorId, date, startTime } = req.body;
    await run(
      `DELETE FROM slot_holds WHERE patient_id = ? AND doctor_id = ? AND slot_date = ? AND start_time = ?`,
      [req.user.id, doctorId, date, startTime]
    );
    res.json({ message: 'Slot hold released.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
