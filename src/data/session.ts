/** Builds the list of cards for a study session: which cards, from where, in what order. */
import { effectiveNewPerDay } from '@/data/coach';
import { isWeak, retrievability, todayKey } from '@/data/scheduler';
import { cardIdsIn, descendantIds, introducedToday, rootsOf, topicOf } from '@/data/stats';
import type { Card, Order, Pool, SessionSpec, Stage, StudyState, SubjectId } from '@/types';

const ALL_SUBJECTS: SubjectId[] = ['GS1', 'GS2', 'GS3', 'GS4', 'Essay'];
/** Cards within this margin of the recall target are about to come due. */
const FADING_MARGIN = 0.02;

const POOLS: Pool[] = ['due', 'all', 'new', 'weak', 'starred', 'pyq', 'fading', 'missing', 'unchecked'];
const ORDERS: Order[] = ['smart', 'shuffle', 'interleave', 'sequence'];
const STAGES: Stage[] = ['all', 'prelims', 'mains'];

export type SessionParams = Partial<
  Record<'folder' | 'subject' | 'pool' | 'order' | 'stage' | 'limit' | 'cram', string>
>;

/** Reads route params, falling back to today's scheduled reviews. */
export function parseSpec(p: SessionParams): SessionSpec {
  const pick = <V extends string>(list: V[], v: string | undefined, fallback: V) =>
    list.includes(v as V) ? (v as V) : fallback;
  return {
    folder: p.folder || undefined,
    subject: ALL_SUBJECTS.includes(p.subject as SubjectId) ? (p.subject as SubjectId) : undefined,
    pool: pick(POOLS, p.pool, 'due'),
    order: pick(ORDERS, p.order, 'smart'),
    stage: pick(STAGES, p.stage, 'all'),
    limit: Math.max(0, Math.floor(Number(p.limit) || 0)),
    cram: p.cram === '1',
  };
}

export function specParams(spec: Partial<SessionSpec>): Record<string, string> {
  const out: Record<string, string> = {};
  if (spec.folder) out.folder = spec.folder;
  if (spec.subject) out.subject = spec.subject;
  if (spec.pool) out.pool = spec.pool;
  if (spec.order) out.order = spec.order;
  if (spec.stage && spec.stage !== 'all') out.stage = spec.stage;
  if (spec.limit) out.limit = String(spec.limit);
  if (spec.cram) out.cram = '1';
  return out;
}

/** Card ids in scope, in the order the syllabus tree reads. */
export function scopeIds(state: StudyState, scope: { folder?: string; subject?: SubjectId }): string[] {
  if (scope.folder) return cardIdsIn(state, descendantIds(state, scope.folder));
  const subjects = scope.subject ? [scope.subject] : ALL_SUBJECTS;
  return cardIdsIn(
    state,
    subjects.flatMap((s) => rootsOf(state, s).flatMap((f) => descendantIds(state, f.id))),
  );
}

/** Which paper a card trains for. Untagged cards serve both. */
export function stageOf(state: StudyState, card: Card): 'prelims' | 'mains' | 'both' {
  const folder = state.folders[card.folderId];
  if (/^mains$/i.test(folder?.name ?? '')) return 'mains';
  if (/^prelims$/i.test(folder?.name ?? '')) return 'prelims';
  const tag = card.tag ?? '';
  if (/^(critical · )?mains\b/i.test(tag)) return 'mains';
  if (/^(critical · )?(prelims|pyq|fact|map|cds)\b/i.test(tag)) return 'prelims';
  return folder?.subject === 'GS4' || folder?.subject === 'Essay' ? 'mains' : 'both';
}

export function isPyq(card: Card): boolean {
  return /\bPYQ\b|\bUPSC\s+\d{4}|\b(Prelims|Mains)\s+\d{4}/i.test(`${card.tag ?? ''} ${card.q}`);
}

/** Tag on answers drafted by AI; clearing it marks the answer as checked. Set by scripts/build-pack.mjs. */
export const AI_TAG = 'AI-written, not yet checked';
export const isUnchecked = (card: Card) => card.tag === AI_TAG;

export const hasAnswer = (card: Card) => card.a.trim() !== '';

export function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<V>(list: V[], seed: number): V[] {
  const rnd = random(seed);
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Spreads each topic evenly across the session while keeping the order inside a topic.
 * Mixing topics forces you to work out what a question is about, as the exam does.
 */
export function interleave(ids: string[], topic: (id: string) => string): string[] {
  const groups = new Map<string, string[]>();
  for (const id of ids) {
    const key = topic(id);
    const list = groups.get(key);
    if (list) list.push(id);
    else groups.set(key, [id]);
  }
  const placed: Array<{ id: string; at: number }> = [];
  let g = 0;
  for (const list of groups.values()) {
    const offset = (g++ + 0.5) / groups.size;
    list.forEach((id, i) => placed.push({ id, at: (i + offset) / list.length }));
  }
  return placed.sort((a, b) => a.at - b.at).map((x) => x.id);
}

/** Drops `extra` into `main` at even gaps, so new cards do not pile up at the end. */
function weave(main: string[], extra: string[]): string[] {
  if (!main.length || !extra.length) return [...main, ...extra];
  const placed = [
    ...main.map((id, i) => ({ id, at: (i + 0.5) / main.length })),
    ...extra.map((id, i) => ({ id, at: (i + 0.75) / extra.length })),
  ];
  return placed.sort((a, b) => a.at - b.at).map((x) => x.id);
}

/** New cards: focus folders first, then subjects in turn; syllabus order inside each. */
function pickNew(state: StudyState, fresh: string[], n: number): string[] {
  if (n <= 0) return [];
  const focus = new Set(state.settings.focus.flatMap((id) => descendantIds(state, id)));
  const first = fresh.filter((id) => focus.has(state.cards[id].folderId));
  if (first.length >= n) return first.slice(0, n);
  const taken = new Set(first);
  const bySubject = new Map<string, string[]>();
  for (const id of fresh) {
    if (taken.has(id)) continue;
    const subject = state.folders[state.cards[id].folderId]?.subject ?? 'GS1';
    const list = bySubject.get(subject);
    if (list) list.push(id);
    else bySubject.set(subject, [id]);
  }
  const lanes = [...bySubject.values()];
  const out = [...first];
  for (let row = 0; out.length < n && lanes.some((l) => row < l.length); row++) {
    for (const lane of lanes) if (row < lane.length && out.length < n) out.push(lane[row]);
  }
  return out;
}

/** Everything a pool holds within scope, before ordering and limits. */
export function poolIds(state: StudyState, spec: SessionSpec, now = Date.now()): string[] {
  const inScope = scopeIds(state, spec).filter((id) => {
    const card = state.cards[id];
    if (hasAnswer(card) === (spec.pool === 'missing')) return false;
    if (spec.stage === 'all') return true;
    const stage = stageOf(state, card);
    return stage === 'both' || stage === spec.stage;
  });
  switch (spec.pool) {
    case 'all':
    case 'missing':
      return inScope;
    case 'new':
      return inScope.filter((id) => !state.srs[id]);
    case 'weak':
      return inScope.filter((id) => state.srs[id] && isWeak(state.srs[id]));
    case 'starred':
      return inScope.filter((id) => state.cards[id].starred);
    case 'pyq':
      return inScope.filter((id) => isPyq(state.cards[id]));
    case 'unchecked':
      return inScope.filter((id) => isUnchecked(state.cards[id]));
    case 'fading':
      return inScope.filter(
        (id) => state.srs[id] && retrievability(state.srs[id], now) < state.settings.retention + FADING_MARGIN,
      );
    case 'due': {
      const review = inScope.filter((id) => state.srs[id] && state.srs[id].due <= now);
      const fresh = inScope.filter((id) => !state.srs[id]);
      const left = effectiveNewPerDay(state, now) - introducedToday(state, todayKey(new Date(now)), inScope);
      return [...review, ...pickNew(state, fresh, left)];
    }
  }
}

export function buildSession(state: StudyState, spec: SessionSpec, now = Date.now(), seed = now): string[] {
  const topic = (id: string) => topicOf(state, state.cards[id].folderId);
  const recall = (id: string) => (state.srs[id] ? retrievability(state.srs[id], now) : 1);
  let ids = poolIds(state, spec, now);

  if (spec.order === 'shuffle') ids = shuffle(ids, seed);
  else if (spec.order === 'interleave') ids = interleave(shuffle(ids, seed), topic);
  else if (spec.order === 'smart') {
    // Most forgotten first, so a session cut short has already saved what mattered.
    const seen = ids.filter((id) => state.srs[id]).sort((a, b) => recall(a) - recall(b));
    const fresh = ids.filter((id) => !state.srs[id]);
    const cut = spec.limit ? Math.max(0, spec.limit - Math.min(fresh.length, Math.ceil(spec.limit / 4))) : seen.length;
    const urgent = seen.slice(0, cut);
    const rest = spec.limit ? fresh.slice(0, spec.limit - urgent.length) : fresh;
    ids = weave(interleave(urgent, topic), rest);
  }
  return spec.limit ? ids.slice(0, spec.limit) : ids;
}

const POOL_LABEL: Record<Pool, string> = {
  due: 'Today’s cards',
  all: 'All cards',
  new: 'New cards',
  weak: 'Weak cards',
  starred: 'Starred',
  pyq: 'Past questions',
  fading: 'Fading cards',
  missing: 'Write missing answers',
  unchecked: 'AI answers to check',
};

export function specLabel(state: StudyState, spec: SessionSpec): string {
  const where = spec.folder ? state.folders[spec.folder]?.name : spec.subject;
  if (!where) return spec.pool === 'due' ? 'Today’s session' : POOL_LABEL[spec.pool];
  return spec.pool === 'due' ? where : `${where} · ${POOL_LABEL[spec.pool]}`;
}
