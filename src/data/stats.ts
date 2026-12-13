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

export function childrenOf(state: StudyState, parentId: string | null, subject?: SubjectId): Folder[] {
  return Object.values(state.folders)
    .filter((f) => f.parentId === parentId && (!subject || f.subject === subject))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function rootsOf(state: StudyState, subject: SubjectId): Folder[] {
  return childrenOf(state, null, subject);
}

export function descendantIds(state: StudyState, id: string): string[] {
  const out = [id];
  const stack = [id];
  let guard = 0;
  while (stack.length && guard++ < 5000) {
    const parent = stack.pop() as string;
    for (const f of Object.values(state.folders)) {
      if (f.parentId === parent) {
        out.push(f.id);
        stack.push(f.id);
      }
    }
  }
  return out;
}

export function cardIdsIn(state: StudyState, folderIds: string[]): string[] {
  const set = new Set(folderIds);
  return Object.values(state.cards)
    .filter((c) => set.has(c.folderId))
    .map((c) => c.id);
}

export interface Counts {
  total: number;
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
      due++;
      continue;
    }
    if (s.due <= now) due++;
    if (s.ivl >= 21) strong++;
    if (s.lapses >= 2 || (s.ivl > 0 && s.ivl < 1) || s.ease <= 1.9) weak++;
  }
  return { total: ids.length, due, fresh, weak, strong };
}

export function folderCounts(state: StudyState, folderId: string, now = Date.now()): Counts {
  return countIds(state, cardIdsIn(state, descendantIds(state, folderId)), now);
}

export function subjectIds(state: StudyState, subject: SubjectId): string[] {
  return Object.values(state.folders)
    .filter((f) => f.subject === subject)
    .map((f) => f.id);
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

/** Cards that keep slipping: lapsed twice, stuck in relearn, or ease collapsed. */
export function weakCards(state: StudyState, limit = 6, scope?: string[]): WeakHit[] {
  const allowed = scope ? new Set(scope) : null;
  const hits: WeakHit[] = [];
  for (const card of Object.values(state.cards)) {
    if (allowed && !allowed.has(card.id)) continue;
    const srs = state.srs[card.id];
    if (!srs) continue;
    if (srs.lapses >= 2 || (srs.ivl > 0 && srs.ivl < 1) || srs.ease <= 1.9) hits.push({ card, srs });
  }
  hits.sort((a, b) => b.srs.lapses - a.srs.lapses || a.srs.due - b.srs.due);
  return hits.slice(0, limit);
}

/** Starred / bookmarked cards across the deck or within a card ID scope. */
export function starredCards(state: StudyState, limit = 50, scope?: string[]): Card[] {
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

export function introducedToday(state: StudyState, today: string): number {
  let n = 0;
  for (const s of Object.values(state.srs)) {
    if (s.reps > 0 && dayOf(s.first) === today) n++;
  }
  return n;
}

function dayOf(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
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
