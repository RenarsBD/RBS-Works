import { useState, useEffect, type ChangeEvent, type FormEvent } from 'react';
import { Upload, X } from 'lucide-react';
import type { BuildProject, PhotoCategory, PhotoFrame, ProjectStatus } from '../types';

interface AddEntryModalProps {
  isOpen: boolean;
  initialTab?: 'photo' | 'project';
  onClose: () => void;
  onAddPhoto: (photo: PhotoFrame) => void;
  onAddProject: (project: BuildProject) => void;
  nextProjectIndex: number;
}

const CATEGORIES: PhotoCategory[] = ['Alpine', 'Urban', 'Coast', 'Forest', 'Detail'];
const STATUSES: ProjectStatus[] = ['Completed', 'Installed', 'In Progress'];

export function AddEntryModal({
  isOpen,
  initialTab = 'photo',
  onClose,
  onAddPhoto,
  onAddProject,
  nextProjectIndex,
}: AddEntryModalProps) {
  const [tab, setTab] = useState<'photo' | 'project'>(initialTab);
  const [error, setError] = useState<string>('');

  // Photo state
  const [photoTitle, setPhotoTitle] = useState('');
  const [photoCategory, setPhotoCategory] = useState<PhotoCategory>('Urban');
  const [photoLocation, setPhotoLocation] = useState('');
  const [photoRegion, setPhotoRegion] = useState('');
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

  // Project state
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

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setError('Image must be under 4 MB to store locally in your browser.');
      return;
    }
    setError('');
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPhotoUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const resetPhotoForm = () => {
    setPhotoTitle('');
    setPhotoLocation('');
    setPhotoRegion('');
    setPhotoUrl('');
    setPhotoCaption('');
    setError('');
  };

  const resetProjectForm = () => {
    setProjTitle('');
    setProjSummary('');
    setProjNotes('');
    setProjParts('');
    setError('');
  };

  const handleSubmitPhoto = (e: FormEvent) => {
    e.preventDefault();
    if (!photoTitle.trim() || !photoLocation.trim()) {
      setError('Please add both a photo title and location.');
      return;
    }
    if (!photoUrl.trim()) {
      setError('Upload a photo file or provide an image URL.');
      return;
    }

    const newPhoto: PhotoFrame = {
      id: `custom-photo-${Date.now()}`,
      title: photoTitle.trim(),
      category: photoCategory,
      location: photoLocation.trim(),
      region: photoRegion.trim() || 'Local Route',
      date: photoDate.trim() || 'Recent',
      imageUrl: photoUrl.trim(),
      alt: `${photoTitle.trim()} — Honda CB1000R photographed at ${photoLocation.trim()}`,
      aspectClass: 'aspect-[4/3]',
      caption:
        photoCaption.trim() ||
        `Honda CB1000R captured on location at ${photoLocation.trim()}.`,
      exif: {
        camera: camera.trim() || 'Mirrorless',
        lens: lens.trim() || '35mm',
        aperture: aperture.trim() || 'f/2.8',
        shutter: shutter.trim() || '1/125s',
        iso: iso.trim() || '400',
      },
      isCustom: true,
    };

    onAddPhoto(newPhoto);
    resetPhotoForm();
    onClose();
  };

  const handleSubmitProject = (e: FormEvent) => {
    e.preventDefault();
    if (!projTitle.trim() || !projSummary.trim()) {
      setError('Please enter a project title and short summary.');
      return;
    }

    const parsedParts = projParts
      .split('\n')
      .map((item) => item.trim())
      .filter(Boolean);

    const newProject: BuildProject = {
      id: `custom-project-${Date.now()}`,
      index: String(nextProjectIndex).padStart(2, '0'),
      title: projTitle.trim(),
      category: projCategory.trim() || 'Custom Mod',
      status: projStatus,
      date: projDate.trim() || 'Recent',
      hours: projHours.trim() || '1.0 hr',
      weightDelta: projWeight.trim() || '0.0 kg',
      summary: projSummary.trim(),
      notes: projNotes.trim() || projSummary.trim(),
      parts: parsedParts.length > 0 ? parsedParts : ['Custom hardware installation'],
      isCustom: true,
    };

    onAddProject(newProject);
    resetProjectForm();
    onClose();
  };

  const inputClass =
    'w-full bg-[#1B3350] border border-[#A6CCF0]/15 rounded-lg px-3.5 py-2.5 text-sm text-[#F2F7FB] placeholder-[#748EA8] focus:outline-none focus:border-[#D63344] transition-colors';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Add Entry"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1726]/85 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-[#162B44] border border-[#A6CCF0]/15 rounded-2xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#A6CCF0]/12">
          <h2 className="text-lg font-semibold text-[#F2F7FB] tracking-tight">Add Entry</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 text-[#BDD0E2] hover:text-white hover:bg-[#132944] rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 pt-5">
          <div className="inline-flex items-center gap-1 p-1 bg-[#1B3350] rounded-lg border border-[#A6CCF0]/10">
            <button
              type="button"
              onClick={() => {
                setTab('photo');
                setError('');
              }}
              className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === 'photo'
                  ? 'bg-[#D63344] text-white'
                  : 'text-[#BDD0E2] hover:text-white'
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
                  ? 'bg-[#D63344] text-white'
                  : 'text-[#BDD0E2] hover:text-white'
              }`}
            >
              Add Project
            </button>
          </div>
        </div>

        {error && (
          <div className="mx-6 mt-4 px-3.5 py-2.5 text-xs text-red-200 bg-red-950/50 border border-red-500/30 rounded-lg">
            {error}
          </div>
        )}

        {tab === 'photo' ? (
          <form onSubmit={handleSubmitPhoto} className="p-6 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-[#BDD0E2] mb-1.5">Title</label>
                <input
                  type="text"
                  value={photoTitle}
                  onChange={(e) => setPhotoTitle(e.target.value)}
                  placeholder="Rainy Tunnel Exit"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs text-[#BDD0E2] mb-1.5">Category</label>
                <select
                  value={photoCategory}
                  onChange={(e) => setPhotoCategory(e.target.value as PhotoCategory)}
                  className={inputClass}
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs text-[#BDD0E2] mb-1.5">Location</label>
                <input
                  type="text"
                  value={photoLocation}
                  onChange={(e) => setPhotoLocation(e.target.value)}
                  placeholder="Harbor Bridge"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs text-[#BDD0E2] mb-1.5">Region</label>
                <input
                  type="text"
                  value={photoRegion}
                  onChange={(e) => setPhotoRegion(e.target.value)}
                  placeholder="North Coast"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs text-[#BDD0E2] mb-1.5">Date</label>
                <input
                  type="text"
                  value={photoDate}
                  onChange={(e) => setPhotoDate(e.target.value)}
                  placeholder="December 2026"
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-[#BDD0E2] mb-1.5">
                Photo Upload or Image URL
              </label>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={photoUrl.startsWith('data:') ? 'Uploaded image ready' : photoUrl}
                  onChange={(e) => setPhotoUrl(e.target.value)}
                  placeholder="https://... or upload a file"
                  className={inputClass}
                  readOnly={photoUrl.startsWith('data:')}
                />
                <label className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#203B5C] hover:bg-[#2A4B72] border border-[#A6CCF0]/18 rounded-lg text-xs font-medium text-[#F2F7FB] cursor-pointer whitespace-nowrap shrink-0 transition-colors">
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
                <div className="mt-3 relative rounded-lg overflow-hidden border border-white/10 h-36 bg-black">
                  <img
                    src={photoUrl}
                    alt="Preview"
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
              <label className="block text-xs text-[#BDD0E2] mb-1.5">Field Notes</label>
              <textarea
                rows={2}
                value={photoCaption}
                onChange={(e) => setPhotoCaption(e.target.value)}
                placeholder="Notes about the ride, weather, or lighting..."
                className={inputClass}
              />
            </div>

            <div className="pt-2 border-t border-[#A6CCF0]/12">
              <p className="text-xs text-[#8FA9C2] mb-3">Camera Settings</p>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                <input
                  type="text"
                  value={camera}
                  onChange={(e) => setCamera(e.target.value)}
                  placeholder="Body"
                  className="bg-[#1B3350] border border-[#A6CCF0]/15 rounded-lg px-2.5 py-2 text-xs text-[#F2F7FB] font-mono focus:outline-none focus:border-[#D63344]"
                />
                <input
                  type="text"
                  value={lens}
                  onChange={(e) => setLens(e.target.value)}
                  placeholder="Lens"
                  className="bg-[#1B3350] border border-[#A6CCF0]/15 rounded-lg px-2.5 py-2 text-xs text-[#F2F7FB] font-mono focus:outline-none focus:border-[#D63344]"
                />
                <input
                  type="text"
                  value={aperture}
                  onChange={(e) => setAperture(e.target.value)}
                  placeholder="f/2.8"
                  className="bg-[#1B3350] border border-[#A6CCF0]/15 rounded-lg px-2.5 py-2 text-xs text-[#F2F7FB] font-mono focus:outline-none focus:border-[#D63344]"
                />
                <input
                  type="text"
                  value={shutter}
                  onChange={(e) => setShutter(e.target.value)}
                  placeholder="1/125s"
                  className="bg-[#1B3350] border border-[#A6CCF0]/15 rounded-lg px-2.5 py-2 text-xs text-[#F2F7FB] font-mono focus:outline-none focus:border-[#D63344]"
                />
                <input
                  type="text"
                  value={iso}
                  onChange={(e) => setIso(e.target.value)}
                  placeholder="ISO"
                  className="bg-[#1B3350] border border-[#A6CCF0]/15 rounded-lg px-2.5 py-2 text-xs text-[#F2F7FB] font-mono focus:outline-none focus:border-[#D63344]"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-[#BDD0E2] hover:text-white transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-xs font-semibold text-white bg-[#D63344] hover:bg-[#BE2737] rounded-lg transition-colors cursor-pointer"
              >
                Save Photo
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleSubmitProject} className="p-6 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-[#BDD0E2] mb-1.5">Project Title</label>
                <input
                  type="text"
                  value={projTitle}
                  onChange={(e) => setProjTitle(e.target.value)}
                  placeholder="Quickshifter Calibration"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs text-[#BDD0E2] mb-1.5">Category</label>
                <input
                  type="text"
                  value={projCategory}
                  onChange={(e) => setProjCategory(e.target.value)}
                  placeholder="Drivetrain"
                  className={inputClass}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs text-[#BDD0E2] mb-1.5">Status</label>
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
                <label className="block text-xs text-[#BDD0E2] mb-1.5">Hours</label>
                <input
                  type="text"
                  value={projHours}
                  onChange={(e) => setProjHours(e.target.value)}
                  placeholder="2.0 hrs"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs text-[#BDD0E2] mb-1.5">Weight Change</label>
                <input
                  type="text"
                  value={projWeight}
                  onChange={(e) => setProjWeight(e.target.value)}
                  placeholder="-0.6 kg"
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-[#BDD0E2] mb-1.5">Date</label>
              <input
                type="text"
                value={projDate}
                onChange={(e) => setProjDate(e.target.value)}
                placeholder="December 2026"
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs text-[#BDD0E2] mb-1.5">Short Summary</label>
              <input
                type="text"
                value={projSummary}
                onChange={(e) => setProjSummary(e.target.value)}
                placeholder="One-line overview of what changed on the bike."
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs text-[#BDD0E2] mb-1.5">Workshop Notes</label>
              <textarea
                rows={2}
                value={projNotes}
                onChange={(e) => setProjNotes(e.target.value)}
                placeholder="Torque values, feel on the road, or lessons learned..."
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs text-[#BDD0E2] mb-1.5">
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

            <div className="flex items-center justify-end gap-3 pt-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-[#BDD0E2] hover:text-white transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-xs font-semibold text-white bg-[#D63344] hover:bg-[#BE2737] rounded-lg transition-colors cursor-pointer"
              >
                Save Project
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
