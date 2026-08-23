import React, { useState, useEffect } from 'react';
import { Search, Calendar, Clock, Stethoscope, AlertTriangle, CheckCircle, FileText, Pill, ArrowRight, ShieldCheck, UserCheck, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { SlotHoldTimer } from '../components/SlotHoldTimer';
import { AIUrgencyBadge } from '../components/AIUrgencyBadge';

export const PatientPortal = () => {
  const { user, token } = useAuth();
  const [activeTab, setActiveTab] = useState('book'); // 'book' | 'appointments'

  // Search & Slot State
  const [doctors, setDoctors] = useState([]);
  const [specializations, setSpecializations] = useState([]);
  const [selectedSpecialization, setSelectedSpecialization] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDoctor, setSelectedDoctor] = useState(null);
  
  const todayStr = new Date().toISOString().split('T')[0];
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [slotsData, setSlotsData] = useState({ isLeave: false, slots: [] });
  const [loadingSlots, setLoadingSlots] = useState(false);

  // Booking Flow State
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [activeHold, setActiveHold] = useState(null);
  const [symptoms, setSymptoms] = useState('');
  const [preVisitPreview, setPreVisitPreview] = useState(null);
  const [generatingPreview, setGeneratingPreview] = useState(false);
  const [bookingLoading, setBookingLoading] = useState(false);
  const [bookingSuccess, setBookingSuccess] = useState(null);
  const [bookingError, setBookingError] = useState(null);

  // Patient Appointments List
  const [myAppointments, setMyAppointments] = useState([]);
  const [loadingAppts, setLoadingAppts] = useState(false);

  useEffect(() => {
    fetchSpecializations();
    fetchDoctors();
    if (activeTab === 'appointments') {
      fetchMyAppointments();
    }
  }, [activeTab]);

  useEffect(() => {
    if (selectedDoctor && selectedDate) {
      fetchAvailableSlots(selectedDoctor.id, selectedDate);
    }
  }, [selectedDoctor, selectedDate]);

  const fetchSpecializations = async () => {
    try {
      const res = await fetch('/api/doctors/specializations');
      if (res.ok) {
        const data = await res.json();
        setSpecializations(data.specializations || []);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchDoctors = async (spec = selectedSpecialization, query = searchQuery) => {
    try {
      const url = new URL('/api/doctors', window.location.origin);
      if (spec) url.searchParams.append('specialization', spec);
      if (query) url.searchParams.append('search', query);
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setDoctors(data.doctors || []);
        if (data.doctors.length > 0 && !selectedDoctor) {
          setSelectedDoctor(data.doctors[0]);
        }
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchAvailableSlots = async (doctorId, dateStr) => {
    setLoadingSlots(true);
    setSelectedSlot(null);
    setActiveHold(null);
    try {
      const res = await fetch(`/api/slots?doctorId=${doctorId}&date=${dateStr}&patientId=${user?.id || ''}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setSlotsData(data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingSlots(false);
    }
  };

  const fetchMyAppointments = async () => {
    setLoadingAppts(true);
    try {
      const res = await fetch('/api/appointments', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setMyAppointments(data.appointments || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingAppts(false);
    }
  };

  // Hold slot when clicked
  const handleSelectSlot = async (slot) => {
    if (!slot.available) return;

    try {
      const res = await fetch('/api/slots/hold', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          doctorId: selectedDoctor.id,
          date: selectedDate,
          startTime: slot.startTime,
          endTime: slot.endTime
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setBookingError(data.error || 'Could not hold slot.');
        return;
      }
      setSelectedSlot(slot);
      setActiveHold(data.hold);
      setBookingError(null);
    } catch (err) {
      setBookingError('Network error holding slot.');
    }
  };

  // Confirm booking
  const handleConfirmBooking = async (e) => {
    e.preventDefault();
    if (!selectedSlot || !symptoms.trim()) return;

    setBookingLoading(true);
    setBookingError(null);
    try {
      const res = await fetch('/api/appointments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          doctorId: selectedDoctor.id,
          appointmentDate: selectedDate,
          startTime: selectedSlot.startTime,
          endTime: selectedSlot.endTime,
          symptoms: symptoms.trim()
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setBookingError(data.error || 'Failed to confirm booking.');
        return;
      }

      setBookingSuccess(data);
      setSelectedSlot(null);
      setActiveHold(null);
      setSymptoms('');
      fetchAvailableSlots(selectedDoctor.id, selectedDate);
    } catch (err) {
      setBookingError(err.message);
    } finally {
      setBookingLoading(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Sub-Header Navigation Tabs */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Patient Portal</h1>
          <p className="text-sm text-slate-400">Search specialists, reserve time slots with live hold protection, & view AI visit summaries</p>
        </div>
        <div className="flex items-center bg-slate-900 p-1.5 rounded-xl border border-slate-800">
          <button
            onClick={() => setActiveTab('book')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition ${
              activeTab === 'book' ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/20' : 'text-slate-400 hover:text-white'
            }`}
          >
            Book Appointment
          </button>
          <button
            onClick={() => setActiveTab('appointments')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition ${
              activeTab === 'appointments' ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/20' : 'text-slate-400 hover:text-white'
            }`}
          >
            My Appointments & Care Plans
          </button>
        </div>
      </div>

      {activeTab === 'book' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left Column: Doctor Directory & Filters */}
          <div className="lg:col-span-4 space-y-6">
            <div className="glass-panel p-5 rounded-2xl space-y-4">
              <h3 className="text-sm font-bold text-slate-200 uppercase tracking-wider flex items-center gap-2">
                <Search className="w-4 h-4 text-cyan-400" />
                Search Specialists
              </h3>
              <div className="space-y-3">
                <input
                  type="text"
                  placeholder="Search doctor name or specialty..."
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    fetchDoctors(selectedSpecialization, e.target.value);
                  }}
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                />
                <select
                  value={selectedSpecialization}
                  onChange={(e) => {
                    setSelectedSpecialization(e.target.value);
                    fetchDoctors(e.target.value, searchQuery);
                  }}
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-cyan-500"
                >
                  <option value="">All Specializations</option>
                  {specializations.map((spec) => (
                    <option key={spec} value={spec}>{spec}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Doctor List */}
            <div className="space-y-3 max-h-[500px] overflow-y-auto pr-1">
              {doctors.map((doc) => (
                <div
                  key={doc.id}
                  onClick={() => setSelectedDoctor(doc)}
                  className={`p-4 rounded-2xl cursor-pointer transition glass-card ${
                    selectedDoctor?.id === doc.id ? 'border-cyan-500/80 bg-cyan-500/10' : ''
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <h4 className="font-bold text-slate-100 text-sm">{doc.name}</h4>
                      <span className="inline-block mt-1 text-[11px] font-semibold text-cyan-400 bg-cyan-500/10 px-2 py-0.5 rounded-full border border-cyan-500/20">
                        {doc.specialization}
                      </span>
                    </div>
                    <Stethoscope className="w-5 h-5 text-slate-500" />
                  </div>
                  <p className="text-xs text-slate-400 mt-2 line-clamp-2">{doc.bio}</p>
                  <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500 border-t border-slate-800/80 pt-2">
                    <span>Hours: {doc.working_start} - {doc.working_end}</span>
                    <span>{doc.slot_duration_mins}m slots</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right Column: Slot Selection & Booking Form */}
          <div className="lg:col-span-8 space-y-6">
            {selectedDoctor ? (
              <div className="glass-panel p-6 rounded-2xl space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
                  <div>
                    <h2 className="text-lg font-bold text-white flex items-center gap-2">
                      <Stethoscope className="w-5 h-5 text-cyan-400" />
                      Book Visit with {selectedDoctor.name}
                    </h2>
                    <p className="text-xs text-slate-400">{selectedDoctor.specialization} • {selectedDoctor.bio}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-cyan-400" />
                    <input
                      type="date"
                      value={selectedDate}
                      min={todayStr}
                      onChange={(e) => setSelectedDate(e.target.value)}
                      className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-cyan-500"
                    />
                  </div>
                </div>

                {/* Leave Warning Alert if Doctor is on leave */}
                {slotsData.isLeave ? (
                  <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-center gap-3">
                    <AlertTriangle className="w-5 h-5 flex-shrink-0" />
                    <div>
                      <strong>Doctor On Leave:</strong> {selectedDoctor.name} is unavailable on {selectedDate} ({slotsData.leaveReason || 'Personal Leave'}). Please choose another date above.
                    </div>
                  </div>
                ) : (
                  <>
                    {/* Time Slots Grid */}
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <label className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                          Select Available Time Slot
                        </label>
                        {activeHold && (
                          <SlotHoldTimer
                            expiresAt={activeHold.expiresAt}
                            onExpired={() => {
                              setSelectedSlot(null);
                              setActiveHold(null);
                              fetchAvailableSlots(selectedDoctor.id, selectedDate);
                            }}
                          />
                        )}
                      </div>

                      {loadingSlots ? (
                        <div className="p-8 text-center text-slate-500 text-xs">Loading doctor availability...</div>
                      ) : (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                          {slotsData.slots.map((slot) => (
                            <button
                              key={slot.startTime}
                              disabled={!slot.available}
                              onClick={() => handleSelectSlot(slot)}
                              className={`p-3 rounded-xl border text-xs font-semibold transition text-center ${
                                selectedSlot?.startTime === slot.startTime
                                  ? 'bg-cyan-500 text-slate-950 border-cyan-400 font-extrabold shadow-lg shadow-cyan-500/20'
                                  : slot.available
                                  ? 'bg-slate-900 border-slate-800 text-slate-200 hover:border-cyan-500/50 hover:bg-slate-800/80'
                                  : 'bg-slate-950/50 border-slate-900 text-slate-600 cursor-not-allowed line-through'
                              }`}
                            >
                              <div>{slot.startTime} - {slot.endTime}</div>
                              {!slot.available && (
                                <span className="text-[10px] block opacity-75">
                                  {slot.reason === 'BOOKED' ? 'Booked' : 'On Hold'}
                                </span>
                              )}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Booking Form & Symptom AI Input */}
                    {selectedSlot && (
                      <form onSubmit={handleConfirmBooking} className="space-y-5 pt-4 border-t border-slate-800 animate-fade-in">
                        <div>
                          <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">
                            Describe Your Symptoms & Reason for Visit <span className="text-cyan-400">*</span>
                          </label>
                          <textarea
                            rows={3}
                            required
                            placeholder="Describe your symptoms in detail (e.g. Chest tightness when exercising, dizziness for 3 days)..."
                            value={symptoms}
                            onChange={(e) => setSymptoms(e.target.value)}
                            className="w-full bg-slate-900 border border-slate-800 rounded-xl p-3 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                          />
                          <p className="text-[11px] text-slate-400 mt-1 flex items-center gap-1">
                            <ShieldCheck className="w-3.5 h-3.5 text-cyan-400" />
                            Our Gemini AI will generate a pre-visit clinical urgency report for {selectedDoctor.name}.
                          </p>
                        </div>

                        {bookingError && (
                          <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                            <AlertCircle className="w-4 h-4 flex-shrink-0 text-rose-400" />
                            <span>{bookingError}</span>
                          </div>
                        )}

                        <button
                          type="submit"
                          disabled={bookingLoading || !symptoms.trim()}
                          className="w-full py-3.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 font-bold text-sm hover:from-cyan-400 hover:to-blue-500 transition shadow-lg shadow-cyan-500/20 disabled:opacity-50"
                        >
                          {bookingLoading ? 'Securing Slot & Processing AI Summary...' : `Confirm Appointment for ${selectedDate} at ${selectedSlot.startTime}`}
                        </button>
                      </form>
                    )}
                  </>
                )}

                {/* Booking Success Confirmation Modal / Banner */}
                {bookingSuccess && (
                  <div className="p-6 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 space-y-4 animate-fade-in">
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-400">
                        <CheckCircle className="w-6 h-6" />
                      </div>
                      <div>
                        <h3 className="font-bold text-base text-emerald-300">Appointment Confirmed!</h3>
                        <p className="text-xs text-slate-300">Confirmation email and Google Calendar event have been generated.</p>
                      </div>
                    </div>

                    {bookingSuccess.preVisitSummary && (
                      <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-300">AI Pre-Visit Assessment</span>
                          <AIUrgencyBadge level={bookingSuccess.preVisitSummary.urgency_level} />
                        </div>
                        <p className="text-xs text-slate-300"><strong>Chief Complaint:</strong> {bookingSuccess.preVisitSummary.chief_complaint}</p>
                      </div>
                    )}

                    <button
                      onClick={() => {
                        setBookingSuccess(null);
                        setActiveTab('appointments');
                      }}
                      className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs hover:bg-emerald-400 transition"
                    >
                      View My Appointments & Care Plans
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="glass-panel p-12 rounded-2xl text-center text-slate-500">
                Select a doctor from the directory on the left to check availability.
              </div>
            )}
          </div>
        </div>
      ) : (
        /* My Appointments Tab */
        <div className="space-y-6">
          {loadingAppts ? (
            <div className="p-12 text-center text-slate-500 text-sm">Loading appointment records...</div>
          ) : myAppointments.length === 0 ? (
            <div className="glass-panel p-12 rounded-2xl text-center text-slate-400 space-y-3">
              <Calendar className="w-10 h-10 mx-auto text-slate-600" />
              <p className="text-sm font-semibold">No appointments found.</p>
              <button
                onClick={() => setActiveTab('book')}
                className="px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 font-bold text-xs"
              >
                Book Your First Visit
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {myAppointments.map((appt) => (
                <div key={appt.id} className="glass-panel p-6 rounded-2xl space-y-5 border border-slate-800">
                  {/* Status Header */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800/80 pb-4">
                    <div className="flex items-center gap-3">
                      <div className="p-3 rounded-xl bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
                        <Stethoscope className="w-6 h-6" />
                      </div>
                      <div>
                        <h3 className="font-bold text-base text-white">{appt.doctor_name}</h3>
                        <p className="text-xs text-cyan-400 font-medium">{appt.specialization}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <div className="text-xs font-bold text-slate-200">{appt.appointment_date}</div>
                        <div className="text-xs text-slate-400">{appt.start_time} - {appt.end_time}</div>
                      </div>
                      <span className={`px-3 py-1 rounded-full text-xs font-bold ${
                        appt.status === 'COMPLETED' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' :
                        appt.status === 'BOOKED' ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/30' :
                        'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                      }`}>
                        {appt.status}
                      </span>
                    </div>
                  </div>

                  {/* Pre-Visit AI Summary */}
                  {appt.urgency_level && (
                    <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-300">AI Pre-Visit Assessment</span>
                        <AIUrgencyBadge level={appt.urgency_level} />
                      </div>
                      <p className="text-xs text-slate-400"><strong>Chief Complaint:</strong> {appt.chief_complaint}</p>
                    </div>
                  )}

                  {/* AI Post-Visit Summary & Prescription (if Completed) */}
                  {appt.status === 'COMPLETED' && (
                    <div className="space-y-4 pt-2 border-t border-slate-800">
                      <div className="p-4 rounded-xl bg-cyan-950/30 border border-cyan-500/20 space-y-3">
                        <h4 className="text-xs font-bold text-cyan-300 uppercase tracking-wider flex items-center gap-2">
                          <FileText className="w-4 h-4 text-cyan-400" />
                          AI Patient-Friendly Visit Summary
                        </h4>
                        <p className="text-xs text-slate-200 leading-relaxed">{appt.patient_summary}</p>
                      </div>

                      {/* Medication Schedule Cards */}
                      {appt.medication_schedule?.length > 0 && (
                        <div className="space-y-2">
                          <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2">
                            <Pill className="w-4 h-4 text-emerald-400" />
                            Prescription & Medication Schedule
                          </h4>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {appt.medication_schedule.map((med, i) => (
                              <div key={i} className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 flex items-start gap-3">
                                <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400">
                                  <Pill className="w-4 h-4" />
                                </div>
                                <div className="text-xs space-y-1">
                                  <p className="font-bold text-slate-100">{med.med}</p>
                                  <p className="text-slate-400">Dosage: {med.dosage} • Time: <strong>{med.time}</strong></p>
                                  <p className="text-[11px] text-slate-500">{med.instruction}</p>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
