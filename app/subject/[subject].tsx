import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo } from 'react';
import { Text, View } from 'react-native';

import { memory } from '@/data/coach';
import { specParams } from '@/data/session';
import {
  childrenOf,
  folderCounts,
  missingAnswers,
  rootsOf,
  subjectCardIds,
  subjectCounts,
  weakCards,
} from '@/data/stats';
import { useStore } from '@/data/store';
import { plural } from '@/lib/format';
import { goBack } from '@/lib/nav';
import { R, S, SUBJECT_ICON, SUBJECT_LABEL, subjectColor, tint, usePalette, useTypography } from '@/theme';
import type { SubjectId } from '@/types';
import { StudyActions } from '@/ui/StudyActions';
import { Bar, IconBtn, Loading, Panel, Pill, Row, Screen, SectionHead, TopBar, useNow } from '@/ui/kit';

const KNOWN: SubjectId[] = ['GS1', 'GS2', 'GS3', 'GS4', 'Essay'];

export default function SubjectScreen() {
  const router = useRouter();
  const C = usePalette();
  const T = useTypography();
  const { subject: raw } = useLocalSearchParams<{ subject: string }>();
  const subject = (KNOWN.includes(raw as SubjectId) ? raw : 'GS1') as SubjectId;
  const { state, ready } = useStore();
  const now = useNow();

  const roots = useMemo(() => rootsOf(state, subject), [state, subject]);
  const cardIds = useMemo(() => subjectCardIds(state, subject), [state, subject]);
  const totals = useMemo(() => subjectCounts(state, subject, now), [state, subject, now]);
  const weak = useMemo(() => weakCards(state, 3, cardIds), [state, cardIds]);
  const missing = useMemo(() => missingAnswers(state, 3, cardIds), [state, cardIds]);
  const color = subjectColor(subject, C.mode);

  const mem = useMemo(() => memory(state, now, subject), [state, now, subject]);

  return (
    <Screen>
      <TopBar
        onBack={() => goBack(router, '/folders')}
        right={
          <IconBtn
            icon="add"
            label="Add to this subject"
            size={44}
            onPress={() => router.push({ pathname: '/add', params: { subject } })}
          />
        }
      />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, marginTop: S.xs }}>
        <View
          style={{
            width: 38,
            height: 38,
            borderRadius: R.sm,
            backgroundColor: tint(color, C.mode === 'light' ? 0.12 : 0.18),
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name={SUBJECT_ICON[subject]} size={20} color={color} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[T.eyebrow, { color }]}>{subject}</Text>
          <Text style={T.h1}>{SUBJECT_LABEL[subject]}</Text>
        </View>
      </View>

      {!ready ? (
        <View style={{ marginTop: S.xl }}>
          <Loading />
        </View>
      ) : (
        <>
          <Panel elevated tone={color} style={{ marginTop: S.lg, gap: S.md }}>
            <View style={{ flexDirection: 'row', gap: S.md }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[T.h1, { color }]}>{totals.due}</Text>
                <Text style={T.micro}>due now</Text>
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={T.h1}>{totals.total.toLocaleString()}</Text>
                <Text style={T.micro}>cards</Text>
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={T.h1}>{mem.held.toLocaleString()}</Text>
                <Text style={T.micro}>likely recalled now</Text>
              </View>
            </View>
            <Bar value={mem.total ? mem.held / mem.total : 0} color={color} />
            <StudyActions scope={{ subject }} now={now} />
          </Panel>

          <View style={{ marginTop: S.xl, gap: S.sm }}>
            <SectionHead title="Folders" right={<Text style={T.micro}>{roots.length} top level</Text>} />
            {roots.map((f) => {
              const c = folderCounts(state, f.id, now);
              const kids = childrenOf(state, f.id);
              return (
                <Row
                  action={
                    <IconBtn
                      icon="shuffle"
                      label={`Shuffle all of ${f.name}`}
                      size={44}
                      color={color}
                      onPress={() =>
                        router.push({
                          pathname: '/study',
                          params: specParams({ folder: f.id, pool: 'all', order: 'shuffle' }),
                        })
                      }
                    />
                  }
                  key={f.id}
                  onPress={() => router.push({ pathname: '/folder/[id]', params: { id: f.id } })}
                  accessibilityLabel={`${f.name}, ${c.total} cards, ${c.due} due`}
                >
                  <View
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: R.sm,
                      backgroundColor: tint(color, C.mode === 'light' ? 0.12 : 0.16),
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Ionicons name="folder-outline" size={17} color={color} />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[T.h2, { fontSize: 15 }]}>{f.name}</Text>
                    <Text style={T.micro}>
                      {kids.length ? `${plural(kids.length, 'subtopic')} · ` : ''}
                      {c.total.toLocaleString()} cards{c.due ? ` · ${c.due} due` : ''}
                    </Text>
                  </View>
                </Row>
              );
            })}
          </View>

          {missing.length ? (
            <View style={{ marginTop: S.xl, gap: S.sm }}>
              <SectionHead title={`Answers to fill (${subject})`} />
              <Panel style={{ gap: S.sm, borderColor: tint(C.accent, 0.4) }}>
                <Text style={T.small}>
                  Some archived cards in {subject} need flip-side answers. Tap any card to complete it.
                </Text>
                {missing.map((c) => (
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

          {weak.length ? (
            <View style={{ marginTop: S.xl, gap: S.sm }}>
              <SectionHead title={`Weak in ${subject}`} />
              {weak.map(({ card, srs }) => (
                <Row key={card.id} onPress={() => router.push({ pathname: '/card/[id]', params: { id: card.id } })}>
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={2} style={[T.small, { color: C.text }]}>
                      {card.q}
                    </Text>
                    <Text style={T.micro}>
                      {srs.lapses} lapses · {state.folders[card.folderId]?.name ?? 'Unsorted'}
                    </Text>
                  </View>
                  <Pill label="weak" color={C.danger} />
                </Row>
              ))}
            </View>
          ) : null}
        </>
      )}
    </Screen>
  );
}
