/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { type CSSProperties, useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Calculator,
  Camera,
  Gamepad2,
  Globe,
  Images,
  Music,
  NotebookPen,
  Settings,
  Sparkles,
} from 'lucide-react';
import {
  AppId,
  ChassisTheme,
  ChatMessage,
  EinkRefreshHz,
  KeyboardLang,
  MusicTrack,
  NoteItem,
  PhoneSettings,
  PhotoItem,
  VirtualKeyEvent,
  WallpaperPreset,
} from './types/phone';
import { StatusBar } from './components/StatusBar';
import { HomeScreen } from './components/HomeScreen';
import { ClickWheelNav, WheelDirection } from './components/ClickWheelNav';
import { PhysicalKeyboard } from './components/PhysicalKeyboard';
import { PWAInstallButton } from './components/PWAInstallButton';
import { BackWarningModal } from './components/BackWarningModal';
import { LockScreen } from './components/LockScreen';
import { NoteApp } from './components/apps/NoteApp';
import { CalculatorApp } from './components/apps/CalculatorApp';
import { BrowserApp } from './components/apps/BrowserApp';
import { AiApp } from './components/apps/AiApp';
import { MusicApp, RepeatMode } from './components/apps/MusicApp';
import { CameraApp } from './components/apps/CameraApp';
import { GalleryApp } from './components/apps/GalleryApp';
import { GamesApp } from './components/apps/GamesApp';
import { SettingsApp } from './components/apps/SettingsApp';
import { playKeyClick, playLockClick, playWheelTick } from './utils/sound';
import { getBuiltinWallpaperStyle } from './utils/wallpapers';
import {
  clearAllTracks,
  deleteTrackById,
  isAudioFile,
  loadAllTracks,
  parseTrackTitleAndArtist,
  readAudioDuration,
  saveTracks,
} from './utils/musicDb';
import {
  clearAllPhotos,
  deletePhotoById,
  isImageFile,
  loadAllPhotos,
  savePhoto,
  savePhotos,
} from './utils/photoDb';

const NOTES_STORAGE_KEY = 'pocketkey_notes_v1';
const AI_STORAGE_KEY = 'pocketkey_ai_messages_v1';
const SETTINGS_STORAGE_KEY = 'pocketkey_settings_v1';
const CUSTOM_WALLPAPER_KEY = 'pocketkey_custom_wallpaper_v1';
const BROWSER_CACHE_KEY = 'pocketkey_reader_cache_v1';

const DEFAULT_SETTINGS: PhoneSettings = {
  brightness: 100,
  soundEnabled: true,
  hapticsEnabled: true,
  use24HourClock: true,
  backWarningEnabled: true,
  chassisTheme: 'yellow',
  einkEnabled: false,
  einkRefreshHz: 15,
  wallpaper: 'oled',
};

const THEME_META_COLORS: Record<ChassisTheme, string> = {
  yellow: '#F4C424',
  white: '#EEEEEA',
  graphite: '#24262E',
  orange: '#F97316',
  emerald: '#16A34A',
};

const THEME_SIDE_BUTTON_CLASSES: Record<ChassisTheme, string> = {
  yellow: 'bg-[#d9a811]',
  white: 'bg-[#cfcfc9]',
  graphite: 'bg-[#181a20]',
  orange: 'bg-[#c2410c]',
  emerald: 'bg-[#15803d]',
};

const INITIAL_NOTES: NoteItem[] = [];

const APP_ORDER: Array<Exclude<AppId, 'home'>> = [
  'note',
  'calculator',
  'browser',
  'ai',
  'music',
  'camera',
  'gallery',
  'games',
  'settings',
];

function loadSettings(): PhoneSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<PhoneSettings>;
    const validThemes: ChassisTheme[] = ['yellow', 'white', 'graphite', 'orange', 'emerald'];
    const validHz: EinkRefreshHz[] = [10, 15, 24, 30];
    const validWallpapers: WallpaperPreset[] = [
      'oled',
      'amber-dusk',
      'emerald-mist',
      'midnight-aurora',
      'retro-grid',
      'sakura-night',
      'custom',
    ];
    return {
      brightness:
        typeof parsed.brightness === 'number'
          ? Math.min(100, Math.max(35, parsed.brightness))
          : DEFAULT_SETTINGS.brightness,
      soundEnabled:
        typeof parsed.soundEnabled === 'boolean'
          ? parsed.soundEnabled
          : DEFAULT_SETTINGS.soundEnabled,
      hapticsEnabled:
        typeof parsed.hapticsEnabled === 'boolean'
          ? parsed.hapticsEnabled
          : DEFAULT_SETTINGS.hapticsEnabled,
      use24HourClock:
        typeof parsed.use24HourClock === 'boolean'
          ? parsed.use24HourClock
          : DEFAULT_SETTINGS.use24HourClock,
      backWarningEnabled:
        typeof parsed.backWarningEnabled === 'boolean'
          ? parsed.backWarningEnabled
          : DEFAULT_SETTINGS.backWarningEnabled,
      chassisTheme:
        parsed.chassisTheme && validThemes.includes(parsed.chassisTheme)
          ? parsed.chassisTheme
          : DEFAULT_SETTINGS.chassisTheme,
      einkEnabled:
        typeof parsed.einkEnabled === 'boolean'
          ? parsed.einkEnabled
          : DEFAULT_SETTINGS.einkEnabled,
      einkRefreshHz:
        parsed.einkRefreshHz && validHz.includes(parsed.einkRefreshHz)
          ? parsed.einkRefreshHz
          : DEFAULT_SETTINGS.einkRefreshHz,
      wallpaper:
        parsed.wallpaper && validWallpapers.includes(parsed.wallpaper)
          ? parsed.wallpaper
          : DEFAULT_SETTINGS.wallpaper,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function loadNotes(): NoteItem[] {
  try {
    const raw = window.localStorage.getItem(NOTES_STORAGE_KEY);
    if (!raw) return INITIAL_NOTES;
    const parsed = JSON.parse(raw) as NoteItem[];
    return Array.isArray(parsed) ? parsed : INITIAL_NOTES;
  } catch {
    return INITIAL_NOTES;
  }
}

function loadAiMessages(): ChatMessage[] {
  try {
    const raw = window.localStorage.getItem(AI_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ChatMessage[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

interface DirectoryPickerHandle {
  name: string;
  entries: () => AsyncIterable<[string, FileSystemHandle]>;
}

async function collectAudioFromDirectory(
  dirHandle: DirectoryPickerHandle,
  folderPath: string,
  out: Array<{ file: File; folder: string }>
): Promise<void> {
  for await (const [, handle] of dirHandle.entries()) {
    if (handle.kind === 'file') {
      try {
        const file = await (handle as FileSystemFileHandle).getFile();
        if (isAudioFile(file)) {
          out.push({ file, folder: folderPath || dirHandle.name });
        }
      } catch {
        // Skip unreadable entries
      }
    } else if (handle.kind === 'directory') {
      await collectAudioFromDirectory(
        handle as unknown as DirectoryPickerHandle,
        handle.name,
        out
      );
    }
  }
}

export default function App() {
  const [activeApp, setActiveApp] = useState<AppId>('home');
  const [keyboardLang, setKeyboardLang] = useState<KeyboardLang>('en');
  const [settings, setSettings] = useState<PhoneSettings>(() => loadSettings());
  const [customWallpaper, setCustomWallpaper] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem(CUSTOM_WALLPAPER_KEY);
    } catch {
      return null;
    }
  });
  const [homeQuickQuery, setHomeQuickQuery] = useState('');
  const [pressedPhysicalKey, setPressedPhysicalKey] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [einkFlashKey, setEinkFlashKey] = useState(0);
  const [isLocked, setIsLocked] = useState(false);

  // Back button exit warning state
  const [showBackWarning, setShowBackWarning] = useState(false);
  const allowExitRef = useRef(false);
  const backWarningEnabledRef = useRef(settings.backWarningEnabled);

  const updateSettings = useCallback((patch: Partial<PhoneSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleSetCustomWallpaper = useCallback((dataUrl: string | null) => {
    setCustomWallpaper(dataUrl);
    try {
      if (dataUrl) {
        window.localStorage.setItem(CUSTOM_WALLPAPER_KEY, dataUrl);
      } else {
        window.localStorage.removeItem(CUSTOM_WALLPAPER_KEY);
      }
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  // Immersive Full View (hides Android status/notification bar)
  const [isFullscreen, setIsFullscreen] = useState(false);
  const userExitedFullscreenRef = useRef(false);
  const fullscreenSupported =
    typeof document !== 'undefined' &&
    typeof document.documentElement?.requestFullscreen === 'function';

  // Persistent Note & AI state
  const [notes, setNotes] = useState<NoteItem[]>(() => loadNotes());
  const [aiMessages, setAiMessages] = useState<ChatMessage[]>(() => loadAiMessages());
  const [pendingAiPrompt, setPendingAiPrompt] = useState<string | null>(null);

  // Persistent Offline Music Player & Photo Roll state
  const [tracks, setTracks] = useState<MusicTrack[]>([]);
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [currentTrackId, setCurrentTrackId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [shuffle, setShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('all');
  const [scanningMusic, setScanningMusic] = useState(false);
  const [scanStatus, setScanStatus] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const loadedTrackIdRef = useRef<string | null>(null);
  const keyHandlerRef = useRef<((ev: VirtualKeyEvent) => void) | null>(null);
  const backHandlerRef = useRef<(() => boolean) | null>(null);
  const screenContentRef = useRef<HTMLDivElement | null>(null);
  const pressFlashTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2200);
  }, []);

  // Load saved offline music tracks & photos from IndexedDB on startup
  useEffect(() => {
    let active = true;
    void loadAllTracks().then((saved) => {
      if (!active) return;
      setTracks(saved);
      if (saved.length > 0) {
        setCurrentTrackId((prev) => prev ?? saved[0].id);
      }
    });
    void loadAllPhotos().then((savedPhotos) => {
      if (!active) return;
      setPhotos(savedPhotos);
    });
    return () => {
      active = false;
    };
  }, []);

  // Offline-ready Service Worker notification
  useEffect(() => {
    const handleOfflineReady = () => {
      showToast('Offline Ready');
    };
    window.addEventListener('pocketkey-offline-ready', handleOfflineReady);
    return () => window.removeEventListener('pocketkey-offline-ready', handleOfflineReady);
  }, [showToast]);

  // Sync persisted settings + browser theme-color + backWarningEnabledRef
  useEffect(() => {
    backWarningEnabledRef.current = settings.backWarningEnabled;
    try {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage errors
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', THEME_META_COLORS[settings.chassisTheme]);
    }
  }, [settings]);

  // Trigger authentic E-ink full-refresh polarity clear pulse when switching apps or turning E-ink ON
  useEffect(() => {
    if (!settings.einkEnabled) return;
    setEinkFlashKey((k) => k + 1);
  }, [settings.einkEnabled, activeApp]);

  // Real 10-30Hz E-ink Refresh Rate Throttler (quantizes requestAnimationFrame across the app)
  useEffect(() => {
    if (!settings.einkEnabled) return;

    const nativeRAF = window.requestAnimationFrame.bind(window);
    const nativeCancelRAF = window.cancelAnimationFrame.bind(window);
    const minInterval = 1000 / settings.einkRefreshHz;

    let nextId = 1;
    let lastFlush = 0;
    let scheduledNativeId: number | null = null;
    const pending = new Map<number, FrameRequestCallback>();

    const flush = (now: number) => {
      scheduledNativeId = null;
      if (now - lastFlush < minInterval) {
        scheduledNativeId = nativeRAF(flush);
        return;
      }
      lastFlush = now;
      const batch = Array.from(pending.values());
      pending.clear();
      for (const cb of batch) {
        try {
          cb(now);
        } catch {
          // Isolate callback errors
        }
      }
    };

    window.requestAnimationFrame = (cb: FrameRequestCallback): number => {
      const id = nextId++;
      pending.set(id, cb);
      if (scheduledNativeId === null) {
        scheduledNativeId = nativeRAF(flush);
      }
      return id;
    };

    window.cancelAnimationFrame = (id: number): void => {
      if (pending.has(id)) {
        pending.delete(id);
      } else {
        nativeCancelRAF(id);
      }
    };

    return () => {
      if (scheduledNativeId !== null) {
        nativeCancelRAF(scheduledNativeId);
      }
      window.requestAnimationFrame = nativeRAF;
      window.cancelAnimationFrame = nativeCancelRAF;
      const leftover = Array.from(pending.values());
      pending.clear();
      if (leftover.length > 0) {
        nativeRAF((ts) => {
          for (const cb of leftover) {
            try {
              cb(ts);
            } catch {
              // Ignore cleanup errors
            }
          }
        });
      }
    };
  }, [settings.einkEnabled, settings.einkRefreshHz]);

  // Phone Hardware / Browser Back Button Warning Interceptor
  useEffect(() => {
    if (!window.history.state?.pocketkeyGuard) {
      window.history.pushState({ pocketkeyGuard: true }, '');
    }

    const handlePopState = () => {
      if (allowExitRef.current || !backWarningEnabledRef.current) {
        return;
      }
      // Immediately trap history so the app stays open and display the warning modal
      window.history.pushState({ pocketkeyGuard: true }, '');
      setShowBackWarning(true);
    };

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (allowExitRef.current || !backWarningEnabledRef.current) return;
      e.preventDefault();
      e.returnValue = '';
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, []);

  // Track browser Fullscreen state & auto-enter immersive Full View on mobile touch
  const requestImmersiveFullscreen = useCallback(async () => {
    const el = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    try {
      if (typeof el.requestFullscreen === 'function') {
        await el.requestFullscreen({ navigationUI: 'hide' });
      } else if (typeof el.webkitRequestFullscreen === 'function') {
        await el.webkitRequestFullscreen();
      }
    } catch {
      // Silently ignore if browser blocks fullscreen
    }
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    const active = Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
    try {
      if (active) {
        userExitedFullscreenRef.current = true;
        if (typeof doc.exitFullscreen === 'function') {
          await doc.exitFullscreen();
        } else if (typeof doc.webkitExitFullscreen === 'function') {
          await doc.webkitExitFullscreen();
        }
      } else {
        userExitedFullscreenRef.current = false;
        await requestImmersiveFullscreen();
      }
    } catch {
      // Ignore fullscreen exit errors
    }
  }, [requestImmersiveFullscreen]);

  useEffect(() => {
    const doc = document as Document & { webkitFullscreenElement?: Element | null };
    const syncState = () => {
      setIsFullscreen(Boolean(doc.fullscreenElement || doc.webkitFullscreenElement));
    };
    syncState();
    document.addEventListener('fullscreenchange', syncState);
    document.addEventListener('webkitfullscreenchange', syncState);

    // On mobile touch phones, seamlessly hide top Android status bar on first touch
    const handleFirstMobileTap = () => {
      const isTouchMobile =
        window.matchMedia('(pointer: coarse)').matches && window.innerWidth < 768;
      if (
        !isTouchMobile ||
        userExitedFullscreenRef.current ||
        doc.fullscreenElement ||
        doc.webkitFullscreenElement
      ) {
        return;
      }
      void requestImmersiveFullscreen();
    };

    window.addEventListener('pointerdown', handleFirstMobileTap, { passive: true });
    return () => {
      document.removeEventListener('fullscreenchange', syncState);
      document.removeEventListener('webkitfullscreenchange', syncState);
      window.removeEventListener('pointerdown', handleFirstMobileTap);
    };
  }, [requestImmersiveFullscreen]);

  useEffect(() => {
    try {
      window.localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(notes));
    } catch {
      // Ignore storage quota errors
    }
  }, [notes]);

  useEffect(() => {
    try {
      window.localStorage.setItem(AI_STORAGE_KEY, JSON.stringify(aiMessages.slice(-40)));
    } catch {
      // Ignore storage quota errors
    }
  }, [aiMessages]);

  // Cleanup audio object URL on unmount
  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
    };
  }, []);

  const currentTrack = tracks.find((t) => t.id === currentTrackId) ?? null;

  const playTrackById = useCallback(
    (trackId: string, autoPlay = true) => {
      const target = tracks.find((t) => t.id === trackId);
      const audio = audioRef.current;
      if (!target || !audio) return;

      if (loadedTrackIdRef.current === target.id) {
        if (autoPlay) {
          audio
            .play()
            .then(() => setIsPlaying(true))
            .catch(() => setIsPlaying(false));
        }
        return;
      }

      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }

      const url = URL.createObjectURL(target.blob);
      objectUrlRef.current = url;
      loadedTrackIdRef.current = target.id;
      setCurrentTrackId(target.id);
      setCurrentTime(0);
      setDuration(target.duration || 0);

      audio.src = url;
      audio.load();
      if (autoPlay) {
        audio
          .play()
          .then(() => setIsPlaying(true))
          .catch(() => setIsPlaying(false));
      }
    },
    [tracks]
  );

  const handleSelectTrack = useCallback(
    (trackId: string) => {
      const audio = audioRef.current;
      if (trackId === currentTrackId && loadedTrackIdRef.current === trackId && audio) {
        if (audio.paused) {
          audio
            .play()
            .then(() => setIsPlaying(true))
            .catch(() => setIsPlaying(false));
        } else {
          audio.pause();
          setIsPlaying(false);
        }
        return;
      }
      playTrackById(trackId, true);
    },
    [currentTrackId, playTrackById]
  );

  const handleTogglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || tracks.length === 0) return;

    const targetId = currentTrackId ?? tracks[0].id;
    if (loadedTrackIdRef.current !== targetId) {
      playTrackById(targetId, true);
      return;
    }

    if (audio.paused) {
      audio
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  }, [currentTrackId, playTrackById, tracks]);

  const handleNextTrack = useCallback(() => {
    if (tracks.length === 0) return;
    if (shuffle && tracks.length > 1) {
      const candidates = tracks.filter((t) => t.id !== currentTrackId);
      const pick = candidates[Math.floor(Math.random() * candidates.length)];
      if (pick) playTrackById(pick.id, true);
      return;
    }
    const idx = tracks.findIndex((t) => t.id === currentTrackId);
    const nextIdx = idx < 0 ? 0 : (idx + 1) % tracks.length;
    playTrackById(tracks[nextIdx].id, true);
  }, [tracks, shuffle, currentTrackId, playTrackById]);

  const handlePrevTrack = useCallback(() => {
    const audio = audioRef.current;
    if (tracks.length === 0) return;
    if (audio && audio.currentTime > 3) {
      audio.currentTime = 0;
      setCurrentTime(0);
      return;
    }
    const idx = tracks.findIndex((t) => t.id === currentTrackId);
    const prevIdx = idx <= 0 ? tracks.length - 1 : idx - 1;
    playTrackById(tracks[prevIdx].id, true);
  }, [tracks, currentTrackId, playTrackById]);

  const handleSeek = useCallback((seconds: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = seconds;
    setCurrentTime(seconds);
  }, []);

  // Media Session API for Android/Chrome lock screen & notification playback controls
  useEffect(() => {
    if (!('mediaSession' in navigator) || !currentTrack) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artist,
        album: currentTrack.folder || 'PocketKey Music',
        artwork: [
          { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
        ],
      });
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
      navigator.mediaSession.setActionHandler('play', handleTogglePlay);
      navigator.mediaSession.setActionHandler('pause', handleTogglePlay);
      navigator.mediaSession.setActionHandler('nexttrack', handleNextTrack);
      navigator.mediaSession.setActionHandler('previoustrack', handlePrevTrack);
    } catch {
      // Ignore browsers without full MediaSession support
    }
  }, [currentTrack, isPlaying, handleTogglePlay, handleNextTrack, handlePrevTrack]);

  // Process imported or scanned audio files and persist to IndexedDB for offline playback
  const ingestAudioEntries = useCallback(
    async (entries: Array<{ file: File; folder: string }>) => {
      if (entries.length === 0) {
        setScanStatus('No audio found');
        window.setTimeout(() => setScanStatus(null), 1800);
        return;
      }

      setScanningMusic(true);
      setScanStatus(`${entries.length} files...`);

      try {
        const existingKeys = new Set(tracks.map((t) => `${t.fileName}|${t.size}`));
        const newlyAdded: MusicTrack[] = [];

        for (let i = 0; i < entries.length; i++) {
          const { file, folder } = entries[i];
          const dedupKey = `${file.name}|${file.size}`;
          if (existingKeys.has(dedupKey)) continue;
          existingKeys.add(dedupKey);

          setScanStatus(`Importing ${i + 1} / ${entries.length}: ${file.name}`);
          const { title, artist } = parseTrackTitleAndArtist(file.name);
          const dur = await readAudioDuration(file);

          newlyAdded.push({
            id: `trk-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
            title,
            artist,
            folder,
            fileName: file.name,
            mimeType: file.type || 'audio/mpeg',
            size: file.size,
            duration: dur,
            addedAt: Date.now(),
            blob: file,
          });
        }

        if (newlyAdded.length > 0) {
          await saveTracks(newlyAdded);
          setTracks((prev) => {
            const merged = [...prev, ...newlyAdded];
            merged.sort((a, b) => a.title.localeCompare(b.title));
            return merged;
          });
          setCurrentTrackId((prev) => prev ?? newlyAdded[0].id);
          showToast(`+${newlyAdded.length}`);
        } else {
          showToast('Added');
        }
      } catch {
        showToast('Error');
      } finally {
        setScanningMusic(false);
        setScanStatus(null);
      }
    },
    [tracks, showToast]
  );

  const handleImportFiles = useCallback(
    (files: FileList | File[]) => {
      const list = Array.from(files).filter(isAudioFile);
      const entries = list.map((file) => {
        const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath || '';
        const folder = rel.includes('/') ? rel.split('/').slice(-2, -1)[0] : 'Phone Storage';
        return { file, folder };
      });
      void ingestAudioEntries(entries);
    },
    [ingestAudioEntries]
  );

  const handleScanFolder = useCallback(async () => {
    const picker = (
      window as unknown as {
        showDirectoryPicker?: (opts?: { mode?: string }) => Promise<DirectoryPickerHandle>;
      }
    ).showDirectoryPicker;

    if (!picker) return;
    try {
      setScanningMusic(true);
      setScanStatus('Select Music folder...');
      const dirHandle = await picker({ mode: 'read' });
      const found: Array<{ file: File; folder: string }> = [];
      setScanStatus(`Scanning "${dirHandle.name}"...`);
      await collectAudioFromDirectory(dirHandle, dirHandle.name, found);
      await ingestAudioEntries(found);
    } catch (err) {
      setScanningMusic(false);
      setScanStatus(null);
      if (err instanceof Error && err.name !== 'AbortError') {
        showToast('Folder scan failed — try Add button');
      }
    }
  }, [ingestAudioEntries, showToast]);

  const handleDeleteTrack = useCallback(
    (trackId: string) => {
      void deleteTrackById(trackId);
      setTracks((prev) => {
        const remaining = prev.filter((t) => t.id !== trackId);
        if (currentTrackId === trackId) {
          if (audioRef.current) {
            audioRef.current.pause();
            audioRef.current.src = '';
          }
          loadedTrackIdRef.current = null;
          setIsPlaying(false);
          setCurrentTime(0);
          setDuration(0);
          setCurrentTrackId(remaining[0]?.id ?? null);
        }
        return remaining;
      });
    },
    [currentTrackId]
  );

  const handleClearAllTracks = useCallback(() => {
    void clearAllTracks();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = '';
    }
    loadedTrackIdRef.current = null;
    setTracks([]);
    setCurrentTrackId(null);
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    showToast('Music library cleared');
  }, [showToast]);

  const handleCapturePhoto = useCallback(
    (photo: PhotoItem) => {
      setPhotos((prev) => [photo, ...prev]);
      void savePhoto(photo);
    },
    []
  );

  const handleImportPhotos = useCallback(
    (files: FileList | File[]) => {
      const list = Array.from(files).filter(isImageFile);
      if (list.length === 0) return;
      const now = Date.now();
      const added: PhotoItem[] = list.map((file, idx) => ({
        id: `img-${now}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: now + idx,
        filmStock: 'import',
        aspect: '4:3',
        width: 0,
        height: 0,
        size: file.size,
        mimeType: file.type || 'image/jpeg',
        dateStamped: false,
        blob: file,
      }));
      setPhotos((prev) => [...added, ...prev]);
      void savePhotos(added);
      showToast(`+${added.length}`);
    },
    [showToast]
  );

  const handleDeletePhoto = useCallback((id: string) => {
    setPhotos((prev) => prev.filter((p) => p.id !== id));
    void deletePhotoById(id);
  }, []);

  const handleClearAllPhotos = useCallback(() => {
    setPhotos([]);
    void clearAllPhotos();
    showToast('Cleared');
  }, [showToast]);

  const handleClearNotes = useCallback(() => {
    setNotes([]);
    showToast('Cleared');
  }, [showToast]);

  const handleClearAi = useCallback(() => {
    setAiMessages([]);
    showToast('Cleared');
  }, [showToast]);

  const handleClearBrowserCache = useCallback(() => {
    try {
      window.localStorage.removeItem(BROWSER_CACHE_KEY);
    } catch {
      // Ignore storage errors
    }
    showToast('Cleared');
  }, [showToast]);

  const handleKeyFeedback = useCallback(
    (heavy = false) => {
      playKeyClick(settings.soundEnabled, heavy);
      if (settings.hapticsEnabled && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(heavy ? 12 : 7);
        } catch {
          // Ignore unsupported vibrate errors
        }
      }
    },
    [settings.soundEnabled, settings.hapticsEnabled]
  );

  const handleWheelTick = useCallback(() => {
    playWheelTick(settings.soundEnabled);
    if (settings.hapticsEnabled && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(4);
      } catch {
        // Ignore unsupported vibrate errors
      }
    }
  }, [settings.soundEnabled, settings.hapticsEnabled]);

  const registerKeyHandler = useCallback((handler: (ev: VirtualKeyEvent) => void) => {
    keyHandlerRef.current = handler;
  }, []);

  const registerBackHandler = useCallback((handler: () => boolean) => {
    backHandlerRef.current = handler;
  }, []);

  const openApp = useCallback((app: AppId) => {
    backHandlerRef.current = null;
    setActiveApp(app);
    setHomeQuickQuery('');
  }, []);

  const handleLock = useCallback(() => {
    playLockClick(settings.soundEnabled, true);
    if (settings.hapticsEnabled && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(14);
      } catch {
        // Ignore vibrate errors
      }
    }
    setShowBackWarning(false);
    setIsLocked(true);
  }, [settings.hapticsEnabled, settings.soundEnabled]);

  const handleUnlock = useCallback(() => {
    playLockClick(settings.soundEnabled, false);
    if (settings.hapticsEnabled && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(9);
      } catch {
        // Ignore vibrate errors
      }
    }
    setIsLocked(false);
  }, [settings.hapticsEnabled, settings.soundEnabled]);

  const handleGoHome = useCallback(() => {
    if (isLocked) {
      handleUnlock();
      return;
    }
    backHandlerRef.current = null;
    setActiveApp('home');
    setHomeQuickQuery('');
  }, [handleUnlock, isLocked]);

  const handleHardwareBack = useCallback(() => {
    if (isLocked) {
      return;
    }
    if (showBackWarning) {
      setShowBackWarning(false);
      return;
    }
    if (activeApp !== 'home') {
      if (backHandlerRef.current?.()) {
        return;
      }
      handleGoHome();
      return;
    }
    if (homeQuickQuery) {
      setHomeQuickQuery('');
      return;
    }
    if (settings.backWarningEnabled) {
      setShowBackWarning(true);
    }
  }, [activeApp, handleGoHome, homeQuickQuery, isLocked, settings.backWarningEnabled, showBackWarning]);

  const handleWheelAction = useCallback(
    (action: WheelDirection) => {
      if (isLocked) {
        if (action === 'select') {
          handleUnlock();
        } else if (isPlaying && action === 'left') {
          handlePrevTrack();
        } else if (isPlaying && action === 'right') {
          handleNextTrack();
        }
        return;
      }

      if (showBackWarning) {
        if (action === 'select') setShowBackWarning(false);
        return;
      }

      if (activeApp === 'home') {
        keyHandlerRef.current?.({ type: action });
        return;
      }

      if (action === 'up' || action === 'down') {
        if (activeApp === 'camera' || activeApp === 'games') {
          keyHandlerRef.current?.({ type: action });
          return;
        }
        const root = screenContentRef.current;
        if (root) {
          const candidates = Array.from(root.querySelectorAll<HTMLElement>('.oled-scroll'));
          const scrollable =
            candidates.find((el) => el.scrollHeight > el.clientHeight + 2) ?? candidates[0];
          if (scrollable) {
            scrollable.scrollBy({
              top: action === 'down' ? 76 : -76,
              behavior: settings.einkEnabled ? 'auto' : 'smooth',
            });
          }
        }
        keyHandlerRef.current?.({ type: action });
        return;
      }

      if (action === 'left' || action === 'right') {
        keyHandlerRef.current?.({ type: action });
        return;
      }

      if (action === 'select') {
        if (
          activeApp === 'music' ||
          activeApp === 'camera' ||
          activeApp === 'gallery' ||
          activeApp === 'games' ||
          activeApp === 'browser'
        ) {
          keyHandlerRef.current?.({ type: 'select' });
        } else {
          keyHandlerRef.current?.({ type: 'enter' });
        }
      }
    },
    [
      activeApp,
      handleNextTrack,
      handlePrevTrack,
      handleUnlock,
      isLocked,
      isPlaying,
      settings.einkEnabled,
      showBackWarning,
    ]
  );

  const handleToggleLang = useCallback(() => {
    setKeyboardLang((prev) => {
      const next: KeyboardLang = prev === 'en' ? 'mm' : 'en';
      showToast(next === 'mm' ? 'မြန်မာ' : 'EN');
      return next;
    });
  }, [showToast]);

  // Note CRUD helpers
  const createNote = useCallback((): NoteItem => {
    const newNote: NoteItem = {
      id: `note-${Date.now()}`,
      title: '',
      body: '',
      updatedAt: Date.now(),
    };
    setNotes((prev) => [newNote, ...prev]);
    return newNote;
  }, []);

  const updateNote = useCallback((id: string, patch: Partial<Pick<NoteItem, 'title' | 'body'>>) => {
    setNotes((prev) =>
      prev.map((n) => (n.id === id ? { ...n, ...patch, updatedAt: Date.now() } : n))
    );
  }, []);

  const deleteNote = useCallback((id: string) => {
    setNotes((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const saveExternalToNote = useCallback(
    (title: string, body: string) => {
      const created: NoteItem = {
        id: `note-${Date.now()}`,
        title: title.slice(0, 80),
        body,
        updatedAt: Date.now(),
      };
      setNotes((prev) => [created, ...prev]);
      showToast('Saved to Note');
    },
    [showToast]
  );

  const sendNoteToAi = useCallback((prompt: string) => {
    setPendingAiPrompt(prompt);
    setActiveApp('ai');
  }, []);

  // Central keyboard event dispatcher
  const dispatchVirtualKey = useCallback(
    (ev: VirtualKeyEvent) => {
      if (isLocked) {
        if (ev.type === 'home' || ev.type === 'enter' || ev.type === 'space') {
          handleUnlock();
        }
        return;
      }

      if (showBackWarning) {
        if (ev.type === 'home' || ev.type === 'backspace') {
          setShowBackWarning(false);
        }
        return;
      }

      if (ev.type === 'home') {
        handleGoHome();
        return;
      }

      if (activeApp === 'home') {
        if (ev.type === 'char' && ev.value) {
          const v = ev.value.toLowerCase();
          if (v === '1') {
            openApp('note');
            return;
          }
          if (v === '2') {
            openApp('calculator');
            return;
          }
          if (v === '3') {
            openApp('browser');
            return;
          }
          if (v === '4') {
            openApp('ai');
            return;
          }
          if (v === '5') {
            openApp('music');
            return;
          }
          if (v === '6') {
            openApp('camera');
            return;
          }
          if (v === '7') {
            openApp('gallery');
            return;
          }
          if (v === '8') {
            openApp('games');
            return;
          }
          if (v === '9') {
            openApp('settings');
            return;
          }
          setHomeQuickQuery((prev) => (prev + ev.value).slice(0, 14));
        } else if (ev.type === 'backspace') {
          setHomeQuickQuery((prev) => prev.slice(0, -1));
        } else if (ev.type === 'enter') {
          const q = homeQuickQuery.trim().toLowerCase();
          if (!q) return;
          const match = APP_ORDER.find((id) => id.startsWith(q) || id.includes(q));
          if (match) {
            openApp(match);
          }
        }
        return;
      }

      keyHandlerRef.current?.(ev);
    },
    [activeApp, handleGoHome, handleUnlock, homeQuickQuery, isLocked, openApp, showBackWarning]
  );

  // Physical desktop keyboard mirroring
  useEffect(() => {
    const handleWindowKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const flashKey = (k: string) => {
        setPressedPhysicalKey(k);
        if (pressFlashTimerRef.current) window.clearTimeout(pressFlashTimerRef.current);
        pressFlashTimerRef.current = window.setTimeout(() => setPressedPhysicalKey(null), 110);
      };

      if (e.key === 'Escape') {
        e.preventDefault();
        flashKey('escape');
        handleKeyFeedback(true);
        if (showBackWarning) {
          setShowBackWarning(false);
        } else if (activeApp === 'home' && homeQuickQuery) {
          setHomeQuickQuery('');
        } else {
          handleGoHome();
        }
        return;
      }

      if (e.key === 'Backspace') {
        e.preventDefault();
        flashKey('backspace');
        handleKeyFeedback(true);
        dispatchVirtualKey({ type: 'backspace' });
        return;
      }

      if (e.key === 'Enter') {
        e.preventDefault();
        flashKey('enter');
        handleKeyFeedback(true);
        dispatchVirtualKey({ type: 'enter' });
        return;
      }

      if (e.key === ' ') {
        e.preventDefault();
        flashKey(' ');
        handleKeyFeedback(true);
        dispatchVirtualKey({ type: 'space', value: ' ' });
        return;
      }

      if (
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown' ||
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowRight'
      ) {
        e.preventDefault();
        handleWheelTick();
        const dir: WheelDirection =
          e.key === 'ArrowUp'
            ? 'up'
            : e.key === 'ArrowDown'
            ? 'down'
            : e.key === 'ArrowLeft'
            ? 'left'
            : 'right';
        handleWheelAction(dir);
        return;
      }

      if (e.key.length === 1) {
        e.preventDefault();
        flashKey(e.key);
        handleKeyFeedback(false);
        dispatchVirtualKey({
          type: 'char',
          value: e.key,
          calcValue: /^[0-9.+\-*/()%cC=]$/.test(e.key) ? e.key.toUpperCase() : undefined,
        });
      }
    };

    window.addEventListener('keydown', handleWindowKeyDown);
    return () => window.removeEventListener('keydown', handleWindowKeyDown);
  }, [
    activeApp,
    dispatchVirtualKey,
    handleGoHome,
    handleKeyFeedback,
    handleWheelAction,
    handleWheelTick,
    homeQuickQuery,
    showBackWarning,
  ]);

  return (
    <main className="h-dvh w-full bg-[#0e0f13] flex items-center justify-center sm:p-4 overflow-hidden">
      {/* Persistent Audio Engine for background music playback across all apps */}
      <audio
        ref={audioRef}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => {
          if (repeatMode === 'one' && audioRef.current) {
            audioRef.current.currentTime = 0;
            void audioRef.current.play();
            return;
          }
          if (repeatMode === 'all' || shuffle) {
            handleNextTrack();
            return;
          }
          const idx = tracks.findIndex((t) => t.id === currentTrackId);
          if (idx >= 0 && idx < tracks.length - 1) {
            handleNextTrack();
          } else {
            setIsPlaying(false);
          }
        }}
      />

      <div className="w-full h-full sm:w-auto sm:h-auto flex items-center justify-center gap-12 max-w-5xl">
        {/* Desktop-only Minimal Hardware Companion Info (hidden on mobile phones) */}
        <aside className="hidden xl:flex flex-col justify-between w-[270px] h-[min(780px,90dvh)] py-6 text-white/80 shrink-0">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white">PocketKey</h1>
            <p className="text-sm text-white/55 mt-2 leading-relaxed">
              Offline-ready tactile QWERTY phone with English/Myanmar keyboard, local Music Player,
              Note, Calculator, Browser, and AI.
            </p>

            <div className="mt-7 space-y-2">
              <div className="text-xs font-semibold text-white/45 mb-2.5">Quick Switch</div>
              {[
                { id: 'note' as const, label: 'Note', hint: 'Key 1', icon: NotebookPen },
                { id: 'calculator' as const, label: 'Calculator', hint: 'Key 2', icon: Calculator },
                { id: 'browser' as const, label: 'Browser', hint: 'Key 3', icon: Globe },
                { id: 'ai' as const, label: 'AI Assistant', hint: 'Key 4', icon: Sparkles },
                { id: 'music' as const, label: 'Music Player', hint: 'Key 5', icon: Music },
                { id: 'camera' as const, label: 'Vintage Camera', hint: 'Key 6', icon: Camera },
                { id: 'gallery' as const, label: 'Gallery', hint: 'Key 7', icon: Images },
                { id: 'games' as const, label: 'Games', hint: 'Key 8', icon: Gamepad2 },
                { id: 'settings' as const, label: 'Settings', hint: 'Key 9', icon: Settings },
              ].map((item) => {
                const Icon = item.icon;
                const active = activeApp === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => openApp(item.id)}
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-amber-400/15 border-amber-400/40 text-amber-200'
                        : 'bg-white/[0.03] border-white/8 text-white/75 hover:bg-white/[0.07] hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 text-sm font-medium">
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </span>
                    <span className="font-mono-tabular text-[11px] text-white/40">{item.hint}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="border-t border-white/10 pt-4 space-y-3 text-xs text-white/45">
            <PWAInstallButton showGuideFallback />
            <div className="space-y-1">
              <p>Tap 🌐 on the keyboard to switch between English and Myanmar Unicode.</p>
              <p className="font-mono-tabular text-[11px] text-white/35">
                Esc · Home &nbsp;·&nbsp; Enter · Confirm
              </p>
            </div>
          </div>
        </aside>

        {/* THE PHYSICAL YELLOW QWERTY PHONE DEVICE */}
        <div className="relative w-full h-full sm:w-[388px] sm:h-[min(812px,94dvh)] sm:max-h-[840px] flex flex-col">
          {/* Desktop Molded Side Hardware Buttons (Bottom button acts as Power/Lock) */}
          <div
            className={`hidden sm:block absolute -right-[4px] top-[148px] w-[4px] h-[54px] rounded-r-sm shadow-sm transition-colors ${THEME_SIDE_BUTTON_CLASSES[settings.chassisTheme]}`}
            aria-hidden="true"
          />
          <button
            type="button"
            onClick={() => (isLocked ? handleUnlock() : handleLock())}
            aria-label={isLocked ? 'Wake and unlock phone' : 'Lock screen'}
            title={isLocked ? 'Unlock' : 'Lock'}
            className={`hidden sm:block absolute -right-[5px] top-[218px] w-[5px] h-[38px] rounded-r-sm shadow-sm transition-all hover:brightness-110 active:translate-x-[-1px] cursor-pointer ${THEME_SIDE_BUTTON_CLASSES[settings.chassisTheme]}`}
          />

          {/* Matte Polycarbonate Shell */}
          <div
            className={`phone-chassis-${settings.chassisTheme} flex-1 flex flex-col w-full h-full sm:rounded-[34px] p-2 sm:p-2.5 pt-safe overflow-hidden transition-colors`}
          >
            {/* UPPER HALF: Slim Black Hardware Frame + OLED / Carta E-ink Display */}
            <div className="screen-outer-frame flex-1 min-h-0 rounded-[25px] sm:rounded-[27px] p-[4.5px] sm:p-[5px] flex flex-col">
            <div
              className={`${
                settings.einkEnabled ? 'eink-bezel' : 'oled-bezel'
              } relative flex-1 min-h-0 rounded-[20px] sm:rounded-[22px] flex flex-col overflow-hidden`}
            >
              {/* E-ink Matte Paper Micro-Grain + Full-Refresh Black-Ink Flash (outside invert filter) */}
              {settings.einkEnabled && (
                <>
                  <div
                    className="eink-paper-grain absolute inset-0 pointer-events-none z-30"
                    aria-hidden="true"
                  />
                  {einkFlashKey > 0 && (
                    <div
                      key={einkFlashKey}
                      className="eink-flash absolute inset-0 bg-[#141311] pointer-events-none z-40"
                      aria-hidden="true"
                    />
                  )}
                </>
              )}

              {/* Continuous Display Brightness / Frontlight Dim Overlay (outside invert filter) */}
              {settings.brightness < 100 && (
                <div
                  className="absolute inset-0 bg-black pointer-events-none z-30 transition-opacity duration-150"
                  style={{ opacity: Math.max(0, ((100 - settings.brightness) / 100) * 0.72) }}
                  aria-hidden="true"
                />
              )}

              {/* Inner Display Surface (applies Carta E-ink monochrome inversion & stepped cadence) */}
              <div
                style={
                  settings.einkEnabled
                    ? ({
                        '--eink-steps':
                          settings.einkRefreshHz <= 10
                            ? 2
                            : settings.einkRefreshHz <= 15
                            ? 3
                            : settings.einkRefreshHz <= 24
                            ? 4
                            : 5,
                      } as CSSProperties)
                    : undefined
                }
                className={`relative flex-1 min-h-0 rounded-[20px] sm:rounded-[22px] isolate flex flex-col overflow-hidden ${
                  settings.einkEnabled ? 'eink-display' : ''
                }`}
              >

              {/* Always-On Display (AOD) Lock Screen */}
              <LockScreen
                locked={isLocked}
                use24HourClock={settings.use24HourClock}
                currentTrack={currentTrack}
                isMusicPlaying={isPlaying}
                onUnlock={handleUnlock}
                onTogglePlay={handleTogglePlay}
                onPrevTrack={handlePrevTrack}
                onNextTrack={handleNextTrack}
              />

              {/* System Back Button Exit Warning Dialog */}
              <BackWarningModal
                open={showBackWarning}
                activeApp={activeApp}
                onStay={() => setShowBackWarning(false)}
                onGoHome={() => {
                  setShowBackWarning(false);
                  handleGoHome();
                }}
                onConfirmExit={() => {
                  allowExitRef.current = true;
                  setShowBackWarning(false);
                  window.history.go(-2);
                }}
              />

              {/* Subtle Toast inside OLED */}
              <AnimatePresence>
                {toast && (
                  <motion.div
                    initial={{ opacity: 0, y: -12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -12 }}
                    transition={{ duration: 0.16 }}
                    className="absolute top-11 left-1/2 -translate-x-1/2 z-40 px-3 py-1 rounded-full bg-amber-400 text-[#0b0b0f] text-[11px] font-semibold shadow-lg whitespace-nowrap max-w-[90%] truncate"
                  >
                    {toast}
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Home Screen Wallpaper Layer (spans behind Status Bar & Home Icons) */}
              {activeApp === 'home' && settings.wallpaper !== 'oled' && (
                <div className="absolute inset-0 pointer-events-none z-0" aria-hidden="true">
                  {settings.wallpaper === 'custom' && customWallpaper ? (
                    <>
                      <img
                        src={customWallpaper}
                        alt=""
                        data-eink-positive="true"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-black/35 to-black/55" />
                    </>
                  ) : (
                    <div
                      className="w-full h-full"
                      style={getBuiltinWallpaperStyle(settings.wallpaper)}
                    />
                  )}
                </div>
              )}

              {/* Top OLED Status Bar */}
              <div className="relative z-10 shrink-0">
                <StatusBar
                  activeApp={activeApp}
                  isMusicPlaying={isPlaying}
                  use24HourClock={settings.use24HourClock}
                  onGoHome={handleGoHome}
                  onOpenMusic={() => openApp('music')}
                  onLock={handleLock}
                />
              </div>

              {/* Dynamic Screen Content Area */}
              <div
                ref={screenContentRef}
                className="relative z-10 flex-1 min-h-0 flex flex-col overflow-hidden pb-1.5"
              >
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={activeApp}
                    initial={settings.einkEnabled ? { opacity: 0.35 } : { opacity: 0, scale: 0.985 }}
                    animate={settings.einkEnabled ? { opacity: 1 } : { opacity: 1, scale: 1 }}
                    exit={settings.einkEnabled ? { opacity: 0.35 } : { opacity: 0, scale: 0.985 }}
                    transition={
                      settings.einkEnabled
                        ? { duration: Math.max(0.08, 1.5 / settings.einkRefreshHz), ease: 'linear' }
                        : { duration: 0.14, ease: [0.16, 1, 0.3, 1] }
                    }
                    className="flex-1 min-h-0 flex flex-col overflow-hidden"
                  >
                    {activeApp === 'home' && (
                      <HomeScreen
                        onOpenApp={openApp}
                        quickQuery={homeQuickQuery}
                        onClearQuickQuery={() => setHomeQuickQuery('')}
                        onRegisterKeyHandler={registerKeyHandler}
                      />
                    )}

                    {activeApp === 'note' && (
                      <NoteApp
                        notes={notes}
                        onCreateNote={createNote}
                        onUpdateNote={updateNote}
                        onDeleteNote={deleteNote}
                        onSendToAi={sendNoteToAi}
                        onRegisterKeyHandler={registerKeyHandler}
                        onRegisterBackHandler={registerBackHandler}
                      />
                    )}

                    {activeApp === 'calculator' && (
                      <CalculatorApp onRegisterKeyHandler={registerKeyHandler} />
                    )}

                    {activeApp === 'browser' && (
                      <BrowserApp
                        onRegisterKeyHandler={registerKeyHandler}
                        onRegisterBackHandler={registerBackHandler}
                        onSaveToNote={saveExternalToNote}
                      />
                    )}

                    {activeApp === 'ai' && (
                      <AiApp
                        messages={aiMessages}
                        setMessages={setAiMessages}
                        pendingPrompt={pendingAiPrompt}
                        onConsumePendingPrompt={() => setPendingAiPrompt(null)}
                        onRegisterKeyHandler={registerKeyHandler}
                        onSaveToNote={saveExternalToNote}
                      />
                    )}

                    {activeApp === 'music' && (
                      <MusicApp
                        tracks={tracks}
                        currentTrackId={currentTrackId}
                        isPlaying={isPlaying}
                        currentTime={currentTime}
                        duration={duration}
                        shuffle={shuffle}
                        repeatMode={repeatMode}
                        scanning={scanningMusic}
                        scanStatus={scanStatus}
                        onScanFolder={() => void handleScanFolder()}
                        onImportFiles={handleImportFiles}
                        onSelectTrack={handleSelectTrack}
                        onTogglePlay={handleTogglePlay}
                        onNext={handleNextTrack}
                        onPrev={handlePrevTrack}
                        onSeek={handleSeek}
                        onToggleShuffle={() => setShuffle((s) => !s)}
                        onCycleRepeat={() =>
                          setRepeatMode((m) => (m === 'off' ? 'all' : m === 'all' ? 'one' : 'off'))
                        }
                        onDeleteTrack={handleDeleteTrack}
                        onClearAll={handleClearAllTracks}
                        onRegisterKeyHandler={registerKeyHandler}
                      />
                    )}

                    {activeApp === 'camera' && (
                      <CameraApp
                        photos={photos}
                        soundEnabled={settings.soundEnabled}
                        einkEnabled={settings.einkEnabled}
                        einkRefreshHz={settings.einkRefreshHz}
                        onCapturePhoto={handleCapturePhoto}
                        onOpenGallery={() => openApp('gallery')}
                        onRegisterKeyHandler={registerKeyHandler}
                      />
                    )}

                    {activeApp === 'gallery' && (
                      <GalleryApp
                        photos={photos}
                        onImportPhotos={handleImportPhotos}
                        onDeletePhoto={handleDeletePhoto}
                        onOpenCamera={() => openApp('camera')}
                        onRegisterKeyHandler={registerKeyHandler}
                        onRegisterBackHandler={registerBackHandler}
                      />
                    )}

                    {activeApp === 'games' && (
                      <GamesApp
                        soundEnabled={settings.soundEnabled}
                        onRegisterKeyHandler={registerKeyHandler}
                        onRegisterBackHandler={registerBackHandler}
                      />
                    )}

                    {activeApp === 'settings' && (
                      <SettingsApp
                        settings={settings}
                        keyboardLang={keyboardLang}
                        isFullscreen={isFullscreen}
                        fullscreenSupported={fullscreenSupported}
                        notesCount={notes.length}
                        musicCount={tracks.length}
                        musicBytes={tracks.reduce((sum, t) => sum + (t.size || 0), 0)}
                        photos={photos}
                        photosCount={photos.length}
                        photosBytes={photos.reduce((sum, p) => sum + (p.size || 0), 0)}
                        customWallpaper={customWallpaper}
                        aiCount={aiMessages.length}
                        onUpdateSettings={updateSettings}
                        onSetCustomWallpaper={handleSetCustomWallpaper}
                        onToggleLang={handleToggleLang}
                        onToggleFullscreen={() => void toggleFullscreen()}
                        onClearNotes={handleClearNotes}
                        onClearAi={handleClearAi}
                        onClearMusic={handleClearAllTracks}
                        onClearPhotos={handleClearAllPhotos}
                        onClearBrowserCache={handleClearBrowserCache}
                        onRegisterKeyHandler={registerKeyHandler}
                        onRegisterBackHandler={registerBackHandler}
                      />
                    )}
                  </motion.div>
                </AnimatePresence>
              </div>

              </div>
            </div>
            </div>

            {/* MIDDLE CHIN: iPod-Style Tactile Click Wheel with Flanking Back & Home Keys */}
            <ClickWheelNav
              activeApp={activeApp}
              chassisTheme={settings.chassisTheme}
              onBack={handleHardwareBack}
              onHome={handleGoHome}
              onWheelAction={handleWheelAction}
              onKeyFeedback={handleKeyFeedback}
              onWheelTick={handleWheelTick}
            />

            {/* LOWER HALF: Permanent Fixed Physical QWERTY Keyboard */}
            <PhysicalKeyboard
              activeApp={activeApp}
              lang={keyboardLang}
              chassisTheme={settings.chassisTheme}
              onToggleLang={handleToggleLang}
              pressedPhysicalKey={pressedPhysicalKey}
              onKey={dispatchVirtualKey}
              onKeyFeedback={handleKeyFeedback}
            />
          </div>
        </div>
      </div>
    </main>
  );
}
