import { CameraAspect, FilmStock } from '../types/phone';

export interface FilmPreset {
  id: FilmStock;
  label: string;
  shortLabel: string;
  iso: string;
  cssFilter: string;
  tintColor: string;
  tintBlend: GlobalCompositeOperation;
  grainStrength: number; // 0 - 40
  vignetteStrength: number; // 0 - 1
  accentDot: string;
}

export const FILM_PRESETS: FilmPreset[] = [
  {
    id: 'gold200',
    label: 'GOLD 200',
    shortLabel: 'GOLD',
    iso: '200',
    cssFilter: 'contrast(1.08) saturate(1.16) sepia(0.24) brightness(1.02) hue-rotate(-6deg)',
    tintColor: 'rgba(255, 198, 92, 0.14)',
    tintBlend: 'soft-light',
    grainStrength: 18,
    vignetteStrength: 0.44,
    accentDot: 'bg-amber-400',
  },
  {
    id: 'superia',
    label: 'SUPERIA',
    shortLabel: 'SUP',
    iso: '400',
    cssFilter: 'contrast(1.12) saturate(1.05) sepia(0.12) hue-rotate(8deg) brightness(0.98)',
    tintColor: 'rgba(56, 189, 148, 0.13)',
    tintBlend: 'soft-light',
    grainStrength: 21,
    vignetteStrength: 0.48,
    accentDot: 'bg-emerald-400',
  },
  {
    id: 'trix400',
    label: 'TRI-X',
    shortLabel: 'B&W',
    iso: '400',
    cssFilter: 'grayscale(1) contrast(1.32) brightness(0.98)',
    tintColor: 'rgba(220, 214, 200, 0.06)',
    tintBlend: 'overlay',
    grainStrength: 28,
    vignetteStrength: 0.56,
    accentDot: 'bg-zinc-300',
  },
  {
    id: 'pola600',
    label: 'POLA 600',
    shortLabel: 'POLA',
    iso: '600',
    cssFilter: 'contrast(0.92) saturate(0.88) sepia(0.22) brightness(1.07)',
    tintColor: 'rgba(255, 224, 192, 0.16)',
    tintBlend: 'screen',
    grainStrength: 16,
    vignetteStrength: 0.5,
    accentDot: 'bg-rose-300',
  },
  {
    id: 'sepia74',
    label: 'SEPIA 74',
    shortLabel: '74',
    iso: '100',
    cssFilter: 'sepia(0.82) contrast(1.15) brightness(0.95) saturate(0.92)',
    tintColor: 'rgba(180, 108, 36, 0.18)',
    tintBlend: 'multiply',
    grainStrength: 26,
    vignetteStrength: 0.65,
    accentDot: 'bg-orange-400',
  },
];

export function getFilmPreset(stock: FilmStock): FilmPreset {
  return FILM_PRESETS.find((f) => f.id === stock) ?? FILM_PRESETS[0];
}

export function formatVintageDateStamp(date = new Date()): string {
  const yy = String(date.getFullYear()).slice(-2);
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `'${yy} ${mm} ${dd}`;
}

export function getAspectNumeric(aspect: CameraAspect): number {
  if (aspect === '1:1') return 1;
  if (aspect === '3:2') return 3 / 2;
  return 4 / 3;
}

interface BakeOptions {
  filmStock: FilmStock;
  aspect: CameraAspect;
  mirror: boolean;
  dateStamp: boolean;
  lightLeak: boolean;
}

/**
 * Renders a video frame or image element onto an offscreen canvas with authentic
 * analog film grading, luminance grain, optical vignette, optional light leak,
 * and glowing quartz orange-red 90s film date imprint.
 */
export async function bakeVintagePhoto(
  source: HTMLVideoElement | HTMLImageElement,
  options: BakeOptions
): Promise<{ blob: Blob; width: number; height: number }> {
  const srcW =
    source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
  const srcH =
    source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight;

  if (!srcW || !srcH) {
    throw new Error('Empty capture source');
  }

  const targetRatio = getAspectNumeric(options.aspect);
  const srcRatio = srcW / srcH;

  let cropW = srcW;
  let cropH = srcH;
  let cropX = 0;
  let cropY = 0;

  if (srcRatio > targetRatio) {
    cropW = Math.round(srcH * targetRatio);
    cropX = Math.round((srcW - cropW) / 2);
  } else {
    cropH = Math.round(srcW / targetRatio);
    cropY = Math.round((srcH - cropH) / 2);
  }

  // Cap output resolution to crisp mobile-friendly vintage dimensions (max 1200px wide)
  const maxEdge = 1200;
  const scale = Math.min(1, maxEdge / Math.max(cropW, cropH));
  const outW = Math.max(320, Math.round(cropW * scale));
  const outH = Math.max(320, Math.round(cropH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas unavailable');

  const preset = getFilmPreset(options.filmStock);

  // 1. Draw cropped frame with film CSS filter
  ctx.save();
  ctx.filter = preset.cssFilter;
  if (options.mirror) {
    ctx.translate(outW, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, cropX, cropY, cropW, cropH, 0, 0, outW, outH);
  ctx.restore();

  // 2. Film stock emulsion color cast
  ctx.save();
  ctx.globalCompositeOperation = preset.tintBlend;
  ctx.fillStyle = preset.tintColor;
  ctx.fillRect(0, 0, outW, outH);
  ctx.restore();

  // 3. Organic analog film grain (fast luminance jitter)
  const imgData = ctx.getImageData(0, 0, outW, outH);
  const px = imgData.data;
  const strength = preset.grainStrength;
  const fadeLift = options.filmStock === 'pola600' ? 12 : options.filmStock === 'gold200' ? 6 : 3;

  for (let i = 0; i < px.length; i += 4) {
    const noise = (Math.random() - 0.5) * strength;
    px[i] = Math.min(255, Math.max(0, px[i] + noise + fadeLift));
    px[i + 1] = Math.min(255, Math.max(0, px[i + 1] + noise + fadeLift * 0.85));
    px[i + 2] = Math.min(255, Math.max(0, px[i + 2] + noise + fadeLift * 0.65));
  }
  ctx.putImageData(imgData, 0, 0);

  // 4. Optional classic analog orange-red film light leak on left/corner edge
  if (options.lightLeak) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const leakGrad = ctx.createLinearGradient(0, outH * 0.15, outW * 0.42, outH * 0.72);
    leakGrad.addColorStop(0, 'rgba(255, 72, 24, 0.55)');
    leakGrad.addColorStop(0.35, 'rgba(255, 168, 42, 0.34)');
    leakGrad.addColorStop(0.75, 'rgba(255, 210, 120, 0.08)');
    leakGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = leakGrad;
    ctx.fillRect(0, 0, outW, outH);

    const burnSpot = ctx.createRadialGradient(
      outW * 0.94,
      outH * 0.12,
      outW * 0.02,
      outW * 0.94,
      outH * 0.12,
      outW * 0.28
    );
    burnSpot.addColorStop(0, 'rgba(255, 96, 32, 0.36)');
    burnSpot.addColorStop(1, 'rgba(255, 96, 32, 0)');
    ctx.fillStyle = burnSpot;
    ctx.fillRect(0, 0, outW, outH);
    ctx.restore();
  }

  // 5. Optical lens vignette
  const vigGrad = ctx.createRadialGradient(
    outW * 0.5,
    outH * 0.5,
    Math.min(outW, outH) * 0.32,
    outW * 0.5,
    outH * 0.5,
    Math.max(outW, outH) * 0.72
  );
  vigGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vigGrad.addColorStop(1, `rgba(10, 6, 3, ${preset.vignetteStrength})`);
  ctx.fillStyle = vigGrad;
  ctx.fillRect(0, 0, outW, outH);

  // 6. Classic 90s quartz orange-red glowing date stamp ('26 11 22)
  if (options.dateStamp) {
    const stamp = formatVintageDateStamp(new Date());
    const fontSize = Math.max(16, Math.round(outW * 0.044));
    ctx.save();
    ctx.font = `700 ${fontSize}px "JetBrains Mono", ui-monospace, monospace`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.shadowColor = 'rgba(255, 68, 0, 0.92)';
    ctx.shadowBlur = Math.round(fontSize * 0.55);
    ctx.fillStyle = 'rgba(255, 118, 36, 0.94)';
    ctx.fillText(stamp, outW - Math.round(outW * 0.055), outH - Math.round(outH * 0.05));
    ctx.restore();
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('Failed to encode photo'));
      },
      'image/jpeg',
      0.88
    );
  });

  return { blob, width: outW, height: outH };
}
