# CareSync AI - Healthcare Appointment & Follow-up Manager

CareSync AI is an enterprise-grade healthcare appointment and follow-up management platform built with Node.js, Express, SQLite, React (Vite), and Google Gemini AI.

It features role-based access control (**Patient**, **Doctor**, **Admin**), AI pre-visit symptom urgency analysis, AI post-visit patient summaries with medication schedules, 5-minute temporary slot hold protection, double-booking prevention, doctor leave conflict management with auto-notifications, background medication reminders, Nodemailer email alerts with retry queues, and Google Calendar OAuth2 integration.

---

## 🚀 Quickstart Guide

### Prerequisites
- Node.js v18+ and npm installed.

### 1. Installation
Clone or unzip the project repository and install dependencies:
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```
*(Note: If no Gemini API key or SMTP settings are supplied, the application automatically uses intelligent domain-aware fallback engines and mock email inspectors so all features remain 100% functional out-of-the-box!)*

### 3. Launch Development Server
```bash
npm run dev
```
The server will start on **http://localhost:5000**, serving both the REST API backend and Vite React frontend!

---

## 🔑 Demo Evaluator Logins

The database is pre-seeded with sample accounts for instant evaluation:

| Role | Name | Email | Password |
|---|---|---|---|
| **Patient** | Alice Smith | `alice.smith@example.com` | `password123` |
| **Doctor** | Dr. Sarah Jenkins (Cardiology) | `sarah.jenkins@clinic.com` | `password123` |
| **Doctor** | Dr. Michael Chen (Dermatology) | `michael.chen@clinic.com` | `password123` |
| **Admin** | Clinic Administrator | `admin@clinic.com` | `password123` |

*Tip: Click the **Demo Evaluator Role** buttons in the top navbar to instantly switch roles with 1-click!*

---

## 📄 `.env.example` Configuration

```env
# Server Configuration
PORT=5000
NODE_ENV=development
JWT_SECRET=caresync_super_secret_jwt_key_2026

# Google Gemini AI Integration (Optional)
GEMINI_API_KEY=your_gemini_api_key_here

# Email Notification Settings (Optional - Mock Email Inspector active if unconfigured)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your_email@gmail.com
SMTP_PASS=your_app_password
SMTP_FROM="CareSync Health" <no-reply@caresync.clinic>

# Google Calendar OAuth 2.0 Integration (Optional - Simulated Event Links active if unconfigured)
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
GOOGLE_REDIRECT_URI=http://localhost:5000/api/auth/google/callback
GOOGLE_REFRESH_TOKEN=your_google_refresh_token
```

---

## 🗄️ Database Schema Diagram

```
+------------------+         +----------------------+         +-----------------------+
|      users       |         |   doctor_profiles    |         |     doctor_leaves     |
+------------------+         +----------------------+         +-----------------------+
| id (PK)          |<------->| user_id (FK, PK)     |         | id (PK)               |
| name             |         | specialization       |         | doctor_id (FK)        |
| email (UNIQUE)   |         | working_start        |         | leave_date            |
| password_hash    |         | working_end          |         | reason                |
| role             |         | slot_duration_mins   |         +-----------------------+
+------------------+         +----------------------+
         ^
         |                   +----------------------+         +-----------------------+
         +-------------------|     appointments     |         |  pre_visit_summaries  |
                             +----------------------+         +-----------------------+
                             | id (PK)              |<------->| appointment_id (FK)   |
                             | patient_id (FK)      |         | urgency_level         |
                             | doctor_id (FK)       |         | chief_complaint       |
                             | appointment_date     |         | suggested_questions   |
                             | start_time           |         +-----------------------+
                             | end_time             |
                             | status               |         +-----------------------+
                             | symptoms             |         | post_visit_summaries  |
                             +----------------------+         +-----------------------+
                                        |                     | appointment_id (FK)   |
                                        +-------------------->| clinical_notes        |
                                                              | prescription_text     |
                                                              | patient_summary       |
                                                              | medication_schedule   |
                                                              +-----------------------+
```

---

## 🤖 LLM Prompts Reference

### 1. Pre-Visit Symptom Urgency Summary
```text
Analyse these symptoms and return JSON containing: urgency level (Low / Medium / High), chief complaint, and three suggested questions for the doctor. Format response strictly as JSON with keys: "urgency_level", "chief_complaint", "suggested_questions" (array of 3 strings). Symptoms: <symptoms>
```

### 2. Post-Visit Patient-Friendly Summary
```text
Convert these clinical notes and prescription into a patient-friendly summary with medication schedule and follow-up steps. Format response strictly as JSON with keys: "patient_summary", "medication_schedule" (array of objects with keys: med, dosage, time, instruction), and "follow_up_steps" (array of strings). Notes & Prescription: <notes> <prescription>
```

---

## 📅 Google Calendar OAuth 2.0 Setup Steps

1. Go to the [Google Cloud Console](https://console.cloud.google.com/).
2. Create a new project named **CareSync Healthcare**.
3. Navigate to **APIs & Services > Library** and enable **Google Calendar API**.
4. Go to **OAuth Consent Screen** and configure user type as **External** or **Internal**.
5. Navigate to **Credentials > Create Credentials > OAuth 2.0 Client IDs**.
6. Set Authorized Redirect URI to: `http://localhost:5000/api/auth/google/callback`.
7. Download client ID and client secret, and paste into `.env`.
8. Generate a Refresh Token using Google OAuth Playground and paste as `GOOGLE_REFRESH_TOKEN`.

---

## 📡 REST API Documentation

### Auth & User Routes
- `POST /api/auth/login`: Authenticate user & return JWT token.
- `POST /api/auth/register`: Register new patient account.
- `GET /api/auth/me`: Get active logged in profile.
- `GET /api/auth/demo-accounts`: List pre-seeded accounts for 1-click evaluator testing.

### Doctor Routes
- `GET /api/doctors`: Get doctors list (supports `?specialization=` & `?search=`).
- `GET /api/doctors/:id`: Get doctor details and leave dates.
- `PUT /api/doctors/:id`: Update doctor working hours and profile (Doctor/Admin).

### Slot & Booking Routes
- `GET /api/slots?doctorId=1&date=2026-08-25`: Generate available slots excluding breaks, bookings, leaves, and active holds.
- `POST /api/slots/hold`: Acquire 5-minute temporary slot hold lock.
- `POST /api/appointments`: Book appointment (triggers pre-visit AI, email, and GCal event).
- `GET /api/appointments`: Fetch user appointments (filtered by Patient or Doctor role).
- `POST /api/appointments/:id/complete`: Submit doctor clinical notes (triggers post-visit AI summary, care plan email, and medication reminders).
- `POST /api/appointments/:id/cancel`: Cancel appointment.

### Admin Routes
- `POST /api/admin/doctors`: Add new doctor profile.
- `POST /api/admin/doctors/:id/leave`: Record doctor leave date & trigger automatic patient conflict resolution.
- `GET /api/admin/notifications`: View system audit logs and email queue.
- `GET /api/admin/stats`: Get clinic dashboard analytics.
