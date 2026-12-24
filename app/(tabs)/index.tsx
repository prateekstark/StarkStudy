import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import React, { useMemo } from 'react';
import { Text, View } from 'react-native';

import { advice, doneToday, memory, NEXT_CYCLE, weakTopics } from '@/data/coach';
import * as haptics from '@/data/haptics';
import { nextExam, streak, todayKey } from '@/data/scheduler';
import { buildSession, parseSpec, specParams } from '@/data/session';
import { subjectCounts } from '@/data/stats';
import { useStore } from '@/data/store';
import { minutesLabel, plural } from '@/lib/format';
import { R, S, SUBJECT_ICON, SUBJECT_LABEL, SUBJECTS, subjectColor, tint, usePalette, useTypography } from '@/theme';
import { Bar, Btn, IconBtn, Loading, Notice, Panel, Row, Screen, SectionHead, useNow, type IconName } from '@/ui/kit';

const DEFAULT_CARD_MS = 20_000;

export default function TodayScreen() {
  const router = useRouter();
  const C = usePalette();
  const T = useTypography();
  const { state, ready, dispatch, sync, syncNow, saveFailed } = useStore();
  const now = useNow();

  const queue = useMemo(() => (ready ? buildSession(state, parseSpec({}), now) : []), [state, ready, now]);
  const reviews = queue.filter((id) => state.srs[id]).length;
  const today = todayKey(new Date(now));
  const reviewed = state.dayLog[today] ?? 0;
  const days = streak(state.dayLog);
  const exam = nextExam(state.settings.exams, now);
  const mem = useMemo(() => memory(state, now), [state, now]);
  const tip = useMemo(() => advice(state, now), [state, now]);
  const shaky = useMemo(() => weakTopics(state, now).find((t) => t.recall < 0.85 || t.weak > 0), [state, now]);
  const subjects = useMemo(
    () => SUBJECTS.map((s) => ({ s, c: subjectCounts(state, s, now), m: memory(state, now, s) })),
    [state, now],
  );

  const perCard = useMemo(() => {
    const n = Object.keys(state.dayMs).reduce((sum, k) => sum + (state.dayLog[k] ?? 0), 0);
    const ms = Object.values(state.dayMs).reduce((a, b) => a + b, 0);
    return n >= 20 ? ms / n : DEFAULT_CARD_MS;
  }, [state.dayLog, state.dayMs]);

  if (!ready) {
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  }

  const syncing = sync.phase === 'syncing';

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.xs }}>
        <Text style={[T.small, { flex: 1 }]}>
          {new Date(now).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
        </Text>
        <IconBtn icon="add" label="Add cards" size={44} onPress={() => router.push('/add')} />
        <IconBtn
          icon="sync-outline"
          label="Sync study material"
          size={44}
          loading={syncing}
          onPress={() => void syncNow()}
        />
        <IconBtn icon="settings-outline" label="Settings" size={44} onPress={() => router.push('/settings')} />
      </View>

      <Text accessibilityRole="header" style={[T.display, { marginTop: S.sm }]}>
        {exam ? `${plural(exam.days, 'day')} to ${exam.kind}` : 'Today'}
      </Text>
      <Text style={[T.body, { color: C.muted }]}>
        {mem.seen
          ? `You could recall about ${mem.held.toLocaleString()} of ${mem.total.toLocaleString()} cards right now.`
          : `${mem.total.toLocaleString()} cards ready. Start with twenty.`}
      </Text>

      {saveFailed ? (
        <View style={{ marginTop: S.md }}>
          <Notice
            tone="error"
            text="Your progress is not being saved: this device refused the write. Free some storage, then save a backup from Settings."
          />
        </View>
      ) : null}
      {sync.phase !== 'idle' && sync.message ? (
        <View style={{ marginTop: S.md }}>
          <Notice
            tone={sync.phase === 'error' ? 'error' : syncing ? 'info' : 'success'}
            text={sync.message}
            action={
              sync.phase === 'error' ? (
                <Btn label="Retry" small variant="ghost" onPress={() => void syncNow()} />
              ) : undefined
            }
          />
        </View>
      ) : null}

      <Panel elevated style={{ marginTop: S.lg, gap: S.lg }}>
        {queue.length ? (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.lg }}>
              <Text style={[T.num, { fontSize: 56, lineHeight: 62 }]}>{queue.length}</Text>
              <View style={{ flex: 1 }}>
                <Text style={T.h2}>{queue.length === 1 ? 'card' : 'cards'} to do today</Text>
                <Text style={T.small}>
                  {reviews ? `${reviews} to review, ` : ''}
                  {queue.length - reviews} new. About {minutesLabel(Math.max(60_000, queue.length * perCard))}.
                </Text>
              </View>
            </View>
            <Btn
              label={reviewed ? 'Continue' : 'Start'}
              icon="play"
              onPress={() => {
                haptics.tick();
                router.push('/study');
              }}
              full
              testID="start-today"
            />
          </>
        ) : (
          <>
            <View style={{ gap: S.xs }}>
              <Text style={T.h1}>Today’s cards are done</Text>
              <Text style={T.small}>
                {plural(reviewed, 'review')} today. Spend what is left on a Mains answer or a Prelims sprint.
              </Text>
            </View>
            <Btn
              label="Study something else"
              icon="shuffle"
              variant="secondary"
              onPress={() => router.push('/session')}
              full
            />
          </>
        )}
      </Panel>

      {state.sessions.map((run) => (
        <Row
          key={run.id}
          style={{ marginTop: S.sm }}
          onPress={() => router.push({ pathname: '/study', params: { resume: String(run.id) } })}
          accessibilityLabel={`Resume ${run.label}, ${run.ids.length} cards left`}
          action={
            <IconBtn
              icon="close"
              label="Discard this session"
              size={44}
              onPress={() => dispatch({ type: 'saveSession', session: { ...run, ids: [] } })}
            />
          }
        >
          <Ionicons name="play-forward-outline" size={20} color={C.accent} />
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={T.h2}>
              Resume {run.label}
            </Text>
            <Text style={T.small}>{plural(run.ids.length, 'card')} left</Text>
          </View>
        </Row>
      ))}

      <View style={{ flexDirection: 'row', gap: S.md, marginTop: S.lg, paddingHorizontal: S.xs }}>
        <Ionicons
          name={
            tip.tone === 'warn'
              ? 'alert-circle-outline'
              : tip.tone === 'good'
                ? 'checkmark-circle-outline'
                : 'school-outline'
          }
          size={22}
          color={tip.tone === 'warn' ? C.hard : C.accent}
        />
        <Text style={[T.body, { flex: 1 }]}>{tip.text}</Text>
      </View>

      {!exam ? (
        <Panel style={{ marginTop: S.lg, gap: S.md }}>
          <View style={{ gap: S.xs }}>
            <Text style={T.h2}>When is your exam?</Text>
            <Text style={T.small}>
              With a date, new cards are paced to finish a month early and every card comes back once more in the last
              two weeks.
            </Text>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
            {Date.parse(NEXT_CYCLE.prelims) > now ? (
              <Btn
                label={`${NEXT_CYCLE.label}, Prelims 23 May`}
                small
                onPress={() => {
                  dispatch({ type: 'setExams', exams: { prelims: NEXT_CYCLE.prelims, mains: NEXT_CYCLE.mains } });
                  dispatch({ type: 'setSetting', patch: { autoPace: true } });
                  haptics.success();
                }}
              />
            ) : null}
            <Btn label="Set another date" small variant="secondary" onPress={() => router.push('/settings')} />
          </View>
        </Panel>
      ) : null}

      <View style={{ marginTop: S.xl, gap: S.sm }}>
        <SectionHead
          title="Plan for today"
          right={days ? <Text style={T.small}>{plural(days, 'day')} in a row</Text> : undefined}
        />
        <Task
          icon="layers-outline"
          done={!queue.length && reviewed > 0}
          title="Clear today’s cards"
          detail={queue.length ? `${queue.length} left` : 'Nothing left'}
          to="/study"
        />
        <Task
          icon="timer-outline"
          done={doneToday(state.mocks, now)}
          title="Prelims sprint"
          detail="10 questions, one third off for each wrong answer"
          to="/mock"
        />
        <Task
          icon="create-outline"
          done={doneToday(state.mains, now)}
          title="Write one Mains answer"
          detail="7 minutes, then check it against the points"
          to="/mains"
        />
        {shaky ? (
          <Task
            icon="medkit-outline"
            done={false}
            title={`Repair ${state.folders[shaky.folderId]?.name ?? 'your weakest topic'}`}
            detail={`${Math.round(shaky.recall * 100)}% likely to recall${shaky.weak ? `, ${plural(shaky.weak, 'weak card')}` : ''}`}
            to={{
              pathname: '/study',
              params: specParams({ folder: shaky.folderId, pool: 'all', order: 'smart', limit: 15 }),
            }}
          />
        ) : null}
      </View>

      <View style={{ marginTop: S.xl, gap: S.sm }}>
        <SectionHead title="Subjects" />
        {subjects.map(({ s, c, m }) => {
          const color = subjectColor(s, C.mode);
          return (
            <Row
              action={
                <IconBtn
                  icon="shuffle"
                  label={`Shuffle all of ${s}`}
                  color={color}
                  size={44}
                  onPress={() =>
                    router.push({
                      pathname: '/study',
                      params: specParams({ subject: s, pool: 'all', order: 'shuffle' }),
                    })
                  }
                />
              }
              key={s}
              onPress={() => router.push({ pathname: '/subject/[subject]', params: { subject: s } })}
              accessibilityLabel={`${s}, ${SUBJECT_LABEL[s]}, ${m.seen} of ${m.total} cards studied`}
            >
              <Ionicons name={SUBJECT_ICON[s]} size={22} color={color} />
              <View style={{ flex: 1, gap: 6 }}>
                <View style={{ flexDirection: 'row', gap: S.sm }}>
                  <Text style={T.h2}>{s}</Text>
                  <Text numberOfLines={1} style={[T.small, { flex: 1, lineHeight: 22 }]}>
                    {SUBJECT_LABEL[s]}
                  </Text>
                </View>
                <Bar value={m.total ? m.held / m.total : 0} color={color} height={5} />
                <Text style={T.micro}>
                  {m.seen.toLocaleString()} of {m.total.toLocaleString()} studied
                  {c.weak ? `, ${c.weak} weak` : ''}
                </Text>
              </View>
            </Row>
          );
        })}
      </View>
    </Screen>
  );
}

function Task({
  icon,
  title,
  detail,
  done,
  to,
}: {
  icon: IconName;
  title: string;
  detail: string;
  done: boolean;
  to: Href;
}) {
  const router = useRouter();
  const C = usePalette();
  const T = useTypography();
  return (
    <Row onPress={() => router.push(to)} accessibilityLabel={`${title}. ${done ? 'Done' : detail}`}>
      <View
        style={{
          width: 32,
          height: 32,
          borderRadius: R.pill,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: done ? C.good : tint(C.muted, 0.14),
        }}
      >
        <Ionicons name={done ? 'checkmark' : icon} size={17} color={done ? C.accentInk : C.muted} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[T.h2, done ? { color: C.muted } : null]}>{title}</Text>
        <Text style={T.small}>{done ? 'Done' : detail}</Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color={C.faint} />
    </Row>
  );
}
