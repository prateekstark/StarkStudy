import type { Grade, Srs } from '@/types';

const MIN = 60_000;
const DAY = 86_400_000;

/** Compact duration for scheduling hints: 10m, 1d, 3d, 6w, 5mo. */
export function durationLabel(ms: number): string {
  if (ms <= 0) return 'now';
  if (ms < 60 * MIN) return `${Math.max(1, Math.round(ms / MIN))}m`;
  if (ms < 2 * DAY) return `${Math.max(1, Math.round(ms / (60 * MIN)))}h`;
  const days = Math.round(ms / DAY);
  if (days < 14) return `${days}d`;
  if (days < 60) return `${Math.round(days / 7)}w`;
  return `${Math.round(days / 30)}mo`;
}

export function nextInterval(prev: Srs | undefined, g: Grade, now = Date.now()): string {
  const ease = prev?.ease ?? 2.5;
  const ivl = prev?.ivl ?? 0;
  if (g === 0) return '10m';
  if (g === 1) return durationLabel((ivl === 0 ? 1 : Math.max(1, Math.round(ivl * 1.2))) * DAY);
  if (g === 2) return durationLabel((ivl === 0 ? 1 : Math.round(ivl * ease)) * DAY);
  return durationLabel(Math.min(365, ivl === 0 ? 3 : Math.round(ivl * ease * 1.3)) * DAY);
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
