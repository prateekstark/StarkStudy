import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import * as haptics from '@/data/haptics';
import { hasAnswer, isPyq, parseSpec, scopeIds, shuffle, stageOf, type SessionParams } from '@/data/session';
import { breadcrumb } from '@/data/stats';
import { useStore } from '@/data/store';
import { clock, minutesLabel, plural } from '@/lib/format';
import { goBack } from '@/lib/nav';
import { gradeForCoverage, splitPoints } from '@/lib/points';
import { R, READING_FONT, S, SUBJECTS, subjectColor, usePalette, useTypography } from '@/theme';
import type { StudyState, SubjectId } from '@/types';
import { Btn, Choices, Loading, Panel, Row, Screen, SectionHead, TopBar } from '@/ui/kit';
import { UncheckedNotice } from '@/ui/UncheckedNotice';

const LENGTHS = [
  { value: 10, label: '10 marks: 150 words, 7 min', words: 150, minutes: 7 },
  { value: 15, label: '15 marks: 250 words, 11 min', words: 250, minutes: 11 },
];

/** Questions with a multi-point answer, past papers and least-practised first. */
function questions(state: StudyState, scope: { folder?: string; subject?: SubjectId }): string[] {
  const tried = new Map<string, number>();
  for (const m of state.mains) tried.set(m.cardId, m.t);
  const ids = scopeIds(state, scope).filter((id) => {
    const card = state.cards[id];
    if (!hasAnswer(card) || stageOf(state, card) === 'prelims') return false;
    // Essay stories and quotations are recall material, not questions.
    if (state.folders[card.folderId]?.subject === 'Essay' || /^(quote recall|[“"])/i.test(card.q)) return false;
    return splitPoints(card.a).points.length >= 4;
  });
  const rank = (id: string) => (tried.has(id) ? 2 : isPyq(state.cards[id]) ? 0 : 1);
  return shuffle(ids, Date.now()).sort((a, b) => rank(a) - rank(b));
}

export default function MainsScreen() {
  const router = useRouter();
  const C = usePalette();
  const T = useTypography();
  const params = useLocalSearchParams<SessionParams>();
  const fixed = parseSpec(params);
  const { state, ready, dispatch } = useStore();
  const [subject, setSubject] = useState<SubjectId | 'all'>(fixed.subject ?? 'all');
  const [length, setLength] = useState(10);
  const [list, setList] = useState<string[] | null>(null);
  const [at, setAt] = useState(0);
  const [phase, setPhase] = useState<'pick' | 'write' | 'check' | 'done'>('pick');
  const [startedAt, setStartedAt] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [text, setText] = useState('');
  const [ticked, setTicked] = useState<Set<number>>(new Set());
  const [spent, setSpent] = useState(0);

  const refill = useCallback(
    (s: SubjectId | 'all') => {
      setList(questions(state, fixed.folder ? { folder: fixed.folder } : { subject: s === 'all' ? undefined : s }));
      setAt(0);
    },
    [state, fixed.folder],
  );
  useEffect(() => {
    if (ready && !list) refill(subject);
  }, [ready, list, refill, subject]);
  useEffect(() => {
    if (phase !== 'write') return;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [phase]);

  const available = useMemo(
    () => SUBJECTS.filter((s) => s !== 'Essay' && questions(state, { subject: s }).length),
    // Counting once per library change is enough.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state.cards],
  );

  if (!ready || !list) {
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  }

  const card = list.length ? state.cards[list[at % list.length]] : undefined;
  const plan = LENGTHS.find((l) => l.value === length) ?? LENGTHS[0];
  const back = <TopBar label={phase === 'pick' ? 'Back' : 'Close'} onBack={() => goBack(router)} />;

  if (!card) {
    return (
      <Screen>
        {back}
        <Text style={[T.display, { marginTop: S.sm }]}>No Mains questions here</Text>
        <Text style={T.body}>This topic has no cards with a multi-point answer. Try a wider topic.</Text>
      </Screen>
    );
  }

  const answer = splitPoints(card.a);
  const folder = state.folders[card.folderId];
  const question = (
    <View style={{ gap: S.sm }}>
      <Text style={[T.small, { color: folder ? subjectColor(folder.subject, C.mode) : C.muted }]}>
        {breadcrumb(state, card.folderId)}
      </Text>
      <Text selectable style={{ fontFamily: READING_FONT, fontSize: 22, lineHeight: 32, color: C.heading }}>
        {card.q}
      </Text>
    </View>
  );
  const nextQuestion = () => {
    setAt((n) => n + 1);
    setText('');
    setTicked(new Set());
    setPhase('pick');
  };

  if (phase === 'pick') {
    const recent = state.mains
      .slice(-5)
      .reverse()
      .filter((m) => state.cards[m.cardId]);
    return (
      <Screen>
        {back}
        <Text accessibilityRole="header" style={[T.display, { marginTop: S.sm }]}>
          Mains answer
        </Text>
        {!fixed.folder ? (
          <View style={{ marginTop: S.lg }}>
            <Choices
              label="Paper"
              value={subject}
              options={[
                { value: 'all' as const, label: 'Any paper' },
                ...available.map((s) => ({ value: s, label: s, color: subjectColor(s, C.mode) })),
              ]}
              onChange={(s) => {
                setSubject(s);
                refill(s);
              }}
            />
          </View>
        ) : null}
        <Panel elevated style={{ marginTop: S.lg, gap: S.lg }}>
          {question}
          <Btn
            label="Different question"
            icon="shuffle"
            small
            variant="ghost"
            onPress={() => setAt((n) => n + 1)}
            style={{ alignSelf: 'flex-start' }}
          />
        </Panel>
        <View style={{ marginTop: S.xl, gap: S.sm }}>
          <Text style={T.h2}>Length</Text>
          <Choices label="Length" value={length} options={LENGTHS} onChange={setLength} />
        </View>
        <Btn
          label="Start writing"
          icon="create-outline"
          full
          style={{ marginTop: S.xl }}
          testID="start-mains"
          onPress={() => {
            const t = Date.now();
            setStartedAt(t);
            setNow(t);
            setPhase('write');
          }}
        />
        {recent.length ? (
          <View style={{ marginTop: S.xl, gap: S.sm }}>
            <SectionHead title="Recent answers" />
            {recent.map((m) => (
              <Row key={m.t} onPress={() => router.push({ pathname: '/card/[id]', params: { id: m.cardId } })}>
                <Text numberOfLines={2} style={[T.small, { flex: 1, color: C.text }]}>
                  {state.cards[m.cardId].q}
                </Text>
                <Text style={T.h2}>
                  {m.covered}/{m.total}
                </Text>
              </Row>
            ))}
          </View>
        ) : null}
      </Screen>
    );
  }

  if (phase === 'write') {
    const elapsed = now - startedAt;
    const left = plan.minutes * 60_000 - elapsed;
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    return (
      <Screen>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ flex: 1 }}>{back}</View>
          <Text style={[T.h1, { fontVariant: ['tabular-nums'], color: left < 0 ? C.again : C.heading }]}>
            {left < 0 ? `+${clock(-left)} over` : clock(left)}
          </Text>
        </View>
        <View style={{ marginTop: S.md, gap: S.lg }}>
          {question}
          <Text style={T.small}>
            Write on paper if you can; the exam is by hand. One or two lines to open, three or four headed points with
            an article, case or example each, then a way forward.
          </Text>
          <TextInput
            value={text}
            onChangeText={setText}
            multiline
            accessibilityLabel="Your answer"
            placeholder="Or type your answer or outline here"
            placeholderTextColor={C.faint}
            style={{
              minHeight: 240,
              borderRadius: R.sm,
              borderWidth: 1,
              borderColor: C.borderHi,
              backgroundColor: C.surface,
              color: C.text,
              padding: S.lg,
              fontSize: 16,
              lineHeight: 27,
              fontFamily: READING_FONT,
              textAlignVertical: 'top',
            }}
          />
          {words ? (
            <Text style={T.small}>
              {words} of {plan.words} words
            </Text>
          ) : null}
          <Btn
            label="Finish and check"
            full
            testID="finish-mains"
            onPress={() => {
              setSpent(Date.now() - startedAt);
              setPhase('check');
              haptics.tick();
            }}
          />
        </View>
      </Screen>
    );
  }

  const total = answer.points.length;
  const missed = answer.points.filter((_, i) => !ticked.has(i));
  if (phase === 'done') {
    return (
      <Screen>
        {back}
        <Text accessibilityRole="header" style={[T.display, { marginTop: S.sm }]}>
          {ticked.size} of {total} points
        </Text>
        <Text style={T.body}>
          In {minutesLabel(spent)}, against {plan.minutes} allowed. This card’s next review now reflects how much you
          covered.
        </Text>
        {missed.length ? (
          <View style={{ marginTop: S.xl, gap: S.sm }}>
            <SectionHead title="Add these next time" />
            {missed.map((p, i) => (
              <Text key={i} style={[T.body, { fontFamily: READING_FONT }]}>
                {p}
              </Text>
            ))}
          </View>
        ) : null}
        <View style={{ gap: S.sm, marginTop: S.xl }}>
          <Btn label="Another question" icon="create-outline" onPress={nextQuestion} full />
          <Btn label="Done" variant="secondary" onPress={() => goBack(router)} full />
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      {back}
      <View style={{ marginTop: S.md, gap: S.lg }}>
        {question}
        {text.trim() ? (
          <Panel style={{ gap: S.xs }}>
            <Text style={T.small}>Your answer</Text>
            <Text style={[T.body, { fontFamily: READING_FONT }]}>{text.trim()}</Text>
          </Panel>
        ) : null}
        <View style={{ gap: S.xs }}>
          <UncheckedNotice card={card} />
          <Text style={T.h2}>Tick every point your answer made</Text>
          {answer.lead ? <Text style={[T.body, { fontFamily: READING_FONT }]}>{answer.lead}</Text> : null}
          {answer.points.map((p, i) => {
            const on = ticked.has(i);
            return (
              <Pressable
                key={i}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                accessibilityLabel={p}
                onPress={() =>
                  setTicked((prev) => {
                    const next = new Set(prev);
                    if (!next.delete(i)) next.add(i);
                    return next;
                  })
                }
                style={{ flexDirection: 'row', gap: S.sm, paddingVertical: S.sm, minHeight: 44 }}
              >
                <Ionicons name={on ? 'checkbox' : 'square-outline'} size={22} color={on ? C.good : C.faint} />
                <Text style={[T.body, { flex: 1, fontFamily: READING_FONT }]}>{p}</Text>
              </Pressable>
            );
          })}
        </View>
        <Btn
          label={`Save: ${ticked.size} of ${plural(total, 'point')}`}
          full
          testID="save-mains"
          onPress={() => {
            const t = Date.now();
            dispatch({ type: 'grade', cardId: card.id, g: gradeForCoverage(ticked.size, total), now: t });
            dispatch({ type: 'logMains', attempt: { t, cardId: card.id, covered: ticked.size, total, ms: spent } });
            haptics.success();
            setPhase('done');
          }}
        />
      </View>
    </Screen>
  );
}
