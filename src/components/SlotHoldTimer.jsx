import React, { useState, useEffect } from 'react';
import { Timer, AlertOctagon } from 'lucide-react';

export const SlotHoldTimer = ({ expiresAt, onExpired }) => {
  const [timeLeft, setTimeLeft] = useState(0);

  useEffect(() => {
    if (!expiresAt) return;

    const updateTimer = () => {
      const diff = Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000));
      setTimeLeft(diff);
      if (diff === 0 && onExpired) {
        onExpired();
      }
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [expiresAt, onExpired]);

  const mins = Math.floor(timeLeft / 60);
  const secs = timeLeft % 60;

  if (timeLeft <= 0) {
    return (
      <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-rose-500/20 text-rose-300 text-xs font-semibold border border-rose-500/30">
        <AlertOctagon className="w-4 h-4 animate-bounce" />
        Slot Hold Expired
      </div>
    );
  }

  return (
    <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-cyan-500/10 text-cyan-300 text-xs font-medium border border-cyan-500/30">
      <Timer className="w-4 h-4 animate-spin" style={{ animationDuration: '3s' }} />
      <span>Slot Held: <strong className="font-mono text-cyan-200">{mins}:{secs < 10 ? `0${secs}` : secs}</strong> remaining</span>
    </div>
  );
};
