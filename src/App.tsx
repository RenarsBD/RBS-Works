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
import {
  ArrowLeft,
  ArrowUpRight,
  ChevronDown,
  EyeOff,
  Pencil,
  Plus,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import {
  ENGINE_DETAIL_IMAGE_URL,
  INITIAL_CATEGORIES,
  INITIAL_PHOTOS,
  INITIAL_PROJECTS,
} from './data/archive';
import type { BuildProject, FrameCategory, PhotoFrame } from './types';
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
import { ManageCategoriesDrawer } from './components/ManageCategoriesDrawer';
import { GalaxyBackground } from './components/GalaxyBackground';

type GalleryView = 'collections' | 'all' | string;

function getCollectionCardSpan(index: number, total: number): string {
  if (total === 1) return 'md:col-span-12';
  if (total === 2 || total === 4) return 'md:col-span-6';
  if (total % 3 === 2 && index < 2) return 'md:col-span-6';
  return 'md:col-span-4';
}

function getCollectionCardHeight(index: number, total: number): string {
  if (total === 1) return 'h-[360px] sm:h-[440px]';
  if (total === 2 || total === 4 || (total % 3 === 2 && index < 2)) {
    return 'h-[300px] sm:h-[360px]';
  }
  return 'h-[260px] sm:h-[310px]';
}

function formatExifShort(photo: PhotoFrame): string {
  const lensCompact = photo.exif.lens.split(' ')[0] || photo.exif.lens;
  return `${lensCompact} · ${photo.exif.aperture}`;
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authMessage, setAuthMessage] = useState('');
  const [signingIn, setSigningIn] = useState(false);

  const [cloudPhotos, setCloudPhotos] = useState<PhotoFrame[]>([]);
  const [cloudProjects, setCloudProjects] = useState<BuildProject[]>([]);
  const [cloudCategories, setCloudCategories] = useState<FrameCategory[]>([]);

  // Portfolio view: 'collections' (Option 1 cover grid), 'all' (Option 3 contact sheet), or a category name
  const [activeView, setActiveView] = useState<GalleryView>('collections');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerEditCategoryId, setDrawerEditCategoryId] = useState<string | null>(null);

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

  // Load published shared gallery photos, projects, and categories once from Firestore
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
          // Keep built-in photos visible if offline or rules still propagating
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
          // Keep built-in projects visible if offline or rules still propagating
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
          const loadedCategories: FrameCategory[] = categoriesSnap.docs.map((snapshot) => {
            const data = snapshot.data() as FrameCategory;
            return { ...data, id: snapshot.id, isCustom: true };
          });
          setCloudCategories(loadedCategories);
        }
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.LIST, 'categories');
        } catch {
          // Keep starter collections visible if offline or rules still propagating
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

  // Merge built-in starter collections with Firestore overrides and custom collections
  const { activeCollections, removedBuiltIns, hiddenCategoryNames } = useMemo(() => {
    const cloudMap = new Map(cloudCategories.map((cat) => [cat.id, cat]));
    const initialIds = new Set(INITIAL_CATEGORIES.map((cat) => cat.id));

    const mergedBuiltIns: FrameCategory[] = INITIAL_CATEGORIES.map((def) => {
      const override = cloudMap.get(def.id);
      if (override) {
        return {
          ...def,
          ...override,
          description: override.description ?? def.description,
          coverImageUrl: override.coverImageUrl ?? '',
          order: typeof override.order === 'number' ? override.order : def.order,
          hidden: Boolean(override.hidden),
          removed: Boolean(override.removed),
          isBuiltIn: true,
          isCustom: true,
        };
      }
      return {
        ...def,
        coverImageUrl: '',
        hidden: false,
        removed: false,
        isBuiltIn: true,
        isCustom: false,
      };
    });

    const customOnes: FrameCategory[] = cloudCategories
      .filter((cat) => !initialIds.has(cat.id))
      .map((cat, idx) => ({
        ...cat,
        description: cat.description ?? '',
        coverImageUrl: cat.coverImageUrl ?? '',
        order: typeof cat.order === 'number' ? cat.order : INITIAL_CATEGORIES.length + idx,
        hidden: Boolean(cat.hidden),
        removed: Boolean(cat.removed),
        isBuiltIn: false,
        isCustom: true,
      }));

    const combined = [...mergedBuiltIns, ...customOnes].sort((a, b) => {
      const orderA = typeof a.order === 'number' ? a.order : 999;
      const orderB = typeof b.order === 'number' ? b.order : 999;
      if (orderA !== orderB) return orderA - orderB;
      return a.name.localeCompare(b.name);
    });

    const active = combined.filter((cat) => !cat.removed);
    const removed = combined.filter((cat) => cat.isBuiltIn && cat.removed);
    const hiddenNames = new Set(
      active.filter((cat) => cat.hidden).map((cat) => cat.name.toLowerCase())
    );

    return {
      activeCollections: active,
      removedBuiltIns: removed,
      hiddenCategoryNames: hiddenNames,
    };
  }, [cloudCategories]);

  // Collections visible to the current viewer (owner sees hidden ones with a subtle badge)
  const displayedCollections = useMemo(
    () => (isOwner ? activeCollections : activeCollections.filter((cat) => !cat.hidden)),
    [activeCollections, isOwner]
  );

  // Category names offered inside Add/Edit Photo modal
  const availableCategoryNames = useMemo(
    () => activeCollections.map((cat) => cat.name),
    [activeCollections]
  );

  // Photos visible in All Frames (respects hidden collections for public visitors)
  const visibleAllPhotos = useMemo(() => {
    if (isOwner) return allPhotos;
    return allPhotos.filter((photo) => !hiddenCategoryNames.has(photo.category.toLowerCase()));
  }, [allPhotos, isOwner, hiddenCategoryNames]);

  const activeCollection = useMemo(() => {
    if (activeView === 'collections' || activeView === 'all') return null;
    return (
      displayedCollections.find(
        (cat) => cat.name.toLowerCase() === activeView.toLowerCase()
      ) ?? null
    );
  }, [activeView, displayedCollections]);

  // Fallback safely if active category becomes hidden/removed while viewing
  const effectiveView: GalleryView =
    activeView === 'collections' || activeView === 'all'
      ? activeView
      : activeCollection
        ? activeCollection.name
        : 'collections';

  const contactSheetPhotos = useMemo(() => {
    if (effectiveView === 'all') return visibleAllPhotos;
    if (effectiveView === 'collections') return [];
    return visibleAllPhotos.filter(
      (photo) => photo.category.toLowerCase() === effectiveView.toLowerCase()
    );
  }, [effectiveView, visibleAllPhotos]);

  const allProjects = useMemo(() => {
    const cloudMap = new Map(cloudProjects.map((project) => [project.id, project]));
    const initialIds = new Set(INITIAL_PROJECTS.map((project) => project.id));
    const mergedInitial = INITIAL_PROJECTS.map((project) => cloudMap.get(project.id) ?? project);
    const extraCloud = cloudProjects
      .filter((project) => !initialIds.has(project.id))
      .sort((a, b) => a.index.localeCompare(b.index));
    return [...mergedInitial, ...extraCloud];
  }, [cloudProjects]);

  const activeLightboxPhoto =
    lightboxIndex !== null && contactSheetPhotos[lightboxIndex]
      ? contactSheetPhotos[lightboxIndex]
      : null;

  const getCollectionCount = (name: string) =>
    allPhotos.filter((photo) => photo.category.toLowerCase() === name.toLowerCase()).length;

  const getCollectionCover = (cat: FrameCategory): string => {
    if (cat.coverImageUrl) return cat.coverImageUrl;
    const first = allPhotos.find(
      (photo) => photo.category.toLowerCase() === cat.name.toLowerCase()
    );
    return first?.imageUrl ?? '';
  };

  const scrollToGallery = () => {
    document.getElementById('gallery')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleOpenManageCategories = (categoryId?: string | null) => {
    if (!isOwner) return;
    setDrawerEditCategoryId(categoryId ?? null);
    setDrawerOpen(true);
  };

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
        setAuthMessage(
          'Sign-in popup was blocked by your browser. Please allow popups and try again.'
        );
      } else if (code === 'auth/network-request-failed') {
        setAuthMessage('Network error during sign-in. Please check your connection and try again.');
      } else {
        setAuthMessage(
          code ? `Sign-in failed (${code}).` : 'Sign-in was canceled or unavailable.'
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
    setDrawerOpen(false);
    setDrawerEditCategoryId(null);
    setModalOpen(false);
    await signOutOwner();
  };

  const handleAddCategory = async (
    input: string | { name: string; description?: string; coverImageUrl?: string }
  ): Promise<string> => {
    if (!isOwner || !currentUser) {
      throw new Error('Unauthorized');
    }
    const rawName = typeof input === 'string' ? input : input.name;
    const description =
      typeof input === 'string' ? '' : (input.description ?? '').trim().slice(0, 160);
    const coverImageUrl =
      typeof input === 'string' ? '' : (input.coverImageUrl ?? '').trim();

    const name = rawName.trim().slice(0, 32);
    if (!name) {
      throw new Error('Collection name is required.');
    }
    const existing = activeCollections.find(
      (cat) => cat.name.toLowerCase() === name.toLowerCase()
    );
    if (existing) {
      return existing.name;
    }

    const maxOrder = activeCollections.reduce(
      (max, cat) => Math.max(max, typeof cat.order === 'number' ? cat.order : 0),
      -1
    );
    const nextOrder = Math.min(1000, maxOrder + 1);
    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40);
    const id = `cat_${Date.now()}${slug ? `_${slug}` : ''}`;

    const payload = {
      id,
      name,
      description,
      coverImageUrl,
      order: nextOrder,
      hidden: false,
      removed: false,
      isPublic: true,
      authorId: currentUser.uid,
      createdAt: serverTimestamp(),
    };

    try {
      await setDoc(doc(db, 'categories', id), payload);
      setCloudCategories((prev) => [
        ...prev,
        {
          id,
          name,
          description,
          coverImageUrl,
          order: nextOrder,
          hidden: false,
          removed: false,
          isPublic: true,
          authorId: currentUser.uid,
          isCustom: true,
        },
      ]);
      return name;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `categories/${id}`);
    }
  };

  const persistCategoryFields = async (
    category: FrameCategory,
    patch: {
      name?: string;
      description?: string;
      coverImageUrl?: string;
      order?: number;
      hidden?: boolean;
      removed?: boolean;
    }
  ) => {
    if (!isOwner || !currentUser) {
      throw new Error('Unauthorized');
    }

    const existingCloud = cloudCategories.find((item) => item.id === category.id);
    const nextName = (patch.name ?? category.name).trim().slice(0, 32);
    const nextDescription = (patch.description ?? category.description ?? '').trim().slice(0, 160);
    const nextCover = (patch.coverImageUrl ?? category.coverImageUrl ?? '').trim();
    const nextOrder =
      typeof patch.order === 'number'
        ? Math.max(0, Math.min(1000, patch.order))
        : typeof category.order === 'number'
          ? category.order
          : 0;
    const nextHidden = typeof patch.hidden === 'boolean' ? patch.hidden : Boolean(category.hidden);
    const nextRemoved =
      typeof patch.removed === 'boolean' ? patch.removed : Boolean(category.removed);

    if (existingCloud) {
      const updates = {
        name: nextName,
        description: nextDescription,
        coverImageUrl: nextCover,
        order: nextOrder,
        hidden: nextHidden,
        removed: nextRemoved,
      };
      try {
        await updateDoc(doc(db, 'categories', category.id), updates);
        setCloudCategories((prev) =>
          prev.map((item) =>
            item.id === category.id ? { ...item, ...updates, isCustom: true } : item
          )
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `categories/${category.id}`);
      }
      return;
    }

    // Create Firestore override document for a built-in starter collection
    const payload = {
      id: category.id,
      name: nextName,
      description: nextDescription,
      coverImageUrl: nextCover,
      order: nextOrder,
      hidden: nextHidden,
      removed: nextRemoved,
      isPublic: true,
      authorId: currentUser.uid,
      createdAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'categories', category.id), payload);
      setCloudCategories((prev) => [
        ...prev,
        {
          id: category.id,
          name: nextName,
          description: nextDescription,
          coverImageUrl: nextCover,
          order: nextOrder,
          hidden: nextHidden,
          removed: nextRemoved,
          isPublic: true,
          authorId: currentUser.uid,
          isCustom: true,
        },
      ]);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `categories/${category.id}`);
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

  const handleUpdateCategory = async (
    category: FrameCategory,
    updates: { name: string; description: string; coverImageUrl: string }
  ) => {
    const oldName = category.name;
    const newName = updates.name.trim().slice(0, 32);

    await persistCategoryFields(category, {
      name: newName,
      description: updates.description,
      coverImageUrl: updates.coverImageUrl,
    });

    // Cascade category rename across matching photos so no frames become orphaned
    if (oldName !== newName) {
      const affectedPhotos = allPhotos.filter(
        (photo) => photo.category.toLowerCase() === oldName.toLowerCase()
      );
      for (const photo of affectedPhotos) {
        await handleUpdatePhoto({ ...photo, category: newName });
      }
      if (activeView.toLowerCase() === oldName.toLowerCase()) {
        setActiveView(newName);
      }
    }
  };

  const handleToggleCategoryVisibility = async (category: FrameCategory) => {
    await persistCategoryFields(category, { hidden: !category.hidden });
  };

  const handleReorderCategories = async (orderedActive: FrameCategory[]) => {
    for (let idx = 0; idx < orderedActive.length; idx += 1) {
      const cat = orderedActive[idx];
      if (cat.order !== idx) {
        await persistCategoryFields(cat, { order: idx });
      }
    }
  };

  const handleDeleteCategory = async (category: FrameCategory) => {
    if (!isOwner) return;
    if (category.isBuiltIn) {
      await persistCategoryFields(category, { removed: true });
      if (activeView.toLowerCase() === category.name.toLowerCase()) {
        setActiveView('collections');
      }
      return;
    }

    try {
      await deleteDoc(doc(db, 'categories', category.id));
      setCloudCategories((prev) => prev.filter((item) => item.id !== category.id));
      if (activeView.toLowerCase() === category.name.toLowerCase()) {
        setActiveView('collections');
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `categories/${category.id}`);
    }
  };

  const handleResetBuiltInCategory = async (category: FrameCategory) => {
    if (!isOwner || !category.isBuiltIn) return;
    const def = INITIAL_CATEGORIES.find((item) => item.id === category.id);
    if (!def) return;

    try {
      await deleteDoc(doc(db, 'categories', category.id));
      setCloudCategories((prev) => prev.filter((item) => item.id !== category.id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `categories/${category.id}`);
    }

    if (category.name !== def.name) {
      const affectedPhotos = allPhotos.filter(
        (photo) => photo.category.toLowerCase() === category.name.toLowerCase()
      );
      for (const photo of affectedPhotos) {
        await handleUpdatePhoto({ ...photo, category: def.name });
      }
      if (activeView.toLowerCase() === category.name.toLowerCase()) {
        setActiveView(def.name);
      }
    }
  };

  const handleRestoreBuiltInCategory = async (category: FrameCategory) => {
    await persistCategoryFields(category, { removed: false, hidden: false });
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
      if (effectiveView === 'collections') {
        setActiveView(photo.category);
      }
      scrollToGallery();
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
      document.getElementById('projects')?.scrollIntoView({ behavior: 'smooth' });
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

      {/* Top Bar: Clean minimalist navigation (no wordmark title) */}
      <header className="sticky top-0 z-40 bg-[#0A252C]/78 backdrop-blur-md border-b border-[#A2E0E8]/14">
        <div className="max-w-[1360px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
          <nav
            aria-label="Primary navigation"
            className="flex items-center gap-7 text-sm font-medium text-[#B4D3D8]"
          >
            <a
              href="#gallery"
              onClick={() => setActiveView('collections')}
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
          </nav>

          <div className="flex items-center gap-3 shrink-0 justify-end">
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
                onClick={() => setActiveView('all')}
                className="text-xs font-medium text-[#B4D3D8] hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                All Frames
              </a>
            )}
          </div>
        </div>
      </header>

      <main id="top" className="flex-1 relative z-10">
        {/* Portfolio Showcase: Option 1 Collections Cover Grid + Option 3 Compact Top Strip & Contact Sheet */}
        <section
          id="gallery"
          className="max-w-[1360px] mx-auto px-5 sm:px-8 pt-8 sm:pt-10 pb-20 lg:pb-24 scroll-mt-16"
        >
          {/* Compact Category Strip (Option 3 style: immediate photography above the fold) */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#A2E0E8]/14">
            <div
              role="tablist"
              aria-label="Portfolio collections"
              className="flex items-center gap-5 sm:gap-6 overflow-x-auto no-scrollbar -mb-px"
            >
              <button
                type="button"
                role="tab"
                aria-selected={effectiveView === 'collections'}
                onClick={() => setActiveView('collections')}
                className={`relative pb-3 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  effectiveView === 'collections'
                    ? 'text-[#EEF7F8]'
                    : 'text-[#83AEB5] hover:text-[#D9EEF0]'
                }`}
              >
                Collections
                <span className="ml-1.5 font-mono text-xs tabular-nums text-[#83AEB5]">
                  {displayedCollections.length}
                </span>
                {effectiveView === 'collections' && (
                  <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#D93848] rounded-full" />
                )}
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={effectiveView === 'all'}
                onClick={() => setActiveView('all')}
                className={`relative pb-3 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  effectiveView === 'all'
                    ? 'text-[#EEF7F8]'
                    : 'text-[#83AEB5] hover:text-[#D9EEF0]'
                }`}
              >
                All Frames
                <span className="ml-1.5 font-mono text-xs tabular-nums text-[#83AEB5]">
                  {visibleAllPhotos.length}
                </span>
                {effectiveView === 'all' && (
                  <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#D93848] rounded-full" />
                )}
              </button>

              <span aria-hidden="true" className="w-px h-3.5 bg-[#A2E0E8]/20 mb-3 shrink-0" />

              {displayedCollections.map((cat) => {
                const isActive =
                  effectiveView !== 'collections' &&
                  effectiveView !== 'all' &&
                  effectiveView.toLowerCase() === cat.name.toLowerCase();
                const count = getCollectionCount(cat.name);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveView(cat.name)}
                    className={`relative pb-3 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'text-[#EEF7F8]'
                        : cat.hidden
                          ? 'text-[#83AEB5]/60 hover:text-[#B4D3D8]'
                          : 'text-[#83AEB5] hover:text-[#D9EEF0]'
                    }`}
                  >
                    {cat.name}
                    <span className="ml-1.5 font-mono text-xs tabular-nums text-[#83AEB5]/80">
                      {count}
                    </span>
                    {isActive && (
                      <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#D93848] rounded-full" />
                    )}
                  </button>
                );
              })}
            </div>

            {isOwner && (
              <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto pb-1 sm:pb-2">
                <button
                  type="button"
                  onClick={() => handleOpenManageCategories(null)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-[#EEF7F8] bg-[#174752] hover:bg-[#1E5966] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                  Manage Categories
                </button>
              </div>
            )}
          </div>

          {/* VIEW 1: Collections Cover Grid (Option 1) */}
          {effectiveView === 'collections' ? (
            <div className="pt-8 sm:pt-10">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
                <div>
                  <h1
                    className="font-display font-bold tracking-tight text-[#EEF7F8] leading-[1.08]"
                    style={{ fontSize: 'clamp(2rem, 3.6vw, 3.1rem)', textWrap: 'balance' }}
                  >
                    Collections
                  </h1>
                  <p className="text-sm text-[#B4D3D8] mt-2">
                    Honda CB1000R photography archive
                    <span aria-hidden="true" className="mx-2 text-[#A2E0E8]/35">·</span>
                    <span className="font-mono tabular-nums text-[#CCE4E8]">
                      {String(visibleAllPhotos.length).padStart(2, '0')} frames
                    </span>
                    <span aria-hidden="true" className="mx-2 text-[#A2E0E8]/35">·</span>
                    {allProjects.length} build projects
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveView('all')}
                  className="self-start sm:self-auto inline-flex items-center gap-1.5 text-xs font-medium text-[#CCE4E8] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Browse All Frames
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>

              {displayedCollections.length === 0 ? (
                <div className="rounded-3xl bg-[#123B45]/55 p-12 text-center">
                  <p className="text-sm text-[#B4D3D8] mb-4">
                    No collections published yet.
                  </p>
                  {isOwner && (
                    <button
                      type="button"
                      onClick={() => handleOpenManageCategories(null)}
                      className="px-4 py-2 text-xs font-semibold text-white bg-[#D93848] hover:bg-[#C02B3A] rounded-lg transition-colors cursor-pointer"
                    >
                      Create First Collection
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
                  {displayedCollections.map((cat, idx) => {
                    const count = getCollectionCount(cat.name);
                    const coverUrl = getCollectionCover(cat);
                    const spanClass = getCollectionCardSpan(idx, displayedCollections.length);
                    const heightClass = getCollectionCardHeight(idx, displayedCollections.length);

                    return (
                      <div
                        key={cat.id}
                        className={`group relative rounded-[26px] overflow-hidden bg-[#0E3038]/80 photo-edge-blend ${spanClass} ${heightClass} ${
                          cat.hidden ? 'opacity-65 ring-1 ring-[#A2E0E8]/20' : ''
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setActiveView(cat.name)}
                          aria-label={`Open ${cat.name} collection (${count} frames)`}
                          className="relative w-full h-full text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D93848]"
                        >
                          {coverUrl ? (
                            <SafeImage
                              src={coverUrl}
                              alt={`${cat.name} photography collection cover`}
                              fallbackTitle={cat.name}
                              className={`w-full h-full object-cover photo-feathered-mask transition-transform duration-300 ease-out group-hover:scale-[1.03] ${
                                cat.id === 'default_detail' ? 'object-[center_42%]' : 'object-center'
                              }`}
                            />
                          ) : (
                            <div className="w-full h-full bg-gradient-to-br from-[#123B45] to-[#0A252C]" />
                          )}
                          <div
                            className="absolute inset-0 pointer-events-none"
                            style={{
                              background:
                                'radial-gradient(ellipse 92% 88% at 50% 48%, transparent 48%, rgba(10, 37, 44, 0.8) 100%)',
                            }}
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#0A252C]/92 via-[#0A252C]/24 to-transparent pointer-events-none" />

                          <div className="absolute bottom-0 inset-x-0 p-6 sm:p-7 flex items-end justify-between gap-4 pr-16">
                            <div className="min-w-0">
                              <h2 className="text-xl sm:text-2xl font-semibold text-[#EEF7F8] tracking-tight truncate">
                                {cat.name}
                              </h2>
                              <p className="text-xs text-[#CCE4E8] mt-1.5 line-clamp-1">
                                <span className="font-mono tabular-nums">
                                  {String(count).padStart(2, '0')} {count === 1 ? 'frame' : 'frames'}
                                </span>
                                {cat.hidden && (
                                  <>
                                    <span aria-hidden="true" className="mx-1.5 text-[#A2E0E8]/45">·</span>
                                    <span className="inline-flex items-center gap-1 text-[#FCA5A5]">
                                      <EyeOff className="w-3 h-3" aria-hidden="true" />
                                      Hidden
                                    </span>
                                  </>
                                )}
                                {cat.description && (
                                  <>
                                    <span aria-hidden="true" className="mx-1.5 text-[#A2E0E8]/45">·</span>
                                    {cat.description}
                                  </>
                                )}
                              </p>
                            </div>
                          </div>
                        </button>

                        {/* Owner quick-edit affordance (sibling button for valid HTML) */}
                        {isOwner ? (
                          <button
                            type="button"
                            onClick={() => handleOpenManageCategories(cat.id)}
                            aria-label={`Edit ${cat.name} category`}
                            title={`Edit ${cat.name}`}
                            className="absolute bottom-6 right-6 z-10 p-2 text-[#EEF7F8]/90 hover:text-white bg-[#0A252C]/75 hover:bg-[#174752] rounded-xl backdrop-blur-sm transition-colors cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" aria-hidden="true" />
                          </button>
                        ) : (
                          <ArrowUpRight
                            className="absolute bottom-7 right-6 z-10 w-4 h-4 text-[#D9EEF0]/80 group-hover:text-white group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform pointer-events-none"
                            aria-hidden="true"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            /* VIEW 2: Contact Sheet Grid (Option 3) */
            <div className="pt-8 sm:pt-10">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-9">
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => setActiveView('collections')}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#83AEB5] hover:text-[#EEF7F8] transition-colors mb-3 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    Back to Collections
                  </button>
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <h1
                      className="font-display font-bold tracking-tight text-[#EEF7F8] leading-tight"
                      style={{ fontSize: 'clamp(1.85rem, 3.2vw, 2.75rem)' }}
                    >
                      {effectiveView === 'all' ? 'All Frames' : effectiveView}
                    </h1>
                    <span className="font-mono text-xs tabular-nums text-[#83AEB5]">
                      {String(contactSheetPhotos.length).padStart(2, '0')}{' '}
                      {contactSheetPhotos.length === 1 ? 'frame' : 'frames'}
                    </span>
                    {activeCollection?.hidden && (
                      <span className="inline-flex items-center gap-1 text-xs text-[#FCA5A5]">
                        <EyeOff className="w-3 h-3" aria-hidden="true" />
                        Hidden from visitors
                      </span>
                    )}
                  </div>
                  {activeCollection?.description && (
                    <p className="text-sm text-[#B4D3D8] mt-1.5 max-w-[62ch]">
                      {activeCollection.description}
                    </p>
                  )}
                </div>

                {isOwner && (
                  <div className="flex items-center gap-2.5 shrink-0 self-start sm:self-end">
                    {activeCollection && (
                      <button
                        type="button"
                        onClick={() => handleOpenManageCategories(activeCollection.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#EEF7F8] bg-[#174752] hover:bg-[#1E5966] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                        Edit Category
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleOpenAddModal('photo')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#D93848] hover:bg-[#C02B3A] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      Add Photo
                    </button>
                  </div>
                )}
              </div>

              {contactSheetPhotos.length === 0 ? (
                <div className="rounded-3xl bg-[#123B45]/55 p-14 text-center">
                  <p className="text-sm text-[#B4D3D8] mb-4">
                    No frames in {effectiveView === 'all' ? 'the archive' : effectiveView} yet.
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
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-7 gap-y-9">
                  {contactSheetPhotos.map((photo, index) => {
                    const isEngineDetail = photo.id === 'engine-study';
                    return (
                      <button
                        key={photo.id}
                        type="button"
                        onClick={() => setLightboxIndex(index)}
                        className="group text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#D93848] rounded-2xl"
                      >
                        <div className="relative aspect-[4/3] w-full rounded-[20px] overflow-hidden bg-[#0E3038] photo-edge-blend">
                          <SafeImage
                            src={photo.imageUrl}
                            alt={photo.alt}
                            fallbackTitle={photo.title}
                            className={`w-full h-full object-cover photo-feathered-mask transition-transform duration-300 ease-out group-hover:scale-[1.03] ${
                              isEngineDetail ? 'object-[center_42%]' : 'object-center'
                            }`}
                          />
                        </div>
                        <div className="mt-3 px-0.5 space-y-1">
                          <div className="flex items-baseline justify-between gap-3">
                            <h3 className="text-sm font-medium text-[#EEF7F8] group-hover:text-white truncate">
                              <span className="font-mono tabular-nums text-[#83AEB5] mr-2">
                                {String(index + 1).padStart(2, '0')}
                              </span>
                              {photo.title}
                            </h3>
                            <span className="font-mono text-[11px] tabular-nums text-[#83AEB5] shrink-0">
                              {formatExifShort(photo)}
                            </span>
                          </div>
                          <p className="text-xs text-[#83AEB5] truncate">
                            {photo.location}
                            <span aria-hidden="true" className="mx-1.5 text-[#A2E0E8]/35">·</span>
                            {photo.date}
                            {effectiveView === 'all' && (
                              <>
                                <span aria-hidden="true" className="mx-1.5 text-[#A2E0E8]/35">·</span>
                                {photo.category}
                              </>
                            )}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Custom Build & Modification Projects */}
        <section
          id="projects"
          className="border-t border-[#A2E0E8]/14 bg-[#0E3038]/68 backdrop-blur-[1px] scroll-mt-16"
        >
          <div className="max-w-[1360px] mx-auto px-5 sm:px-8 py-20 lg:py-24">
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
                        onClick={() => setExpandedProjectId(isOpen ? '' : project.id)}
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
      </main>

      {/* Quiet Editorial Footer with discreet Owner Sign-In */}
      <footer className="relative z-10 border-t border-[#A2E0E8]/14 bg-[#0E3038]/72 backdrop-blur-[2px]">
        <div className="max-w-[1360px] mx-auto px-5 sm:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#83AEB5]">
          <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-3">
            <p className="text-[#B4D3D8] font-medium">
              Personal Motorcycle Photography &amp; Build Log
            </p>
            {authMessage && <span className="text-[#FCA5A5]">{authMessage}</span>}
          </div>
          <div className="flex items-center gap-6">
            <a
              href="#gallery"
              onClick={() => setActiveView('collections')}
              className="hover:text-[#EEF7F8] transition-colors"
            >
              Gallery
            </a>
            <a href="#projects" className="hover:text-[#EEF7F8] transition-colors">
              Projects
            </a>
            {authReady &&
              (isOwner ? (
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
              ))}
          </div>
        </div>
      </footer>

      <LightboxModal
        photo={activeLightboxPhoto}
        photos={contactSheetPhotos}
        currentIndex={lightboxIndex ?? 0}
        onClose={() => setLightboxIndex(null)}
        onSelectIndex={(index) => setLightboxIndex(index)}
        onPrev={() =>
          setLightboxIndex((prev) =>
            prev === null
              ? null
              : (prev - 1 + contactSheetPhotos.length) % contactSheetPhotos.length
          )
        }
        onNext={() =>
          setLightboxIndex((prev) =>
            prev === null ? null : (prev + 1) % contactSheetPhotos.length
          )
        }
        onEdit={isOwner ? handleOpenEditPhoto : undefined}
        onDeleteCustom={isOwner ? (id) => void handleDeleteCustomPhoto(id) : undefined}
        isBuiltInPhoto={(id) => INITIAL_PHOTOS.some((item) => item.id === id)}
      />

      {isOwner && (
        <ManageCategoriesDrawer
          isOpen={drawerOpen}
          categories={activeCollections}
          removedBuiltIns={removedBuiltIns}
          allPhotos={allPhotos}
          initialEditCategoryId={drawerEditCategoryId}
          onClose={() => {
            setDrawerOpen(false);
            setDrawerEditCategoryId(null);
          }}
          onAddCategory={handleAddCategory}
          onUpdateCategory={handleUpdateCategory}
          onToggleVisibility={handleToggleCategoryVisibility}
          onReorderCategories={handleReorderCategories}
          onDeleteCategory={handleDeleteCategory}
          onResetBuiltIn={handleResetBuiltInCategory}
          onRestoreBuiltIn={handleRestoreBuiltInCategory}
        />
      )}

      {isOwner && (
        <AddEntryModal
          isOpen={modalOpen}
          initialTab={modalInitialTab}
          editingProject={editingProject}
          editingPhoto={editingPhoto}
          defaultPhotoCategory={activeCollection?.name}
          categories={availableCategoryNames}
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
