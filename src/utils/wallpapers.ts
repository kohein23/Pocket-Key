import type { CSSProperties } from 'react';
import { WallpaperPreset } from '../types/phone';

export interface BuiltInWallpaper {
  id: Exclude<WallpaperPreset, 'custom'>;
  label: string;
  style: CSSProperties;
}

export const BUILTIN_WALLPAPERS: BuiltInWallpaper[] = [
  {
    id: 'oled',
    label: 'OLED Black',
    style: {
      backgroundColor: '#000000',
    },
  },
  {
    id: 'amber-dusk',
    label: 'Amber Dusk',
    style: {
      backgroundImage:
        'radial-gradient(circle at 20% 18%, rgba(251, 191, 36, 0.34), transparent 52%), radial-gradient(circle at 82% 78%, rgba(234, 88, 12, 0.32), transparent 56%), linear-gradient(160deg, #171009 0%, #090706 58%, #1d110a 100%)',
    },
  },
  {
    id: 'emerald-mist',
    label: 'Emerald',
    style: {
      backgroundImage:
        'radial-gradient(circle at 78% 22%, rgba(16, 185, 129, 0.34), transparent 52%), radial-gradient(circle at 18% 82%, rgba(6, 182, 212, 0.25), transparent 55%), linear-gradient(165deg, #061410 0%, #050a09 58%, #071b18 100%)',
    },
  },
  {
    id: 'midnight-aurora',
    label: 'Midnight',
    style: {
      backgroundImage:
        'radial-gradient(circle at 50% 12%, rgba(99, 102, 241, 0.38), transparent 54%), radial-gradient(circle at 85% 86%, rgba(56, 189, 248, 0.24), transparent 50%), linear-gradient(180deg, #0b1024 0%, #050710 62%, #091326 100%)',
    },
  },
  {
    id: 'retro-grid',
    label: 'Dot Matrix',
    style: {
      backgroundColor: '#0a0d12',
      backgroundImage:
        'radial-gradient(rgba(255, 255, 255, 0.14) 1px, transparent 1px), radial-gradient(circle at 50% 35%, rgba(244, 196, 36, 0.14), transparent 60%)',
      backgroundSize: '14px 14px, 100% 100%',
    },
  },
  {
    id: 'sakura-night',
    label: 'Sakura',
    style: {
      backgroundImage:
        'radial-gradient(circle at 22% 24%, rgba(244, 114, 182, 0.32), transparent 52%), radial-gradient(circle at 80% 76%, rgba(168, 85, 247, 0.28), transparent 54%), linear-gradient(165deg, #170a15 0%, #09060b 58%, #160c1f 100%)',
    },
  },
];

export function getWallpaperLabel(id: WallpaperPreset): string {
  if (id === 'custom') return 'Custom Photo';
  return BUILTIN_WALLPAPERS.find((w) => w.id === id)?.label ?? 'OLED Black';
}

export function getBuiltinWallpaperStyle(id: WallpaperPreset): CSSProperties | undefined {
  if (id === 'custom') return undefined;
  return BUILTIN_WALLPAPERS.find((w) => w.id === id)?.style;
}

/**
 * Resizes an uploaded or Gallery photo to a crisp mobile OLED wallpaper JPEG data URL
 * so it persists reliably offline in localStorage without hitting quota limits.
 */
export async function compressWallpaperBlob(blob: Blob): Promise<string> {
  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Image load failed'));
      img.src = objectUrl;
    });

    const maxSide = 720;
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const w = Math.max(1, Math.round((img.naturalWidth || maxSide) * scale));
    const h = Math.max(1, Math.round((img.naturalHeight || maxSide) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');

    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', 0.82);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
