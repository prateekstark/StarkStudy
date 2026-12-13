import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Text, View } from 'react-native';

import * as haptics from '@/data/haptics';
import { streak, todayKey } from '@/data/scheduler';
import {
  allCounts,
  masteryPct,
  missingAnswers,
  missingAnswerTotal,
  recentDays,
  starredCount,
  subjectCounts,
} from '@/data/stats';
import { driver } from '@/data/storage';
import { useStore } from '@/data/store';
import { DEFAULT_SYNC_URL } from '@/data/sync';
import { plural, relativeTime } from '@/lib/format';
import {
  R,
  S,
  SUBJECTS,
  subjectColor,
  tint,
  usePalette,
  useTypography,
} from '@/theme';
import {
  Btn,
  Eyebrow,
  Field,
  Loading,
  Notice,
  Panel,
  Pill,
  Row,
  Screen,
  SectionHead,
  useNow,
} from '@/ui/kit';

export default function ProgressScreen() {
  const router = useRouter();
  const C = usePalette();
  const T = useTypography();
  const { state, ready, dispatch, sync, syncNow } = useStore();
  const now = useNow();
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetDone, setResetDone] = useState(false);
  const [showUrlEdit, setShowUrlEdit] = useState(false);
  const [urlDraft, setUrlDraft] = useState(state.settings.syncUrl || DEFAULT_SYNC_URL);

  const totals = useMemo(() => allCounts(state, now), [state, now]);
  const streakDays = useMemo(() => streak(state.dayLog), [state.dayLog]);
  const today = useMemo(() => todayKey(new Date(now)), [now]);
  const reviewedToday = state.dayLog[today] ?? 0;
  const days14 = useMemo(() => recentDays(state, 14), [state]);
  const daysMax = Math.max(1, ...days14.map((d) => d.count));
  const rows = useMemo(() => SUBJECTS.map((s) => ({ s, c: subjectCounts(state, s, now) })), [state, now]);
  const weakTotal = totals.weak;
  const starred = useMemo(() => starredCount(state), [state]);
  const missingTotal = useMemo(() => missingAnswerTotal(state), [state]);
  const missingList = useMemo(() => missingAnswers(state, 4), [state]);
  const newPerDay = state.settings.newPerDay;
  const isSyncing = sync.phase === 'syncing';

  if (!ready) {
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  }

  return (
    <Screen>
      <Eyebrow>Progress & Sync</Eyebrow>
      <Text style={[T.h1, { marginTop: S.xs }]}>Retention & deck updates</Text>

      {/* Activity & Streak Card */}
      <Panel elevated style={{ marginTop: S.lg, gap: S.lg }}>
        <View style={{ flexDirection: 'row', gap: S.md }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[T.h1, { fontSize: 30, lineHeight: 36, fontVariant: ['tabular-nums'], color: streakDays ? C.accent : C.heading }]}>{streakDays}</Text>
            <Text style={T.micro}>day streak</Text>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[T.h1, { fontSize: 30, lineHeight: 36, fontVariant: ['tabular-nums'] }]}>{reviewedToday}</Text>
            <Text style={T.micro}>reviews today</Text>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[T.h1, { fontSize: 30, lineHeight: 36, fontVariant: ['tabular-nums'], color: C.good }]}>{masteryPct(totals)}%</Text>
            <Text style={T.micro}>mastered</Text>
          </View>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 5, height: 64 }}>
          {days14.map((d) => {
            const h = Math.max(5, Math.round((d.count / daysMax) * 48));
            const isToday = d.key === today;
            return (
              <View key={d.key} style={{ flex: 1, alignItems: 'center', gap: 5 }}>
                <View
                  style={{
                    width: '100%',
                    height: h,
                    borderRadius: 4,
                    backgroundColor: isToday
                      ? C.accent
                      : d.count
                        ? tint(C.accent, C.mode === 'light' ? 0.55 : 0.45)
                        : C.surfaceHi,
                  }}
                />
                <Text style={[T.micro, { fontSize: 9.5, color: isToday ? C.accent : C.faint, fontWeight: isToday ? '700' : '400' }]}>
                  {d.label}
                </Text>
              </View>
            );
          })}
        </View>
        <Text style={T.micro}>
          {days14.reduce((n, d) => n + d.count, 0)} reviews in the last 14 days · {totals.strong} cards past 21-day interval
        </Text>
      </Panel>

      {/* Study Material Sync Panel */}
      <View style={{ marginTop: S.xl, gap: S.sm }}>
        <SectionHead
          title="Study material sync"
          right={<Pill label={`Pack v${state.packVersion}`} color={C.accent} />}
        />
        <Panel tone={C.accent} style={{ gap: S.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
            <View
              style={{
                width: 42,
                height: 42,
                borderRadius: R.md,
                backgroundColor: tint(C.accent, C.mode === 'light' ? 0.12 : 0.18),
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="cloud-download-outline" size={22} color={C.accent} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[T.h2, { fontSize: 15.5 }]}>Sync latest deck updates</Text>
              <Text style={T.micro}>
                {totals.total.toLocaleString()} cards · {state.lastSyncedAt ? `Synced ${relativeTime(state.lastSyncedAt, now)}` : 'Not synced yet'}
              </Text>
            </View>
          </View>

          <Text style={T.small}>
            Fetches newly published study material from GitHub and merges it seamlessly. Your review schedules, streaks, stars, and personal cards are never overwritten.
          </Text>

          {sync.phase !== 'idle' && sync.message ? (
            <Notice
              tone={
                sync.phase === 'error'
                  ? 'error'
                  : sync.phase === 'updated' || sync.phase === 'up-to-date'
                    ? 'success'
                    : 'info'
              }
              text={sync.message}
            />
          ) : null}

          <View style={{ flexDirection: 'row', gap: S.sm }}>
            <Btn
              label={isSyncing ? 'Syncing updates…' : 'Check & sync updates'}
              icon="sync-outline"
              loading={isSyncing}
              onPress={() => {
                haptics.tick();
                void syncNow();
              }}
              grow
            />
            <Btn
              label={showUrlEdit ? 'Hide URL' : 'Source'}
              variant="secondary"
              small
              onPress={() => {
                setUrlDraft(state.settings.syncUrl || DEFAULT_SYNC_URL);
                setShowUrlEdit((v) => !v);
              }}
            />
          </View>

          {showUrlEdit ? (
            <View style={{ gap: S.sm, paddingTop: S.xs, borderTopWidth: 1, borderTopColor: C.border }}>
              <Field
                label="Remote pack JSON URL"
                value={urlDraft}
                onChangeText={setUrlDraft}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder={DEFAULT_SYNC_URL}
              />
              <View style={{ flexDirection: 'row', gap: S.sm }}>
                <Btn
                  label="Save URL"
                  small
                  variant="secondary"
                  onPress={() => {
                    dispatch({ type: 'setSyncUrl', url: urlDraft });
                    setShowUrlEdit(false);
                    haptics.success();
                  }}
                />
                <Btn
                  label="Reset default"
                  small
                  variant="ghost"
                  onPress={() => {
                    setUrlDraft(DEFAULT_SYNC_URL);
                    dispatch({ type: 'setSyncUrl', url: DEFAULT_SYNC_URL });
                  }}
                />
              </View>
            </View>
          ) : null}
        </Panel>
      </View>

      {/* By Subject */}
      <View style={{ marginTop: S.xl, gap: S.sm }}>
        <SectionHead title="By subject" right={<Text style={T.micro}>{totals.total.toLocaleString()} cards</Text>} />
        {rows.map(({ s, c }) => {
          const col = subjectColor(s, C.mode);
          return (
            <Row key={s} onPress={() => router.push({ pathname: '/subject/[subject]', params: { subject: s } })}>
              <View style={{ width: 4, alignSelf: 'stretch', borderRadius: 2, backgroundColor: col }} />
              <View style={{ flex: 1, gap: 6 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={[T.h2, { fontSize: 15 }]}>{s}</Text>
                  <Text style={T.micro}>
                    {c.strong}/{c.total} matured
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: C.surfaceHi }}>
                  <View style={{ width: `${(c.strong / Math.max(1, c.total)) * 100}%`, backgroundColor: col }} />
                  <View style={{ width: `${(c.weak / Math.max(1, c.total)) * 100}%`, backgroundColor: tint(C.danger, 0.85) }} />
                </View>
                <Text style={T.micro}>
                  {c.due} due · {c.weak} weak · {masteryPct(c)}% mastery
                </Text>
              </View>
            </Row>
          );
        })}
      </View>

      {/* Preferences: Theme & Daily New Limit */}
      <View style={{ marginTop: S.xl, gap: S.sm }}>
        <SectionHead title="Preferences" />
        <Panel style={{ gap: S.lg }}>
          <View style={{ gap: S.sm }}>
            <Text style={[T.h2, { fontSize: 15 }]}>Appearance</Text>
            <View style={{ flexDirection: 'row', gap: S.sm }}>
              <Btn
                label="Midnight dark"
                icon="moon-outline"
                small
                grow
                variant={state.settings.theme === 'dark' ? 'primary' : 'secondary'}
                onPress={() => dispatch({ type: 'setTheme', theme: 'dark' })}
              />
              <Btn
                label="Warm paper"
                icon="sunny-outline"
                small
                grow
                variant={state.settings.theme === 'light' ? 'primary' : 'secondary'}
                onPress={() => dispatch({ type: 'setTheme', theme: 'light' })}
              />
            </View>
          </View>

          <View style={{ height: 1, backgroundColor: C.border }} />

          <View style={{ gap: S.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={[T.h2, { fontSize: 15 }]}>Daily new cards</Text>
              <Pill label={`${newPerDay} / day`} color={C.accent} />
            </View>
            <Text style={T.small}>
              Reviews always appear first; new unseen cards are introduced up to this daily cap.
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
              <Btn label="−10" variant="secondary" small onPress={() => dispatch({ type: 'setNewPerDay', value: newPerDay - 10 })} />
              <Btn label="−1" variant="secondary" small onPress={() => dispatch({ type: 'setNewPerDay', value: newPerDay - 1 })} />
              <View style={{ flex: 1, alignItems: 'center' }}>
                <Text style={[T.h1, { fontSize: 26, fontVariant: ['tabular-nums'] }]}>{newPerDay}</Text>
              </View>
              <Btn label="+1" variant="secondary" small onPress={() => dispatch({ type: 'setNewPerDay', value: newPerDay + 1 })} />
              <Btn label="+10" variant="secondary" small onPress={() => dispatch({ type: 'setNewPerDay', value: newPerDay + 10 })} />
            </View>
            <View style={{ flexDirection: 'row', gap: S.xs }}>
              {[10, 20, 30, 50].map((n) => (
                <Btn
                  key={n}
                  label={String(n)}
                  small
                  grow
                  variant={n === newPerDay ? 'primary' : 'ghost'}
                  onPress={() => dispatch({ type: 'setNewPerDay', value: n })}
                />
              ))}
            </View>
          </View>
        </Panel>
      </View>

      {/* Focused Drills */}
      <View style={{ marginTop: S.xl, gap: S.sm }}>
        <SectionHead title="Focused drills" />
        <View style={{ flexDirection: 'row', gap: S.sm }}>
          <Panel style={{ flex: 1, gap: S.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="star" size={16} color={C.star} />
              <Text style={[T.h2, { fontSize: 15 }]}>{starred} starred</Text>
            </View>
            <Text style={T.micro}>Bookmarked high-yield cards.</Text>
            <Btn
              label="Drill starred"
              variant="secondary"
              small
              disabled={starred === 0}
              onPress={() => router.push({ pathname: '/study', params: { scope: 'starred' } })}
              full
            />
          </Panel>

          <Panel style={{ flex: 1, gap: S.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="alert-circle" size={16} color={C.danger} />
              <Text style={[T.h2, { fontSize: 15 }]}>{weakTotal} weak</Text>
            </View>
            <Text style={T.micro}>Cards that lapsed twice.</Text>
            <Btn
              label="Drill weak"
              variant="secondary"
              small
              disabled={weakTotal === 0}
              onPress={() => router.push({ pathname: '/study', params: { scope: 'weak' } })}
              full
            />
          </Panel>
        </View>
      </View>

      {/* Missing Answers */}
      {missingTotal > 0 ? (
        <View style={{ marginTop: S.xl, gap: S.sm }}>
          <SectionHead title="Missing answers" right={<Text style={T.micro}>{missingTotal} cards</Text>} />
          <Panel style={{ gap: S.sm }}>
            <Text style={T.small}>
              Some archived geography prompts were exported without flip-side answers. Tap any card to fill it in.
            </Text>
            {missingList.map((c) => (
              <Row
                key={c.id}
                onPress={() => router.push({ pathname: '/card/[id]', params: { id: c.id } })}
                style={{ backgroundColor: C.surfaceHi }}
              >
                <Text numberOfLines={2} style={[T.small, { flex: 1, color: C.text }]}>
                  {c.q}
                </Text>
                <Pill label="fill in" color={C.accent} />
              </Row>
            ))}
          </Panel>
        </View>
      ) : null}

      {/* Storage & Reset */}
      <View style={{ marginTop: S.xl, gap: S.sm }}>
        <SectionHead title="Storage & data" />
        <Panel style={{ gap: S.sm }}>
          <Text style={T.micro}>
            Saved {driver.name === 'file' ? 'to this device’s local app storage' : driver.name === 'localStorage' ? 'in browser local storage' : 'in memory for this session'}.
            {' '}Offline-first by design.
          </Text>
          {confirmReset ? (
            <View style={{ gap: S.sm, paddingTop: S.sm, borderTopWidth: 1, borderTopColor: C.border }}>
              <Text style={[T.h2, { fontSize: 15 }]}>Reset all review history?</Text>
              <Text style={T.small}>
                Schedules, streaks and daily counts are cleared. All folders and cards remain untouched.
              </Text>
              <View style={{ flexDirection: 'row', gap: S.sm }}>
                <Btn
                  label="Yes, reset"
                  variant="danger"
                  small
                  onPress={() => {
                    dispatch({ type: 'resetProgress' });
                    setConfirmReset(false);
                    setResetDone(true);
                  }}
                  grow
                />
                <Btn label="Cancel" variant="secondary" small onPress={() => setConfirmReset(false)} grow />
              </View>
            </View>
          ) : (
            <Btn
              label={resetDone ? 'Progress cleared' : 'Reset review history'}
              variant="ghost"
              small
              onPress={() => setConfirmReset(true)}
            />
          )}
        </Panel>
        <Text style={[T.micro, { color: C.faint, textAlign: 'center', marginTop: S.sm }]}>
          StarkStudy · SM-2 Spaced Repetition · Pack v{state.packVersion}
        </Text>
      </View>
      <View style={{ height: R.lg }} />
    </Screen>
  );
}
