import { ArrowLeft, Home, Layers } from 'lucide-react';
import { AppId, ChassisTheme } from '../types/phone';

interface BlackBerryNavBarProps {
  activeApp: AppId;
  showRecents: boolean;
  recentCount: number;
  chassisTheme: ChassisTheme;
  onBack: () => void;
  onHome: () => void;
  onToggleRecents: () => void;
  onKeyFeedback: (heavy?: boolean) => void;
}

export function BlackBerryNavBar({
  activeApp,
  showRecents,
  recentCount,
  chassisTheme,
  onBack,
  onHome,
  onToggleRecents,
  onKeyFeedback,
}: BlackBerryNavBarProps) {
  const isLightShell = chassisTheme === 'white';
  const barRingClass =
    chassisTheme === 'graphite'
      ? 'border-white/12 shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_2px_4px_rgba(0,0,0,0.6)]'
      : isLightShell
      ? 'border-black/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_1.5px_3px_rgba(0,0,0,0.22)]'
      : 'border-black/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_2px_3px_rgba(64,42,0,0.32)]';

  return (
    <nav
      aria-label="Hardware navigation keys"
      className={`shrink-0 mx-1.5 mt-1.5 h-[33px] rounded-[10px] bg-gradient-to-b from-[#23252c] via-[#17181e] to-[#111217] border ${barRingClass} grid grid-cols-3 items-center divide-x divide-white/10 overflow-hidden select-none`}
    >
      {/* Back Capacitive Key */}
      <button
        type="button"
        onPointerDown={(e) => {
          e.preventDefault();
          onKeyFeedback(true);
          onBack();
        }}
        aria-label="Back"
        className="h-full flex items-center justify-center text-white/80 hover:text-white active:bg-white/10 active:scale-95 transition-all cursor-pointer touch-manipulation"
      >
        <ArrowLeft className="w-[15px] h-[15px] stroke-[2.2]" />
      </button>

      {/* Center Home Capacitive Key */}
      <button
        type="button"
        onPointerDown={(e) => {
          e.preventDefault();
          onKeyFeedback(true);
          onHome();
        }}
        aria-label="Home"
        className={`h-full flex items-center justify-center active:bg-white/10 active:scale-95 transition-all cursor-pointer touch-manipulation ${
          activeApp === 'home' && !showRecents
            ? 'text-amber-300'
            : 'text-white/80 hover:text-white'
        }`}
      >
        <Home className="w-[15px] h-[15px] stroke-[2.2]" />
      </button>

      {/* Recent Apps Capacitive Key */}
      <button
        type="button"
        onPointerDown={(e) => {
          e.preventDefault();
          onKeyFeedback(true);
          onToggleRecents();
        }}
        aria-label="Recent apps"
        className={`relative h-full flex items-center justify-center active:bg-white/10 active:scale-95 transition-all cursor-pointer touch-manipulation ${
          showRecents ? 'text-amber-300 bg-white/[0.06]' : 'text-white/80 hover:text-white'
        }`}
      >
        <Layers className="w-[15px] h-[15px] stroke-[2.2]" />
        {recentCount > 0 && (
          <span className="ml-1 font-mono-tabular text-[9px] font-bold text-white/45">
            {recentCount}
          </span>
        )}
      </button>
    </nav>
  );
}
