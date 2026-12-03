import { AnimatePresence, motion } from 'motion/react';
import {
  Calculator,
  Camera,
  Gamepad2,
  Globe,
  Images,
  Layers,
  Music,
  NotebookPen,
  Settings,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { AppId } from '../types/phone';

type LaunchableApp = Exclude<AppId, 'home'>;

interface RecentAppsOverlayProps {
  open: boolean;
  recentApps: LaunchableApp[];
  activeApp: AppId;
  notesCount: number;
  tracksCount: number;
  isMusicPlaying: boolean;
  photosCount: number;
  aiCount: number;
  onSelectApp: (app: LaunchableApp) => void;
  onDismissApp: (app: LaunchableApp) => void;
  onClearAll: () => void;
  onClose: () => void;
}

const APP_META: Record<
  LaunchableApp,
  { name: string; bg: string; icon: typeof NotebookPen; darkGlyph?: boolean }
> = {
  note: {
    name: 'Note',
    bg: 'from-[#ffd23f] via-[#ff8c24] to-[#f43f5e]',
    icon: NotebookPen,
    darkGlyph: true,
  },
  calculator: {
    name: 'Calculator',
    bg: 'from-[#38bdf8] via-[#4f46e5] to-[#7c3aed]',
    icon: Calculator,
  },
  browser: {
    name: 'Browser',
    bg: 'from-[#ff7eb3] via-[#ec4899] to-[#8b5cf6]',
    icon: Globe,
  },
  ai: {
    name: 'AI',
    bg: 'from-[#22d3ee] via-[#6366f1] to-[#d946ef]',
    icon: Sparkles,
  },
  music: {
    name: 'Music',
    bg: 'from-[#34d399] via-[#10b981] to-[#0284c7]',
    icon: Music,
  },
  camera: {
    name: 'Camera',
    bg: 'from-[#f59e0b] via-[#b45309] to-[#451a03]',
    icon: Camera,
  },
  gallery: {
    name: 'Gallery',
    bg: 'from-[#fb7185] via-[#a855f7] to-[#3b82f6]',
    icon: Images,
  },
  games: {
    name: 'Games',
    bg: 'from-[#a3e635] via-[#16a34a] to-[#0f766e]',
    icon: Gamepad2,
    darkGlyph: true,
  },
  settings: {
    name: 'Settings',
    bg: 'from-[#94a3b8] via-[#475569] to-[#1e293b]',
    icon: Settings,
  },
};

export function RecentAppsOverlay({
  open,
  recentApps,
  activeApp,
  notesCount,
  tracksCount,
  isMusicPlaying,
  photosCount,
  aiCount,
  onSelectApp,
  onDismissApp,
  onClearAll,
  onClose,
}: RecentAppsOverlayProps) {
  const getLiveTag = (app: LaunchableApp): string | null => {
    switch (app) {
      case 'note':
        return notesCount > 0 ? `${notesCount}` : null;
      case 'music':
        return isMusicPlaying ? 'Playing' : tracksCount > 0 ? `${tracksCount}` : null;
      case 'gallery':
        return photosCount > 0 ? `${photosCount}` : null;
      case 'ai':
        return aiCount > 0 ? `${aiCount}` : null;
      default:
        return null;
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          className="absolute inset-0 z-35 rounded-[22px] sm:rounded-[24px] overflow-hidden bg-[#06070a]/96 backdrop-blur-md flex flex-col px-3.5 pt-3 pb-3"
        >
          {/* Header */}
          <div className="flex items-center justify-between pb-2.5 border-b border-white/10 shrink-0">
            <div className="flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-amber-300" />
              <span className="text-xs font-semibold text-white">Recent</span>
              <span className="font-mono-tabular text-[10.5px] text-white/45">
                {recentApps.length}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {recentApps.length > 0 && (
                <button
                  type="button"
                  onClick={onClearAll}
                  aria-label="Clear recent apps"
                  className="h-6 px-2 rounded-md bg-white/[0.07] hover:bg-rose-500/20 text-[10.5px] font-medium text-white/70 hover:text-rose-200 flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Clear</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close recent apps"
                className="w-6 h-6 rounded-md bg-white/[0.08] hover:bg-white/15 flex items-center justify-center text-white/75 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* BlackBerry Active Frames 2-Column Grid */}
          {recentApps.length === 0 ? (
            <button
              type="button"
              onClick={onClose}
              className="flex-1 flex flex-col items-center justify-center gap-2 text-white/35 cursor-pointer"
            >
              <Layers className="w-7 h-7" />
              <span className="text-xs font-medium">Empty</span>
            </button>
          ) : (
            <div className="flex-1 min-h-0 overflow-y-auto oled-scroll pt-3 pb-1">
              <div className="grid grid-cols-2 gap-2.5">
                {recentApps.map((appId) => {
                  const meta = APP_META[appId];
                  const Icon = meta.icon;
                  const liveTag = getLiveTag(appId);
                  const isCurrent = activeApp === appId;

                  return (
                    <div
                      key={appId}
                      className={`relative rounded-2xl border p-2.5 flex flex-col justify-between min-h-[104px] transition-colors ${
                        isCurrent
                          ? 'bg-[#171923] border-amber-400/50'
                          : 'bg-[#11131a] border-white/10 hover:border-white/25'
                      }`}
                    >
                      {/* Dismiss Card Button */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDismissApp(appId);
                        }}
                        aria-label={`Close ${meta.name}`}
                        className="absolute top-2 right-2 w-5 h-5 rounded-full bg-white/[0.08] hover:bg-rose-500/30 flex items-center justify-center text-white/55 hover:text-white cursor-pointer z-10"
                      >
                        <X className="w-3 h-3" />
                      </button>

                      {/* Tap Card Body to Switch App */}
                      <button
                        type="button"
                        onClick={() => onSelectApp(appId)}
                        className="flex-1 flex flex-col items-start justify-between text-left cursor-pointer w-full"
                      >
                        <div
                          className={`w-9 h-9 rounded-full bg-gradient-to-br ${meta.bg} flex items-center justify-center`}
                        >
                          <Icon
                            className={`w-4.5 h-4.5 ${
                              meta.darkGlyph ? 'text-[#0b0b0f]' : 'text-white'
                            } stroke-[2.2]`}
                          />
                        </div>

                        <div className="w-full flex items-center justify-between gap-1 pt-2">
                          <span className="text-xs font-semibold text-white/95 truncate">
                            {meta.name}
                          </span>
                          {liveTag && (
                            <span
                              className={`font-mono-tabular text-[9.5px] font-semibold px-1.5 py-0.5 rounded bg-white/[0.08] shrink-0 ${
                                liveTag === 'Playing' ? 'text-emerald-300' : 'text-white/55'
                              }`}
                            >
                              {liveTag}
                            </span>
                          )}
                        </div>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
