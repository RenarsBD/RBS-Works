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
  updateDoc,
  where,
} from 'firebase/firestore';
import { ArrowRight, ArrowUpRight, ChevronDown, Pencil, Plus, Trash2, X } from 'lucide-react';
import {
  BIKE_SPECS,
  CAMERA_SPECS,
  ENGINE_DETAIL_IMAGE_URL,
  HERO_IMAGE_URL,
  INITIAL_PHOTOS,
  INITIAL_PROJECTS,
  PHOTO_CATEGORIES,
} from './data/archive';
import type { BuildProject, FrameCategory, PhotoCategory, PhotoFrame } from './types';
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
import { GalaxyBackground } from './components/GalaxyBackground';

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authMessage, setAuthMessage] = useState('');
  const [signingIn, setSigningIn] = useState(false);

  const [cloudPhotos, setCloudPhotos] = useState<PhotoFrame[]>([]);
  const [cloudProjects, setCloudProjects] = useState<BuildProject[]>([]);
  const [cloudCategories, setCloudCategories] = useState<FrameCategory[]>([]);
  const [activeCategory, setActiveCategory] = useState<'All' | PhotoCategory>('All');
  const [categoryEditorOpen, setCategoryEditorOpen] = useState(false);
  const [newCategoryInput, setNewCategoryInput] = useState('');
  const [categoryError, setCategoryError] = useState('');
  const [savingCategory, setSavingCategory] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [expandedProjectId, setExpandedProjectId] = useState<string>(INITIAL_PROJECTS[0].id);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalInitialTab, setModalInitialTab] = useState<'photo' | 'project'>('photo');
  const [editingProject, setEditingProject] = useState<BuildProject | null>(null);
  const [editingPhoto, setEditingPhoto] = useState<PhotoFrame | null>(null);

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

      try {
        const categoriesQuery = query(
          collection(db, 'categories'),
          where('isPublic', '==', true),
          limit(100)
        );
        const categoriesSnap = await getDocs(categoriesQuery);
        if (active) {
          const loadedCategories: FrameCategory[] = categoriesSnap.docs
            .map((snapshot) => {
              const data = snapshot.data() as FrameCategory;
              return { ...data, id: snapshot.id, isCustom: true };
            })
            .sort((a, b) => a.name.localeCompare(b.name));
          setCloudCategories(loadedCategories);
        }
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.LIST, 'categories');
        } catch {
          // Keep default categories visible if offline or rules still propagating
        }
      }
    }

    void loadSharedArchive();
    return () => {
      active = false;
    };
  }, []);

  const allPhotos = useMemo(() => {
    const cloudMap = new Map(cloudPhotos.map((photo) => [photo.id, photo]));
    const initialIds = new Set(INITIAL_PHOTOS.map((photo) => photo.id));
    const extraCloud = cloudPhotos
      .filter((photo) => !initialIds.has(photo.id))
      .sort((a, b) => b.id.localeCompare(a.id));
    const mergedInitial = INITIAL_PHOTOS.map((photo) => cloudMap.get(photo.id) ?? photo);
    return [...extraCloud, ...mergedInitial];
  }, [cloudPhotos]);
  const availableCategories = useMemo(() => {
    const base = PHOTO_CATEGORIES.filter((c) => c !== 'All') as string[];
    const seen = new Set(base.map((c) => c.toLowerCase()));
    const extras: string[] = [];
    for (const cat of cloudCategories) {
      const trimmed = cat.name.trim();
      if (trimmed && !seen.has(trimmed.toLowerCase())) {
        seen.add(trimmed.toLowerCase());
        extras.push(trimmed);
      }
    }
    return [...base, ...extras];
  }, [cloudCategories]);

  const filterCategories = useMemo(
    () => ['All', ...availableCategories],
    [availableCategories]
  );

  const allProjects = useMemo(() => {
    const cloudMap = new Map(cloudProjects.map((project) => [project.id, project]));
    const initialIds = new Set(INITIAL_PROJECTS.map((project) => project.id));
    const mergedInitial = INITIAL_PROJECTS.map((project) => cloudMap.get(project.id) ?? project);
    const extraCloud = cloudProjects
      .filter((project) => !initialIds.has(project.id))
      .sort((a, b) => a.index.localeCompare(b.index));
    return [...mergedInitial, ...extraCloud];
  }, [cloudProjects]);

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
      console.error('Owner sign-in failed:', code, error);
      if (code === 'auth/popup-closed-by-user') {
        return;
      }
      if (code === 'auth/unauthorized-domain') {
        setAuthMessage(
          `Domain "${window.location.hostname}" is not authorized in Firebase Authentication.`
        );
      } else if (code === 'auth/popup-blocked') {
        setAuthMessage('Sign-in popup was blocked by your browser. Please allow popups and try again.');
      } else if (code === 'auth/network-request-failed') {
        setAuthMessage('Network error during sign-in. Please check your connection and try again.');
      } else {
        setAuthMessage(
          code
            ? `Sign-in failed (${code}).`
            : 'Sign-in was canceled or unavailable.'
        );
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleOwnerSignOut = async () => {
    setAuthMessage('');
    setEditingProject(null);
    setEditingPhoto(null);
    setCategoryEditorOpen(false);
    setModalOpen(false);
    await signOutOwner();
  };

  const handleAddCategory = async (rawName: string): Promise<string> => {
    if (!isOwner || !currentUser) {
      throw new Error('Unauthorized');
    }
    const name = rawName.trim().slice(0, 32);
    if (!name) {
      throw new Error('Category name is required.');
    }
    const existing = filterCategories.find(
      (cat) => cat.toLowerCase() === name.toLowerCase()
    );
    if (existing) {
      return existing;
    }

    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40);
    const id = `cat_${Date.now()}${slug ? `_${slug}` : ''}`;
    const payload = {
      id,
      name,
      isPublic: true,
      authorId: currentUser.uid,
      createdAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'categories', id), payload);
      setCloudCategories((prev) =>
        [...prev, { id, name, isPublic: true, authorId: currentUser.uid, isCustom: true }].sort(
          (a, b) => a.name.localeCompare(b.name)
        )
      );
      return name;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `categories/${id}`);
    }
  };

  const handleDeleteCategory = async (category: FrameCategory) => {
    if (!isOwner) return;
    try {
      await deleteDoc(doc(db, 'categories', category.id));
      setCloudCategories((prev) => prev.filter((item) => item.id !== category.id));
      if (activeCategory.toLowerCase() === category.name.toLowerCase()) {
        setActiveCategory('All');
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `categories/${category.id}`);
    }
  };

  const handleOpenAddModal = (tab: 'photo' | 'project') => {
    if (!isOwner) return;
    setEditingProject(null);
    setEditingPhoto(null);
    setModalInitialTab(tab);
    setModalOpen(true);
  };

  const handleOpenEditProject = (project: BuildProject) => {
    if (!isOwner) return;
    setEditingPhoto(null);
    setEditingProject(project);
    setModalInitialTab('project');
    setModalOpen(true);
  };

  const handleOpenEditPhoto = (photo: PhotoFrame) => {
    if (!isOwner) return;
    setLightboxIndex(null);
    setEditingProject(null);
    setEditingPhoto(photo);
    setModalInitialTab('photo');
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
      ...(photo.coordinates ? { coordinates: photo.coordinates } : {}),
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

  const handleUpdatePhoto = async (
    photo: Omit<PhotoFrame, 'authorId' | 'createdAt' | 'isPublic'>
  ) => {
    if (!isOwner || !currentUser) {
      throw new Error('Unauthorized');
    }
    const existingCloud = cloudPhotos.find((item) => item.id === photo.id);
    if (existingCloud) {
      const updates: Record<string, unknown> = {
        title: photo.title,
        category: photo.category,
        location: photo.location,
        region: photo.region,
        date: photo.date,
        imageUrl: photo.imageUrl,
        alt: photo.alt,
        caption: photo.caption,
        exif: photo.exif,
        coordinates: photo.coordinates ?? '',
      };
      try {
        await updateDoc(doc(db, 'photos', photo.id), updates);
        setCloudPhotos((prev) =>
          prev.map((item) =>
            item.id === photo.id
              ? {
                  ...item,
                  ...photo,
                  coordinates: photo.coordinates ?? '',
                  isCustom: true,
                }
              : item
          )
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `photos/${photo.id}`);
      }
      return;
    }

    // Persist edited built-in photo as a Firestore override using the same ID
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
      ...(photo.coordinates ? { coordinates: photo.coordinates } : {}),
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

  const handleUpdateProject = async (
    project: Omit<BuildProject, 'authorId' | 'createdAt' | 'isPublic'>
  ) => {
    if (!isOwner || !currentUser) {
      throw new Error('Unauthorized');
    }
    const existingCloud = cloudProjects.find((item) => item.id === project.id);
    if (existingCloud) {
      const updates = {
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
      };
      try {
        await updateDoc(doc(db, 'projects', project.id), updates);
        setCloudProjects((prev) =>
          prev.map((item) =>
            item.id === project.id ? { ...item, ...updates, isCustom: true } : item
          )
        );
        setExpandedProjectId(project.id);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `projects/${project.id}`);
      }
      return;
    }

    // Persist edited built-in project as a Firestore override using the same ID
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

  return (
    <div className="min-h-screen bg-[#0A252C] text-[#EEF7F8] flex flex-col relative">
      {/* Moving constellation galaxy star map */}
      <GalaxyBackground />

      {/* Top Bar: Clean navigation and owner-only Add Entry action (no title wordmark) */}
      <header className="sticky top-0 z-40 bg-[#0A252C]/78 backdrop-blur-md border-b border-[#A2E0E8]/14">
        <div className="max-w-[1280px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
          <nav
            aria-label="Primary navigation"
            className="flex items-center gap-7 text-sm font-medium text-[#B4D3D8]"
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
          </nav>

          <div className="flex items-center shrink-0 justify-end">
            {isOwner ? (
              <button
                type="button"
                onClick={() => handleOpenAddModal('photo')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#D93848] hover:bg-[#C02B3A] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D93848]"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Add Entry
              </button>
            ) : (
              <a
                href="#gallery"
                className="text-xs font-medium text-[#B4D3D8] hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                View Gallery
              </a>
            )}
          </div>
        </div>
      </header>

      <main id="top" className="flex-1 relative z-10">
        {/* Hero Split Section */}
        <section className="max-w-[1280px] mx-auto px-5 sm:px-8 pt-10 sm:pt-14 lg:pt-16 pb-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-5 flex flex-col justify-center py-2">
              <p className="text-xs font-medium tracking-wide text-[#B4D3D8] mb-4">
                Honda CB1000R
                <span aria-hidden="true" className="mx-2 text-[#A2E0E8]/35">·</span>
                Photography &amp; Custom Builds
              </p>

              <h1
                className="font-display font-bold tracking-tight text-[#EEF7F8] leading-[1.05] mb-6"
                style={{ fontSize: 'clamp(2.35rem, 4.2vw, 3.85rem)', textWrap: 'balance' }}
              >
                Built for the road, framed after dusk.
              </h1>

              <p className="text-[15px] sm:text-base leading-relaxed text-[#B4D3D8] max-w-[50ch] mb-8">
                A personal riding archive dedicated to the 998 cc inline-four. Empty mountain
                passes, wet port viaducts, coastal cliffs, and the garage projects that shape
                the machine between seasons.
              </p>

              <div className="flex flex-wrap items-center gap-5">
                <a
                  href="#gallery"
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#D93848] hover:bg-[#C02B3A] rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  Explore Gallery
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </a>
                <a
                  href="#projects"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-[#D9EEF0] hover:text-white underline underline-offset-4 decoration-[#A2E0E8]/35 hover:decoration-white transition-colors whitespace-nowrap shrink-0"
                >
                  View Build Projects
                </a>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="relative rounded-[28px] overflow-hidden bg-[#0A252C] h-[340px] sm:h-[440px] lg:h-full lg:min-h-[480px] photo-edge-blend">
                <SafeImage
                  src={HERO_IMAGE_URL}
                  alt="Matte black Honda CB1000R parked on wet asphalt under a concrete overpass at blue hour"
                  fallbackTitle="Honda CB1000R · Blue Hour"
                  className="w-full h-full object-cover object-center photo-feathered-mask-soft"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0A252C] via-transparent to-[#0A252C]/30 pointer-events-none" />
                <div className="absolute inset-0 bg-gradient-to-r from-[#0A252C]/50 via-transparent to-[#0A252C]/25 pointer-events-none" />
                <div className="absolute bottom-0 inset-x-0 p-6 sm:p-7 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[#EEF7F8]">Blue Hour Under Concrete</p>
                    <p className="text-xs text-[#CCE4E8] mt-0.5">
                      Dockyard Overpass
                      <span aria-hidden="true" className="mx-1.5 text-[#A2E0E8]/50">·</span>
                      Port District
                    </p>
                  </div>
                  <p className="text-xs font-mono tabular-nums text-[#D9EEF0]">
                    28mm · f/2.0 · 1/60s · ISO 800
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Full-width 4-column key specs strip below hero split */}
          <div className="mt-10 pt-8 border-t border-[#A2E0E8]/14 grid grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-8">
            <div>
              <p className="font-mono tabular-nums text-2xl sm:text-3xl font-medium text-[#EEF7F8]">
                998 cc
              </p>
              <p className="text-xs text-[#B4D3D8] mt-1">Inline-four engine</p>
            </div>
            <div>
              <p className="font-mono tabular-nums text-2xl sm:text-3xl font-medium text-[#EEF7F8]">
                143 hp
              </p>
              <p className="text-xs text-[#B4D3D8] mt-1">Peak output @ 10,500 rpm</p>
            </div>
            <div>
              <p className="font-mono tabular-nums text-2xl sm:text-3xl font-medium text-[#EEF7F8]">
                104 Nm
              </p>
              <p className="text-xs text-[#B4D3D8] mt-1">Max torque @ 8,250 rpm</p>
            </div>
            <div>
              <p className="font-mono tabular-nums text-2xl sm:text-3xl font-medium text-[#EEF7F8]">
                {String(allPhotos.length).padStart(2, '0')} frames
              </p>
              <p className="text-xs text-[#B4D3D8] mt-1">
                {allProjects.length} documented build projects
              </p>
            </div>
          </div>
        </section>

        {/* Media-First Filterable Photography Gallery */}
        <section
          id="gallery"
          className="border-t border-[#A2E0E8]/12 max-w-[1280px] mx-auto px-5 sm:px-8 py-20 lg:py-24 scroll-mt-16"
        >
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
            <div>
              <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#EEF7F8]">
                Selected Frames
              </h2>
              <p className="text-sm text-[#B4D3D8] mt-2">
                Click any photograph to open the full viewer with location notes and camera settings.
              </p>
            </div>

            <div className="flex items-center gap-3 overflow-x-auto no-scrollbar pb-1">
              <div
                role="tablist"
                aria-label="Filter gallery by location"
                className="inline-flex items-center gap-1 p-1 bg-[#123B45] rounded-lg"
              >
                {filterCategories.map((category) => {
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
                          ? 'bg-[#D93848] text-white'
                          : 'text-[#B4D3D8] hover:text-white'
                      }`}
                    >
                      {category}
                    </button>
                  );
                })}
              </div>
              {isOwner && (
                <button
                  type="button"
                  onClick={() => {
                    setCategoryEditorOpen((prev) => !prev);
                    setCategoryError('');
                    setNewCategoryInput('');
                  }}
                  aria-expanded={categoryEditorOpen}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#EEF7F8] bg-[#174752] hover:bg-[#1E5966] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  Category
                </button>
              )}
              <span className="text-xs font-mono tabular-nums text-[#83AEB5] whitespace-nowrap shrink-0 hidden sm:inline">
                {filteredPhotos.length} {filteredPhotos.length === 1 ? 'frame' : 'frames'}
              </span>
            </div>
          </div>

          {isOwner && categoryEditorOpen && (
            <div className="mb-8 p-4 rounded-xl bg-[#0E3038]/85 border border-[#A2E0E8]/15 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const trimmed = newCategoryInput.trim().slice(0, 32);
                    if (!trimmed) {
                      setCategoryError('Enter a category name.');
                      return;
                    }
                    setSavingCategory(true);
                    setCategoryError('');
                    void handleAddCategory(trimmed)
                      .then((saved) => {
                        setNewCategoryInput('');
                        setActiveCategory(saved);
                      })
                      .catch(() => {
                        setCategoryError('Could not save category. Verify you are signed in as the owner.');
                      })
                      .finally(() => setSavingCategory(false));
                  }}
                  className="flex flex-1 items-center gap-2 max-w-md"
                >
                  <input
                    type="text"
                    maxLength={32}
                    value={newCategoryInput}
                    onChange={(e) => setNewCategoryInput(e.target.value)}
                    placeholder="New frame category (e.g. Trackday)"
                    className="w-full bg-[#123B45] border border-[#A2E0E8]/15 rounded-lg px-3.5 py-2 text-xs text-[#EEF7F8] placeholder-[#83AEB5] focus:outline-none focus:border-[#D93848] transition-colors"
                  />
                  <button
                    type="submit"
                    disabled={savingCategory}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#D93848] hover:bg-[#C02B3A] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    {savingCategory ? 'Adding...' : 'Add Category'}
                  </button>
                </form>
                <button
                  type="button"
                  onClick={() => setCategoryEditorOpen(false)}
                  aria-label="Close category manager"
                  className="self-end sm:self-auto sm:ml-auto p-1.5 text-[#83AEB5] hover:text-white rounded-lg hover:bg-[#174752] transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
              {categoryError && (
                <p className="text-xs text-red-200">{categoryError}</p>
              )}
              {cloudCategories.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#A2E0E8]/10">
                  <span className="text-[11px] text-[#83AEB5] mr-1">Custom:</span>
                  {cloudCategories.map((cat) => (
                    <span
                      key={cat.id}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs text-[#EEF7F8] bg-[#123B45] rounded-md border border-[#A2E0E8]/12"
                    >
                      {cat.name}
                      <button
                        type="button"
                        onClick={() => void handleDeleteCategory(cat)}
                        aria-label={`Remove category ${cat.name}`}
                        className="text-[#83AEB5] hover:text-[#FCA5A5] transition-colors cursor-pointer"
                      >
                        <X className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {filteredPhotos.length === 0 ? (
            <div className="rounded-3xl bg-[#123B45]/65 p-12 text-center">
              <p className="text-sm text-[#B4D3D8] mb-4">
                No frames in {activeCategory} yet.
              </p>
              {isOwner && (
                <button
                  type="button"
                  onClick={() => handleOpenAddModal('photo')}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#D93848] hover:bg-[#C02B3A] rounded-lg transition-colors cursor-pointer"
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
                } else if (
                  activeCategory === 'All' &&
                  index >= cloudPhotos.length &&
                  index < cloudPhotos.length + 6
                ) {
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
                    className={`group relative text-left rounded-[28px] overflow-hidden bg-[#0A252C] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D93848] h-[300px] sm:h-[360px] lg:h-[400px] photo-edge-blend ${colSpanClass}`}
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
                          'radial-gradient(ellipse 92% 88% at 50% 48%, transparent 50%, rgba(10, 37, 44, 0.78) 100%)',
                      }}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0A252C]/92 via-[#0A252C]/18 to-transparent pointer-events-none" />
                    <div className="absolute bottom-0 inset-x-0 p-6 flex items-end justify-between gap-4">
                      <div className="min-w-0">
                        <h3 className="text-base sm:text-lg font-semibold text-[#EEF7F8] tracking-tight truncate">
                          {photo.title}
                        </h3>
                        <p className="text-xs text-[#CCE4E8] mt-1 truncate">
                          {photo.location}
                          <span aria-hidden="true" className="mx-1.5 text-[#A2E0E8]/50">·</span>
                          {photo.date}
                          <span aria-hidden="true" className="mx-1.5 text-[#A2E0E8]/50">·</span>
                          <span className="font-mono tabular-nums">{photo.exif.lens}</span>
                        </p>
                      </div>
                      <ArrowUpRight
                        className="w-4 h-4 text-[#D9EEF0]/80 group-hover:text-white group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform shrink-0"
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
          className="border-t border-[#A2E0E8]/14 bg-[#0E3038]/68 backdrop-blur-[1px] scroll-mt-16"
        >
          <div className="max-w-[1280px] mx-auto px-5 sm:px-8 py-20 lg:py-24">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-5 mb-12">
              <div>
                <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#EEF7F8]">
                  Build &amp; Mod Projects
                </h2>
                <p className="text-sm text-[#B4D3D8] mt-2 max-w-[58ch]">
                  Garage work completed around riding seasons—focused on clean lines,
                  weight reduction, and responsive backroad damping.
                </p>
              </div>
              {isOwner && (
                <button
                  type="button"
                  onClick={() => handleOpenAddModal('project')}
                  className="self-start sm:self-auto px-4 py-2 text-xs font-medium text-[#EEF7F8] bg-[#174752] hover:bg-[#1E5966] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Log Project
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
              {/* Macro Engine & Exhaust Detail Anchor */}
              <div className="lg:col-span-5 lg:sticky lg:top-24">
                <div className="relative rounded-[28px] overflow-hidden bg-[#0E3038] aspect-[3/4] max-h-[580px] w-full photo-edge-blend-alt">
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
                        'radial-gradient(ellipse 92% 88% at 50% 48%, transparent 48%, rgba(14, 48, 56, 0.85) 100%)',
                    }}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0E3038] via-transparent to-transparent pointer-events-none" />
                  <div className="absolute bottom-0 inset-x-0 p-6">
                    <p className="text-sm font-semibold text-[#EEF7F8]">
                      Heat-Blued Titanium &amp; Pro-Arm Study
                    </p>
                    <p className="text-xs text-[#CCE4E8] mt-1 font-mono tabular-nums">
                      -5.0 kg cumulative reduction · 16.0 garage hrs
                    </p>
                  </div>
                </div>
              </div>

              {/* Expandable Project Ledger */}
              <div className="lg:col-span-7 divide-y divide-[#A2E0E8]/14 border-y border-[#A2E0E8]/14">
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
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#B4D3D8] mb-1.5">
                            <span className="font-mono tabular-nums text-[#EEF7F8]">
                              {project.index}.
                            </span>
                            <span>{project.category}</span>
                            <span aria-hidden="true">·</span>
                            <span>{project.status}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">{project.date}</span>
                          </div>
                          <h3 className="text-lg sm:text-xl font-semibold text-[#EEF7F8] group-hover:text-[#F48791] transition-colors tracking-tight">
                            {project.title}
                          </h3>
                          <p className="text-sm text-[#B4D3D8] mt-1.5 leading-relaxed">
                            {project.summary}
                          </p>
                        </div>
                        <ChevronDown
                          className={`w-5 h-5 text-[#83AEB5] shrink-0 mt-1 transition-transform duration-200 ${
                            isOpen ? 'rotate-180 text-[#EEF7F8]' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </button>

                      {isOpen && (
                        <div className="mt-5 pt-5 border-t border-[#A2E0E8]/12 space-y-5">
                          <p className="text-sm leading-relaxed text-[#CCE4E8]">
                            {project.notes}
                          </p>

                          <div className="flex flex-wrap gap-x-8 gap-y-3 text-xs">
                            <div>
                              <span className="text-[#83AEB5] block mb-0.5">Bench Time</span>
                              <span className="font-mono tabular-nums text-[#EEF7F8]">
                                {project.hours}
                              </span>
                            </div>
                            <div>
                              <span className="text-[#83AEB5] block mb-0.5">Weight Delta</span>
                              <span className="font-mono tabular-nums text-[#EEF7F8]">
                                {project.weightDelta}
                              </span>
                            </div>
                            <div>
                              <span className="text-[#83AEB5] block mb-0.5">Status</span>
                              <span className="text-[#EEF7F8]">{project.status}</span>
                            </div>
                          </div>

                          <div>
                            <p className="text-xs text-[#83AEB5] mb-2">Parts &amp; Steps</p>
                            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-sm text-[#CCE4E8]">
                              {project.parts.map((part, idx) => (
                                <li key={`${part}-${idx}`} className="flex items-start gap-2">
                                  <span
                                    aria-hidden="true"
                                    className="text-[#D93848] mt-0.5 select-none"
                                  >
                                    —
                                  </span>
                                  <span>{part}</span>
                                </li>
                              ))}
                            </ul>
                          </div>

                          {isOwner && (
                            <div className="pt-2 flex flex-wrap items-center gap-5">
                              <button
                                type="button"
                                onClick={() => handleOpenEditProject(project)}
                                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#EEF7F8] hover:text-[#F48791] transition-colors cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                                Edit project
                              </button>
                              {project.isCustom && (
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteCustomProject(project.id)}
                                  className="inline-flex items-center gap-1.5 text-xs text-[#FCA5A5] hover:text-red-200 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  {INITIAL_PROJECTS.some((item) => item.id === project.id)
                                    ? 'Reset to default'
                                    : 'Remove custom project'}
                                </button>
                              )}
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
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#EEF7F8]">
              Machine &amp; Camera Kit
            </h2>
            <p className="text-sm text-[#B4D3D8] mt-2">
              Everything fitted to the bike and packed into a compact tank bag for day rides.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16">
            <div>
              <h3 className="text-base font-semibold text-[#EEF7F8] pb-4 border-b border-[#A2E0E8]/20">
                Honda CB1000R Setup
              </h3>
              <dl className="divide-y divide-[#A2E0E8]/12">
                {BIKE_SPECS.map((spec) => (
                  <div
                    key={spec.label}
                    className="py-3.5 flex items-baseline justify-between gap-6 text-sm"
                  >
                    <dt className="text-[#B4D3D8] shrink-0">{spec.label}</dt>
                    <dd className="text-right text-[#EEF7F8] font-mono text-xs sm:text-[13px] tabular-nums">
                      {spec.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            <div>
              <h3 className="text-base font-semibold text-[#EEF7F8] pb-4 border-b border-[#A2E0E8]/20">
                Field Photography Kit
              </h3>
              <dl className="divide-y divide-[#A2E0E8]/12">
                {CAMERA_SPECS.map((spec) => (
                  <div
                    key={spec.label}
                    className="py-3.5 flex items-baseline justify-between gap-6 text-sm"
                  >
                    <dt className="text-[#B4D3D8] shrink-0">{spec.label}</dt>
                    <dd className="text-right text-[#EEF7F8] font-mono text-xs sm:text-[13px] tabular-nums">
                      {spec.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Editorial Footer with discreet Owner Sign-In (no CB1000R Journal text) */}
      <footer className="relative z-10 border-t border-[#A2E0E8]/14 bg-[#0E3038]/72 backdrop-blur-[2px]">
        <div className="max-w-[1280px] mx-auto px-5 sm:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#83AEB5]">
          <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-3">
            <p className="text-[#B4D3D8] font-medium">
              Personal Motorcycle Photography &amp; Build Log
            </p>
            {authMessage && (
              <span className="text-[#FCA5A5]">{authMessage}</span>
            )}
          </div>
          <div className="flex items-center gap-6">
            <a href="#gallery" className="hover:text-[#EEF7F8] transition-colors">
              Gallery
            </a>
            <a href="#projects" className="hover:text-[#EEF7F8] transition-colors">
              Projects
            </a>
            <a href="#machine" className="hover:text-[#EEF7F8] transition-colors">
              Machine
            </a>
            {authReady && (
              isOwner ? (
                <button
                  type="button"
                  onClick={() => void handleOwnerSignOut()}
                  className="text-[#B4D3D8] hover:text-white transition-colors cursor-pointer"
                >
                  Sign Out
                </button>
              ) : (
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={() => void handleOwnerSignIn()}
                  className="text-[#83AEB5] hover:text-[#EEF7F8] transition-colors cursor-pointer disabled:opacity-50"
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
        onEdit={isOwner ? handleOpenEditPhoto : undefined}
        onDeleteCustom={isOwner ? (id) => void handleDeleteCustomPhoto(id) : undefined}
        isBuiltInPhoto={(id) => INITIAL_PHOTOS.some((item) => item.id === id)}
      />

      {isOwner && (
        <AddEntryModal
          isOpen={modalOpen}
          initialTab={modalInitialTab}
          editingProject={editingProject}
          editingPhoto={editingPhoto}
          categories={availableCategories}
          onAddCategory={handleAddCategory}
          onClose={() => {
            setModalOpen(false);
            setEditingProject(null);
            setEditingPhoto(null);
          }}
          onAddPhoto={handleAddPhoto}
          onUpdatePhoto={handleUpdatePhoto}
          onAddProject={handleAddProject}
          onUpdateProject={handleUpdateProject}
          nextProjectIndex={allProjects.length + 1}
        />
      )}
    </div>
  );
}
