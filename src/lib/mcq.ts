/** Prelims-style questions: real past options where the card has them, otherwise built from sibling cards. */
import { hasAnswer, isPyq, isUnchecked, random, scopeIds, shuffle, stageOf } from '@/data/session';
import { topicOf } from '@/data/stats';
import type { Card, StudyState, SubjectId } from '@/types';

export interface Mcq {
  cardId: string;
  stem: string;
  options: string[];
  correct: number;
  /** True when the options come from the original past paper. */
  original: boolean;
}

/** UPSC General Studies Paper I: 2 marks each, one third off for a wrong answer, 72 s a question. */
export const MARK_RIGHT = 2;
export const MARK_WRONG = -2 / 3;
export const SECONDS_PER_Q = 72;

export function mockScore(right: number, wrong: number): number {
  return Math.round((right * MARK_RIGHT + wrong * MARK_WRONG) * 100) / 100;
}

const OPTION_MAX = 95;
const KEY = /^\s*(?:ANSWER|Answer)?\s*:?\s*\(([a-d])\)/;

/** Reads "(a) … (b) … (c) … (d) …" from the question and the keyed letter from the answer. */
export function parseOriginal(card: Card): Omit<Mcq, 'cardId'> | null {
  const key = KEY.exec(card.a);
  const m = /^([\s\S]*?)\(a\)([\s\S]+?)\(b\)([\s\S]+?)\(c\)([\s\S]+?)\(d\)([\s\S]+)$/.exec(card.q);
  if (!key || !m) return null;
  const options = m.slice(2, 6).map((o) => o.trim().replace(/[;,]$/, ''));
  const stem = m[1].trim();
  if (!stem || options.some((o) => !o)) return null;
  return { stem, options, correct: 'abcd'.indexOf(key[1]), original: true };
}

/** The first claim of an answer, short enough to read as an option. */
export function optionText(answer: string): string {
  const first = answer
    .trim()
    .split('\n')[0]
    .replace(/^[•\-*]\s*/, '')
    .replace(/^\(?1[.)]\s*/, '');
  if (first.length <= OPTION_MAX) return first.replace(/[;,.]$/, '');
  const head = first.slice(0, OPTION_MAX);
  const cut = Math.max(head.lastIndexOf('; '), head.lastIndexOf('. '));
  if (cut >= 40) return head.slice(0, cut);
  return `${head.slice(0, head.lastIndexOf(' '))}…`;
}

function build(state: StudyState, card: Card, siblings: Card[], rnd: () => number): Mcq | null {
  const own = optionText(card.a);
  const seen = new Set([own.toLowerCase()]);
  const candidates: string[] = [];
  for (const other of shuffle(siblings, Math.floor(rnd() * 1e9))) {
    if (other.id === card.id) continue;
    const text = optionText(other.a);
    if (seen.has(text.toLowerCase())) continue;
    seen.add(text.toLowerCase());
    candidates.push(text);
    if (candidates.length >= 12) break;
  }
  if (candidates.length < 3) return null;
  // Similar lengths, so the right option does not stand out.
  candidates.sort((a, b) => Math.abs(a.length - own.length) - Math.abs(b.length - own.length));
  const options = candidates.slice(0, 3);
  const correct = Math.floor(rnd() * 4);
  options.splice(correct, 0, own);
  return { cardId: card.id, stem: card.q, options, correct, original: false };
}

export function buildMock(
  state: StudyState,
  scope: { folder?: string; subject?: SubjectId },
  count: number,
  seed = Date.now(),
): Mcq[] {
  const rnd = random(seed);
  const all = scopeIds(state, scope)
    .map((id) => state.cards[id])
    .filter(hasAnswer);
  const usable = all.filter((c) => {
    if (isUnchecked(c)) return false;
    if (parseOriginal(c)) return true;
    // Answers that quote an option letter would give themselves away, or make no sense as options.
    if (/\([a-d]\)|^\s*answer|A & R|\bkey\)/i.test(c.a)) return false;
    return stageOf(state, c) !== 'mains';
  });
  const byTopic = new Map<string, Card[]>();
  for (const c of usable) {
    if (parseOriginal(c)) continue;
    const key = topicOf(state, c.folderId);
    const list = byTopic.get(key);
    if (list) list.push(c);
    else byTopic.set(key, [c]);
  }
  // Past questions first (up to half the paper), then a random draw from the rest.
  const mixed = shuffle(usable, seed);
  const past = mixed.filter(isPyq).slice(0, Math.ceil(count / 2));
  const chosen = new Set(past);
  const out: Mcq[] = [];
  for (const card of [...past, ...mixed.filter((c) => !chosen.has(c))]) {
    if (out.length >= count) break;
    const original = parseOriginal(card);
    const q = original
      ? { cardId: card.id, ...original }
      : build(state, card, byTopic.get(topicOf(state, card.folderId)) ?? [], rnd);
    if (q) out.push(q);
  }
  return shuffle(out, seed + 1);
}
