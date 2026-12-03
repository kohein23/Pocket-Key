import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  ChevronLeft,
  ChevronRight,
  Download,
  Images,
  Plus,
  Trash2,
} from 'lucide-react';
import { FilmStock, PhotoItem, VirtualKeyEvent } from '../../types/phone';
import { FILM_PRESETS } from '../../utils/vintageFilm';

interface GalleryAppProps {
  photos: PhotoItem[];
  onImportPhotos: (files: FileList | File[]) => void;
  onDeletePhoto: (id: string) => void;
  onOpenCamera: () => void;
  onRegisterKeyHandler: (handler: (ev: VirtualKeyEvent) => void) => void;
  onRegisterBackHandler?: (handler: () => boolean) => void;
}

type FilterId = 'all' | FilmStock | 'import';

function stockLabel(stock: PhotoItem['filmStock']): string {
  if (stock === 'import') return 'IMPORT';
  return FILM_PRESETS.find((f) => f.id === stock)?.label ?? stock.toUpperCase();
}

function formatPhotoDate(ts: number): string {
  return new Date(ts).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function PhotoThumb({
  photo,
  onSelect,
}: {
  photo: PhotoItem;
  onSelect: () => void;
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
      onClick={onSelect}
      className="relative aspect-square rounded-lg overflow-hidden bg-[#141418] border border-white/10 hover:border-amber-300/60 active:scale-96 transition-all cursor-pointer"
    >
      {url && (
        <img
          src={url}
          alt={stockLabel(photo.filmStock)}
          loading="lazy"
          className="w-full h-full object-cover"
        />
      )}
      <span className="absolute bottom-1 left-1 px-1 py-0.5 rounded bg-black/65 font-mono-tabular text-[8px] font-bold text-amber-200/90 leading-none">
        {photo.filmStock === 'import'
          ? 'IMG'
          : FILM_PRESETS.find((f) => f.id === photo.filmStock)?.shortLabel ?? 'FILM'}
      </span>
    </button>
  );
}

export function GalleryApp({
  photos,
  onImportPhotos,
  onDeletePhoto,
  onOpenCamera,
  onRegisterKeyHandler,
  onRegisterBackHandler,
}: GalleryAppProps) {
  const [filter, setFilter] = useState<FilterId>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [viewerUrl, setViewerUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filteredPhotos = useMemo(() => {
    if (filter === 'all') return photos;
    return photos.filter((p) => p.filmStock === filter);
  }, [photos, filter]);

  const selectedIndex = selectedId
    ? filteredPhotos.findIndex((p) => p.id === selectedId)
    : -1;
  const selectedPhoto = selectedIndex >= 0 ? filteredPhotos[selectedIndex] : null;

  // Create/revoke full-resolution URL for active lightbox photo
  useEffect(() => {
    if (!selectedPhoto) {
      setViewerUrl(null);
      setConfirmDelete(false);
      return;
    }
    const url = URL.createObjectURL(selectedPhoto.blob);
    setViewerUrl(url);
    setConfirmDelete(false);
    return () => URL.revokeObjectURL(url);
  }, [selectedPhoto]);

  useEffect(() => {
    onRegisterBackHandler?.(() => {
      if (selectedId) {
        setSelectedId(null);
        return true;
      }
      return false;
    });
  }, [selectedId, onRegisterBackHandler]);

  // Keyboard & Click Wheel navigation in Gallery
  useEffect(() => {
    onRegisterKeyHandler((ev: VirtualKeyEvent) => {
      if (!selectedPhoto) {
        if ((ev.type === 'select' || ev.type === 'enter') && filteredPhotos.length > 0) {
          setSelectedId(filteredPhotos[0].id);
        }
        return;
      }
      if (ev.type === 'backspace') {
        setSelectedId(null);
        return;
      }
      if (ev.type === 'left') {
        if (selectedIndex > 0) {
          setSelectedId(filteredPhotos[selectedIndex - 1].id);
        }
        return;
      }
      if (ev.type === 'right' || ev.type === 'space' || ev.type === 'enter' || ev.type === 'select') {
        if (selectedIndex < filteredPhotos.length - 1) {
          setSelectedId(filteredPhotos[selectedIndex + 1].id);
        }
      }
    });
  }, [filteredPhotos, onRegisterKeyHandler, selectedIndex, selectedPhoto]);

  const handleDownload = () => {
    if (!selectedPhoto || !viewerUrl) return;
    const link = document.createElement('a');
    link.href = viewerUrl;
    const stamp = new Date(selectedPhoto.createdAt)
      .toISOString()
      .replace(/[:.]/g, '-')
      .slice(0, 19);
    link.download = `PocketKey_${selectedPhoto.filmStock}_${stamp}.jpg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDeleteCurrent = () => {
    if (!selectedPhoto) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      window.setTimeout(() => setConfirmDelete(false), 2600);
      return;
    }
    const nextPhoto =
      filteredPhotos[selectedIndex + 1] ?? filteredPhotos[selectedIndex - 1] ?? null;
    onDeletePhoto(selectedPhoto.id);
    setSelectedId(nextPhoto?.id ?? null);
    setConfirmDelete(false);
  };

  // Full-Screen OLED Photo Lightbox
  if (selectedPhoto && viewerUrl) {
    const hasPrev = selectedIndex > 0;
    const hasNext = selectedIndex < filteredPhotos.length - 1;

    return (
      <div className="flex-1 flex flex-col min-h-0 px-3 pt-0.5 pb-1 select-none">
        {/* Viewer Header */}
        <div className="flex items-center justify-between gap-2 pb-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setSelectedId(null)}
            aria-label="Back to Gallery"
            className="min-w-[32px] min-h-[32px] -ml-1 rounded-lg flex items-center justify-center text-amber-300 hover:bg-white/10 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <div className="min-w-0 text-center">
            <div className="font-mono-tabular text-[10.5px] font-bold text-amber-200 leading-tight">
              {stockLabel(selectedPhoto.filmStock)}
            </div>
            <div className="font-mono-tabular text-[9.5px] text-white/45 leading-tight">
              {formatPhotoDate(selectedPhoto.createdAt)}
            </div>
          </div>

          <span className="font-mono-tabular text-[10.5px] text-white/45 w-9 text-right">
            {selectedIndex + 1}/{filteredPhotos.length}
          </span>
        </div>

        {/* Full-Frame Photo Canvas */}
        <div className="relative flex-1 min-h-0 rounded-xl overflow-hidden bg-[#0a0a0d] border border-white/10 flex items-center justify-center">
          <img
            src={viewerUrl}
            alt={stockLabel(selectedPhoto.filmStock)}
            className="max-w-full max-h-full object-contain"
          />

          {hasPrev && (
            <button
              type="button"
              onClick={() => setSelectedId(filteredPhotos[selectedIndex - 1].id)}
              aria-label="Previous photo"
              className="absolute left-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/55 border border-white/15 flex items-center justify-center text-white/90 hover:bg-black/80 cursor-pointer"
            >
              <ChevronLeft className="w-4.5 h-4.5" />
            </button>
          )}

          {hasNext && (
            <button
              type="button"
              onClick={() => setSelectedId(filteredPhotos[selectedIndex + 1].id)}
              aria-label="Next photo"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/55 border border-white/15 flex items-center justify-center text-white/90 hover:bg-black/80 cursor-pointer"
            >
              <ChevronRight className="w-4.5 h-4.5" />
            </button>
          )}
        </div>

        {/* Viewer Action Bar */}
        <div className="flex items-center justify-between gap-2 pt-2 shrink-0">
          <button
            type="button"
            onClick={handleDownload}
            className="flex-1 h-8 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-white flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-amber-300" />
            <span>Save</span>
          </button>

          <button
            type="button"
            onClick={handleDeleteCurrent}
            className={`flex-1 h-8 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              confirmDelete
                ? 'bg-rose-500/25 border border-rose-400/50 text-rose-200'
                : 'bg-white/[0.08] hover:bg-white/[0.14] text-white/80 hover:text-rose-300'
            }`}
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{confirmDelete ? 'Confirm' : 'Delete'}</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 px-3 pt-0.5 pb-1 select-none">
      {/* Hidden Import Photo Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) {
            onImportPhotos(e.target.files);
          }
          e.currentTarget.value = '';
        }}
      />

      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2 pb-2 shrink-0">
        <div className="flex items-center gap-1.5">
          <h2 className="text-[15px] font-semibold text-white tracking-tight">Gallery</h2>
          <span className="font-mono-tabular text-[11px] text-white/45">{photos.length}</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenCamera}
            aria-label="Open Camera"
            className="h-7 px-2.5 rounded-lg bg-amber-400/15 border border-amber-400/35 text-amber-200 hover:bg-amber-400/25 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>Shoot</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            aria-label="Import photos"
            className="h-7 w-7 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-white/85 flex items-center justify-center cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Film Stock Filter Strip (only shown when photos exist) */}
      {photos.length > 0 && (
        <div className="flex items-center gap-1 pb-2 overflow-x-auto oled-scroll shrink-0">
          {([
            { id: 'all' as const, label: 'ALL' },
            ...FILM_PRESETS.map((f) => ({ id: f.id as FilterId, label: f.shortLabel })),
          ]).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`h-6 px-2 rounded-md font-mono-tabular text-[9.5px] font-bold shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-amber-400 text-[#0b0b0f]'
                    : 'bg-white/[0.06] text-white/55 hover:text-white/85'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Contact Sheet Photo Grid or Minimal Empty State */}
      {filteredPhotos.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-white/[0.05] border border-white/10 flex items-center justify-center">
            <Images className="w-5.5 h-5.5 text-white/35" />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenCamera}
              className="h-8 px-3.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-xs font-semibold text-[#0b0b0f] flex items-center gap-1.5 cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Camera</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="h-8 px-3.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Import</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 overflow-y-auto oled-scroll pb-1">
          <div className="grid grid-cols-3 gap-1.5">
            {filteredPhotos.map((photo) => (
              <PhotoThumb
                key={photo.id}
                photo={photo}
                onSelect={() => setSelectedId(photo.id)}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
