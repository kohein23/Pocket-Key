import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Flame,
  ImagePlus,
  RefreshCw,
  RotateCcw,
  SwitchCamera,
} from 'lucide-react';
import {
  CameraAspect,
  EinkRefreshHz,
  FilmStock,
  PhotoItem,
  VirtualKeyEvent,
} from '../../types/phone';
import {
  bakeVintagePhoto,
  FILM_PRESETS,
  formatVintageDateStamp,
  getFilmPreset,
} from '../../utils/vintageFilm';
import { playShutterClick } from '../../utils/sound';

interface CameraAppProps {
  photos: PhotoItem[];
  soundEnabled: boolean;
  einkEnabled?: boolean;
  einkRefreshHz?: EinkRefreshHz;
  onCapturePhoto: (photo: PhotoItem) => void;
  onOpenGallery: () => void;
  onRegisterKeyHandler: (handler: (ev: VirtualKeyEvent) => void) => void;
}

const ASPECT_CYCLE: CameraAspect[] = ['4:3', '1:1', '3:2'];

export function CameraApp({
  photos,
  soundEnabled,
  einkEnabled = false,
  einkRefreshHz = 15,
  onCapturePhoto,
  onOpenGallery,
  onRegisterKeyHandler,
}: CameraAppProps) {
  const [filmStock, setFilmStock] = useState<FilmStock>('gold200');
  const [aspect, setAspect] = useState<CameraAspect>('4:3');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [dateStamp, setDateStamp] = useState(true);
  const [lightLeak, setLightLeak] = useState(false);
  const [cameraState, setCameraState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [shutterFlash, setShutterFlash] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [lastThumbUrl, setLastThumbUrl] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const einkCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fallbackInputRef = useRef<HTMLInputElement | null>(null);

  const preset = getFilmPreset(filmStock);
  const latestPhoto = photos[0] ?? null;

  // Keep object URL for bottom-left film roll preview thumbnail
  useEffect(() => {
    if (!latestPhoto) {
      setLastThumbUrl(null);
      return;
    }
    const url = URL.createObjectURL(latestPhoto.blob);
    setLastThumbUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [latestPhoto]);

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  const startCamera = useCallback(async () => {
    stopCameraStream();
    setCameraState('loading');

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraState('error');
      return;
    }

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: false,
        });
      } catch {
        // Fallback if specific facingMode fails on desktop/single-cam devices
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      }

      streamRef.current = stream;
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play().catch(() => {});
      }
      setCameraState('ready');
    } catch {
      setCameraState('error');
    }
  }, [facingMode, stopCameraStream]);

  useEffect(() => {
    void startCamera();
    return () => stopCameraStream();
  }, [startCamera, stopCameraStream]);

  // Step the live camera viewfinder to exact 10-30Hz when E-ink mode is active
  useEffect(() => {
    if (!einkEnabled || cameraState !== 'ready') return;
    const intervalMs = Math.round(1000 / einkRefreshHz);
    const drawFrame = () => {
      const video = videoRef.current;
      const canvas = einkCanvasRef.current;
      if (!video || !canvas || !video.videoWidth || !video.videoHeight) return;
      const w = 360;
      const h = Math.round((video.videoHeight / video.videoWidth) * w) || 270;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.save();
      if (facingMode === 'user') {
        ctx.translate(w, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(video, 0, 0, w, h);
      ctx.restore();
    };
    drawFrame();
    const id = window.setInterval(drawFrame, intervalMs);
    return () => window.clearInterval(id);
  }, [einkEnabled, einkRefreshHz, cameraState, facingMode]);

  const triggerShutter = useCallback(async () => {
    if (capturing) return;
    const video = videoRef.current;
    if (cameraState !== 'ready' || !video || !video.videoWidth) {
      fallbackInputRef.current?.click();
      return;
    }

    setCapturing(true);
    playShutterClick(soundEnabled);
    setShutterFlash(true);
    window.setTimeout(() => setShutterFlash(false), 140);

    try {
      const { blob, width, height } = await bakeVintagePhoto(video, {
        filmStock,
        aspect,
        mirror: facingMode === 'user',
        dateStamp,
        lightLeak,
      });

      const photo: PhotoItem = {
        id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: Date.now(),
        filmStock,
        aspect,
        width,
        height,
        size: blob.size,
        mimeType: 'image/jpeg',
        dateStamped: dateStamp,
        blob,
      };
      onCapturePhoto(photo);
    } catch {
      // Ignore transient capture errors
    } finally {
      setCapturing(false);
    }
  }, [
    aspect,
    cameraState,
    capturing,
    dateStamp,
    facingMode,
    filmStock,
    lightLeak,
    onCapturePhoto,
    soundEnabled,
  ]);

  // Handle native camera capture / image import fallback and bake with active vintage film stock
  const handleFallbackFile = useCallback(
    async (file: File | undefined) => {
      if (!file) return;
      setCapturing(true);
      playShutterClick(soundEnabled);
      const url = URL.createObjectURL(file);
      try {
        const img = new Image();
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error('Image load failed'));
          img.src = url;
        });

        const { blob, width, height } = await bakeVintagePhoto(img, {
          filmStock,
          aspect,
          mirror: false,
          dateStamp,
          lightLeak,
        });

        onCapturePhoto({
          id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          createdAt: Date.now(),
          filmStock,
          aspect,
          width,
          height,
          size: blob.size,
          mimeType: 'image/jpeg',
          dateStamped: dateStamp,
          blob,
        });
      } catch {
        // Ignore broken image
      } finally {
        URL.revokeObjectURL(url);
        setCapturing(false);
      }
    },
    [aspect, dateStamp, filmStock, lightLeak, onCapturePhoto, soundEnabled]
  );

  // Physical QWERTY & Click Wheel shortcuts: Space/Enter/OK = Shutter, Left/Right = Film stock, Up/Down = Aspect
  useEffect(() => {
    onRegisterKeyHandler((ev: VirtualKeyEvent) => {
      if (ev.type === 'space' || ev.type === 'enter' || ev.type === 'select') {
        void triggerShutter();
        return;
      }
      if (ev.type === 'left' || ev.type === 'right') {
        setFilmStock((curr) => {
          const idx = FILM_PRESETS.findIndex((p) => p.id === curr);
          const step = ev.type === 'right' ? 1 : -1;
          const nextIdx = (idx + step + FILM_PRESETS.length) % FILM_PRESETS.length;
          return FILM_PRESETS[nextIdx].id;
        });
        return;
      }
      if (ev.type === 'up' || ev.type === 'down') {
        setAspect((curr) => {
          const idx = ASPECT_CYCLE.indexOf(curr);
          const step = ev.type === 'down' ? 1 : -1;
          return ASPECT_CYCLE[(idx + step + ASPECT_CYCLE.length) % ASPECT_CYCLE.length];
        });
        return;
      }
      if (ev.type === 'char' && ev.value) {
        const idx = Number(ev.value) - 1;
        if (idx >= 0 && idx < FILM_PRESETS.length) {
          setFilmStock(FILM_PRESETS[idx].id);
        }
      }
    });
  }, [onRegisterKeyHandler, triggerShutter]);

  const cycleAspect = () => {
    const idx = ASPECT_CYCLE.indexOf(aspect);
    setAspect(ASPECT_CYCLE[(idx + 1) % ASPECT_CYCLE.length]);
  };

  const expNumber = String(photos.length + 1).padStart(2, '0');
  const frameAspectClass =
    aspect === '1:1' ? 'aspect-square' : aspect === '3:2' ? 'aspect-[3/2]' : 'aspect-[4/3]';

  return (
    <div className="flex-1 flex flex-col min-h-0 px-3 pt-0.5 pb-1 select-none">
      {/* Hidden native camera / file fallback input */}
      <input
        ref={fallbackInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          void handleFallbackFile(e.target.files?.[0]);
          e.currentTarget.value = '';
        }}
      />

      {/* Top Vintage Rangefinder Dial Bar */}
      <div className="flex items-center justify-between gap-1.5 pb-1.5 shrink-0">
        {/* Amber LED Frame Counter */}
        <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#181410] border border-amber-500/25">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.9)]" />
          <span className="font-mono-tabular text-[10px] font-bold tracking-wider text-amber-300">
            EXP {expNumber}
          </span>
          <span className="text-[9px] font-mono-tabular text-amber-200/50">ISO {preset.iso}</span>
        </div>

        {/* Analog Switches: Aspect, Date Stamp, Light Leak */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={cycleAspect}
            aria-label="Aspect ratio"
            className="h-6 px-2 rounded-md bg-[#161514] border border-white/12 font-mono-tabular text-[10px] font-semibold text-amber-100/85 hover:bg-white/10 cursor-pointer"
          >
            {aspect}
          </button>

          <button
            type="button"
            onClick={() => setDateStamp((d) => !d)}
            aria-label="Toggle date stamp"
            className={`h-6 px-2 rounded-md border font-mono-tabular text-[10px] font-semibold transition-colors cursor-pointer ${
              dateStamp
                ? 'bg-orange-500/20 border-orange-400/45 text-orange-300'
                : 'bg-[#161514] border-white/12 text-white/40'
            }`}
          >
            DATE
          </button>

          <button
            type="button"
            onClick={() => setLightLeak((l) => !l)}
            aria-label="Toggle light leak"
            className={`h-6 w-7 rounded-md border flex items-center justify-center transition-colors cursor-pointer ${
              lightLeak
                ? 'bg-rose-500/20 border-rose-400/45 text-rose-300'
                : 'bg-[#161514] border-white/12 text-white/40'
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Optical Film Viewfinder Window */}
      <div className="flex-1 min-h-0 flex items-center justify-center overflow-hidden">
        <div
          className={`relative w-full max-h-full ${frameAspectClass} rounded-xl overflow-hidden bg-[#0e0c0a] border-2 border-[#2c261f] shadow-[inset_0_0_18px_rgba(0,0,0,0.9)]`}
        >
          {/* Live Camera Stream */}
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            style={{ filter: preset.cssFilter }}
            className={`w-full h-full object-cover transition-opacity duration-200 ${
              facingMode === 'user' ? '-scale-x-100' : ''
            } ${
              cameraState === 'ready' && !einkEnabled ? 'opacity-100' : 'opacity-0'
            }`}
          />

          {/* Stepped 10-30Hz E-ink Live Viewfinder Canvas */}
          {einkEnabled && cameraState === 'ready' && (
            <canvas
              ref={einkCanvasRef}
              data-eink-positive="true"
              className="absolute inset-0 w-full h-full object-cover"
            />
          )}

          {/* Vintage Emulsion Color Cast + Optical Vignette Overlay */}
          {cameraState === 'ready' && (
            <>
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  background: preset.tintColor,
                  mixBlendMode: 'soft-light',
                }}
              />
              {lightLeak && (
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background:
                      'linear-gradient(125deg, rgba(255,78,24,0.42) 0%, rgba(255,168,42,0.18) 32%, transparent 65%)',
                    mixBlendMode: 'screen',
                  }}
                />
              )}
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  background: `radial-gradient(circle, transparent 48%, rgba(8,5,2,${preset.vignetteStrength}) 100%)`,
                }}
              />

              {/* Subtle 35mm Optical Reticle & Split-Prism Ring */}
              <div className="absolute inset-2.5 pointer-events-none" aria-hidden="true">
                <span className="absolute top-0 left-0 w-3 h-3 border-t border-l border-amber-200/45" />
                <span className="absolute top-0 right-0 w-3 h-3 border-t border-r border-amber-200/45" />
                <span className="absolute bottom-0 left-0 w-3 h-3 border-b border-l border-amber-200/45" />
                <span className="absolute bottom-0 right-0 w-3 h-3 border-b border-r border-amber-200/45" />
                <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full border border-amber-100/30" />
                <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-1 h-1 rounded-full bg-amber-300/60" />
              </div>

              {/* Live 90s Quartz Orange Date Imprint Preview */}
              {dateStamp && (
                <span
                  className="absolute bottom-2 right-2.5 font-mono-tabular text-[11px] font-bold tracking-widest text-orange-400 pointer-events-none"
                  style={{ textShadow: '0 0 6px rgba(255,68,0,0.9)' }}
                >
                  {formatVintageDateStamp()}
                </span>
              )}
            </>
          )}

          {/* Mechanical Curtain Shutter Blackout / Flash */}
          {shutterFlash && (
            <div className="absolute inset-0 bg-[#fff5e0]/85 pointer-events-none z-20" />
          )}

          {/* Loading or Fallback State (minimal, zero filler text) */}
          {cameraState === 'loading' && (
            <div className="absolute inset-0 flex items-center justify-center">
              <RefreshCw className="w-5 h-5 text-amber-300/70 animate-spin" />
            </div>
          )}

          {cameraState === 'error' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-[#120f0c]">
              <Camera className="w-7 h-7 text-amber-400/60" />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void startCamera()}
                  className="h-8 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Retry</span>
                </button>
                <button
                  type="button"
                  onClick={() => fallbackInputRef.current?.click()}
                  className="h-8 px-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-xs font-semibold text-[#0b0b0f] flex items-center gap-1.5 cursor-pointer"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>Capture</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Film Roll Selector Strip */}
      <div className="flex items-center justify-between gap-1 pt-2 pb-1.5 shrink-0">
        {FILM_PRESETS.map((item) => {
          const active = item.id === filmStock;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilmStock(item.id)}
              className={`flex-1 h-6 rounded-md border font-mono-tabular text-[9.5px] font-bold tracking-tight flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                active
                  ? 'bg-amber-400/20 border-amber-400/70 text-amber-200'
                  : 'bg-[#141312] border-white/10 text-white/50 hover:text-white/80'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${item.accentDot}`} />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </div>

      {/* Tactile Bottom Shutter Deck */}
      <div className="flex items-center justify-between px-3 pt-0.5 pb-0.5 shrink-0">
        {/* Left: Last Shot Film Roll Thumbnail -> Opens Gallery */}
        <button
          type="button"
          onClick={onOpenGallery}
          aria-label="Open Gallery"
          className="w-10 h-10 rounded-lg overflow-hidden bg-[#171513] border border-amber-200/25 flex items-center justify-center shrink-0 hover:border-amber-300/60 active:scale-95 transition-all cursor-pointer"
        >
          {lastThumbUrl ? (
            <img
              src={lastThumbUrl}
              alt="Last shot"
              className="w-full h-full object-cover"
            />
          ) : (
            <Camera className="w-4 h-4 text-white/30" />
          )}
        </button>

        {/* Center: Brushed Silver/Brass Mechanical Film Shutter Release */}
        <button
          type="button"
          onClick={() => void triggerShutter()}
          disabled={capturing}
          aria-label="Take vintage photo"
          className="w-13 h-13 rounded-full p-[3px] bg-gradient-to-b from-[#d8c8a8] via-[#8c7b5c] to-[#4a3f2d] shadow-[0_3px_10px_rgba(0,0,0,0.75)] active:scale-92 transition-transform cursor-pointer disabled:opacity-60"
        >
          <span className="w-full h-full rounded-full bg-gradient-to-b from-[#f3e5c8] via-[#d2b886] to-[#a98b55] border border-[#2a2217]/50 flex items-center justify-center">
            <span className="w-3.5 h-3.5 rounded-full bg-[#b93822] shadow-inner" />
          </span>
        </button>

        {/* Right: Flip Lens (Front / Rear) */}
        <button
          type="button"
          onClick={() => setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))}
          aria-label="Switch camera"
          className="w-10 h-10 rounded-full bg-[#191715] border border-white/15 flex items-center justify-center text-amber-100/85 hover:bg-white/10 active:scale-95 transition-all cursor-pointer"
        >
          <SwitchCamera className="w-4.5 h-4.5" />
        </button>
      </div>
    </div>
  );
}
