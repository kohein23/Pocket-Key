import {
  BatteryCharging,
  Home,
  Maximize2,
  Minimize2,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { AppId } from '../types/phone';
import { useOnlineStatus } from '../hooks/usePWAInstall';

interface ScreenDockProps {
  activeApp: AppId;
  soundEnabled: boolean;
  dimmed: boolean;
  isFullscreen: boolean;
  fullscreenSupported: boolean;
  onToggleSound: () => void;
  onToggleDim: () => void;
  onToggleFullscreen: () => void;
  onPrimaryAction: () => void;
}

export function ScreenDock({
  activeApp,
  soundEnabled,
  dimmed,
  isFullscreen,
  fullscreenSupported,
  onToggleSound,
  onToggleDim,
  onToggleFullscreen,
  onPrimaryAction,
}: ScreenDockProps) {
  const isHome = activeApp === 'home';
  const isOnline = useOnlineStatus();

  return (
    <div className="px-3.5 pb-2.5 pt-1.5 shrink-0">
      <div className="flex items-center justify-between h-12 pl-2.5 pr-1.5 rounded-full bg-[#1c1d23]/95 border border-white/10 shadow-[0_8px_24px_rgba(0,0,0,0.65)]">
        {/* Icon-only Hardware Controls */}
        <div className="flex items-center gap-1 text-white/80">
          <div className="flex items-center px-1" title={isOnline ? 'Online' : 'Offline'}>
            {isOnline ? (
              <Wifi className="w-3.5 h-3.5 text-white/85" />
            ) : (
              <WifiOff className="w-3.5 h-3.5 text-amber-400" />
            )}
          </div>

          <span className="h-3.5 w-px bg-white/15" aria-hidden="true" />

          <div className="flex items-center px-1" title="Battery">
            <BatteryCharging className="w-4 h-4 text-white/85" />
          </div>

          <span className="h-3.5 w-px bg-white/15" aria-hidden="true" />

          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'Mute key sound' : 'Enable key sound'}
            className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-full hover:bg-white/10 active:scale-95 transition-all text-white/80 hover:text-white cursor-pointer"
          >
            {soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-white/40" />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleDim}
            aria-label="Toggle display brightness"
            className={`min-w-[32px] min-h-[32px] flex items-center justify-center rounded-full hover:bg-white/10 active:scale-95 transition-all cursor-pointer ${
              dimmed ? 'text-amber-300' : 'text-white/80 hover:text-white'
            }`}
          >
            <Sun className="w-3.5 h-3.5" />
          </button>

          {fullscreenSupported && (
            <button
              type="button"
              onClick={onToggleFullscreen}
              aria-label={isFullscreen ? 'Exit full view' : 'Enter full view'}
              className={`min-w-[32px] min-h-[32px] flex items-center justify-center rounded-full hover:bg-white/10 active:scale-95 transition-all cursor-pointer ${
                isFullscreen ? 'text-amber-300' : 'text-white/80 hover:text-white'
              }`}
            >
              {isFullscreen ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
            </button>
          )}
        </div>

        {/* Right Electric Blue Pill */}
        <button
          type="button"
          onClick={onPrimaryAction}
          className="h-9 px-4 rounded-full bg-gradient-to-r from-[#2563eb] via-[#2b7fff] to-[#38bdf8] text-white font-semibold text-[12px] tracking-tight flex items-center gap-1.5 shadow-[0_2px_14px_rgba(43,127,255,0.45)] hover:brightness-110 active:scale-95 transition-all whitespace-nowrap shrink-0 cursor-pointer"
        >
          {isHome ? (
            <>
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI</span>
            </>
          ) : (
            <>
              <Home className="w-3.5 h-3.5" />
              <span>Home</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
