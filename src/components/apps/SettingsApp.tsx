import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronRight,
  Clock,
  Globe,
  HardDrive,
  Image as ImageIcon,
  Info,
  Maximize2,
  ShieldAlert,
  Smartphone,
  Sun,
  Trash2,
  Upload,
  Vibrate,
  Volume2,
} from 'lucide-react';
import {
  ChassisTheme,
  EinkRefreshHz,
  KeyboardLang,
  PhoneSettings,
  PhotoItem,
  VirtualKeyEvent,
} from '../../types/phone';
import { useOnlineStatus, usePWAInstall } from '../../hooks/usePWAInstall';
import {
  BUILTIN_WALLPAPERS,
  compressWallpaperBlob,
  getWallpaperLabel,
} from '../../utils/wallpapers';

interface SettingsAppProps {
  settings: PhoneSettings;
  keyboardLang: KeyboardLang;
  isFullscreen: boolean;
  fullscreenSupported: boolean;
  notesCount: number;
  musicCount: number;
  musicBytes: number;
  photos: PhotoItem[];
  photosCount: number;
  photosBytes: number;
  customWallpaper: string | null;
  aiCount: number;
  onUpdateSettings: (patch: Partial<PhoneSettings>) => void;
  onSetCustomWallpaper: (dataUrl: string | null) => void;
  onToggleLang: () => void;
  onToggleFullscreen: () => void;
  onClearNotes: () => void;
  onClearAi: () => void;
  onClearMusic: () => void;
  onClearPhotos: () => void;
  onClearBrowserCache: () => void;
  onRegisterKeyHandler: (handler: (ev: VirtualKeyEvent) => void) => void;
  onRegisterBackHandler?: (handler: () => boolean) => void;
}

type SettingsView = 'main' | 'wallpaper' | 'storage' | 'about';

const CHASSIS_OPTIONS: Array<{ id: ChassisTheme; swatch: string; label: string }> = [
  { id: 'yellow', swatch: 'bg-[#f4c424]', label: 'Yellow' },
  { id: 'white', swatch: 'bg-[#f2f2ee] border border-white/40', label: 'White' },
  { id: 'graphite', swatch: 'bg-[#2a2d35]', label: 'Black' },
  { id: 'orange', swatch: 'bg-[#f97316]', label: 'Orange' },
  { id: 'emerald', swatch: 'bg-[#16a34a]', label: 'Green' },
];

const EINK_HZ_OPTIONS: EinkRefreshHz[] = [10, 15, 24, 30];

function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 MB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function SwitchToggle({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={`w-10 h-5.5 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
        checked ? 'bg-amber-400' : 'bg-white/15'
      }`}
    >
      <span
        className={`block w-4.5 h-4.5 rounded-full bg-[#0b0b0f] shadow transition-transform ${
          checked ? 'translate-x-[18px]' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

function GalleryMiniThumb({
  photo,
  onPick,
}: {
  photo: PhotoItem;
  onPick: (blob: Blob) => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const objectUrl = URL.createObjectURL(photo.blob);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [photo.blob]);

  return (
    <button
      type="button"
      onClick={() => onPick(photo.blob)}
      aria-label="Set photo as wallpaper"
      className="relative aspect-[3/4] rounded-lg overflow-hidden bg-[#14161e] border border-white/12 hover:border-amber-300/70 active:scale-95 transition-all cursor-pointer"
    >
      {url && (
        <img
          src={url}
          alt="Gallery photo"
          className="w-full h-full object-cover"
        />
      )}
    </button>
  );
}

export function SettingsApp({
  settings,
  keyboardLang,
  isFullscreen,
  fullscreenSupported,
  notesCount,
  musicCount,
  musicBytes,
  photos,
  photosCount,
  photosBytes,
  customWallpaper,
  aiCount,
  onUpdateSettings,
  onSetCustomWallpaper,
  onToggleLang,
  onToggleFullscreen,
  onClearNotes,
  onClearAi,
  onClearMusic,
  onClearPhotos,
  onClearBrowserCache,
  onRegisterKeyHandler,
  onRegisterBackHandler,
}: SettingsAppProps) {
  const [view, setView] = useState<SettingsView>('main');
  const [batteryLevel, setBatteryLevel] = useState<string>('—');
  const [storageEstimate, setStorageEstimate] = useState<string>('—');
  const [confirmTarget, setConfirmTarget] = useState<string | null>(null);
  const [applyingWallpaper, setApplyingWallpaper] = useState(false);
  const wallpaperInputRef = useRef<HTMLInputElement | null>(null);
  const isOnline = useOnlineStatus();
  const { isInstalled } = usePWAInstall();

  useEffect(() => {
    onRegisterBackHandler?.(() => {
      if (view !== 'main') {
        setView('main');
        return true;
      }
      return false;
    });
  }, [view, onRegisterBackHandler]);

  useEffect(() => {
    onRegisterKeyHandler((ev: VirtualKeyEvent) => {
      if (ev.type === 'backspace' && view !== 'main') {
        setView('main');
      }
    });
  }, [view, onRegisterKeyHandler]);

  // Real live Battery API & Storage Estimate when viewing About or Storage
  useEffect(() => {
    if (view === 'main') return;

    const nav = navigator as Navigator & {
      getBattery?: () => Promise<{ level: number; charging: boolean }>;
    };
    if (view === 'about' && typeof nav.getBattery === 'function') {
      nav
        .getBattery()
        .then((b) => {
          const pct = Math.round(b.level * 100);
          setBatteryLevel(b.charging ? `${pct}% ⚡` : `${pct}%`);
        })
        .catch(() => setBatteryLevel('—'));
    }

    if (typeof navigator.storage?.estimate === 'function') {
      navigator.storage
        .estimate()
        .then((est) => {
          if (typeof est.usage === 'number') {
            setStorageEstimate(formatBytes(est.usage));
          }
        })
        .catch(() => setStorageEstimate('—'));
    }
  }, [view]);

  const triggerConfirm = (key: string, action: () => void) => {
    if (confirmTarget === key) {
      action();
      setConfirmTarget(null);
    } else {
      setConfirmTarget(key);
      window.setTimeout(() => {
        setConfirmTarget((curr) => (curr === key ? null : curr));
      }, 2800);
    }
  };

  const applyWallpaperBlob = async (blob: Blob) => {
    setApplyingWallpaper(true);
    try {
      const dataUrl = await compressWallpaperBlob(blob);
      onSetCustomWallpaper(dataUrl);
      onUpdateSettings({ wallpaper: 'custom' });
    } catch {
      // Ignore unreadable image
    } finally {
      setApplyingWallpaper(false);
    }
  };

  if (view === 'wallpaper') {
    return (
      <div className="flex-1 flex flex-col min-h-0 px-3.5 pt-0.5 pb-1">
        <input
          ref={wallpaperInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void applyWallpaperBlob(file);
            e.currentTarget.value = '';
          }}
        />

        <div className="flex items-center gap-2 pb-2 border-b border-white/10 shrink-0">
          <button
            type="button"
            onClick={() => setView('main')}
            aria-label="Back"
            className="min-w-[32px] min-h-[32px] -ml-1.5 rounded-lg flex items-center justify-center text-amber-300 hover:bg-white/10 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <span className="text-[14px] font-semibold text-white">Wallpaper</span>
          <button
            type="button"
            disabled={applyingWallpaper}
            onClick={() => wallpaperInputRef.current?.click()}
            className="ml-auto h-7 px-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#0b0b0f] text-[11px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
          >
            <Upload className="w-3 h-3" />
            <span>Photo</span>
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto oled-scroll py-2.5 space-y-3">
          {/* Active Custom Photo Card (when set) */}
          {customWallpaper && (
            <div className="flex items-center gap-2.5 p-2 rounded-xl bg-[#11131a] border border-white/10">
              <button
                type="button"
                onClick={() => onUpdateSettings({ wallpaper: 'custom' })}
                className={`relative w-12 h-16 rounded-lg overflow-hidden border shrink-0 cursor-pointer ${
                  settings.wallpaper === 'custom'
                    ? 'border-amber-400 ring-1 ring-amber-400'
                    : 'border-white/15'
                }`}
              >
                <img
                  src={customWallpaper}
                  alt="Custom wallpaper"
                  className="w-full h-full object-cover"
                />
                {settings.wallpaper === 'custom' && (
                  <span className="absolute bottom-1 right-1 w-4 h-4 rounded-full bg-amber-400 text-[#0b0b0f] flex items-center justify-center">
                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                  </span>
                )}
              </button>

              <div className="flex-1 min-w-0">
                <div className="text-xs font-semibold text-white">Custom Photo</div>
                <div className="text-[10.5px] text-white/45 mt-0.5">
                  {settings.wallpaper === 'custom' ? 'Active on Home' : 'Tap to apply'}
                </div>
              </div>

              <button
                type="button"
                aria-label="Remove custom wallpaper"
                onClick={() => {
                  onSetCustomWallpaper(null);
                  if (settings.wallpaper === 'custom') {
                    onUpdateSettings({ wallpaper: 'oled' });
                  }
                }}
                className="h-7 w-7 rounded-lg bg-white/[0.06] hover:bg-rose-500/20 text-white/60 hover:text-rose-300 flex items-center justify-center cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Curated Built-in OLED Wallpapers */}
          <div className="grid grid-cols-3 gap-2">
            {BUILTIN_WALLPAPERS.map((wp) => {
              const active = settings.wallpaper === wp.id;
              return (
                <button
                  key={wp.id}
                  type="button"
                  onClick={() => onUpdateSettings({ wallpaper: wp.id })}
                  className="flex flex-col items-center gap-1 group cursor-pointer"
                >
                  <div
                    style={wp.style}
                    className={`relative w-full aspect-[3/4] rounded-xl border transition-all overflow-hidden ${
                      active
                        ? 'border-amber-400 ring-1 ring-amber-400/80 scale-[1.02]'
                        : 'border-white/12 group-hover:border-white/30'
                    }`}
                  >
                    {/* Subtle miniature app dot preview */}
                    <div
                      className="absolute inset-x-2 top-1/2 -translate-y-1/2 grid grid-cols-3 gap-1.5 opacity-60 pointer-events-none"
                      aria-hidden="true"
                    >
                      {[0, 1, 2, 3, 4, 5].map((dot) => (
                        <span
                          key={dot}
                          className="w-2.5 h-2.5 rounded-full bg-white/30 mx-auto"
                        />
                      ))}
                    </div>

                    {active && (
                      <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-amber-400 text-[#0b0b0f] flex items-center justify-center shadow">
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      </span>
                    )}
                  </div>
                  <span
                    className={`text-[10px] font-medium truncate max-w-full ${
                      active ? 'text-amber-300' : 'text-white/60'
                    }`}
                  >
                    {wp.label}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Quick Pick from PocketKey Vintage Gallery */}
          {photos.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between text-[11px] text-white/50">
                <span>Gallery Photos</span>
                <span className="font-mono-tabular">{photos.length}</span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {photos.slice(0, 8).map((photo) => (
                  <GalleryMiniThumb
                    key={photo.id}
                    photo={photo}
                    onPick={(blob) => void applyWallpaperBlob(blob)}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (view === 'about') {
    const screenRes =
      typeof window !== 'undefined' ? `${window.innerWidth} × ${window.innerHeight}` : '—';

    const rows = [
      { label: 'Device', value: 'PocketKey' },
      { label: 'OS', value: 'PocketOS 1.0' },
      {
        label: 'Display',
        value: settings.einkEnabled
          ? `E-ink ${settings.einkRefreshHz}Hz`
          : screenRes,
        mono: true,
      },
      { label: 'Mode', value: isInstalled ? 'PWA Full' : 'Browser' },
      { label: 'Network', value: isOnline ? 'Online' : 'Offline' },
      { label: 'Battery', value: batteryLevel, mono: true },
      { label: 'Storage', value: storageEstimate, mono: true },
      { label: 'Apps', value: '9', mono: true },
    ];

    return (
      <div className="flex-1 flex flex-col min-h-0 px-3.5 pt-0.5 pb-1">
        <div className="flex items-center gap-2 pb-2 border-b border-white/10 shrink-0">
          <button
            type="button"
            onClick={() => setView('main')}
            aria-label="Back"
            className="min-w-[32px] min-h-[32px] -ml-1.5 rounded-lg flex items-center justify-center text-amber-300 hover:bg-white/10 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <span className="text-[14px] font-semibold text-white">About Phone</span>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto oled-scroll py-2.5 space-y-3">
          {/* Device Emblem */}
          <div className="flex items-center gap-3 p-3 rounded-2xl bg-[#13151d] border border-white/10">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#f8d13b] to-[#e4b115] flex items-center justify-center shrink-0">
              <Smartphone className="w-5.5 h-5.5 text-[#0b0b0f] stroke-[2.2]" />
            </div>
            <div className="min-w-0">
              <div className="text-[14px] font-bold text-white">PocketKey</div>
              <div className="text-[11px] font-mono-tabular text-white/45">PocketOS 1.0</div>
            </div>
          </div>

          {/* Hardware & System Specs */}
          <div className="rounded-2xl bg-[#11131a] border border-white/8 divide-y divide-white/8">
            {rows.map((row) => (
              <div
                key={row.label}
                className="flex items-center justify-between px-3 py-2.5 text-xs"
              >
                <span className="text-white/55">{row.label}</span>
                <span
                  className={`text-white/95 font-medium ${row.mono ? 'font-mono-tabular' : ''}`}
                >
                  {row.value}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (view === 'storage') {
    const items = [
      {
        key: 'photos',
        label: 'Photos',
        meta: `${photosCount} · ${formatBytes(photosBytes)}`,
        disabled: photosCount === 0,
        onClear: onClearPhotos,
      },
      {
        key: 'music',
        label: 'Music',
        meta: `${musicCount} · ${formatBytes(musicBytes)}`,
        disabled: musicCount === 0,
        onClear: onClearMusic,
      },
      {
        key: 'notes',
        label: 'Notes',
        meta: `${notesCount}`,
        disabled: notesCount === 0,
        onClear: onClearNotes,
      },
      {
        key: 'ai',
        label: 'AI Chat',
        meta: `${aiCount}`,
        disabled: aiCount === 0,
        onClear: onClearAi,
      },
      {
        key: 'browser',
        label: 'Browser Cache',
        meta: 'Offline',
        disabled: false,
        onClear: onClearBrowserCache,
      },
    ];

    return (
      <div className="flex-1 flex flex-col min-h-0 px-3.5 pt-0.5 pb-1">
        <div className="flex items-center gap-2 pb-2 border-b border-white/10 shrink-0">
          <button
            type="button"
            onClick={() => setView('main')}
            aria-label="Back"
            className="min-w-[32px] min-h-[32px] -ml-1.5 rounded-lg flex items-center justify-center text-amber-300 hover:bg-white/10 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <span className="text-[14px] font-semibold text-white">Storage</span>
          <span className="ml-auto font-mono-tabular text-[11px] text-white/45">
            {storageEstimate}
          </span>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto oled-scroll py-2.5">
          <div className="rounded-2xl bg-[#11131a] border border-white/8 divide-y divide-white/8">
            {items.map((item) => (
              <div
                key={item.key}
                className="flex items-center justify-between gap-2 px-3 py-2.5"
              >
                <div className="min-w-0">
                  <div className="text-xs font-medium text-white/90">{item.label}</div>
                  <div className="text-[10.5px] font-mono-tabular text-white/45">{item.meta}</div>
                </div>

                <button
                  type="button"
                  disabled={item.disabled}
                  onClick={() => triggerConfirm(item.key, item.onClear)}
                  className={`h-7 px-2.5 rounded-lg text-[11px] font-medium flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-25 ${
                    confirmTarget === item.key
                      ? 'bg-rose-500/25 border border-rose-400/40 text-rose-200'
                      : 'bg-white/[0.06] text-white/70 hover:text-rose-300'
                  }`}
                >
                  <Trash2 className="w-3 h-3" />
                  <span>{confirmTarget === item.key ? 'Confirm' : 'Clear'}</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 px-3.5 pt-0.5 pb-1">
      {/* Header */}
      <div className="flex items-center justify-between pb-2 shrink-0">
        <h2 className="text-[15px] font-semibold text-white tracking-tight">Settings</h2>
      </div>

      {/* Grouped Basic Phone Settings */}
      <div className="flex-1 min-h-0 overflow-y-auto oled-scroll space-y-2.5 pb-1">
        {/* Display & Body */}
        <div className="rounded-2xl bg-[#11131a] border border-white/8 divide-y divide-white/8">
          {/* Brightness Slider */}
          <div className="px-3 py-2.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-xs font-medium text-white/90">
                <Sun className="w-3.5 h-3.5 text-amber-300" />
                <span>Brightness</span>
              </span>
              <span className="font-mono-tabular text-[11px] text-white/50">
                {settings.brightness}%
              </span>
            </div>
            <input
              type="range"
              min={35}
              max={100}
              step={5}
              value={settings.brightness}
              aria-label="Screen brightness"
              onChange={(e) => onUpdateSettings({ brightness: Number(e.target.value) })}
              className="w-full h-1.5 rounded-full accent-amber-400 cursor-pointer"
            />
          </div>

          {/* E-ink Display Mode + 10-30Hz Refresh Rate */}
          <div className="px-3 py-2.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-xs font-medium text-white/90">
                <BookOpen className="w-3.5 h-3.5 text-zinc-200" />
                <span>E-ink</span>
              </span>
              <SwitchToggle
                checked={settings.einkEnabled}
                onChange={() => onUpdateSettings({ einkEnabled: !settings.einkEnabled })}
                label="Toggle E-ink display mode"
              />
            </div>

            {settings.einkEnabled && (
              <div className="flex items-center gap-1 pt-0.5">
                {EINK_HZ_OPTIONS.map((hz) => {
                  const active = settings.einkRefreshHz === hz;
                  return (
                    <button
                      key={hz}
                      type="button"
                      onClick={() => onUpdateSettings({ einkRefreshHz: hz })}
                      className={`flex-1 h-6 rounded-md font-mono-tabular text-[10px] font-bold transition-colors cursor-pointer ${
                        active
                          ? 'bg-amber-400 text-[#0b0b0f]'
                          : 'bg-white/[0.07] text-white/60 hover:text-white'
                      }`}
                    >
                      {hz}Hz
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Body Color Swatches */}
          <div className="flex items-center justify-between px-3 py-2.5">
            <span className="text-xs font-medium text-white/90">Body</span>
            <div className="flex items-center gap-2">
              {CHASSIS_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-label={opt.label}
                  onClick={() => onUpdateSettings({ chassisTheme: opt.id })}
                  className={`w-5 h-5 rounded-full ${opt.swatch} transition-transform cursor-pointer ${
                    settings.chassisTheme === opt.id
                      ? 'ring-2 ring-white ring-offset-2 ring-offset-[#11131a] scale-110'
                      : 'opacity-70 hover:opacity-100'
                  }`}
                />
              ))}
            </div>
          </div>

          {/* Home Screen Wallpaper Picker */}
          <button
            type="button"
            onClick={() => setView('wallpaper')}
            className="w-full flex items-center justify-between px-3 py-2.5 hover:bg-white/[0.04] transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2 text-xs font-medium text-white/90">
              <ImageIcon className="w-3.5 h-3.5 text-fuchsia-300" />
              <span>Wallpaper</span>
            </span>
            <span className="flex items-center gap-1.5 text-[11px] text-white/50">
              <span>{getWallpaperLabel(settings.wallpaper)}</span>
              <ChevronRight className="w-4 h-4 text-white/35" />
            </span>
          </button>

          {/* Full View Toggle */}
          {fullscreenSupported && (
            <div className="flex items-center justify-between px-3 py-2.5">
              <span className="flex items-center gap-2 text-xs font-medium text-white/90">
                <Maximize2 className="w-3.5 h-3.5 text-sky-300" />
                <span>Full View</span>
              </span>
              <SwitchToggle
                checked={isFullscreen}
                onChange={onToggleFullscreen}
                label="Toggle Full View"
              />
            </div>
          )}

          {/* 24-Hour Clock */}
          <div className="flex items-center justify-between px-3 py-2.5">
            <span className="flex items-center gap-2 text-xs font-medium text-white/90">
              <Clock className="w-3.5 h-3.5 text-indigo-300" />
              <span>24h Clock</span>
            </span>
            <SwitchToggle
              checked={settings.use24HourClock}
              onChange={() => onUpdateSettings({ use24HourClock: !settings.use24HourClock })}
              label="Toggle 24-hour clock"
            />
          </div>
        </div>

        {/* Sound & Keyboard */}
        <div className="rounded-2xl bg-[#11131a] border border-white/8 divide-y divide-white/8">
          <div className="flex items-center justify-between px-3 py-2.5">
            <span className="flex items-center gap-2 text-xs font-medium text-white/90">
              <Volume2 className="w-3.5 h-3.5 text-emerald-300" />
              <span>Key Sound</span>
            </span>
            <SwitchToggle
              checked={settings.soundEnabled}
              onChange={() => onUpdateSettings({ soundEnabled: !settings.soundEnabled })}
              label="Toggle key sound"
            />
          </div>

          <div className="flex items-center justify-between px-3 py-2.5">
            <span className="flex items-center gap-2 text-xs font-medium text-white/90">
              <Vibrate className="w-3.5 h-3.5 text-violet-300" />
              <span>Vibration</span>
            </span>
            <SwitchToggle
              checked={settings.hapticsEnabled}
              onChange={() => onUpdateSettings({ hapticsEnabled: !settings.hapticsEnabled })}
              label="Toggle vibration"
            />
          </div>

          <button
            type="button"
            onClick={onToggleLang}
            className="w-full flex items-center justify-between px-3 py-2.5 hover:bg-white/[0.04] transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2 text-xs font-medium text-white/90">
              <Globe className="w-3.5 h-3.5 text-pink-300" />
              <span>Keyboard</span>
            </span>
            <span className="text-xs font-semibold text-amber-300">
              {keyboardLang === 'mm' ? 'မြန်မာ' : 'EN'}
            </span>
          </button>

          <div className="flex items-center justify-between px-3 py-2.5">
            <span className="flex items-center gap-2 text-xs font-medium text-white/90">
              <ShieldAlert className="w-3.5 h-3.5 text-rose-300" />
              <span>Back Warning</span>
            </span>
            <SwitchToggle
              checked={settings.backWarningEnabled}
              onChange={() =>
                onUpdateSettings({ backWarningEnabled: !settings.backWarningEnabled })
              }
              label="Toggle back button warning"
            />
          </div>
        </div>

        {/* Storage & About Phone */}
        <div className="rounded-2xl bg-[#11131a] border border-white/8 divide-y divide-white/8">
          <button
            type="button"
            onClick={() => setView('storage')}
            className="w-full flex items-center justify-between px-3 py-2.5 hover:bg-white/[0.04] transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2 text-xs font-medium text-white/90">
              <HardDrive className="w-3.5 h-3.5 text-cyan-300" />
              <span>Storage</span>
            </span>
            <ChevronRight className="w-4 h-4 text-white/35" />
          </button>

          <button
            type="button"
            onClick={() => setView('about')}
            className="w-full flex items-center justify-between px-3 py-2.5 hover:bg-white/[0.04] transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2 text-xs font-medium text-white/90">
              <Info className="w-3.5 h-3.5 text-amber-300" />
              <span>About Phone</span>
            </span>
            <ChevronRight className="w-4 h-4 text-white/35" />
          </button>
        </div>
      </div>
    </div>
  );
}
