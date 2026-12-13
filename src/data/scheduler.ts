import type { Grade, Srs } from '@/types';

const DAY = 86_400_000;
export const RELEARN_MS = 10 * 60_000;

export function grade(prev: Srs | undefined, g: Grade, now = Date.now()): Srs {
  const ease = prev?.ease ?? 2.5;
  const ivl = prev?.ivl ?? 0;
  const reps = (prev?.reps ?? 0) + 1;
  const first = prev?.first ?? now;
  if (g === 0) {
    return { ease: Math.max(1.3, ease - 0.2), ivl: 0, due: now + RELEARN_MS, reps, lapses: (prev?.lapses ?? 0) + 1, first };
  }
  let nextEase = ease;
  let nextIvl: number;
  if (g === 1) {
    nextEase = Math.max(1.3, ease - 0.15);
    nextIvl = ivl === 0 ? 1 : Math.max(1, Math.round(ivl * 1.2));
  } else if (g === 2) {
    nextIvl = ivl === 0 ? 1 : Math.round(ivl * ease);
  } else {
    nextEase = Math.min(3.2, ease + 0.05);
    nextIvl = ivl === 0 ? 3 : Math.round(ivl * ease * 1.3);
  }
  nextIvl = Math.min(365, nextIvl);
  return { ease: nextEase, ivl: nextIvl, due: now + nextIvl * DAY, reps, lapses: prev?.lapses ?? 0, first };
}

export function isDue(s: Srs | undefined, now = Date.now()): boolean {
  return !s || s.due <= now;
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
