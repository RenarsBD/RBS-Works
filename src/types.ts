export const DEFAULT_PHOTO_CATEGORIES = [
  'Alpine',
  'Urban',
  'Coast',
  'Forest',
  'Detail',
] as const;

export type PhotoCategory = string;

export interface FrameCategory {
  id: string;
  name: string;
  description?: string;
  coverImageUrl?: string;
  order?: number;
  hidden?: boolean;
  removed?: boolean;
  isBuiltIn?: boolean;
  isCustom?: boolean;
  isPublic?: boolean;
  authorId?: string;
  createdAt?: unknown;
}

export interface CameraExif {
  camera: string;
  lens: string;
  aperture: string;
  shutter: string;
  iso: string;
}

export interface PhotoFrame {
  id: string;
  title: string;
  category: PhotoCategory;
  location: string;
  region: string;
  date: string;
  imageUrl: string;
  alt: string;
  featuredSpan?: boolean;
  aspectClass?: string;
  caption: string;
  exif: CameraExif;
  coordinates?: string;
  isCustom?: boolean;
  isPublic?: boolean;
  authorId?: string;
  createdAt?: unknown;
}

export type ProjectStatus = 'Completed' | 'Installed' | 'In Progress';

export type BuildCollectionStatus = 'Active Build' | 'Completed' | 'Planning' | 'Archived';

export interface BuildCollection {
  id: string;
  name: string;
  description?: string;
  status: BuildCollectionStatus;
  coverImageUrl?: string;
  order?: number;
  hidden?: boolean;
  removed?: boolean;
  isBuiltIn?: boolean;
  isCustom?: boolean;
  isPublic?: boolean;
  authorId?: string;
  createdAt?: unknown;
}

export interface LogEntryPhoto {
  id: string;
  logEntryId: string;
  buildProjectId: string;
  imageUrl: string;
  caption?: string;
  order?: number;
  isCustom?: boolean;
  isPublic?: boolean;
  authorId?: string;
  createdAt?: unknown;
}

export interface BuildProject {
  id: string;
  buildProjectId?: string;
  index: string;
  title: string;
  category: string;
  status: ProjectStatus;
  date: string;
  hours: string;
  weightDelta: string;
  summary: string;
  notes: string;
  parts: string[];
  isCustom?: boolean;
  isPublic?: boolean;
  authorId?: string;
  createdAt?: unknown;
}

export interface RidingRoute {
  id: string;
  index: string;
  name: string;
  region: string;
  distance: string;
  bestLight: string;
  surface: string;
  filterCategory: PhotoCategory;
  description: string;
}

export interface SpecRow {
  label: string;
  value: string;
}
