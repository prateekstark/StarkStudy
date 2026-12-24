import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, Text, TextInput, View } from 'react-native';

import * as haptics from '@/data/haptics';
import { isLeech, retrievability } from '@/data/scheduler';
import {
  buildSession,
  isUnchecked,
  parseSpec,
  specLabel,
  specParams,
  stageOf,
  type SessionParams,
} from '@/data/session';
import { topicOf } from '@/data/stats';
import { scheduleOptions, snapshot, useStore, type GradeSnapshot } from '@/data/store';
import { minutesLabel, nextInterval, plural } from '@/lib/format';
import { goBack } from '@/lib/nav';
import { gradeForCoverage, splitPoints } from '@/lib/points';
import { R, READING_FONT, S, subjectColor, tint, usePalette, useTypography } from '@/theme';
import type { Confidence, Grade } from '@/types';
import { Bar, Btn, Empty, FocusPressable, IconBtn, Loading, Notice, Panel, Pill, Row, Screen } from '@/ui/kit';
import { UncheckedNotice } from '@/ui/UncheckedNotice';

interface Entry {
  id: string;
  again?: boolean;
}

interface Step {
  index: number;
  before: GradeSnapshot;
  queue: Entry[];
  g: Grade;
  conf?: Confidence;
}

/** A failed card returns after this many others: long enough to need real recall. */
const AGAIN_GAP = 5;
const BREAK_AFTER_MS = 25 * 60_000;

const CONFIDENCE: Array<{ value: Confidence; label: string }> = [
  { value: 0, label: 'No idea' },
  { value: 1, label: 'Not sure' },
  { value: 2, label: 'I know it' },
];

export default function StudyScreen() {
  const router = useRouter();
  const C = usePalette();
  const T = useTypography();
  const params = useLocalSearchParams<SessionParams & { resume?: string }>();
  const { state, ready, dispatch } = useStore();
  const spec = parseSpec(params);
  const saved = params.resume ? state.sessions.find((s) => s.id === Number(params.resume)) : undefined;

  const [queue, setQueue] = useState<Entry[] | null>(null);
  const [label, setLabel] = useState('');
  const [cram, setCram] = useState(false);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [conf, setConf] = useState<Confidence | undefined>();
  const [ticked, setTicked] = useState<Set<number>>(new Set());
  const [steps, setSteps] = useState<Step[]>([]);
  const [draft, setDraft] = useState('');
  const [hookOpen, setHookOpen] = useState(false);
  const [hintShown, setHintShown] = useState(false);
  const [breakSeen, setBreakSeen] = useState(false);
  const [studied, setStudied] = useState(0);
  /** Hand-picked and resumed runs are saved as you go; the daily one rebuilds itself. */
  const runId = useRef(Date.now());
  const keep = useRef(spec.pool !== 'due');
  const shownAt = useRef(Date.now());

  useEffect(() => {
    if (!ready || queue !== null) return;
    shownAt.current = Date.now();
    if (saved) {
      keep.current = true;
      runId.current = saved.id;
      setQueue(saved.ids.filter((id) => state.cards[id]).map((id) => ({ id })));
      setLabel(saved.label);
      setCram(saved.cram);
      return;
    }
    setQueue(buildSession(state, spec).map((id) => ({ id })));
    setLabel(specLabel(state, spec));
    setCram(!!spec.cram);
    // The queue is fixed when the session opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const entry = queue?.[index];
  const card = entry ? state.cards[entry.id] : undefined;
  const srs = card ? state.srs[card.id] : undefined;
  const writing = !!card && !card.a.trim();
  const answer = useMemo(() => splitPoints(card?.a ?? ''), [card?.a]);
  const suggested = ticked.size ? gradeForCoverage(ticked.size, answer.points.length) : null;
  const askConfidence = state.settings.confidence && !writing;

  // A card deleted from the editor mid-session is skipped.
  useEffect(() => {
    if (entry && !card && ready) setIndex((i) => i + 1);
  }, [entry, card, ready]);

  const resetCard = useCallback(() => {
    setRevealed(false);
    setConf(undefined);
    setTicked(new Set());
    setDraft('');
    setHookOpen(false);
    setHintShown(false);
    shownAt.current = Date.now();
  }, []);

  const remember = useCallback(
    (nextQueue: Entry[], nextIndex: number) => {
      if (!keep.current) return;
      const ids = nextQueue.slice(nextIndex).map((e) => e.id);
      dispatch({
        type: 'saveSession',
        session: { id: runId.current, label, ids, cram },
      });
    },
    [dispatch, label, cram],
  );

  const reveal = useCallback(
    (c?: Confidence) => {
      if (!card || revealed) return;
      setConf(c);
      setRevealed(true);
      haptics.tick(6);
    },
    [card, revealed],
  );

  const commit = useCallback(
    (g: Grade) => {
      if (!card || !queue || !revealed) return;
      if (writing) {
        if (!draft.trim()) {
          haptics.warn();
          return;
        }
        dispatch({ type: 'updateCard', id: card.id, patch: { a: draft.trim() } });
      }
      const now = Date.now();
      const ms = now - shownAt.current;
      const before = snapshot(state, card.id, now);
      dispatch({ type: 'grade', cardId: card.id, g, now, ms, conf, cram });
      haptics.commit();
      let next = queue;
      if (g === 0) {
        next = [...queue];
        next.splice(Math.min(next.length, index + 1 + AGAIN_GAP), 0, { id: card.id, again: true });
        setQueue(next);
      }
      setSteps((prev) => [...prev, { index, before, queue, g, conf }]);
      setStudied((n) => n + Math.min(ms, 120_000));
      setIndex(index + 1);
      remember(next, index + 1);
      resetCard();
    },
    [card, queue, revealed, writing, draft, state, conf, cram, index, dispatch, remember, resetCard],
  );

  const undo = useCallback(() => {
    const last = steps[steps.length - 1];
    if (!last) return;
    dispatch({ type: 'undoGrade', before: last.before });
    setQueue(last.queue);
    setIndex(last.index);
    setSteps((prev) => prev.slice(0, -1));
    remember(last.queue, last.index);
    resetCard();
    haptics.tick();
  }, [steps, dispatch, remember, resetCard]);

  const finish = useCallback(() => goBack(router), [router]);

  const star = useCallback(() => {
    if (!card) return;
    haptics.tick();
    dispatch({ type: 'toggleStar', cardId: card.id });
  }, [card, dispatch]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el?.tagName === 'TEXTAREA' || el?.tagName === 'INPUT' || e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 'escape') finish();
      else if (key === 'z') undo();
      else if (key === 's') star();
      else if (key === ' ' || key === 'enter') {
        // A focused button handles its own key press.
        if (el?.getAttribute('role') === 'button' && !revealed && key === 'enter') return;
        e.preventDefault();
        reveal();
      } else if (!revealed && askConfidence && /^[1-3]$/.test(key)) reveal((Number(key) - 1) as Confidence);
      else if (revealed && /^[1-4]$/.test(key)) commit((Number(key) - 1) as Grade);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [finish, undo, star, reveal, commit, revealed, askConfidence]);

  if (!ready || queue === null || (entry && !card)) {
    return (
      <Screen>
        <Loading label="Building your session…" />
      </Screen>
    );
  }

  if (queue.length === 0) {
    return (
      <Screen>
        <Header onExit={finish} label={label} progress={0} left={0} />
        <View style={{ marginTop: S.xl }}>
          <Empty
            icon="checkmark-done-outline"
            title={spec.pool === 'due' ? 'Nothing is due here' : 'No cards match'}
            body={
              spec.pool === 'due'
                ? 'Everything scheduled is done. Resting is part of the method: recall is stronger after a gap. To keep going, study the whole set or pick another topic.'
                : 'Try a different set of cards, or widen the topic.'
            }
            action={
              <View style={{ gap: S.sm }}>
                <Btn
                  label="Shuffle everything here"
                  icon="shuffle"
                  onPress={() => {
                    router.replace({
                      pathname: '/session',
                      params: specParams({ folder: spec.folder, subject: spec.subject, pool: 'all', order: 'shuffle' }),
                    });
                  }}
                  full
                />
                <Btn label="Back" variant="secondary" onPress={finish} full />
              </View>
            }
          />
        </View>
      </Screen>
    );
  }

  if (!card || !entry) {
    return <Summary steps={steps} label={label} studied={studied} cram={cram} onDone={finish} onUndo={undo} />;
  }

  const folder = state.folders[card.folderId];
  const color = folder ? subjectColor(folder.subject, C.mode) : C.accent;
  const hook = state.hooks[card.id];
  const leech = srs ? isLeech(srs) : false;
  const now = Date.now();
  const status = entry.again ? 'Again' : !srs ? 'New' : `${Math.round(retrievability(srs, now) * 100)}% likely`;

  return (
    <Screen
      bottomPad={24}
      footer={
        <Footer>
          {!revealed ? (
            askConfidence ? (
              <View style={{ gap: S.sm }}>
                <Text style={[T.small, { textAlign: 'center' }]}>
                  Say your answer, then check it. How sure are you?
                </Text>
                <View style={{ flexDirection: 'row', gap: S.sm }}>
                  {CONFIDENCE.map((c) => (
                    <Btn
                      key={c.value}
                      label={c.label}
                      variant={c.value === 2 ? 'primary' : 'secondary'}
                      onPress={() => reveal(c.value)}
                      style={{ flex: 1, paddingHorizontal: S.xs }}
                      testID={`conf-${c.value}`}
                    />
                  ))}
                </View>
              </View>
            ) : (
              <Btn label={writing ? 'Write the answer' : 'Show answer'} onPress={() => reveal()} full />
            )
          ) : (
            <View style={{ gap: S.sm }}>
              {conf === 2 ? (
                <Text style={[T.small, { textAlign: 'center' }]}>
                  You said you knew this. Grade what you actually recalled.
                </Text>
              ) : null}
              <View style={{ flexDirection: 'row', gap: S.sm }}>
                {(['Again', 'Hard', 'Good', 'Easy'] as const).map((name, i) => (
                  <GradeButton
                    key={name}
                    label={name}
                    hint={cram ? '' : nextInterval(srs, i as Grade, now, scheduleOptions(state, card.id, now))}
                    color={[C.again, C.hard, C.good, C.easy][i]}
                    suggested={suggested === i}
                    disabled={writing && !draft.trim()}
                    onPress={() => commit(i as Grade)}
                  />
                ))}
              </View>
            </View>
          )}
        </Footer>
      }
    >
      <Header
        onExit={finish}
        onUndo={steps.length ? undo : undefined}
        label={label}
        progress={index / queue.length}
        left={queue.length - index}
        cram={cram}
      />

      {studied > BREAK_AFTER_MS && !breakSeen ? (
        <View style={{ marginTop: S.md }}>
          <Notice
            text={`${minutesLabel(studied)} of focused recall. Take five minutes away from the screen.`}
            action={<Btn label="OK" small variant="ghost" onPress={() => setBreakSeen(true)} />}
          />
        </View>
      ) : null}

      <Pressable
        onPress={() => {
          if (!revealed && !askConfidence) reveal();
        }}
        disabled={revealed || askConfidence}
        style={{ marginTop: S.lg }}
      >
        <Panel elevated style={{ minHeight: 280, padding: 0, overflow: 'hidden', flexDirection: 'row' }}>
          {/* Answer-sheet margin, in the subject's colour. */}
          <View
            style={{
              width: 28,
              borderRightWidth: 1.5,
              borderRightColor: tint(color, 0.55),
              backgroundColor: tint(color, 0.06),
            }}
          />
          <View style={{ flex: 1, padding: S.lg, gap: S.lg }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: S.sm }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[T.micro, { color, fontWeight: '700' }]}>
                  {[
                    folder?.subject,
                    stageOf(state, card) === 'mains' ? 'Mains' : stageOf(state, card) === 'prelims' ? 'Prelims' : null,
                    status,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
                <Text numberOfLines={2} style={T.micro}>
                  {state.folders[topicOf(state, card.folderId)]?.name}
                </Text>
              </View>
              <IconBtn
                icon={card.starred ? 'star' : 'star-outline'}
                label={card.starred ? 'Remove star' : 'Star card'}
                color={C.star}
                active={!!card.starred}
                onPress={star}
              />
              <IconBtn
                icon="create-outline"
                label="Edit card"
                onPress={() => router.push({ pathname: '/card/[id]', params: { id: card.id } })}
              />
            </View>

            <Text selectable style={{ fontFamily: READING_FONT, fontSize: 21, lineHeight: 31, color: C.heading }}>
              {card.q}
            </Text>

            {!revealed && hook ? (
              hintShown ? (
                <Text style={[T.body, { color: C.hard }]}>{hook}</Text>
              ) : (
                <Btn
                  label="Show my hook"
                  icon="bulb-outline"
                  small
                  variant="ghost"
                  onPress={() => setHintShown(true)}
                  style={{ alignSelf: 'flex-start' }}
                />
              )
            ) : null}

            {revealed ? (
              <View
                style={{
                  gap: S.md,
                  borderTopWidth: 1,
                  borderTopColor: C.border,
                  paddingTop: S.lg,
                }}
              >
                <UncheckedNotice card={card} />
                {writing ? (
                  <TextInput
                    value={draft}
                    onChangeText={setDraft}
                    multiline
                    accessibilityLabel="Answer for this card"
                    placeholder="This card has no answer yet. Write yours from your notes…"
                    placeholderTextColor={C.faint}
                    style={{
                      minHeight: 130,
                      backgroundColor: C.bg,
                      borderRadius: R.sm,
                      borderWidth: 1,
                      borderColor: C.borderHi,
                      color: C.text,
                      padding: S.md,
                      fontSize: 16,
                      lineHeight: 24,
                      textAlignVertical: 'top',
                    }}
                  />
                ) : (
                  <Answer
                    lead={answer.lead}
                    points={answer.points}
                    ticked={ticked}
                    onTick={(i) =>
                      setTicked((prev) => {
                        const next = new Set(prev);
                        if (!next.delete(i)) next.add(i);
                        return next;
                      })
                    }
                  />
                )}
                {card.note || (card.tag && !isUnchecked(card)) ? (
                  <Text style={T.small}>
                    {[isUnchecked(card) ? '' : card.tag, card.note].filter(Boolean).join(' · ')}
                  </Text>
                ) : null}
                {!writing ? (
                  <Hook
                    key={card.id}
                    text={hook}
                    leech={leech}
                    open={hookOpen}
                    onOpen={setHookOpen}
                    onSave={(text) => dispatch({ type: 'setHook', cardId: card.id, text })}
                  />
                ) : null}
              </View>
            ) : null}
          </View>
        </Panel>
      </Pressable>

      {Platform.OS === 'web' ? (
        <Text style={[T.micro, { textAlign: 'center', marginTop: S.md }]}>
          {revealed ? '1–4 grade' : askConfidence ? '1–3 confidence, Space to show' : 'Space to show'} · S star · Z undo
          · Esc leave
        </Text>
      ) : null}
    </Screen>
  );
}

/** Model answer. Lists become a checklist, so the grade rests on points recalled, not a feeling. */
function Answer({
  lead,
  points,
  ticked,
  onTick,
}: {
  lead: string;
  points: string[];
  ticked: Set<number>;
  onTick: (i: number) => void;
}) {
  const C = usePalette();
  const T = useTypography();
  const text = { fontFamily: READING_FONT, fontSize: 16.5, lineHeight: 26, color: C.text } as const;
  if (!points.length)
    return (
      <Text selectable style={text}>
        {lead}
      </Text>
    );
  return (
    <View style={{ gap: S.xs }}>
      {lead ? (
        <Text selectable style={[text, { marginBottom: S.xs }]}>
          {lead}
        </Text>
      ) : null}
      <Text style={[T.small, { marginBottom: 2 }]}>
        {ticked.size ? `${ticked.size} of ${points.length} points recalled` : 'Tick the points you recalled'}
      </Text>
      {points.map((p, i) => {
        const on = ticked.has(i);
        return (
          <Pressable
            key={i}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            accessibilityLabel={p}
            onPress={() => onTick(i)}
            style={{ flexDirection: 'row', gap: S.sm, paddingVertical: 6, minHeight: 40 }}
          >
            <Ionicons
              name={on ? 'checkbox' : 'square-outline'}
              size={20}
              color={on ? C.good : C.faint}
              style={{ marginTop: 3 }}
            />
            <Text style={[text, { flex: 1 }]}>{p}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function Hook({
  text,
  leech,
  open,
  onOpen,
  onSave,
}: {
  text?: string;
  leech: boolean;
  open: boolean;
  onOpen: (v: boolean) => void;
  onSave: (text: string) => void;
}) {
  const C = usePalette();
  const T = useTypography();
  const [draft, setDraft] = useState(text ?? '');
  if (open) {
    return (
      <View style={{ gap: S.sm }}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          multiline
          autoFocus
          accessibilityLabel="Memory hook"
          placeholder="An acronym, an image, a link to something you already know…"
          placeholderTextColor={C.faint}
          style={{
            minHeight: 72,
            borderWidth: 1,
            borderColor: C.borderHi,
            borderRadius: R.sm,
            backgroundColor: C.bg,
            color: C.text,
            padding: S.md,
            fontSize: 15,
            textAlignVertical: 'top',
          }}
        />
        <View style={{ flexDirection: 'row', gap: S.sm }}>
          <Btn
            label="Save hook"
            small
            onPress={() => {
              onSave(draft);
              onOpen(false);
            }}
          />
          <Btn label="Cancel" small variant="quiet" onPress={() => onOpen(false)} />
        </View>
      </View>
    );
  }
  return (
    <View style={{ gap: S.sm }}>
      {text ? <Text style={[T.body, { color: C.hard }]}>{text}</Text> : null}
      {leech && !text ? (
        <Text style={[T.small, { color: C.again }]}>
          This card has slipped four times or more. Give it a hook of your own before you see it again.
        </Text>
      ) : null}
      <Btn
        label={text ? 'Edit hook' : 'Add a memory hook'}
        icon="bulb-outline"
        small
        variant={leech && !text ? 'secondary' : 'ghost'}
        onPress={() => onOpen(true)}
        style={{ alignSelf: 'flex-start' }}
      />
    </View>
  );
}

function Summary({
  steps,
  label,
  studied,
  cram,
  onDone,
  onUndo,
}: {
  steps: Step[];
  label: string;
  studied: number;
  cram: boolean;
  onDone: () => void;
  onUndo: () => void;
}) {
  const C = usePalette();
  const T = useTypography();
  const router = useRouter();
  const { state } = useStore();
  const cards = new Set(steps.map((s) => s.before.cardId)).size;
  const firstTry = new Map<string, Grade>();
  for (const s of steps) if (!firstTry.has(s.before.cardId)) firstTry.set(s.before.cardId, s.g);
  const recalled = [...firstTry.values()].filter((g) => g > 0).length;
  const slips = [...new Set(steps.filter((s) => s.g === 0 && s.conf === 2).map((s) => s.before.cardId))].filter(
    (id) => state.cards[id],
  );
  return (
    <Screen>
      <Header
        onExit={onDone}
        onUndo={steps.length ? onUndo : undefined}
        label={label}
        progress={1}
        left={0}
        cram={cram}
      />
      <View style={{ gap: S.xl, marginTop: S.xl }}>
        <View style={{ gap: S.xs }}>
          <Text style={T.display}>{cards ? `${plural(cards, 'card')} done` : 'Session closed'}</Text>
          {cards ? (
            <Text style={T.body}>
              You recalled {recalled} on the first try, in {minutesLabel(studied)}.
              {cram ? ' This was practice, so your schedule has not changed.' : ''}
            </Text>
          ) : null}
        </View>
        {cards ? <Bar value={recalled / cards} color={C.good} height={10} /> : null}
        {slips.length ? (
          <View style={{ gap: S.sm }}>
            <Text style={T.h2}>You were sure, but missed these</Text>
            <Text style={T.small}>
              Confident errors are corrected best when you study the right answer straight away.
            </Text>
            {slips.slice(0, 8).map((id) => (
              <Row
                key={id}
                onPress={() => router.push({ pathname: '/card/[id]', params: { id } })}
                accessibilityLabel={state.cards[id].q.slice(0, 80)}
              >
                <Text numberOfLines={2} style={[T.small, { flex: 1, color: C.text }]}>
                  {state.cards[id].q}
                </Text>
                <Ionicons name="chevron-forward" size={16} color={C.faint} />
              </Row>
            ))}
          </View>
        ) : null}
        <Btn label="Done" onPress={onDone} full />
      </View>
    </Screen>
  );
}

function Footer({ children }: { children: React.ReactNode }) {
  const C = usePalette();
  return (
    <View style={{ borderTopWidth: 1, borderTopColor: C.border, backgroundColor: C.surface }}>
      <View style={{ width: '100%', maxWidth: 740, alignSelf: 'center', padding: S.md, paddingBottom: S.xl }}>
        {children}
      </View>
    </View>
  );
}

function GradeButton({
  label,
  hint,
  color,
  suggested,
  onPress,
  disabled,
}: {
  label: string;
  hint: string;
  color: string;
  suggested: boolean;
  onPress: () => void;
  disabled?: boolean;
}) {
  const C = usePalette();
  const T = useTypography();
  return (
    <FocusPressable
      testID={`grade-${label.toLowerCase()}`}
      disabled={disabled}
      onPress={onPress}
      accessibilityLabel={`${label}${hint ? `, next review in ${hint}` : ''}${suggested ? ', suggested' : ''}`}
      style={{
        flex: 1,
        minHeight: 60,
        borderRadius: R.sm,
        backgroundColor: disabled ? C.surfaceHi : suggested ? color : tint(color, C.mode === 'light' ? 0.1 : 0.16),
        borderWidth: 1.5,
        borderColor: disabled ? C.border : color,
        justifyContent: 'center',
        alignItems: 'center',
      }}
    >
      <Text style={[T.button, { color: disabled ? C.faint : suggested ? C.accentInk : color }]}>{label}</Text>
      {hint ? <Text style={[T.micro, { color: suggested && !disabled ? C.accentInk : C.muted }]}>{hint}</Text> : null}
    </FocusPressable>
  );
}

function Header({
  onExit,
  onUndo,
  label,
  progress,
  left,
  cram,
}: {
  onExit: () => void;
  onUndo?: () => void;
  label: string;
  progress: number;
  left: number;
  cram?: boolean;
}) {
  const T = useTypography();
  const C = usePalette();
  return (
    <View style={{ gap: S.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
        <IconBtn icon="close" label="End session" onPress={onExit} size={44} />
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={T.h2}>
            {label}
          </Text>
          <Text style={T.micro}>{left > 0 ? `${left.toLocaleString()} left` : 'Complete'}</Text>
        </View>
        {cram ? <Pill label="Practice only" color={C.muted} /> : null}
        {onUndo ? <IconBtn icon="arrow-undo-outline" label="Undo last grade" onPress={onUndo} size={44} /> : null}
      </View>
      <Bar value={progress} height={4} />
    </View>
  );
}
