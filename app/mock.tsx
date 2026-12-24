import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';

import * as haptics from '@/data/haptics';
import { parseSpec, type SessionParams } from '@/data/session';
import { useStore } from '@/data/store';
import { clock, plural } from '@/lib/format';
import { buildMock, MARK_RIGHT, mockScore, SECONDS_PER_Q, type Mcq } from '@/lib/mcq';
import { goBack } from '@/lib/nav';
import { R, READING_FONT, S, subjectColor, tint, usePalette, useTypography } from '@/theme';
import type { SubjectId } from '@/types';
import { Bar, Btn, Choices, FocusPressable, IconBtn, Loading, Panel, Row, Screen, SectionHead, TopBar } from '@/ui/kit';

type Answer = number | null; // null = skipped
const LETTERS = 'ABCD';
const PAPERS: Array<{ value: string; label: string; subject?: SubjectId }> = [
  { value: 'all', label: 'All of GS' },
  { value: 'GS1', label: 'History, culture, geography', subject: 'GS1' },
  { value: 'GS2', label: 'Polity and governance', subject: 'GS2' },
];

export default function MockScreen() {
  const router = useRouter();
  const C = usePalette();
  const T = useTypography();
  const params = useLocalSearchParams<SessionParams>();
  const { state, ready, dispatch } = useStore();
  const fixed = parseSpec(params);
  const folder = fixed.folder ? state.folders[fixed.folder] : undefined;

  const [scope, setScope] = useState<string>(
    fixed.subject === 'GS1' || fixed.subject === 'GS2' ? fixed.subject : 'all',
  );
  const [count, setCount] = useState(10);
  const [paper, setPaper] = useState<Mcq[] | null>(null);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [startedAt, setStartedAt] = useState(0);
  const [endedAt, setEndedAt] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [tooFew, setTooFew] = useState(false);

  const running = !!paper && !endedAt;
  const limit = (paper?.length ?? 0) * SECONDS_PER_Q * 1000;

  const finish = useCallback(
    (given: Answer[]) => {
      if (!paper) return;
      const t = Date.now();
      const full = paper.map((_, i) => given[i] ?? null);
      const right = full.filter((a, i) => a === paper[i].correct).length;
      const wrong = full.filter((a, i) => a !== null && a !== paper[i].correct).length;
      setAnswers(full);
      setEndedAt(t);
      haptics.success();
      dispatch({
        type: 'logMock',
        result: {
          t,
          label: folder?.name ?? PAPERS.find((p) => p.value === scope)?.label ?? 'GS',
          total: paper.length,
          right,
          wrong,
          skipped: paper.length - right - wrong,
          ms: t - startedAt,
        },
        missed: paper.filter((_, i) => full[i] !== paper[i].correct).map((q) => q.cardId),
      });
    },
    [paper, dispatch, folder, scope, startedAt],
  );

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [running]);

  useEffect(() => {
    if (running && startedAt && now - startedAt >= limit) finish(answers);
  }, [now, running, startedAt, limit, finish, answers]);

  const history = useMemo(() => state.mocks.slice(-5).reverse(), [state.mocks]);

  if (!ready) {
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  }

  const start = () => {
    const t = Date.now();
    const q = buildMock(
      state,
      folder ? { folder: folder.id } : { subject: PAPERS.find((p) => p.value === scope)?.subject },
      count,
      t,
    );
    if (q.length < 4) {
      setTooFew(true);
      return;
    }
    setPaper(q);
    setAnswers([]);
    setEndedAt(0);
    setStartedAt(t);
    setNow(t);
  };

  if (!paper) {
    return (
      <Screen>
        <TopBar onBack={() => goBack(router)} />
        <Text accessibilityRole="header" style={[T.display, { marginTop: S.sm }]}>
          Prelims sprint
        </Text>
        <Text style={[T.body, { color: C.muted }]}>
          {MARK_RIGHT} marks for a right answer, 0.67 off for a wrong one, nothing for a skip. {SECONDS_PER_Q} seconds a
          question, as in Paper I.
        </Text>
        <View style={{ marginTop: S.xl, gap: S.sm }}>
          <Text style={T.h2}>{folder ? 'Topic' : 'Paper'}</Text>
          {folder ? (
            <Text style={T.body}>{folder.name}</Text>
          ) : (
            <Choices label="Paper" options={PAPERS} value={scope} onChange={setScope} />
          )}
        </View>
        <View style={{ marginTop: S.xl, gap: S.sm }}>
          <Text style={T.h2}>Questions</Text>
          <Choices
            label="Questions"
            value={count}
            onChange={setCount}
            options={[10, 25, 50, 100].map((n) => ({
              value: n,
              label: `${n} in ${Math.round((n * SECONDS_PER_Q) / 60)} min`,
            }))}
          />
          <Text style={T.small}>
            Real past questions come first. The rest are made from your cards, with the wrong options taken from the
            same topic.
          </Text>
        </View>
        <Btn
          label="Start the clock"
          icon="timer-outline"
          onPress={start}
          full
          style={{ marginTop: S.xl }}
          testID="start-mock"
        />
        {tooFew ? (
          <Text style={[T.small, { color: C.again, marginTop: S.sm }]}>
            There are not enough factual cards here for a paper. Pick a wider topic.
          </Text>
        ) : null}
        {history.length ? (
          <View style={{ marginTop: S.xl, gap: S.sm }}>
            <SectionHead title="Recent sprints" />
            {history.map((m) => (
              <Row key={m.t}>
                <View style={{ flex: 1 }}>
                  <Text style={T.h2}>{m.label}</Text>
                  <Text style={T.small}>
                    {new Date(m.t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}: {m.right} right,{' '}
                    {m.wrong} wrong, {m.skipped} skipped
                  </Text>
                </View>
                <Text style={T.h2}>
                  {mockScore(m.right, m.wrong)}/{m.total * MARK_RIGHT}
                </Text>
              </Row>
            ))}
          </View>
        ) : null}
      </Screen>
    );
  }

  if (endedAt) {
    const right = answers.filter((a, i) => a === paper[i].correct).length;
    const wrong = answers.filter((a, i) => a !== null && a !== paper[i].correct).length;
    const skipped = paper.length - right - wrong;
    const score = mockScore(right, wrong);
    const missed = paper.filter((q, i) => answers[i] !== q.correct && state.cards[q.cardId]);
    const accuracy = right + wrong ? right / (right + wrong) : 0;
    const note =
      right + wrong === 0
        ? 'You skipped everything. When you can rule out even one option, an attempt gains marks on average.'
        : accuracy < 0.5
          ? `Only ${Math.round(accuracy * 100)}% of your attempts were right. Wrong attempts cost you ${(wrong * 0.67).toFixed(1)} marks. Attempt when you can rule out two options.`
          : skipped > paper.length * 0.3
            ? `You were right on ${Math.round(accuracy * 100)}% of attempts but skipped ${skipped}. With accuracy like that, attempt more.`
            : `${Math.round(accuracy * 100)}% of your attempts were right.`;
    return (
      <Screen>
        <TopBar label="Close" onBack={() => goBack(router)} />
        <Text accessibilityRole="header" style={[T.display, { marginTop: S.sm }]}>
          {score < 0 ? `−${-score}` : score} of {paper.length * MARK_RIGHT} marks
        </Text>
        <Text style={T.body}>
          {right} right, {wrong} wrong, {skipped} skipped in {clock(endedAt - startedAt)}.
        </Text>
        <Text style={[T.body, { marginTop: S.md }]}>{note}</Text>
        <View style={{ flexDirection: 'row', gap: S.sm, marginTop: S.lg }}>
          {missed.length ? (
            <Btn
              label={`Study the ${missed.length} you missed`}
              icon="play"
              grow
              onPress={() => {
                const id = Date.now();
                dispatch({
                  type: 'saveSession',
                  session: { id, label: 'Missed in the sprint', ids: missed.map((q) => q.cardId), cram: false },
                });
                router.replace({ pathname: '/study', params: { resume: String(id) } });
              }}
            />
          ) : null}
          <Btn label="New sprint" variant="secondary" onPress={() => setPaper(null)} />
        </View>
        <View style={{ marginTop: S.xl, gap: S.md }}>
          <SectionHead title="Review" />
          {paper.map((q, i) => (
            <Review key={q.cardId} q={q} n={i + 1} given={answers[i]} full={state.cards[q.cardId]?.a} />
          ))}
        </View>
      </Screen>
    );
  }

  const index = answers.length;
  const q = paper[index];
  if (!q) return null;
  const answer = (a: Answer) => {
    haptics.tick();
    const next = [...answers, a];
    if (next.length === paper.length) finish(next);
    else setAnswers(next);
  };
  const left = limit - (now - startedAt);
  const subject = state.folders[state.cards[q.cardId]?.folderId]?.subject;

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
        <IconBtn icon="close" label="Leave without saving" size={44} onPress={() => setPaper(null)} />
        <Text style={[T.h2, { flex: 1 }]}>
          {index + 1} of {paper.length}
        </Text>
        {index ? (
          <IconBtn
            icon="arrow-undo-outline"
            label="Back one question"
            size={44}
            onPress={() => setAnswers(answers.slice(0, -1))}
          />
        ) : null}
        <Text
          accessibilityLabel={`${clock(left)} left`}
          style={[T.h1, { fontVariant: ['tabular-nums'], color: left < 60_000 ? C.again : C.heading }]}
        >
          {clock(left)}
        </Text>
      </View>
      <View style={{ marginTop: S.md }}>
        <Bar value={index / paper.length} height={4} />
      </View>
      <View style={{ marginTop: S.xl, gap: S.xl }}>
        <View style={{ gap: S.sm }}>
          <Text style={[T.micro, { fontWeight: '700', color: subject ? subjectColor(subject, C.mode) : C.muted }]}>
            {q.original ? 'Past question' : 'Which of these fits best?'}
          </Text>
          <Text style={{ fontFamily: READING_FONT, fontSize: 20, lineHeight: 30, color: C.heading }}>{q.stem}</Text>
        </View>
        <View style={{ gap: S.sm }}>
          {q.options.map((o, i) => (
            <FocusPressable
              key={i}
              testID={`option-${i}`}
              accessibilityLabel={`${LETTERS[i]}: ${o}`}
              onPress={() => answer(i)}
              style={{
                flexDirection: 'row',
                gap: S.md,
                padding: S.md,
                minHeight: 52,
                borderRadius: R.sm,
                borderWidth: 1,
                borderColor: C.borderHi,
                backgroundColor: C.surface,
              }}
            >
              <Text style={[T.body, { fontWeight: '700', color: C.muted }]}>{LETTERS[i]}</Text>
              <Text style={[T.body, { flex: 1 }]}>{o}</Text>
            </FocusPressable>
          ))}
        </View>
        <Btn label="Skip, no penalty" variant="ghost" onPress={() => answer(null)} full testID="skip" />
      </View>
    </Screen>
  );
}

function Review({ q, n, given, full }: { q: Mcq; n: number; given: Answer; full?: string }) {
  const C = usePalette();
  const T = useTypography();
  const ok = given === q.correct;
  const verdict = ok ? 'Right' : given === null ? 'Skipped' : 'Wrong';
  const color = ok ? C.good : given === null ? C.muted : C.again;
  return (
    <Panel style={{ gap: S.sm, borderColor: tint(color, 0.45) }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Ionicons
          name={ok ? 'checkmark-circle' : given === null ? 'remove-circle-outline' : 'close-circle'}
          size={18}
          color={color}
        />
        <Text style={[T.small, { color, fontWeight: '700' }]}>
          {n}. {verdict}
        </Text>
      </View>
      <Text style={[T.body, { fontWeight: '600' }]}>{q.stem}</Text>
      {given !== null && !ok ? <Text style={T.small}>You chose: {q.options[given]}</Text> : null}
      <Text style={[T.small, { color: C.text }]}>{full ?? q.options[q.correct]}</Text>
    </Panel>
  );
}
