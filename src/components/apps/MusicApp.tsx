import { useEffect, useRef, useState } from 'react';
import {
  Disc3,
  FolderSearch,
  Music,
  Pause,
  Play,
  Plus,
  Repeat,
  Repeat1,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  Trash2,
  X,
} from 'lucide-react';
import { MusicTrack, VirtualKeyEvent } from '../../types/phone';
import { appendTextWithMyanmar } from '../../utils/myanmar';

export type RepeatMode = 'off' | 'all' | 'one';

interface MusicAppProps {
  tracks: MusicTrack[];
  currentTrackId: string | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  shuffle: boolean;
  repeatMode: RepeatMode;
  scanning: boolean;
  scanStatus: string | null;
  onScanFolder: () => void;
  onImportFiles: (files: FileList | File[]) => void;
  onSelectTrack: (trackId: string) => void;
  onTogglePlay: () => void;
  onNext: () => void;
  onPrev: () => void;
  onSeek: (seconds: number) => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onDeleteTrack: (trackId: string) => void;
  onClearAll: () => void;
  onRegisterKeyHandler: (handler: (ev: VirtualKeyEvent) => void) => void;
}

function formatTime(secs: number): string {
  if (!Number.isFinite(secs) || secs < 0) return '0:00';
  const total = Math.floor(secs);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function MusicApp({
  tracks,
  currentTrackId,
  isPlaying,
  currentTime,
  duration,
  shuffle,
  repeatMode,
  scanning,
  scanStatus,
  onScanFolder,
  onImportFiles,
  onSelectTrack,
  onTogglePlay,
  onNext,
  onPrev,
  onSeek,
  onToggleShuffle,
  onCycleRepeat,
  onDeleteTrack,
  onClearAll,
  onRegisterKeyHandler,
}: MusicAppProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  const currentTrack = tracks.find((t) => t.id === currentTrackId) ?? null;

  const filteredTracks = searchQuery.trim()
    ? tracks.filter((t) => {
        const q = searchQuery.trim().toLowerCase();
        return (
          t.title.toLowerCase().includes(q) ||
          t.artist.toLowerCase().includes(q) ||
          t.folder.toLowerCase().includes(q)
        );
      })
    : tracks;

  useEffect(() => {
    onRegisterKeyHandler((ev: VirtualKeyEvent) => {
      if (ev.type === 'left') {
        onPrev();
      } else if (ev.type === 'right') {
        onNext();
      } else if (ev.type === 'select') {
        if (currentTrack) {
          onTogglePlay();
        } else if (filteredTracks.length > 0) {
          onSelectTrack(filteredTracks[0].id);
        }
      } else if (ev.type === 'char' && ev.value) {
        setSearchQuery((prev) => appendTextWithMyanmar(prev, ev.value!));
      } else if (ev.type === 'space') {
        if (!searchQuery.trim() && currentTrack) {
          onTogglePlay();
        } else {
          setSearchQuery((prev) => prev + ' ');
        }
      } else if (ev.type === 'backspace') {
        setSearchQuery((prev) => prev.slice(0, -1));
      } else if (ev.type === 'enter') {
        if (filteredTracks.length > 0) {
          onSelectTrack(filteredTracks[0].id);
        }
      }
    });
  }, [
    searchQuery,
    currentTrack,
    filteredTracks,
    onTogglePlay,
    onSelectTrack,
    onNext,
    onPrev,
    onRegisterKeyHandler,
  ]);

  const effectiveDuration = duration > 0 ? duration : currentTrack?.duration ?? 0;
  const progressPct =
    effectiveDuration > 0 ? Math.min(100, Math.max(0, (currentTime / effectiveDuration) * 100)) : 0;

  const handleFolderButton = () => {
    if ('showDirectoryPicker' in window) {
      onScanFolder();
    } else {
      folderInputRef.current?.click();
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 px-3 pt-0.5 pb-1">
      {/* Hidden native mobile file & folder pickers */}
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*,.mp3,.m4a,.wav,.ogg,.flac,.aac,.opus"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onImportFiles(e.target.files);
          }
          e.target.value = '';
        }}
      />
      <input
        ref={folderInputRef}
        type="file"
        accept="audio/*"
        multiple
        // @ts-expect-error webkitdirectory is supported on Chrome/Android/Safari for folder scanning
        webkitdirectory=""
        directory=""
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onImportFiles(e.target.files);
          }
          e.target.value = '';
        }}
      />

      {/* Top Header + Scan Controls */}
      <div className="flex items-center justify-between gap-1.5 pb-1.5 shrink-0">
        <div className="flex items-baseline gap-1.5 min-w-0">
          <h2 className="text-[15px] font-semibold text-white tracking-tight">Music</h2>
          <span className="font-mono-tabular text-[11px] text-white/45">{tracks.length}</span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleFolderButton}
            disabled={scanning}
            aria-label="Scan Folder"
            className="h-7 px-2.5 rounded-lg bg-emerald-500/20 border border-emerald-400/35 text-emerald-300 hover:bg-emerald-500/30 disabled:opacity-40 text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
          >
            <FolderSearch className="w-3.5 h-3.5" />
            <span>Scan</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={scanning}
            aria-label="Add Music"
            className="h-7 px-2.5 rounded-lg bg-amber-400 text-[#0c0c0f] hover:bg-amber-300 disabled:opacity-40 text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
          </button>
        </div>
      </div>

      {/* Scanning Banner */}
      {scanStatus && (
        <div className="mb-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/25 text-[11px] text-emerald-200 flex items-center justify-between shrink-0">
          <span className="truncate">{scanStatus}</span>
        </div>
      )}

      {/* Now Playing Deck */}
      <div className="rounded-2xl bg-gradient-to-br from-[#171923] to-[#101218] border border-white/10 p-2.5 mb-2 shrink-0">
        <div className="flex items-center gap-2.5">
          <div
            className={`w-10 h-10 rounded-full bg-gradient-to-br from-[#10b981] via-[#14b8a6] to-[#0284c7] flex items-center justify-center shrink-0 shadow-[0_0_16px_rgba(20,184,166,0.35)] ${
              isPlaying ? 'animate-spin [animation-duration:6s]' : ''
            }`}
          >
            <Disc3 className="w-5 h-5 text-white" />
          </div>

          <div className="flex-1 min-w-0">
            <div className="text-[13px] font-semibold text-white truncate">
              {currentTrack ? currentTrack.title : '—'}
            </div>
            {currentTrack && (
              <div className="text-[10.5px] text-white/50 truncate">
                {currentTrack.artist}
              </div>
            )}
          </div>

          <div className="font-mono-tabular text-[10px] text-white/50 shrink-0">
            {formatTime(currentTime)} / {formatTime(effectiveDuration)}
          </div>
        </div>

        {/* Interactive Seek Bar */}
        <div className="mt-2 flex items-center">
          <input
            type="range"
            min={0}
            max={effectiveDuration || 100}
            step={0.5}
            value={Math.min(currentTime, effectiveDuration || 100)}
            disabled={!currentTrack}
            aria-label="Seek audio position"
            onChange={(e) => onSeek(Number(e.target.value))}
            style={{
              background: `linear-gradient(to right, #34d399 ${progressPct}%, rgba(255,255,255,0.14) ${progressPct}%)`,
            }}
            className="w-full h-1.5 rounded-full appearance-none cursor-pointer accent-emerald-400 disabled:opacity-40"
          />
        </div>

        {/* Transport Controls */}
        <div className="mt-2 flex items-center justify-between px-1">
          <button
            type="button"
            onClick={onToggleShuffle}
            aria-label="Toggle shuffle"
            className={`min-w-[32px] min-h-[32px] rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              shuffle ? 'text-emerald-300 bg-emerald-400/15' : 'text-white/45 hover:text-white'
            }`}
          >
            <Shuffle className="w-3.5 h-3.5" />
          </button>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onPrev}
              disabled={tracks.length === 0}
              aria-label="Previous track"
              className="min-w-[34px] min-h-[34px] rounded-full flex items-center justify-center text-white/85 hover:bg-white/10 disabled:opacity-30 active:scale-95 transition-all cursor-pointer"
            >
              <SkipBack className="w-4 h-4 fill-current" />
            </button>

            <button
              type="button"
              onClick={onTogglePlay}
              disabled={tracks.length === 0}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="w-9 h-9 rounded-full bg-gradient-to-br from-[#34d399] to-[#0ea5e9] text-[#071115] flex items-center justify-center shadow-[0_2px_14px_rgba(52,211,153,0.4)] disabled:opacity-35 active:scale-95 transition-all cursor-pointer"
            >
              {isPlaying ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 fill-current ml-0.5" />
              )}
            </button>

            <button
              type="button"
              onClick={onNext}
              disabled={tracks.length === 0}
              aria-label="Next track"
              className="min-w-[34px] min-h-[34px] rounded-full flex items-center justify-center text-white/85 hover:bg-white/10 disabled:opacity-30 active:scale-95 transition-all cursor-pointer"
            >
              <SkipForward className="w-4 h-4 fill-current" />
            </button>
          </div>

          <button
            type="button"
            onClick={onCycleRepeat}
            aria-label={`Repeat mode: ${repeatMode}`}
            className={`min-w-[32px] min-h-[32px] rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              repeatMode !== 'off'
                ? 'text-emerald-300 bg-emerald-400/15'
                : 'text-white/45 hover:text-white'
            }`}
          >
            {repeatMode === 'one' ? (
              <Repeat1 className="w-3.5 h-3.5" />
            ) : (
              <Repeat className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Keyboard Search Strip + Clear All */}
      {tracks.length > 0 && (
        <div className="flex items-center gap-1.5 mb-1.5 shrink-0">
          <div className="flex-1 flex items-center gap-1.5 h-8 px-2.5 rounded-xl bg-white/[0.06] border border-white/10">
            <Search className="w-3 h-3 text-white/40 shrink-0" />
            <div className="flex-1 text-[11.5px] truncate">
              {searchQuery ? (
                <span className="text-white">{searchQuery}</span>
              ) : (
                <span className="text-white/30">Search</span>
              )}
              <span className="inline-block w-[1.5px] h-3 bg-emerald-400 align-middle ml-0.5 oled-caret" />
            </div>
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="text-white/45 hover:text-white cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {confirmClear ? (
            <button
              type="button"
              onClick={() => {
                onClearAll();
                setConfirmClear(false);
              }}
              className="h-8 px-2.5 rounded-xl bg-rose-500/25 border border-rose-400/40 text-rose-200 text-[10.5px] font-semibold cursor-pointer whitespace-nowrap"
            >
              Clear
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setConfirmClear(true);
                window.setTimeout(() => setConfirmClear(false), 3000);
              }}
              title="Clear library"
              aria-label="Clear library"
              className="h-8 px-2 rounded-xl bg-white/[0.05] hover:bg-rose-500/20 text-white/45 hover:text-rose-300 flex items-center justify-center transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Track Library List */}
      <div className="flex-1 min-h-0 overflow-y-auto oled-scroll divide-y divide-white/8">
        {tracks.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center gap-3">
            <div className="w-11 h-11 rounded-full bg-emerald-500/15 border border-emerald-400/25 flex items-center justify-center">
              <Music className="w-5 h-5 text-emerald-300" />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleFolderButton}
                className="h-8 px-3.5 rounded-xl bg-emerald-500/20 border border-emerald-400/35 text-emerald-300 text-xs font-semibold cursor-pointer"
              >
                Scan Folder
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="h-8 px-3.5 rounded-xl bg-amber-400 text-[#0c0c0f] text-xs font-semibold cursor-pointer"
              >
                Add Files
              </button>
            </div>
          </div>
        ) : filteredTracks.length === 0 ? (
          <div className="h-full flex items-center justify-center text-xs text-white/30">
            —
          </div>
        ) : (
          filteredTracks.map((track) => {
            const active = track.id === currentTrackId;
            return (
              <div
                key={track.id}
                className={`flex items-center gap-2 py-2 px-1.5 rounded-lg transition-colors ${
                  active ? 'bg-emerald-500/12' : 'hover:bg-white/[0.04]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectTrack(track.id)}
                  className="flex-1 min-w-0 flex items-center gap-2.5 text-left cursor-pointer"
                >
                  <div
                    className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                      active
                        ? 'bg-emerald-400 text-[#071115]'
                        : 'bg-white/[0.07] text-white/55'
                    }`}
                  >
                    {active && isPlaying ? (
                      <Pause className="w-3.5 h-3.5 fill-current" />
                    ) : (
                      <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div
                      className={`text-[12.5px] font-medium truncate ${
                        active ? 'text-emerald-300' : 'text-white/90'
                      }`}
                    >
                      {track.title}
                    </div>
                    <div className="flex items-center gap-1.5 text-[10px] text-white/45 truncate">
                      <span className="truncate">{track.artist}</span>
                      {track.duration > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular shrink-0">
                            {formatTime(track.duration)}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onDeleteTrack(track.id)}
                  aria-label={`Remove ${track.title}`}
                  className="min-w-[30px] min-h-[30px] rounded-lg flex items-center justify-center text-white/30 hover:text-rose-400 hover:bg-rose-500/15 transition-colors cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
