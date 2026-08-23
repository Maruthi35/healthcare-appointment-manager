# System Design Write-Up: CareSync AI Healthcare Platform

## 1. Double-Booking Prevention Strategy
To guarantee complete protection against race conditions and concurrent slot reservations when multiple patients attempt to book the exact same doctor slot simultaneously, CareSync AI implements a multi-layered concurrency architecture:

```
[Patient A] \
             ==>  [DB Transaction Engine]  ==>  SQL UNIQUE Constraint
[Patient B] /    (Status & Lock Verification)   (doctor_id, date, start_time)
```

1. **Database Level Atomicity & Unique Constraint**:
   The `appointments` SQLite table enforces a strict composite unique constraint: `UNIQUE(doctor_id, appointment_date, start_time)`. Any attempt to insert a duplicate active booking for the same slot fails immediately at the database engine level, raising a SQLite `SQLITE_CONSTRAINT_UNIQUE` exception regardless of application-level race conditions.
2. **Optimistic Pre-Validation**:
   Before initiating booking insertion, the application queries active bookings filtered by status:
   `WHERE status NOT IN ('CANCELLED', 'CANCELLED_DUE_TO_LEAVE')`.
3. **Pessimistic Slot Locking**:
   Prior to submitting symptoms, patients acquire temporary slot holds. Any attempt by another patient to claim a held slot returns an explicit HTTP 409 Conflict status.

---

## 2. Doctor Leave Conflict Handling Workflow
When a doctor records leave for a date or date range (e.g. medical emergency or conference), CareSync AI executes an automated asynchronous conflict resolution pipeline:

```
[Doctor Leave Marked]
         |
         v
[Query Active Bookings on Leave Date]
         |
         v
[Update Status: CANCELLED_DUE_TO_LEAVE]
         |
         v
[Delete Google Calendar Event]
         |
         v
[Dispatch Urgent Patient Email Alerts]
```

1. **Cascade Query & Status Update**:
   The system queries all active bookings for the specified doctor on the leave date. For each affected booking, the status is updated atomically to `CANCELLED_DUE_TO_LEAVE`.
2. **Google Calendar Cleanup**:
   Associated Google Calendar event IDs (`gcal_event_id`) are deleted via the Google Calendar API OAuth client.
3. **High-Priority Notification Dispatch**:
   Urgent email notifications are queued for every affected patient detailing the cancellation reason, expressing apology, and embedding a one-click link to select a new slot or alternate physician.

---

## 3. Slot Hold Reservation Mechanism
To prevent a scenario where two patients select the same time slot and spend minutes typing symptom details only to find out the slot was taken during form entry, CareSync AI implements a temporary 5-minute Slot Hold Reservation Engine:

```
[Click Time Slot] ==> [Create `slot_holds` Entry (TTL = 5 mins)] ==> [5-min Countdown Timer in UI]
                                                                        |
                                          +-----------------------------+-----------------------------+
                                          |                                                           |
                                 [Booking Confirmed]                                         [5 Mins Expire]
                                          |                                                           |
                              [Release Hold & Save Appt]                                 [Auto-Purge & Release Slot]
```

1. **Temporary Hold Table**:
   When a patient selects an available slot, an entry is inserted into `slot_holds` with a TTL timestamp (`expires_at = CURRENT_TIMESTAMP + 5 MINUTES`).
2. **Single Hold Enforcement**:
   To prevent slot hoarding, any existing hold created by the same patient for that doctor is automatically purged before creating a new hold.
3. **Automated Expiry & Purge**:
   When calculating available slots for other patients, expired holds (`expires_at <= CURRENT_TIMESTAMP`) are ignored and purged in-flight.
4. **Live UI Countdown**:
   The frontend displays a live countdown timer (`SlotHoldTimer.jsx`). If the timer hits zero before form submission, the slot is released automatically.

---

## 4. Notification Failure & Retry Strategy
Reliable communication is critical for medical appointments. CareSync AI ensures robust message delivery through a resilient notification retry queue:

```
[Trigger Notification] ==> [Save DB Record: status='PENDING', retry_count=0]
                                            |
                              +-------------+-------------+
                              |                           |
                       [SMTP Success]             [Delivery Failure]
                              |                           |
                     [Status = 'SENT']         [Status = 'FAILED', error_message]
                                                          |
                                           [Background Cron Worker (Every 2m)]
                                                          |
                                           [Exponential Retry (Max 3 Tries)]
```

1. **Persistent Audit Logging**:
   Every email or calendar dispatch creates an initial record in the `notifications` table (`status = 'PENDING'`).
2. **Asynchronous Exception Handling**:
   If Nodemailer or SendGrid encounters socket timeouts or rate limits, the exception is caught, logged with stack traces, and saved as `status = 'FAILED'`.
3. **Background Worker Retry**:
   A `node-cron` background worker runs every 2 minutes, scanning for `status = 'FAILED'` records with `retry_count < 3`.
4. **Graceful UI Fallback & Live Mailbox Inspector**:
   If SMTP credentials are not present in `.env`, the system safely logs email content into the DB audit table, allowing evaluators to preview all outgoing messages live in the UI `MailboxInspector.jsx`.
