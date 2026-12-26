import { useState, useEffect, type ChangeEvent, type FormEvent } from 'react';
import { Trash2, Upload, X } from 'lucide-react';
import type {
  BuildCollection,
  BuildProject,
  LogEntryPhoto,
  PhotoCategory,
  PhotoFrame,
  ProjectStatus,
} from '../types';
import { compressImageToDataUrl, isValidImageUrlInput } from '../lib/imageUtils';

export interface LogPhotoDraft {
  id?: string;
  imageUrl: string;
  caption: string;
  isExisting?: boolean;
}

interface AddEntryModalProps {
  isOpen: boolean;
  initialTab?: 'photo' | 'project';
  editingProject?: BuildProject | null;
  editingPhoto?: PhotoFrame | null;
  defaultPhotoCategory?: string;
  defaultBuildProjectId?: string;
  buildProjects: BuildCollection[];
  editingLogPhotos?: LogEntryPhoto[];
  categories: string[];
  onAddCategory?: (input: string | { name: string }) => Promise<string>;
  onClose: () => void;
  onAddPhoto: (photo: Omit<PhotoFrame, 'authorId' | 'createdAt' | 'isPublic'>) => Promise<void>;
  onUpdatePhoto?: (photo: Omit<PhotoFrame, 'authorId' | 'createdAt' | 'isPublic'>) => Promise<void>;
  onAddProject: (
    project: Omit<BuildProject, 'authorId' | 'createdAt' | 'isPublic'>,
    logPhotos: LogPhotoDraft[]
  ) => Promise<void>;
  onUpdateProject?: (
    project: Omit<BuildProject, 'authorId' | 'createdAt' | 'isPublic'>,
    logPhotos: LogPhotoDraft[],
    removedPhotoIds: string[]
  ) => Promise<void>;
  nextProjectIndex: number;
}

const STATUSES: ProjectStatus[] = ['Completed', 'Installed', 'In Progress'];

export function AddEntryModal({
  isOpen,
  initialTab = 'photo',
  editingProject = null,
  editingPhoto = null,
  defaultPhotoCategory,
  defaultBuildProjectId,
  buildProjects,
  editingLogPhotos = [],
  categories,
  onAddCategory,
  onClose,
  onAddPhoto,
  onUpdatePhoto,
  onAddProject,
  onUpdateProject,
  nextProjectIndex,
}: AddEntryModalProps) {
  const isEditingProject = Boolean(editingProject);
  const isEditingPhoto = Boolean(editingPhoto);
  const isEditing = isEditingProject || isEditingPhoto;
  const [tab, setTab] = useState<'photo' | 'project'>(
    isEditingProject ? 'project' : isEditingPhoto ? 'photo' : initialTab
  );
  const [error, setError] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);

  // Photo state
  const [photoTitle, setPhotoTitle] = useState('');
  const [photoCategory, setPhotoCategory] = useState<PhotoCategory>(() => categories[0] ?? 'Urban');
  const [addingCategory, setAddingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [savingCategory, setSavingCategory] = useState(false);
  const [photoLocation, setPhotoLocation] = useState('');
  const [photoRegion, setPhotoRegion] = useState('');
  const [photoCoordinates, setPhotoCoordinates] = useState('');
  const [photoDate, setPhotoDate] = useState(() =>
    new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
  );
  const [photoUrl, setPhotoUrl] = useState('');
  const [photoCaption, setPhotoCaption] = useState('');
  const [camera, setCamera] = useState('Sony A7 IV');
  const [lens, setLens] = useState('35mm f/1.8');
  const [aperture, setAperture] = useState('f/2.8');
  const [shutter, setShutter] = useState('1/125s');
  const [iso, setIso] = useState('400');

  // Project log entry state
  const [projBuildId, setProjBuildId] = useState<string>(
    () => defaultBuildProjectId ?? buildProjects[0]?.id ?? 'default_cb1000r'
  );
  const [projIndex, setProjIndex] = useState('');
  const [projTitle, setProjTitle] = useState('');
  const [projCategory, setProjCategory] = useState('Chassis & Handling');
  const [projStatus, setProjStatus] = useState<ProjectStatus>('In Progress');
  const [projDate, setProjDate] = useState(() =>
    new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
  );
  const [projHours, setProjHours] = useState('2.0 hrs');
  const [projWeight, setProjWeight] = useState('0.0 kg');
  const [projSummary, setProjSummary] = useState('');
  const [projNotes, setProjNotes] = useState('');
  const [projParts, setProjParts] = useState('');
  const [logPhotoDrafts, setLogPhotoDrafts] = useState<LogPhotoDraft[]>([]);
  const [removedLogPhotoIds, setRemovedLogPhotoIds] = useState<string[]>([]);
  const [newLogPhotoUrl, setNewLogPhotoUrl] = useState('');
  const [uploadingLogPhotos, setUploadingLogPhotos] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setAddingCategory(false);
    setNewCategoryName('');
    setNewLogPhotoUrl('');
    setRemovedLogPhotoIds([]);
    if (editingProject) {
      setTab('project');
      setProjBuildId(
        editingProject.buildProjectId ?? defaultBuildProjectId ?? buildProjects[0]?.id ?? 'default_cb1000r'
      );
      setProjIndex(editingProject.index);
      setProjTitle(editingProject.title);
      setProjCategory(editingProject.category);
      setProjStatus(editingProject.status);
      setProjDate(editingProject.date);
      setProjHours(editingProject.hours);
      setProjWeight(editingProject.weightDelta);
      setProjSummary(editingProject.summary);
      setProjNotes(editingProject.notes);
      setProjParts(editingProject.parts.join('\n'));
      setLogPhotoDrafts(
        editingLogPhotos.map((item) => ({
          id: item.id,
          imageUrl: item.imageUrl,
          caption: item.caption ?? '',
          isExisting: true,
        }))
      );
    } else if (editingPhoto) {
      setTab('photo');
      setPhotoTitle(editingPhoto.title);
      setPhotoCategory(editingPhoto.category);
      setPhotoLocation(editingPhoto.location);
      setPhotoRegion(editingPhoto.region);
      setPhotoCoordinates(editingPhoto.coordinates ?? '');
      setPhotoDate(editingPhoto.date);
      setPhotoUrl(editingPhoto.imageUrl);
      setPhotoCaption(editingPhoto.caption);
      setCamera(editingPhoto.exif.camera);
      setLens(editingPhoto.exif.lens);
      setAperture(editingPhoto.exif.aperture);
      setShutter(editingPhoto.exif.shutter);
      setIso(editingPhoto.exif.iso);
      setLogPhotoDrafts([]);
    } else {
      setTab(initialTab);
      setPhotoTitle('');
      const preferredCategory =
        defaultPhotoCategory && categories.includes(defaultPhotoCategory)
          ? defaultPhotoCategory
          : (categories[0] ?? 'Urban');
      setPhotoCategory(preferredCategory);
      setPhotoLocation('');
      setPhotoRegion('');
      setPhotoCoordinates('');
      setPhotoDate(new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }));
      setPhotoUrl('');
      setPhotoCaption('');
      setCamera('Sony A7 IV');
      setLens('35mm f/1.8');
      setAperture('f/2.8');
      setShutter('1/125s');
      setIso('400');
      setProjBuildId(defaultBuildProjectId ?? buildProjects[0]?.id ?? 'default_cb1000r');
      setProjIndex(String(nextProjectIndex).padStart(2, '0'));
      setProjTitle('');
      setProjCategory('Chassis & Handling');
      setProjStatus('In Progress');
      setProjDate(new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }));
      setProjHours('2.0 hrs');
      setProjWeight('0.0 kg');
      setProjSummary('');
      setProjNotes('');
      setProjParts('');
      setLogPhotoDrafts([]);
    }
  }, [
    initialTab,
    isOpen,
    editingProject,
    editingPhoto,
    editingLogPhotos,
    defaultPhotoCategory,
    defaultBuildProjectId,
    buildProjects,
    nextProjectIndex,
    categories,
  ]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen, onClose, submitting]);

  if (!isOpen) return null;

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file.');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setError('Source image must be under 15 MB.');
      return;
    }
    setError('');
    try {
      const compressed = await compressImageToDataUrl(file);
      setPhotoUrl(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process image.');
    }
  };

  const resetPhotoForm = () => {
    setPhotoTitle('');
    setPhotoLocation('');
    setPhotoRegion('');
    setPhotoUrl('');
    setPhotoCaption('');
    setError('');
  };

  const handleLogPhotoFilesChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    setError('');
    setUploadingLogPhotos(true);
    try {
      const additions: LogPhotoDraft[] = [];
      for (const file of files) {
        if (!file.type.startsWith('image/')) continue;
        if (file.size > 15 * 1024 * 1024) {
          throw new Error(`"${file.name}" is larger than 15 MB.`);
        }
        const compressed = await compressImageToDataUrl(file);
        additions.push({ imageUrl: compressed, caption: '' });
      }
      if (additions.length > 0) {
        setLogPhotoDrafts((prev) => [...prev, ...additions]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process selected photos.');
    } finally {
      setUploadingLogPhotos(false);
      e.target.value = '';
    }
  };

  const handleAddLogPhotoUrl = () => {
    const trimmed = newLogPhotoUrl.trim();
    if (!trimmed || !isValidImageUrlInput(trimmed)) {
      setError('Enter a valid https:// image URL or upload a photo file.');
      return;
    }
    setError('');
    setLogPhotoDrafts((prev) => [...prev, { imageUrl: trimmed, caption: '' }]);
    setNewLogPhotoUrl('');
  };

  const handleRemoveLogPhotoDraft = (idx: number) => {
    const target = logPhotoDrafts[idx];
    if (target?.isExisting && target.id) {
      setRemovedLogPhotoIds((prev) => [...prev, target.id!]);
    }
    setLogPhotoDrafts((prev) => prev.filter((_, i) => i !== idx));
  };

  const resetProjectForm = () => {
    setProjTitle('');
    setProjSummary('');
    setProjNotes('');
    setProjParts('');
    setLogPhotoDrafts([]);
    setRemovedLogPhotoIds([]);
    setNewLogPhotoUrl('');
    setError('');
  };

  const handleSubmitPhoto = async (e: FormEvent) => {
    e.preventDefault();
    const title = photoTitle.trim().slice(0, 120);
    const location = photoLocation.trim().slice(0, 120);
    const region = (photoRegion.trim() || 'Local Route').slice(0, 120);
    const date = (photoDate.trim() || 'Recent').slice(0, 60);
    const url = photoUrl.trim();
    const caption = (
      photoCaption.trim() || `Honda CB1000R captured on location at ${location}.`
    ).slice(0, 1200);

    if (!title || !location) {
      setError('Please add both a photo title and location.');
      return;
    }
    if (!url || !isValidImageUrlInput(url)) {
      setError('Upload a photo file or provide a valid https:// image URL.');
      return;
    }

    const coordinates = photoCoordinates.trim().slice(0, 80);
    const photoPayload: Omit<PhotoFrame, 'authorId' | 'createdAt' | 'isPublic'> = {
      id: editingPhoto ? editingPhoto.id : `photo_${Date.now()}`,
      title,
      category: photoCategory,
      location,
      region,
      date,
      imageUrl: url,
      alt: `${title} — Honda CB1000R photographed at ${location}`.slice(0, 240),
      aspectClass: editingPhoto?.aspectClass ?? 'aspect-[4/3]',
      featuredSpan: editingPhoto?.featuredSpan,
      caption,
      coordinates: coordinates || undefined,
      exif: {
        camera: (camera.trim() || 'Mirrorless').slice(0, 80),
        lens: (lens.trim() || '35mm').slice(0, 80),
        aperture: (aperture.trim() || 'f/2.8').slice(0, 24),
        shutter: (shutter.trim() || '1/125s').slice(0, 24),
        iso: (iso.trim() || '400').slice(0, 24),
      },
      isCustom: editingPhoto ? editingPhoto.isCustom : true,
    };

    setSubmitting(true);
    setError('');
    try {
      if (editingPhoto && onUpdatePhoto) {
        await onUpdatePhoto(photoPayload);
      } else {
        await onAddPhoto(photoPayload);
      }
      resetPhotoForm();
      onClose();
    } catch {
      setError('Could not save photo. Please verify you are signed in as the site owner.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitProject = async (e: FormEvent) => {
    e.preventDefault();
    const title = projTitle.trim().slice(0, 140);
    const summary = projSummary.trim().slice(0, 400);

    if (!title || !summary) {
      setError('Please enter a log entry title and short summary.');
      return;
    }

    const parsedParts = projParts
      .split('\n')
      .map((item) => item.trim().slice(0, 200))
      .filter(Boolean)
      .slice(0, 20);

    const resolvedBuildProjectId =
      projBuildId || defaultBuildProjectId || buildProjects[0]?.id || 'default_cb1000r';

    const projectPayload: Omit<BuildProject, 'authorId' | 'createdAt' | 'isPublic'> = {
      id: editingProject ? editingProject.id : `project_${Date.now()}`,
      buildProjectId: resolvedBuildProjectId,
      index: (
        projIndex.trim() ||
        (editingProject ? editingProject.index : String(nextProjectIndex).padStart(2, '0'))
      ).slice(0, 8),
      title,
      category: (projCategory.trim() || 'Custom Mod').slice(0, 80),
      status: projStatus,
      date: (projDate.trim() || 'Recent').slice(0, 60),
      hours: (projHours.trim() || '1.0 hr').slice(0, 30),
      weightDelta: (projWeight.trim() || '0.0 kg').slice(0, 30),
      summary,
      notes: (projNotes.trim() || summary).slice(0, 2000),
      parts: parsedParts.length > 0 ? parsedParts : ['Custom hardware installation'],
      isCustom: editingProject ? editingProject.isCustom : true,
    };

    setSubmitting(true);
    setError('');
    try {
      if (editingProject && onUpdateProject) {
        await onUpdateProject(projectPayload, logPhotoDrafts, removedLogPhotoIds);
      } else {
        await onAddProject(projectPayload, logPhotoDrafts);
      }
      resetProjectForm();
      onClose();
    } catch {
      setError('Could not save log entry. Please verify you are signed in as the site owner.');
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    'w-full bg-[#123B45] border border-[#A2E0E8]/15 rounded-lg px-3.5 py-2.5 text-sm text-[#EEF7F8] placeholder-[#83AEB5] focus:outline-none focus:border-[#D93848] transition-colors';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isEditingProject ? 'Edit Project' : isEditingPhoto ? 'Edit Photo' : 'Add Entry'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#06181D]/66 backdrop-blur-sm p-4"
      onClick={() => !submitting && onClose()}
    >
      <div
        className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-[#0E3038]/92 backdrop-blur-md border border-[#A2E0E8]/15 rounded-2xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#A2E0E8]/12">
          <h2 className="text-lg font-semibold text-[#EEF7F8] tracking-tight">
            {isEditingProject ? 'Edit Log Entry' : isEditingPhoto ? 'Edit Photo' : 'Add Entry'}
          </h2>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 text-[#B4D3D8] hover:text-white hover:bg-[#174752] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!isEditing && (
          <div className="px-6 pt-5">
            <div className="inline-flex items-center gap-1 p-1 bg-[#123B45] rounded-lg border border-[#A2E0E8]/10">
              <button
                type="button"
                onClick={() => {
                  setTab('photo');
                  setError('');
                }}
                className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  tab === 'photo'
                    ? 'bg-[#D93848] text-white'
                    : 'text-[#B4D3D8] hover:text-white'
                }`}
              >
                Add Photo
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('project');
                  setError('');
                }}
                className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  tab === 'project'
                    ? 'bg-[#D93848] text-white'
                    : 'text-[#B4D3D8] hover:text-white'
                }`}
              >
                Add Log Entry
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="mx-6 mt-4 px-3.5 py-2.5 text-xs text-red-200 bg-red-950/50 border border-red-500/30 rounded-lg">
            {error}
          </div>
        )}

        {tab === 'photo' ? (
          <form onSubmit={handleSubmitPhoto} className="p-6 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-[#B4D3D8] mb-1.5">Title</label>
                <input
                  type="text"
                  maxLength={120}
                  value={photoTitle}
                  onChange={(e) => setPhotoTitle(e.target.value)}
                  placeholder="Rainy Tunnel Exit"
                  className={inputClass}
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs text-[#B4D3D8]">Category</label>
                  {onAddCategory && (
                    <button
                      type="button"
                      onClick={() => {
                        setAddingCategory((prev) => !prev);
                        setNewCategoryName('');
                        setError('');
                      }}
                      className="text-[11px] font-medium text-[#9EE2EC] hover:text-white transition-colors cursor-pointer"
                    >
                      {addingCategory ? 'Cancel' : '+ New category'}
                    </button>
                  )}
                </div>
                {addingCategory && onAddCategory ? (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      maxLength={32}
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          const trimmed = newCategoryName.trim().slice(0, 32);
                          if (!trimmed) {
                            setError('Please enter a category name.');
                            return;
                          }
                          setSavingCategory(true);
                          setError('');
                          void onAddCategory(trimmed)
                            .then((saved) => {
                              setPhotoCategory(saved);
                              setNewCategoryName('');
                              setAddingCategory(false);
                            })
                            .catch(() => {
                              setError('Could not add category. Please verify you are signed in as the owner.');
                            })
                            .finally(() => setSavingCategory(false));
                        }
                      }}
                      placeholder="e.g. Trackday"
                      className={inputClass}
                    />
                    <button
                      type="button"
                      disabled={savingCategory}
                      onClick={() => {
                        const trimmed = newCategoryName.trim().slice(0, 32);
                        if (!trimmed) {
                          setError('Please enter a category name.');
                          return;
                        }
                        setSavingCategory(true);
                        setError('');
                        void onAddCategory(trimmed)
                          .then((saved) => {
                            setPhotoCategory(saved);
                            setNewCategoryName('');
                            setAddingCategory(false);
                          })
                          .catch(() => {
                            setError('Could not add category. Please verify you are signed in as the owner.');
                          })
                          .finally(() => setSavingCategory(false));
                      }}
                      className="px-3.5 py-2 text-xs font-semibold text-white bg-[#D93848] hover:bg-[#C02B3A] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                    >
                      {savingCategory ? '...' : 'Add'}
                    </button>
                  </div>
                ) : (
                  <select
                    value={categories.includes(photoCategory) ? photoCategory : (categories[0] ?? 'Urban')}
                    onChange={(e) => setPhotoCategory(e.target.value)}
                    className={inputClass}
                  >
                    {categories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs text-[#B4D3D8] mb-1.5">Location</label>
                <input
                  type="text"
                  maxLength={120}
                  value={photoLocation}
                  onChange={(e) => setPhotoLocation(e.target.value)}
                  placeholder="Harbor Bridge"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs text-[#B4D3D8] mb-1.5">Region</label>
                <input
                  type="text"
                  maxLength={120}
                  value={photoRegion}
                  onChange={(e) => setPhotoRegion(e.target.value)}
                  placeholder="North Coast"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs text-[#B4D3D8] mb-1.5">Date</label>
                <input
                  type="text"
                  maxLength={60}
                  value={photoDate}
                  onChange={(e) => setPhotoDate(e.target.value)}
                  placeholder="December 2026"
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-[#B4D3D8] mb-1.5">
                Photo Upload or HTTPS Image URL
              </label>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={photoUrl.startsWith('data:') ? 'Compressed photo ready to save' : photoUrl}
                  onChange={(e) => setPhotoUrl(e.target.value)}
                  placeholder="https://... or upload a file"
                  className={inputClass}
                  readOnly={photoUrl.startsWith('data:')}
                />
                <label className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#174752] hover:bg-[#1E5966] border border-[#A2E0E8]/18 rounded-lg text-xs font-medium text-[#EEF7F8] cursor-pointer whitespace-nowrap shrink-0 transition-colors">
                  <Upload className="w-3.5 h-3.5" />
                  Upload
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>
              </div>
              {photoUrl && (
                <div className="mt-3 relative rounded-lg overflow-hidden border border-[#A2E0E8]/15 h-36 bg-[#0A252C]">
                  <img
                    src={photoUrl}
                    alt="Preview"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setPhotoUrl('')}
                    className="absolute top-2 right-2 px-2.5 py-1 text-[11px] bg-black/80 text-white rounded hover:bg-black cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs text-[#B4D3D8] mb-1.5">
                Coordinates (optional)
              </label>
              <input
                type="text"
                maxLength={80}
                value={photoCoordinates}
                onChange={(e) => setPhotoCoordinates(e.target.value)}
                placeholder="56.9496° N, 24.1052° E"
                className={`${inputClass} font-mono tabular-nums`}
              />
              <p className="mt-1 text-[11px] text-[#83AEB5]">
                Avoid entering home or garage coordinates — this field is publicly visible.
              </p>
            </div>

            <div>
              <label className="block text-xs text-[#B4D3D8] mb-1.5">Field Notes</label>
              <textarea
                rows={2}
                maxLength={1200}
                value={photoCaption}
                onChange={(e) => setPhotoCaption(e.target.value)}
                placeholder="Notes about the ride, weather, or lighting..."
                className={inputClass}
              />
            </div>

            <div className="pt-2 border-t border-[#A2E0E8]/12">
              <p className="text-xs text-[#83AEB5] mb-3">Camera Settings</p>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                <input
                  type="text"
                  maxLength={80}
                  value={camera}
                  onChange={(e) => setCamera(e.target.value)}
                  placeholder="Body"
                  className="bg-[#123B45] border border-[#A2E0E8]/15 rounded-lg px-2.5 py-2 text-xs text-[#EEF7F8] font-mono focus:outline-none focus:border-[#D93848]"
                />
                <input
                  type="text"
                  maxLength={80}
                  value={lens}
                  onChange={(e) => setLens(e.target.value)}
                  placeholder="Lens"
                  className="bg-[#123B45] border border-[#A2E0E8]/15 rounded-lg px-2.5 py-2 text-xs text-[#EEF7F8] font-mono focus:outline-none focus:border-[#D93848]"
                />
                <input
                  type="text"
                  maxLength={24}
                  value={aperture}
                  onChange={(e) => setAperture(e.target.value)}
                  placeholder="f/2.8"
                  className="bg-[#123B45] border border-[#A2E0E8]/15 rounded-lg px-2.5 py-2 text-xs text-[#EEF7F8] font-mono focus:outline-none focus:border-[#D93848]"
                />
                <input
                  type="text"
                  maxLength={24}
                  value={shutter}
                  onChange={(e) => setShutter(e.target.value)}
                  placeholder="1/125s"
                  className="bg-[#123B45] border border-[#A2E0E8]/15 rounded-lg px-2.5 py-2 text-xs text-[#EEF7F8] font-mono focus:outline-none focus:border-[#D93848]"
                />
                <input
                  type="text"
                  maxLength={24}
                  value={iso}
                  onChange={(e) => setIso(e.target.value)}
                  placeholder="ISO"
                  className="bg-[#123B45] border border-[#A2E0E8]/15 rounded-lg px-2.5 py-2 text-xs text-[#EEF7F8] font-mono focus:outline-none focus:border-[#D93848]"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3">
              <button
                type="button"
                disabled={submitting}
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-[#B4D3D8] hover:text-white transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 text-xs font-semibold text-white bg-[#D93848] hover:bg-[#C02B3A] rounded-lg transition-colors cursor-pointer disabled:opacity-60"
              >
                {submitting
                  ? 'Saving...'
                  : isEditingPhoto
                    ? 'Save Changes'
                    : 'Save Photo'}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleSubmitProject} className="p-6 space-y-4">
            {buildProjects.length > 0 && (
              <div>
                <label className="block text-xs text-[#B4D3D8] mb-1.5">Build Project</label>
                <select
                  value={projBuildId}
                  onChange={(e) => setProjBuildId(e.target.value)}
                  className={inputClass}
                >
                  {buildProjects.map((proj) => (
                    <option key={proj.id} value={proj.id}>
                      {proj.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-[#B4D3D8] mb-1.5">Log Entry Title</label>
                <input
                  type="text"
                  maxLength={140}
                  value={projTitle}
                  onChange={(e) => setProjTitle(e.target.value)}
                  placeholder="Quickshifter Calibration"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs text-[#B4D3D8] mb-1.5">Category</label>
                <input
                  type="text"
                  maxLength={80}
                  value={projCategory}
                  onChange={(e) => setProjCategory(e.target.value)}
                  placeholder="Drivetrain"
                  className={inputClass}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs text-[#B4D3D8] mb-1.5">Status</label>
                <select
                  value={projStatus}
                  onChange={(e) => setProjStatus(e.target.value as ProjectStatus)}
                  className={inputClass}
                >
                  {STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#B4D3D8] mb-1.5">Hours</label>
                <input
                  type="text"
                  maxLength={30}
                  value={projHours}
                  onChange={(e) => setProjHours(e.target.value)}
                  placeholder="2.0 hrs"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs text-[#B4D3D8] mb-1.5">Weight Change</label>
                <input
                  type="text"
                  maxLength={30}
                  value={projWeight}
                  onChange={(e) => setProjWeight(e.target.value)}
                  placeholder="-0.6 kg"
                  className={inputClass}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs text-[#B4D3D8] mb-1.5">Number</label>
                <input
                  type="text"
                  maxLength={8}
                  value={projIndex}
                  onChange={(e) => setProjIndex(e.target.value)}
                  placeholder="01"
                  className={`${inputClass} font-mono tabular-nums`}
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-xs text-[#B4D3D8] mb-1.5">Date</label>
                <input
                  type="text"
                  maxLength={60}
                  value={projDate}
                  onChange={(e) => setProjDate(e.target.value)}
                  placeholder="December 2026"
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-[#B4D3D8] mb-1.5">Short Summary</label>
              <input
                type="text"
                maxLength={400}
                value={projSummary}
                onChange={(e) => setProjSummary(e.target.value)}
                placeholder="One-line overview of what changed on the bike."
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs text-[#B4D3D8] mb-1.5">Workshop Notes</label>
              <textarea
                rows={2}
                maxLength={2000}
                value={projNotes}
                onChange={(e) => setProjNotes(e.target.value)}
                placeholder="Torque values, feel on the road, or lessons learned..."
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs text-[#B4D3D8] mb-1.5">
                Parts Used (one per line)
              </label>
              <textarea
                rows={3}
                value={projParts}
                onChange={(e) => setProjParts(e.target.value)}
                placeholder={'Carbon front fender\nTitanium mounting bolts'}
                className={inputClass}
              />
            </div>

            {/* Log Entry Photos */}
            <div className="pt-3 border-t border-[#A2E0E8]/12 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs text-[#B4D3D8]">
                  Log Entry Photos ({logPhotoDrafts.length})
                </label>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#174752] hover:bg-[#1E5966] border border-[#A2E0E8]/18 rounded-lg text-xs font-medium text-[#EEF7F8] cursor-pointer whitespace-nowrap shrink-0 transition-colors">
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  {uploadingLogPhotos ? 'Processing...' : 'Upload Photos'}
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={uploadingLogPhotos}
                    onChange={(e) => void handleLogPhotoFilesChange(e)}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={newLogPhotoUrl}
                  onChange={(e) => setNewLogPhotoUrl(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddLogPhotoUrl();
                    }
                  }}
                  placeholder="Or paste https:// photo URL and click Add"
                  className={inputClass}
                />
                <button
                  type="button"
                  onClick={handleAddLogPhotoUrl}
                  className="px-3.5 py-2 text-xs font-medium text-[#EEF7F8] bg-[#174752] hover:bg-[#1E5966] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Add
                </button>
              </div>

              {logPhotoDrafts.length > 0 && (
                <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                  {logPhotoDrafts.map((item, idx) => (
                    <div
                      key={item.id ?? `draft-${idx}`}
                      className="flex items-start gap-2.5 p-2 rounded-xl bg-[#0A252C]/75 border border-[#A2E0E8]/12"
                    >
                      <div className="w-16 h-12 rounded-lg overflow-hidden bg-[#123B45] shrink-0">
                        <img
                          src={item.imageUrl}
                          alt={item.caption || `Log photo ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <input
                        type="text"
                        maxLength={240}
                        value={item.caption}
                        onChange={(e) => {
                          const value = e.target.value;
                          setLogPhotoDrafts((prev) =>
                            prev.map((draft, i) =>
                              i === idx ? { ...draft, caption: value } : draft
                            )
                          );
                        }}
                        placeholder="Optional caption for this photo"
                        className="flex-1 bg-[#123B45] border border-[#A2E0E8]/12 rounded-lg px-2.5 py-1.5 text-xs text-[#EEF7F8] placeholder-[#83AEB5] focus:outline-none focus:border-[#D93848]"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveLogPhotoDraft(idx)}
                        aria-label="Remove log photo"
                        className="p-1.5 text-[#FCA5A5]/80 hover:text-red-200 hover:bg-red-500/15 rounded-lg transition-colors cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 pt-3">
              <button
                type="button"
                disabled={submitting}
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-[#BDD0E2] hover:text-white transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || uploadingLogPhotos}
                className="px-5 py-2 text-xs font-semibold text-white bg-[#D93848] hover:bg-[#C02B3A] rounded-lg transition-colors cursor-pointer disabled:opacity-60"
              >
                {submitting
                  ? 'Saving...'
                  : isEditingProject
                    ? 'Save Changes'
                    : 'Save Log Entry'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
