import sqlite3 from 'sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';
import bcrypt from 'bcryptjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dbPath = path.resolve(__dirname, '../../healthcare.db');

const db = new sqlite3.Database(dbPath);

// Async helper wrappers for SQLite
export const query = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
};

export const getOne = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
};

export const run = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
};

export const exec = (sql) => {
  return new Promise((resolve, reject) => {
    db.exec(sql, (err) => {
      if (err) reject(err);
      else resolve();
    });
  });
};

// Database Schema Initialization & Seeding
export const initDB = async () => {
  db.serialize();

  // Enable Foreign Keys
  await run(`PRAGMA foreign_keys = ON;`);

  // Create Tables
  await exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT CHECK(role IN ('PATIENT', 'DOCTOR', 'ADMIN')) NOT NULL,
      phone TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS doctor_profiles (
      user_id INTEGER PRIMARY KEY,
      specialization TEXT NOT NULL,
      bio TEXT,
      working_start TEXT DEFAULT '09:00',
      working_end TEXT DEFAULT '17:00',
      slot_duration_mins INTEGER DEFAULT 30,
      break_start TEXT DEFAULT '13:00',
      break_end TEXT DEFAULT '14:00',
      days_of_week TEXT DEFAULT '1,2,3,4,5',
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS doctor_leaves (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      doctor_id INTEGER NOT NULL,
      leave_date TEXT NOT NULL,
      reason TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (doctor_id) REFERENCES users(id) ON DELETE CASCADE,
      UNIQUE(doctor_id, leave_date)
    );

    CREATE TABLE IF NOT EXISTS slot_holds (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      doctor_id INTEGER NOT NULL,
      slot_date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      patient_id INTEGER NOT NULL,
      expires_at DATETIME NOT NULL,
      FOREIGN KEY (doctor_id) REFERENCES users(id),
      FOREIGN KEY (patient_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS appointments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL,
      doctor_id INTEGER NOT NULL,
      appointment_date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      status TEXT CHECK(status IN ('BOOKED', 'COMPLETED', 'CANCELLED', 'CANCELLED_DUE_TO_LEAVE')) DEFAULT 'BOOKED',
      symptoms TEXT NOT NULL,
      gcal_event_id TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (patient_id) REFERENCES users(id),
      FOREIGN KEY (doctor_id) REFERENCES users(id),
      UNIQUE(doctor_id, appointment_date, start_time)
    );

    CREATE TABLE IF NOT EXISTS pre_visit_summaries (
      appointment_id INTEGER PRIMARY KEY,
      urgency_level TEXT CHECK(urgency_level IN ('Low', 'Medium', 'High')) NOT NULL,
      chief_complaint TEXT NOT NULL,
      suggested_questions_json TEXT NOT NULL,
      raw_llm_response TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS post_visit_summaries (
      appointment_id INTEGER PRIMARY KEY,
      clinical_notes TEXT NOT NULL,
      prescription_text TEXT NOT NULL,
      patient_summary TEXT NOT NULL,
      medication_schedule_json TEXT NOT NULL,
      follow_up_steps_json TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS medication_reminders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      appointment_id INTEGER NOT NULL,
      patient_id INTEGER NOT NULL,
      medication_name TEXT NOT NULL,
      dosage TEXT NOT NULL,
      reminder_time TEXT NOT NULL,
      frequency TEXT NOT NULL,
      status TEXT CHECK(status IN ('PENDING', 'SENT', 'FAILED')) DEFAULT 'PENDING',
      next_run_at DATETIME NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (appointment_id) REFERENCES appointments(id),
      FOREIGN KEY (patient_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      type TEXT CHECK(type IN ('EMAIL', 'GCAL')) DEFAULT 'EMAIL',
      event_type TEXT CHECK(event_type IN ('BOOKING_CONFIRMATION', 'LEAVE_CANCELLATION', 'REMINDER', 'RESCHEDULE')) NOT NULL,
      recipient_email TEXT NOT NULL,
      subject TEXT NOT NULL,
      body TEXT NOT NULL,
      status TEXT CHECK(status IN ('PENDING', 'SENT', 'FAILED')) DEFAULT 'PENDING',
      retry_count INTEGER DEFAULT 0,
      error_message TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );
  `);

  await seedInitialData();
};

const seedInitialData = async () => {
  const existingAdmin = await getOne(`SELECT * FROM users WHERE role = 'ADMIN'`);
  if (existingAdmin) return; // Seed only once

  console.log('Seeding initial healthcare database records...');
  const salt = await bcrypt.genSalt(10);
  const passwordHash = await bcrypt.hash('password123', salt);

  // 1. Admin
  const adminRes = await run(
    `INSERT INTO users (name, email, password_hash, role, phone) VALUES (?, ?, ?, ?, ?)`,
    ['Clinic Administrator', 'admin@clinic.com', passwordHash, 'ADMIN', '+1-555-0100']
  );

  // 2. Doctors
  const doc1 = await run(
    `INSERT INTO users (name, email, password_hash, role, phone) VALUES (?, ?, ?, ?, ?)`,
    ['Dr. Sarah Jenkins', 'sarah.jenkins@clinic.com', passwordHash, 'DOCTOR', '+1-555-0101']
  );
  await run(
    `INSERT INTO doctor_profiles (user_id, specialization, bio, working_start, working_end, slot_duration_mins, break_start, break_end) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [doc1.lastID, 'Cardiology', 'Senior Cardiologist with 15+ years experience in preventive cardiac care and hyper-tension management.', '09:00', '17:00', 30, '13:00', '14:00']
  );

  const doc2 = await run(
    `INSERT INTO users (name, email, password_hash, role, phone) VALUES (?, ?, ?, ?, ?)`,
    ['Dr. Michael Chen', 'michael.chen@clinic.com', passwordHash, 'DOCTOR', '+1-555-0102']
  );
  await run(
    `INSERT INTO doctor_profiles (user_id, specialization, bio, working_start, working_end, slot_duration_mins, break_start, break_end) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [doc2.lastID, 'Dermatology', 'Board-certified Dermatologist specializing in allergic skin reactions, eczema, and pediatric dermatology.', '09:00', '16:00', 30, '12:00', '13:00']
  );

  const doc3 = await run(
    `INSERT INTO users (name, email, password_hash, role, phone) VALUES (?, ?, ?, ?, ?)`,
    ['Dr. Emily Rodriguez', 'emily.rodriguez@clinic.com', passwordHash, 'DOCTOR', '+1-555-0103']
  );
  await run(
    `INSERT INTO doctor_profiles (user_id, specialization, bio, working_start, working_end, slot_duration_mins, break_start, break_end) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [doc3.lastID, 'General Medicine', 'Primary care physician focusing on holistic wellness, chronic disease management, and acute care.', '08:30', '16:30', 30, '12:30', '13:30']
  );

  // 3. Patients
  const patient1 = await run(
    `INSERT INTO users (name, email, password_hash, role, phone) VALUES (?, ?, ?, ?, ?)`,
    ['Alice Smith', 'alice.smith@example.com', passwordHash, 'PATIENT', '+1-555-0201']
  );
  const patient2 = await run(
    `INSERT INTO users (name, email, password_hash, role, phone) VALUES (?, ?, ?, ?, ?)`,
    ['Robert Johnson', 'robert.johnson@example.com', passwordHash, 'PATIENT', '+1-555-0202']
  );
  const patient3 = await run(
    `INSERT INTO users (name, email, password_hash, role, phone) VALUES (?, ?, ?, ?, ?)`,
    ['Emma Watson', 'emma.watson@example.com', passwordHash, 'PATIENT', '+1-555-0203']
  );

  // Seed sample appointment with Pre-visit summary & Post-visit summary
  const todayStr = new Date().toISOString().split('T')[0];
  const appt = await run(
    `INSERT INTO appointments (patient_id, doctor_id, appointment_date, start_time, end_time, status, symptoms) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [patient1.lastID, doc1.lastID, todayStr, '10:00', '10:30', 'COMPLETED', 'Experiencing mild chest tightness, shortness of breath after climbing stairs, and occasional dizziness over the past 3 days.']
  );

  await run(
    `INSERT INTO pre_visit_summaries (appointment_id, urgency_level, chief_complaint, suggested_questions_json, raw_llm_response) VALUES (?, ?, ?, ?, ?)`,
    [
      appt.lastID,
      'High',
      'Exertional chest tightness with shortness of breath and dizziness.',
      JSON.stringify([
        'How long do the chest tightness episodes last when triggered by physical exertion?',
        'Have you noticed any swelling in your legs or ankles recently?',
        'Do you have a personal or family history of high blood pressure or heart disease?'
      ]),
      'Pre-visit AI analysis completed successfully.'
    ]
  );

  await run(
    `INSERT INTO post_visit_summaries (appointment_id, clinical_notes, prescription_text, patient_summary, medication_schedule_json, follow_up_steps_json) VALUES (?, ?, ?, ?, ?, ?)`,
    [
      appt.lastID,
      'Patient evaluated for exertional dyspnea. BP 138/88. EKG shows normal sinus rhythm. Prescribed Lisinopril 10mg daily and ordered baseline Echocardiogram.',
      'Lisinopril 10mg - Take 1 tablet daily every morning. Aspirin 81mg - Take 1 tablet daily with food.',
      'Hello Alice, during your visit today we reviewed your symptoms of shortness of breath and chest tightness. Your EKG looked stable. We have started you on a daily blood pressure medication to help reduce strain on your heart.',
      JSON.stringify([
        { med: 'Lisinopril 10mg', time: '08:00', dosage: '1 tablet', instruction: 'Take with full glass of water in the morning' },
        { med: 'Aspirin 81mg', time: '09:00', dosage: '1 tablet', instruction: 'Take daily after breakfast' }
      ]),
      JSON.stringify([
        'Schedule baseline Echocardiogram within 14 days.',
        'Monitor daily blood pressure readings and record in your patient portal log.',
        'Follow-up appointment scheduled in 4 weeks.'
      ])
    ]
  );

  // Seed sample active appointment for doctor view
  const appt2 = await run(
    `INSERT INTO appointments (patient_id, doctor_id, appointment_date, start_time, end_time, status, symptoms) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [patient2.lastID, doc2.lastID, todayStr, '11:00', '11:30', 'BOOKED', 'Sudden itchy red skin rash across both arms for 2 days. No fever, but uncomfortable.']
  );

  await run(
    `INSERT INTO pre_visit_summaries (appointment_id, urgency_level, chief_complaint, suggested_questions_json, raw_llm_response) VALUES (?, ?, ?, ?, ?)`,
    [
      appt2.lastID,
      'Medium',
      'Acute bilateral forearm erythematous rash with intense pruritus.',
      JSON.stringify([
        'Have you been exposed to any new soaps, lotions, detergents, or plants recently?',
        'Are there any blisters, oozing, or warmth associated with the rash?',
        'Have you taken any new oral medications in the last week?'
      ]),
      'Pre-visit AI analysis completed.'
    ]
  );

  console.log('Database seeded successfully with initial users, doctors, and demo appointments.');
};

export default db;
