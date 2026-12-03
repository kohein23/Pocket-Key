export type AppId =
  | 'home'
  | 'note'
  | 'calculator'
  | 'browser'
  | 'ai'
  | 'music'
  | 'camera'
  | 'gallery'
  | 'games'
  | 'settings';

export type KeyboardLang = 'en' | 'mm';

export type ChassisTheme = 'yellow' | 'white' | 'graphite' | 'orange' | 'emerald';

export type FilmStock = 'gold200' | 'superia' | 'trix400' | 'pola600' | 'sepia74';

export type CameraAspect = '4:3' | '1:1' | '3:2';

export type EinkRefreshHz = 10 | 15 | 24 | 30;

export type WallpaperPreset =
  | 'oled'
  | 'amber-dusk'
  | 'emerald-mist'
  | 'midnight-aurora'
  | 'retro-grid'
  | 'sakura-night'
  | 'custom';

export interface PhoneSettings {
  brightness: number; // 35 - 100
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  use24HourClock: boolean;
  backWarningEnabled: boolean;
  chassisTheme: ChassisTheme;
  einkEnabled: boolean;
  einkRefreshHz: EinkRefreshHz;
  wallpaper: WallpaperPreset;
}

export type KeyboardKeyType =
  | 'char'
  | 'backspace'
  | 'enter'
  | 'space'
  | 'home'
  | 'clear'
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'select';

export interface VirtualKeyEvent {
  type: KeyboardKeyType;
  value?: string;
  /** Numeric/operator alternate legend for Calculator direct typing */
  calcValue?: string;
}

export interface NoteItem {
  id: string;
  title: string;
  body: string;
  updatedAt: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: number;
  error?: boolean;
}

export interface BrowserSource {
  title: string;
  uri: string;
}

export interface BrowserPage {
  id: string;
  query: string;
  title: string;
  content: string;
  sources: BrowserSource[];
  isUrl: boolean;
  timestamp: number;
}

export interface MusicTrack {
  id: string;
  title: string;
  artist: string;
  folder: string;
  fileName: string;
  mimeType: string;
  size: number;
  duration: number;
  addedAt: number;
  blob: Blob;
}

export interface PhotoItem {
  id: string;
  createdAt: number;
  filmStock: FilmStock | 'import';
  aspect: CameraAspect;
  width: number;
  height: number;
  size: number;
  mimeType: string;
  dateStamped: boolean;
  blob: Blob;
}
