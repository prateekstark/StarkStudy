import { useRouter } from 'expo-router';
import React, { useMemo } from 'react';
import { Text, View } from 'react-native';

import { buildSession, parseSpec, poolIds, specParams } from '@/data/session';
import { useStore } from '@/data/store';
import { S, usePalette, useTypography } from '@/theme';
import type { SubjectId } from '@/types';
import { Btn, FocusPressable } from '@/ui/kit';

/** Study buttons shared by every level of the library: due, all in order, all shuffled, custom. */
export function StudyActions({ scope, now }: { scope: { folder?: string; subject?: SubjectId }; now: number }) {
  const router = useRouter();
  const C = usePalette();
  const T = useTypography();
  const { state } = useStore();
  const { folder, subject } = scope;
  const { due, all, weak, factual, mains } = useMemo(() => {
    const where = { folder, subject };
    const count = (p: Parameters<typeof parseSpec>[0]) => poolIds(state, { ...parseSpec(p), ...where }, now).length;
    return {
      due: buildSession(state, { ...parseSpec({}), ...where }, now).length,
      all: count({ pool: 'all' }),
      weak: count({ pool: 'weak' }),
      factual: count({ pool: 'all', stage: 'prelims' }),
      mains: count({ pool: 'all', stage: 'mains' }),
    };
  }, [state, folder, subject, now]);

  if (!all)
    return <Text style={T.small}>No cards with answers here yet. Add one, or fill in the missing answers below.</Text>;

  const study = (params: Record<string, string>) =>
    router.push({ pathname: '/study', params: { ...specParams(scope), ...params } });
  const links: Array<{ label: string; go: () => void }> = [
    { label: 'More options', go: () => router.push({ pathname: '/session', params: specParams(scope) }) },
    ...(weak ? [{ label: `Weak (${weak})`, go: () => study({ pool: 'weak', order: 'interleave' }) }] : []),
    ...(factual >= 4 && subject !== 'GS4' && subject !== 'Essay'
      ? [{ label: 'Prelims sprint', go: () => router.push({ pathname: '/mock', params: specParams(scope) }) }]
      : []),
    ...(mains && subject !== 'Essay'
      ? [{ label: 'Mains answer', go: () => router.push({ pathname: '/mains', params: specParams(scope) }) }]
      : []),
  ];

  return (
    <View style={{ gap: S.sm }}>
      {due ? (
        <Btn label={`Study today’s ${due}`} icon="play" onPress={() => study({})} full testID="study-due" />
      ) : null}
      <View style={{ flexDirection: 'row', gap: S.sm }}>
        <Btn
          label="Study all"
          icon="albums-outline"
          variant={due ? 'secondary' : 'primary'}
          onPress={() => study({ pool: 'all', order: 'sequence' })}
          style={{ flex: 1 }}
          testID="study-all"
        />
        <Btn
          label="Shuffle all"
          icon="shuffle"
          variant="secondary"
          onPress={() => study({ pool: 'all', order: 'shuffle' })}
          style={{ flex: 1 }}
          testID="shuffle-all"
        />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: S.lg }}>
        {links.map((l) => (
          <FocusPressable
            key={l.label}
            accessibilityLabel={l.label}
            onPress={l.go}
            style={{ minHeight: 40, justifyContent: 'center' }}
          >
            <Text style={[T.small, { color: C.accent, fontWeight: '700' }]}>{l.label}</Text>
          </FocusPressable>
        ))}
      </View>
    </View>
  );
}
