import cron from 'node-cron';
import { query, run } from '../db/database.js';
import { sendEmailNotification, processFailedNotificationsRetry } from '../services/notificationService.js';

export const startBackgroundJobs = () => {
  console.log('Starting CareSync background worker (Medication Reminders & Notification Retries)...');

  // 1. Cron job running every 1 minute to check for due medication reminders
  cron.schedule('* * * * *', async () => {
    try {
      const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);
      
      const dueReminders = await query(
        `SELECT mr.*, u.name as patient_name, u.email as patient_email
         FROM medication_reminders mr
         JOIN users u ON mr.patient_id = u.id
         WHERE mr.status = 'PENDING' AND mr.next_run_at <= ?`,
        [nowStr]
      );

      for (const reminder of dueReminders) {
        console.log(`[Medication Reminder Due] Patient: ${reminder.patient_name} | Med: ${reminder.medication_name}`);

        const subject = `Medication Reminder: ${reminder.medication_name} (${reminder.dosage})`;
        const body = `
          Dear ${reminder.patient_name},

          This is your scheduled medication reminder from CareSync AI.

          <strong>Medication:</strong> ${reminder.medication_name}<br/>
          <strong>Dosage:</strong> ${reminder.dosage}<br/>
          <strong>Scheduled Time:</strong> ${reminder.reminder_time}<br/>

          Please take your medication as prescribed by your doctor.
        `;

        await sendEmailNotification({
          userId: reminder.patient_id,
          eventType: 'REMINDER',
          recipientEmail: reminder.patient_email,
          subject,
          body
        });

        // Set status SENT and update next run time for tomorrow
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        const nextRunStr = `${tomorrow.toISOString().split('T')[0]} ${reminder.reminder_time}:00`;

        await run(
          `UPDATE medication_reminders SET status = 'SENT', next_run_at = ? WHERE id = ?`,
          [nextRunStr, reminder.id]
        );
      }
    } catch (err) {
      console.error('Error in Medication Reminder Cron:', err.message);
    }
  });

  // 2. Cron job running every 2 minutes for failed notification retries
  cron.schedule('*/2 * * * *', async () => {
    try {
      await processFailedNotificationsRetry();
    } catch (err) {
      console.error('Error in Notification Retry Cron:', err.message);
    }
  });
};
