import { useState, useEffect, useMemo } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { ArrowRight, ArrowUpRight, ChevronDown, Plus, Trash2 } from 'lucide-react';
import {
  BIKE_SPECS,
  CAMERA_SPECS,
  ENGINE_DETAIL_IMAGE_URL,
  HERO_IMAGE_URL,
  INITIAL_PHOTOS,
  INITIAL_PROJECTS,
  PHOTO_CATEGORIES,
  RIDING_ROUTES,
} from './data/archive';
import type { BuildProject, PhotoCategory, PhotoFrame } from './types';
import {
  OperationType,
  auth,
  db,
  handleFirestoreError,
  isOwnerUser,
  signInOwnerWithGoogle,
  signOutOwner,
} from './lib/firebase';
import { SafeImage } from './components/SafeImage';
import { LightboxModal } from './components/LightboxModal';
import { AddEntryModal } from './components/AddEntryModal';

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authMessage, setAuthMessage] = useState('');
  const [signingIn, setSigningIn] = useState(false);

  const [cloudPhotos, setCloudPhotos] = useState<PhotoFrame[]>([]);
  const [cloudProjects, setCloudProjects] = useState<BuildProject[]>([]);
  const [activeCategory, setActiveCategory] = useState<'All' | PhotoCategory>('All');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [expandedProjectId, setExpandedProjectId] = useState<string>(INITIAL_PROJECTS[0].id);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalInitialTab, setModalInitialTab] = useState<'photo' | 'project'>('photo');

  const isOwner = authReady && isOwnerUser(currentUser);

  // Subscribe to Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  // Load published shared gallery photos and build projects once from Firestore
  useEffect(() => {
    let active = true;

    async function loadSharedArchive() {
      try {
        const photosQuery = query(
          collection(db, 'photos'),
          where('isPublic', '==', true),
          limit(100)
        );
        const photosSnap = await getDocs(photosQuery);
        if (active) {
          const loadedPhotos: PhotoFrame[] = photosSnap.docs
            .map((snapshot) => {
              const data = snapshot.data() as PhotoFrame;
              return { ...data, id: snapshot.id, isCustom: true };
            })
            .sort((a, b) => b.id.localeCompare(a.id));
          setCloudPhotos(loadedPhotos);
        }
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.LIST, 'photos');
        } catch {
          // Leave built-in photos visible if offline or rules still propagating
        }
      }

      try {
        const projectsQuery = query(
          collection(db, 'projects'),
          where('isPublic', '==', true),
          limit(100)
        );
        const projectsSnap = await getDocs(projectsQuery);
        if (active) {
          const loadedProjects: BuildProject[] = projectsSnap.docs
            .map((snapshot) => {
              const data = snapshot.data() as BuildProject;
              return { ...data, id: snapshot.id, isCustom: true };
            })
            .sort((a, b) => a.index.localeCompare(b.index));
          setCloudProjects(loadedProjects);
        }
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.LIST, 'projects');
        } catch {
          // Leave built-in projects visible if offline or rules still propagating
        }
      }
    }

    void loadSharedArchive();
    return () => {
      active = false;
    };
  }, []);

  const allPhotos = useMemo(() => [...cloudPhotos, ...INITIAL_PHOTOS], [cloudPhotos]);
  const allProjects = useMemo(() => [...INITIAL_PROJECTS, ...cloudProjects], [cloudProjects]);

  const filteredPhotos = useMemo(() => {
    if (activeCategory === 'All') return allPhotos;
    return allPhotos.filter((photo) => photo.category === activeCategory);
  }, [allPhotos, activeCategory]);

  const activeLightboxPhoto =
    lightboxIndex !== null && filteredPhotos[lightboxIndex]
      ? filteredPhotos[lightboxIndex]
      : null;

  const handleOwnerSignIn = async () => {
    setSigningIn(true);
    setAuthMessage('');
    try {
      const user = await signInOwnerWithGoogle();
      if (!isOwnerUser(user)) {
        await signOutOwner();
        setAuthMessage('Only the site owner can edit entries.');
      }
    } catch (error) {
      const code =
        error && typeof error === 'object' && 'code' in error
          ? String(error.code)
          : '';
      if (code !== 'auth/popup-closed-by-user') {
        setAuthMessage('Sign-in was canceled or unavailable.');
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleOwnerSignOut = async () => {
    setAuthMessage('');
    setModalOpen(false);
    await signOutOwner();
  };

  const handleOpenAddModal = (tab: 'photo' | 'project') => {
    if (!isOwner) return;
    setModalInitialTab(tab);
    setModalOpen(true);
  };

  const handleAddPhoto = async (
    photo: Omit<PhotoFrame, 'authorId' | 'createdAt' | 'isPublic'>
  ) => {
    if (!isOwner || !currentUser) {
      throw new Error('Unauthorized');
    }
    const payload = {
      id: photo.id,
      title: photo.title,
      category: photo.category,
      location: photo.location,
      region: photo.region,
      date: photo.date,
      imageUrl: photo.imageUrl,
      alt: photo.alt,
      caption: photo.caption,
      exif: photo.exif,
      isPublic: true,
      authorId: currentUser.uid,
      createdAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'photos', photo.id), payload);
      setCloudPhotos((prev) => [
        { ...photo, isPublic: true, authorId: currentUser.uid, isCustom: true },
        ...prev,
      ]);
      setActiveCategory('All');
      const galleryEl = document.getElementById('gallery');
      galleryEl?.scrollIntoView({ behavior: 'smooth' });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `photos/${photo.id}`);
    }
  };

  const handleDeleteCustomPhoto = async (id: string) => {
    if (!isOwner) return;
    try {
      await deleteDoc(doc(db, 'photos', id));
      setCloudPhotos((prev) => prev.filter((item) => item.id !== id));
      setLightboxIndex(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `photos/${id}`);
    }
  };

  const handleAddProject = async (
    project: Omit<BuildProject, 'authorId' | 'createdAt' | 'isPublic'>
  ) => {
    if (!isOwner || !currentUser) {
      throw new Error('Unauthorized');
    }
    const payload = {
      id: project.id,
      index: project.index,
      title: project.title,
      category: project.category,
      status: project.status,
      date: project.date,
      hours: project.hours,
      weightDelta: project.weightDelta,
      summary: project.summary,
      notes: project.notes,
      parts: project.parts,
      isPublic: true,
      authorId: currentUser.uid,
      createdAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'projects', project.id), payload);
      setCloudProjects((prev) => [
        ...prev,
        { ...project, isPublic: true, authorId: currentUser.uid, isCustom: true },
      ]);
      setExpandedProjectId(project.id);
      const projectsEl = document.getElementById('projects');
      projectsEl?.scrollIntoView({ behavior: 'smooth' });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `projects/${project.id}`);
    }
  };

  const handleDeleteCustomProject = async (id: string) => {
    if (!isOwner) return;
    try {
      await deleteDoc(doc(db, 'projects', id));
      setCloudProjects((prev) => prev.filter((item) => item.id !== id));
      if (expandedProjectId === id) {
        setExpandedProjectId(INITIAL_PROJECTS[0].id);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `projects/${id}`);
    }
  };

  const handleJumpToLocation = (category: PhotoCategory) => {
    setActiveCategory(category);
    const galleryEl = document.getElementById('gallery');
    galleryEl?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#112236] text-[#F2F7FB] flex flex-col">
      {/* Top Bar: Clean wordmark, 4 links, and owner-only Add Entry action */}
      <header className="sticky top-0 z-40 bg-[#112236]/88 backdrop-blur-md border-b border-[#C4DCF4]/14">
        <div className="max-w-[1280px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-base sm:text-lg font-bold tracking-tight text-[#F2F7FB] whitespace-nowrap shrink-0"
          >
            CB1000R Journal
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#BDD0E2]"
          >
            <a
              href="#gallery"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Gallery
            </a>
            <a
              href="#projects"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Projects
            </a>
            <a
              href="#machine"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Machine
            </a>
            <a
              href="#locations"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Locations
            </a>
          </nav>

          <div className="flex items-center shrink-0 min-w-[100px] justify-end">
            {isOwner ? (
              <button
                type="button"
                onClick={() => handleOpenAddModal('photo')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#D63344] hover:bg-[#BE2737] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D63344]"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Add Entry
              </button>
            ) : (
              <a
                href="#gallery"
                className="text-xs font-medium text-[#BDD0E2] hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                View Gallery
              </a>
            )}
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Split Section */}
        <section className="max-w-[1280px] mx-auto px-5 sm:px-8 pt-10 sm:pt-14 lg:pt-16 pb-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-5 flex flex-col justify-center py-2">
              <p className="text-xs font-medium tracking-wide text-[#BDD0E2] mb-4">
                Honda CB1000R
                <span aria-hidden="true" className="mx-2 text-[#C4DCF4]/35">·</span>
                Photography &amp; Custom Builds
              </p>

              <h1
                className="font-display font-bold tracking-tight text-[#F2F7FB] leading-[1.05] mb-6"
                style={{ fontSize: 'clamp(2.35rem, 4.2vw, 3.85rem)', textWrap: 'balance' }}
              >
                Built for the road, framed after dusk.
              </h1>

              <p className="text-[15px] sm:text-base leading-relaxed text-[#BDD0E2] max-w-[50ch] mb-8">
                A personal riding archive dedicated to the 998 cc inline-four. Empty mountain
                passes, wet port viaducts, coastal cliffs, and the garage projects that shape
                the machine between seasons.
              </p>

              <div className="flex flex-wrap items-center gap-5">
                <a
                  href="#gallery"
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#D63344] hover:bg-[#BE2737] rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  Explore Gallery
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </a>
                <a
                  href="#projects"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-[#E2EEF8] hover:text-white underline underline-offset-4 decoration-[#C4DCF4]/35 hover:decoration-white transition-colors whitespace-nowrap shrink-0"
                >
                  View Build Projects
                </a>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="relative rounded-[28px] overflow-hidden bg-[#112236] h-[340px] sm:h-[440px] lg:h-full lg:min-h-[480px] photo-edge-blend">
                <SafeImage
                  src={HERO_IMAGE_URL}
                  alt="Matte black Honda CB1000R parked on wet asphalt under a concrete overpass at blue hour"
                  fallbackTitle="Honda CB1000R · Blue Hour"
                  className="w-full h-full object-cover object-center photo-feathered-mask-soft"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#112236] via-transparent to-[#112236]/30 pointer-events-none" />
                <div className="absolute inset-0 bg-gradient-to-r from-[#112236]/50 via-transparent to-[#112236]/25 pointer-events-none" />
                <div className="absolute bottom-0 inset-x-0 p-6 sm:p-7 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[#F2F7FB]">Blue Hour Under Concrete</p>
                    <p className="text-xs text-[#D3E3F1] mt-0.5">
                      Dockyard Overpass
                      <span aria-hidden="true" className="mx-1.5 text-[#C4DCF4]/50">·</span>
                      Port District
                    </p>
                  </div>
                  <p className="text-xs font-mono tabular-nums text-[#E2EEF8]">
                    28mm · f/2.0 · 1/60s · ISO 800
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Full-width 4-column key specs strip below hero split */}
          <div className="mt-10 pt-8 border-t border-[#C4DCF4]/14 grid grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-8">
            <div>
              <p className="font-mono tabular-nums text-2xl sm:text-3xl font-medium text-[#F2F7FB]">
                998 cc
              </p>
              <p className="text-xs text-[#BDD0E2] mt-1">Inline-four engine</p>
            </div>
            <div>
              <p className="font-mono tabular-nums text-2xl sm:text-3xl font-medium text-[#F2F7FB]">
                143 hp
              </p>
              <p className="text-xs text-[#BDD0E2] mt-1">Peak output @ 10,500 rpm</p>
            </div>
            <div>
              <p className="font-mono tabular-nums text-2xl sm:text-3xl font-medium text-[#F2F7FB]">
                104 Nm
              </p>
              <p className="text-xs text-[#BDD0E2] mt-1">Max torque @ 8,250 rpm</p>
            </div>
            <div>
              <p className="font-mono tabular-nums text-2xl sm:text-3xl font-medium text-[#F2F7FB]">
                {String(allPhotos.length).padStart(2, '0')} frames
              </p>
              <p className="text-xs text-[#BDD0E2] mt-1">
                {allProjects.length} documented build projects
              </p>
            </div>
          </div>
        </section>

        {/* Media-First Filterable Photography Gallery */}
        <section
          id="gallery"
          className="border-t border-[#C4DCF4]/12 max-w-[1280px] mx-auto px-5 sm:px-8 py-20 lg:py-24 scroll-mt-16"
        >
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
            <div>
              <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#F2F7FB]">
                Selected Frames
              </h2>
              <p className="text-sm text-[#BDD0E2] mt-2">
                Click any photograph to open the full viewer with location notes and camera settings.
              </p>
            </div>

            <div className="flex items-center gap-4 overflow-x-auto no-scrollbar pb-1">
              <div
                role="tablist"
                aria-label="Filter gallery by location"
                className="inline-flex items-center gap-1 p-1 bg-[#1B3350] rounded-lg"
              >
                {PHOTO_CATEGORIES.map((category) => {
                  const isActive = activeCategory === category;
                  return (
                    <button
                      key={category}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setActiveCategory(category)}
                      className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isActive
                          ? 'bg-[#D63344] text-white'
                          : 'text-[#BDD0E2] hover:text-white'
                      }`}
                    >
                      {category}
                    </button>
                  );
                })}
              </div>
              <span className="text-xs font-mono tabular-nums text-[#8FA9C2] whitespace-nowrap shrink-0 hidden sm:inline">
                {filteredPhotos.length} {filteredPhotos.length === 1 ? 'frame' : 'frames'}
              </span>
            </div>
          </div>

          {filteredPhotos.length === 0 ? (
            <div className="rounded-3xl bg-[#1B3350]/65 p-12 text-center">
              <p className="text-sm text-[#BDD0E2] mb-4">
                No frames in {activeCategory} yet.
              </p>
              {isOwner && (
                <button
                  type="button"
                  onClick={() => handleOpenAddModal('photo')}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#D63344] hover:bg-[#BE2737] rounded-lg transition-colors cursor-pointer"
                >
                  Add First Photo
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
              {filteredPhotos.map((photo, index) => {
                let colSpanClass = 'md:col-span-6';
                if (activeCategory === 'All' && index < 6 && cloudPhotos.length === 0) {
                  const rowPatterns = [
                    'md:col-span-7',
                    'md:col-span-5',
                    'md:col-span-5',
                    'md:col-span-7',
                    'md:col-span-7',
                    'md:col-span-5',
                  ];
                  colSpanClass = rowPatterns[index];
                } else if (activeCategory === 'All' && index >= cloudPhotos.length && index < cloudPhotos.length + 6) {
                  const rowPatterns = [
                    'md:col-span-7',
                    'md:col-span-5',
                    'md:col-span-5',
                    'md:col-span-7',
                    'md:col-span-7',
                    'md:col-span-5',
                  ];
                  colSpanClass = rowPatterns[index - cloudPhotos.length];
                }
                const isEngineDetail = photo.id === 'engine-study';
                return (
                  <button
                    key={photo.id}
                    type="button"
                    onClick={() => setLightboxIndex(index)}
                    className={`group relative text-left rounded-[28px] overflow-hidden bg-[#112236] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D63344] h-[300px] sm:h-[360px] lg:h-[400px] photo-edge-blend ${colSpanClass}`}
                  >
                    <SafeImage
                      src={photo.imageUrl}
                      alt={photo.alt}
                      fallbackTitle={photo.title}
                      className={`w-full h-full object-cover photo-feathered-mask transition-transform duration-300 ease-out group-hover:scale-[1.03] ${
                        isEngineDetail ? 'object-[center_42%]' : 'object-center'
                      }`}
                    />
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        background:
                          'radial-gradient(ellipse 92% 88% at 50% 48%, transparent 50%, rgba(17, 34, 54, 0.78) 100%)',
                      }}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#112236]/92 via-[#112236]/18 to-transparent pointer-events-none" />
                    <div className="absolute bottom-0 inset-x-0 p-6 flex items-end justify-between gap-4">
                      <div className="min-w-0">
                        <h3 className="text-base sm:text-lg font-semibold text-[#F2F7FB] tracking-tight truncate">
                          {photo.title}
                        </h3>
                        <p className="text-xs text-[#D3E3F1] mt-1 truncate">
                          {photo.location}
                          <span aria-hidden="true" className="mx-1.5 text-[#C4DCF4]/50">·</span>
                          {photo.date}
                          <span aria-hidden="true" className="mx-1.5 text-[#C4DCF4]/50">·</span>
                          <span className="font-mono tabular-nums">{photo.exif.lens}</span>
                        </p>
                      </div>
                      <ArrowUpRight
                        className="w-4 h-4 text-[#E2EEF8]/80 group-hover:text-white group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform shrink-0"
                        aria-hidden="true"
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Custom Build & Modification Projects */}
        <section
          id="projects"
          className="border-t border-[#C4DCF4]/14 bg-[#162B44] scroll-mt-16"
        >
          <div className="max-w-[1280px] mx-auto px-5 sm:px-8 py-20 lg:py-24">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-5 mb-12">
              <div>
                <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#F2F7FB]">
                  Build &amp; Mod Projects
                </h2>
                <p className="text-sm text-[#BDD0E2] mt-2 max-w-[58ch]">
                  Garage work completed around riding seasons—focused on clean lines,
                  weight reduction, and responsive backroad damping.
                </p>
              </div>
              {isOwner && (
                <button
                  type="button"
                  onClick={() => handleOpenAddModal('project')}
                  className="self-start sm:self-auto px-4 py-2 text-xs font-medium text-[#F2F7FB] bg-[#203B5C] hover:bg-[#2A4B72] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Log Project
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
              {/* Macro Engine & Exhaust Detail Anchor */}
              <div className="lg:col-span-5 lg:sticky lg:top-24">
                <div className="relative rounded-[28px] overflow-hidden bg-[#162B44] aspect-[3/4] max-h-[580px] w-full photo-edge-blend-alt">
                  <SafeImage
                    src={ENGINE_DETAIL_IMAGE_URL}
                    alt="Close-up of Honda CB1000R brushed aluminum radiator shroud, inline-four engine, heat-blued titanium headers, and single-sided swingarm"
                    fallbackTitle="CB1000R Engine Detail"
                    className="w-full h-full object-cover object-center photo-feathered-mask-soft"
                  />
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background:
                        'radial-gradient(ellipse 92% 88% at 50% 48%, transparent 48%, rgba(22, 43, 68, 0.85) 100%)',
                    }}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#162B44] via-transparent to-transparent pointer-events-none" />
                  <div className="absolute bottom-0 inset-x-0 p-6">
                    <p className="text-sm font-semibold text-[#F2F7FB]">
                      Heat-Blued Titanium &amp; Pro-Arm Study
                    </p>
                    <p className="text-xs text-[#D3E3F1] mt-1 font-mono tabular-nums">
                      -5.0 kg cumulative reduction · 16.0 garage hrs
                    </p>
                  </div>
                </div>
              </div>

              {/* Expandable Project Ledger */}
              <div className="lg:col-span-7 divide-y divide-[#C4DCF4]/14 border-y border-[#C4DCF4]/14">
                {allProjects.map((project) => {
                  const isOpen = expandedProjectId === project.id;
                  return (
                    <div key={project.id} className="py-5 sm:py-6">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedProjectId(isOpen ? '' : project.id)
                        }
                        aria-expanded={isOpen}
                        className="w-full flex items-start justify-between gap-4 text-left cursor-pointer group"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#BDD0E2] mb-1.5">
                            <span className="font-mono tabular-nums text-[#F2F7FB]">
                              {project.index}.
                            </span>
                            <span>{project.category}</span>
                            <span aria-hidden="true">·</span>
                            <span>{project.status}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">{project.date}</span>
                          </div>
                          <h3 className="text-lg sm:text-xl font-semibold text-[#F2F7FB] group-hover:text-[#F6808B] transition-colors tracking-tight">
                            {project.title}
                          </h3>
                          <p className="text-sm text-[#BDD0E2] mt-1.5 leading-relaxed">
                            {project.summary}
                          </p>
                        </div>
                        <ChevronDown
                          className={`w-5 h-5 text-[#8FA9C2] shrink-0 mt-1 transition-transform duration-200 ${
                            isOpen ? 'rotate-180 text-[#F2F7FB]' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </button>

                      {isOpen && (
                        <div className="mt-5 pt-5 border-t border-[#C4DCF4]/12 space-y-5">
                          <p className="text-sm leading-relaxed text-[#D3E3F1]">
                            {project.notes}
                          </p>

                          <div className="flex flex-wrap gap-x-8 gap-y-3 text-xs">
                            <div>
                              <span className="text-[#8FA9C2] block mb-0.5">Bench Time</span>
                              <span className="font-mono tabular-nums text-[#F2F7FB]">
                                {project.hours}
                              </span>
                            </div>
                            <div>
                              <span className="text-[#8FA9C2] block mb-0.5">Weight Delta</span>
                              <span className="font-mono tabular-nums text-[#F2F7FB]">
                                {project.weightDelta}
                              </span>
                            </div>
                            <div>
                              <span className="text-[#8FA9C2] block mb-0.5">Status</span>
                              <span className="text-[#F2F7FB]">{project.status}</span>
                            </div>
                          </div>

                          <div>
                            <p className="text-xs text-[#8FA9C2] mb-2">Parts &amp; Steps</p>
                            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-sm text-[#D3E3F1]">
                              {project.parts.map((part) => (
                                <li key={part} className="flex items-start gap-2">
                                  <span
                                    aria-hidden="true"
                                    className="text-[#D63344] mt-0.5 select-none"
                                  >
                                    —
                                  </span>
                                  <span>{part}</span>
                                </li>
                              ))}
                            </ul>
                          </div>

                          {isOwner && project.isCustom && (
                            <div className="pt-2">
                              <button
                                type="button"
                                onClick={() => void handleDeleteCustomProject(project.id)}
                                className="inline-flex items-center gap-1.5 text-xs text-[#FCA5A5] hover:text-red-200 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                Remove custom project
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Machine & Camera Specs */}
        <section id="machine" className="max-w-[1280px] mx-auto px-5 sm:px-8 py-20 lg:py-24 scroll-mt-16">
          <div className="mb-12">
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#F2F7FB]">
              Machine &amp; Camera Kit
            </h2>
            <p className="text-sm text-[#BDD0E2] mt-2">
              Everything fitted to the bike and packed into a compact tank bag for day rides.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16">
            <div>
              <h3 className="text-base font-semibold text-[#F2F7FB] pb-4 border-b border-[#C4DCF4]/20">
                Honda CB1000R Setup
              </h3>
              <dl className="divide-y divide-[#C4DCF4]/12">
                {BIKE_SPECS.map((spec) => (
                  <div
                    key={spec.label}
                    className="py-3.5 flex items-baseline justify-between gap-6 text-sm"
                  >
                    <dt className="text-[#BDD0E2] shrink-0">{spec.label}</dt>
                    <dd className="text-right text-[#F2F7FB] font-mono text-xs sm:text-[13px] tabular-nums">
                      {spec.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            <div>
              <h3 className="text-base font-semibold text-[#F2F7FB] pb-4 border-b border-[#C4DCF4]/20">
                Field Photography Kit
              </h3>
              <dl className="divide-y divide-[#C4DCF4]/12">
                {CAMERA_SPECS.map((spec) => (
                  <div
                    key={spec.label}
                    className="py-3.5 flex items-baseline justify-between gap-6 text-sm"
                  >
                    <dt className="text-[#BDD0E2] shrink-0">{spec.label}</dt>
                    <dd className="text-right text-[#F2F7FB] font-mono text-xs sm:text-[13px] tabular-nums">
                      {spec.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </section>

        {/* Favorite Riding Locations */}
        <section
          id="locations"
          className="border-t border-[#C4DCF4]/14 bg-[#162B44] scroll-mt-16"
        >
          <div className="max-w-[1280px] mx-auto px-5 sm:px-8 py-20 lg:py-24">
            <div className="mb-12">
              <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#F2F7FB]">
                Favorite Locations
              </h2>
              <p className="text-sm text-[#BDD0E2] mt-2">
                Select a route to filter the gallery directly to photographs shot there.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-2 border-t border-[#C4DCF4]/14">
              {RIDING_ROUTES.map((route) => (
                <button
                  key={route.id}
                  type="button"
                  onClick={() => handleJumpToLocation(route.filterCategory)}
                  className="group text-left py-7 border-b border-[#C4DCF4]/14 flex flex-col justify-between gap-4 cursor-pointer"
                >
                  <div>
                    <div className="flex items-center justify-between gap-4 mb-2">
                      <span className="text-xs text-[#BDD0E2] font-mono tabular-nums">
                        {route.index}. {route.region}
                      </span>
                      <ArrowUpRight
                        className="w-4 h-4 text-[#8FA9C2] group-hover:text-[#D63344] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform"
                        aria-hidden="true"
                      />
                    </div>
                    <h3 className="text-xl font-semibold text-[#F2F7FB] group-hover:text-[#F6808B] transition-colors tracking-tight">
                      {route.name}
                    </h3>
                    <p className="text-sm text-[#BDD0E2] mt-2 leading-relaxed">
                      {route.description}
                    </p>
                  </div>

                  <p className="text-xs text-[#8FA9C2] font-mono tabular-nums">
                    {route.distance}
                    <span aria-hidden="true" className="mx-2 text-[#C4DCF4]/30">·</span>
                    Best light {route.bestLight}
                    <span aria-hidden="true" className="mx-2 text-[#C4DCF4]/30">·</span>
                    <span className="font-sans">{route.surface}</span>
                  </p>
                </button>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Editorial Footer with discreet Owner Sign-In */}
      <footer className="border-t border-[#C4DCF4]/14 bg-[#112236]">
        <div className="max-w-[1280px] mx-auto px-5 sm:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#8FA9C2]">
          <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-3">
            <p className="text-[#BDD0E2] font-medium">
              CB1000R Journal
              <span aria-hidden="true" className="mx-2 text-[#C4DCF4]/30">·</span>
              Personal Motorcycle Photography &amp; Build Log
            </p>
            {authMessage && (
              <span className="text-[#FCA5A5]">{authMessage}</span>
            )}
          </div>
          <div className="flex items-center gap-6">
            <a href="#gallery" className="hover:text-[#F2F7FB] transition-colors">
              Gallery
            </a>
            <a href="#projects" className="hover:text-[#F2F7FB] transition-colors">
              Projects
            </a>
            <a href="#machine" className="hover:text-[#F2F7FB] transition-colors">
              Machine
            </a>
            <a href="#locations" className="hover:text-[#F2F7FB] transition-colors">
              Locations
            </a>
            {authReady && (
              isOwner ? (
                <button
                  type="button"
                  onClick={() => void handleOwnerSignOut()}
                  className="text-[#BDD0E2] hover:text-white transition-colors cursor-pointer"
                >
                  Sign Out
                </button>
              ) : (
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={() => void handleOwnerSignIn()}
                  className="text-[#8FA9C2] hover:text-[#F2F7FB] transition-colors cursor-pointer disabled:opacity-50"
                >
                  {signingIn ? 'Signing In...' : 'Owner Sign In'}
                </button>
              )
            )}
          </div>
        </div>
      </footer>

      <LightboxModal
        photo={activeLightboxPhoto}
        photos={filteredPhotos}
        currentIndex={lightboxIndex ?? 0}
        onClose={() => setLightboxIndex(null)}
        onSelectIndex={(index) => setLightboxIndex(index)}
        onPrev={() =>
          setLightboxIndex((prev) =>
            prev === null ? null : (prev - 1 + filteredPhotos.length) % filteredPhotos.length
          )
        }
        onNext={() =>
          setLightboxIndex((prev) =>
            prev === null ? null : (prev + 1) % filteredPhotos.length
          )
        }
        onDeleteCustom={isOwner ? (id) => void handleDeleteCustomPhoto(id) : undefined}
      />

      {isOwner && (
        <AddEntryModal
          isOpen={modalOpen}
          initialTab={modalInitialTab}
          onClose={() => setModalOpen(false)}
          onAddPhoto={handleAddPhoto}
          onAddProject={handleAddProject}
          nextProjectIndex={allProjects.length + 1}
        />
      )}
    </div>
  );
}
