import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Platform, Pressable, Text, TextInput, View } from 'react-native';

import * as haptics from '@/data/haptics';
import { todayKey } from '@/data/scheduler';
import {
  breadcrumb,
  missingAnswers,
  starredCards,
  subjectCardIds,
  weakCards,
} from '@/data/stats';
import { buildQueue, subtreeCardIds, useStore, type QueueItem } from '@/data/store';
import { dueLabel, nextInterval, plural } from '@/lib/format';
import { goBack } from '@/lib/nav';
import { R, S, subjectColor, tint, usePalette, useTypography } from '@/theme';
import type { Grade, Srs, SubjectId } from '@/types';
import {
  Bar,
  Btn,
  Empty,
  FocusPressable,
  IconBtn,
  Loading,
  Notice,
  Panel,
  Pill,
  Screen,
  useReducedMotion,
} from '@/ui/kit';

interface SessionEntry extends QueueItem {
  relearning?: boolean;
}

interface HistoryStep {
  index: number;
  cardId: string;
  prevSrs: Srs | undefined;
  dayKey: string;
  prevDayCount: number;
  prevQueueLen: number;
}

export default function StudyScreen() {
  const router = useRouter();
  const C = usePalette();
  const T = useTypography();
  const params = useLocalSearchParams<{ folder?: string; subject?: string; scope?: string }>();
  const { state, ready, dispatch } = useStore();
  const now = Date.now();
  const reduced = useReducedMotion();

  const [queue, setQueue] = useState<SessionEntry[] | null>(null);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [history, setHistory] = useState<HistoryStep[]>([]);
  const [newAnswer, setNewAnswer] = useState('');
  const [saveError, setSaveError] = useState<string | null>(null);
  const fade = useRef(new Animated.Value(0)).current;

  const gradeButtons: Array<{ g: Grade; label: string; key: string; color: string }> = useMemo(
    () => [
      { g: 0, label: 'Again', key: '1', color: C.again },
      { g: 1, label: 'Hard', key: '2', color: C.hard },
      { g: 2, label: 'Good', key: '3', color: C.good },
      { g: 3, label: 'Easy', key: '4', color: C.easy },
    ],
    [C],
  );

  const scopeLabel = useMemo(() => {
    if (params.folder && state.folders[params.folder]) return state.folders[params.folder].name;
    if (params.subject) return params.subject as SubjectId;
    if (params.scope === 'weak') return 'Weak cards';
    if (params.scope === 'starred') return 'Starred cards';
    if (params.scope === 'all') return 'Practice session';
    return 'Daily review';
  }, [params.folder, params.subject, params.scope, state.folders]);

  useEffect(() => {
    if (!ready || queue !== null) return;
    let items: SessionEntry[] = [];

    if (params.scope === 'weak') {
      const hits = weakCards(state, 40);
      items = hits.map((h) => ({ card: h.card, isNew: false }));
    } else if (params.scope === 'starred') {
      const starred = starredCards(state, 60);
      items = starred.map((card) => ({ card, isNew: !state.srs[card.id] }));
    } else if (params.folder) {
      items = buildQueue(state, params.folder, now);
      if (items.length === 0 && params.scope === 'all') {
        const ids = subtreeCardIds(state, params.folder);
        items = ids
          .map((id) => state.cards[id])
          .filter(Boolean)
          .sort((a, b) => (state.srs[a.id]?.due ?? 0) - (state.srs[b.id]?.due ?? 0))
          .slice(0, 30)
          .map((card) => ({ card, isNew: !state.srs[card.id] }));
      }
    } else if (params.subject) {
      const ids = new Set(subjectCardIds(state, params.subject as SubjectId));
      items = buildQueue(state, null, now).filter((q) => ids.has(q.card.id));
      if (items.length === 0 && params.scope === 'all') {
        items = Array.from(ids)
          .map((id) => state.cards[id])
          .filter(Boolean)
          .sort((a, b) => (state.srs[a.id]?.due ?? 0) - (state.srs[b.id]?.due ?? 0))
          .slice(0, 30)
          .map((card) => ({ card, isNew: !state.srs[card.id] }));
      }
    } else if (params.scope === 'all') {
      items = buildQueue(state, null, now);
      if (items.length === 0) {
        items = Object.values(state.cards)
          .sort((a, b) => (state.srs[a.id]?.due ?? 0) - (state.srs[b.id]?.due ?? 0))
          .slice(0, 30)
          .map((card) => ({ card, isNew: !state.srs[card.id] }));
      }
    } else {
      items = buildQueue(state, null, now);
    }

    setQueue(items);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const item = queue && index < queue.length ? queue[index] : null;
  const liveCard = item ? state.cards[item.card.id] ?? item.card : null;
  const answered = grades.filter((g) => g > 0).length;
  const accuracy = grades.length ? Math.round((answered / grades.length) * 100) : 0;

  const reveal = useCallback(() => {
    if (!item || revealed) return;
    setRevealed(true);
    haptics.tick(6);
    if (!reduced) {
      fade.setValue(0);
      Animated.timing(fade, {
        toValue: 1,
        duration: 180,
        useNativeDriver: Platform.OS !== 'web',
      }).start();
    } else {
      fade.setValue(1);
    }
  }, [item, revealed, reduced, fade]);

  const commit = useCallback(
    (g: Grade) => {
      if (!item || !liveCard || !queue) return;
      if (!liveCard.a.trim() && newAnswer.trim()) {
        dispatch({ type: 'updateCard', id: liveCard.id, patch: { a: newAnswer.trim() } });
      } else if (!liveCard.a.trim()) {
        setSaveError('This card has no answer yet. Write one below, then grade it.');
        haptics.warn();
        return;
      }

      const ts = Date.now();
      const dk = todayKey(new Date(ts));
      const prevSrs = state.srs[liveCard.id];
      const prevDayCount = state.dayLog[dk] ?? 0;

      setSaveError(null);
      dispatch({ type: 'grade', cardId: liveCard.id, g, now: ts });
      haptics.commit();

      const prevQueueLen = queue.length;
      if (g === 0 && queue.length < 120) {
        // Re-queue lapsed card a few positions ahead within this session
        const nextQueue = [...queue];
        const insertAt = Math.min(nextQueue.length, index + 4);
        nextQueue.splice(insertAt, 0, { card: liveCard, isNew: false, relearning: true });
        setQueue(nextQueue);
      }

      setHistory((prev) => [...prev, { index, cardId: liveCard.id, prevSrs, dayKey: dk, prevDayCount, prevQueueLen }]);
      setGrades((prev) => [...prev, g]);
      setRevealed(false);
      setNewAnswer('');
      setIndex((i) => i + 1);
      fade.setValue(0);
    },
    [item, liveCard, queue, index, dispatch, newAnswer, fade, state.srs, state.dayLog],
  );

  const undo = useCallback(() => {
    if (history.length === 0 || !queue) return;
    const last = history[history.length - 1];
    dispatch({
      type: 'undoGrade',
      cardId: last.cardId,
      prevSrs: last.prevSrs,
      dayKey: last.dayKey,
      prevDayCount: last.prevDayCount,
    });
    if (queue.length > last.prevQueueLen) {
      // Remove re-queued duplicate
      const nextQueue = [...queue];
      const dupIdx = nextQueue.findIndex((x, idx) => idx > last.index && x.card.id === last.cardId && x.relearning);
      if (dupIdx >= 0) nextQueue.splice(dupIdx, 1);
      setQueue(nextQueue);
    }
    setHistory((prev) => prev.slice(0, -1));
    setGrades((prev) => prev.slice(0, -1));
    setIndex(last.index);
    setRevealed(false);
    setSaveError(null);
    haptics.tick();
  }, [history, queue, dispatch]);

  const finish = useCallback(() => {
    goBack(router);
  }, [router]);

  // Keyboard shortcuts on web: Space/Enter flip, 1-4 grade, Z undo, S star, Esc exit
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT')) return;
      if (e.code === 'Escape') {
        finish();
        return;
      }
      if ((e.key === 'z' || e.key === 'Z') && history.length > 0) {
        e.preventDefault();
        undo();
        return;
      }
      if (!item || !liveCard) return;
      if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        dispatch({ type: 'toggleStar', cardId: liveCard.id });
        return;
      }
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        if (!revealed) reveal();
        return;
      }
      const hit = gradeButtons.find((x) => x.key === e.key);
      if (hit && revealed) {
        e.preventDefault();
        commit(hit.g);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [item, liveCard, revealed, reveal, commit, finish, undo, history.length, gradeButtons, dispatch]);

  if (!ready || queue === null) {
    return (
      <Screen>
        <Loading label="Building study queue…" />
      </Screen>
    );
  }

  if (queue.length === 0) {
    const scopeIds = params.folder
      ? subtreeCardIds(state, params.folder)
      : params.subject
        ? subjectCardIds(state, params.subject as SubjectId)
        : undefined;
    const missing = missingAnswers(state, 1, scopeIds);
    return (
      <Screen>
        <Header onExit={finish} scope={scopeLabel} progress={0} count={0} />
        <View style={{ marginTop: S.xl }}>
          <Empty
            icon="checkmark-done-circle-outline"
            title="All caught up here"
            body={
              params.scope === 'starred'
                ? 'No starred cards yet. Tap the star icon on any card during review to bookmark it.'
                : missing.length
                  ? 'Everything scheduled here is done. There are also cards waiting for flip-side answers.'
                  : 'Every card in this scope is scheduled for later. You can still run an unscheduled practice drill.'
            }
            action={
              <View style={{ gap: S.sm }}>
                {params.scope !== 'starred' && params.scope !== 'weak' ? (
                  <Btn
                    label="Practice unscheduled cards"
                    icon="play-outline"
                    onPress={() =>
                      router.replace({
                        pathname: '/study',
                        params: {
                          ...(params.folder ? { folder: params.folder } : {}),
                          ...(params.subject ? { subject: params.subject } : {}),
                          scope: 'all',
                        },
                      })
                    }
                    full
                  />
                ) : null}
                <Btn label="Back" variant="secondary" onPress={finish} full />
              </View>
            }
          />
        </View>
      </Screen>
    );
  }

  if (!item || !liveCard) {
    const total = grades.length;
    const counts = [0, 1, 2, 3].map((g) => grades.filter((x) => x === g).length);
    return (
      <Screen>
        <Header onExit={finish} scope={scopeLabel} progress={1} count={0} />
        <View style={{ gap: S.lg, marginTop: S.xl }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: R.md,
                backgroundColor: tint(C.good, 0.16),
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="checkmark-done" size={24} color={C.good} />
            </View>
            <View>
              <Text style={T.eyebrow}>Session complete</Text>
              <Text style={T.h1}>{total ? `${plural(total, 'card')} reviewed` : 'Session closed'}</Text>
            </View>
          </View>

          <Panel elevated style={{ gap: S.lg }}>
            <View style={{ flexDirection: 'row', gap: S.md }}>
              <Stat value={String(total)} label="graded" />
              <Stat value={`${accuracy}%`} label="recalled" color={C.good} />
              <Stat value={String(counts[0])} label="again" color={C.again} />
            </View>
            <Bar value={total ? accuracy / 100 : 0} color={C.good} height={8} />
            <View style={{ flexDirection: 'row', gap: S.xs, flexWrap: 'wrap' }}>
              <Pill label={`Again ${counts[0]}`} color={C.again} />
              <Pill label={`Hard ${counts[1]}`} color={C.hard} />
              <Pill label={`Good ${counts[2]}`} color={C.good} />
              <Pill label={`Easy ${counts[3]}`} color={C.easy} />
            </View>
            <Text style={T.small}>
              Cards graded Again were re-practiced and scheduled for short-term reinforcement. Everything else follows SM-2 intervals.
            </Text>
          </Panel>

          <View style={{ gap: S.sm }}>
            <Btn
              label="Continue practicing"
              icon="play-outline"
              onPress={() =>
                router.replace({
                  pathname: '/study',
                  params: {
                    ...(params.folder ? { folder: params.folder } : {}),
                    ...(params.subject ? { subject: params.subject } : {}),
                    scope: 'all',
                  },
                })
              }
              full
            />
            <Btn label="Done" variant="secondary" onPress={finish} full />
          </View>
        </View>
      </Screen>
    );
  }

  const srs = state.srs[liveCard.id];
  const folder = state.folders[liveCard.folderId];
  const color = folder ? subjectColor(folder.subject, C.mode) : C.accent;
  const needsAnswer = !liveCard.a.trim();

  return (
    <Screen bottomPad={16}>
      <Header
        onExit={finish}
        onUndo={history.length > 0 ? undo : undefined}
        scope={scopeLabel}
        progress={index / queue.length}
        count={queue.length - index}
      />

      {/* Card Meta Chips */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: S.md, gap: S.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.xs, flexWrap: 'wrap', flex: 1 }}>
          <Pill label={folder?.subject ?? 'Deck'} color={color} />
          {item.relearning ? (
            <Pill label="relearning" color={C.again} />
          ) : (
            <Pill
              label={item.isNew ? 'new' : `due ${dueLabel(srs?.due ?? 0, now)}`}
              color={item.isNew ? C.good : C.accent}
            />
          )}
          {liveCard.tag ? <Pill label={liveCard.tag} color={C.muted} /> : null}
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.xs }}>
          <IconBtn
            icon={liveCard.starred ? 'star' : 'star-outline'}
            label={liveCard.starred ? 'Remove star' : 'Star card'}
            color={C.star}
            active={!!liveCard.starred}
            size={36}
            onPress={() => {
              haptics.tick();
              dispatch({ type: 'toggleStar', cardId: liveCard.id });
            }}
          />
          <IconBtn
            icon="create-outline"
            label="Edit card"
            size={36}
            onPress={() => router.push({ pathname: '/card/[id]', params: { id: liveCard.id } })}
          />
        </View>
      </View>

      {/* Main Tactile Flashcard */}
      <Pressable
        onPress={() => {
          if (!revealed) reveal();
        }}
        accessibilityRole="button"
        accessibilityLabel={revealed ? 'Card answer shown' : 'Tap to reveal answer'}
        style={{ marginTop: S.md }}
      >
        <Panel
          elevated
          tone={color}
          style={{
            minHeight: 260,
            justifyContent: 'space-between',
            gap: S.lg,
            padding: S.xl,
          }}
        >
          <View style={{ gap: S.md }}>
            <Text style={[T.micro, { color: C.faint }]}>{breadcrumb(state, liveCard.folderId)}</Text>
            <Text style={[T.h1, { fontSize: 20, lineHeight: 29, fontWeight: '700' }]}>{liveCard.q}</Text>
          </View>

          {revealed ? (
            <Animated.View style={{ opacity: reduced ? 1 : fade, gap: S.md }}>
              <View style={{ height: 1.5, backgroundColor: tint(color, 0.35), borderRadius: 1 }} />
              {needsAnswer ? (
                <View style={{ gap: S.sm }}>
                  <Notice tone="info" text="This archived prompt has no answer saved. Write one below, then grade." />
                  <TextInput
                    value={newAnswer}
                    onChangeText={setNewAnswer}
                    multiline
                    accessibilityLabel="Answer for this card"
                    placeholder="Type the answer…"
                    placeholderTextColor={C.faint}
                    style={{
                      minHeight: 96,
                      backgroundColor: C.surfaceHi,
                      borderRadius: R.md,
                      borderWidth: 1,
                      borderColor: C.border,
                      color: C.text,
                      padding: S.md,
                      fontSize: 15.5,
                      lineHeight: 23,
                      textAlignVertical: 'top',
                    }}
                  />
                </View>
              ) : (
                <Text style={[T.body, { fontSize: 16, lineHeight: 26, color: C.text }]}>{liveCard.a}</Text>
              )}
              {liveCard.note ? (
                <View
                  style={{
                    borderLeftWidth: 3,
                    borderLeftColor: tint(color, 0.5),
                    paddingLeft: S.sm,
                    paddingVertical: 2,
                  }}
                >
                  <Text style={[T.small, { color: C.muted }]}>{liveCard.note}</Text>
                </View>
              ) : null}
              {saveError ? <Notice tone="error" text={saveError} /> : null}
            </Animated.View>
          ) : (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                paddingTop: S.lg,
                borderTopWidth: 1,
                borderTopColor: C.border,
              }}
            >
              <Ionicons name="eye-outline" size={16} color={C.faint} />
              <Text style={[T.small, { color: C.faint }]}>Tap card to reveal answer</Text>
            </View>
          )}
        </Panel>
      </Pressable>

      {/* Bottom Controls */}
      {!revealed ? (
        <View style={{ marginTop: S.lg, gap: S.sm }}>
          <Btn label="Show answer" icon="eye-outline" onPress={reveal} full />
          <Text style={[T.micro, { textAlign: 'center', color: C.faint }]}>
            {Platform.OS === 'web'
              ? 'Space to flip · 1–4 to grade · S to star · Z to undo · Esc to exit'
              : 'Recall first, then tap to flip and grade honestly'}
          </Text>
        </View>
      ) : (
        <View style={{ marginTop: S.lg, gap: S.sm }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
            {gradeButtons.map((g) => (
              <GradeButton
                key={g.g}
                label={g.label}
                hint={nextInterval(srs, g.g, now)}
                keycap={g.key}
                color={g.color}
                disabled={needsAnswer && !newAnswer.trim()}
                onPress={() => commit(g.g)}
              />
            ))}
          </View>
          {srs && srs.reps > 0 ? (
            <Text style={[T.micro, { textAlign: 'center', color: C.faint }]}>
              {plural(srs.reps, 'prior review')} · ease {srs.ease.toFixed(2)}
            </Text>
          ) : null}
        </View>
      )}
    </Screen>
  );
}

function GradeButton({
  label,
  hint,
  keycap,
  color,
  onPress,
  disabled,
}: {
  label: string;
  hint: string;
  keycap: string;
  color: string;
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
      accessibilityLabel={`Grade ${label}, next review in ${hint}`}
      style={{
        flexBasis: '48%',
        flexGrow: 1,
        minHeight: 58,
        borderRadius: R.md,
        paddingHorizontal: S.md,
        paddingVertical: S.sm,
        backgroundColor: disabled ? C.surfaceHi : tint(color, C.mode === 'light' ? 0.12 : 0.16),
        borderWidth: 1.2,
        borderColor: disabled ? C.border : tint(color, 0.5),
        justifyContent: 'center',
        alignItems: 'center',
        gap: 2,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Text style={[T.button, { color: disabled ? C.faint : color, fontSize: 15 }]}>{label}</Text>
        {Platform.OS === 'web' ? (
          <Text style={[T.micro, { color: C.faint, fontSize: 10 }]}>[{keycap}]</Text>
        ) : null}
      </View>
      <Text style={[T.micro, { color: disabled ? C.faint : C.muted, fontWeight: '600' }]}>{hint}</Text>
    </FocusPressable>
  );
}

function Header({
  onExit,
  onUndo,
  scope,
  progress,
  count,
}: {
  onExit: () => void;
  onUndo?: () => void;
  scope: string;
  progress: number;
  count: number;
}) {
  const C = usePalette();
  const T = useTypography();
  return (
    <View style={{ gap: S.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
        <IconBtn icon="close" label="End session" onPress={onExit} size={40} />
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={[T.eyebrow, { color: C.accent }]}>
            {scope}
          </Text>
          <Text style={T.micro}>{count > 0 ? `${count} remaining` : 'complete'}</Text>
        </View>
        {onUndo ? <IconBtn icon="arrow-undo-outline" label="Undo last grade" onPress={onUndo} size={40} /> : null}
        <Text style={[T.micro, { color: C.muted, fontWeight: '700', fontVariant: ['tabular-nums'] }]}>
          {Math.round(progress * 100)}%
        </Text>
      </View>
      <Bar value={progress} color={C.accent} height={6} />
    </View>
  );
}

function Stat({ value, label, color }: { value: string; label: string; color?: string }) {
  const C = usePalette();
  const T = useTypography();
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={[T.h1, { color: color ?? C.heading }]}>{value}</Text>
      <Text style={T.micro}>{label}</Text>
    </View>
  );
}
