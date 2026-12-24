/**
 * FSRS-6 scheduler with the published default parameters.
 * https://github.com/open-spaced-repetition/awesome-fsrs/wiki/The-Algorithm
 *
 * Each card carries a stability (days until recall falls to 90%) and a difficulty.
 * A review updates both from the grade and from how likely recall was at that moment,
 * so reviewing early, late or in a "study all" run is always credited fairly.
 */
import type { ExamDates, Grade, Srs } from '@/types';

export const DAY = 86_400_000;
export const RELEARN_MS = 10 * 60_000;
export const DEFAULT_RETENTION = 0.9;
/** The study day rolls over at 4 am, so late-night work counts as the same day. */
const ROLLOVER_H = 4;
const MAX_IVL = 365;
const FINAL_REVISION_DAYS = 14;

const W = [
  0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796, 1.4835, 0.0614, 0.2629, 1.6483,
  0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542,
];
const FACTOR = Math.pow(0.9, -1 / W[20]) - 1;

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const initialDifficulty = (g: Grade) => W[4] - Math.exp(W[5] * g) + 1;

/** Probability of recall after `days` for a memory of stability `s`. */
export function recallAfter(days: number, s: number): number {
  return Math.pow(1 + (FACTOR * Math.max(0, days)) / s, -W[20]);
}

/** Probability that this card can be recalled at `now`. */
export function retrievability(srs: Srs, now = Date.now()): number {
  return recallAfter((now - srs.last) / DAY, srs.s);
}

/** Days until recall falls to `retention`. */
export function intervalFor(s: number, retention: number): number {
  return (s / FACTOR) * (Math.pow(retention, -1 / W[20]) - 1);
}

function nextDifficulty(d: number, g: Grade): number {
  const damped = d + (-W[6] * (g - 2) * (10 - d)) / 9;
  return clamp(W[7] * initialDifficulty(3) + (1 - W[7]) * damped, 1, 10);
}

function nextStability(s: number, d: number, r: number, g: Grade, sameDay: boolean): number {
  if (sameDay) {
    const inc = Math.exp(W[17] * (g - 2 + W[18])) * Math.pow(s, -W[19]);
    return s * (g >= 1 ? Math.max(1, inc) : inc);
  }
  if (g === 0) {
    const fail = W[11] * Math.pow(d, -W[12]) * (Math.pow(s + 1, W[13]) - 1) * Math.exp(W[14] * (1 - r));
    return Math.min(s, fail);
  }
  const bonus = g === 1 ? W[15] : g === 3 ? W[16] : 1;
  return s * (1 + Math.exp(W[8]) * (11 - d) * Math.pow(s, -W[9]) * (Math.exp(W[10] * (1 - r)) - 1) * bonus);
}

/** Local study-day start (4 am) for a timestamp. */
export function studyDayStart(ms: number): number {
  const d = new Date(ms);
  if (d.getHours() < ROLLOVER_H) d.setDate(d.getDate() - 1);
  d.setHours(ROLLOVER_H, 0, 0, 0);
  return d.getTime();
}

export function studyDaysBetween(a: number, b: number): number {
  return Math.max(0, Math.round((studyDayStart(b) - studyDayStart(a)) / DAY));
}

function addStudyDays(now: number, days: number): number {
  const d = new Date(studyDayStart(now));
  d.setDate(d.getDate() + days);
  return d.getTime();
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  // Final mix so that near-identical ids do not land on neighbouring values.
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  return (h ^ (h >>> 13)) >>> 0;
}

export interface ScheduleOptions {
  retention?: number;
  /** Epoch ms of the next exam; no interval may jump past it. */
  exam?: number;
  /** Card id: keeps interval spreading stable, so button hints match the result. */
  seed?: string;
}

/** Whole-day interval: spread by about 5%, then pulled back in front of the exam. */
function planInterval(raw: number, now: number, reps: number, opts: ScheduleOptions): number {
  let ivl = clamp(Math.round(raw), 1, MAX_IVL);
  const h = hash(`${opts.seed ?? ''}:${reps}`);
  if (opts.seed && ivl >= 4) {
    const spread = Math.max(1, Math.round(ivl * 0.05));
    ivl = clamp(ivl + (h % (2 * spread + 1)) - spread, 1, MAX_IVL);
  }
  if (opts.exam) {
    const left = Math.floor((opts.exam - now) / DAY);
    if (left >= 2 && ivl >= left) {
      const window = Math.min(FINAL_REVISION_DAYS, Math.max(1, Math.floor(left / 2)));
      ivl = Math.max(1, left - 1 - (h % window));
    }
  }
  return ivl;
}

export function grade(prev: Srs | undefined, g: Grade, now = Date.now(), opts: ScheduleOptions = {}): Srs {
  const retention = opts.retention ?? DEFAULT_RETENTION;
  const reps = (prev?.reps ?? 0) + 1;
  let s: number;
  let d: number;
  if (!prev) {
    s = W[g];
    d = clamp(initialDifficulty(g), 1, 10);
  } else {
    const days = studyDaysBetween(prev.last, now);
    s = nextStability(prev.s, prev.d, recallAfter(days, prev.s), g, days === 0);
    d = nextDifficulty(prev.d, g);
  }
  s = clamp(s, 0.01, 36500);
  const base = { s, d, last: now, reps, first: prev?.first ?? now };
  if (g === 0) {
    return { ...base, ivl: 0, due: now + RELEARN_MS, lapses: (prev?.lapses ?? 0) + 1 };
  }
  const ivl = planInterval(intervalFor(s, retention), now, reps, opts);
  return { ...base, ivl, due: addStudyDays(now, ivl), lapses: prev?.lapses ?? 0 };
}

/** Brings a card already scheduled beyond the exam back into the final revision window. */
export function pullBeforeExam(srs: Srs, now: number, opts: ScheduleOptions): Srs {
  if (!opts.exam || srs.due < opts.exam) return srs;
  const ivl = planInterval(MAX_IVL, now, srs.reps, opts);
  const due = addStudyDays(now, ivl);
  return due < srs.due ? { ...srs, due } : srs;
}

/** Converts a card saved by the old SM-2 scheduler; new-format cards pass through. */
export function upgradeSrs(raw: Partial<Srs> & { ease?: number }): Srs {
  const ivl = raw.ivl ?? 0;
  const due = raw.due ?? Date.now();
  const last = raw.last ?? (ivl > 0 ? due - ivl * DAY : due - RELEARN_MS);
  return {
    s: raw.s ?? Math.max(0.2, ivl || W[0]),
    d: raw.d ?? clamp(5 + (2.5 - (raw.ease ?? 2.5)) * 4.2, 1, 10),
    last,
    ivl,
    due,
    reps: raw.reps ?? 1,
    lapses: raw.lapses ?? 0,
    first: raw.first ?? last,
  };
}

/** A card that keeps slipping and has not yet settled into a three-week memory. */
export function isWeak(s: Srs): boolean {
  return s.s < 21 && (s.lapses >= 2 || s.d >= 8.5);
}

/** Rereading will not fix these; they need a new hook. */
export function isLeech(s: Srs): boolean {
  return s.lapses >= 4 && s.s < 21;
}

/** Local 9:30 am on an exam date, when the first paper starts. */
export function examTime(date: string | undefined): number | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date ?? '');
  if (!m) return undefined;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 9, 30);
  return d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3]) ? d.getTime() : undefined;
}

export interface NextExam {
  kind: 'Prelims' | 'Mains';
  at: number;
  days: number;
}

export function nextExam(exams: ExamDates, now = Date.now()): NextExam | null {
  const list = [
    { kind: 'Prelims' as const, at: examTime(exams.prelims) },
    { kind: 'Mains' as const, at: examTime(exams.mains) },
  ].filter((e): e is { kind: 'Prelims' | 'Mains'; at: number } => !!e.at && e.at > now);
  list.sort((a, b) => a.at - b.at);
  return list[0] ? { ...list[0], days: studyDaysBetween(now, list[0].at) } : null;
}

export function todayKey(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Consecutive-day streak ending today (or yesterday if nothing yet today). */
export function streak(dayLog: Record<string, number>): number {
  let n = 0;
  const d = new Date();
  if (!dayLog[todayKey(d)]) d.setDate(d.getDate() - 1);
  while (dayLog[todayKey(d)]) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}
