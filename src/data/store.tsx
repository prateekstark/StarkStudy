import bundledPackRaw from '@/content/pack.json';
import { grade, isDue, todayKey } from '@/data/scheduler';
import { load, save } from '@/data/storage';
import { DEFAULT_SYNC_URL, fetchRemotePack, mergePackIntoState } from '@/data/sync';
import type { Card, Folder, Grade, PackData, Srs, StudyState, SyncStatus, ThemeMode } from '@/types';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react';

const KEY = 'starkstudy.v1';
const SEED_VERSION = 2;

const bundledPack = bundledPackRaw as PackData;

interface AddFolderAction {
  type: 'addFolder';
  name: string;
  parentId: string | null;
  subject: StudyState['folders'][string]['subject'];
  id?: string;
}

type Action =
  | { type: 'hydrate'; state: StudyState }
  | { type: 'grade'; cardId: string; g: Grade; now: number }
  | { type: 'undoGrade'; cardId: string; prevSrs: Srs | undefined; dayKey: string; prevDayCount: number }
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

function seedState(): StudyState {
  const empty: StudyState = {
    folders: {},
    cards: {},
    srs: {},
    settings: {
      newPerDay: 20,
      theme: 'dark',
      syncUrl: DEFAULT_SYNC_URL,
    },
    dayLog: {},
    deletedIds: [],
    packVersion: 0,
    seededVersion: SEED_VERSION,
  };
  return mergePackIntoState(empty, bundledPack).next;
}

function migrateSavedState(parsed: Partial<StudyState>): StudyState {
  const base: StudyState = {
    folders: parsed.folders ?? {},
    cards: parsed.cards ?? {},
    srs: parsed.srs ?? {},
    settings: {
      newPerDay: parsed.settings?.newPerDay ?? 20,
      theme: parsed.settings?.theme === 'light' ? 'light' : 'dark',
      syncUrl: parsed.settings?.syncUrl?.trim() || DEFAULT_SYNC_URL,
    },
    dayLog: parsed.dayLog ?? {},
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
      return {
        ...state,
        srs: { ...state.srs, [cardId]: grade(state.srs[cardId], g, now) },
        dayLog: { ...state.dayLog, [dk]: (state.dayLog[dk] ?? 0) + 1 },
      };
    }
    case 'undoGrade': {
      const srs = { ...state.srs };
      if (action.prevSrs) srs[action.cardId] = action.prevSrs;
      else delete srs[action.cardId];
      const dayLog = { ...state.dayLog };
      if (action.prevDayCount > 0) dayLog[action.dayKey] = action.prevDayCount;
      else delete dayLog[action.dayKey];
      return { ...state, srs, dayLog };
    }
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
      const doomed = new Set(subtreeIds(state, action.id));
      const folders = { ...state.folders };
      const cards = { ...state.cards };
      const srs = { ...state.srs };
      const deletedSet = new Set(state.deletedIds ?? []);
      for (const id of doomed) {
        if (fromPack(id)) deletedSet.add(id);
        delete folders[id];
        for (const c of Object.values(cards)) {
          if (c.folderId === id) {
            if (fromPack(c.id)) deletedSet.add(c.id);
            delete cards[c.id];
            delete srs[c.id];
          }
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
      return { ...state, srs: {}, dayLog: {} };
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

function subtreeIds(state: StudyState, folderId: string): string[] {
  const out = [folderId];
  for (const f of Object.values(state.folders)) {
    if (f.parentId === folderId) out.push(...subtreeIds(state, f.id));
  }
  return out;
}

export function folderCards(state: StudyState, folderId: string): Card[] {
  return Object.values(state.cards).filter((c) => c.folderId === folderId);
}

export function subtreeCardIds(state: StudyState, folderId: string): string[] {
  const ids = new Set(subtreeIds(state, folderId));
  return Object.values(state.cards)
    .filter((c) => ids.has(c.folderId))
    .map((c) => c.id);
}

export function dueCount(state: StudyState, folderId: string, now = Date.now()): number {
  const ids = new Set(subtreeCardIds(state, folderId));
  let n = 0;
  for (const id of ids) {
    if (isDue(state.srs[id], now)) n++;
  }
  return n;
}

export function subtreeCounts(state: StudyState, folderId: string) {
  const ids = subtreeCardIds(state, folderId);
  const now = Date.now();
  let due = 0;
  let strong = 0;
  let weak = 0;
  for (const id of ids) {
    const s = state.srs[id];
    if (!s || s.due <= now) due++;
    if (s && s.ivl >= 21) strong++;
    if (s && (s.lapses >= 2 || (s.ivl > 0 && s.ivl < 1))) weak++;
  }
  return { total: ids.length, due, strong, weak };
}

export interface QueueItem {
  card: Card;
  isNew: boolean;
}

/** Reviews due first, then unseen cards up to the daily new limit. */
export function buildQueue(state: StudyState, folderId: string | null, now = Date.now()): QueueItem[] {
  const scope = folderId ? subtreeCardIds(state, folderId) : Object.keys(state.cards);
  const set = new Set(scope);
  const today = todayKey(new Date(now));
  let introducedToday = 0;
  for (const id of set) {
    const s = state.srs[id];
    if (s && s.reps > 0 && todayKey(new Date(s.first)) === today) introducedToday++;
  }
  const review: QueueItem[] = [];
  const fresh: QueueItem[] = [];
  for (const id of set) {
    const card = state.cards[id];
    if (!card) continue;
    const s = state.srs[id];
    if (s) {
      if (s.due <= now) review.push({ card, isNew: false });
    } else {
      fresh.push({ card, isNew: true });
    }
  }
  const freshAllowed = Math.max(0, state.settings.newPerDay - introducedToday);
  review.sort((a, b) => (state.srs[a.card.id]?.due ?? 0) - (state.srs[b.card.id]?.due ?? 0));
  fresh.sort((a, b) => a.card.createdAt - b.card.createdAt || a.card.id.localeCompare(b.card.id));
  return [...review, ...fresh.slice(0, freshAllowed)];
}

interface Ctx {
  state: StudyState;
  ready: boolean;
  dispatch: React.Dispatch<Action>;
  sync: SyncStatus;
  syncNow: () => Promise<void>;
}

const StoreContext = createContext<Ctx | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(reducer, null, seedState);
  const [ready, setReady] = useState(false);
  const [sync, setSync] = useState<SyncStatus>({ phase: 'idle' });
  const hydrated = useRef(false);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    (async () => {
      const raw = await load(KEY);
      if (raw) {
        try {
          const parsed = JSON.parse(raw) as Partial<StudyState>;
          if (parsed && parsed.cards && parsed.folders) {
            dispatch({ type: 'hydrate', state: migrateSavedState(parsed) });
          }
        } catch {
          // corrupt save: keep seeded state
        }
      }
      hydrated.current = true;
      setReady(true);
    })();
  }, []);

  useEffect(() => {
    if (!ready || !hydrated.current) return;
    const t = setTimeout(() => {
      void save(KEY, JSON.stringify(state));
    }, 300);
    return () => clearTimeout(t);
  }, [state, ready]);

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
    () => ({ state, ready, dispatch, sync, syncNow }),
    [state, ready, sync, syncNow],
  );
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): Ctx {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore outside StoreProvider');
  return ctx;
}
