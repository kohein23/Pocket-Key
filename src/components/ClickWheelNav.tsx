import { type PointerEvent, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Home } from 'lucide-react';
import { AppId, ChassisTheme } from '../types/phone';

export type WheelDirection = 'up' | 'down' | 'left' | 'right' | 'select';

interface ClickWheelNavProps {
  activeApp: AppId;
  chassisTheme: ChassisTheme;
  onBack: () => void;
  onHome: () => void;
  onWheelAction: (action: WheelDirection) => void;
  onKeyFeedback: (heavy?: boolean) => void;
  onWheelTick: () => void;
}

const STEP_RADIANS = (34 * Math.PI) / 180; // ~34° per rotational scroll click

export function ClickWheelNav({
  activeApp,
  chassisTheme,
  onBack,
  onHome,
  onWheelAction,
  onKeyFeedback,
  onWheelTick,
}: ClickWheelNavProps) {
  const [activeZone, setActiveZone] = useState<WheelDirection | null>(null);
  const wheelRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const startZoneRef = useRef<WheelDirection | null>(null);
  const lastAngleRef = useRef<number | null>(null);
  const accumAngleRef = useRef<number>(0);
  const didRotateRef = useRef<boolean>(false);
  const repeatTimeoutRef = useRef<number | null>(null);
  const repeatIntervalRef = useRef<number | null>(null);

  const clearRepeat = () => {
    if (repeatTimeoutRef.current !== null) {
      window.clearTimeout(repeatTimeoutRef.current);
      repeatTimeoutRef.current = null;
    }
    if (repeatIntervalRef.current !== null) {
      window.clearInterval(repeatIntervalRef.current);
      repeatIntervalRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearRepeat();
  }, []);

  const classifyPoint = (
    clientX: number,
    clientY: number
  ): { zone: WheelDirection; angle: number; distRatio: number } | null => {
    const el = wheelRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const radius = rect.width / 2;
    const dist = Math.hypot(dx, dy);
    const distRatio = dist / radius;
    const angle = Math.atan2(dy, dx);

    // Inner 40% radius = Center Select (OK) button
    if (distRatio <= 0.42) {
      return { zone: 'select', angle, distRatio };
    }

    // Outer wheel quadrants: Up / Down / Left / Right
    if (Math.abs(dx) > Math.abs(dy)) {
      return { zone: dx < 0 ? 'left' : 'right', angle, distRatio };
    }
    return { zone: dy < 0 ? 'up' : 'down', angle, distRatio };
  };

  const handleWheelPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const hit = classifyPoint(e.clientX, e.clientY);
    if (!hit) return;

    pointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    startZoneRef.current = hit.zone;
    setActiveZone(hit.zone);
    lastAngleRef.current = hit.angle;
    accumAngleRef.current = 0;
    didRotateRef.current = false;

    clearRepeat();

    // Hold-to-repeat on Up/Down if user presses and holds without rotating
    if (hit.zone === 'up' || hit.zone === 'down') {
      const heldDir = hit.zone;
      repeatTimeoutRef.current = window.setTimeout(() => {
        if (didRotateRef.current) return;
        onWheelTick();
        onWheelAction(heldDir);
        repeatIntervalRef.current = window.setInterval(() => {
          if (didRotateRef.current) {
            clearRepeat();
            return;
          }
          onWheelTick();
          onWheelAction(heldDir);
        }, 125);
      }, 340);
    }
  };

  const handleWheelPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    if (startZoneRef.current === 'select') return;

    const hit = classifyPoint(e.clientX, e.clientY);
    if (!hit || hit.distRatio < 0.32) return;

    if (lastAngleRef.current !== null) {
      let delta = hit.angle - lastAngleRef.current;
      // Wrap across -PI / +PI seam
      if (delta > Math.PI) delta -= Math.PI * 2;
      if (delta < -Math.PI) delta += Math.PI * 2;

      accumAngleRef.current += delta;
      lastAngleRef.current = hit.angle;

      if (Math.abs(accumAngleRef.current) >= STEP_RADIANS) {
        didRotateRef.current = true;
        clearRepeat();
        const dir: WheelDirection = accumAngleRef.current > 0 ? 'down' : 'up';
        accumAngleRef.current %= STEP_RADIANS;
        setActiveZone(dir);
        onWheelTick();
        onWheelAction(dir);
      }
    }
  };

  const finishWheelPointer = (e: PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    if (pointerIdRef.current !== e.pointerId) return;
    pointerIdRef.current = null;
    clearRepeat();

    const zone = startZoneRef.current;
    const rotated = didRotateRef.current;

    startZoneRef.current = null;
    lastAngleRef.current = null;
    accumAngleRef.current = 0;
    didRotateRef.current = false;
    setActiveZone(null);

    // Fire crisp single press if user tapped a direction or center OK without rotating
    if (!cancelled && !rotated && zone) {
      onKeyFeedback(zone === 'select');
      onWheelAction(zone);
    }
  };

  const isLightShell = chassisTheme === 'white';
  const wellShadow =
    chassisTheme === 'graphite'
      ? 'bg-[#0e1015] ring-1 ring-white/12 shadow-[inset_0_2px_6px_rgba(0,0,0,0.9),0_1px_0_rgba(255,255,255,0.08)]'
      : isLightShell
      ? 'bg-[#d5d5cf] ring-1 ring-black/15 shadow-[inset_0_2px_5px_rgba(0,0,0,0.22),0_1px_0_rgba(255,255,255,0.9)]'
      : chassisTheme === 'orange'
      ? 'bg-[#b64809] ring-1 ring-black/25 shadow-[inset_0_2px_5px_rgba(67,20,7,0.55),0_1px_0_rgba(254,215,170,0.35)]'
      : chassisTheme === 'emerald'
      ? 'bg-[#0d6e31] ring-1 ring-black/25 shadow-[inset_0_2px_5px_rgba(5,46,22,0.55),0_1px_0_rgba(187,247,208,0.3)]'
      : 'bg-[#bd8e0b] ring-1 ring-black/25 shadow-[inset_0_2px_5px_rgba(74,47,0,0.48),0_1px_0_rgba(255,235,140,0.48)]';

  const flankKeyClass =
    chassisTheme === 'graphite'
      ? 'border-white/12 shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_2px_5px_rgba(0,0,0,0.65)]'
      : isLightShell
      ? 'border-black/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_1.5px_3px_rgba(0,0,0,0.24)]'
      : 'border-black/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_2px_4px_rgba(48,30,0,0.35)]';

  return (
    <nav
      aria-label="Click wheel and hardware navigation"
      className="shrink-0 mx-2 mt-2.5 mb-1.5 flex items-center justify-between gap-2.5 select-none"
    >
      {/* Left Flank: Tactile Hardware BACK Button */}
      <button
        type="button"
        onPointerDown={(e) => {
          e.preventDefault();
          onKeyFeedback(true);
          onBack();
        }}
        aria-label="Back"
        className={`flex-1 max-w-[100px] h-[40px] sm:h-[42px] rounded-[13px] bg-gradient-to-b from-[#272a33] via-[#191b22] to-[#121319] border ${flankKeyClass} flex items-center justify-center gap-1.5 text-white/85 hover:text-white active:translate-y-[1px] active:brightness-95 transition-all cursor-pointer touch-manipulation`}
      >
        <ArrowLeft className="w-[15px] h-[15px] stroke-[2.3]" />
        <span className="font-mono-tabular text-[10px] font-bold tracking-wider uppercase text-white/65">
          Back
        </span>
      </button>

      {/* Center: Enlarged iPod-Style Tactile Click Wheel (4-Way + Rotational Scroll + Center OK) */}
      <div className={`p-[3.5px] rounded-full shrink-0 ${wellShadow}`}>
        <div
          ref={wheelRef}
          role="group"
          aria-label="iPod navigation wheel"
          onPointerDown={handleWheelPointerDown}
          onPointerMove={handleWheelPointerMove}
          onPointerUp={(e) => finishWheelPointer(e, false)}
          onPointerCancel={(e) => finishWheelPointer(e, true)}
          className="relative w-[96px] h-[96px] sm:w-[102px] sm:h-[102px] rounded-full bg-[radial-gradient(circle_at_35%_28%,#313440_0%,#1c1e26_55%,#121318_100%)] border border-white/14 shadow-[inset_0_1px_1.5px_rgba(255,255,255,0.18),0_2px_7px_rgba(0,0,0,0.68)] flex items-center justify-center cursor-pointer touch-none"
        >
          {/* Subtle Concentric Matte Track Groove */}
          <div
            className="absolute inset-[7px] rounded-full border border-white/[0.06] pointer-events-none"
            aria-hidden="true"
          />

          {/* Directional Pressed Quadrant Glow */}
          {activeZone && activeZone !== 'select' && (
            <span
              aria-hidden="true"
              className={`absolute pointer-events-none rounded-full bg-amber-300/22 blur-[4px] ${
                activeZone === 'up'
                  ? 'top-1.5 left-1/2 -translate-x-1/2 w-8 h-4'
                  : activeZone === 'down'
                  ? 'bottom-1.5 left-1/2 -translate-x-1/2 w-8 h-4'
                  : activeZone === 'left'
                  ? 'left-1.5 top-1/2 -translate-y-1/2 w-4 h-8'
                  : 'right-1.5 top-1/2 -translate-y-1/2 w-4 h-8'
              }`}
            />
          )}

          {/* Top Arrow (Up) */}
          <ChevronUp
            aria-hidden="true"
            className={`absolute top-[6px] left-1/2 -translate-x-1/2 w-[15px] h-[15px] stroke-[2.6] pointer-events-none transition-colors ${
              activeZone === 'up' ? 'text-amber-300 scale-110' : 'text-white/60'
            }`}
          />

          {/* Bottom Arrow (Down) */}
          <ChevronDown
            aria-hidden="true"
            className={`absolute bottom-[6px] left-1/2 -translate-x-1/2 w-[15px] h-[15px] stroke-[2.6] pointer-events-none transition-colors ${
              activeZone === 'down' ? 'text-amber-300 scale-110' : 'text-white/60'
            }`}
          />

          {/* Left Arrow (Left) */}
          <ChevronLeft
            aria-hidden="true"
            className={`absolute left-[6px] top-1/2 -translate-y-1/2 w-[15px] h-[15px] stroke-[2.6] pointer-events-none transition-colors ${
              activeZone === 'left' ? 'text-amber-300 scale-110' : 'text-white/60'
            }`}
          />

          {/* Right Arrow (Right) */}
          <ChevronRight
            aria-hidden="true"
            className={`absolute right-[6px] top-1/2 -translate-y-1/2 w-[15px] h-[15px] stroke-[2.6] pointer-events-none transition-colors ${
              activeZone === 'right' ? 'text-amber-300 scale-110' : 'text-white/60'
            }`}
          />

          {/* Center Tactile Select (OK) Button */}
          <div
            aria-hidden="true"
            className={`w-[36px] h-[36px] sm:w-[38px] sm:h-[38px] rounded-full border transition-all pointer-events-none flex items-center justify-center ${
              activeZone === 'select'
                ? 'scale-92 bg-gradient-to-b from-[#171920] to-[#262933] border-amber-300/60 shadow-[inset_0_2px_4px_rgba(0,0,0,0.85)]'
                : 'bg-gradient-to-b from-[#2f333f] via-[#22252e] to-[#171920] border-white/15 shadow-[inset_0_1px_1px_rgba(255,255,255,0.22),0_1.5px_3px_rgba(0,0,0,0.7)]'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full transition-colors ${
                activeZone === 'select' ? 'bg-amber-300' : 'bg-white/25'
              }`}
            />
          </div>
        </div>
      </div>

      {/* Right Flank: Tactile Hardware HOME Button */}
      <button
        type="button"
        onPointerDown={(e) => {
          e.preventDefault();
          onKeyFeedback(true);
          onHome();
        }}
        aria-label="Home"
        className={`flex-1 max-w-[100px] h-[40px] sm:h-[42px] rounded-[13px] bg-gradient-to-b from-[#272a33] via-[#191b22] to-[#121319] border ${flankKeyClass} flex items-center justify-center gap-1.5 active:translate-y-[1px] active:brightness-95 transition-all cursor-pointer touch-manipulation ${
          activeApp === 'home' ? 'text-amber-300' : 'text-white/85 hover:text-white'
        }`}
      >
        <Home className="w-[15px] h-[15px] stroke-[2.3]" />
        <span
          className={`font-mono-tabular text-[10px] font-bold tracking-wider uppercase ${
            activeApp === 'home' ? 'text-amber-300/90' : 'text-white/65'
          }`}
        >
          Home
        </span>
      </button>
    </nav>
  );
}
