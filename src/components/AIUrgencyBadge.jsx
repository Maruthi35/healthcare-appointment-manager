import React from 'react';
import { AlertTriangle, AlertCircle, CheckCircle2 } from 'lucide-react';

export const AIUrgencyBadge = ({ level }) => {
  const normalized = (level || 'Low').toUpperCase();

  if (normalized.includes('HIGH')) {
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-rose-500/10 text-rose-400 border border-rose-500/30">
        <AlertTriangle className="w-3.5 h-3.5" />
        High Urgency (Priority Visit)
      </span>
    );
  }

  if (normalized.includes('MED')) {
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/30">
        <AlertCircle className="w-3.5 h-3.5" />
        Medium Urgency
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
      <CheckCircle2 className="w-3.5 h-3.5" />
      Low Urgency (Routine)
    </span>
  );
};
