import React, { useState } from 'react';
import { Activity, Shield, Stethoscope, User, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const AuthModal = () => {
  const { login, register, demoAccounts, switchDemoRole } = useAuth();
  const [isRegister, setIsRegister] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('password123');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState('PATIENT');
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (isRegister) {
        await register(name, email, password, phone, role);
      } else {
        await login(email, password);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-slate-950">
      <div className="w-full max-w-md space-y-6">
        {/* Logo */}
        <div className="text-center space-y-2">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-cyan-600 to-blue-500 flex items-center justify-center mx-auto shadow-xl shadow-cyan-500/20">
            <Activity className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-white">CareSync AI</h1>
          <p className="text-xs text-slate-400">Healthcare Appointment & AI Follow-up Platform</p>
        </div>

        {/* Card */}
        <div className="glass-panel p-8 rounded-3xl space-y-6 border border-slate-800 shadow-2xl">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h2 className="font-bold text-lg text-white">
              {isRegister ? 'Create Patient Account' : 'Sign In'}
            </h2>
            <button
              onClick={() => {
                setIsRegister(!isRegister);
                setError(null);
              }}
              className="text-xs font-semibold text-cyan-400 hover:underline"
            >
              {isRegister ? 'Already registered? Sign In' : 'Need an account? Register'}
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {isRegister && (
              <div>
                <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  placeholder="John Doe"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-cyan-500"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-1">Email Address</label>
              <input
                type="email"
                required
                placeholder="user@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-1">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-cyan-500"
              />
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 font-bold text-xs hover:from-cyan-400 hover:to-blue-500 transition shadow-lg shadow-cyan-500/20 disabled:opacity-50"
            >
              {loading ? 'Authenticating...' : isRegister ? 'Register Account' : 'Sign In'}
            </button>
          </form>

          {/* Evaluator Quick Demo Accounts */}
          <div className="pt-4 border-t border-slate-800 space-y-3">
            <span className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider block text-center">
              ⚡ Instant Demo Evaluation Login
            </span>
            <div className="grid grid-cols-3 gap-2">
              <button
                onClick={() => switchDemoRole({ email: 'alice.smith@example.com' })}
                className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 hover:border-emerald-500/50 text-center transition"
              >
                <User className="w-4 h-4 text-emerald-400 mx-auto mb-1" />
                <span className="block text-[11px] font-bold text-slate-200">Patient</span>
                <span className="block text-[9px] text-slate-400">Alice Smith</span>
              </button>

              <button
                onClick={() => switchDemoRole({ email: 'sarah.jenkins@clinic.com' })}
                className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 hover:border-cyan-500/50 text-center transition"
              >
                <Stethoscope className="w-4 h-4 text-cyan-400 mx-auto mb-1" />
                <span className="block text-[11px] font-bold text-slate-200">Doctor</span>
                <span className="block text-[9px] text-slate-400">Dr. Jenkins</span>
              </button>

              <button
                onClick={() => switchDemoRole({ email: 'admin@clinic.com' })}
                className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 hover:border-purple-500/50 text-center transition"
              >
                <Shield className="w-4 h-4 text-purple-400 mx-auto mb-1" />
                <span className="block text-[11px] font-bold text-slate-200">Admin</span>
                <span className="block text-[9px] text-slate-400">Clinic Admin</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
