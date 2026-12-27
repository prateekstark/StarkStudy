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
  /** FSRS stability: days until recall probability falls to 90%. */
  s: number;
  /** FSRS difficulty, 1 (easy) to 10 (hard). */
  d: number;
  last: number; // epoch ms of the latest review
  ivl: number; // days; 0 means minutes-scale relearn
  due: number; // epoch ms
  reps: number;
  lapses: number;
  first: number; // epoch ms of first grade
}

export interface ExamDates {
  prelims?: string; // 'YYYY-MM-DD'
  mains?: string;
}

export interface Settings {
  newPerDay: number;
  theme: ThemeMode;
  syncUrl: string;
  /** Recall probability the scheduler aims for when a card comes due. */
  retention: number;
  exams: ExamDates;
  /** Set the daily new-card number from the exam date instead of `newPerDay`. */
  autoPace: boolean;
  /** Ask for a confidence call before showing the answer. */
  confidence: boolean;
  /** Full screen and Do Not Disturb while the app is open. */
  noNonsense: boolean;
  /** Folder ids that new cards are drawn from first. */
  focus: string[];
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
  dayMs: Record<string, number>; // 'YYYY-MM-DD' -> study time in ms
  revlog: RevEntry[]; // newest last, capped
  hooks: Record<string, string>; // card id -> the user's own memory hook
  mocks: MockResult[];
  mains: MainsAttempt[];
  sessions: SavedSession[]; // unfinished runs, newest first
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

/** 0 = no idea, 1 = not sure, 2 = sure. */
export type Confidence = 0 | 1 | 2;

/**
 * One review: [time, card id, grade, predicted recall %, confidence].
 * Predicted recall is -1 for a first or same-day review; confidence is -1 when not asked.
 */
export type RevEntry = [number, string, Grade, number, Confidence | -1];

export interface MockResult {
  t: number;
  label: string;
  total: number;
  right: number;
  wrong: number;
  skipped: number;
  ms: number;
}

export interface MainsAttempt {
  t: number;
  cardId: string;
  covered: number;
  total: number;
  ms: number;
}

export type Pool = 'due' | 'all' | 'new' | 'weak' | 'starred' | 'pyq' | 'fading' | 'missing' | 'unchecked';
export type Order = 'smart' | 'shuffle' | 'interleave' | 'sequence';
export type Stage = 'all' | 'prelims' | 'mains';

export interface SessionSpec {
  folder?: string;
  subject?: SubjectId;
  pool: Pool;
  order: Order;
  stage: Stage;
  limit: number; // 0 = no limit
  /** Practice only: grades do not touch the schedule. */
  cram?: boolean;
}

/** A session in progress, kept so a long run can be resumed later. */
export interface SavedSession {
  /** Start time; identifies the session. */
  id: number;
  label: string;
  ids: string[]; // cards still to do, in order
  cram: boolean;
}
