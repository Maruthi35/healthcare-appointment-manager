import React, { useState, useEffect } from 'react';
import { Stethoscope, Calendar, Clock, User, FileText, CheckCircle, HelpCircle, Pill, AlertTriangle, Send, CheckSquare } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AIUrgencyBadge } from '../components/AIUrgencyBadge';

export const DoctorPortal = () => {
  const { user, token } = useAuth();
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedAppt, setSelectedAppt] = useState(null);

  // Post-visit Modal state
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [prescriptionText, setPrescriptionText] = useState('');
  const [submittingNotes, setSubmittingNotes] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  useEffect(() => {
    fetchDoctorAppointments();
  }, []);

  const fetchDoctorAppointments = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/appointments', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setAppointments(data.appointments || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenConsultationModal = (appt) => {
    setSelectedAppt(appt);
    setClinicalNotes(appt.clinical_notes || '');
    setPrescriptionText(appt.prescription_text || '');
    setSubmitSuccess(false);
    setErrorMsg(null);
  };

  const handleSubmitConsultation = async (e) => {
    e.preventDefault();
    if (!selectedAppt || !clinicalNotes.trim()) return;

    setSubmittingNotes(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/appointments/${selectedAppt.id}/complete`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          clinicalNotes: clinicalNotes.trim(),
          prescriptionText: prescriptionText.trim()
        })
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to submit post-visit notes.');
        return;
      }

      setSubmitSuccess(true);
      fetchDoctorAppointments();
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSubmittingNotes(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Stethoscope className="w-6 h-6 text-cyan-400" />
            Doctor Clinical Portal
          </h1>
          <p className="text-sm text-slate-400">Welcome, {user?.name}. Review AI pre-visit symptom alerts & issue post-visit summaries</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="px-3.5 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs font-semibold text-slate-300">
            Total Patients: <strong className="text-cyan-400">{appointments.length}</strong>
          </div>
        </div>
      </div>

      {/* Appointments List */}
      {loading ? (
        <div className="p-12 text-center text-slate-500 text-sm">Loading patient appointments...</div>
      ) : appointments.length === 0 ? (
        <div className="glass-panel p-12 rounded-2xl text-center text-slate-400">
          No appointments assigned for your schedule yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6">
          {appointments.map((appt) => (
            <div key={appt.id} className="glass-panel p-6 rounded-2xl space-y-5 border border-slate-800">
              {/* Patient Info & Appointment Time Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800/80 pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-slate-800 flex items-center justify-center text-cyan-400 font-bold">
                    <User className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-base text-white">{appt.patient_name}</h3>
                    <p className="text-xs text-slate-400">{appt.patient_email} • {appt.patient_phone || 'No phone'}</p>
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <div className="text-xs font-bold text-slate-200">{appt.appointment_date}</div>
                    <div className="text-xs text-cyan-400">{appt.start_time} - {appt.end_time}</div>
                  </div>

                  <span className={`px-3 py-1 rounded-full text-xs font-bold ${
                    appt.status === 'COMPLETED' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' :
                    appt.status === 'BOOKED' ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/30' :
                    'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                  }`}>
                    {appt.status}
                  </span>

                  <button
                    onClick={() => handleOpenConsultationModal(appt)}
                    className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs transition shadow-md shadow-cyan-500/20"
                  >
                    {appt.status === 'COMPLETED' ? 'Edit Consultation Notes' : 'Conduct Consultation & Submit Summary'}
                  </button>
                </div>
              </div>

              {/* AI Pre-Visit Symptom Summary Card */}
              {appt.urgency_level && (
                <div className="p-5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-cyan-300 uppercase tracking-wider flex items-center gap-2">
                      <FileText className="w-4 h-4 text-cyan-400" />
                      AI Pre-Visit Clinical Analysis
                    </h4>
                    <AIUrgencyBadge level={appt.urgency_level} />
                  </div>

                  <div className="space-y-1">
                    <p className="text-xs text-slate-400 font-semibold">Chief Complaint:</p>
                    <p className="text-xs text-slate-200 font-medium bg-slate-950 p-2.5 rounded-lg border border-slate-800">
                      {appt.chief_complaint}
                    </p>
                  </div>

                  {/* 3 Suggested Doctor Questions */}
                  {appt.suggested_questions?.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-slate-800/80">
                      <p className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                        <HelpCircle className="w-4 h-4 text-amber-400" />
                        AI Suggested Diagnostic Questions for Doctor:
                      </p>
                      <ul className="space-y-1.5 pl-1">
                        {appt.suggested_questions.map((q, idx) => (
                          <li key={idx} className="text-xs text-slate-300 flex items-start gap-2">
                            <span className="text-cyan-400 font-bold">{idx + 1}.</span>
                            <span>{q}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {/* Existing Post-Visit Summary (if already completed) */}
              {appt.status === 'COMPLETED' && (
                <div className="p-4 rounded-xl bg-emerald-950/20 border border-emerald-500/20 space-y-2">
                  <h4 className="text-xs font-bold text-emerald-400 flex items-center gap-2">
                    <CheckCircle className="w-4 h-4" />
                    Consultation Completed - AI Patient Summary Generated
                  </h4>
                  <p className="text-xs text-slate-300">{appt.patient_summary}</p>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Post-Visit Notes Submission Modal */}
      {selectedAppt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
              <h3 className="font-bold text-base text-white flex items-center gap-2">
                <FileText className="w-5 h-5 text-cyan-400" />
                Post-Visit Notes for {selectedAppt.patient_name}
              </h3>
              <button
                onClick={() => setSelectedAppt(null)}
                className="text-slate-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            {submitSuccess ? (
              <div className="p-8 text-center space-y-4">
                <div className="w-12 h-12 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto">
                  <CheckCircle className="w-6 h-6" />
                </div>
                <h3 className="text-lg font-bold text-white">Consultation Submitted Successfully!</h3>
                <p className="text-xs text-slate-400">
                  AI converted your clinical notes into a patient-friendly summary, formatted the medication schedule, and dispatched confirmation emails.
                </p>
                <button
                  onClick={() => setSelectedAppt(null)}
                  className="px-6 py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-bold text-xs"
                >
                  Close Window
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmitConsultation} className="p-6 space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">
                    Clinical Diagnosis & Physician Notes <span className="text-cyan-400">*</span>
                  </label>
                  <textarea
                    rows={4}
                    required
                    placeholder="Enter clinical observations, examination findings, and advice (e.g. BP 138/88, EKG normal sinus rhythm, start Lisinopril)..."
                    value={clinicalNotes}
                    onChange={(e) => setClinicalNotes(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-slate-100 focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">
                    Prescription & Dosage Details
                  </label>
                  <textarea
                    rows={3}
                    placeholder="e.g. Lisinopril 10mg - Take 1 tablet daily every morning. Aspirin 81mg daily after breakfast."
                    value={prescriptionText}
                    onChange={(e) => setPrescriptionText(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-slate-100 focus:outline-none focus:border-cyan-500"
                  />
                </div>

                {errorMsg && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
                    {errorMsg}
                  </div>
                )}

                <div className="flex justify-end gap-3 pt-4 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={() => setSelectedAppt(null)}
                    className="px-4 py-2.5 rounded-xl text-slate-400 text-xs hover:text-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingNotes || !clinicalNotes.trim()}
                    className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 font-bold text-xs hover:from-cyan-400 hover:to-blue-500 transition shadow-lg shadow-cyan-500/20 disabled:opacity-50 flex items-center gap-2"
                  >
                    <Send className="w-4 h-4" />
                    {submittingNotes ? 'AI Generating Patient Summary...' : 'Submit & Generate Patient Summary'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
