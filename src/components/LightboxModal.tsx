import { useEffect } from 'react';
import { ChevronLeft, ChevronRight, Pencil, Trash2, X } from 'lucide-react';
import type { PhotoFrame } from '../types';
import { SafeImage } from './SafeImage';

interface LightboxDetailItem {
  label: string;
  value: string;
  tabular?: boolean;
}

interface LightboxModalProps {
  photo: PhotoFrame | null;
  photos: PhotoFrame[];
  currentIndex: number;
  onClose: () => void;
  onSelectIndex: (index: number) => void;
  onPrev: () => void;
  onNext: () => void;
  onEdit?: (photo: PhotoFrame) => void;
  onDeleteCustom?: (id: string) => void;
  isBuiltInPhoto?: (id: string) => boolean;
  detailsHeading?: string;
  detailItems?: LightboxDetailItem[];
}

export function LightboxModal({
  photo,
  photos,
  currentIndex,
  onClose,
  onSelectIndex,
  onPrev,
  onNext,
  onEdit,
  onDeleteCustom,
  isBuiltInPhoto,
  detailsHeading,
  detailItems,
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#06181D]/66 backdrop-blur-sm p-4 md:p-8"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-6xl max-h-[92vh] overflow-y-auto bg-[#0E3038]/92 backdrop-blur-md rounded-3xl shadow-[0_32px_90px_-20px_rgba(2,12,15,0.78)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-[#A2E0E8]/14">
          <div className="flex items-center gap-3 min-w-0 text-xs text-[#B4D3D8] font-mono tabular-nums">
            <span>
              {String(currentIndex + 1).padStart(2, '0')} / {String(totalCount).padStart(2, '0')}
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-[#EEF7F8] truncate">{photo.category}</span>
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
                  className="p-2 text-[#B4D3D8] hover:text-white hover:bg-[#174752] rounded-xl transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onNext}
                  aria-label="Next photo"
                  className="p-2 text-[#B4D3D8] hover:text-white hover:bg-[#174752] rounded-xl transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </>
            )}
            {onEdit && (
              <button
                type="button"
                onClick={() => onEdit(photo)}
                aria-label="Edit photo"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#EEF7F8] hover:text-white bg-[#174752] hover:bg-[#1E5966] rounded-xl transition-colors cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Edit</span>
              </button>
            )}
            {photo.isCustom && onDeleteCustom && (
              <button
                type="button"
                onClick={() => onDeleteCustom(photo.id)}
                title={isBuiltInPhoto?.(photo.id) ? 'Reset to default' : 'Remove custom photo'}
                aria-label={isBuiltInPhoto?.(photo.id) ? 'Reset photo to default' : 'Remove custom photo'}
                className="p-2 text-[#FCA5A5] hover:text-red-200 hover:bg-red-500/15 rounded-xl transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close viewer"
              className="p-2 text-[#EEF7F8] hover:text-white hover:bg-[#174752] rounded-xl transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-8 bg-[#0A252C] flex flex-col justify-between overflow-hidden">
            <div className="flex-1 min-h-[280px] sm:min-h-[420px] lg:min-h-[500px] p-4 sm:p-6 flex items-center justify-center">
              <SafeImage
                src={photo.imageUrl}
                alt={photo.alt}
                fallbackTitle={photo.title}
                className="w-full h-full max-h-[62vh] object-contain rounded-2xl photo-feathered-mask"
              />
            </div>

            {totalCount > 1 && (
              <div className="flex items-center gap-3 px-6 py-4 bg-[#0C2A32]">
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
                            ? 'ring-2 ring-[#D93848] opacity-100'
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

          <div className="lg:col-span-4 flex flex-col justify-between p-6 md:p-8 bg-[#0E3038]">
            <div>
              <p className="text-xs text-[#B4D3D8] mb-2">
                {photo.location}
                <span aria-hidden="true" className="mx-1.5 text-[#A2E0E8]/40">·</span>
                {photo.region}
              </p>
              <h3 className="text-2xl font-semibold tracking-tight text-[#EEF7F8] mb-4">
                {photo.title}
              </h3>
              <p className="text-sm leading-relaxed text-[#B4D3D8]">
                {photo.caption}
              </p>
            </div>

            <div className="mt-8 pt-6 border-t border-[#A2E0E8]/14 space-y-3">
              <div className="text-xs text-[#B4D3D8]">
                {detailsHeading ?? 'Exposure & Gear'}
              </div>
              {detailItems && detailItems.length > 0 ? (
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
                  {detailItems.map((item) => (
                    <div key={item.label}>
                      <dt className="text-[#83AEB5] mb-0.5">{item.label}</dt>
                      <dd
                        className={`text-[#EEF7F8] font-mono${
                          item.tabular ? ' tabular-nums' : ''
                        }`}
                      >
                        {item.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
                  <div>
                    <dt className="text-[#83AEB5] mb-0.5">Camera</dt>
                    <dd className="text-[#EEF7F8] font-mono">{photo.exif.camera}</dd>
                  </div>
                  <div>
                    <dt className="text-[#83AEB5] mb-0.5">Lens</dt>
                    <dd className="text-[#EEF7F8] font-mono">{photo.exif.lens}</dd>
                  </div>
                  <div>
                    <dt className="text-[#83AEB5] mb-0.5">Aperture</dt>
                    <dd className="text-[#EEF7F8] font-mono tabular-nums">{photo.exif.aperture}</dd>
                  </div>
                  <div>
                    <dt className="text-[#83AEB5] mb-0.5">Shutter / ISO</dt>
                    <dd className="text-[#EEF7F8] font-mono tabular-nums">
                      {photo.exif.shutter} · ISO {photo.exif.iso}
                    </dd>
                  </div>
                </dl>
              )}
              {photo.coordinates && (
                <p className="pt-3 text-[11px] font-mono tabular-nums text-[#83AEB5]">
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
