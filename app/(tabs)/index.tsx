import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useMemo } from 'react';
import { Text, View } from 'react-native';

import { streak, todayKey } from '@/data/scheduler';
import {
  allCounts,
  masteryPct,
  starredCount,
  subjectCounts,
  weakCards,
} from '@/data/stats';
import { buildQueue, useStore } from '@/data/store';
import * as haptics from '@/data/haptics';
import { plural, relativeTime } from '@/lib/format';
import {
  R,
  S,
  SUBJECT_ICON,
  SUBJECT_LABEL,
  SUBJECTS,
  subjectColor,
  tint,
  usePalette,
  useTypography,
} from '@/theme';
import {
  Bar,
  Btn,
  FocusPressable,
  IconBtn,
  Loading,
  Notice,
  Panel,
  Pill,
  Row,
  Screen,
  SectionHead,
  useLayout,
  useNow,
} from '@/ui/kit';

export default function ConsoleScreen() {
  const router = useRouter();
  const C = usePalette();
  const T = useTypography();
  const { state, ready, dispatch, sync, syncNow } = useStore();
  const now = useNow();
  const { phone } = useLayout();

  const queue = useMemo(() => (ready ? buildQueue(state, null, now) : []), [state, ready, now]);
  const due = queue.length;
  const reviews = queue.reduce((n, q) => n + (q.isNew ? 0 : 1), 0);
  const fresh = due - reviews;
  const totals = useMemo(() => allCounts(state, now), [state, now]);
  const weak = useMemo(() => weakCards(state, 3), [state]);
  const starred = useMemo(() => starredCount(state), [state]);
  const streakDays = useMemo(() => streak(state.dayLog), [state.dayLog]);
  const today = useMemo(() => todayKey(new Date(now)), [now]);
  const reviewedToday = state.dayLog[today] ?? 0;
  const subjectRows = useMemo(
    () => SUBJECTS.map((s) => ({ subject: s, counts: subjectCounts(state, s, now) })),
    [state, now],
  );

  const dateLabel = new Date(now).toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });

  const isSyncing = sync.phase === 'syncing';

  const handleSync = () => {
    haptics.tick();
    void syncNow();
  };

  const toggleTheme = () => {
    haptics.tick();
    dispatch({ type: 'setTheme', theme: C.mode === 'dark' ? 'light' : 'dark' });
  };

  const primary =
    due > 0
      ? {
          label: `Start session · ${due} ${due === 1 ? 'card' : 'cards'}`,
          icon: 'play' as const,
          action: () => router.push('/study'),
        }
      : totals.weak > 0
        ? {
            label: `Drill ${plural(totals.weak, 'weak card')}`,
            icon: 'flash-outline' as const,
            action: () => router.push({ pathname: '/study', params: { scope: 'weak' } }),
          }
        : {
            label: 'Practice any deck',
            icon: 'albums-outline' as const,
            action: () => router.push({ pathname: '/study', params: { scope: 'all' } }),
          };

  return (
    <Screen>
      {/* Top Bar */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: S.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, flex: 1 }}>
          <View
            style={{
              width: 36,
              height: 36,
              borderRadius: R.sm,
              backgroundColor: tint(C.accent, C.mode === 'light' ? 0.14 : 0.18),
              borderWidth: 1,
              borderColor: tint(C.accent, 0.4),
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="layers" size={18} color={C.accent} />
          </View>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={[T.h2, { fontSize: 17, letterSpacing: -0.3 }]}>StarkStudy</Text>
              <Pill label={`v${state.packVersion}`} color={C.accent} />
            </View>
            <Text style={[T.micro, { color: C.muted }]}>{dateLabel}</Text>
          </View>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.xs }}>
          <IconBtn
            icon="sync-outline"
            label="Sync study material"
            onPress={handleSync}
            loading={isSyncing}
            color={sync.phase === 'updated' ? C.good : C.accent}
            active={sync.phase === 'updated'}
          />
          <IconBtn
            icon={C.mode === 'dark' ? 'sunny-outline' : 'moon-outline'}
            label={`Switch to ${C.mode === 'dark' ? 'light' : 'dark'} theme`}
            onPress={toggleTheme}
          />
          <IconBtn
            icon="add"
            label="Add card or folder"
            onPress={() => router.push('/add')}
            color={C.text}
          />
        </View>
      </View>

      {/* Live Sync Feedback */}
      {sync.phase !== 'idle' && sync.message ? (
        <View style={{ marginTop: S.md }}>
          <Notice
            tone={
              sync.phase === 'error'
                ? 'error'
                : sync.phase === 'updated' || sync.phase === 'up-to-date'
                  ? 'success'
                  : 'info'
            }
            text={sync.message}
            action={
              sync.phase === 'error' ? (
                <Btn label="Retry" small variant="ghost" onPress={handleSync} />
              ) : undefined
            }
          />
        </View>
      ) : null}

      {!ready ? (
        <View style={{ marginTop: S.xl }}>
          <Loading />
        </View>
      ) : (
        <>
          {/* Hero Study Card */}
          <Panel elevated tone={C.accent} style={{ marginTop: S.lg, gap: S.lg }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: S.sm }}>
              <Pill
                icon="flame-outline"
                label={streakDays > 0 ? `${plural(streakDays, 'day')} streak` : 'Fresh session'}
                color={streakDays > 0 ? C.accent : C.muted}
              />
              <Text style={[T.micro, { color: C.muted }]}>
                {reviewedToday} reviewed today · {masteryPct(totals)}% mastered
              </Text>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: S.md }}>
              <Text style={[T.num, { fontSize: phone ? 48 : 56 }]}>{due}</Text>
              <View style={{ flex: 1, paddingBottom: 6, gap: 4 }}>
                <Text style={[T.h2, { fontSize: 16 }]}>cards ready now</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.xs }}>
                  <Pill label={`${reviews} review${reviews === 1 ? '' : 's'}`} color={C.easy} />
                  <Pill label={`${fresh} new`} color={C.good} />
                  {totals.weak > 0 ? <Pill label={`${totals.weak} weak`} color={C.danger} /> : null}
                </View>
              </View>
            </View>

            <View style={{ gap: S.sm }}>
              <Btn label={primary.label} icon={primary.icon} onPress={primary.action} full />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
                <Btn
                  label="Library"
                  icon="folder-open-outline"
                  variant="secondary"
                  small
                  grow
                  onPress={() => router.push('/folders')}
                />
                {starred > 0 ? (
                  <Btn
                    label={`Starred (${starred})`}
                    icon="star"
                    variant="secondary"
                    small
                    grow
                    onPress={() => router.push({ pathname: '/study', params: { scope: 'starred' } })}
                  />
                ) : null}
                <Btn
                  label="Sync deck"
                  icon="cloud-download-outline"
                  variant="ghost"
                  small
                  grow
                  loading={isSyncing}
                  onPress={handleSync}
                />
              </View>
            </View>
          </Panel>

          {/* Subjects Grid / List */}
          <View style={{ marginTop: S.xl, gap: S.sm }}>
            <SectionHead
              title="Subjects"
              right={
                <Text style={T.micro}>
                  {totals.total.toLocaleString()} cards · {Object.keys(state.folders).length} folders
                </Text>
              }
            />
            {subjectRows.map(({ subject, counts }) => {
              const color = subjectColor(subject, C.mode);
              const pct = masteryPct(counts);
              return (
                <Row
                  key={subject}
                  onPress={() => router.push({ pathname: '/subject/[subject]', params: { subject } })}
                  accessibilityLabel={`${subject}, ${counts.total} cards, ${counts.due} due`}
                  accessibilityHint="Opens the folders in this subject"
                >
                  <View
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: R.sm,
                      backgroundColor: tint(color, C.mode === 'light' ? 0.12 : 0.16),
                      borderWidth: 1,
                      borderColor: tint(color, 0.32),
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Ionicons name={SUBJECT_ICON[subject]} size={19} color={color} />
                  </View>
                  <View style={{ flex: 1, gap: 5 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: S.sm }}>
                      <Text style={[T.h2, { fontSize: 15.5 }]}>{subject}</Text>
                      <Text numberOfLines={1} style={[T.micro, { flex: 1, color: C.muted }]}>
                        {SUBJECT_LABEL[subject]}
                      </Text>
                    </View>
                    <Bar value={counts.total ? counts.strong / counts.total : 0} color={color} height={5} />
                    <Text style={[T.micro, { color: C.muted }]}>
                      {counts.total.toLocaleString()} cards · {pct}% mastered
                    </Text>
                  </View>
                  {counts.due > 0 ? (
                    <Pill label={`${counts.due}`} color={color} />
                  ) : (
                    <Ionicons name="checkmark-circle" size={18} color={C.good} />
                  )}
                </Row>
              );
            })}
          </View>

          {/* Needs Attention */}
          {weak.length > 0 ? (
            <View style={{ marginTop: S.xl, gap: S.sm }}>
              <SectionHead
                title="Needs attention"
                right={
                  <FocusPressable
                    accessibilityLabel="Study weak cards"
                    onPress={() => router.push({ pathname: '/study', params: { scope: 'weak' } })}
                    style={{ paddingVertical: 4, paddingHorizontal: S.sm, borderRadius: R.sm }}
                  >
                    <Text style={[T.micro, { color: C.accent, fontWeight: '700' }]}>Drill weak →</Text>
                  </FocusPressable>
                }
              />
              {weak.map(({ card, srs }) => (
                <Row
                  key={card.id}
                  onPress={() => router.push({ pathname: '/card/[id]', params: { id: card.id } })}
                  accessibilityLabel={`Weak card: ${card.q.slice(0, 60)}`}
                >
                  <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: C.danger }} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text numberOfLines={2} style={[T.small, { color: C.text }]}>
                      {card.q}
                    </Text>
                    <Text style={T.micro}>
                      {srs.lapses} lapses · ease {srs.ease.toFixed(2)}
                    </Text>
                  </View>
                </Row>
              ))}
            </View>
          ) : null}

          {/* Deck Archive & Sync Status */}
          <View style={{ marginTop: S.xl, gap: S.sm }}>
            <SectionHead title="Deck archive & sync" />
            <Panel style={{ gap: S.md }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: S.sm }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[T.h2, { fontSize: 15 }]}>
                    Pack v{state.packVersion} · {totals.total.toLocaleString()} cards
                  </Text>
                  <Text style={T.micro}>
                    {state.lastSyncedAt ? `Synced ${relativeTime(state.lastSyncedAt, now)}` : 'Not synced yet'} · {totals.strong} mastered
                  </Text>
                </View>
                <Btn
                  label={isSyncing ? 'Syncing' : 'Sync'}
                  icon="cloud-download-outline"
                  variant="secondary"
                  small
                  loading={isSyncing}
                  onPress={handleSync}
                />
              </View>
            </Panel>
          </View>
        </>
      )}
    </Screen>
  );
}
