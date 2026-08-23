import nodemailer from 'nodemailer';
import { run, query } from '../db/database.js';

// Setup Nodemailer transporter (SMTP if env variables configured, or Ethereal/Mock fallback)
let transporter = null;

if (process.env.SMTP_HOST && process.env.SMTP_USER) {
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: parseInt(process.env.SMTP_PORT || '587'),
    secure: process.env.SMTP_SECURE === 'true',
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
}

/**
 * Queue and send an email notification with DB audit record and retry tracking.
 */
export const sendEmailNotification = async ({ userId, eventType, recipientEmail, subject, body }) => {
  // 1. Create notification log entry in DB
  const res = await run(
    `INSERT INTO notifications (user_id, type, event_type, recipient_email, subject, body, status, retry_count)
     VALUES (?, 'EMAIL', ?, ?, ?, ?, 'PENDING', 0)`,
    [userId, eventType, recipientEmail, subject, body]
  );
  const notificationId = res.lastID;

  // 2. Dispatch email
  try {
    if (transporter) {
      await transporter.sendMail({
        from: process.env.SMTP_FROM || '"CareSync Health" <no-reply@caresync.clinic>',
        to: recipientEmail,
        subject: subject,
        html: formatEmailHTML(subject, body),
      });
      console.log(`[Email Sent] To: ${recipientEmail} | Subject: ${subject}`);
    } else {
      console.log(`[Mock Email Logged] To: ${recipientEmail} | Subject: ${subject}`);
    }

    // Update status SENT
    await run(`UPDATE notifications SET status = 'SENT' WHERE id = ?`, [notificationId]);
    return { success: true, notificationId, status: 'SENT' };
  } catch (error) {
    console.error(`[Email Failed] To: ${recipientEmail} | Error: ${error.message}`);
    
    // Update status FAILED and record error
    await run(
      `UPDATE notifications SET status = 'FAILED', error_message = ? WHERE id = ?`,
      [error.message, notificationId]
    );
    return { success: false, notificationId, status: 'FAILED', error: error.message };
  }
};

/**
 * Retry failed notifications in background worker.
 */
export const processFailedNotificationsRetry = async () => {
  const failedNotifications = await query(
    `SELECT * FROM notifications WHERE status = 'FAILED' AND retry_count < 3 LIMIT 10`
  );

  for (const notif of failedNotifications) {
    try {
      if (transporter) {
        await transporter.sendMail({
          from: process.env.SMTP_FROM || '"CareSync Health" <no-reply@caresync.clinic>',
          to: notif.recipient_email,
          subject: notif.subject,
          html: formatEmailHTML(notif.subject, notif.body),
        });
        await run(`UPDATE notifications SET status = 'SENT', retry_count = retry_count + 1 WHERE id = ?`, [notif.id]);
        console.log(`[Email Retry Success] ID: ${notif.id} to ${notif.recipient_email}`);
      } else {
        // If no SMTP, simulate successful retry for demo
        await run(`UPDATE notifications SET status = 'SENT', retry_count = retry_count + 1 WHERE id = ?`, [notif.id]);
      }
    } catch (err) {
      await run(
        `UPDATE notifications SET retry_count = retry_count + 1, error_message = ? WHERE id = ?`,
        [err.message, notif.id]
      );
    }
  }
};

function formatEmailHTML(subject, content) {
  return `
    <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #0f172a; color: #f8fafc; padding: 30px; border-radius: 12px; max-width: 600px; margin: 0 auto; border: 1px solid #1e293b;">
      <div style="text-align: center; margin-bottom: 25px;">
        <h1 style="color: #0284c7; margin: 0; font-size: 24px;">CareSync AI Healthcare</h1>
        <p style="color: #94a3b8; font-size: 14px; margin-top: 5px;">Patient & Doctor Portal Notification</p>
      </div>
      <div style="background-color: #1e293b; padding: 20px; border-radius: 8px; font-size: 15px; line-height: 1.6; border-left: 4px solid #0284c7;">
        <h2 style="color: #38bdf8; margin-top: 0; font-size: 18px;">${subject}</h2>
        <div>${content.replace(/\n/g, '<br/>')}</div>
      </div>
      <div style="text-align: center; margin-top: 25px; font-size: 12px; color: #64748b;">
        <p>This is an automated notification from CareSync Health Clinic.</p>
      </div>
    </div>
  `;
}
