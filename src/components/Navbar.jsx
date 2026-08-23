import React, { useState } from 'react';
import { Activity, User, Shield, Stethoscope, LogOut, Mail, RefreshCw, ChevronDown } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { MailboxInspector } from './MailboxInspector';

export const Navbar = ({ activeTab, setActiveTab }) => {
  const { user, logout, demoAccounts, switchDemoRole } = useAuth();
  const [isMailboxOpen, setIsMailboxOpen] = useState(false);
  const [showDemoMenu, setShowDemoMenu] = useState(false);

  const roleColors = {
    PATIENT: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
    DOCTOR: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20',
    ADMIN: 'bg-purple-500/10 text-purple-400 border-purple-500/20',
  };

  return (
    <>
      <header className="sticky top-0 z-40 glass-panel border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            {/* Brand Logo */}
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-cyan-600 to-blue-500 flex items-center justify-center shadow-lg shadow-cyan-500/20">
                <Activity className="w-6 h-6 text-white" />
              </div>
              <div>
                <span className="font-extrabold text-lg tracking-tight bg-gradient-to-r from-white via-slate-100 to-cyan-400 bg-clip-text text-transparent">
                  CareSync <span className="text-cyan-400">AI</span>
                </span>
                <span className="block text-[10px] text-slate-400 font-medium tracking-wide">
                  Healthcare & Appointment Platform
                </span>
              </div>
            </div>

            {/* Quick Demo Role Switcher Toolbar */}
            <div className="hidden lg:flex items-center gap-2 bg-slate-900/80 p-1.5 rounded-xl border border-slate-800">
              <span className="text-[11px] font-semibold text-slate-400 px-2 flex items-center gap-1">
                <RefreshCw className="w-3 h-3 text-cyan-400" />
                Demo Evaluator Role:
              </span>
              {demoAccounts.slice(0, 4).map((acc) => (
                <button
                  key={acc.id}
                  onClick={() => switchDemoRole(acc)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 ${
                    user?.id === acc.id
                      ? 'bg-cyan-500 text-slate-950 font-bold shadow-md shadow-cyan-500/20'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  {acc.role === 'ADMIN' && <Shield className="w-3 h-3" />}
                  {acc.role === 'DOCTOR' && <Stethoscope className="w-3 h-3" />}
                  {acc.role === 'PATIENT' && <User className="w-3 h-3" />}
                  {acc.name.split(' ')[0]} ({acc.role.slice(0, 3)})
                </button>
              ))}
            </div>

            {/* Actions & Profile */}
            <div className="flex items-center gap-3">
              {/* Mailbox Audit Log Inspector Button */}
              <button
                onClick={() => setIsMailboxOpen(true)}
                className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-300 text-xs font-medium transition"
                title="Inspect system emails and notifications"
              >
                <Mail className="w-4 h-4 text-cyan-400" />
                <span className="hidden sm:inline">Mailbox Inspector</span>
              </button>

              {user && (
                <div className="flex items-center gap-3 pl-3 border-l border-slate-800">
                  <div className="text-right hidden sm:block">
                    <p className="text-xs font-bold text-slate-200">{user.name}</p>
                    <span className={`inline-block text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${roleColors[user.role]}`}>
                      {user.role}
                    </span>
                  </div>
                  <button
                    onClick={logout}
                    className="p-2 text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-xl transition"
                    title="Log Out"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <MailboxInspector isOpen={isMailboxOpen} onClose={() => setIsMailboxOpen(false)} />
    </>
  );
};
