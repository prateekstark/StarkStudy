import type { Card, Folder, PackCard, PackData, PackFolder, StudyState, SubjectId } from '@/types';

export const DEFAULT_SYNC_URL =
  'https://raw.githubusercontent.com/prateekstark/StarkStudy/main/content/pack.json';

const VALID_SUBJECTS: Set<string> = new Set(['GS1', 'GS2', 'GS3', 'GS4', 'Essay']);

export function validatePack(raw: unknown): PackData {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Remote deck file is not a valid JSON object.');
  }
  const obj = raw as Record<string, unknown>;
  const version = Number(obj.version);
  if (!Number.isFinite(version) || version < 1) {
    throw new Error('Remote deck is missing a valid version number.');
  }
  if (!Array.isArray(obj.folders) || !Array.isArray(obj.cards)) {
    throw new Error('Remote deck must contain folders and cards arrays.');
  }

  const folders: PackFolder[] = [];
  for (const f of obj.folders) {
    if (!f || typeof f !== 'object') continue;
    const rec = f as Record<string, unknown>;
    if (typeof rec.id !== 'string' || typeof rec.name !== 'string') continue;
    const subj = typeof rec.subject === 'string' && VALID_SUBJECTS.has(rec.subject) ? (rec.subject as SubjectId) : 'GS1';
    folders.push({
      id: rec.id,
      name: rec.name,
      parentId: typeof rec.parentId === 'string' ? rec.parentId : null,
      subject: subj,
    });
  }

  const cards: PackCard[] = [];
  for (const c of obj.cards) {
    if (!c || typeof c !== 'object') continue;
    const rec = c as Record<string, unknown>;
    if (typeof rec.id !== 'string' || typeof rec.folderId !== 'string' || typeof rec.q !== 'string') continue;
    cards.push({
      id: rec.id,
      folderId: rec.folderId,
      q: rec.q,
      a: typeof rec.a === 'string' ? rec.a : '',
      ...(typeof rec.note === 'string' && rec.note.trim() ? { note: rec.note } : {}),
      ...(typeof rec.tag === 'string' && rec.tag.trim() ? { tag: rec.tag } : {}),
      ...(rec.needsAnswer ? { needsAnswer: true } : {}),
    });
  }

  if (folders.length === 0 || cards.length === 0) {
    throw new Error('Remote deck appears empty — sync aborted to protect your library.');
  }

  return {
    version,
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : undefined,
    summary: typeof obj.summary === 'string' ? obj.summary : undefined,
    subjects: ['GS1', 'GS2', 'GS3', 'GS4', 'Essay'],
    folders,
    cards,
  };
}

export async function fetchRemotePack(url: string): Promise<PackData> {
  const cleanUrl = url.trim() || DEFAULT_SYNC_URL;
  const separator = cleanUrl.includes('?') ? '&' : '?';
  const bustedUrl = `${cleanUrl}${separator}_t=${Date.now()}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);

  try {
    const res = await fetch(bustedUrl, {
      method: 'GET',
      headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Could not reach deck source (HTTP ${res.status}).`);
    }
    const text = await res.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error('Deck source returned invalid JSON.');
    }
    return validatePack(parsed);
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Sync timed out after 15 seconds. Check your connection and try again.');
    }
    if (err instanceof Error) throw err;
    throw new Error('Network error while checking for updates.');
  } finally {
    clearTimeout(timeout);
  }
}

export interface MergeResult {
  next: StudyState;
  addedFolders: number;
  updatedFolders: number;
  addedCards: number;
  updatedCards: number;
  changed: boolean;
}

/**
 * Non-destructive deck sync:
 * - Preserves 100% of user review progress (srs), streaks (dayLog), starred flags, and settings.
 * - Preserves all user-created folders/cards and user-edited cards (source === 'user').
 * - Respects user deletions recorded in deletedIds.
 * - Adds new pack folders/cards and refreshes unchanged pack items when updated upstream.
 */
export function mergePackIntoState(
  state: StudyState,
  incoming: PackData,
  syncedAt?: number,
): MergeResult {
  const deleted = new Set(state.deletedIds ?? []);
  const folders: Record<string, Folder> = { ...state.folders };
  const cards: Record<string, Card> = { ...state.cards };
  const now = syncedAt ?? Date.now();

  let addedFolders = 0;
  let updatedFolders = 0;
  let addedCards = 0;
  let updatedCards = 0;

  for (const pf of incoming.folders) {
    if (deleted.has(pf.id)) continue;
    const existing = folders[pf.id];
    if (!existing) {
      folders[pf.id] = {
        id: pf.id,
        name: pf.name,
        parentId: pf.parentId,
        subject: pf.subject,
        source: 'pack',
        createdAt: now,
      };
      addedFolders++;
    } else if (existing.source !== 'user') {
      if (
        existing.name !== pf.name ||
        existing.parentId !== pf.parentId ||
        existing.subject !== pf.subject
      ) {
        folders[pf.id] = {
          ...existing,
          name: pf.name,
          parentId: pf.parentId,
          subject: pf.subject,
        };
        updatedFolders++;
      }
    }
  }

  for (const pc of incoming.cards) {
    if (deleted.has(pc.id) || deleted.has(pc.folderId)) continue;
    if (!folders[pc.folderId]) continue;
    const existing = cards[pc.id];
    const needsAnswer = pc.needsAnswer || !pc.a.trim() ? true : undefined;
    if (!existing) {
      cards[pc.id] = {
        id: pc.id,
        folderId: pc.folderId,
        q: pc.q,
        a: pc.a,
        note: pc.note,
        tag: pc.tag,
        needsAnswer,
        source: 'pack',
        createdAt: now,
      };
      addedCards++;
    } else if (existing.source === 'pack') {
      const same =
        existing.folderId === pc.folderId &&
        existing.q === pc.q &&
        existing.a === pc.a &&
        (existing.note ?? '') === (pc.note ?? '') &&
        (existing.tag ?? '') === (pc.tag ?? '') &&
        Boolean(existing.needsAnswer) === Boolean(needsAnswer);
      if (!same) {
        cards[pc.id] = {
          ...existing,
          folderId: pc.folderId,
          q: pc.q,
          a: pc.a,
          note: pc.note,
          tag: pc.tag,
          needsAnswer,
        };
        updatedCards++;
      }
    }
  }

  const versionAdvanced = incoming.version > (state.packVersion ?? 0);
  const changed = addedFolders > 0 || updatedFolders > 0 || addedCards > 0 || updatedCards > 0 || versionAdvanced;

  const next: StudyState = {
    ...state,
    folders,
    cards,
    packVersion: Math.max(state.packVersion ?? 0, incoming.version),
    packUpdatedAt: incoming.updatedAt ?? state.packUpdatedAt,
    packSummary: incoming.summary ?? state.packSummary,
    lastSyncedAt: syncedAt ?? state.lastSyncedAt,
  };

  return { next, addedFolders, updatedFolders, addedCards, updatedCards, changed };
}
