import { google } from 'googleapis';
import dotenv from 'dotenv';
dotenv.config();

let oauth2Client = null;
if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && process.env.GOOGLE_REDIRECT_URI) {
  oauth2Client = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_REDIRECT_URI
  );
}

/**
 * Create Google Calendar event for booking confirmation.
 */
export const createCalendarEvent = async ({ doctorName, patientName, patientEmail, dateStr, startTime, endTime, symptoms }) => {
  const summary = `Medical Appointment: ${patientName} with ${doctorName}`;
  const description = `CareSync AI Appointment\nDoctor: ${doctorName}\nPatient: ${patientName}\nSymptoms Summary: ${symptoms}`;
  
  const startDateTime = `${dateStr}T${startTime}:00`;
  const endDateTime = `${dateStr}T${endTime}:00`;

  if (oauth2Client && process.env.GOOGLE_REFRESH_TOKEN) {
    try {
      oauth2Client.setCredentials({ refresh_token: process.env.GOOGLE_REFRESH_TOKEN });
      const calendar = google.calendar({ version: 'v3', auth: oauth2Client });

      const event = {
        summary,
        description,
        start: { dateTime: new Date(startDateTime).toISOString(), timeZone: 'UTC' },
        end: { dateTime: new Date(endDateTime).toISOString(), timeZone: 'UTC' },
        attendees: [{ email: patientEmail }],
        conferenceData: {
          createRequest: { requestId: `meet_${Date.now()}`, conferenceSolutionKey: { type: 'hangoutsMeet' } }
        }
      };

      const res = await calendar.events.insert({
        calendarId: 'primary',
        resource: event,
        conferenceDataVersion: 1,
      });

      console.log(`[Google Calendar Event Created] Event ID: ${res.data.id}`);
      return { success: true, eventId: res.data.id, htmlLink: res.data.htmlLink };
    } catch (err) {
      console.warn('Google Calendar API Call failed, fallback to simulated event:', err.message);
    }
  }

  // Simulated Google Calendar Event ID for demo / unconfigured credentials
  const simulatedEventId = `gcal_sim_${Date.now()}_${Math.floor(Math.random()*1000)}`;
  console.log(`[Simulated Google Calendar Event Created] ID: ${simulatedEventId}`);
  return {
    success: true,
    eventId: simulatedEventId,
    htmlLink: `https://calendar.google.com/calendar/r/eventedit?text=${encodeURIComponent(summary)}`
  };
};

/**
 * Delete / Cancel Google Calendar Event.
 */
export const deleteCalendarEvent = async (eventId) => {
  if (!eventId) return;

  if (oauth2Client && process.env.GOOGLE_REFRESH_TOKEN && !eventId.startsWith('gcal_sim_')) {
    try {
      oauth2Client.setCredentials({ refresh_token: process.env.GOOGLE_REFRESH_TOKEN });
      const calendar = google.calendar({ version: 'v3', auth: oauth2Client });
      await calendar.events.delete({ calendarId: 'primary', eventId });
      console.log(`[Google Calendar Event Deleted] Event ID: ${eventId}`);
      return { success: true };
    } catch (err) {
      console.warn('Google Calendar API Delete failed:', err.message);
    }
  }

  console.log(`[Simulated Google Calendar Event Deleted] Event ID: ${eventId}`);
  return { success: true };
};
