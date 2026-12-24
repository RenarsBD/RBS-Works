import { useEffect } from 'react';
import { ChevronLeft, ChevronRight, Trash2, X } from 'lucide-react';
import type { PhotoFrame } from '../types';
import { SafeImage } from './SafeImage';

interface LightboxModalProps {
  photo: PhotoFrame | null;
  photos: PhotoFrame[];
  currentIndex: number;
  onClose: () => void;
  onSelectIndex: (index: number) => void;
  onPrev: () => void;
  onNext: () => void;
  onDeleteCustom?: (id: string) => void;
}

export function LightboxModal({
  photo,
  photos,
  currentIndex,
  onClose,
  onSelectIndex,
  onPrev,
  onNext,
  onDeleteCustom,
}: LightboxModalProps) {
  useEffect(() => {
    if (!photo) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft') onPrev();
      if (e.key === 'ArrowRight') onNext();
    };
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [photo, onClose, onPrev, onNext]);

  if (!photo) return null;

  const totalCount = photos.length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={photo.title}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1726]/88 backdrop-blur-md p-4 md:p-8"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-6xl max-h-[92vh] overflow-y-auto bg-[#162B44] rounded-3xl shadow-[0_32px_90px_-20px_rgba(4,12,22,0.75)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-[#C4DCF4]/14">
          <div className="flex items-center gap-3 min-w-0 text-xs text-[#BDD0E2] font-mono tabular-nums">
            <span>
              {String(currentIndex + 1).padStart(2, '0')} / {String(totalCount).padStart(2, '0')}
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-[#F2F7FB] truncate">{photo.category}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate hidden sm:inline">{photo.date}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {totalCount > 1 && (
              <>
                <button
                  type="button"
                  onClick={onPrev}
                  aria-label="Previous photo"
                  className="p-2 text-[#BDD0E2] hover:text-white hover:bg-[#223F61] rounded-xl transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onNext}
                  aria-label="Next photo"
                  className="p-2 text-[#BDD0E2] hover:text-white hover:bg-[#223F61] rounded-xl transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </>
            )}
            {photo.isCustom && onDeleteCustom && (
              <button
                type="button"
                onClick={() => onDeleteCustom(photo.id)}
                aria-label="Remove custom photo"
                className="p-2 text-[#FCA5A5] hover:text-red-200 hover:bg-red-500/15 rounded-xl transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close viewer"
              className="p-2 text-[#F2F7FB] hover:text-white hover:bg-[#223F61] rounded-xl transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-8 bg-[#112236] flex flex-col justify-between overflow-hidden">
            <div className="flex-1 min-h-[280px] sm:min-h-[420px] lg:min-h-[500px] p-4 sm:p-6 flex items-center justify-center">
              <SafeImage
                src={photo.imageUrl}
                alt={photo.alt}
                fallbackTitle={photo.title}
                className="w-full h-full max-h-[62vh] object-contain rounded-2xl photo-feathered-mask"
              />
            </div>

            {totalCount > 1 && (
              <div className="flex items-center gap-3 px-6 py-4 bg-[#14273E]">
                <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-0.5">
                  {photos.map((item, idx) => {
                    const isActive = idx === currentIndex;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onSelectIndex(idx)}
                        aria-label={`View ${item.title}`}
                        className={`relative h-12 w-18 rounded-xl overflow-hidden shrink-0 cursor-pointer transition-opacity duration-200 ${
                          isActive
                            ? 'ring-2 ring-[#D63344] opacity-100'
                            : 'opacity-45 hover:opacity-85'
                        }`}
                      >
                        <SafeImage
                          src={item.imageUrl}
                          alt={item.title}
                          className="w-full h-full object-cover"
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-4 flex flex-col justify-between p-6 md:p-8 bg-[#162B44]">
            <div>
              <p className="text-xs text-[#BDD0E2] mb-2">
                {photo.location}
                <span aria-hidden="true" className="mx-1.5 text-[#C4DCF4]/40">·</span>
                {photo.region}
              </p>
              <h3 className="text-2xl font-semibold tracking-tight text-[#F2F7FB] mb-4">
                {photo.title}
              </h3>
              <p className="text-sm leading-relaxed text-[#BDD0E2]">
                {photo.caption}
              </p>
            </div>

            <div className="mt-8 pt-6 border-t border-[#C4DCF4]/14 space-y-3">
              <div className="text-xs text-[#BDD0E2]">Exposure &amp; Gear</div>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
                <div>
                  <dt className="text-[#8FA9C2] mb-0.5">Camera</dt>
                  <dd className="text-[#F2F7FB] font-mono">{photo.exif.camera}</dd>
                </div>
                <div>
                  <dt className="text-[#8FA9C2] mb-0.5">Lens</dt>
                  <dd className="text-[#F2F7FB] font-mono">{photo.exif.lens}</dd>
                </div>
                <div>
                  <dt className="text-[#8FA9C2] mb-0.5">Aperture</dt>
                  <dd className="text-[#F2F7FB] font-mono tabular-nums">{photo.exif.aperture}</dd>
                </div>
                <div>
                  <dt className="text-[#8FA9C2] mb-0.5">Shutter / ISO</dt>
                  <dd className="text-[#F2F7FB] font-mono tabular-nums">
                    {photo.exif.shutter} · ISO {photo.exif.iso}
                  </dd>
                </div>
              </dl>
              {photo.coordinates && (
                <p className="pt-3 text-[11px] font-mono tabular-nums text-[#8FA9C2]">
                  {photo.coordinates}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
