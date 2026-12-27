import bundledPackRaw from '@/content/pack.json';
import { DEFAULT_RETENTION, examTime, grade, nextExam, pullBeforeExam, recallAfter, studyDaysBetween, todayKey, upgradeSrs, type ScheduleOptions } from '@/data/scheduler';
import { cardIdsIn, descendantIds } from '@/data/stats';
import { load, save } from '@/data/storage';
import { DEFAULT_SYNC_URL, fetchRemotePack, mergePackIntoState } from '@/data/sync';
import type {
  Card,
  Confidence,
  ExamDates,
  Folder,
  Grade,
  MainsAttempt,
  MockResult,
  PackData,
  SavedSession,
  Settings,
  Srs,
  StudyState,
  SyncStatus,
  ThemeMode,
} from '@/types';
import { AppState } from 'react-native';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react';

/** Single-file save used before v2; read once to carry progress over, never written. */
const KEY_V1 = 'starkstudy.v1';
/** Cards and folders: large, rarely changes. */
const KEY_LIBRARY = 'starkstudy.v2.library';
/** Schedules, logs and settings: small, saved after every grade. */
const KEY_PROGRESS = 'starkstudy.v2.progress';
/** Copy of the last progress file that loaded cleanly. */
const KEY_PROGRESS_BACKUP = 'starkstudy.v2.progress.bak';
const SEED_VERSION = 3;
const REVLOG_MAX = 6000;
const SESSIONS_MAX = 3;
/** Longer gaps are breaks, not study time. */
const MAX_CARD_MS = 120_000;

const bundledPack = bundledPackRaw as PackData;

interface AddFolderAction {
  type: 'addFolder';
  name: string;
  parentId: string | null;
  subject: StudyState['folders'][string]['subject'];
  id?: string;
}

/** Everything one grade changes, so undo can put it back exactly. */
export interface GradeSnapshot {
  cardId: string;
  srs: Srs | undefined;
  dayKey: string;
  dayCount: number | undefined;
  dayMs: number | undefined;
  revlog: StudyState['revlog'];
}

export function snapshot(state: StudyState, cardId: string, now: number): GradeSnapshot {
  const dayKey = todayKey(new Date(now));
  return {
    cardId,
    srs: state.srs[cardId],
    dayKey,
    dayCount: state.dayLog[dayKey],
    dayMs: state.dayMs[dayKey],
    revlog: state.revlog,
  };
}

export function scheduleOptions(state: StudyState, cardId: string, now = Date.now()): ScheduleOptions {
  return {
    retention: state.settings.retention,
    exam: nextExam(state.settings.exams, now)?.at,
    seed: cardId,
  };
}

type Action =
  | { type: 'hydrate'; state: StudyState }
  | { type: 'grade'; cardId: string; g: Grade; now: number; ms?: number; conf?: Confidence; cram?: boolean }
  | { type: 'undoGrade'; before: GradeSnapshot }
  | { type: 'setHook'; cardId: string; text: string }
  | { type: 'saveSession'; session: SavedSession }
  | { type: 'logMock'; result: MockResult; missed: string[] }
  | { type: 'logMains'; attempt: MainsAttempt }
  | { type: 'toggleFocus'; folderId: string }
  | { type: 'setExams'; exams: ExamDates }
  | { type: 'setSetting'; patch: Partial<Pick<Settings, 'retention' | 'autoPace' | 'confidence' | 'noNonsense'>> }
  | { type: 'toggleStar'; cardId: string }
  | AddFolderAction
  | { type: 'renameFolder'; id: string; name: string }
  | { type: 'deleteFolder'; id: string }
  | { type: 'addCards'; folderId: string; items: Array<{ q: string; a: string; note?: string; tag?: string }> }
  | { type: 'updateCard'; id: string; patch: Partial<Pick<Card, 'q' | 'a' | 'note' | 'tag' | 'needsAnswer'>> }
  | { type: 'deleteCard'; id: string }
  | { type: 'setNewPerDay'; value: number }
  | { type: 'setTheme'; theme: ThemeMode }
  | { type: 'setSyncUrl'; url: string }
  | { type: 'applyPack'; pack: PackData; syncedAt: number }
  | { type: 'resetProgress' };

function readSettings(raw: Partial<Settings> | undefined): Settings {
  const retention = Number(raw?.retention);
  const exams: ExamDates = {};
  if (examTime(raw?.exams?.prelims)) exams.prelims = raw?.exams?.prelims;
  if (examTime(raw?.exams?.mains)) exams.mains = raw?.exams?.mains;
  return {
    newPerDay: raw?.newPerDay ?? 20,
    theme: raw?.theme === 'light' ? 'light' : 'dark',
    syncUrl: raw?.syncUrl?.trim() || DEFAULT_SYNC_URL,
    retention: retention >= 0.8 && retention <= 0.97 ? retention : DEFAULT_RETENTION,
    exams,
    autoPace: raw?.autoPace ?? false,
    confidence: raw?.confidence ?? true,
    noNonsense: raw?.noNonsense ?? false,
    focus: Array.isArray(raw?.focus) ? raw.focus : [],
  };
}

function seedState(): StudyState {
  const empty: StudyState = {
    folders: {},
    cards: {},
    srs: {},
    settings: readSettings(undefined),
    dayLog: {},
    dayMs: {},
    revlog: [],
    hooks: {},
    mocks: [],
    mains: [],
    sessions: [],
    deletedIds: [],
    packVersion: 0,
    seededVersion: SEED_VERSION,
  };
  return mergePackIntoState(empty, bundledPack).next;
}

/** Accepts any earlier save, including SM-2 schedules, and fills in what is missing. */
function migrateSavedState(parsed: Partial<StudyState>): StudyState {
  const base: StudyState = {
    folders: parsed.folders ?? {},
    cards: parsed.cards ?? {},
    srs: Object.fromEntries(Object.entries(parsed.srs ?? {}).map(([id, srs]) => [id, upgradeSrs(srs)])),
    settings: readSettings(parsed.settings),
    dayLog: parsed.dayLog ?? {},
    dayMs: parsed.dayMs ?? {},
    revlog: Array.isArray(parsed.revlog) ? parsed.revlog : [],
    hooks: parsed.hooks ?? {},
    mocks: Array.isArray(parsed.mocks) ? parsed.mocks : [],
    mains: Array.isArray(parsed.mains) ? parsed.mains : [],
    sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
    deletedIds: Array.isArray(parsed.deletedIds) ? parsed.deletedIds : [],
    packVersion: typeof parsed.packVersion === 'number' ? parsed.packVersion : 1,
    packUpdatedAt: parsed.packUpdatedAt,
    packSummary: parsed.packSummary,
    lastSyncedAt: parsed.lastSyncedAt,
    seededVersion: SEED_VERSION,
  };

  // Automatically fold in bundled pack updates (e.g. after an app update) without losing progress
  if (bundledPack.version > base.packVersion) {
    return mergePackIntoState(base, bundledPack).next;
  }
  return base;
}

function reducer(state: StudyState, action: Action): StudyState {
  switch (action.type) {
    case 'hydrate':
      return action.state;
    case 'grade': {
      const { cardId, g, now } = action;
      const dk = todayKey(new Date(now));
      const dayLog = { ...state.dayLog, [dk]: (state.dayLog[dk] ?? 0) + 1 };
      const spent = Math.max(0, Math.min(MAX_CARD_MS, action.ms ?? 0));
      const dayMs = { ...state.dayMs, [dk]: (state.dayMs[dk] ?? 0) + spent };
      if (action.cram) return { ...state, dayLog, dayMs };
      const prev = state.srs[cardId];
      const elapsed = prev ? studyDaysBetween(prev.last, now) : 0;
      const predicted = prev && elapsed > 0 ? Math.round(recallAfter(elapsed, prev.s) * 100) : -1;
      return {
        ...state,
        srs: { ...state.srs, [cardId]: grade(prev, g, now, scheduleOptions(state, cardId, now)) },
        dayLog,
        dayMs,
        revlog: [...state.revlog.slice(1 - REVLOG_MAX), [now, cardId, g, predicted, action.conf ?? -1]],
      };
    }
    case 'undoGrade': {
      const { before } = action;
      const put = <V,>(map: Record<string, V>, key: string, value: V | undefined) => {
        const next = { ...map };
        if (value === undefined) delete next[key];
        else next[key] = value;
        return next;
      };
      return {
        ...state,
        srs: put(state.srs, before.cardId, before.srs),
        dayLog: put(state.dayLog, before.dayKey, before.dayCount),
        dayMs: put(state.dayMs, before.dayKey, before.dayMs),
        revlog: before.revlog,
      };
    }
    case 'setHook':
      if (!action.text.trim()) {
        const hooks = { ...state.hooks };
        delete hooks[action.cardId];
        return { ...state, hooks };
      }
      return { ...state, hooks: { ...state.hooks, [action.cardId]: action.text.trim() } };
    case 'saveSession': {
      // An empty list of cards means the run is finished or was discarded.
      const rest = state.sessions.filter((s) => s.id !== action.session.id);
      return { ...state, sessions: action.session.ids.length ? [action.session, ...rest].slice(0, SESSIONS_MAX) : rest };
    }
    case 'logMock': {
      // Missed cards already in rotation come due now; unseen ones stay new.
      const srs = { ...state.srs };
      for (const id of action.missed) {
        if (srs[id] && srs[id].due > action.result.t) srs[id] = { ...srs[id], due: action.result.t };
      }
      const dk = todayKey(new Date(action.result.t));
      return {
        ...state,
        srs,
        mocks: [...state.mocks, action.result].slice(-200),
        dayMs: { ...state.dayMs, [dk]: (state.dayMs[dk] ?? 0) + action.result.ms },
      };
    }
    case 'logMains': {
      const dk = todayKey(new Date(action.attempt.t));
      return {
        ...state,
        mains: [...state.mains, action.attempt].slice(-500),
        dayMs: { ...state.dayMs, [dk]: (state.dayMs[dk] ?? 0) + action.attempt.ms },
      };
    }
    case 'toggleFocus': {
      const focus = state.settings.focus.includes(action.folderId)
        ? state.settings.focus.filter((id) => id !== action.folderId)
        : [...state.settings.focus, action.folderId];
      return { ...state, settings: { ...state.settings, focus } };
    }
    case 'setExams': {
      const next = { ...state, settings: readSettings({ ...state.settings, exams: action.exams }) };
      const now = Date.now();
      const srs = Object.fromEntries(
        Object.entries(state.srs).map(([id, s]) => [id, pullBeforeExam(s, now, scheduleOptions(next, id, now))]),
      );
      return { ...next, srs };
    }
    case 'setSetting':
      return { ...state, settings: readSettings({ ...state.settings, ...action.patch }) };
    case 'toggleStar': {
      const c = state.cards[action.cardId];
      if (!c) return state;
      return {
        ...state,
        cards: { ...state.cards, [c.id]: { ...c, starred: !c.starred } },
      };
    }
    case 'addFolder': {
      const id = action.id ?? `u-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
      const folder: Folder = {
        id,
        name: action.name.trim(),
        parentId: action.parentId,
        subject: action.subject,
        source: 'user',
        createdAt: Date.now(),
      };
      return { ...state, folders: { ...state.folders, [id]: folder } };
    }
    case 'renameFolder': {
      const f = state.folders[action.id];
      const trimmed = action.name.trim();
      if (!f || !trimmed) return state;
      return {
        ...state,
        folders: { ...state.folders, [action.id]: { ...f, name: trimmed, source: 'user' } },
      };
    }
    case 'deleteFolder': {
      const doomed = new Set(descendantIds(state, action.id));
      const folders = { ...state.folders };
      const cards = { ...state.cards };
      const srs = { ...state.srs };
      const deletedSet = new Set(state.deletedIds ?? []);
      for (const id of doomed) {
        if (fromPack(id)) deletedSet.add(id);
        delete folders[id];
        for (const cardId of cardIdsIn(state, [id])) {
          if (fromPack(cardId)) deletedSet.add(cardId);
          delete cards[cardId];
          delete srs[cardId];
        }
      }
      return { ...state, folders, cards, srs, deletedIds: Array.from(deletedSet) };
    }
    case 'addCards': {
      const cards = { ...state.cards };
      const now = Date.now();
      action.items.forEach((item, i) => {
        const id = `u-${now.toString(36)}-${i}-${Math.floor(Math.random() * 1e6).toString(36)}`;
        cards[id] = {
          id,
          folderId: action.folderId,
          q: item.q,
          a: item.a,
          note: item.note?.trim() || undefined,
          tag: item.tag?.trim() || undefined,
          needsAnswer: item.a.trim() ? undefined : true,
          source: 'user',
          createdAt: now,
        };
      });
      return { ...state, cards };
    }
    case 'updateCard': {
      const c = state.cards[action.id];
      if (!c) return state;
      const next: Card = { ...c, ...action.patch, source: 'user' };
      if (next.a.trim() !== '') delete (next as Partial<Card>).needsAnswer;
      return { ...state, cards: { ...state.cards, [action.id]: next } };
    }
    case 'deleteCard': {
      const existing = state.cards[action.id];
      const cards = { ...state.cards };
      const srs = { ...state.srs };
      delete cards[action.id];
      delete srs[action.id];
      const deletedIds =
        existing && fromPack(action.id)
          ? Array.from(new Set([...(state.deletedIds ?? []), action.id]))
          : state.deletedIds;
      return { ...state, cards, srs, deletedIds };
    }
    case 'setNewPerDay':
      return {
        ...state,
        settings: { ...state.settings, newPerDay: Math.max(0, Math.min(500, action.value || 0)) },
      };
    case 'setTheme':
      return {
        ...state,
        settings: { ...state.settings, theme: action.theme },
      };
    case 'setSyncUrl':
      return {
        ...state,
        settings: { ...state.settings, syncUrl: action.url.trim() || DEFAULT_SYNC_URL },
      };
    case 'applyPack':
      return mergePackIntoState(state, action.pack, action.syncedAt).next;
    case 'resetProgress':
      return { ...state, srs: {}, dayLog: {}, dayMs: {}, revlog: [], mocks: [], mains: [], sessions: [] };
  }
}

/**
 * True for folders/cards that originated in the deck pack. Editing or renaming one flips its
 * `source` to 'user', so the ID prefix (user-made items are always `u-…`) is the reliable
 * signal for whether a deletion needs a tombstone to stop sync re-adding it.
 */
function fromPack(id: string): boolean {
  return !id.startsWith('u-');
}

type Library = Pick<StudyState, 'folders' | 'cards' | 'deletedIds' | 'packVersion' | 'packUpdatedAt' | 'packSummary' | 'lastSyncedAt'>;

function splitState(state: StudyState): { library: Library; progress: Omit<StudyState, keyof Library> } {
  const { folders, cards, deletedIds, packVersion, packUpdatedAt, packSummary, lastSyncedAt, ...progress } = state;
  return {
    library: { folders, cards, deletedIds, packVersion, packUpdatedAt, packSummary, lastSyncedAt },
    progress,
  };
}

async function readJson(key: string): Promise<Partial<StudyState> | null> {
  try {
    const raw = await load(key);
    const parsed = raw ? (JSON.parse(raw) as Partial<StudyState>) : null;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

async function loadSaved(): Promise<StudyState | null> {
  const old = async () => {
    const v1 = await readJson(KEY_V1);
    return v1?.cards && v1.folders ? v1 : null;
  };
  let library = await readJson(KEY_LIBRARY);
  let progress = await readJson(KEY_PROGRESS);
  if (progress?.srs) {
    void save(KEY_PROGRESS_BACKUP, JSON.stringify(progress)).catch(() => {});
  } else {
    progress = await readJson(KEY_PROGRESS_BACKUP);
  }
  if (!library?.cards || !library.folders) library = (await old()) ?? (progress ? seedState() : null);
  if (!library) return null;
  return migrateSavedState({ ...library, ...(progress ?? (await old()) ?? {}), ...splitState(library as StudyState).library });
}

/** Whole save as text, for a backup file. */
export function exportState(state: StudyState): string {
  return JSON.stringify({ app: 'starkstudy', savedAt: new Date().toISOString(), ...state });
}

/** Reads a backup file; throws with a readable reason when it is not one. */
export function importState(text: string): StudyState {
  let parsed: Partial<StudyState>;
  try {
    parsed = JSON.parse(text) as Partial<StudyState>;
  } catch {
    throw new Error('That file is not a StarkStudy backup.');
  }
  if (!parsed?.cards || !parsed.folders || !parsed.srs) throw new Error('That file is not a StarkStudy backup.');
  return migrateSavedState(parsed);
}

interface Ctx {
  state: StudyState;
  ready: boolean;
  dispatch: React.Dispatch<Action>;
  sync: SyncStatus;
  syncNow: () => Promise<void>;
  /** Set when the device refused a save. */
  saveFailed: boolean;
}

const StoreContext = createContext<Ctx | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(reducer, null, seedState);
  const [ready, setReady] = useState(false);
  const [sync, setSync] = useState<SyncStatus>({ phase: 'idle' });
  const [saveFailed, setSaveFailed] = useState(false);
  const hydrated = useRef(false);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    (async () => {
      const saved = await loadSaved();
      if (saved) dispatch({ type: 'hydrate', state: saved });
      hydrated.current = true;
      setReady(true);
    })();
  }, []);

  const savedLibrary = useRef<Library | null>(null);
  const savedState = useRef<StudyState | null>(null);
  const persist = useCallback(async () => {
    const current = stateRef.current;
    if (!hydrated.current || savedState.current === current) return;
    const { library, progress } = splitState(current);
    const last = savedLibrary.current;
    const libraryChanged = !last || (Object.keys(library) as Array<keyof Library>).some((k) => last[k] !== library[k]);
    try {
      if (libraryChanged) await save(KEY_LIBRARY, JSON.stringify(library));
      await save(KEY_PROGRESS, JSON.stringify(progress));
      savedLibrary.current = library;
      savedState.current = current;
      setSaveFailed(false);
    } catch {
      setSaveFailed(true);
    }
  }, []);

  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => void persist(), 300);
    return () => clearTimeout(t);
  }, [state, ready, persist]);

  // Leaving the app must not lose the last grade.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next !== 'active') void persist();
    });
    return () => sub.remove();
  }, [persist]);

  const syncNow = useCallback(async () => {
    const current = stateRef.current;
    setSync({ phase: 'syncing', message: 'Checking for deck updates…' });
    try {
      const remote = await fetchRemotePack(current.settings.syncUrl || DEFAULT_SYNC_URL);
      const now = Date.now();
      const preview = mergePackIntoState(current, remote, now);
      dispatch({ type: 'applyPack', pack: remote, syncedAt: now });

      if (preview.addedCards > 0 || preview.updatedCards > 0 || preview.addedFolders > 0) {
        const parts: string[] = [];
        if (preview.addedCards > 0) parts.push(`+${preview.addedCards} new card${preview.addedCards === 1 ? '' : 's'}`);
        if (preview.updatedCards > 0) parts.push(`${preview.updatedCards} updated`);
        if (preview.addedFolders > 0) parts.push(`+${preview.addedFolders} folder${preview.addedFolders === 1 ? '' : 's'}`);
        setSync({
          phase: 'updated',
          lastCheckedAt: now,
          addedCards: preview.addedCards,
          updatedCards: preview.updatedCards,
          addedFolders: preview.addedFolders,
          message: `Synced v${remote.version} — ${parts.join(', ')}.`,
        });
      } else {
        setSync({
          phase: 'up-to-date',
          lastCheckedAt: now,
          addedCards: 0,
          updatedCards: 0,
          addedFolders: 0,
          message: `Already up to date (v${remote.version} · ${remote.cards.length} cards).`,
        });
      }
    } catch (err) {
      setSync({
        phase: 'error',
        lastCheckedAt: Date.now(),
        message: err instanceof Error ? err.message : 'Sync failed. Check your connection.',
      });
    }
  }, []);

  const value = useMemo(
    () => ({ state, ready, dispatch, sync, syncNow, saveFailed }),
    [state, ready, sync, syncNow, saveFailed],
  );
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): Ctx {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore outside StoreProvider');
  return ctx;
}
