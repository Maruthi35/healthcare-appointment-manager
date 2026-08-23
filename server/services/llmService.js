import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
dotenv.config();

let ai = null;
if (process.env.GEMINI_API_KEY) {
  try {
    ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  } catch (err) {
    console.warn('Gemini API client initialization failed, fallback mode active:', err.message);
  }
}

/**
 * Generate Pre-visit Symptom Summary using Gemini AI with fallback handling.
 */
export const generatePreVisitSummary = async (symptoms) => {
  const prompt = `Analyse these symptoms and return JSON containing: urgency level (Low / Medium / High), chief complaint, and three suggested questions for the doctor. Format response strictly as JSON with keys: "urgency_level", "chief_complaint", "suggested_questions" (array of 3 strings). Symptoms: ${symptoms}`;

  if (ai) {
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
      });

      const text = response.text || '';
      const parsed = extractJSON(text);
      if (parsed && parsed.urgency_level && parsed.chief_complaint && parsed.suggested_questions) {
        return {
          urgency_level: validateUrgency(parsed.urgency_level),
          chief_complaint: parsed.chief_complaint,
          suggested_questions: parsed.suggested_questions.slice(0, 3),
          raw_llm_response: text
        };
      }
    } catch (error) {
      console.warn('Gemini LLM Call failed for pre-visit summary, using domain fallback:', error.message);
    }
  }

  // Graceful Fallback Engine
  return generateFallbackPreVisitSummary(symptoms);
};

/**
 * Generate Patient-Friendly Post-visit Summary & Medication Schedule using Gemini AI.
 */
export const generatePostVisitSummary = async (clinicalNotes, prescriptionText) => {
  const prompt = `Convert these clinical notes and prescription into a patient-friendly summary with medication schedule and follow-up steps. Format response strictly as JSON with keys: "patient_summary", "medication_schedule" (array of objects with keys: med, dosage, time, instruction), and "follow_up_steps" (array of strings). Notes & Prescription: ${clinicalNotes} ${prescriptionText}`;

  if (ai) {
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
      });

      const text = response.text || '';
      const parsed = extractJSON(text);
      if (parsed && parsed.patient_summary && parsed.medication_schedule) {
        return {
          patient_summary: parsed.patient_summary,
          medication_schedule: parsed.medication_schedule,
          follow_up_steps: parsed.follow_up_steps || ['Follow up with clinic as advised by doctor.']
        };
      }
    } catch (error) {
      console.warn('Gemini LLM Call failed for post-visit summary, using domain fallback:', error.message);
    }
  }

  // Graceful Fallback Engine
  return generateFallbackPostVisitSummary(clinicalNotes, prescriptionText);
};

// --- Fallback & Parsing Helpers ---

function extractJSON(str) {
  try {
    const jsonMatch = str.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0]);
    }
  } catch (e) {
    return null;
  }
  return null;
}

function validateUrgency(val) {
  const upper = String(val).toUpperCase();
  if (upper.includes('HIGH')) return 'High';
  if (upper.includes('MED')) return 'Medium';
  return 'Low';
}

function generateFallbackPreVisitSummary(symptoms) {
  const lower = symptoms.toLowerCase();
  let urgency = 'Low';
  
  if (lower.includes('chest') || lower.includes('breath') || lower.includes('faint') || lower.includes('severe') || lower.includes('blood')) {
    urgency = 'High';
  } else if (lower.includes('fever') || lower.includes('pain') || lower.includes('rash') || lower.includes('vomiting') || lower.includes('cough')) {
    urgency = 'Medium';
  }

  return {
    urgency_level: urgency,
    chief_complaint: `Patient reported: ${symptoms.slice(0, 120)}${symptoms.length > 120 ? '...' : ''}`,
    suggested_questions: [
      'When did these symptoms first begin, and have they worsened over time?',
      'Are there any specific triggers or activities that worsen or relieve the symptoms?',
      'Have you taken any over-the-counter medications to address these symptoms?'
    ],
    raw_llm_response: '[Fallback Engine Response - Gemini API Key missing or call failed]'
  };
}

function generateFallbackPostVisitSummary(notes, prescription) {
  return {
    patient_summary: `Here is a summary of your doctor visit: ${notes}. Please follow the prescribed medication regimen carefully and reach out if symptoms persist.`,
    medication_schedule: [
      {
        med: prescription ? prescription.split('-')[0].trim() : 'Prescribed Medication',
        dosage: 'As prescribed',
        time: '08:00 AM',
        instruction: 'Take daily with water after meals.'
      }
    ],
    follow_up_steps: [
      'Take all prescribed medications according to the schedule.',
      'Monitor your symptoms daily.',
      'Contact clinic if symptoms worsen or new side effects develop.'
    ]
  };
}
