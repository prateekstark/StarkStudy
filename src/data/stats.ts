import { isWeak, todayKey } from '@/data/scheduler';
import type { Card, Folder, Srs, StudyState, SubjectId } from '@/types';

export function folderPath(state: StudyState, id: string): Folder[] {
  const out: Folder[] = [];
  let cur = state.folders[id];
  let guard = 0;
  while (cur && guard++ < 40) {
    out.unshift(cur);
    cur = cur.parentId ? state.folders[cur.parentId] : (undefined as unknown as Folder);
  }
  return out;
}

/**
 * Lookup tables, rebuilt only when the folder or card map itself changes.
 * Review grades replace `srs`, not these maps, so screens stay fast mid-session.
 */
const childIndex = new WeakMap<StudyState['folders'], Map<string | null, Folder[]>>();
const cardIndex = new WeakMap<StudyState['cards'], Map<string, string[]>>();

function childMap(state: StudyState): Map<string | null, Folder[]> {
  let map = childIndex.get(state.folders);
  if (!map) {
    map = new Map();
    for (const f of Object.values(state.folders)) {
      const list = map.get(f.parentId);
      if (list) list.push(f);
      else map.set(f.parentId, [f]);
    }
    for (const list of map.values()) list.sort((a, b) => a.name.localeCompare(b.name));
    childIndex.set(state.folders, map);
  }
  return map;
}

function cardMap(state: StudyState): Map<string, string[]> {
  let map = cardIndex.get(state.cards);
  if (!map) {
    map = new Map();
    for (const c of Object.values(state.cards)) {
      const list = map.get(c.folderId);
      if (list) list.push(c.id);
      else map.set(c.folderId, [c.id]);
    }
    cardIndex.set(state.cards, map);
  }
  return map;
}

export function childrenOf(state: StudyState, parentId: string | null, subject?: SubjectId): Folder[] {
  const list = childMap(state).get(parentId) ?? [];
  return subject ? list.filter((f) => f.subject === subject) : list;
}

export function rootsOf(state: StudyState, subject: SubjectId): Folder[] {
  return childrenOf(state, null, subject);
}

/** A folder and everything below it, in reading order (parent, then children by name). */
export function descendantIds(state: StudyState, id: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const visit = (fid: string) => {
    if (seen.has(fid)) return;
    seen.add(fid);
    out.push(fid);
    for (const kid of childrenOf(state, fid)) visit(kid.id);
  };
  visit(id);
  return out;
}

export function cardIdsIn(state: StudyState, folderIds: string[]): string[] {
  const map = cardMap(state);
  return folderIds.flatMap((id) => map.get(id) ?? []);
}

export interface Counts {
  total: number;
  /** Studied before and scheduled for now or earlier; unseen cards are in `fresh`. */
  due: number;
  fresh: number;
  weak: number;
  strong: number;
}

export function countIds(state: StudyState, ids: string[], now = Date.now()): Counts {
  let due = 0;
  let fresh = 0;
  let weak = 0;
  let strong = 0;
  for (const id of ids) {
    const s = state.srs[id];
    if (!s || s.reps === 0) {
      fresh++;
      continue;
    }
    if (s.due <= now) due++;
    if (s.s >= 21) strong++;
    if (isWeak(s)) weak++;
  }
  return { total: ids.length, due, fresh, weak, strong };
}

export function folderCounts(state: StudyState, folderId: string, now = Date.now()): Counts {
  return countIds(state, cardIdsIn(state, descendantIds(state, folderId)), now);
}

export function subjectIds(state: StudyState, subject: SubjectId): string[] {
  return rootsOf(state, subject).flatMap((f) => descendantIds(state, f.id));
}

export function subjectCardIds(state: StudyState, subject: SubjectId): string[] {
  return cardIdsIn(state, subjectIds(state, subject));
}

export function subjectCounts(state: StudyState, subject: SubjectId, now = Date.now()): Counts {
  return countIds(state, subjectCardIds(state, subject), now);
}

export function allCounts(state: StudyState, now = Date.now()): Counts {
  return countIds(state, Object.keys(state.cards), now);
}

export interface WeakHit {
  card: Card;
  srs: Srs;
}

/** Cards that keep slipping: lapsed twice or rated very difficult, and not yet stable. */
export function weakCards(state: StudyState, limit = 6, scope?: string[]): WeakHit[] {
  const allowed = scope ? new Set(scope) : null;
  const hits: WeakHit[] = [];
  for (const card of Object.values(state.cards)) {
    if (allowed && !allowed.has(card.id)) continue;
    const srs = state.srs[card.id];
    if (!srs) continue;
    if (isWeak(srs)) hits.push({ card, srs });
  }
  hits.sort((a, b) => b.srs.lapses - a.srs.lapses || a.srs.due - b.srs.due);
  return hits.slice(0, limit);
}

/** Starred / bookmarked cards across the deck or within a card ID scope. */
export function starredCards(state: StudyState, limit = Infinity, scope?: string[]): Card[] {
  const allowed = scope ? new Set(scope) : null;
  return Object.values(state.cards)
    .filter((c) => c.starred && (!allowed || allowed.has(c.id)))
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, limit);
}

export function starredCount(state: StudyState): number {
  let n = 0;
  for (const c of Object.values(state.cards)) if (c.starred) n++;
  return n;
}

/** Full-text search across questions, tags, answers, and notes. */
export function searchCards(state: StudyState, query: string, limit = 30): Card[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  const scored: Array<{ card: Card; score: number }> = [];
  for (const card of Object.values(state.cards)) {
    const qLow = card.q.toLowerCase();
    const tagLow = (card.tag ?? '').toLowerCase();
    const aLow = card.a.toLowerCase();
    const noteLow = (card.note ?? '').toLowerCase();
    let score = 0;
    if (qLow.includes(q)) score += 4;
    if (tagLow.includes(q)) score += 3;
    if (aLow.includes(q)) score += 2;
    if (noteLow.includes(q)) score += 1;
    if (score > 0) scored.push({ card, score });
  }
  scored.sort((a, b) => b.score - a.score || a.card.q.length - b.card.q.length);
  return scored.slice(0, limit).map((x) => x.card);
}

/** Cards whose answer was not present in the original archive export. */
export function missingAnswers(state: StudyState, limit = 6, scope?: string[]): Card[] {
  const allowed = scope ? new Set(scope) : null;
  return Object.values(state.cards)
    .filter((c) => (c.needsAnswer || c.a.trim() === '') && (!allowed || allowed.has(c.id)))
    .sort((a, b) => a.createdAt - b.createdAt)
    .slice(0, limit);
}

export function missingAnswerTotal(state: StudyState): number {
  return Object.values(state.cards).filter((c) => c.needsAnswer || c.a.trim() === '').length;
}

export function introducedToday(state: StudyState, today: string, scope = Object.keys(state.srs)): number {
  let n = 0;
  for (const id of scope) {
    const s = state.srs[id];
    if (s && s.reps > 0 && dayOf(s.first) === today) n++;
  }
  return n;
}

function dayOf(ms: number): string {
  return todayKey(new Date(ms));
}

export function folderLabel(state: StudyState, id: string): string {
  return state.folders[id]?.name ?? 'Unsorted';
}

export function breadcrumb(state: StudyState, id: string): string {
  return folderPath(state, id)
    .map((f) => f.name)
    .join('  ›  ');
}

export function masteryPct(counts: Counts): number {
  if (counts.total === 0) return 0;
  return Math.round((counts.strong / counts.total) * 100);
}

/** Last `n` days of review counts, oldest first. */
export function recentDays(state: StudyState, n = 14): Array<{ key: string; label: string; count: number }> {
  const out: Array<{ key: string; label: string; count: number }> = [];
  const d = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const day = new Date(d);
    day.setDate(d.getDate() - i);
    const key = dayOf(day.getTime());
    const label = day.toLocaleDateString(undefined, { weekday: 'narrow' });
    out.push({ key, label, count: state.dayLog[key] ?? 0 });
  }
  return out;
}

/** The topic a card belongs to: its folder, skipping a "Prelims"/"Mains" split. */
export function topicOf(state: StudyState, folderId: string): string {
  const f = state.folders[folderId];
  return f?.parentId && /^(prelims|mains)$/i.test(f.name) ? f.parentId : folderId;
}
