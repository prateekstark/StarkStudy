import { grade, type ScheduleOptions } from '@/data/scheduler';
import type { Grade, Srs } from '@/types';

const MIN = 60_000;
const DAY = 86_400_000;

/** Compact duration for scheduling hints: 10m, 1d, 3d, 6w, 5mo. */
export function durationLabel(ms: number): string {
  if (ms <= 0) return 'now';
  if (ms < 60 * MIN) return `${Math.max(1, Math.round(ms / MIN))}m`;
  if (ms < DAY) return `${Math.max(1, Math.round(ms / (60 * MIN)))}h`;
  const days = Math.round(ms / DAY);
  if (days < 14) return `${days}d`;
  if (days < 60) return `${Math.round(days / 7)}w`;
  return `${Math.round(days / 30)}mo`;
}

/** When a grade would bring the card back; runs the real scheduler so the hint is exact. */
export function nextInterval(prev: Srs | undefined, g: Grade, now: number, opts: ScheduleOptions): string {
  const next = grade(prev, g, now, opts);
  return durationLabel(next.ivl ? next.ivl * DAY : next.due - now);
}

export function minutesLabel(ms: number): string {
  const min = Math.round(ms / MIN);
  if (min < 1) return ms > 0 ? 'under a minute' : '0 min';
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`;
}

export function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function dateLabel(ms: number): string {
  return new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Wording for a card's scheduling state, shown on list rows. */
export function dueLabel(due: number, now = Date.now()): string {
  if (due <= now) return 'due';
  const ms = due - now;
  if (ms < DAY) return `in ${durationLabel(ms)}`;
  const days = Math.round(ms / DAY);
  return `in ${days}d`;
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function relativeTime(ms: number | undefined, now = Date.now()): string {
  if (!ms) return 'never synced';
  const diff = Math.max(0, now - ms);
  if (diff < 60_000) return 'just now';
  if (diff < 3_600_000) return `${Math.round(diff / 60_000)}m ago`;
  if (diff < DAY) return `${Math.round(diff / 3_600_000)}h ago`;
  const days = Math.round(diff / DAY);
  if (days < 30) return `${days}d ago`;
  return new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}
