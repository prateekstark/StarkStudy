import { useRouter } from 'expo-router';
import React, { useMemo } from 'react';
import { Text, View } from 'react-native';

import {
  calibration,
  effectiveNewPerDay,
  forecast,
  leechIds,
  memory,
  pace,
  trueRetention,
  weakTopics,
} from '@/data/coach';
import { nextExam, streak } from '@/data/scheduler';
import { specParams } from '@/data/session';
import { recentDays } from '@/data/stats';
import { useStore } from '@/data/store';
import { minutesLabel, plural } from '@/lib/format';
import { mockScore, MARK_RIGHT } from '@/lib/mcq';
import { S, SUBJECT_LABEL, SUBJECTS, subjectColor, usePalette, useTypography } from '@/theme';
import { Columns } from '@/ui/Columns';
import { Bar, IconBtn, Loading, Panel, Row, Screen, SectionHead, useNow } from '@/ui/kit';

const pct = (n: number) => `${Math.round(n * 100)}%`;
const CONFIDENCE = ['No idea', 'Not sure', 'I know it'];
const day = (ms: number, opts: Intl.DateTimeFormatOptions) => new Date(ms).toLocaleDateString(undefined, opts);

export default function InsightsScreen() {
  const router = useRouter();
  const C = usePalette();
  const T = useTypography();
  const { state, ready } = useStore();
  const now = useNow();

  const data = useMemo(
    () => ({
      mem: memory(state, now),
      subjects: SUBJECTS.map((s) => ({ s, m: memory(state, now, s) })),
      ret: trueRetention(state, 30, now),
      cal: calibration(state),
      load: forecast(state, 14, now),
      weak: weakTopics(state, now).slice(0, 6),
      leeches: leechIds(state),
      pace: pace(state, now),
      daily: effectiveNewPerDay(state, now),
      days: recentDays(state, 14),
    }),
    [state, now],
  );

  if (!ready) {
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  }

  const { mem, subjects, ret, cal, load, weak, leeches, days } = data;
  const exam = nextExam(state.settings.exams, now);
  const reviews = days.reduce((n, d) => n + d.count, 0);
  const minutes = days.reduce((n, d) => n + (state.dayMs[d.key] ?? 0), 0);
  const judged = cal.reduce((n, c) => n + c.n, 0);
  const upcoming = load.reduce((n, d) => n + d.count, 0);
  const target = state.settings.retention;
  const mocks = state.mocks.slice(-10);
  const marks = mocks.reduce((n, m) => n + mockScore(m.right, m.wrong), 0);
  const outOf = mocks.reduce((n, m) => n + m.total * MARK_RIGHT, 0);
  const mains = state.mains.slice(-10);

  return (
    <Screen>
      <Text accessibilityRole="header" style={T.display}>
        Insights
      </Text>

      <Panel elevated style={{ marginTop: S.lg, gap: S.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: S.md }}>
          <Text style={T.num}>{mem.held.toLocaleString()}</Text>
          <Text style={[T.body, { flex: 1, paddingBottom: 6 }]}>
            of {mem.total.toLocaleString()} cards you could likely recall right now
          </Text>
        </View>
        <Bar value={mem.total ? mem.held / mem.total : 0} height={8} />
        <Text style={T.small}>
          {mem.seen.toLocaleString()} studied so far
          {mem.seen ? `, at ${pct(mem.recall)} average recall` : ''}.
          {data.pace && exam
            ? data.pace.needed <= data.daily
              ? ` At ${data.daily} new a day you will see everything before ${exam.kind}, with revision time to spare.`
              : ` You need ${data.pace.needed} new a day to finish before ${exam.kind}; you are set to ${data.daily}.`
            : ''}
        </Text>
      </Panel>

      <Section title="Is the schedule working?">
        {ret.n < 20 ? (
          <Text style={T.small}>
            After 20 reviews of cards you learned on an earlier day, this compares what you recalled with your{' '}
            {pct(target)} target. So far: {ret.n}.
          </Text>
        ) : (
          <>
            <Text style={T.h1}>{pct(ret.rate)} recalled</Text>
            <Text style={T.small}>
              Over {plural(ret.n, 'review')} in 30 days. Your target is {pct(target)}; the memory model expected{' '}
              {pct(ret.expected)}.{' '}
              {ret.rate < target - 0.05
                ? 'You are forgetting faster than planned. Add fewer new cards, or raise the target in Settings.'
                : ret.rate > target + 0.05
                  ? 'You remember more than planned, so there is room for more new cards.'
                  : 'On track.'}
            </Text>
          </>
        )}
      </Section>

      <Section title="Can you trust your confidence?">
        {judged < 20 ? (
          <Text style={T.small}>
            Say how sure you are before each answer. After 20 cards you will see how often “I know it” is really true.
            So far: {judged}.
          </Text>
        ) : (
          <>
            {cal.map((c, i) => (
              <View key={i} style={{ gap: 4 }}>
                <View style={{ flexDirection: 'row' }}>
                  <Text style={[T.body, { flex: 1 }]}>{CONFIDENCE[i]}</Text>
                  <Text style={T.body}>{c.n ? `${pct(c.rate)} right` : 'Not used'}</Text>
                </View>
                <Bar value={c.rate} height={8} />
                <Text style={T.micro}>{plural(c.n, 'card')}</Text>
              </View>
            ))}
            <Text style={T.small}>
              With one third off per wrong answer, a Prelims attempt pays when you are right more than one time in four.
              {cal[1].n >= 10 ? ` Your “not sure” cards are right ${pct(cal[1].rate)} of the time.` : ''}
            </Text>
          </>
        )}
      </Section>

      <Section title="Reviews coming up">
        <Columns
          markIndex={0}
          caption={
            upcoming
              ? `${plural(upcoming, 'review')} over the next two weeks, before any new cards.`
              : 'Nothing scheduled yet. Reviews appear here as you study.'
          }
          data={load.map((d, i) => ({
            key: String(d.at),
            tick: day(d.at, { day: 'numeric' }),
            value: d.count,
            detail: `${i === 0 ? 'Due by today' : day(d.at, { weekday: 'long', day: 'numeric', month: 'short' })}: ${plural(d.count, 'review')}`,
          }))}
        />
      </Section>

      <Section title="Last two weeks">
        <Columns
          markIndex={days.length - 1}
          caption={`${plural(reviews, 'card')} in ${minutesLabel(minutes)}. ${plural(streak(state.dayLog), 'day')} in a row.`}
          data={days.map((d) => ({
            key: d.key,
            tick: String(Number(d.key.slice(-2))),
            value: d.count,
            detail: `${day(new Date(`${d.key}T12:00:00`).getTime(), { weekday: 'long', day: 'numeric', month: 'short' })}: ${plural(d.count, 'card')}, ${minutesLabel(state.dayMs[d.key] ?? 0)}`,
          }))}
        />
      </Section>

      {weak.length ? (
        <View style={{ marginTop: S.xl, gap: S.sm }}>
          <SectionHead title="Shakiest topics" />
          {weak.map((t) => (
            <Row
              action={
                <IconBtn
                  icon="shuffle"
                  label="Drill this topic"
                  size={44}
                  onPress={() =>
                    router.push({
                      pathname: '/study',
                      params: specParams({ folder: t.folderId, pool: 'all', order: 'shuffle' }),
                    })
                  }
                />
              }
              key={t.folderId}
              onPress={() => router.push({ pathname: '/folder/[id]', params: { id: t.folderId } })}
              accessibilityLabel={`${state.folders[t.folderId]?.name}, ${pct(t.recall)} likely to recall`}
            >
              <View style={{ flex: 1 }}>
                <Text style={T.h2}>{state.folders[t.folderId]?.name}</Text>
                <Text style={T.small}>
                  {pct(t.recall)} recall, {t.seen} of {t.total} studied{t.weak ? `, ${t.weak} weak` : ''}
                </Text>
              </View>
            </Row>
          ))}
        </View>
      ) : null}

      {leeches.length ? (
        <View style={{ marginTop: S.xl, gap: S.sm }}>
          <SectionHead title="Cards that will not stick" />
          <Text style={T.small}>
            Missed four times or more. Open each one and write a memory hook, or split it into smaller cards.
          </Text>
          {leeches.slice(0, 6).map((id) => (
            <Row
              key={id}
              onPress={() => router.push({ pathname: '/card/[id]', params: { id } })}
              accessibilityLabel={state.cards[id].q.slice(0, 80)}
            >
              <Text numberOfLines={2} style={[T.small, { flex: 1, color: C.text }]}>
                {state.cards[id].q}
              </Text>
              <Text style={T.small}>{state.hooks[id] ? 'Has hook' : `${state.srs[id].lapses} misses`}</Text>
            </Row>
          ))}
        </View>
      ) : null}

      <Section title="Exam practice">
        <Text style={T.body}>
          {mocks.length
            ? `Prelims: ${Math.round((marks / outOf) * 100)}% of marks over your last ${plural(mocks.length, 'sprint')}.`
            : 'Prelims: no sprints yet.'}
        </Text>
        <Text style={T.body}>
          {mains.length
            ? `Mains: ${pct(mains.reduce((n, m) => n + m.covered / m.total, 0) / mains.length)} of points covered over your last ${plural(mains.length, 'answer')}.`
            : 'Mains: no written answers yet.'}
        </Text>
      </Section>

      <Section title="By subject">
        {subjects.map(({ s, m }) => (
          <View key={s} style={{ gap: 4 }}>
            <View style={{ flexDirection: 'row', gap: S.sm }}>
              <Text style={[T.body, { flex: 1 }]}>
                {s} <Text style={{ color: C.muted }}>{SUBJECT_LABEL[s]}</Text>
              </Text>
              <Text style={T.body}>{m.total ? pct(m.held / m.total) : '0%'}</Text>
            </View>
            <Bar value={m.total ? m.held / m.total : 0} color={subjectColor(s, C.mode)} height={8} />
          </View>
        ))}
        <Text style={T.small}>Share of each subject’s cards you could likely recall now.</Text>
      </Section>
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ marginTop: S.xl, gap: S.sm }}>
      <SectionHead title={title} />
      <Panel style={{ gap: S.md }}>{children}</Panel>
    </View>
  );
}
