import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Text, View } from 'react-native';

import { buildSession, parseSpec, poolIds, specParams, type SessionParams } from '@/data/session';
import { childrenOf, folderPath, rootsOf } from '@/data/stats';
import { useStore } from '@/data/store';
import { plural } from '@/lib/format';
import { goBack } from '@/lib/nav';
import { S, SUBJECT_LABEL, SUBJECTS, subjectColor, usePalette, useTypography } from '@/theme';
import type { Order, Pool, SessionSpec, Stage } from '@/types';
import { Btn, Choices, FocusPressable, Loading, Screen, Toggle, TopBar } from '@/ui/kit';

const POOLS: Array<{ value: Pool; label: string }> = [
  { value: 'all', label: 'Study all' },
  { value: 'due', label: 'Due today' },
  { value: 'fading', label: 'Fading' },
  { value: 'new', label: 'New' },
  { value: 'weak', label: 'Weak' },
  { value: 'pyq', label: 'Past questions' },
  { value: 'starred', label: 'Starred' },
  { value: 'missing', label: 'Missing answers' },
  { value: 'unchecked', label: 'AI answers to check' },
];

const ORDERS: Array<{ value: Order; label: string; hint: string }> = [
  { value: 'shuffle', label: 'Shuffle', hint: 'Fully random. You cannot lean on the previous card for a clue.' },
  {
    value: 'interleave',
    label: 'Mix topics',
    hint: 'Random, with neighbouring cards from different topics. Hardest, and closest to the exam.',
  },
  {
    value: 'smart',
    label: 'Most forgotten first',
    hint: 'Cards you are likeliest to have lost come first, with new ones spread between them.',
  },
  { value: 'sequence', label: 'In order', hint: 'Follows the syllabus tree. Best for a first pass through a topic.' },
];

const STAGES: Array<{ value: Stage; label: string }> = [
  { value: 'all', label: 'Both papers' },
  { value: 'prelims', label: 'Prelims' },
  { value: 'mains', label: 'Mains' },
];

export default function SessionSetup() {
  const router = useRouter();
  const C = usePalette();
  const T = useTypography();
  const { state, ready } = useStore();
  const params = useLocalSearchParams<SessionParams>();
  const [spec, setSpec] = useState<SessionSpec>(() => {
    const p = parseSpec(params);
    return { ...p, pool: params.pool ? p.pool : 'all', order: params.order ? p.order : 'shuffle' };
  });
  const set = (patch: Partial<SessionSpec>) => setSpec((prev) => ({ ...prev, ...patch }));

  const counts = useMemo(
    () =>
      Object.fromEntries(POOLS.map((p) => [p.value, poolIds(state, { ...spec, pool: p.value }).length])) as Record<
        Pool,
        number
      >,
    [state, spec],
  );
  const size = useMemo(() => buildSession(state, spec).length, [state, spec]);

  if (!ready) {
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  }

  const folder = spec.folder ? state.folders[spec.folder] : undefined;
  const subject = folder?.subject ?? spec.subject;
  const kids = folder ? childrenOf(state, folder.id) : subject ? rootsOf(state, subject) : [];
  const total = counts[spec.pool];
  const limits = [10, 25, 50, 100].filter((n) => n < total);
  const order = ORDERS.find((o) => o.value === spec.order);

  return (
    <Screen
      footer={
        <View style={{ borderTopWidth: 1, borderTopColor: C.border, backgroundColor: C.surface }}>
          <View style={{ width: '100%', maxWidth: 740, alignSelf: 'center', padding: S.md, paddingBottom: S.xl }}>
            <Btn
              label={size ? `Start ${plural(size, 'card')}` : 'No cards match'}
              icon={spec.order === 'shuffle' ? 'shuffle' : 'play'}
              disabled={!size}
              onPress={() => router.replace({ pathname: '/study', params: specParams(spec) })}
              full
              testID="start-session"
            />
          </View>
        </View>
      }
    >
      <TopBar onBack={() => goBack(router)} />
      <Text style={[T.display, { marginTop: S.sm }]}>Set up a session</Text>

      <Group title="Topic">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}>
          <Crumb label="Everything" active={!subject} onPress={() => set({ folder: undefined, subject: undefined })} />
          {subject ? (
            <Crumb label={subject} sep active={!folder} onPress={() => set({ folder: undefined, subject })} />
          ) : null}
          {folder
            ? folderPath(state, folder.id).map((f) => (
                <Crumb
                  key={f.id}
                  label={f.name}
                  sep
                  active={f.id === folder.id}
                  onPress={() => set({ folder: f.id, subject: undefined })}
                />
              ))
            : null}
        </View>
        {!subject ? (
          <Choices
            label="Subject"
            value=""
            onChange={(v) => set({ subject: SUBJECTS.find((s) => s === v), folder: undefined })}
            options={SUBJECTS.map((s) => ({
              value: s as string,
              label: `${s} ${SUBJECT_LABEL[s]}`,
              color: subjectColor(s, C.mode),
            }))}
          />
        ) : kids.length ? (
          <>
            <Text style={T.small}>Includes every folder inside. Narrow it down if you like:</Text>
            <Choices
              label="Narrow to a folder"
              value=""
              onChange={(v) => set({ folder: v, subject: undefined })}
              options={kids.map((k) => ({ value: k.id, label: k.name }))}
            />
          </>
        ) : null}
      </Group>

      <Group title="Cards">
        <Choices
          label="Cards"
          value={spec.pool}
          onChange={(pool) => set({ pool, limit: 0 })}
          options={POOLS.map((p) => ({ ...p, count: counts[p.value] }))}
        />
      </Group>

      <Group title="Order">
        <Choices label="Order" value={spec.order} onChange={(o) => set({ order: o })} options={ORDERS} />
        <Text style={T.small}>{order?.hint}</Text>
      </Group>

      <Group title="Paper">
        <Choices label="Paper" value={spec.stage} onChange={(stage) => set({ stage })} options={STAGES} />
      </Group>

      {limits.length ? (
        <Group title="How many">
          <Choices
            label="How many"
            value={limits.includes(spec.limit) ? spec.limit : 0}
            onChange={(limit) => set({ limit })}
            options={[
              ...limits.map((n) => ({ value: n, label: String(n) })),
              { value: 0, label: `All ${total.toLocaleString()}` },
            ]}
          />
          {!spec.limit && total > 100 ? (
            <Text style={T.small}>You can leave part-way and resume from Today.</Text>
          ) : null}
        </Group>
      ) : null}

      <View style={{ marginTop: S.xl }}>
        <Toggle
          label="Practice only"
          hint="Grades will not change when cards come back. Useful the night before a test."
          value={!!spec.cram}
          onChange={(cram) => set({ cram })}
        />
      </View>
    </Screen>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  const T = useTypography();
  return (
    <View style={{ marginTop: S.xl, gap: S.sm }}>
      <Text accessibilityRole="header" style={T.h2}>
        {title}
      </Text>
      {children}
    </View>
  );
}

function Crumb({
  label,
  active,
  sep,
  onPress,
}: {
  label: string;
  active: boolean;
  sep?: boolean;
  onPress: () => void;
}) {
  const C = usePalette();
  const T = useTypography();
  return (
    <FocusPressable
      accessibilityLabel={`Study ${label}`}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={{ paddingVertical: S.sm }}
    >
      <Text style={[T.body, { color: active ? C.heading : C.accent, fontWeight: active ? '700' : '500' }]}>
        {sep ? <Text style={{ color: C.faint }}>{'  ›  '}</Text> : null}
        {label}
      </Text>
    </FocusPressable>
  );
}
