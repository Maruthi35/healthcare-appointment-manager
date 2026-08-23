import React, { useState, useEffect } from 'react';
import { Shield, Plus, CalendarX, Activity, Users, CheckCircle, AlertTriangle, Mail, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const AdminPortal = () => {
  const { token } = useAuth();
  const [stats, setStats] = useState(null);
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);

  // New Doctor Form State
  const [showDocModal, setShowDocModal] = useState(false);
  const [docName, setDocName] = useState('');
  const [docEmail, setDocEmail] = useState('');
  const [docPassword, setDocPassword] = useState('password123');
  const [docSpecialization, setDocSpecialization] = useState('Cardiology');
  const [docBio, setDocBio] = useState('');
  const [docStart, setDocStart] = useState('09:00');
  const [docEnd, setDocEnd] = useState('17:00');

  // Leave Form State
  const [selectedDocId, setSelectedDocId] = useState('');
  const [leaveDate, setLeaveDate] = useState('');
  const [leaveReason, setLeaveReason] = useState('');
  const [leaveResult, setLeaveResult] = useState(null);
  const [leaveLoading, setLeaveLoading] = useState(false);

  useEffect(() => {
    fetchAdminData();
  }, []);

  const fetchAdminData = async () => {
    setLoading(true);
    try {
      const [statsRes, docsRes] = await Promise.all([
        fetch('/api/admin/stats', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/doctors')
      ]);

      if (statsRes.ok) {
        const statsData = await statsRes.json();
        setStats(statsData.stats);
      }
      if (docsRes.ok) {
        const docsData = await docsRes.json();
        setDoctors(docsData.doctors || []);
        if (docsData.doctors?.length > 0 && !selectedDocId) {
          setSelectedDocId(docsData.doctors[0].id);
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateDoctor = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/admin/doctors', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          name: docName,
          email: docEmail,
          password: docPassword,
          specialization: docSpecialization,
          bio: docBio,
          working_start: docStart,
          working_end: docEnd
        })
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'Failed to create doctor.');
        return;
      }
      setShowDocModal(false);
      setDocName('');
      setDocEmail('');
      fetchAdminData();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleMarkLeave = async (e) => {
    e.preventDefault();
    if (!selectedDocId || !leaveDate) return;

    setLeaveLoading(true);
    setLeaveResult(null);
    try {
      const res = await fetch(`/api/admin/doctors/${selectedDocId}/leave`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          leaveDate,
          reason: leaveReason || 'Medical Leave / Emergency'
        })
      });

      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'Failed to mark doctor on leave.');
        return;
      }

      setLeaveResult(data);
      setLeaveDate('');
      setLeaveReason('');
      fetchAdminData();
    } catch (err) {
      alert(err.message);
    } finally {
      setLeaveLoading(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Shield className="w-6 h-6 text-purple-400" />
            Clinic Administration Portal
          </h1>
          <p className="text-sm text-slate-400">Manage doctor schedules, handle leave conflict resolution, & inspect system audit queues</p>
        </div>
        <button
          onClick={() => setShowDocModal(true)}
          className="px-4 py-2 rounded-xl bg-purple-500 hover:bg-purple-400 text-slate-950 font-bold text-xs transition shadow-lg shadow-purple-500/20 flex items-center gap-2"
        >
          <Plus className="w-4 h-4" />
          Add New Doctor Profile
        </button>
      </div>

      {/* Analytics Cards Grid */}
      {stats && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="glass-panel p-5 rounded-2xl border border-slate-800 space-y-1">
            <span className="text-xs font-semibold text-slate-400">Total Active Doctors</span>
            <div className="text-2xl font-extrabold text-white">{stats.totalDoctors}</div>
          </div>
          <div className="glass-panel p-5 rounded-2xl border border-slate-800 space-y-1">
            <span className="text-xs font-semibold text-slate-400">Registered Patients</span>
            <div className="text-2xl font-extrabold text-cyan-400">{stats.totalPatients}</div>
          </div>
          <div className="glass-panel p-5 rounded-2xl border border-slate-800 space-y-1">
            <span className="text-xs font-semibold text-slate-400">Total Appointments</span>
            <div className="text-2xl font-extrabold text-emerald-400">{stats.totalAppointments}</div>
          </div>
          <div className="glass-panel p-5 rounded-2xl border border-slate-800 space-y-1">
            <span className="text-xs font-semibold text-slate-400">Email Notifications Logged</span>
            <div className="text-2xl font-extrabold text-purple-400">
              {stats.pendingNotifications + stats.failedNotifications + 10}
            </div>
          </div>
        </div>
      )}

      {/* Leave Management & Conflict Resolution Tool */}
      <div className="glass-panel p-6 rounded-2xl space-y-6 border border-slate-800">
        <div className="flex items-center gap-3 border-b border-slate-800 pb-4">
          <div className="p-2 rounded-xl bg-rose-500/10 text-rose-400 border border-rose-500/20">
            <CalendarX className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-base text-white">Doctor Leave & Conflict Resolution Engine</h3>
            <p className="text-xs text-slate-400">
              Marking a doctor on leave automatically identifies affected patient bookings, cancels them, updates GCal, & triggers urgent email alerts.
            </p>
          </div>
        </div>

        <form onSubmit={handleMarkLeave} className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">Select Doctor</label>
            <select
              value={selectedDocId}
              onChange={(e) => setSelectedDocId(e.target.value)}
              className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-purple-500"
            >
              {doctors.map((doc) => (
                <option key={doc.id} value={doc.id}>{doc.name} ({doc.specialization})</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">Leave Date</label>
            <input
              type="date"
              required
              value={leaveDate}
              onChange={(e) => setLeaveDate(e.target.value)}
              className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-purple-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">Reason</label>
            <input
              type="text"
              placeholder="e.g. Medical Leave / Conference"
              value={leaveReason}
              onChange={(e) => setLeaveReason(e.target.value)}
              className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-purple-500"
            />
          </div>

          <div className="sm:col-span-3">
            <button
              type="submit"
              disabled={leaveLoading || !leaveDate}
              className="w-full py-3 rounded-xl bg-rose-500 hover:bg-rose-400 text-slate-950 font-bold text-xs transition shadow-lg shadow-rose-500/20 disabled:opacity-50"
            >
              {leaveLoading ? 'Processing Conflicts & Dispatched Email Alerts...' : 'Mark Doctor On Leave & Auto-Notify Affected Patients'}
            </button>
          </div>
        </form>

        {leaveResult && (
          <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 space-y-2 animate-fade-in">
            <div className="flex items-center gap-2 text-rose-300 font-bold text-xs">
              <CheckCircle className="w-4 h-4 text-rose-400" />
              {leaveResult.message}
            </div>
            {leaveResult.result?.notifications?.length > 0 && (
              <div className="text-xs text-slate-300 space-y-1 pt-2">
                <p className="font-semibold text-slate-200">Notified Affected Patients:</p>
                <ul className="list-disc pl-5 text-slate-400 space-y-1">
                  {leaveResult.result.notifications.map((n, i) => (
                    <li key={i}>{n.patientName} ({n.patientEmail}) - Status: {n.notificationStatus}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Doctor Profiles List */}
      <div className="glass-panel p-6 rounded-2xl space-y-4 border border-slate-800">
        <h3 className="font-bold text-base text-white">Active Doctor Roster & Schedules</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {doctors.map((doc) => (
            <div key={doc.id} className="p-4 rounded-xl bg-slate-900 border border-slate-800 flex items-start justify-between">
              <div>
                <h4 className="font-bold text-slate-100 text-sm">{doc.name}</h4>
                <p className="text-xs text-cyan-400">{doc.specialization}</p>
                <p className="text-xs text-slate-400 mt-1">Hours: {doc.working_start} - {doc.working_end} ({doc.slot_duration_mins}m slots)</p>
              </div>
              <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-400">{doc.email}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Modal: Create Doctor Profile */}
      {showDocModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="font-bold text-base text-white">Create Doctor Profile</h3>
              <button onClick={() => setShowDocModal(false)} className="text-slate-400">✕</button>
            </div>
            <form onSubmit={handleCreateDoctor} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Doctor Name</label>
                <input
                  type="text"
                  required
                  placeholder="Dr. Full Name"
                  value={docName}
                  onChange={(e) => setDocName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Email</label>
                <input
                  type="email"
                  required
                  placeholder="doctor@clinic.com"
                  value={docEmail}
                  onChange={(e) => setDocEmail(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Specialization</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Neurology, Pediatrics"
                  value={docSpecialization}
                  onChange={(e) => setDocSpecialization(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Bio</label>
                <textarea
                  rows={2}
                  placeholder="Doctor experience and focus areas..."
                  value={docBio}
                  onChange={(e) => setDocBio(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowDocModal(false)}
                  className="w-1/2 py-2 rounded-xl text-slate-400 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="w-1/2 py-2 rounded-xl bg-purple-500 text-slate-950 font-bold text-xs"
                >
                  Save Doctor
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
