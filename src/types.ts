export type SubjectId = 'GS1' | 'GS2' | 'GS3' | 'GS4' | 'Essay';

export type ThemeMode = 'dark' | 'light';

export interface Folder {
  id: string;
  name: string;
  parentId: string | null;
  subject: SubjectId;
  source?: 'pack' | 'user';
  createdAt: number;
}

export interface Card {
  id: string;
  folderId: string;
  q: string;
  a: string;
  note?: string;
  tag?: string;
  needsAnswer?: boolean;
  starred?: boolean;
  source: 'pack' | 'user';
  createdAt: number;
}

export interface Srs {
  ease: number;
  ivl: number; // days; 0 means minutes-scale relearn
  due: number; // epoch ms
  reps: number;
  lapses: number;
  first: number; // epoch ms of first grade
}

export interface Settings {
  newPerDay: number;
  theme: ThemeMode;
  syncUrl: string;
}

export interface PackFolder {
  id: string;
  name: string;
  parentId: string | null;
  subject: SubjectId;
}

export interface PackCard {
  id: string;
  folderId: string;
  q: string;
  a: string;
  note?: string;
  tag?: string;
  needsAnswer?: boolean;
}

export interface PackData {
  version: number;
  updatedAt?: string;
  summary?: string;
  subjects: SubjectId[];
  folders: PackFolder[];
  cards: PackCard[];
}

export interface SyncStatus {
  phase: 'idle' | 'syncing' | 'updated' | 'up-to-date' | 'error';
  lastCheckedAt?: number;
  addedCards?: number;
  updatedCards?: number;
  addedFolders?: number;
  message?: string;
}

export interface StudyState {
  folders: Record<string, Folder>;
  cards: Record<string, Card>;
  srs: Record<string, Srs>;
  settings: Settings;
  dayLog: Record<string, number>; // 'YYYY-MM-DD' -> reviews done
  deletedIds: string[];
  packVersion: number;
  packUpdatedAt?: string;
  packSummary?: string;
  lastSyncedAt?: number;
  seededVersion: number;
}

export interface DeckCard extends Card {
  srs?: Srs;
}

export type Grade = 0 | 1 | 2 | 3; // Again, Hard, Good, Easy
