import { type PointerEvent, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Calculator,
  Camera,
  ChevronLeft,
  ChevronRight,
  Gamepad2,
  Globe,
  Images,
  Music,
  NotebookPen,
  Settings,
  Sparkles,
} from 'lucide-react';
import { AppId, VirtualKeyEvent } from '../types/phone';
import { PWAInstallButton } from './PWAInstallButton';

interface HomeScreenProps {
  onOpenApp: (app: AppId) => void;
  quickQuery: string;
  onClearQuickQuery: () => void;
  onRegisterKeyHandler?: (handler: (ev: VirtualKeyEvent) => void) => void;
}

interface AppTile {
  id: Exclude<AppId, 'home'>;
  name: string;
  shortcut: string;
  iconBg: string;
  ringGlow: string;
  icon:
    | 'note'
    | 'calculator'
    | 'browser'
    | 'ai'
    | 'music'
    | 'camera'
    | 'gallery'
    | 'games'
    | 'settings';
}

const APPS_PER_PAGE = 6;

const APPS: AppTile[] = [
  {
    id: 'note',
    name: 'Note',
    shortcut: '1',
    iconBg: 'from-[#ffd23f] via-[#ff8c24] to-[#f43f5e]',
    ringGlow: 'shadow-[0_0_22px_rgba(255,140,36,0.4)]',
    icon: 'note',
  },
  {
    id: 'calculator',
    name: 'Calculator',
    shortcut: '2',
    iconBg: 'from-[#38bdf8] via-[#4f46e5] to-[#7c3aed]',
    ringGlow: 'shadow-[0_0_22px_rgba(79,70,229,0.44)]',
    icon: 'calculator',
  },
  {
    id: 'browser',
    name: 'Browser',
    shortcut: '3',
    iconBg: 'from-[#ff7eb3] via-[#ec4899] to-[#8b5cf6]',
    ringGlow: 'shadow-[0_0_22px_rgba(236,72,153,0.4)]',
    icon: 'browser',
  },
  {
    id: 'ai',
    name: 'AI',
    shortcut: '4',
    iconBg: 'from-[#22d3ee] via-[#6366f1] to-[#d946ef]',
    ringGlow: 'shadow-[0_0_24px_rgba(99,102,241,0.46)]',
    icon: 'ai',
  },
  {
    id: 'music',
    name: 'Music',
    shortcut: '5',
    iconBg: 'from-[#34d399] via-[#10b981] to-[#0284c7]',
    ringGlow: 'shadow-[0_0_24px_rgba(16,185,129,0.44)]',
    icon: 'music',
  },
  {
    id: 'camera',
    name: 'Camera',
    shortcut: '6',
    iconBg: 'from-[#f59e0b] via-[#b45309] to-[#451a03]',
    ringGlow: 'shadow-[0_0_22px_rgba(245,158,11,0.42)]',
    icon: 'camera',
  },
  {
    id: 'gallery',
    name: 'Gallery',
    shortcut: '7',
    iconBg: 'from-[#fb7185] via-[#a855f7] to-[#3b82f6]',
    ringGlow: 'shadow-[0_0_22px_rgba(168,85,247,0.42)]',
    icon: 'gallery',
  },
  {
    id: 'games',
    name: 'Games',
    shortcut: '8',
    iconBg: 'from-[#a3e635] via-[#16a34a] to-[#0f766e]',
    ringGlow: 'shadow-[0_0_22px_rgba(34,197,94,0.44)]',
    icon: 'games',
  },
  {
    id: 'settings',
    name: 'Settings',
    shortcut: '9',
    iconBg: 'from-[#94a3b8] via-[#475569] to-[#1e293b]',
    ringGlow: 'shadow-[0_0_20px_rgba(148,163,184,0.32)]',
    icon: 'settings',
  },
];

function AppGlyph({ kind }: { kind: AppTile['icon'] }) {
  switch (kind) {
    case 'note':
      return <NotebookPen className="w-6.5 h-6.5 text-[#0b0b0f] stroke-[2.2]" />;
    case 'calculator':
      return <Calculator className="w-6.5 h-6.5 text-white stroke-[2.1]" />;
    case 'browser':
      return <Globe className="w-6.5 h-6.5 text-white stroke-[2.1]" />;
    case 'ai':
      return (
        <div className="relative flex items-center justify-center w-7.5 h-7.5 rounded-full bg-[#09090d]/75 backdrop-blur-sm">
          <Sparkles className="w-4 h-4 text-white stroke-[2.2]" />
        </div>
      );
    case 'music':
      return <Music className="w-6.5 h-6.5 text-white stroke-[2.2]" />;
    case 'camera':
      return <Camera className="w-6.5 h-6.5 text-amber-100 stroke-[2.1]" />;
    case 'gallery':
      return <Images className="w-6.5 h-6.5 text-white stroke-[2.1]" />;
    case 'games':
      return <Gamepad2 className="w-6.5 h-6.5 text-[#08150d] stroke-[2.2]" />;
    case 'settings':
      return <Settings className="w-6.5 h-6.5 text-white stroke-[2.1]" />;
  }
}

export function HomeScreen({
  onOpenApp,
  quickQuery,
  onClearQuickQuery,
  onRegisterKeyHandler,
}: HomeScreenProps) {
  const [page, setPage] = useState(0);
  const [direction, setDirection] = useState(1);
  const [focusedIndex, setFocusedIndex] = useState<number | null>(null);
  const swipeStartXRef = useRef<number | null>(null);
  const swipeStartYRef = useRef<number | null>(null);
  const swipedRef = useRef(false);

  const normalized = quickQuery.trim().toLowerCase();

  // Split all apps into pages of 4
  const pages = useMemo(() => {
    const chunks: AppTile[][] = [];
    for (let i = 0; i < APPS.length; i += APPS_PER_PAGE) {
      chunks.push(APPS.slice(i, i + APPS_PER_PAGE));
    }
    return chunks;
  }, []);

  const totalPages = pages.length;

  const matchingApps = useMemo(() => {
    if (!normalized) return APPS;
    return APPS.filter(
      (a) =>
        a.name.toLowerCase().includes(normalized) ||
        a.id.includes(normalized) ||
        a.shortcut === normalized
    );
  }, [normalized]);

  // Automatically jump to the page containing the top matched app when typing on Home
  useEffect(() => {
    if (!normalized || matchingApps.length === 0) return;
    const matchIndex = APPS.findIndex((a) => a.id === matchingApps[0].id);
    if (matchIndex >= 0) {
      const targetPage = Math.floor(matchIndex / APPS_PER_PAGE);
      if (targetPage !== page) {
        setDirection(targetPage > page ? 1 : -1);
        setPage(targetPage);
      }
    }
  }, [matchingApps, normalized, page]);

  const goToPage = (nextPage: number) => {
    const clamped = Math.max(0, Math.min(totalPages - 1, nextPage));
    if (clamped === page) return;
    setDirection(clamped > page ? 1 : -1);
    setPage(clamped);
  };

  // Wire iPod Click Wheel directional navigation + Center Select on Home Screen
  useEffect(() => {
    if (!onRegisterKeyHandler) return;
    onRegisterKeyHandler((ev: VirtualKeyEvent) => {
      if (ev.type === 'select') {
        if (focusedIndex !== null && APPS[focusedIndex]) {
          onOpenApp(APPS[focusedIndex].id);
        } else if (APPS[page * APPS_PER_PAGE]) {
          onOpenApp(APPS[page * APPS_PER_PAGE].id);
        }
        return;
      }

      if (ev.type === 'left' || ev.type === 'right' || ev.type === 'up' || ev.type === 'down') {
        setFocusedIndex((prev) => {
          const base = prev ?? page * APPS_PER_PAGE;
          let next = base;
          if (ev.type === 'right') {
            next = prev === null ? base : (base + 1) % APPS.length;
          } else if (ev.type === 'left') {
            next = prev === null ? base : (base - 1 + APPS.length) % APPS.length;
          } else if (ev.type === 'down') {
            next = prev === null ? base : (base + 3) % APPS.length;
          } else if (ev.type === 'up') {
            next = prev === null ? base : (base - 3 + APPS.length) % APPS.length;
          }
          const targetPage = Math.floor(next / APPS_PER_PAGE);
          if (targetPage !== page) {
            setDirection(targetPage > page ? 1 : -1);
            setPage(targetPage);
          }
          return next;
        });
      }
    });
  }, [focusedIndex, onOpenApp, onRegisterKeyHandler, page]);

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    swipeStartXRef.current = e.clientX;
    swipeStartYRef.current = e.clientY;
    swipedRef.current = false;
  };

  const handlePointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (swipeStartXRef.current === null || swipeStartYRef.current === null) return;
    const dx = e.clientX - swipeStartXRef.current;
    const dy = e.clientY - swipeStartYRef.current;
    swipeStartXRef.current = null;
    swipeStartYRef.current = null;

    if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.15) {
      swipedRef.current = true;
      if (dx < 0 && page < totalPages - 1) {
        goToPage(page + 1);
      } else if (dx > 0 && page > 0) {
        goToPage(page - 1);
      }
    }
  };

  const currentApps = pages[page] ?? pages[0] ?? [];

  return (
    <div
      className="flex-1 flex flex-col justify-between px-4 py-1.5 overflow-hidden touch-pan-y select-none"
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => {
        swipeStartXRef.current = null;
        swipeStartYRef.current = null;
      }}
    >
      {/* Only show typed query pill when user actively types on Home */}
      <div className="min-h-[20px] flex items-center justify-center">
        {normalized && (
          <button
            type="button"
            onClick={onClearQuickQuery}
            className="flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-white/10 text-xs text-amber-300 font-mono-tabular cursor-pointer"
          >
            <span>{quickQuery}</span>
            <span className="w-1.5 h-3 bg-amber-300 oled-caret" />
          </button>
        )}
      </div>

      {/* Paginated 3x2 Luminous App Grid (6 Apps Per Page) */}
      <div className="relative flex-1 flex items-center justify-center min-h-0">
        {page > 0 && (
          <button
            type="button"
            onClick={() => goToPage(page - 1)}
            aria-label="Previous page"
            className="absolute -left-1 top-1/2 -translate-y-1/2 z-10 w-6 h-10 rounded-full flex items-center justify-center text-white/30 hover:text-white/80 active:scale-90 transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        )}

        <AnimatePresence mode="wait" initial={false} custom={direction}>
          <motion.div
            key={page}
            custom={direction}
            initial={{ opacity: 0, x: direction * 28 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: direction * -28 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="grid grid-cols-3 gap-x-4 gap-y-3.5 sm:gap-y-4 w-full max-w-[300px]"
          >
            {currentApps.map((app, localIdx) => {
              const globalIdx = page * APPS_PER_PAGE + localIdx;
              const isMatched = !normalized || matchingApps.some((m) => m.id === app.id);
              const isTopMatch = normalized.length > 0 && matchingApps[0]?.id === app.id;
              const isWheelFocused = focusedIndex === globalIdx;

              return (
                <button
                  key={app.id}
                  type="button"
                  onClick={() => {
                    if (swipedRef.current) {
                      swipedRef.current = false;
                      return;
                    }
                    onOpenApp(app.id);
                  }}
                  className={`group flex flex-col items-center gap-1 focus:outline-none transition-all duration-150 cursor-pointer ${
                    isMatched ? 'opacity-100 scale-100' : 'opacity-25 scale-95'
                  }`}
                >
                  <div
                    className={`p-[3px] rounded-full border transition-all duration-150 ${
                      isTopMatch || isWheelFocused
                        ? 'border-amber-300/95 scale-106 shadow-[0_0_16px_rgba(251,191,36,0.45)]'
                        : 'border-white/15 group-hover:border-white/35 group-active:scale-95'
                    }`}
                  >
                    <div
                      className={`w-[50px] h-[50px] sm:w-[54px] sm:h-[54px] rounded-full bg-gradient-to-br ${app.iconBg} ${app.ringGlow} flex items-center justify-center relative overflow-hidden`}
                    >
                      <div
                        className="absolute inset-0 bg-gradient-to-b from-white/25 via-transparent to-black/25 pointer-events-none"
                        aria-hidden="true"
                      />
                      <div className="relative z-10">
                        <AppGlyph kind={app.icon} />
                      </div>
                    </div>
                  </div>

                  <span className="text-[11.5px] font-medium text-white/90 tracking-tight group-hover:text-white whitespace-nowrap leading-none">
                    {app.name}
                  </span>
                </button>
              );
            })}
          </motion.div>
        </AnimatePresence>

        {page < totalPages - 1 && (
          <button
            type="button"
            onClick={() => goToPage(page + 1)}
            aria-label="Next page"
            className="absolute -right-1 top-1/2 -translate-y-1/2 z-10 w-6 h-10 rounded-full flex items-center justify-center text-white/30 hover:text-white/80 active:scale-90 transition-colors cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Bottom Pagination Dots + Optional Compact PWA Install Button */}
      <div className="flex flex-col items-center justify-center gap-1.5 pb-0.5 min-h-[24px]">
        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-2" role="tablist" aria-label="Home pages">
            {pages.map((_, idx) => {
              const active = idx === page;
              return (
                <button
                  key={idx}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={`Page ${idx + 1}`}
                  onClick={() => goToPage(idx)}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    active ? 'w-5 bg-amber-400' : 'w-1.5 bg-white/25 hover:bg-white/50'
                  }`}
                />
              );
            })}
          </div>
        )}
        <PWAInstallButton compact />
      </div>
    </div>
  );
}
