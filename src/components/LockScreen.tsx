import { type PointerEvent, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Lock, Music, Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import { MusicTrack } from '../types/phone';

interface LockScreenProps {
  locked: boolean;
  use24HourClock: boolean;
  currentTrack: MusicTrack | null;
  isMusicPlaying: boolean;
  onUnlock: () => void;
  onTogglePlay: () => void;
  onPrevTrack: () => void;
  onNextTrack: () => void;
}

export function LockScreen({
  locked,
  use24HourClock,
  currentTrack,
  isMusicPlaying,
  onUnlock,
  onTogglePlay,
  onPrevTrack,
  onNextTrack,
}: LockScreenProps) {
  const [now, setNow] = useState(() => new Date());
  const [batteryText, setBatteryText] = useState<string | null>(null);
  const [burnInShift, setBurnInShift] = useState({ x: 0, y: 0 });
  const swipeStartYRef = useRef<number | null>(null);

  // Live clock + gentle OLED anti-burn-in micro pixel shift every minute
  useEffect(() => {
    if (!locked) return;
    setNow(new Date());
    const id = window.setInterval(() => {
      const next = new Date();
      setNow(next);
      const min = next.getMinutes();
      setBurnInShift({
        x: ((min % 5) - 2) * 2,
        y: ((Math.floor(min / 5) % 5) - 2) * 2,
      });
    }, 10000);
    return () => window.clearInterval(id);
  }, [locked]);

  // Real device battery level when supported
  useEffect(() => {
    if (!locked) return;
    const nav = navigator as Navigator & {
      getBattery?: () => Promise<{ level: number; charging: boolean }>;
    };
    if (typeof nav.getBattery !== 'function') return;
    let active = true;
    nav
      .getBattery()
      .then((b) => {
        if (!active) return;
        const pct = Math.round(b.level * 100);
        setBatteryText(b.charging ? `${pct}% ⚡` : `${pct}%`);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [locked]);

  const rawHours = now.getHours();
  const hoursStr = use24HourClock
    ? String(rawHours).padStart(2, '0')
    : String(rawHours % 12 || 12).padStart(2, '0');
  const minsStr = String(now.getMinutes()).padStart(2, '0');
  const meridiem = !use24HourClock ? (rawHours >= 12 ? 'PM' : 'AM') : null;

  const dateLabel = now.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    swipeStartYRef.current = e.clientY;
  };

  const handlePointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (swipeStartYRef.current === null) return;
    const dy = swipeStartYRef.current - e.clientY;
    swipeStartYRef.current = null;
    if (dy > 42) {
      onUnlock();
    }
  };

  return (
    <AnimatePresence>
      {locked && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Always-On Display Lock Screen"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.02 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          onPointerCancel={() => {
            swipeStartYRef.current = null;
          }}
          className="absolute inset-0 z-45 rounded-[20px] sm:rounded-[22px] overflow-hidden bg-[#000000] flex flex-col items-center justify-between px-5 py-6 select-none"
        >
          {/* Top Subtle Lock Indicator */}
          <div className="flex items-center gap-1.5 text-white/35">
            <Lock className="w-3 h-3" />
          </div>

          {/* Center: Minimalist OLED Always-On Display Clock & Date */}
          <div
            className="flex flex-col items-center justify-center transition-transform duration-700"
            style={{ transform: `translate(${burnInShift.x}px, ${burnInShift.y}px)` }}
          >
            <div className="flex items-baseline justify-center font-mono-tabular leading-none tracking-tight">
              <span className="text-[54px] sm:text-[58px] font-light text-white/88">
                {hoursStr}
              </span>
              <span className="text-[46px] sm:text-[50px] font-extralight text-amber-300/75 mx-0.5 -translate-y-0.5">
                :
              </span>
              <span className="text-[54px] sm:text-[58px] font-semibold text-amber-300/85">
                {minsStr}
              </span>
            </div>

            {/* Unboxed Date · Meridiem · Battery */}
            <div className="mt-2.5 flex items-center gap-2 text-[12px] font-medium text-white/55 tracking-wide">
              <span>{dateLabel}</span>
              {meridiem && (
                <>
                  <span aria-hidden="true" className="text-white/25">·</span>
                  <span className="font-mono-tabular">{meridiem}</span>
                </>
              )}
              {batteryText && (
                <>
                  <span aria-hidden="true" className="text-white/25">·</span>
                  <span className="font-mono-tabular text-white/50">{batteryText}</span>
                </>
              )}
            </div>

            {/* Optional AOD Live Music Glance (only when a track is loaded & playing) */}
            {currentTrack && isMusicPlaying && (
              <div className="mt-6 flex flex-col items-center gap-2 max-w-[240px]">
                <div className="flex items-center gap-1.5 text-[11.5px] text-white/65 max-w-full">
                  <Music className="w-3 h-3 text-emerald-400/80 shrink-0" />
                  <span className="truncate">{currentTrack.title}</span>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onPrevTrack();
                    }}
                    aria-label="Previous track"
                    className="w-8 h-8 rounded-full flex items-center justify-center text-white/50 hover:text-white active:scale-90 transition-all cursor-pointer"
                  >
                    <SkipBack className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onTogglePlay();
                    }}
                    aria-label={isMusicPlaying ? 'Pause' : 'Play'}
                    className="w-9 h-9 rounded-full border border-white/15 flex items-center justify-center text-white/80 hover:border-white/35 active:scale-90 transition-all cursor-pointer"
                  >
                    {isMusicPlaying ? (
                      <Pause className="w-3.5 h-3.5" />
                    ) : (
                      <Play className="w-3.5 h-3.5 ml-0.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onNextTrack();
                    }}
                    aria-label="Next track"
                    className="w-8 h-8 rounded-full flex items-center justify-center text-white/50 hover:text-white active:scale-90 transition-all cursor-pointer"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Bottom: Clean Tactile Unlock Action */}
          <button
            type="button"
            onClick={onUnlock}
            aria-label="Unlock phone"
            className="group flex flex-col items-center gap-1.5 py-1.5 px-5 rounded-xl text-white/45 hover:text-white/90 active:scale-95 transition-all cursor-pointer"
          >
            <span className="w-9 h-9 rounded-full border border-white/15 group-hover:border-amber-300/60 flex items-center justify-center transition-colors">
              <Lock className="w-3.5 h-3.5 text-amber-300/75 group-hover:text-amber-300" />
            </span>
            <span className="font-mono-tabular text-[10px] tracking-widest uppercase text-white/40 group-hover:text-white/75">
              Unlock
            </span>
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
