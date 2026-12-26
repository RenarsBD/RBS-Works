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
import type { FrameCategory, PhotoFrame } from '../types';
import { compressImageToDataUrl, isValidImageUrlInput } from '../lib/imageUtils';
import { SafeImage } from './SafeImage';

interface ManageCategoriesDrawerProps {
  isOpen: boolean;
  categories: FrameCategory[];
  removedBuiltIns: FrameCategory[];
  allPhotos: PhotoFrame[];
  initialEditCategoryId?: string | null;
  onClose: () => void;
  onAddCategory: (input: {
    name: string;
    description?: string;
    coverImageUrl?: string;
  }) => Promise<string>;
  onUpdateCategory: (
    category: FrameCategory,
    updates: {
      name: string;
      description: string;
      coverImageUrl: string;
    }
  ) => Promise<void>;
  onToggleVisibility: (category: FrameCategory) => Promise<void>;
  onReorderCategories: (orderedActive: FrameCategory[]) => Promise<void>;
  onDeleteCategory: (category: FrameCategory) => Promise<void>;
  onResetBuiltIn: (category: FrameCategory) => Promise<void>;
  onRestoreBuiltIn: (category: FrameCategory) => Promise<void>;
}

export function ManageCategoriesDrawer({
  isOpen,
  categories,
  removedBuiltIns,
  allPhotos,
  initialEditCategoryId = null,
  onClose,
  onAddCategory,
  onUpdateCategory,
  onToggleVisibility,
  onReorderCategories,
  onDeleteCategory,
  onResetBuiltIn,
  onRestoreBuiltIn,
}: ManageCategoriesDrawerProps) {
  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newCoverUrl, setNewCoverUrl] = useState('');
  const [adding, setAdding] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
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

    if (initialEditCategoryId) {
      const target = categories.find((cat) => cat.id === initialEditCategoryId);
      if (target) {
        setEditingId(target.id);
        setEditName(target.name);
        setEditDescription(target.description ?? '');
        setEditCoverUrl(target.coverImageUrl ?? '');
      } else {
        setEditingId(null);
      }
    } else {
      setEditingId(null);
    }
  }, [isOpen, initialEditCategoryId, categories]);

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

  const getFrameCount = (name: string) =>
    allPhotos.filter((photo) => photo.category.toLowerCase() === name.toLowerCase()).length;

  const getAutoCover = (cat: FrameCategory) => {
    if (cat.coverImageUrl) return cat.coverImageUrl;
    const first = allPhotos.find(
      (photo) => photo.category.toLowerCase() === cat.name.toLowerCase()
    );
    return first?.imageUrl ?? '';
  };

  const startEditing = (cat: FrameCategory) => {
    setError('');
    setConfirmDeleteId(null);
    setShowCoverPicker(false);
    setEditingId(cat.id);
    setEditName(cat.name);
    setEditDescription(cat.description ?? '');
    setEditCoverUrl(cat.coverImageUrl ?? '');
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
    const trimmedName = newName.trim().slice(0, 32);
    const trimmedDesc = newDescription.trim().slice(0, 160);
    const trimmedCover = newCoverUrl.trim();

    if (!trimmedName) {
      setError('Enter a collection name.');
      return;
    }
    if (
      categories.some((cat) => cat.name.toLowerCase() === trimmedName.toLowerCase())
    ) {
      setError(`A collection named "${trimmedName}" already exists.`);
      return;
    }
    if (trimmedCover && !isValidImageUrlInput(trimmedCover)) {
      setError('Cover image must be a valid https:// URL or uploaded image.');
      return;
    }

    setAdding(true);
    setError('');
    try {
      await onAddCategory({
        name: trimmedName,
        description: trimmedDesc,
        coverImageUrl: trimmedCover,
      });
      setNewName('');
      setNewDescription('');
      setNewCoverUrl('');
    } catch {
      setError('Could not add collection. Verify you are signed in as the owner.');
    } finally {
      setAdding(false);
    }
  };

  const handleSaveEdit = async (cat: FrameCategory) => {
    const trimmedName = editName.trim().slice(0, 32);
    const trimmedDesc = editDescription.trim().slice(0, 160);
    const trimmedCover = editCoverUrl.trim();

    if (!trimmedName) {
      setError('Collection name cannot be empty.');
      return;
    }
    const conflict = categories.find(
      (item) =>
        item.id !== cat.id &&
        item.name.toLowerCase() === trimmedName.toLowerCase()
    );
    if (conflict) {
      setError(`Another collection is already named "${trimmedName}".`);
      return;
    }
    if (trimmedCover && !isValidImageUrlInput(trimmedCover)) {
      setError('Cover image must be a valid https:// URL or uploaded image.');
      return;
    }

    setSavingEdit(true);
    setError('');
    try {
      await onUpdateCategory(cat, {
        name: trimmedName,
        description: trimmedDesc,
        coverImageUrl: trimmedCover,
      });
      setEditingId(null);
      setShowCoverPicker(false);
    } catch {
      setError('Could not update collection. Verify you are signed in as the owner.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleMove = async (index: number, delta: -1 | 1) => {
    const targetIndex = index + delta;
    if (targetIndex < 0 || targetIndex >= categories.length) return;
    const reordered = [...categories];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);
    setBusyId(moved.id);
    setError('');
    try {
      await onReorderCategories(reordered);
    } catch {
      setError('Could not save collection order.');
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
      aria-label="Manage Categories"
      className="fixed inset-0 z-50 flex justify-end bg-[#06181D]/62 backdrop-blur-[2px]"
      onClick={() => !savingEdit && !adding && !busyId && onClose()}
    >
      <aside
        className="w-full max-w-[460px] h-full bg-[#0E3038]/95 backdrop-blur-md border-l border-[#A2E0E8]/16 shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="px-6 py-5 border-b border-[#A2E0E8]/14 flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 className="text-lg font-semibold text-[#EEF7F8] tracking-tight">
              Manage Categories
            </h2>
            <p className="text-xs text-[#83AEB5] mt-0.5">
              Add, rename, reorder, hide, or customize collection covers.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close category manager"
            className="p-2 text-[#B4D3D8] hover:text-white hover:bg-[#174752] rounded-xl transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {error && (
            <div className="px-3.5 py-2.5 text-xs text-red-200 bg-red-950/55 border border-red-500/30 rounded-lg">
              {error}
            </div>
          )}

          {/* Create New Collection */}
          <form
            onSubmit={handleAddSubmit}
            className="p-4 rounded-2xl bg-[#0A252C]/72 border border-[#A2E0E8]/12 space-y-3"
          >
            <p className="text-xs font-medium text-[#EEF7F8]">New Collection</p>
            <input
              type="text"
              maxLength={32}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Collection name (e.g. Night Rides)"
              className={inputClass}
            />
            <input
              type="text"
              maxLength={160}
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder="Short description (optional)"
              className={inputClass}
            />
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newCoverUrl.startsWith('data:') ? 'Uploaded cover ready' : newCoverUrl}
                onChange={(e) => setNewCoverUrl(e.target.value)}
                readOnly={newCoverUrl.startsWith('data:')}
                placeholder="Cover image URL (optional)"
                className={inputClass}
              />
              <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#EEF7F8] bg-[#174752] hover:bg-[#1E5966] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer">
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                Cover
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleCoverFileUpload(e, setNewCoverUrl)}
                  className="hidden"
                />
              </label>
            </div>
            {newCoverUrl && (
              <div className="relative h-20 rounded-lg overflow-hidden bg-[#0A252C]">
                <img
                  src={newCoverUrl}
                  alt="New collection cover preview"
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
              {adding ? 'Adding...' : 'Add Collection'}
            </button>
          </form>

          {/* Existing Collections */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs text-[#83AEB5]">
              <span>Collections ({categories.length})</span>
              <span>Top to bottom order</span>
            </div>

            <div className="divide-y divide-[#A2E0E8]/12 border-y border-[#A2E0E8]/12">
              {categories.map((cat, idx) => {
                const count = getFrameCount(cat.name);
                const coverPreview = getAutoCover(cat);
                const isEditingThis = editingId === cat.id;
                const isConfirmingDelete = confirmDeleteId === cat.id;
                const isBusy = busyId === cat.id;
                const isHidden = Boolean(cat.hidden);

                return (
                  <div key={cat.id} className="py-3.5">
                    <div className="flex items-center gap-3">
                      {/* Reorder buttons */}
                      <div className="flex flex-col gap-0.5 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0 || isBusy}
                          onClick={() => void handleMove(idx, -1)}
                          aria-label={`Move ${cat.name} up`}
                          className="p-0.5 text-[#83AEB5] hover:text-white disabled:opacity-25 cursor-pointer disabled:cursor-default"
                        >
                          <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === categories.length - 1 || isBusy}
                          onClick={() => void handleMove(idx, 1)}
                          aria-label={`Move ${cat.name} down`}
                          className="p-0.5 text-[#83AEB5] hover:text-white disabled:opacity-25 cursor-pointer disabled:cursor-default"
                        >
                          <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>

                      {/* Cover thumbnail */}
                      <div className="w-14 h-10 rounded-lg overflow-hidden bg-[#123B45] shrink-0">
                        {coverPreview ? (
                          <SafeImage
                            src={coverPreview}
                            alt={cat.name}
                            className={`w-full h-full object-cover ${isHidden ? 'opacity-40' : ''}`}
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[10px] text-[#83AEB5]">
                            Empty
                          </div>
                        )}
                      </div>

                      {/* Name + metadata */}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`text-sm font-medium truncate ${
                              isHidden ? 'text-[#83AEB5]' : 'text-[#EEF7F8]'
                            }`}
                          >
                            {cat.name}
                          </span>
                          {isHidden && (
                            <span className="text-[10px] text-[#83AEB5] shrink-0">Hidden</span>
                          )}
                        </div>
                        <p className="text-[11px] font-mono tabular-nums text-[#83AEB5] truncate">
                          {String(count).padStart(2, '0')} {count === 1 ? 'frame' : 'frames'}
                          {cat.isBuiltIn ? ' · Starter' : ''}
                        </p>
                      </div>

                      {/* Actions */}
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setBusyId(cat.id);
                            setError('');
                            void onToggleVisibility(cat)
                              .catch(() => setError('Could not update visibility.'))
                              .finally(() => setBusyId(null));
                          }}
                          title={isHidden ? 'Show collection' : 'Hide collection'}
                          aria-label={isHidden ? `Show ${cat.name}` : `Hide ${cat.name}`}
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
                            isEditingThis ? cancelEditing() : startEditing(cat)
                          }
                          title={`Edit ${cat.name}`}
                          aria-label={`Edit ${cat.name}`}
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
                            setConfirmDeleteId(isConfirmingDelete ? null : cat.id)
                          }
                          title={`Remove ${cat.name}`}
                          aria-label={`Remove ${cat.name}`}
                          className="p-1.5 text-[#FCA5A5]/80 hover:text-red-200 hover:bg-red-500/15 rounded-lg transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {/* Inline Delete Confirmation */}
                    {isConfirmingDelete && (
                      <div className="mt-3 ml-7 p-3 rounded-xl bg-red-950/40 border border-red-500/25 space-y-2.5">
                        <p className="text-xs text-red-100 leading-relaxed">
                          Remove <span className="font-semibold">{cat.name}</span>?
                          {count > 0
                            ? ` Its ${count} ${count === 1 ? 'frame' : 'frames'} will remain safely visible in All Frames.`
                            : ' This collection is currently empty.'}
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
                              setBusyId(cat.id);
                              setError('');
                              void onDeleteCategory(cat)
                                .then(() => {
                                  setConfirmDeleteId(null);
                                  if (editingId === cat.id) setEditingId(null);
                                })
                                .catch(() => setError('Could not remove collection.'))
                                .finally(() => setBusyId(null));
                            }}
                            className="px-3 py-1 text-xs font-semibold text-white bg-[#D93848] hover:bg-[#C02B3A] rounded-md cursor-pointer disabled:opacity-60"
                          >
                            {cat.isBuiltIn ? 'Remove' : 'Delete'}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Inline Edit Editor */}
                    {isEditingThis && (
                      <div className="mt-3 ml-7 p-3.5 rounded-xl bg-[#0A252C]/80 border border-[#A2E0E8]/14 space-y-3">
                        <div>
                          <label className="block text-[11px] text-[#83AEB5] mb-1">
                            Name
                          </label>
                          <input
                            type="text"
                            maxLength={32}
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-[#83AEB5] mb-1">
                            Description
                          </label>
                          <input
                            type="text"
                            maxLength={160}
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
                                {showCoverPicker ? 'Hide gallery' : 'Pick from gallery'}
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
                              placeholder="Auto (first frame) or paste https:// URL"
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

                          {showCoverPicker && allPhotos.length > 0 && (
                            <div className="mt-2.5 grid grid-cols-4 gap-1.5 max-h-36 overflow-y-auto pr-1">
                              {allPhotos.map((photo) => {
                                const selected = editCoverUrl === photo.imageUrl;
                                return (
                                  <button
                                    key={photo.id}
                                    type="button"
                                    onClick={() => {
                                      setEditCoverUrl(photo.imageUrl);
                                      setShowCoverPicker(false);
                                    }}
                                    title={photo.title}
                                    className={`relative h-12 rounded-md overflow-hidden cursor-pointer transition-opacity ${
                                      selected
                                        ? 'ring-2 ring-[#D93848] opacity-100'
                                        : 'opacity-75 hover:opacity-100'
                                    }`}
                                  >
                                    <SafeImage
                                      src={photo.imageUrl}
                                      alt={photo.title}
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
                            {cat.isBuiltIn && cat.isCustom && (
                              <button
                                type="button"
                                disabled={savingEdit}
                                onClick={() => {
                                  setSavingEdit(true);
                                  setError('');
                                  void onResetBuiltIn(cat)
                                    .then(() => {
                                      setEditingId(null);
                                      setShowCoverPicker(false);
                                    })
                                    .catch(() => setError('Could not reset starter collection.'))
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
                              onClick={() => void handleSaveEdit(cat)}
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

          {/* Removed Starter Collections */}
          {removedBuiltIns.length > 0 && (
            <div className="pt-2 space-y-2">
              <p className="text-xs text-[#83AEB5]">Removed Starter Collections</p>
              <div className="space-y-1.5">
                {removedBuiltIns.map((cat) => (
                  <div
                    key={cat.id}
                    className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-[#0A252C]/60 border border-[#A2E0E8]/10 text-xs"
                  >
                    <span className="text-[#B4D3D8] truncate">{cat.name}</span>
                    <button
                      type="button"
                      disabled={busyId === cat.id}
                      onClick={() => {
                        setBusyId(cat.id);
                        setError('');
                        void onRestoreBuiltIn(cat)
                          .catch(() => setError('Could not restore collection.'))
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
