import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import React, { useMemo } from 'react';
import { Text, View } from 'react-native';

import { parseSpec, poolIds, specParams } from '@/data/session';
import { useStore } from '@/data/store';
import { S, usePalette, useTypography } from '@/theme';
import type { Pool } from '@/types';
import { Btn, Loading, Panel, Row, Screen, SectionHead, useNow, type IconName } from '@/ui/kit';

const DRILLS: Array<{ pool: Pool; icon: IconName; title: string; detail: string }> = [
  {
    pool: 'fading',
    icon: 'hourglass-outline',
    title: 'Fading',
    detail: 'Studied before, starting to slip. Catch them early.',
  },
  { pool: 'weak', icon: 'fitness-outline', title: 'Weak', detail: 'Missed twice or more and not yet steady.' },
  { pool: 'pyq', icon: 'document-text-outline', title: 'Past questions', detail: 'Cards from earlier UPSC papers.' },
  { pool: 'starred', icon: 'star-outline', title: 'Starred', detail: 'Cards you marked yourself.' },
  {
    pool: 'unchecked',
    icon: 'shield-checkmark-outline',
    title: 'AI answers to check',
    detail: 'Drafted by AI. Compare each with your notes, then mark it checked.',
  },
  {
    pool: 'missing',
    icon: 'pencil-outline',
    title: 'Write missing answers',
    detail: 'Questions that came without an answer. Fill them from your notes.',
  },
];

export default function PracticeScreen() {
  const router = useRouter();
  const C = usePalette();
  const T = useTypography();
  const { state, ready } = useStore();
  const now = useNow();
  const counts = useMemo(
    () => Object.fromEntries(DRILLS.map((d) => [d.pool, poolIds(state, parseSpec({ pool: d.pool }), now).length])),
    [state, now],
  );
  if (!ready) {
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  }
  return (
    <Screen>
      <Text accessibilityRole="header" style={T.display}>
        Practice
      </Text>
      <Text style={[T.body, { color: C.muted }]}>Extra work beyond today’s cards.</Text>

      <Panel elevated style={{ marginTop: S.lg, gap: S.md }}>
        <View style={{ gap: S.xs }}>
          <Text style={T.h1}>Study all, shuffled</Text>
          <Text style={T.small}>Take any subject, topic or subtopic and go through every card in it.</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: S.sm }}>
          <Btn label="Choose a topic" icon="shuffle" onPress={() => router.push('/session')} grow />
          <Btn
            label="Quick 25"
            variant="secondary"
            onPress={() =>
              router.push({ pathname: '/study', params: specParams({ pool: 'all', order: 'interleave', limit: 25 }) })
            }
          />
        </View>
      </Panel>

      <View style={{ marginTop: S.xl, gap: S.sm }}>
        <SectionHead title="Exam practice" />
        <Item
          icon="timer-outline"
          title="Prelims sprint"
          detail="Four options, a clock and negative marking."
          to="/mock"
        />
        <Item
          icon="create-outline"
          title="Mains answer writing"
          detail="Write to time, then score yourself on the points."
          to="/mains"
        />
      </View>

      <View style={{ marginTop: S.xl, gap: S.sm }}>
        <SectionHead title="Drills" />
        {DRILLS.map((d) => (
          <Item
            key={d.pool}
            icon={d.icon}
            title={d.title}
            detail={
              counts[d.pool]
                ? d.detail
                : d.pool === 'starred'
                  ? 'Tap the star on a card to add it here.'
                  : 'Nothing here right now.'
            }
            count={counts[d.pool]}
            to={
              counts[d.pool]
                ? {
                    pathname: '/session',
                    params: specParams({ pool: d.pool, order: d.pool === 'missing' ? 'sequence' : 'interleave' }),
                  }
                : undefined
            }
          />
        ))}
      </View>
    </Screen>
  );
}

function Item({
  icon,
  title,
  detail,
  count,
  to,
}: {
  icon: IconName;
  title: string;
  detail: string;
  count?: number;
  to?: Href;
}) {
  const router = useRouter();
  const C = usePalette();
  const T = useTypography();
  return (
    <Row onPress={to ? () => router.push(to) : undefined} accessibilityLabel={title}>
      <Ionicons name={icon} size={22} color={to ? C.accent : C.faint} />
      <View style={{ flex: 1 }}>
        <Text style={T.h2}>{title}</Text>
        <Text style={T.small}>{detail}</Text>
      </View>
      {count ? <Text style={[T.h2, { fontVariant: ['tabular-nums'] }]}>{count.toLocaleString()}</Text> : null}
    </Row>
  );
}
