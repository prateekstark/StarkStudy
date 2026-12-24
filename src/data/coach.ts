/** Turns review history into advice: pace, forecast, weak topics, calibration, daily plan. */
import { DAY, isLeech, isWeak, nextExam, retrievability, studyDayStart, todayKey } from '@/data/scheduler';
import { topicOf } from '@/data/stats';
import type { StudyState, SubjectId } from '@/types';

/** Dates from the official calendar: https://upsc.gov.in/examination-calendar/ */
export const NEXT_CYCLE = { label: 'UPSC 2027', prelims: '2027-05-23', mains: '2027-08-20' };

/** Keep the last month before the exam free of new cards. */
const REVISION_BUFFER_DAYS = 30;
const MIN_AUTO = 5;
const MAX_AUTO = 60;

export interface Pace {
  unseen: number;
  days: number;
  learningDays: number;
  /** New cards a day needed to see everything before the revision month. */
  needed: number;
}

export function pace(state: StudyState, now = Date.now()): Pace | null {
  const exam = nextExam(state.settings.exams, now);
  if (!exam) return null;
  let unseen = 0;
  for (const c of Object.values(state.cards)) if (!state.srs[c.id] && c.a.trim()) unseen++;
  const learningDays = Math.max(
    1,
    exam.days > REVISION_BUFFER_DAYS * 1.5 ? exam.days - REVISION_BUFFER_DAYS : Math.floor(exam.days * 0.7),
  );
  return { unseen, days: exam.days, learningDays, needed: Math.ceil(unseen / learningDays) };
}

export function effectiveNewPerDay(state: StudyState, now = Date.now()): number {
  if (!state.settings.autoPace) return state.settings.newPerDay;
  const p = pace(state, now);
  if (!p) return state.settings.newPerDay;
  // Cards already started today still count towards today's share.
  const today = todayKey(new Date(now));
  let started = 0;
  for (const s of Object.values(state.srs)) if (todayKey(new Date(s.first)) === today) started++;
  const needed = Math.ceil((p.unseen + started) / p.learningDays);
  return Math.max(MIN_AUTO, Math.min(MAX_AUTO, needed));
}

export interface Memory {
  total: number;
  seen: number;
  /** Cards you would expect to recall right now: the sum of every card's recall odds. */
  held: number;
  /** Mean recall odds over the cards already studied. */
  recall: number;
}

export function memory(state: StudyState, now = Date.now(), subject?: SubjectId): Memory {
  let total = 0;
  let seen = 0;
  let held = 0;
  for (const c of Object.values(state.cards)) {
    if (!c.a.trim()) continue;
    if (subject && state.folders[c.folderId]?.subject !== subject) continue;
    total++;
    const s = state.srs[c.id];
    if (!s) continue;
    seen++;
    held += retrievability(s, now);
  }
  return { total, seen, held: Math.round(held), recall: seen ? held / seen : 0 };
}

/** Reviews falling due on each of the next `days` study days; overdue ones count today. */
export function forecast(state: StudyState, days = 14, now = Date.now()): Array<{ at: number; count: number }> {
  const start = studyDayStart(now);
  const out = Array.from({ length: days }, (_, i) => ({ at: start + i * DAY, count: 0 }));
  for (const [id, s] of Object.entries(state.srs)) {
    if (!state.cards[id]) continue;
    const i = Math.max(0, Math.round((studyDayStart(s.due) - start) / DAY));
    if (i < days) out[i].count++;
  }
  return out;
}

export interface TopicStat {
  folderId: string;
  total: number;
  seen: number;
  recall: number;
  weak: number;
}

/** Topics with enough reviews to judge, shakiest first. */
export function weakTopics(state: StudyState, now = Date.now(), minSeen = 4): TopicStat[] {
  const map = new Map<string, TopicStat & { sum: number }>();
  for (const c of Object.values(state.cards)) {
    if (!c.a.trim()) continue;
    const id = topicOf(state, c.folderId);
    let row = map.get(id);
    if (!row) map.set(id, (row = { folderId: id, total: 0, seen: 0, recall: 0, weak: 0, sum: 0 }));
    row.total++;
    const s = state.srs[c.id];
    if (!s) continue;
    row.seen++;
    row.sum += retrievability(s, now);
    if (isWeak(s)) row.weak++;
  }
  const score = (r: TopicStat) => r.recall - r.weak / r.seen;
  return [...map.values()]
    .filter((r) => r.seen >= minSeen)
    .map(({ sum, ...r }) => ({ ...r, recall: sum / r.seen }))
    .sort((a, b) => score(a) - score(b));
}

/** Share of real reviews (not first looks or same-day repeats) that were recalled. */
export function trueRetention(
  state: StudyState,
  days = 30,
  now = Date.now(),
): { n: number; rate: number; expected: number } {
  let n = 0;
  let ok = 0;
  let expected = 0;
  for (const [t, , g, r] of state.revlog) {
    if (r < 0 || t < now - days * DAY) continue;
    n++;
    expected += r / 100;
    if (g > 0) ok++;
  }
  return { n, rate: n ? ok / n : 0, expected: n ? expected / n : 0 };
}

/** How often each confidence call turned out right. Index: 0 no idea, 1 not sure, 2 sure. */
export function calibration(state: StudyState): Array<{ n: number; rate: number }> {
  const rows = [0, 1, 2].map(() => ({ n: 0, ok: 0 }));
  for (const [, , g, , conf] of state.revlog) {
    if (conf < 0) continue;
    rows[conf].n++;
    if (g > 0) rows[conf].ok++;
  }
  return rows.map(({ n, ok }) => ({ n, rate: n ? ok / n : 0 }));
}

export function leechIds(state: StudyState): string[] {
  return Object.keys(state.srs).filter((id) => state.cards[id] && isLeech(state.srs[id]));
}

export function doneToday(list: Array<{ t: number }>, now = Date.now()): boolean {
  const today = todayKey(new Date(now));
  return list.some((x) => todayKey(new Date(x.t)) === today);
}

export interface Advice {
  tone: 'info' | 'warn' | 'good';
  text: string;
}

/** The single most useful thing to say right now. */
export function advice(state: StudyState, now = Date.now()): Advice {
  const reviewed = Object.keys(state.srs).length;
  const overdue = forecast(state, 1, now)[0].count;
  const ret = trueRetention(state, 14, now);
  const cal = calibration(state);
  const p = pace(state, now);
  const target = Math.round(state.settings.retention * 100);
  const daily = effectiveNewPerDay(state, now);

  if (reviewed === 0) {
    return {
      tone: 'info',
      text: 'Answer out loud before you flip. The effort of recalling is what builds the memory; reading the answer is not.',
    };
  }
  if (overdue > 200) {
    return {
      tone: 'warn',
      text: `${overdue} reviews have piled up. Clear them before adding new cards: the most forgotten come first, so even a short session helps.`,
    };
  }
  if (cal[2].n >= 20 && cal[2].rate < 0.8) {
    return {
      tone: 'warn',
      text: `When you say “sure” you are right ${Math.round(cal[2].rate * 100)}% of the time. In Prelims those are the attempts that cost marks. Slow down on them.`,
    };
  }
  if (ret.n >= 40 && ret.rate < state.settings.retention - 0.07) {
    return {
      tone: 'warn',
      text: `You recalled ${Math.round(ret.rate * 100)}% against a ${target}% target. Take fewer new cards for a week and let the old ones settle.`,
    };
  }
  if (p && p.needed > daily) {
    return {
      tone: 'warn',
      text: `At ${daily} new cards a day you will not finish before the exam. You need ${p.needed} a day, or narrow the syllabus with focus folders.`,
    };
  }
  const leeches = leechIds(state).filter((id) => !state.hooks[id]).length;
  if (leeches >= 3) {
    return {
      tone: 'info',
      text: `${leeches} cards have slipped four times or more. Repeating them will not help; write a memory hook for each.`,
    };
  }
  if (ret.n >= 40 && ret.rate >= state.settings.retention) {
    return {
      tone: 'good',
      text: `You recalled ${Math.round(ret.rate * 100)}% of cards due in the last two weeks, on or above your ${target}% target. Keep this rhythm.`,
    };
  }
  return {
    tone: 'info',
    text: 'Short daily sessions beat one long weekend sitting. Finish today’s cards, then write one Mains answer.',
  };
}
