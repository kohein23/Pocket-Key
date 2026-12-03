import { useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import { AppId } from '../types/phone';

interface StatusBarProps {
  activeApp: AppId;
  isMusicPlaying: boolean;
  use24HourClock: boolean;
  onGoHome: () => void;
  onOpenMusic: () => void;
  onLock: () => void;
}

export function StatusBar({ use24HourClock, onLock }: StatusBarProps) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 15000);
    return () => window.clearInterval(id);
  }, []);

  const rawHours = now.getHours();
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const displayTime = use24HourClock
    ? `${String(rawHours).padStart(2, '0')}:${minutes}`
    : `${rawHours % 12 || 12}:${minutes}`;

  const monthYear = now.toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
  });

  return (
    <header className="flex items-center justify-between px-4 pt-2.5 pb-1.5 shrink-0 select-none">
      {/* Left: Live Clock */}
      <span className="font-mono-tabular text-[12px] font-semibold tracking-tight text-white/95 w-14">
        {displayTime}
      </span>

      {/* Right: Month & Year + Lock Button */}
      <div className="flex items-center gap-2">
        <span className="font-mono-tabular text-[11px] font-medium text-white/80 whitespace-nowrap">
          {monthYear}
        </span>
        <button
          type="button"
          onClick={onLock}
          aria-label="Lock screen"
          title="Lock"
          className="w-6 h-6 rounded-full bg-white/[0.08] hover:bg-amber-400/20 border border-white/12 hover:border-amber-300/45 flex items-center justify-center text-white/75 hover:text-amber-300 active:scale-90 transition-all cursor-pointer"
        >
          <Lock className="w-3 h-3 stroke-[2.3]" />
        </button>
      </div>
    </header>
  );
}

