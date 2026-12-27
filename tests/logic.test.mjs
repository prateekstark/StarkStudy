import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

import {
  effectiveNewPerDay,
  forecast,
  memory,
  pace,
  calibration,
  trueRetention,
  weakTopics,
} from '../src/data/coach.ts';
import * as sch from '../src/data/scheduler.ts';
import {
  buildSession,
  interleave,
  parseSpec,
  poolIds,
  scopeIds,
  shuffle,
  specParams,
  stageOf,
} from '../src/data/session.ts';
import { AI_TAG } from '../src/data/session.ts';
import { topicOf } from '../src/data/stats.ts';
import { mergePackIntoState } from '../src/data/sync.ts';
import { buildMock, mockScore, parseOriginal } from '../src/lib/mcq.ts';
import { gradeForCoverage, splitPoints } from '../src/lib/points.ts';

const DAY = sch.DAY;
const NOW = new Date(2027, 0, 10, 10, 0).getTime();
const pack = JSON.parse(fs.readFileSync(new URL('../content/pack.json', import.meta.url), 'utf8'));

function fresh(settings = {}) {
  return mergePackIntoState(
    {
      folders: {},
      cards: {},
      srs: {},
      dayLog: {},
      dayMs: {},
      revlog: [],
      hooks: {},
      mocks: [],
      mains: [],
      settings: {
        newPerDay: 20,
        theme: 'dark',
        syncUrl: '',
        retention: 0.9,
        exams: {},
        autoPace: false,
        confidence: true,
        noNonsense: false,
        focus: [],
        ...settings,
      },
      deletedIds: [],
      packVersion: 0,
      seededVersion: 3,
    },
    pack,
    1,
  ).next;
}

test('recall is 90% when elapsed time equals stability', () => {
  for (const s of [0.5, 3, 40, 300]) assert.ok(Math.abs(sch.recallAfter(s, s) - 0.9) < 1e-9);
  assert.ok(Math.abs(sch.intervalFor(12, 0.9) - 12) < 1e-9);
  assert.ok(sch.intervalFor(12, 0.95) < 12 && sch.intervalFor(12, 0.85) > 12);
});

test('grades order intervals: again < hard <= good < easy', () => {
  let s = sch.grade(undefined, 2, NOW);
  assert.equal(s.ivl, 2);
  for (let i = 0; i < 3; i++) {
    const at = s.due;
    const ivl = [0, 1, 2, 3].map((g) => sch.grade(s, g, at).ivl);
    assert.ok(ivl[0] === 0 && ivl[1] <= ivl[2] && ivl[2] < ivl[3], ivl.join());
    s = sch.grade(s, 2, at);
  }
  assert.ok(s.ivl > 30, `good streak should grow, got ${s.ivl}`);
});

test('a lapse shrinks stability and early review adds little', () => {
  let s = sch.grade(undefined, 2, NOW);
  for (let i = 0; i < 4; i++) s = sch.grade(s, 2, s.due);
  const lapse = sch.grade(s, 0, s.due);
  assert.ok(lapse.s < s.s && lapse.d > s.d && lapse.lapses === 1);
  const early = sch.grade(s, 2, s.last + DAY);
  const onTime = sch.grade(s, 2, s.due);
  assert.ok(early.s >= s.s && early.s < onTime.s);
  assert.ok(sch.grade(s, 2, s.last + 60_000).s >= s.s, 'same-day pass never lowers stability');
});

test('due cards arrive at the 4 am rollover', () => {
  const s = sch.grade(undefined, 2, NOW);
  assert.equal(new Date(s.due).getHours(), 4);
  assert.equal(sch.studyDaysBetween(NOW, s.due), 2);
  const lateNight = new Date(2027, 0, 11, 1, 0).getTime();
  assert.equal(sch.studyDaysBetween(NOW, lateNight), 0);
});

test('no interval jumps past the exam', () => {
  const exam = NOW + 40 * DAY;
  const s = { ...sch.grade(undefined, 3, NOW), s: 200, last: NOW - 100 * DAY };
  const dues = new Set();
  for (let i = 0; i < 300; i++) {
    const n = sch.grade(s, 2, NOW, { exam, seed: `c-${i}` });
    assert.ok(n.due < exam && n.ivl >= 25, String(n.ivl));
    dues.add(n.ivl);
  }
  assert.ok(dues.size >= 10, 'spread over the final revision window');
});

test('setting an exam date pulls in cards scheduled beyond it', () => {
  const exam = NOW + 60 * DAY;
  const far = { ...sch.grade(undefined, 3, NOW), due: NOW + 200 * DAY };
  const moved = sch.pullBeforeExam(far, NOW, { exam, seed: 'x' });
  assert.ok(moved.due < exam && moved.due > exam - 16 * DAY);
  const near = { ...far, due: NOW + 5 * DAY };
  assert.equal(sch.pullBeforeExam(near, NOW, { exam, seed: 'x' }), near);
});

test('old SM-2 saves upgrade without losing the due date', () => {
  const due = NOW + 3 * DAY;
  const up = sch.upgradeSrs({ ease: 1.9, ivl: 12, due, reps: 5, lapses: 2, first: 1 });
  assert.deepEqual([up.due, up.ivl, up.s, up.reps, up.lapses], [due, 12, 12, 5, 2]);
  assert.ok(up.d > 5 && up.last === due - 12 * DAY);
  assert.deepEqual(sch.upgradeSrs(up), up);
});

test('study all covers every answered card at each level of the tree', () => {
  const st = fresh();
  const answered = (ids) => ids.filter((id) => st.cards[id].a.trim()).length;
  const scopes = [
    {},
    { subject: 'GS2' },
    { folder: 'f-anmed' },
    { folder: 'f-anmed-ancient' },
    { folder: 'f-pol-03' },
    { folder: 'f-pol-03--mains' },
  ];
  for (const scope of scopes) {
    for (const order of ['smart', 'shuffle', 'interleave', 'sequence']) {
      const ids = buildSession(st, { ...parseSpec({ pool: 'all', order }), ...scope }, NOW);
      assert.equal(ids.length, answered(scopeIds(st, scope)), JSON.stringify(scope) + order);
      assert.equal(new Set(ids).size, ids.length);
    }
  }
  assert.equal(
    buildSession(st, parseSpec({ pool: 'all' }), NOW).length,
    Object.values(st.cards).filter((c) => c.a.trim()).length,
  );
});

test('shuffle is a real, repeatable permutation', () => {
  const list = Array.from({ length: 200 }, (_, i) => i);
  assert.deepEqual(shuffle(list, 7), shuffle(list, 7));
  assert.notDeepEqual(shuffle(list, 7), shuffle(list, 8));
  assert.deepEqual(
    [...shuffle(list, 7)].sort((a, b) => a - b),
    list,
  );
});

test('interleave separates topics', () => {
  const ids = ['a1', 'a2', 'a3', 'b1', 'b2', 'b3', 'c1', 'c2', 'c3'];
  const out = interleave(ids, (x) => x[0]);
  for (let i = 1; i < out.length; i++) assert.notEqual(out[i][0], out[i - 1][0]);
});

test('limits, stages and params', () => {
  const st = fresh();
  assert.equal(buildSession(st, parseSpec({ pool: 'all', order: 'shuffle', limit: '25' }), NOW).length, 25);
  const mains = poolIds(st, parseSpec({ folder: 'f-pol-03', pool: 'all', stage: 'mains' }), NOW);
  assert.ok(mains.length === 40 && mains.every((id) => stageOf(st, st.cards[id]) === 'mains'));
  const spec = parseSpec({ subject: 'GS1', pool: 'weak', order: 'shuffle', limit: '10', cram: '1' });
  assert.deepEqual(parseSpec(specParams(spec)), spec);
});

test('daily session honours the new-card cap, focus folders and subject mix', () => {
  const st = fresh();
  const ids = buildSession(st, parseSpec({}), NOW);
  assert.equal(ids.length, 20);
  assert.ok(new Set(ids.map((id) => st.folders[st.cards[id].folderId].subject)).size >= 4);
  const focused = fresh({ focus: ['f-pol-08'] });
  for (const id of buildSession(focused, parseSpec({}), NOW))
    assert.equal(topicOf(focused, focused.cards[id].folderId), 'f-pol-08');
});

test('coach numbers', () => {
  const st = fresh({ autoPace: true, exams: { prelims: '2027-05-23' } });
  const p = pace(st, NOW);
  assert.equal(p.days, 133);
  assert.equal(p.needed, Math.ceil(p.unseen / 103));
  assert.equal(effectiveNewPerDay(st, NOW), p.needed);
  const ids = scopeIds(st, { folder: 'f-pol-08' });
  for (const id of ids) st.srs[id] = sch.grade(undefined, 0, NOW - 5 * DAY);
  const m = memory(st, NOW);
  assert.ok(m.seen === ids.length && m.held < m.seen);
  assert.equal(forecast(st, 7, NOW)[0].count, ids.length);
  assert.equal(weakTopics(st, NOW)[0].folderId, 'f-pol-08');
  st.revlog = [
    [NOW - DAY, 'x', 2, 90, 2],
    [NOW - DAY, 'y', 0, 90, 2],
    [NOW - DAY, 'z', 2, -1, 0],
  ];
  assert.deepEqual([trueRetention(st, 30, NOW).n, trueRetention(st, 30, NOW).rate], [2, 0.5]);
  assert.equal(calibration(st)[2].rate, 0.5);
});

test('answers split into examinable points', () => {
  assert.equal(splitPoints('1) one; 2) two (a; b); 3) three').points.length, 3);
  assert.deepEqual(splitPoints('• a\n• b\n• c').points, ['a', 'b', 'c']);
  assert.equal(splitPoints('Grid; two (x; y; z); drains').points.length, 3);
  assert.equal(splitPoints('A single plain sentence.').points.length, 0);
  assert.equal(splitPoints('(1) x; (2) y; (3) z (1st CAA 1951); (4) w').points.length, 4);
  assert.deepEqual(
    [0, 5, 8, 10].map((n) => gradeForCoverage(n, 10)),
    [0, 1, 2, 3],
  );
  // Splitting never drops text.
  for (const c of pack.cards) {
    const { lead, points } = splitPoints(c.a);
    const kept = (lead + points.join('')).replace(/[^\p{L}]/gu, '').length;
    const all = c.a.replace(/[^\p{L}]/gu, '').length;
    assert.ok(kept === all, `${c.id}: ${kept}/${all}`);
  }
});

test('AI-written answers are flagged, listed for checking and kept out of mock papers', () => {
  const st = fresh();
  const cards = Object.values(st.cards);
  assert.equal(cards.filter((c) => !c.a.trim() || c.needsAnswer).length, 0);
  const ids = poolIds(st, parseSpec({ pool: 'unchecked' }), NOW);
  assert.equal(ids.length, 200);
  assert.ok(ids.every((id) => st.cards[id].tag === AI_TAG));
  const root = 'Geography & Disaster Management';
  assert.ok(ids.every((id) => st.folders[st.folders[st.cards[id].folderId].parentId]?.name === root));
  for (const q of buildMock(st, { subject: 'GS1' }, 100, 5)) assert.notEqual(st.cards[q.cardId].tag, AI_TAG);
  const one = ids[0];
  const own = { ...st.cards[one], tag: '', source: 'user', a: 'mine' };
  const synced = mergePackIntoState({ ...st, cards: { ...st.cards, [one]: own } }, pack, 2).next;
  assert.deepEqual(synced.cards[one], own, 'syncing keeps a checked or rewritten answer');
});

test('mock paper: four distinct options, a valid key, UPSC marking', () => {
  const st = fresh();
  for (const scope of [{}, { subject: 'GS1' }, { subject: 'GS2' }, { subject: 'GS4' }, { folder: 'f-anmed-00' }]) {
    const paper = buildMock(st, scope, 25, 3);
    if (scope.subject === 'GS4') continue;
    assert.equal(paper.length, 25, JSON.stringify(scope));
    assert.equal(new Set(paper.map((q) => q.cardId)).size, 25);
    for (const q of paper) {
      assert.equal(new Set(q.options).size, 4, JSON.stringify(q));
      assert.ok(q.correct >= 0 && q.correct < 4);
      assert.ok(q.original || !q.options.some((o) => /answer|\([a-d]\)/i.test(o)), JSON.stringify(q));
    }
  }
  assert.equal(mockScore(10, 3), 18);
  const originals = Object.values(st.cards).filter(parseOriginal);
  assert.ok(originals.length >= 45, String(originals.length));
});
