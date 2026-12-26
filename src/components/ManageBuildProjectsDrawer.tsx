import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  BuildCollection,
  BuildCollectionStatus,
  BuildProject,
  LogEntryPhoto,
  PhotoFrame,
} from '../types';
import { compressImageToDataUrl, isValidImageUrlInput } from '../lib/imageUtils';
import { SafeImage } from './SafeImage';

const PROJECT_STATUSES: BuildCollectionStatus[] = [
  'Active Build',
  'Completed',
  'Planning',
  'Archived',
];

interface ManageBuildProjectsDrawerProps {
  isOpen: boolean;
  projects: BuildCollection[];
  removedBuiltIns: BuildCollection[];
  allLogEntries: BuildProject[];
  allLogPhotos: LogEntryPhoto[];
  allGalleryPhotos: PhotoFrame[];
  defaultBuildProjectId: string;
  initialEditProjectId?: string | null;
  onClose: () => void;
  onAddProjectCollection: (input: {
    name: string;
    description?: string;
    status: BuildCollectionStatus;
    coverImageUrl?: string;
  }) => Promise<string>;
  onUpdateProjectCollection: (
    project: BuildCollection,
    updates: {
      name: string;
      description: string;
      status: BuildCollectionStatus;
      coverImageUrl: string;
    }
  ) => Promise<void>;
  onToggleVisibility: (project: BuildCollection) => Promise<void>;
  onReorderProjects: (orderedActive: BuildCollection[]) => Promise<void>;
  onDeleteProjectCollection: (project: BuildCollection) => Promise<void>;
  onResetBuiltIn: (project: BuildCollection) => Promise<void>;
  onRestoreBuiltIn: (project: BuildCollection) => Promise<void>;
}

export function ManageBuildProjectsDrawer({
  isOpen,
  projects,
  removedBuiltIns,
  allLogEntries,
  allLogPhotos,
  allGalleryPhotos,
  defaultBuildProjectId,
  initialEditProjectId = null,
  onClose,
  onAddProjectCollection,
  onUpdateProjectCollection,
  onToggleVisibility,
  onReorderProjects,
  onDeleteProjectCollection,
  onResetBuiltIn,
  onRestoreBuiltIn,
}: ManageBuildProjectsDrawerProps) {
  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newStatus, setNewStatus] = useState<BuildCollectionStatus>('Active Build');
  const [newCoverUrl, setNewCoverUrl] = useState('');
  const [adding, setAdding] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editStatus, setEditStatus] = useState<BuildCollectionStatus>('Active Build');
  const [editCoverUrl, setEditCoverUrl] = useState('');
  const [showCoverPicker, setShowCoverPicker] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setConfirmDeleteId(null);
    setShowCoverPicker(false);

    if (initialEditProjectId) {
      const target = projects.find((proj) => proj.id === initialEditProjectId);
      if (target) {
        setEditingId(target.id);
        setEditName(target.name);
        setEditDescription(target.description ?? '');
        setEditStatus(target.status);
        setEditCoverUrl(target.coverImageUrl ?? '');
      } else {
        setEditingId(null);
      }
    } else {
      setEditingId(null);
    }
  }, [isOpen, initialEditProjectId, projects]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !savingEdit && !adding && !busyId) {
        onClose();
      }
    };
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen, onClose, savingEdit, adding, busyId]);

  if (!isOpen) return null;

  const getEntryCount = (projectId: string) =>
    allLogEntries.filter((entry) => (entry.buildProjectId || defaultBuildProjectId) === projectId)
      .length;

  const getAutoCover = (proj: BuildCollection) => {
    if (proj.coverImageUrl) return proj.coverImageUrl;
    const firstLogPhoto = allLogPhotos.find((photo) => photo.buildProjectId === proj.id);
    return firstLogPhoto?.imageUrl ?? '';
  };

  const pickerImages = [
    ...allLogPhotos.map((p) => ({ id: `log-${p.id}`, url: p.imageUrl, label: p.caption || 'Log photo' })),
    ...allGalleryPhotos.map((p) => ({ id: `gal-${p.id}`, url: p.imageUrl, label: p.title })),
  ];

  const startEditing = (proj: BuildCollection) => {
    setError('');
    setConfirmDeleteId(null);
    setShowCoverPicker(false);
    setEditingId(proj.id);
    setEditName(proj.name);
    setEditDescription(proj.description ?? '');
    setEditStatus(proj.status);
    setEditCoverUrl(proj.coverImageUrl ?? '');
  };

  const cancelEditing = () => {
    setEditingId(null);
    setShowCoverPicker(false);
    setError('');
  };

  const handleCoverFileUpload = async (
    e: ChangeEvent<HTMLInputElement>,
    setter: (url: string) => void
  ) => {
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
      setter(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not process image.');
    }
  };

  const handleAddSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = newName.trim().slice(0, 48);
    const trimmedDesc = newDescription.trim().slice(0, 240);
    const trimmedCover = newCoverUrl.trim();

    if (!trimmedName) {
      setError('Enter a build project name.');
      return;
    }
    if (projects.some((proj) => proj.name.toLowerCase() === trimmedName.toLowerCase())) {
      setError(`A build project named "${trimmedName}" already exists.`);
      return;
    }
    if (trimmedCover && !isValidImageUrlInput(trimmedCover)) {
      setError('Cover image must be a valid https:// URL or uploaded image.');
      return;
    }

    setAdding(true);
    setError('');
    try {
      await onAddProjectCollection({
        name: trimmedName,
        description: trimmedDesc,
        status: newStatus,
        coverImageUrl: trimmedCover,
      });
      setNewName('');
      setNewDescription('');
      setNewStatus('Active Build');
      setNewCoverUrl('');
    } catch {
      setError('Could not add build project. Verify you are signed in as the owner.');
    } finally {
      setAdding(false);
    }
  };

  const handleSaveEdit = async (proj: BuildCollection) => {
    const trimmedName = editName.trim().slice(0, 48);
    const trimmedDesc = editDescription.trim().slice(0, 240);
    const trimmedCover = editCoverUrl.trim();

    if (!trimmedName) {
      setError('Project name cannot be empty.');
      return;
    }
    const conflict = projects.find(
      (item) => item.id !== proj.id && item.name.toLowerCase() === trimmedName.toLowerCase()
    );
    if (conflict) {
      setError(`Another build project is already named "${trimmedName}".`);
      return;
    }
    if (trimmedCover && !isValidImageUrlInput(trimmedCover)) {
      setError('Cover image must be a valid https:// URL or uploaded image.');
      return;
    }

    setSavingEdit(true);
    setError('');
    try {
      await onUpdateProjectCollection(proj, {
        name: trimmedName,
        description: trimmedDesc,
        status: editStatus,
        coverImageUrl: trimmedCover,
      });
      setEditingId(null);
      setShowCoverPicker(false);
    } catch {
      setError('Could not update build project. Verify you are signed in as the owner.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleMove = async (index: number, delta: -1 | 1) => {
    const targetIndex = index + delta;
    if (targetIndex < 0 || targetIndex >= projects.length) return;
    const reordered = [...projects];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);
    setBusyId(moved.id);
    setError('');
    try {
      await onReorderProjects(reordered);
    } catch {
      setError('Could not save project order.');
    } finally {
      setBusyId(null);
    }
  };

  const inputClass =
    'w-full bg-[#123B45] border border-[#A2E0E8]/15 rounded-lg px-3 py-2 text-xs text-[#EEF7F8] placeholder-[#83AEB5] focus:outline-none focus:border-[#D93848] transition-colors';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Manage Build Projects"
      className="fixed inset-0 z-50 flex justify-end bg-[#06181D]/62 backdrop-blur-[2px]"
      onClick={() => !savingEdit && !adding && !busyId && onClose()}
    >
      <aside
        className="w-full max-w-[460px] h-full bg-[#0E3038]/95 backdrop-blur-md border-l border-[#A2E0E8]/16 shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-[#A2E0E8]/14 flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 className="text-lg font-semibold text-[#EEF7F8] tracking-tight">
              Manage Build Projects
            </h2>
            <p className="text-xs text-[#83AEB5] mt-0.5">
              Create, edit, reorder, hide, or customize each project logbook.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close project manager"
            className="p-2 text-[#B4D3D8] hover:text-white hover:bg-[#174752] rounded-xl transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {error && (
            <div className="px-3.5 py-2.5 text-xs text-red-200 bg-red-950/55 border border-red-500/30 rounded-lg">
              {error}
            </div>
          )}

          {/* Create New Build Project */}
          <form
            onSubmit={handleAddSubmit}
            className="p-4 rounded-2xl bg-[#0A252C]/72 border border-[#A2E0E8]/12 space-y-3"
          >
            <p className="text-xs font-medium text-[#EEF7F8]">New Build Project</p>
            <input
              type="text"
              maxLength={48}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Project name (e.g. Trackday R6, Garage Bench)"
              className={inputClass}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <select
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value as BuildCollectionStatus)}
                className={inputClass}
              >
                {PROJECT_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
              <label className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[#EEF7F8] bg-[#174752] hover:bg-[#1E5966] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer">
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                Upload Cover
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleCoverFileUpload(e, setNewCoverUrl)}
                  className="hidden"
                />
              </label>
            </div>
            <input
              type="text"
              maxLength={240}
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder="Short description (optional)"
              className={inputClass}
            />
            <input
              type="text"
              value={newCoverUrl.startsWith('data:') ? 'Uploaded cover ready' : newCoverUrl}
              onChange={(e) => setNewCoverUrl(e.target.value)}
              readOnly={newCoverUrl.startsWith('data:')}
              placeholder="Or paste cover image https:// URL"
              className={inputClass}
            />
            {newCoverUrl && (
              <div className="relative h-20 rounded-lg overflow-hidden bg-[#0A252C]">
                <img
                  src={newCoverUrl}
                  alt="New build project cover preview"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => setNewCoverUrl('')}
                  className="absolute top-1.5 right-1.5 px-2 py-0.5 text-[10px] bg-black/75 text-white rounded cursor-pointer"
                >
                  Clear
                </button>
              </div>
            )}
            <button
              type="submit"
              disabled={adding}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#D93848] hover:bg-[#C02B3A] rounded-lg transition-colors cursor-pointer disabled:opacity-60"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              {adding ? 'Adding...' : 'Add Build Project'}
            </button>
          </form>

          {/* Existing Projects List */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs text-[#83AEB5]">
              <span>Build Projects ({projects.length})</span>
              <span>Top to bottom order</span>
            </div>

            <div className="divide-y divide-[#A2E0E8]/12 border-y border-[#A2E0E8]/12">
              {projects.map((proj, idx) => {
                const count = getEntryCount(proj.id);
                const coverPreview = getAutoCover(proj);
                const isEditingThis = editingId === proj.id;
                const isConfirmingDelete = confirmDeleteId === proj.id;
                const isBusy = busyId === proj.id;
                const isHidden = Boolean(proj.hidden);

                return (
                  <div key={proj.id} className="py-3.5">
                    <div className="flex items-center gap-3">
                      <div className="flex flex-col gap-0.5 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0 || isBusy}
                          onClick={() => void handleMove(idx, -1)}
                          aria-label={`Move ${proj.name} up`}
                          className="p-0.5 text-[#83AEB5] hover:text-white disabled:opacity-25 cursor-pointer disabled:cursor-default"
                        >
                          <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === projects.length - 1 || isBusy}
                          onClick={() => void handleMove(idx, 1)}
                          aria-label={`Move ${proj.name} down`}
                          className="p-0.5 text-[#83AEB5] hover:text-white disabled:opacity-25 cursor-pointer disabled:cursor-default"
                        >
                          <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="w-14 h-10 rounded-lg overflow-hidden bg-[#123B45] shrink-0">
                        {coverPreview ? (
                          <SafeImage
                            src={coverPreview}
                            alt={proj.name}
                            className={`w-full h-full object-cover ${isHidden ? 'opacity-40' : ''}`}
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[10px] text-[#83AEB5]">
                            Empty
                          </div>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`text-sm font-medium truncate ${
                              isHidden ? 'text-[#83AEB5]' : 'text-[#EEF7F8]'
                            }`}
                          >
                            {proj.name}
                          </span>
                          {isHidden && (
                            <span className="text-[10px] text-[#83AEB5] shrink-0">Hidden</span>
                          )}
                        </div>
                        <p className="text-[11px] font-mono tabular-nums text-[#83AEB5] truncate">
                          {String(count).padStart(2, '0')} {count === 1 ? 'entry' : 'entries'} ·{' '}
                          {proj.status}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setBusyId(proj.id);
                            setError('');
                            void onToggleVisibility(proj)
                              .catch(() => setError('Could not update visibility.'))
                              .finally(() => setBusyId(null));
                          }}
                          title={isHidden ? 'Show project' : 'Hide project'}
                          aria-label={isHidden ? `Show ${proj.name}` : `Hide ${proj.name}`}
                          className="p-1.5 text-[#83AEB5] hover:text-white hover:bg-[#174752] rounded-lg transition-colors cursor-pointer"
                        >
                          {isHidden ? (
                            <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            isEditingThis ? cancelEditing() : startEditing(proj)
                          }
                          title={`Edit ${proj.name}`}
                          aria-label={`Edit ${proj.name}`}
                          className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                            isEditingThis
                              ? 'bg-[#D93848] text-white'
                              : 'text-[#83AEB5] hover:text-white hover:bg-[#174752]'
                          }`}
                        >
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            setConfirmDeleteId(isConfirmingDelete ? null : proj.id)
                          }
                          title={`Remove ${proj.name}`}
                          aria-label={`Remove ${proj.name}`}
                          className="p-1.5 text-[#FCA5A5]/80 hover:text-red-200 hover:bg-red-500/15 rounded-lg transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {/* Inline Remove Confirmation */}
                    {isConfirmingDelete && (
                      <div className="mt-3 ml-7 p-3 rounded-xl bg-red-950/40 border border-red-500/25 space-y-2.5">
                        <p className="text-xs text-red-100 leading-relaxed">
                          Remove <span className="font-semibold">{proj.name}</span>?
                          {count > 0
                            ? ` Its ${count} logbook ${count === 1 ? 'entry' : 'entries'} will stay safely saved in Firestore.`
                            : ' This project has no log entries yet.'}
                        </p>
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-3 py-1 text-xs text-[#B4D3D8] hover:text-white cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setBusyId(proj.id);
                              setError('');
                              void onDeleteProjectCollection(proj)
                                .then(() => {
                                  setConfirmDeleteId(null);
                                  if (editingId === proj.id) setEditingId(null);
                                })
                                .catch(() => setError('Could not remove build project.'))
                                .finally(() => setBusyId(null));
                            }}
                            className="px-3 py-1 text-xs font-semibold text-white bg-[#D93848] hover:bg-[#C02B3A] rounded-md cursor-pointer disabled:opacity-60"
                          >
                            {proj.isBuiltIn ? 'Remove' : 'Delete'}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Inline Edit Editor */}
                    {isEditingThis && (
                      <div className="mt-3 ml-7 p-3.5 rounded-xl bg-[#0A252C]/80 border border-[#A2E0E8]/14 space-y-3">
                        <div>
                          <label className="block text-[11px] text-[#83AEB5] mb-1">Name</label>
                          <input
                            type="text"
                            maxLength={48}
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-[#83AEB5] mb-1">Status</label>
                          <select
                            value={editStatus}
                            onChange={(e) =>
                              setEditStatus(e.target.value as BuildCollectionStatus)
                            }
                            className={inputClass}
                          >
                            {PROJECT_STATUSES.map((status) => (
                              <option key={status} value={status}>
                                {status}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] text-[#83AEB5] mb-1">
                            Description
                          </label>
                          <input
                            type="text"
                            maxLength={240}
                            value={editDescription}
                            onChange={(e) => setEditDescription(e.target.value)}
                            placeholder="Short description shown on cover card"
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="text-[11px] text-[#83AEB5]">Cover Photo</label>
                            <div className="flex items-center gap-2.5">
                              <button
                                type="button"
                                onClick={() => setShowCoverPicker((prev) => !prev)}
                                className="text-[11px] text-[#9EE2EC] hover:text-white cursor-pointer"
                              >
                                {showCoverPicker ? 'Hide photos' : 'Pick from photos'}
                              </button>
                              {editCoverUrl && (
                                <button
                                  type="button"
                                  onClick={() => setEditCoverUrl('')}
                                  className="text-[11px] text-[#83AEB5] hover:text-white cursor-pointer"
                                >
                                  Auto
                                </button>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={
                                editCoverUrl.startsWith('data:')
                                  ? 'Uploaded cover ready'
                                  : editCoverUrl
                              }
                              onChange={(e) => setEditCoverUrl(e.target.value)}
                              readOnly={editCoverUrl.startsWith('data:')}
                              placeholder="Auto or paste https:// URL"
                              className={inputClass}
                            />
                            <label className="inline-flex items-center gap-1 px-2.5 py-2 text-[11px] font-medium text-[#EEF7F8] bg-[#174752] hover:bg-[#1E5966] rounded-lg whitespace-nowrap shrink-0 cursor-pointer">
                              <Upload className="w-3 h-3" aria-hidden="true" />
                              Upload
                              <input
                                type="file"
                                accept="image/*"
                                onChange={(e) => void handleCoverFileUpload(e, setEditCoverUrl)}
                                className="hidden"
                              />
                            </label>
                          </div>

                          {showCoverPicker && pickerImages.length > 0 && (
                            <div className="mt-2.5 grid grid-cols-4 gap-1.5 max-h-36 overflow-y-auto pr-1">
                              {pickerImages.map((img) => {
                                const selected = editCoverUrl === img.url;
                                return (
                                  <button
                                    key={img.id}
                                    type="button"
                                    onClick={() => {
                                      setEditCoverUrl(img.url);
                                      setShowCoverPicker(false);
                                    }}
                                    title={img.label}
                                    className={`relative h-12 rounded-md overflow-hidden cursor-pointer transition-opacity ${
                                      selected
                                        ? 'ring-2 ring-[#D93848] opacity-100'
                                        : 'opacity-75 hover:opacity-100'
                                    }`}
                                  >
                                    <SafeImage
                                      src={img.url}
                                      alt={img.label}
                                      className="w-full h-full object-cover"
                                    />
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <div>
                            {proj.isBuiltIn && proj.isCustom && (
                              <button
                                type="button"
                                disabled={savingEdit}
                                onClick={() => {
                                  setSavingEdit(true);
                                  setError('');
                                  void onResetBuiltIn(proj)
                                    .then(() => {
                                      setEditingId(null);
                                      setShowCoverPicker(false);
                                    })
                                    .catch(() => setError('Could not reset starter project.'))
                                    .finally(() => setSavingEdit(false));
                                }}
                                className="inline-flex items-center gap-1 text-[11px] text-[#83AEB5] hover:text-white cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                                Reset default
                              </button>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={savingEdit}
                              onClick={cancelEditing}
                              className="px-3 py-1.5 text-xs text-[#B4D3D8] hover:text-white cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={savingEdit}
                              onClick={() => void handleSaveEdit(proj)}
                              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#D93848] hover:bg-[#C02B3A] rounded-lg cursor-pointer disabled:opacity-60"
                            >
                              {savingEdit ? 'Saving...' : 'Save Changes'}
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Removed Starter Projects */}
          {removedBuiltIns.length > 0 && (
            <div className="pt-2 space-y-2">
              <p className="text-xs text-[#83AEB5]">Removed Starter Projects</p>
              <div className="space-y-1.5">
                {removedBuiltIns.map((proj) => (
                  <div
                    key={proj.id}
                    className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-[#0A252C]/60 border border-[#A2E0E8]/10 text-xs"
                  >
                    <span className="text-[#B4D3D8] truncate">{proj.name}</span>
                    <button
                      type="button"
                      disabled={busyId === proj.id}
                      onClick={() => {
                        setBusyId(proj.id);
                        setError('');
                        void onRestoreBuiltIn(proj)
                          .catch(() => setError('Could not restore build project.'))
                          .finally(() => setBusyId(null));
                      }}
                      className="inline-flex items-center gap-1 text-[#9EE2EC] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" aria-hidden="true" />
                      Restore
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
