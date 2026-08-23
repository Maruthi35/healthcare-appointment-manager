import { query, getOne, run } from '../db/database.js';

/**
 * Generate available time slots for a doctor on a specific date.
 * Excludes:
 * 1. Doctor Break Time
 * 2. Days doctor does not work
 * 3. Dates doctor is on leave
 * 4. Already booked appointments (status != 'CANCELLED' & status != 'CANCELLED_DUE_TO_LEAVE')
 * 5. Active, unexpired slot holds by other patients
 */
export const getAvailableSlots = async (doctorId, dateStr, currentPatientId = null) => {
  // 1. Check if doctor is on leave
  const leave = await getOne(
    `SELECT * FROM doctor_leaves WHERE doctor_id = ? AND leave_date = ?`,
    [doctorId, dateStr]
  );
  if (leave) {
    return { isLeave: true, leaveReason: leave.reason, slots: [] };
  }

  // 2. Get Doctor profile
  const profile = await getOne(
    `SELECT * FROM doctor_profiles WHERE user_id = ?`,
    [doctorId]
  );
  if (!profile) {
    throw new Error('Doctor profile not found.');
  }

  // Check day of week (0 = Sunday, 1 = Monday, etc.)
  const targetDate = new Date(dateStr + 'T00:00:00');
  const dayOfWeek = targetDate.getDay(); // 0 to 6
  const activeDays = profile.days_of_week.split(',').map(Number);
  
  // Note: standard JS getDay() is 0 (Sun) - 6 (Sat). If activeDays uses 1-5 (Mon-Fri)
  const mappedDay = dayOfWeek === 0 ? 7 : dayOfWeek;
  if (!activeDays.includes(mappedDay) && !activeDays.includes(dayOfWeek)) {
    return { isWorkingDay: false, slots: [] };
  }

  // 3. Generate master slot list
  const slots = [];
  const startMins = timeToMinutes(profile.working_start);
  const endMins = timeToMinutes(profile.working_end);
  const breakStartMins = timeToMinutes(profile.break_start);
  const breakEndMins = timeToMinutes(profile.break_end);
  const duration = profile.slot_duration_mins || 30;

  for (let current = startMins; current + duration <= endMins; current += duration) {
    // Skip slot if overlaps doctor break
    if (current >= breakStartMins && current < breakEndMins) {
      continue;
    }

    const slotStartStr = minutesToTime(current);
    const slotEndStr = minutesToTime(current + duration);

    slots.push({
      startTime: slotStartStr,
      endTime: slotEndStr,
      available: true,
      holdStatus: null
    });
  }

  // 4. Fetch existing booked appointments
  const existingBookings = await query(
    `SELECT start_time, end_time FROM appointments 
     WHERE doctor_id = ? AND appointment_date = ? 
     AND status NOT IN ('CANCELLED', 'CANCELLED_DUE_TO_LEAVE')`,
    [doctorId, dateStr]
  );
  const bookedTimes = new Set(existingBookings.map(b => b.start_time));

  // 5. Fetch active slot holds (expires_at > CURRENT_TIMESTAMP)
  // First clean up expired holds
  await run(`DELETE FROM slot_holds WHERE expires_at <= CURRENT_TIMESTAMP`);

  const activeHolds = await query(
    `SELECT start_time, patient_id, expires_at FROM slot_holds 
     WHERE doctor_id = ? AND slot_date = ? AND expires_at > CURRENT_TIMESTAMP`,
    [doctorId, dateStr]
  );

  const holdMap = new Map();
  activeHolds.forEach(h => {
    holdMap.set(h.start_time, h);
  });

  // 6. Map slots with availability and hold statuses
  const resultSlots = slots.map(slot => {
    if (bookedTimes.has(slot.startTime)) {
      return { ...slot, available: false, reason: 'BOOKED' };
    }

    if (holdMap.has(slot.startTime)) {
      const hold = holdMap.get(slot.startTime);
      if (currentPatientId && hold.patient_id === currentPatientId) {
        return { ...slot, available: true, holdStatus: 'HELD_BY_YOU', expiresAt: hold.expires_at };
      } else {
        return { ...slot, available: false, reason: 'HELD_BY_OTHER', expiresAt: hold.expires_at };
      }
    }

    return slot;
  });

  return { isLeave: false, isWorkingDay: true, slots: resultSlots };
};

/**
 * Acquire a 5-minute temporary slot hold for a patient.
 */
export const holdSlot = async (doctorId, dateStr, startTime, endTime, patientId) => {
  // Clean expired holds first
  await run(`DELETE FROM slot_holds WHERE expires_at <= CURRENT_TIMESTAMP`);

  // Check if slot is booked
  const existingBooking = await getOne(
    `SELECT id FROM appointments 
     WHERE doctor_id = ? AND appointment_date = ? AND start_time = ? 
     AND status NOT IN ('CANCELLED', 'CANCELLED_DUE_TO_LEAVE')`,
    [doctorId, dateStr, startTime]
  );
  if (existingBooking) {
    throw new Error('This time slot has already been booked by another patient.');
  }

  // Check if held by another patient
  const existingHold = await getOne(
    `SELECT * FROM slot_holds 
     WHERE doctor_id = ? AND slot_date = ? AND start_time = ? 
     AND expires_at > CURRENT_TIMESTAMP`,
    [doctorId, dateStr, startTime]
  );
  if (existingHold && existingHold.patient_id !== patientId) {
    throw new Error('This time slot is currently being held by another patient. Please try another slot or wait 5 minutes.');
  }

  // Remove existing holds by this patient for this doctor/date (so patient holds 1 slot at a time)
  await run(
    `DELETE FROM slot_holds WHERE patient_id = ? AND doctor_id = ? AND slot_date = ?`,
    [patientId, doctorId, dateStr]
  );

  // Set 5-minute expiration
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();

  const res = await run(
    `INSERT INTO slot_holds (doctor_id, slot_date, start_time, end_time, patient_id, expires_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [doctorId, dateStr, startTime, endTime, patientId, expiresAt]
  );

  return { holdId: res.lastID, doctorId, dateStr, startTime, endTime, expiresAt };
};

// Helper utility functions
function timeToMinutes(timeStr) {
  if (!timeStr) return 0;
  const [h, m] = timeStr.split(':').map(Number);
  return h * 60 + m;
}

function minutesToTime(mins) {
  const h = Math.floor(mins / 60).toString().padStart(2, '0');
  const m = (mins % 60).toString().padStart(2, '0');
  return `${h}:${m}`;
}
