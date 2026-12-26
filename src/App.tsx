import { useState, useEffect, useMemo } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  documentId,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  type DocumentData,
  type QueryConstraint,
  type QueryDocumentSnapshot,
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
  DEFAULT_BUILD_PROJECT_ID,
  ENGINE_DETAIL_IMAGE_URL,
  INITIAL_BUILD_PROJECTS,
  INITIAL_CATEGORIES,
  INITIAL_LOG_PHOTOS,
  INITIAL_PHOTOS,
  INITIAL_PROJECTS,
} from './data/archive';
import type {
  BuildCollection,
  BuildCollectionStatus,
  BuildProject,
  FrameCategory,
  LogEntryPhoto,
  PhotoFrame,
} from './types';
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
import { AddEntryModal, type LogPhotoDraft } from './components/AddEntryModal';
import { ManageCategoriesDrawer } from './components/ManageCategoriesDrawer';
import { ManageBuildProjectsDrawer } from './components/ManageBuildProjectsDrawer';
import { GalaxyBackground } from './components/GalaxyBackground';

type GalleryView = 'collections' | 'all' | string;

const PAGE_SIZE = 100;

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
  const [cloudBuildProjects, setCloudBuildProjects] = useState<BuildCollection[]>([]);
  const [cloudLogPhotos, setCloudLogPhotos] = useState<LogEntryPhoto[]>([]);

  // Deterministic pagination cursors (handles collections larger than 100 docs)
  const [photosCursor, setPhotosCursor] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMorePhotos, setHasMorePhotos] = useState(false);
  const [loadingMorePhotos, setLoadingMorePhotos] = useState(false);

  const [projectsCursor, setProjectsCursor] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMoreProjects, setHasMoreProjects] = useState(false);
  const [loadingMoreProjects, setLoadingMoreProjects] = useState(false);

  const [logPhotosCursor, setLogPhotosCursor] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMoreLogPhotos, setHasMoreLogPhotos] = useState(false);
  const [loadingMoreLogPhotos, setLoadingMoreLogPhotos] = useState(false);

  // Portfolio view: 'collections' (Option 1 cover grid), 'all' (Option 3 contact sheet), or a category name
  const [activeView, setActiveView] = useState<GalleryView>('collections');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerEditCategoryId, setDrawerEditCategoryId] = useState<string | null>(null);

  // Build Projects view: 'grid' (cover cards) or a specific BuildCollection ID (logbook view)
  const [activeBuildView, setActiveBuildView] = useState<string>('grid');
  const [projectsDrawerOpen, setProjectsDrawerOpen] = useState(false);
  const [projectsDrawerEditId, setProjectsDrawerEditId] = useState<string | null>(null);

  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [logLightbox, setLogLightbox] = useState<{
    photos: PhotoFrame[];
    index: number;
  } | null>(null);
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

  // Load gallery archive once auth is ready (owner also loads hidden/private drafts; visitors strictly public)
  useEffect(() => {
    if (!authReady) return;
    let active = true;
    const visibilityConstraints: QueryConstraint[] = isOwner
      ? []
      : [where('isPublic', '==', true)];

    async function loadSharedArchive() {
      try {
        const photosQuery = query(
          collection(db, 'photos'),
          ...visibilityConstraints,
          orderBy(documentId()),
          limit(PAGE_SIZE)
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
          setPhotosCursor(photosSnap.docs[photosSnap.docs.length - 1] ?? null);
          setHasMorePhotos(photosSnap.docs.length === PAGE_SIZE);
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
          ...visibilityConstraints,
          orderBy(documentId()),
          limit(PAGE_SIZE)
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
          setProjectsCursor(projectsSnap.docs[projectsSnap.docs.length - 1] ?? null);
          setHasMoreProjects(projectsSnap.docs.length === PAGE_SIZE);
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
          ...visibilityConstraints,
          orderBy(documentId()),
          limit(PAGE_SIZE)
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

      try {
        const buildProjectsQuery = query(
          collection(db, 'buildProjects'),
          ...visibilityConstraints,
          orderBy(documentId()),
          limit(PAGE_SIZE)
        );
        const buildProjectsSnap = await getDocs(buildProjectsQuery);
        if (active) {
          const loadedBuildProjects: BuildCollection[] = buildProjectsSnap.docs.map((snapshot) => {
            const data = snapshot.data() as BuildCollection;
            return { ...data, id: snapshot.id, isCustom: true };
          });
          setCloudBuildProjects(loadedBuildProjects);
        }
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.LIST, 'buildProjects');
        } catch {
          // Keep starter build project visible if offline or rules still propagating
        }
      }

      try {
        const logPhotosQuery = query(
          collection(db, 'logPhotos'),
          ...visibilityConstraints,
          orderBy(documentId()),
          limit(PAGE_SIZE)
        );
        const logPhotosSnap = await getDocs(logPhotosQuery);
        if (active) {
          const loadedLogPhotos: LogEntryPhoto[] = logPhotosSnap.docs
            .map((snapshot) => {
              const data = snapshot.data() as LogEntryPhoto;
              return { ...data, id: snapshot.id, isCustom: true };
            })
            .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
          setCloudLogPhotos(loadedLogPhotos);
          setLogPhotosCursor(logPhotosSnap.docs[logPhotosSnap.docs.length - 1] ?? null);
          setHasMoreLogPhotos(logPhotosSnap.docs.length === PAGE_SIZE);
        }
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.LIST, 'logPhotos');
        } catch {
          // Keep starter log photo visible if offline or rules still propagating
        }
      }
    }

    void loadSharedArchive();
    return () => {
      active = false;
    };
  }, [authReady, isOwner]);

  const handleLoadMorePhotos = async () => {
    if (!photosCursor || loadingMorePhotos) return;
    setLoadingMorePhotos(true);
    try {
      const visibilityConstraints: QueryConstraint[] = isOwner
        ? []
        : [where('isPublic', '==', true)];
      const nextSnap = await getDocs(
        query(
          collection(db, 'photos'),
          ...visibilityConstraints,
          orderBy(documentId()),
          startAfter(photosCursor),
          limit(PAGE_SIZE)
        )
      );
      const additions: PhotoFrame[] = nextSnap.docs.map((snapshot) => {
        const data = snapshot.data() as PhotoFrame;
        return { ...data, id: snapshot.id, isCustom: true };
      });
      if (additions.length > 0) {
        setCloudPhotos((prev) => {
          const seen = new Set(prev.map((item) => item.id));
          return [...prev, ...additions.filter((item) => !seen.has(item.id))].sort((a, b) =>
            b.id.localeCompare(a.id)
          );
        });
      }
      setPhotosCursor(nextSnap.docs[nextSnap.docs.length - 1] ?? null);
      setHasMorePhotos(nextSnap.docs.length === PAGE_SIZE);
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.LIST, 'photos');
      } catch {
        // Keep currently loaded frames visible
      }
    } finally {
      setLoadingMorePhotos(false);
    }
  };

  const handleLoadMoreProjects = async () => {
    if (!projectsCursor || loadingMoreProjects) return;
    setLoadingMoreProjects(true);
    try {
      const visibilityConstraints: QueryConstraint[] = isOwner
        ? []
        : [where('isPublic', '==', true)];
      const nextSnap = await getDocs(
        query(
          collection(db, 'projects'),
          ...visibilityConstraints,
          orderBy(documentId()),
          startAfter(projectsCursor),
          limit(PAGE_SIZE)
        )
      );
      const additions: BuildProject[] = nextSnap.docs.map((snapshot) => {
        const data = snapshot.data() as BuildProject;
        return { ...data, id: snapshot.id, isCustom: true };
      });
      if (additions.length > 0) {
        setCloudProjects((prev) => {
          const seen = new Set(prev.map((item) => item.id));
          return [...prev, ...additions.filter((item) => !seen.has(item.id))].sort((a, b) =>
            a.index.localeCompare(b.index)
          );
        });
      }
      setProjectsCursor(nextSnap.docs[nextSnap.docs.length - 1] ?? null);
      setHasMoreProjects(nextSnap.docs.length === PAGE_SIZE);
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.LIST, 'projects');
      } catch {
        // Keep currently loaded entries visible
      }
    } finally {
      setLoadingMoreProjects(false);
    }
  };

  const handleLoadMoreLogPhotos = async () => {
    if (!logPhotosCursor || loadingMoreLogPhotos) return;
    setLoadingMoreLogPhotos(true);
    try {
      const visibilityConstraints: QueryConstraint[] = isOwner
        ? []
        : [where('isPublic', '==', true)];
      const nextSnap = await getDocs(
        query(
          collection(db, 'logPhotos'),
          ...visibilityConstraints,
          orderBy(documentId()),
          startAfter(logPhotosCursor),
          limit(PAGE_SIZE)
        )
      );
      const additions: LogEntryPhoto[] = nextSnap.docs.map((snapshot) => {
        const data = snapshot.data() as LogEntryPhoto;
        return { ...data, id: snapshot.id, isCustom: true };
      });
      if (additions.length > 0) {
        setCloudLogPhotos((prev) => {
          const seen = new Set(prev.map((item) => item.id));
          return [...prev, ...additions.filter((item) => !seen.has(item.id))].sort(
            (a, b) => (a.order ?? 0) - (b.order ?? 0)
          );
        });
      }
      setLogPhotosCursor(nextSnap.docs[nextSnap.docs.length - 1] ?? null);
      setHasMoreLogPhotos(nextSnap.docs.length === PAGE_SIZE);
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.LIST, 'logPhotos');
      } catch {
        // Keep currently loaded log photos visible
      }
    } finally {
      setLoadingMoreLogPhotos(false);
    }
  };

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
    const mergedInitial = INITIAL_PROJECTS.map((project) => {
      const override = cloudMap.get(project.id);
      return override
        ? {
            ...override,
            buildProjectId: override.buildProjectId || project.buildProjectId || DEFAULT_BUILD_PROJECT_ID,
          }
        : project;
    });
    const extraCloud = cloudProjects
      .filter((project) => !initialIds.has(project.id))
      .map((project) => ({
        ...project,
        buildProjectId: project.buildProjectId || DEFAULT_BUILD_PROJECT_ID,
      }))
      .sort((a, b) => a.index.localeCompare(b.index));
    return [...mergedInitial, ...extraCloud];
  }, [cloudProjects]);

  const { activeBuildProjects, removedBuiltInBuildProjects } = useMemo(() => {
    const cloudMap = new Map(cloudBuildProjects.map((proj) => [proj.id, proj]));
    const initialIds = new Set(INITIAL_BUILD_PROJECTS.map((proj) => proj.id));

    const mergedBuiltIns: BuildCollection[] = INITIAL_BUILD_PROJECTS.map((def) => {
      const override = cloudMap.get(def.id);
      if (override) {
        return {
          ...def,
          ...override,
          description: override.description ?? def.description,
          coverImageUrl: override.coverImageUrl ?? def.coverImageUrl ?? '',
          order: typeof override.order === 'number' ? override.order : def.order,
          hidden: Boolean(override.hidden),
          removed: Boolean(override.removed),
          isBuiltIn: true,
          isCustom: true,
        };
      }
      return {
        ...def,
        hidden: false,
        removed: false,
        isBuiltIn: true,
        isCustom: false,
      };
    });

    const customOnes: BuildCollection[] = cloudBuildProjects
      .filter((proj) => !initialIds.has(proj.id))
      .map((proj, idx) => ({
        ...proj,
        description: proj.description ?? '',
        coverImageUrl: proj.coverImageUrl ?? '',
        order: typeof proj.order === 'number' ? proj.order : INITIAL_BUILD_PROJECTS.length + idx,
        hidden: Boolean(proj.hidden),
        removed: Boolean(proj.removed),
        isBuiltIn: false,
        isCustom: true,
      }));

    const combined = [...mergedBuiltIns, ...customOnes].sort((a, b) => {
      const orderA = typeof a.order === 'number' ? a.order : 999;
      const orderB = typeof b.order === 'number' ? b.order : 999;
      if (orderA !== orderB) return orderA - orderB;
      return a.name.localeCompare(b.name);
    });

    return {
      activeBuildProjects: combined.filter((proj) => !proj.removed),
      removedBuiltInBuildProjects: combined.filter((proj) => proj.isBuiltIn && proj.removed),
    };
  }, [cloudBuildProjects]);

  const displayedBuildProjects = useMemo(
    () => (isOwner ? activeBuildProjects : activeBuildProjects.filter((proj) => !proj.hidden)),
    [activeBuildProjects, isOwner]
  );

  const allLogPhotos = useMemo(() => {
    const cloudIds = new Set(cloudLogPhotos.map((item) => item.id));
    const seedRemaining = INITIAL_LOG_PHOTOS.filter((item) => !cloudIds.has(item.id));
    return [...seedRemaining, ...cloudLogPhotos].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }, [cloudLogPhotos]);

  const activeBuildProject = useMemo(() => {
    if (activeBuildView === 'grid') return null;
    return displayedBuildProjects.find((proj) => proj.id === activeBuildView) ?? null;
  }, [activeBuildView, displayedBuildProjects]);

  const effectiveBuildView = activeBuildView === 'grid' ? 'grid' : activeBuildProject ? activeBuildProject.id : 'grid';

  const activeBuildEntries = useMemo(() => {
    if (!activeBuildProject) return [];
    return allProjects
      .filter((entry) => (entry.buildProjectId || DEFAULT_BUILD_PROJECT_ID) === activeBuildProject.id)
      .sort((a, b) => a.index.localeCompare(b.index));
  }, [allProjects, activeBuildProject]);

  const activeLightboxPhoto =
    lightboxIndex !== null && contactSheetPhotos[lightboxIndex]
      ? contactSheetPhotos[lightboxIndex]
      : null;

  const getLogPhotosForEntry = (entryId: string) =>
    allLogPhotos.filter((item) => item.logEntryId === entryId);

  const editingLogPhotos = useMemo(() => {
    if (!editingProject) return [];
    return allLogPhotos.filter((item) => item.logEntryId === editingProject.id);
  }, [editingProject, allLogPhotos]);

  const getBuildEntryCount = (buildProjectId: string) =>
    allProjects.filter(
      (entry) => (entry.buildProjectId || DEFAULT_BUILD_PROJECT_ID) === buildProjectId
    ).length;

  const getBuildPhotoCount = (buildProjectId: string) =>
    allLogPhotos.filter((photo) => photo.buildProjectId === buildProjectId).length;

  const getBuildCover = (proj: BuildCollection): string => {
    if (proj.coverImageUrl) return proj.coverImageUrl;
    const firstLogPhoto = allLogPhotos.find((photo) => photo.buildProjectId === proj.id);
    if (firstLogPhoto) return firstLogPhoto.imageUrl;
    return proj.id === DEFAULT_BUILD_PROJECT_ID ? ENGINE_DETAIL_IMAGE_URL : '';
  };

  const openLogPhotoLightbox = (entry: BuildProject, photos: LogEntryPhoto[], clickedIndex: number) => {
    const parentProject = activeBuildProjects.find(
      (proj) => proj.id === (entry.buildProjectId || DEFAULT_BUILD_PROJECT_ID)
    );
    const mapped: PhotoFrame[] = photos.map((item, idx) => ({
      id: item.id,
      title: entry.title,
      category: parentProject?.name ?? 'Build Log',
      location: entry.category,
      region: entry.status,
      date: entry.date,
      imageUrl: item.imageUrl,
      alt: item.caption || `${entry.title} — photo ${idx + 1}`,
      caption: item.caption || entry.notes,
      exif: {
        camera: 'Build Log',
        lens: `${entry.hours}`,
        aperture: entry.weightDelta,
        shutter: entry.index,
        iso: 'LOG',
      },
      isCustom: false,
    }));
    setLightboxIndex(null);
    setLogLightbox({ photos: mapped, index: clickedIndex });
  };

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

  const handleOpenManageBuildProjects = (projectId?: string | null) => {
    if (!isOwner) return;
    setProjectsDrawerEditId(projectId ?? null);
    setProjectsDrawerOpen(true);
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
    setProjectsDrawerOpen(false);
    setProjectsDrawerEditId(null);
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

  const isCategoryPublic = (categoryName: string): boolean => {
    const match = activeCollections.find(
      (cat) => cat.name.toLowerCase() === categoryName.toLowerCase()
    );
    return match ? !match.hidden && !match.removed : true;
  };

  const isBuildProjectPublic = (buildProjectId: string): boolean => {
    const match = activeBuildProjects.find((proj) => proj.id === buildProjectId);
    return match ? !match.hidden && !match.removed : true;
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
    // Keep built-in override docs readable so visitors still see the hidden/removed flag
    // instead of falling back to the hardcoded starter collection; custom hidden collections are truly private.
    const nextIsPublic = category.isBuiltIn ? true : !nextHidden && !nextRemoved;

    if (existingCloud) {
      const updates = {
        name: nextName,
        description: nextDescription,
        coverImageUrl: nextCover,
        order: nextOrder,
        hidden: nextHidden,
        removed: nextRemoved,
        isPublic: nextIsPublic,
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
      isPublic: nextIsPublic,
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
          isPublic: nextIsPublic,
          authorId: currentUser.uid,
          isCustom: true,
        },
      ]);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `categories/${category.id}`);
    }
  };

  const handleUpdatePhoto = async (
    photo: Omit<PhotoFrame, 'authorId' | 'createdAt' | 'isPublic'>,
    explicitIsPublic?: boolean
  ) => {
    if (!isOwner || !currentUser) {
      throw new Error('Unauthorized');
    }
    const nextIsPublic =
      typeof explicitIsPublic === 'boolean' ? explicitIsPublic : isCategoryPublic(photo.category);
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
        isPublic: nextIsPublic,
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
                  isPublic: nextIsPublic,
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
      isPublic: nextIsPublic,
      authorId: currentUser.uid,
      createdAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'photos', photo.id), payload);
      setCloudPhotos((prev) => [
        { ...photo, isPublic: nextIsPublic, authorId: currentUser.uid, isCustom: true },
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
        await handleUpdatePhoto({ ...photo, category: newName }, !category.hidden);
      }
      if (activeView.toLowerCase() === oldName.toLowerCase()) {
        setActiveView(newName);
      }
    }
  };

  const handleToggleCategoryVisibility = async (category: FrameCategory) => {
    const nextHidden = !category.hidden;
    await persistCategoryFields(category, { hidden: nextHidden });

    // Cascade privacy flag to all cloud photos inside this category
    const matchingCloudPhotos = cloudPhotos.filter(
      (photo) => photo.category.toLowerCase() === category.name.toLowerCase()
    );
    for (const photo of matchingCloudPhotos) {
      if (photo.isPublic !== !nextHidden) {
        try {
          await updateDoc(doc(db, 'photos', photo.id), { isPublic: !nextHidden });
          setCloudPhotos((prev) =>
            prev.map((item) =>
              item.id === photo.id ? { ...item, isPublic: !nextHidden } : item
            )
          );
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, `photos/${photo.id}`);
        }
      }
    }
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
      // Restore visibility for orphaned cloud photos so they remain visible in All Frames
      const matchingCloudPhotos = cloudPhotos.filter(
        (photo) =>
          photo.category.toLowerCase() === category.name.toLowerCase() && photo.isPublic === false
      );
      for (const photo of matchingCloudPhotos) {
        await updateDoc(doc(db, 'photos', photo.id), { isPublic: true });
        setCloudPhotos((prev) =>
          prev.map((item) => (item.id === photo.id ? { ...item, isPublic: true } : item))
        );
      }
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

    const affectedPhotos = allPhotos.filter(
      (photo) => photo.category.toLowerCase() === category.name.toLowerCase()
    );
    for (const photo of affectedPhotos) {
      if (category.name !== def.name || photo.isPublic === false) {
        await handleUpdatePhoto({ ...photo, category: def.name }, true);
      }
    }
    if (category.name !== def.name && activeView.toLowerCase() === category.name.toLowerCase()) {
      setActiveView(def.name);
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
    const nextIsPublic = isCategoryPublic(photo.category);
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
      isPublic: nextIsPublic,
      authorId: currentUser.uid,
      createdAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'photos', photo.id), payload);
      setCloudPhotos((prev) => [
        { ...photo, isPublic: nextIsPublic, authorId: currentUser.uid, isCustom: true },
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

  const persistBuildProjectFields = async (
    project: BuildCollection,
    patch: {
      name?: string;
      description?: string;
      status?: BuildCollectionStatus;
      coverImageUrl?: string;
      order?: number;
      hidden?: boolean;
      removed?: boolean;
    }
  ) => {
    if (!isOwner || !currentUser) {
      throw new Error('Unauthorized');
    }
    const existingCloud = cloudBuildProjects.find((item) => item.id === project.id);
    const nextName = (patch.name ?? project.name).trim().slice(0, 48);
    const nextDescription = (patch.description ?? project.description ?? '').trim().slice(0, 240);
    const nextStatus = patch.status ?? project.status;
    const nextCover = (patch.coverImageUrl ?? project.coverImageUrl ?? '').trim();
    const nextOrder =
      typeof patch.order === 'number'
        ? Math.max(0, Math.min(1000, patch.order))
        : typeof project.order === 'number'
          ? project.order
          : 0;
    const nextHidden = typeof patch.hidden === 'boolean' ? patch.hidden : Boolean(project.hidden);
    const nextRemoved =
      typeof patch.removed === 'boolean' ? patch.removed : Boolean(project.removed);
    // Keep built-in override docs readable so visitors still see the hidden/removed flag
    // instead of falling back to the hardcoded starter build project; custom hidden projects are truly private.
    const nextIsPublic = project.isBuiltIn ? true : !nextHidden && !nextRemoved;

    if (existingCloud) {
      const updates = {
        name: nextName,
        description: nextDescription,
        status: nextStatus,
        coverImageUrl: nextCover,
        order: nextOrder,
        hidden: nextHidden,
        removed: nextRemoved,
        isPublic: nextIsPublic,
      };
      try {
        await updateDoc(doc(db, 'buildProjects', project.id), updates);
        setCloudBuildProjects((prev) =>
          prev.map((item) =>
            item.id === project.id ? { ...item, ...updates, isCustom: true } : item
          )
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `buildProjects/${project.id}`);
      }
      return;
    }

    const payload = {
      id: project.id,
      name: nextName,
      description: nextDescription,
      status: nextStatus,
      coverImageUrl: nextCover,
      order: nextOrder,
      hidden: nextHidden,
      removed: nextRemoved,
      isPublic: nextIsPublic,
      authorId: currentUser.uid,
      createdAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'buildProjects', project.id), payload);
      setCloudBuildProjects((prev) => [
        ...prev,
        {
          id: project.id,
          name: nextName,
          description: nextDescription,
          status: nextStatus,
          coverImageUrl: nextCover,
          order: nextOrder,
          hidden: nextHidden,
          removed: nextRemoved,
          isPublic: nextIsPublic,
          authorId: currentUser.uid,
          isCustom: true,
        },
      ]);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `buildProjects/${project.id}`);
    }
  };

  const handleAddBuildProject = async (input: {
    name: string;
    description?: string;
    status: BuildCollectionStatus;
    coverImageUrl?: string;
  }): Promise<string> => {
    if (!isOwner || !currentUser) {
      throw new Error('Unauthorized');
    }
    const name = input.name.trim().slice(0, 48);
    if (!name) throw new Error('Project name is required.');
    const description = (input.description ?? '').trim().slice(0, 240);
    const coverImageUrl = (input.coverImageUrl ?? '').trim();
    const maxOrder = activeBuildProjects.reduce(
      (max, item) => Math.max(max, typeof item.order === 'number' ? item.order : 0),
      -1
    );
    const nextOrder = Math.min(1000, maxOrder + 1);
    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40);
    const id = `build_${Date.now()}${slug ? `_${slug}` : ''}`;

    const payload = {
      id,
      name,
      description,
      status: input.status,
      coverImageUrl,
      order: nextOrder,
      hidden: false,
      removed: false,
      isPublic: true,
      authorId: currentUser.uid,
      createdAt: serverTimestamp(),
    };

    try {
      await setDoc(doc(db, 'buildProjects', id), payload);
      setCloudBuildProjects((prev) => [
        ...prev,
        {
          id,
          name,
          description,
          status: input.status,
          coverImageUrl,
          order: nextOrder,
          hidden: false,
          removed: false,
          isPublic: true,
          authorId: currentUser.uid,
          isCustom: true,
        },
      ]);
      return id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `buildProjects/${id}`);
    }
  };

  const handleUpdateBuildProject = async (
    project: BuildCollection,
    updates: {
      name: string;
      description: string;
      status: BuildCollectionStatus;
      coverImageUrl: string;
    }
  ) => {
    await persistBuildProjectFields(project, updates);
  };

  const handleToggleBuildProjectVisibility = async (project: BuildCollection) => {
    const nextHidden = !project.hidden;
    await persistBuildProjectFields(project, { hidden: nextHidden });

    // Cascade privacy flag to all cloud log entries and log photos inside this build project
    const matchingEntries = cloudProjects.filter(
      (entry) => (entry.buildProjectId || DEFAULT_BUILD_PROJECT_ID) === project.id
    );
    for (const entry of matchingEntries) {
      if (entry.isPublic !== !nextHidden) {
        try {
          await updateDoc(doc(db, 'projects', entry.id), { isPublic: !nextHidden });
          setCloudProjects((prev) =>
            prev.map((item) =>
              item.id === entry.id ? { ...item, isPublic: !nextHidden } : item
            )
          );
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, `projects/${entry.id}`);
        }
      }
    }

    const matchingLogPhotos = cloudLogPhotos.filter((photo) => photo.buildProjectId === project.id);
    for (const photo of matchingLogPhotos) {
      if (photo.isPublic !== !nextHidden) {
        try {
          await updateDoc(doc(db, 'logPhotos', photo.id), { isPublic: !nextHidden });
          setCloudLogPhotos((prev) =>
            prev.map((item) =>
              item.id === photo.id ? { ...item, isPublic: !nextHidden } : item
            )
          );
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, `logPhotos/${photo.id}`);
        }
      }
    }
  };

  const handleReorderBuildProjects = async (orderedActive: BuildCollection[]) => {
    for (let idx = 0; idx < orderedActive.length; idx += 1) {
      const item = orderedActive[idx];
      if (item.order !== idx) {
        await persistBuildProjectFields(item, { order: idx });
      }
    }
  };

  const handleDeleteBuildProject = async (project: BuildCollection) => {
    if (!isOwner) return;
    if (project.isBuiltIn) {
      await persistBuildProjectFields(project, { removed: true });
      if (activeBuildView === project.id) setActiveBuildView('grid');
      return;
    }
    try {
      await deleteDoc(doc(db, 'buildProjects', project.id));
      setCloudBuildProjects((prev) => prev.filter((item) => item.id !== project.id));
      if (activeBuildView === project.id) setActiveBuildView('grid');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `buildProjects/${project.id}`);
    }
  };

  const handleResetBuiltInBuildProject = async (project: BuildCollection) => {
    if (!isOwner || !project.isBuiltIn) return;
    try {
      await deleteDoc(doc(db, 'buildProjects', project.id));
      setCloudBuildProjects((prev) => prev.filter((item) => item.id !== project.id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `buildProjects/${project.id}`);
    }
  };

  const handleRestoreBuiltInBuildProject = async (project: BuildCollection) => {
    await persistBuildProjectFields(project, { removed: false, hidden: false });
  };

  const syncLogPhotos = async (
    logEntryId: string,
    buildProjectId: string,
    drafts: LogPhotoDraft[],
    removedIds: string[],
    isPublic: boolean
  ) => {
    if (!isOwner || !currentUser) return;

    // Delete removed cloud log photos
    for (const removedId of removedIds) {
      const existsInCloud = cloudLogPhotos.some((item) => item.id === removedId);
      if (!existsInCloud) continue;
      try {
        await deleteDoc(doc(db, 'logPhotos', removedId));
        setCloudLogPhotos((prev) => prev.filter((item) => item.id !== removedId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `logPhotos/${removedId}`);
      }
    }

    // Create new or update existing photos
    for (let idx = 0; idx < drafts.length; idx += 1) {
      const draft = drafts[idx];
      const caption = draft.caption.trim().slice(0, 240);
      if (draft.isExisting && draft.id) {
        const existingCloud = cloudLogPhotos.find((item) => item.id === draft.id);
        if (existingCloud) {
          if (
            (existingCloud.caption ?? '') !== caption ||
            (existingCloud.order ?? 0) !== idx ||
            existingCloud.buildProjectId !== buildProjectId ||
            existingCloud.isPublic !== isPublic
          ) {
            try {
              await updateDoc(doc(db, 'logPhotos', draft.id), {
                caption,
                order: idx,
                buildProjectId,
                logEntryId,
                isPublic,
              });
              setCloudLogPhotos((prev) =>
                prev.map((item) =>
                  item.id === draft.id
                    ? { ...item, caption, order: idx, buildProjectId, logEntryId, isPublic }
                    : item
                )
              );
            } catch (error) {
              handleFirestoreError(error, OperationType.UPDATE, `logPhotos/${draft.id}`);
            }
          }
          continue;
        }
        // Built-in seed photo edited (if caption/order changed, persist override using same ID)
        const seedPhoto = INITIAL_LOG_PHOTOS.find((item) => item.id === draft.id);
        if (
          seedPhoto &&
          (seedPhoto.caption ?? '') === caption &&
          (seedPhoto.order ?? 0) === idx &&
          isPublic
        ) {
          continue;
        }
      }

      const photoId =
        draft.isExisting && draft.id
          ? draft.id
          : `logphoto_${Date.now()}_${idx}`;
      const payload = {
        id: photoId,
        logEntryId,
        buildProjectId,
        imageUrl: draft.imageUrl,
        caption,
        order: idx,
        isPublic,
        authorId: currentUser.uid,
        createdAt: serverTimestamp(),
      };
      try {
        await setDoc(doc(db, 'logPhotos', photoId), payload);
        setCloudLogPhotos((prev) => [
          ...prev.filter((item) => item.id !== photoId),
          {
            id: photoId,
            logEntryId,
            buildProjectId,
            imageUrl: draft.imageUrl,
            caption,
            order: idx,
            isPublic,
            authorId: currentUser.uid,
            isCustom: true,
          },
        ]);
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `logPhotos/${photoId}`);
      }
    }
  };

  const handleAddProject = async (
    project: Omit<BuildProject, 'authorId' | 'createdAt' | 'isPublic'>,
    logPhotos: LogPhotoDraft[]
  ) => {
    if (!isOwner || !currentUser) {
      throw new Error('Unauthorized');
    }
    const buildProjectId = project.buildProjectId || DEFAULT_BUILD_PROJECT_ID;
    const nextIsPublic = isBuildProjectPublic(buildProjectId);
    const payload = {
      id: project.id,
      buildProjectId,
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
      isPublic: nextIsPublic,
      authorId: currentUser.uid,
      createdAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'projects', project.id), payload);
      setCloudProjects((prev) => [
        ...prev,
        {
          ...project,
          buildProjectId,
          isPublic: nextIsPublic,
          authorId: currentUser.uid,
          isCustom: true,
        },
      ]);
      await syncLogPhotos(project.id, buildProjectId, logPhotos, [], nextIsPublic);
      setActiveBuildView(buildProjectId);
      setExpandedProjectId(project.id);
      document.getElementById('projects')?.scrollIntoView({ behavior: 'smooth' });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `projects/${project.id}`);
    }
  };

  const handleUpdateProject = async (
    project: Omit<BuildProject, 'authorId' | 'createdAt' | 'isPublic'>,
    logPhotos: LogPhotoDraft[],
    removedPhotoIds: string[]
  ) => {
    if (!isOwner || !currentUser) {
      throw new Error('Unauthorized');
    }
    const buildProjectId = project.buildProjectId || DEFAULT_BUILD_PROJECT_ID;
    const nextIsPublic = isBuildProjectPublic(buildProjectId);
    const existingCloud = cloudProjects.find((item) => item.id === project.id);
    if (existingCloud) {
      const updates = {
        buildProjectId,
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
        isPublic: nextIsPublic,
      };
      try {
        await updateDoc(doc(db, 'projects', project.id), updates);
        setCloudProjects((prev) =>
          prev.map((item) =>
            item.id === project.id ? { ...item, ...updates, isCustom: true } : item
          )
        );
        await syncLogPhotos(project.id, buildProjectId, logPhotos, removedPhotoIds, nextIsPublic);
        setActiveBuildView(buildProjectId);
        setExpandedProjectId(project.id);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `projects/${project.id}`);
      }
      return;
    }

    const payload = {
      id: project.id,
      buildProjectId,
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
      isPublic: nextIsPublic,
      authorId: currentUser.uid,
      createdAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'projects', project.id), payload);
      setCloudProjects((prev) => [
        ...prev,
        {
          ...project,
          buildProjectId,
          isPublic: nextIsPublic,
          authorId: currentUser.uid,
          isCustom: true,
        },
      ]);
      await syncLogPhotos(project.id, buildProjectId, logPhotos, removedPhotoIds, nextIsPublic);
      setActiveBuildView(buildProjectId);
      setExpandedProjectId(project.id);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `projects/${project.id}`);
    }
  };

  const handleDeleteCustomProject = async (id: string) => {
    if (!isOwner) return;
    const isBuiltInEntry = INITIAL_PROJECTS.some((item) => item.id === id);
    try {
      await deleteDoc(doc(db, 'projects', id));
      setCloudProjects((prev) => prev.filter((item) => item.id !== id));

      // Remove orphaned cloud log photos only when deleting a custom entry (not when resetting a starter entry)
      if (!isBuiltInEntry) {
        const orphanIds = new Set(
          cloudLogPhotos.filter((item) => item.logEntryId === id).map((item) => item.id)
        );
        try {
          const orphanSnap = await getDocs(
            query(collection(db, 'logPhotos'), where('logEntryId', '==', id), limit(100))
          );
          orphanSnap.docs.forEach((snapshot) => orphanIds.add(snapshot.id));
        } catch {
          // Proceed with deleting any already-loaded orphan IDs
        }

        for (const photoId of orphanIds) {
          await deleteDoc(doc(db, 'logPhotos', photoId));
        }
        if (orphanIds.size > 0) {
          setCloudLogPhotos((prev) => prev.filter((item) => !orphanIds.has(item.id)));
        }
      }

      if (expandedProjectId === id) {
        setExpandedProjectId(INITIAL_PROJECTS[0].id);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `projects/${id}`);
    }
  };

  const handleDeleteLogPhoto = async (photo: LogEntryPhoto) => {
    if (!isOwner || !photo.isCustom) return;
    try {
      await deleteDoc(doc(db, 'logPhotos', photo.id));
      setCloudLogPhotos((prev) => prev.filter((item) => item.id !== photo.id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `logPhotos/${photo.id}`);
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
                    {displayedBuildProjects.length}{' '}
                    {displayedBuildProjects.length === 1 ? 'build project' : 'build projects'}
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

              {hasMorePhotos && (
                <div className="mt-10 flex justify-center">
                  <button
                    type="button"
                    disabled={loadingMorePhotos}
                    onClick={() => void handleLoadMorePhotos()}
                    className="px-5 py-2.5 text-xs font-medium text-[#EEF7F8] bg-[#123B45] hover:bg-[#174752] border border-[#A2E0E8]/18 rounded-xl transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {loadingMorePhotos ? 'Loading more frames...' : 'Load more frames'}
                  </button>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Build Projects Cover Grid & Per-Project Logbook (mirrors Collections style) */}
        <section
          id="projects"
          className="border-t border-[#A2E0E8]/14 bg-[#0E3038]/68 backdrop-blur-[1px] scroll-mt-16"
        >
          <div className="max-w-[1360px] mx-auto px-5 sm:px-8 py-16 sm:py-20 lg:py-24">
            {/* Compact Build Projects Strip */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#A2E0E8]/14">
              <div
                role="tablist"
                aria-label="Build projects"
                className="flex items-center gap-5 sm:gap-6 overflow-x-auto no-scrollbar -mb-px"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={effectiveBuildView === 'grid'}
                  onClick={() => setActiveBuildView('grid')}
                  className={`relative pb-3 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    effectiveBuildView === 'grid'
                      ? 'text-[#EEF7F8]'
                      : 'text-[#83AEB5] hover:text-[#D9EEF0]'
                  }`}
                >
                  Build Projects
                  <span className="ml-1.5 font-mono text-xs tabular-nums text-[#83AEB5]">
                    {displayedBuildProjects.length}
                  </span>
                  {effectiveBuildView === 'grid' && (
                    <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#D93848] rounded-full" />
                  )}
                </button>

                <span aria-hidden="true" className="w-px h-3.5 bg-[#A2E0E8]/20 mb-3 shrink-0" />

                {displayedBuildProjects.map((proj) => {
                  const isActive = effectiveBuildView === proj.id;
                  const entryCount = getBuildEntryCount(proj.id);
                  return (
                    <button
                      key={proj.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => {
                        setActiveBuildView(proj.id);
                        const firstEntry = allProjects.find(
                          (entry) =>
                            (entry.buildProjectId || DEFAULT_BUILD_PROJECT_ID) === proj.id
                        );
                        setExpandedProjectId(firstEntry?.id ?? '');
                      }}
                      className={`relative pb-3 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isActive
                          ? 'text-[#EEF7F8]'
                          : proj.hidden
                            ? 'text-[#83AEB5]/60 hover:text-[#B4D3D8]'
                            : 'text-[#83AEB5] hover:text-[#D9EEF0]'
                      }`}
                    >
                      {proj.name}
                      <span className="ml-1.5 font-mono text-xs tabular-nums text-[#83AEB5]/80">
                        {entryCount}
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
                    onClick={() => handleOpenManageBuildProjects(null)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-[#EEF7F8] bg-[#174752] hover:bg-[#1E5966] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                    Manage Projects
                  </button>
                </div>
              )}
            </div>

            {effectiveBuildView === 'grid' ? (
              /* VIEW 1: Build Projects Cover Grid */
              <div className="pt-8 sm:pt-10">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
                  <div>
                    <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#EEF7F8]">
                      Build Projects
                    </h2>
                    <p className="text-sm text-[#B4D3D8] mt-2">
                      Select a project to open its full logbook, parts list, and progress photos.
                    </p>
                  </div>
                  {isOwner && (
                    <button
                      type="button"
                      onClick={() => handleOpenManageBuildProjects(null)}
                      className="self-start sm:self-auto inline-flex items-center gap-1.5 text-xs font-medium text-[#CCE4E8] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      Add Build Project
                    </button>
                  )}
                </div>

                {displayedBuildProjects.length === 0 ? (
                  <div className="rounded-3xl bg-[#123B45]/55 p-12 text-center">
                    <p className="text-sm text-[#B4D3D8] mb-4">
                      No build projects published yet.
                    </p>
                    {isOwner && (
                      <button
                        type="button"
                        onClick={() => handleOpenManageBuildProjects(null)}
                        className="px-4 py-2 text-xs font-semibold text-white bg-[#D93848] hover:bg-[#C02B3A] rounded-lg transition-colors cursor-pointer"
                      >
                        Create First Build Project
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
                    {displayedBuildProjects.map((proj, idx) => {
                      const entryCount = getBuildEntryCount(proj.id);
                      const photoCount = getBuildPhotoCount(proj.id);
                      const coverUrl = getBuildCover(proj);
                      const spanClass = getCollectionCardSpan(idx, displayedBuildProjects.length);
                      const heightClass = getCollectionCardHeight(
                        idx,
                        displayedBuildProjects.length
                      );

                      return (
                        <div
                          key={proj.id}
                          className={`group relative rounded-[26px] overflow-hidden bg-[#0A252C]/80 photo-edge-blend-alt ${spanClass} ${heightClass} ${
                            proj.hidden ? 'opacity-65 ring-1 ring-[#A2E0E8]/20' : ''
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setActiveBuildView(proj.id);
                              const firstEntry = allProjects.find(
                                (entry) =>
                                  (entry.buildProjectId || DEFAULT_BUILD_PROJECT_ID) === proj.id
                              );
                              setExpandedProjectId(firstEntry?.id ?? '');
                            }}
                            aria-label={`Open ${proj.name} build logbook (${entryCount} entries)`}
                            className="relative w-full h-full text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D93848]"
                          >
                            {coverUrl ? (
                              <SafeImage
                                src={coverUrl}
                                alt={`${proj.name} build project cover`}
                                fallbackTitle={proj.name}
                                className="w-full h-full object-cover object-center photo-feathered-mask transition-transform duration-300 ease-out group-hover:scale-[1.03]"
                              />
                            ) : (
                              <div className="w-full h-full bg-gradient-to-br from-[#123B45] to-[#0A252C]" />
                            )}
                            <div
                              className="absolute inset-0 pointer-events-none"
                              style={{
                                background:
                                  'radial-gradient(ellipse 92% 88% at 50% 48%, transparent 48%, rgba(14, 48, 56, 0.85) 100%)',
                              }}
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-[#0E3038]/95 via-[#0E3038]/30 to-transparent pointer-events-none" />

                            <div className="absolute bottom-0 inset-x-0 p-6 sm:p-7 flex items-end justify-between gap-4 pr-16">
                              <div className="min-w-0">
                                <h3 className="text-xl sm:text-2xl font-semibold text-[#EEF7F8] tracking-tight truncate">
                                  {proj.name}
                                </h3>
                                <p className="text-xs text-[#CCE4E8] mt-1.5 line-clamp-1">
                                  <span className="font-mono tabular-nums">
                                    {String(entryCount).padStart(2, '0')}{' '}
                                    {entryCount === 1 ? 'log entry' : 'log entries'}
                                  </span>
                                  {photoCount > 0 && (
                                    <>
                                      <span aria-hidden="true" className="mx-1.5 text-[#A2E0E8]/45">
                                        ·
                                      </span>
                                      <span className="font-mono tabular-nums">
                                        {photoCount} {photoCount === 1 ? 'photo' : 'photos'}
                                      </span>
                                    </>
                                  )}
                                  <span aria-hidden="true" className="mx-1.5 text-[#A2E0E8]/45">
                                    ·
                                  </span>
                                  {proj.status}
                                  {proj.hidden && (
                                    <>
                                      <span aria-hidden="true" className="mx-1.5 text-[#A2E0E8]/45">
                                        ·
                                      </span>
                                      <span className="inline-flex items-center gap-1 text-[#FCA5A5]">
                                        <EyeOff className="w-3 h-3" aria-hidden="true" />
                                        Hidden
                                      </span>
                                    </>
                                  )}
                                  {proj.description && (
                                    <>
                                      <span aria-hidden="true" className="mx-1.5 text-[#A2E0E8]/45">
                                        ·
                                      </span>
                                      {proj.description}
                                    </>
                                  )}
                                </p>
                              </div>
                            </div>
                          </button>

                          {isOwner ? (
                            <button
                              type="button"
                              onClick={() => handleOpenManageBuildProjects(proj.id)}
                              aria-label={`Edit ${proj.name} build project`}
                              title={`Edit ${proj.name}`}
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
              /* VIEW 2: Selected Build Project Logbook */
              activeBuildProject && (
                <div className="pt-8 sm:pt-10">
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => setActiveBuildView('grid')}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#83AEB5] hover:text-[#EEF7F8] transition-colors mb-3 cursor-pointer"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                        All Build Projects
                      </button>
                      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#EEF7F8]">
                          {activeBuildProject.name}
                        </h2>
                        <span className="font-mono text-xs tabular-nums text-[#83AEB5]">
                          {activeBuildProject.status}
                          <span aria-hidden="true" className="mx-1.5 text-[#A2E0E8]/35">·</span>
                          {String(activeBuildEntries.length).padStart(2, '0')}{' '}
                          {activeBuildEntries.length === 1 ? 'entry' : 'entries'}
                        </span>
                        {activeBuildProject.hidden && (
                          <span className="inline-flex items-center gap-1 text-xs text-[#FCA5A5]">
                            <EyeOff className="w-3 h-3" aria-hidden="true" />
                            Hidden from visitors
                          </span>
                        )}
                      </div>
                      {activeBuildProject.description && (
                        <p className="text-sm text-[#B4D3D8] mt-2 max-w-[62ch]">
                          {activeBuildProject.description}
                        </p>
                      )}
                    </div>

                    {isOwner && (
                      <div className="flex items-center gap-2.5 shrink-0 self-start sm:self-end">
                        <button
                          type="button"
                          onClick={() => handleOpenManageBuildProjects(activeBuildProject.id)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#EEF7F8] bg-[#174752] hover:bg-[#1E5966] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                          Edit Project
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenAddModal('project')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#D93848] hover:bg-[#C02B3A] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                          Add Log Entry
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
                    {/* Sticky Project Cover Anchor */}
                    <div className="lg:col-span-5 lg:sticky lg:top-24">
                      <div className="relative rounded-[28px] overflow-hidden bg-[#0E3038] aspect-[4/3] lg:aspect-[3/4] max-h-[560px] w-full photo-edge-blend-alt">
                        {getBuildCover(activeBuildProject) ? (
                          <SafeImage
                            src={getBuildCover(activeBuildProject)}
                            alt={`${activeBuildProject.name} cover photograph`}
                            fallbackTitle={activeBuildProject.name}
                            className="w-full h-full object-cover object-center photo-feathered-mask-soft"
                          />
                        ) : (
                          <div className="w-full h-full bg-gradient-to-br from-[#123B45] to-[#0A252C]" />
                        )}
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
                            {activeBuildProject.name} Logbook
                          </p>
                          <p className="text-xs text-[#CCE4E8] mt-1 font-mono tabular-nums">
                            {activeBuildEntries.length}{' '}
                            {activeBuildEntries.length === 1 ? 'entry' : 'entries'} ·{' '}
                            {getBuildPhotoCount(activeBuildProject.id)}{' '}
                            {getBuildPhotoCount(activeBuildProject.id) === 1
                              ? 'log photo'
                              : 'log photos'}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Expandable Logbook Entries */}
                    <div className="lg:col-span-7">
                      {activeBuildEntries.length === 0 ? (
                        <div className="rounded-3xl bg-[#123B45]/55 p-12 text-center border border-[#A2E0E8]/12">
                          <p className="text-sm text-[#B4D3D8] mb-4">
                            No logbook entries in {activeBuildProject.name} yet.
                          </p>
                          {isOwner && (
                            <button
                              type="button"
                              onClick={() => handleOpenAddModal('project')}
                              className="px-4 py-2 text-xs font-semibold text-white bg-[#D93848] hover:bg-[#C02B3A] rounded-lg transition-colors cursor-pointer"
                            >
                              Add First Log Entry
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className="divide-y divide-[#A2E0E8]/14 border-y border-[#A2E0E8]/14">
                          {activeBuildEntries.map((entry) => {
                            const isOpen = expandedProjectId === entry.id;
                            const entryPhotos = getLogPhotosForEntry(entry.id);
                            return (
                              <div key={entry.id} className="py-5 sm:py-6">
                                <button
                                  type="button"
                                  onClick={() => setExpandedProjectId(isOpen ? '' : entry.id)}
                                  aria-expanded={isOpen}
                                  className="w-full flex items-start justify-between gap-4 text-left cursor-pointer group"
                                >
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#B4D3D8] mb-1.5">
                                      <span className="font-mono tabular-nums text-[#EEF7F8]">
                                        {entry.index}.
                                      </span>
                                      <span>{entry.category}</span>
                                      <span aria-hidden="true">·</span>
                                      <span>{entry.status}</span>
                                      <span aria-hidden="true">·</span>
                                      <span className="font-mono tabular-nums">{entry.date}</span>
                                      {entryPhotos.length > 0 && (
                                        <>
                                          <span aria-hidden="true">·</span>
                                          <span className="font-mono tabular-nums text-[#9EE2EC]">
                                            {entryPhotos.length}{' '}
                                            {entryPhotos.length === 1 ? 'photo' : 'photos'}
                                          </span>
                                        </>
                                      )}
                                    </div>
                                    <h3 className="text-lg sm:text-xl font-semibold text-[#EEF7F8] group-hover:text-[#F48791] transition-colors tracking-tight">
                                      {entry.title}
                                    </h3>
                                    <p className="text-sm text-[#B4D3D8] mt-1.5 leading-relaxed">
                                      {entry.summary}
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
                                      {entry.notes}
                                    </p>

                                    <div className="flex flex-wrap gap-x-8 gap-y-3 text-xs">
                                      <div>
                                        <span className="text-[#83AEB5] block mb-0.5">
                                          Bench Time
                                        </span>
                                        <span className="font-mono tabular-nums text-[#EEF7F8]">
                                          {entry.hours}
                                        </span>
                                      </div>
                                      <div>
                                        <span className="text-[#83AEB5] block mb-0.5">
                                          Weight Delta
                                        </span>
                                        <span className="font-mono tabular-nums text-[#EEF7F8]">
                                          {entry.weightDelta}
                                        </span>
                                      </div>
                                      <div>
                                        <span className="text-[#83AEB5] block mb-0.5">Status</span>
                                        <span className="text-[#EEF7F8]">{entry.status}</span>
                                      </div>
                                    </div>

                                    <div>
                                      <p className="text-xs text-[#83AEB5] mb-2">
                                        Parts &amp; Steps
                                      </p>
                                      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-sm text-[#CCE4E8]">
                                        {entry.parts.map((part, idx) => (
                                          <li
                                            key={`${part}-${idx}`}
                                            className="flex items-start gap-2"
                                          >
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

                                    {/* Log Entry Photos */}
                                    {entryPhotos.length > 0 && (
                                      <div className="space-y-2.5">
                                        <p className="text-xs text-[#83AEB5]">
                                          Entry Photos ({entryPhotos.length})
                                        </p>
                                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                                          {entryPhotos.map((photo, photoIdx) => (
                                            <div key={photo.id} className="group relative">
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  openLogPhotoLightbox(entry, entryPhotos, photoIdx)
                                                }
                                                className="w-full text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D93848] rounded-xl"
                                              >
                                                <div className="aspect-[4/3] w-full rounded-xl overflow-hidden bg-[#0A252C] photo-edge-blend-alt">
                                                  <SafeImage
                                                    src={photo.imageUrl}
                                                    alt={photo.caption || entry.title}
                                                    className="w-full h-full object-cover photo-feathered-mask transition-transform duration-300 group-hover:scale-[1.04]"
                                                  />
                                                </div>
                                                {photo.caption && (
                                                  <p className="mt-1.5 text-[11px] text-[#83AEB5] line-clamp-1">
                                                    {photo.caption}
                                                  </p>
                                                )}
                                              </button>
                                              {isOwner && photo.isCustom && (
                                                <button
                                                  type="button"
                                                  onClick={() => void handleDeleteLogPhoto(photo)}
                                                  title="Remove photo"
                                                  aria-label="Remove log photo"
                                                  className="absolute top-2 right-2 p-1.5 bg-[#0A252C]/80 text-[#FCA5A5] hover:text-red-200 hover:bg-red-950/90 rounded-lg opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
                                                >
                                                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                                </button>
                                              )}
                                            </div>
                                          ))}
                                        </div>
                                      </div>
                                    )}

                                    {isOwner && (
                                      <div className="pt-2 flex flex-wrap items-center gap-5">
                                        <button
                                          type="button"
                                          onClick={() => handleOpenEditProject(entry)}
                                          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#EEF7F8] hover:text-[#F48791] transition-colors cursor-pointer"
                                        >
                                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                                          Edit entry &amp; photos
                                        </button>
                                        {entry.isCustom && (
                                          <button
                                            type="button"
                                            onClick={() => void handleDeleteCustomProject(entry.id)}
                                            className="inline-flex items-center gap-1.5 text-xs text-[#FCA5A5] hover:text-red-200 cursor-pointer"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                            {INITIAL_PROJECTS.some((item) => item.id === entry.id)
                                              ? 'Reset to default'
                                              : 'Remove log entry'}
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
                      )}

                      {(hasMoreProjects || hasMoreLogPhotos) && (
                        <div className="mt-8 flex flex-wrap justify-center gap-3">
                          {hasMoreProjects && (
                            <button
                              type="button"
                              disabled={loadingMoreProjects}
                              onClick={() => void handleLoadMoreProjects()}
                              className="px-5 py-2 text-xs font-medium text-[#EEF7F8] bg-[#123B45] hover:bg-[#174752] border border-[#A2E0E8]/18 rounded-xl transition-colors cursor-pointer disabled:opacity-60"
                            >
                              {loadingMoreProjects ? 'Loading entries...' : 'Load more log entries'}
                            </button>
                          )}
                          {hasMoreLogPhotos && (
                            <button
                              type="button"
                              disabled={loadingMoreLogPhotos}
                              onClick={() => void handleLoadMoreLogPhotos()}
                              className="px-5 py-2 text-xs font-medium text-[#EEF7F8] bg-[#123B45] hover:bg-[#174752] border border-[#A2E0E8]/18 rounded-xl transition-colors cursor-pointer disabled:opacity-60"
                            >
                              {loadingMoreLogPhotos ? 'Loading photos...' : 'Load more entry photos'}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )
            )}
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
        photo={
          logLightbox ? logLightbox.photos[logLightbox.index] ?? null : activeLightboxPhoto
        }
        photos={logLightbox ? logLightbox.photos : contactSheetPhotos}
        currentIndex={logLightbox ? logLightbox.index : (lightboxIndex ?? 0)}
        onClose={() => {
          setLightboxIndex(null);
          setLogLightbox(null);
        }}
        onSelectIndex={(index) => {
          if (logLightbox) {
            setLogLightbox({ ...logLightbox, index });
          } else {
            setLightboxIndex(index);
          }
        }}
        onPrev={() => {
          if (logLightbox) {
            setLogLightbox({
              ...logLightbox,
              index:
                (logLightbox.index - 1 + logLightbox.photos.length) %
                logLightbox.photos.length,
            });
          } else {
            setLightboxIndex((prev) =>
              prev === null
                ? null
                : (prev - 1 + contactSheetPhotos.length) % contactSheetPhotos.length
            );
          }
        }}
        onNext={() => {
          if (logLightbox) {
            setLogLightbox({
              ...logLightbox,
              index: (logLightbox.index + 1) % logLightbox.photos.length,
            });
          } else {
            setLightboxIndex((prev) =>
              prev === null ? null : (prev + 1) % contactSheetPhotos.length
            );
          }
        }}
        onEdit={!logLightbox && isOwner ? handleOpenEditPhoto : undefined}
        onDeleteCustom={
          !logLightbox && isOwner ? (id) => void handleDeleteCustomPhoto(id) : undefined
        }
        isBuiltInPhoto={(id) => INITIAL_PHOTOS.some((item) => item.id === id)}
        detailsHeading={logLightbox ? 'Log Entry Details' : undefined}
        detailItems={
          logLightbox && logLightbox.photos[logLightbox.index]
            ? [
                {
                  label: 'Status',
                  value: logLightbox.photos[logLightbox.index].region,
                },
                {
                  label: 'Bench Time',
                  value: logLightbox.photos[logLightbox.index].exif.lens,
                  tabular: true,
                },
                {
                  label: 'Weight Delta',
                  value: logLightbox.photos[logLightbox.index].exif.aperture,
                  tabular: true,
                },
                {
                  label: 'Build Date',
                  value: logLightbox.photos[logLightbox.index].date,
                  tabular: true,
                },
              ]
            : undefined
        }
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
        <ManageBuildProjectsDrawer
          isOpen={projectsDrawerOpen}
          projects={activeBuildProjects}
          removedBuiltIns={removedBuiltInBuildProjects}
          allLogEntries={allProjects}
          allLogPhotos={allLogPhotos}
          allGalleryPhotos={allPhotos}
          defaultBuildProjectId={DEFAULT_BUILD_PROJECT_ID}
          initialEditProjectId={projectsDrawerEditId}
          onClose={() => {
            setProjectsDrawerOpen(false);
            setProjectsDrawerEditId(null);
          }}
          onAddProjectCollection={handleAddBuildProject}
          onUpdateProjectCollection={handleUpdateBuildProject}
          onToggleVisibility={handleToggleBuildProjectVisibility}
          onReorderProjects={handleReorderBuildProjects}
          onDeleteProjectCollection={handleDeleteBuildProject}
          onResetBuiltIn={handleResetBuiltInBuildProject}
          onRestoreBuiltIn={handleRestoreBuiltInBuildProject}
        />
      )}

      {isOwner && (
        <AddEntryModal
          isOpen={modalOpen}
          initialTab={modalInitialTab}
          editingProject={editingProject}
          editingPhoto={editingPhoto}
          defaultPhotoCategory={activeCollection?.name}
          defaultBuildProjectId={activeBuildProject?.id ?? DEFAULT_BUILD_PROJECT_ID}
          buildProjects={activeBuildProjects}
          editingLogPhotos={editingLogPhotos}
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
          nextProjectIndex={
            activeBuildProject ? activeBuildEntries.length + 1 : allProjects.length + 1
          }
        />
      )}
    </div>
  );
}
