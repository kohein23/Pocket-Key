import { useEffect, useRef, useState } from 'react';
import { ArrowBigUp, CornerDownLeft, Delete, Globe, Home } from 'lucide-react';
import { AppId, ChassisTheme, KeyboardLang, VirtualKeyEvent } from '../types/phone';

interface PhysicalKeyboardProps {
  activeApp: AppId;
  lang: KeyboardLang;
  chassisTheme?: ChassisTheme;
  onToggleLang: () => void;
  pressedPhysicalKey: string | null;
  onKey: (event: VirtualKeyEvent) => void;
  onKeyFeedback: (heavy?: boolean) => void;
}

interface KeyDef {
  id: string;
  en: string;
  enSym: string;
  enFn: string;
  mm: string;
  mmShift: string;
  mmSym: string;
  mmFn: string;
  calc?: string;
}

const ROW_1: KeyDef[] = [
  { id: 'q', en: 'q', enSym: '1', enFn: '~', mm: 'ဆ', mmShift: 'ဈ', mmSym: '၁', mmFn: 'ဣ', calc: '1' },
  { id: 'w', en: 'w', enSym: '2', enFn: '`', mm: 'တ', mmShift: 'ဝ', mmSym: '၂', mmFn: 'ဤ', calc: '2' },
  { id: 'e', en: 'e', enSym: '3', enFn: '|', mm: 'န', mmShift: 'ရ', mmSym: '၃', mmFn: 'ဧ', calc: '3' },
  { id: 'r', en: 'r', enSym: '4', enFn: '•', mm: 'မ', mmShift: 'ဟ', mmSym: '၄', mmFn: 'ဩ', calc: '4' },
  { id: 't', en: 't', enSym: '5', enFn: '√', mm: 'အ', mmShift: 'ယ', mmSym: '၅', mmFn: 'ဪ', calc: '5' },
  { id: 'y', en: 'y', enSym: '6', enFn: '^', mm: 'ပ', mmShift: 'ဂ', mmSym: '၆', mmFn: '၌', calc: '6' },
  { id: 'u', en: 'u', enSym: '7', enFn: '°', mm: 'က', mmShift: 'ဒ', mmSym: '၇', mmFn: '၍', calc: '7' },
  { id: 'i', en: 'i', enSym: '8', enFn: '[', mm: 'င', mmShift: 'ဓ', mmSym: '၈', mmFn: '၎', calc: '8' },
  { id: 'o', en: 'o', enSym: '9', enFn: ']', mm: 'သ', mmShift: 'ဗ', mmSym: '၉', mmFn: '၏', calc: '9' },
  { id: 'p', en: 'p', enSym: '0', enFn: '%', mm: 'စ', mmShift: 'ဇ', mmSym: '၀', mmFn: 'ဿ', calc: '0' },
];

const ROW_2: KeyDef[] = [
  { id: 'a', en: 'a', enSym: '*', enFn: '×', mm: 'ေ', mmShift: 'ဲ', mmSym: '*', mmFn: 'ၑ', calc: '*' },
  { id: 's', en: 's', enSym: '/', enFn: '÷', mm: 'ျ', mmShift: 'ှ', mmSym: '/', mmFn: 'ဎ', calc: '/' },
  { id: 'd', en: 'd', enSym: '+', enFn: '±', mm: 'ိ', mmShift: 'ီ', mmSym: '+', mmFn: 'ဩ', calc: '+' },
  { id: 'f', en: 'f', enSym: '-', enFn: '_', mm: '်', mmShift: '္', mmSym: '-', mmFn: '၎င်း', calc: '-' },
  { id: 'g', en: 'g', enSym: '=', enFn: '≠', mm: 'ါ', mmShift: 'ွ', mmSym: '=', mmFn: '‘', calc: '=' },
  { id: 'h', en: 'h', enSym: '(', enFn: '{', mm: '့', mmShift: 'ံ', mmSym: '(', mmFn: '’', calc: '(' },
  { id: 'j', en: 'j', enSym: ')', enFn: '}', mm: 'ြ', mmShift: '၊', mmSym: ')', mmFn: '“', calc: ')' },
  { id: 'k', en: 'k', enSym: ':', enFn: '<', mm: 'ု', mmShift: 'ဍ', mmSym: ':', mmFn: '”', calc: '%' },
  { id: 'l', en: 'l', enSym: ';', enFn: '>', mm: 'ူ', mmShift: 'ဋ', mmSym: ';', mmFn: '၊', calc: '.' },
  { id: 'apos', en: "'", enSym: '"', enFn: '\\', mm: 'း', mmShift: '။', mmSym: '"', mmFn: '။', calc: 'C' },
];

const ROW_3: KeyDef[] = [
  { id: 'z', en: 'z', enSym: '!', enFn: '¡', mm: 'ဖ', mmShift: 'ဥ', mmSym: '!', mmFn: 'ဋ' },
  { id: 'x', en: 'x', enSym: '?', enFn: '¿', mm: 'ထ', mmShift: 'ဌ', mmSym: '?', mmFn: 'ဌ' },
  { id: 'c', en: 'c', enSym: '@', enFn: '©', mm: 'ခ', mmShift: 'ဃ', mmSym: '@', mmFn: 'ဍ', calc: 'C' },
  { id: 'v', en: 'v', enSym: '#', enFn: '€', mm: 'လ', mmShift: 'ဠ', mmSym: '#', mmFn: 'ဎ' },
  { id: 'b', en: 'b', enSym: '$', enFn: '£', mm: 'ဘ', mmShift: 'ဦ', mmSym: '$', mmFn: 'ဏ' },
  { id: 'n', en: 'n', enSym: '&', enFn: '¥', mm: 'ည', mmShift: 'ဉ', mmSym: '&', mmFn: 'ဉ' },
  { id: 'm', en: 'm', enSym: ',', enFn: '…', mm: 'ာ', mmShift: 'ဏ', mmSym: ',', mmFn: '၊' },
];

export function PhysicalKeyboard({
  activeApp,
  lang,
  chassisTheme = 'yellow',
  onToggleLang,
  pressedPhysicalKey,
  onKey,
  onKeyFeedback,
}: PhysicalKeyboardProps) {
  const [shiftMode, setShiftMode] = useState<'off' | 'once' | 'caps'>('off');
  const [layer, setLayer] = useState<'alpha' | 'sym' | 'fn'>('alpha');
  const lastShiftTapRef = useRef<number>(0);
  const repeatTimerRef = useRef<number | null>(null);
  const repeatIntervalRef = useRef<number | null>(null);

  const isMyanmar = lang === 'mm';
  const isCalcMode = activeApp === 'calculator' && layer === 'alpha';

  const stopBackspaceRepeat = () => {
    if (repeatTimerRef.current) {
      window.clearTimeout(repeatTimerRef.current);
      repeatTimerRef.current = null;
    }
    if (repeatIntervalRef.current) {
      window.clearInterval(repeatIntervalRef.current);
      repeatIntervalRef.current = null;
    }
  };

  useEffect(() => {
    return () => stopBackspaceRepeat();
  }, []);

  const handleShiftPress = () => {
    onKeyFeedback(true);
    const now = Date.now();
    if (shiftMode === 'once' && now - lastShiftTapRef.current < 360) {
      setShiftMode('caps');
    } else if (shiftMode === 'off') {
      setShiftMode('once');
    } else {
      setShiftMode('off');
    }
    lastShiftTapRef.current = now;
    if (layer !== 'alpha') {
      setLayer('alpha');
    }
  };

  const handleCharPress = (def: KeyDef) => {
    onKeyFeedback(false);

    let output: string;
    if (isMyanmar) {
      if (layer === 'sym') {
        output = def.mmSym;
      } else if (layer === 'fn') {
        output = def.mmFn;
      } else {
        output = shiftMode !== 'off' ? def.mmShift : def.mm;
      }
    } else {
      if (layer === 'sym') {
        output = def.enSym;
      } else if (layer === 'fn') {
        output = def.enFn;
      } else {
        output = shiftMode !== 'off' ? def.en.toUpperCase() : def.en;
      }
    }

    onKey({
      type: 'char',
      value: output,
      calcValue: def.calc,
    });

    if (shiftMode === 'once') {
      setShiftMode('off');
    }
  };

  const startBackspaceRepeat = () => {
    onKeyFeedback(true);
    onKey({ type: 'backspace' });
    stopBackspaceRepeat();
    repeatTimerRef.current = window.setTimeout(() => {
      repeatIntervalRef.current = window.setInterval(() => {
        onKey({ type: 'backspace' });
      }, 75);
    }, 380);
  };

  const isKeyHighlighted = (keyId: string) => {
    if (!pressedPhysicalKey) return false;
    return pressedPhysicalKey.toLowerCase() === keyId.toLowerCase();
  };

  const renderStandardKey = (def: KeyDef) => {
    let primaryLabel: string;
    let secondaryLabel: string;

    if (isMyanmar) {
      if (layer === 'sym') {
        primaryLabel = def.mmSym;
        secondaryLabel = def.enSym;
      } else if (layer === 'fn') {
        primaryLabel = def.mmFn;
        secondaryLabel = def.mm;
      } else {
        primaryLabel = shiftMode !== 'off' ? def.mmShift : def.mm;
        secondaryLabel =
          isCalcMode && def.calc
            ? def.calc
            : shiftMode !== 'off'
            ? def.mm
            : def.mmShift;
      }
    } else {
      primaryLabel =
        layer === 'sym'
          ? def.enSym
          : layer === 'fn'
          ? def.enFn
          : def.en.toUpperCase();
      secondaryLabel =
        layer === 'alpha'
          ? isCalcMode && def.calc
            ? def.calc
            : def.enSym
          : def.en.toUpperCase();
    }

    const pressed = isKeyHighlighted(def.id) || isKeyHighlighted(def.enSym);

    return (
      <button
        key={def.id}
        type="button"
        onPointerDown={(e) => {
          e.preventDefault();
          handleCharPress(def);
        }}
        className={`hw-key relative flex-1 h-[40px] sm:h-[42px] rounded-[7px] flex items-center justify-center cursor-pointer touch-manipulation select-none ${
          pressed ? 'hw-key-pressed' : ''
        }`}
        aria-label={primaryLabel}
      >
        {/* Top-right sculpted sub-legend */}
        <span
          className={`absolute top-[2px] right-[3px] text-[8px] leading-none font-semibold transition-colors ${
            isCalcMode && def.calc
              ? 'text-amber-300 font-mono-tabular'
              : isMyanmar
              ? 'text-white/45'
              : 'text-white/45 font-mono-tabular'
          }`}
        >
          {secondaryLabel}
        </span>

        {/* Center primary legend */}
        <span
          className={`leading-none tracking-tight mt-0.5 font-semibold ${
            isMyanmar
              ? 'text-[14px] sm:text-[15px]'
              : 'text-[14px] sm:text-[15px]'
          } ${
            isCalcMode && def.calc
              ? 'text-white/55 text-[12px]'
              : layer === 'alpha' && shiftMode === 'off'
              ? 'text-white/95'
              : 'text-amber-200'
          }`}
        >
          {primaryLabel}
        </span>
      </button>
    );
  };

  return (
    <section
      aria-label="Permanent physical QWERTY keyboard"
      className="shrink-0 px-2.5 pt-0.5 pb-safe select-none"
    >
      {/* Signature Speaker & Mic Micro-Perforation Dots right above keyboard */}
      {(() => {
        const dotClass =
          chassisTheme === 'graphite'
            ? 'bg-black/80 shadow-[inset_0_1px_1px_rgba(0,0,0,0.9),0_0.5px_0_rgba(255,255,255,0.16)]'
            : chassisTheme === 'white'
            ? 'bg-[#6b6d75]/80 shadow-[inset_0_1px_1px_rgba(0,0,0,0.45),0_0.5px_0_rgba(255,255,255,0.85)]'
            : chassisTheme === 'orange'
            ? 'bg-[#7c2d12]/80 shadow-[inset_0_1px_1px_rgba(0,0,0,0.55),0_0.5px_0_rgba(254,215,170,0.45)]'
            : chassisTheme === 'emerald'
            ? 'bg-[#14532d]/85 shadow-[inset_0_1px_1px_rgba(0,0,0,0.55),0_0.5px_0_rgba(187,247,208,0.4)]'
            : 'bg-[#8f5c06]/85 shadow-[inset_0_1px_1px_rgba(0,0,0,0.55),0_0.5px_0_rgba(255,235,140,0.55)]';
        const labelClass =
          chassisTheme === 'graphite'
            ? 'text-white/65'
            : chassisTheme === 'white'
            ? 'text-[#3a3c42]'
            : chassisTheme === 'orange'
            ? 'text-[#431407]'
            : chassisTheme === 'emerald'
            ? 'text-[#052e16]'
            : 'text-[#5c3a00]';
        return (
          <div className="flex items-center justify-between px-4 pb-1.5 pt-0.5" aria-hidden="true">
            <div className="flex items-center gap-[5px]">
              {[0, 1, 2, 3, 4].map((dot) => (
                <span key={`l-${dot}`} className={`w-[4.5px] h-[4.5px] rounded-full ${dotClass}`} />
              ))}
            </div>

            {/* Active Layer LED Indicator */}
            <div className="flex items-center gap-2">
              {shiftMode === 'caps' && (
                <span className={`text-[9px] font-mono-tabular font-bold uppercase tracking-wider ${labelClass}`}>
                  CAPS
                </span>
              )}
              {layer !== 'alpha' && (
                <span className={`text-[9px] font-mono-tabular font-bold uppercase tracking-wider ${labelClass}`}>
                  {layer === 'sym' ? (isMyanmar ? '၁၂၃' : '123') : 'FN'}
                </span>
              )}
              {isCalcMode && (
                <span className={`text-[9px] font-mono-tabular font-bold uppercase tracking-wider ${labelClass}`}>
                  NUM
                </span>
              )}
            </div>

            <div className="flex items-center gap-[5px]">
              {[0, 1, 2, 3, 4, 5, 6].map((dot) => (
                <span key={`r-${dot}`} className={`w-[4.5px] h-[4.5px] rounded-full ${dotClass}`} />
              ))}
            </div>
          </div>
        );
      })()}

      {/* 4-Row Permanent Physical Key Matrix */}
      <div className="flex flex-col gap-[5px]">
        {/* Row 1 */}
        <div className="flex items-center gap-[4.5px]">{ROW_1.map(renderStandardKey)}</div>

        {/* Row 2 */}
        <div className="flex items-center gap-[4.5px]">{ROW_2.map(renderStandardKey)}</div>

        {/* Row 3: Shift + 7 keys + Backspace */}
        <div className="flex items-center gap-[4.5px]">
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              handleShiftPress();
            }}
            aria-label="Shift"
            className={`hw-key w-[13.5%] h-[40px] sm:h-[42px] rounded-[7px] flex items-center justify-center cursor-pointer touch-manipulation ${
              shiftMode !== 'off' ? 'hw-key-active text-amber-300' : 'text-white/90'
            } ${isKeyHighlighted('shift') ? 'hw-key-pressed' : ''}`}
          >
            <ArrowBigUp
              className={`w-[18px] h-[18px] ${shiftMode === 'caps' ? 'fill-amber-300' : ''}`}
            />
          </button>

          {ROW_3.map(renderStandardKey)}

          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              startBackspaceRepeat();
            }}
            onPointerUp={stopBackspaceRepeat}
            onPointerLeave={stopBackspaceRepeat}
            onPointerCancel={stopBackspaceRepeat}
            aria-label="Backspace"
            className={`hw-key w-[13.5%] h-[40px] sm:h-[42px] rounded-[7px] flex items-center justify-center text-white/90 cursor-pointer touch-manipulation ${
              isKeyHighlighted('backspace') ? 'hw-key-pressed' : ''
            }`}
          >
            <Delete className="w-[17px] h-[17px]" />
          </button>
        </div>

        {/* Row 4: 123 | Home | Globe (EN/MM Switch) | Spacebar | Fn | . | Enter */}
        <div className="flex items-center gap-[4.5px]">
          {/* 123 Rounded Pill Key */}
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              onKeyFeedback(true);
              setLayer((prev) => (prev === 'sym' ? 'alpha' : 'sym'));
            }}
            aria-label="Numbers and symbols"
            className={`hw-key w-[14.5%] h-[40px] sm:h-[42px] rounded-full flex items-center justify-center font-mono-tabular text-[11px] font-bold tracking-tight cursor-pointer touch-manipulation ${
              layer === 'sym' ? 'hw-key-active text-amber-300' : 'text-white/90'
            }`}
          >
            {layer === 'sym' ? (isMyanmar ? 'ကခ' : 'ABC') : isMyanmar ? '၁၂၃' : '123'}
          </button>

          {/* Home Key */}
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              onKeyFeedback(true);
              onKey({ type: 'home' });
            }}
            aria-label="Home"
            title="Home"
            className={`hw-key w-[9.5%] h-[40px] sm:h-[42px] rounded-[7px] flex items-center justify-center cursor-pointer touch-manipulation ${
              activeApp === 'home' ? 'text-amber-300' : 'text-white/85'
            } ${isKeyHighlighted('escape') ? 'hw-key-pressed' : ''}`}
          >
            <Home className="w-4 h-4" />
          </button>

          {/* Globe Key: Switch English <-> Myanmar Unicode Keyboard */}
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              onKeyFeedback(true);
              setShiftMode('off');
              setLayer('alpha');
              onToggleLang();
            }}
            aria-label={isMyanmar ? 'Switch keyboard to English' : 'Switch keyboard to Myanmar'}
            title={isMyanmar ? 'Switch to English' : 'မြန်မာကီးဘုတ်ပြောင်းရန်'}
            className={`hw-key relative w-[10.5%] h-[40px] sm:h-[42px] rounded-[7px] flex flex-col items-center justify-center cursor-pointer touch-manipulation ${
              isMyanmar ? 'hw-key-active text-amber-300' : 'text-white/90'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span className="text-[7.5px] font-bold leading-none mt-0.5 tracking-tight">
              {isMyanmar ? 'မြန်' : 'EN'}
            </span>
          </button>

          {/* Center Spacebar */}
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              onKeyFeedback(true);
              onKey({ type: 'space', value: ' ' });
            }}
            aria-label="Space"
            className={`hw-key flex-1 h-[40px] sm:h-[42px] rounded-[7px] flex items-center justify-center cursor-pointer touch-manipulation ${
              isKeyHighlighted(' ') ? 'hw-key-pressed' : ''
            }`}
          >
            <span className="w-10 h-[3px] rounded-full bg-white/20" aria-hidden="true" />
          </button>

          {/* Fn Key */}
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              onKeyFeedback(true);
              setLayer((prev) => (prev === 'fn' ? 'alpha' : 'fn'));
            }}
            aria-label="Function symbols"
            className={`hw-key w-[9.5%] h-[40px] sm:h-[42px] rounded-[7px] flex items-center justify-center font-mono-tabular text-[11px] font-bold cursor-pointer touch-manipulation ${
              layer === 'fn' ? 'hw-key-active text-amber-300' : 'text-white/85'
            }`}
          >
            Fn
          </button>

          {/* Period / Myanmar Full Stop (။) Key */}
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              onKeyFeedback(false);
              const val =
                activeApp === 'browser' && layer === 'fn'
                  ? '/'
                  : isMyanmar && layer === 'alpha' && activeApp !== 'browser'
                  ? '။'
                  : '.';
              onKey({ type: 'char', value: val, calcValue: '.' });
            }}
            aria-label={isMyanmar && layer === 'alpha' && activeApp !== 'browser' ? 'Myanmar full stop' : 'Period'}
            className={`hw-key w-[9%] h-[40px] sm:h-[42px] rounded-[7px] flex items-center justify-center text-[16px] font-bold text-white/95 cursor-pointer touch-manipulation ${
              isKeyHighlighted('.') ? 'hw-key-pressed' : ''
            }`}
          >
            {activeApp === 'browser' && layer === 'fn'
              ? '/'
              : isMyanmar && layer === 'alpha' && activeApp !== 'browser'
              ? '။'
              : '.'}
          </button>

          {/* Enter Rounded Pill Key */}
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              onKeyFeedback(true);
              onKey({ type: 'enter' });
            }}
            aria-label="Enter"
            className={`hw-key w-[14.5%] h-[40px] sm:h-[42px] rounded-full flex items-center justify-center text-white/95 cursor-pointer touch-manipulation ${
              isKeyHighlighted('enter') ? 'hw-key-pressed' : ''
            }`}
          >
            <CornerDownLeft className="w-4 h-4" />
          </button>
        </div>
      </div>
    </section>
  );
}
