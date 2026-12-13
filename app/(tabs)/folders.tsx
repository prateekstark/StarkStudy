import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';

import { breadcrumb, folderCounts, rootsOf, searchCards } from '@/data/stats';
import { useStore } from '@/data/store';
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
import type { SubjectId } from '@/types';
import { FolderBranch } from '@/ui/FolderPicker';
import {
  Btn,
  Eyebrow,
  FocusPressable,
  Loading,
  Panel,
  Pill,
  Row,
  Screen,
  SectionHead,
  useFocusRing,
  useNow,
} from '@/ui/kit';

export default function FoldersScreen() {
  const router = useRouter();
  const C = usePalette();
  const T = useTypography();
  const { state, ready } = useStore();
  const now = useNow();
  const [query, setQuery] = useState('');
  const [filterSubject, setFilterSubject] = useState<SubjectId | 'ALL'>('ALL');
  const searchFocus = useFocusRing();
  const q = query.trim().toLowerCase();

  const folderMatches = useMemo(() => {
    if (!q) return [];
    return Object.values(state.folders)
      .filter(
        (f) =>
          f.name.toLowerCase().includes(q) &&
          (filterSubject === 'ALL' || f.subject === filterSubject),
      )
      .sort((a, b) => a.name.localeCompare(b.name))
      .slice(0, 25);
  }, [state.folders, q, filterSubject]);

  const cardMatches = useMemo(() => {
    if (q.length < 2) return [];
    const hits = searchCards(state, q, 40);
    if (filterSubject === 'ALL') return hits.slice(0, 25);
    return hits
      .filter((c) => state.folders[c.folderId]?.subject === filterSubject)
      .slice(0, 25);
  }, [state, q, filterSubject]);

  const visibleSubjects = filterSubject === 'ALL' ? SUBJECTS : [filterSubject];

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Eyebrow>Library</Eyebrow>
        <Btn label="New" icon="add" variant="secondary" small onPress={() => router.push('/add')} />
      </View>
      <Text style={[T.h1, { marginTop: S.xs }]}>Topics & card archive</Text>
      <Text style={[T.small, { marginTop: 2 }]}>
        {Object.keys(state.folders).length} folders · {Object.keys(state.cards).length.toLocaleString()} cards across five subjects.
      </Text>

      {/* Search bar */}
      <View
        style={[
          {
            marginTop: S.lg,
            flexDirection: 'row',
            alignItems: 'center',
            gap: S.sm,
            minHeight: 48,
            backgroundColor: C.surface,
            borderRadius: R.md,
            borderWidth: 1,
            borderColor: C.border,
            paddingHorizontal: S.md,
          },
          searchFocus.ring,
        ]}
      >
        <Ionicons name="search-outline" size={18} color={C.faint} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          accessibilityLabel="Search folders and cards"
          placeholder="Search folders, questions, answers, or tags…"
          placeholderTextColor={C.faint}
          onFocus={searchFocus.onFocus}
          onBlur={searchFocus.onBlur}
          style={{ flex: 1, color: C.text, fontSize: 15, paddingVertical: S.sm }}
        />
        {query.length > 0 ? (
          <FocusPressable
            accessibilityLabel="Clear search"
            onPress={() => setQuery('')}
            style={{ padding: 4 }}
          >
            <Ionicons name="close-circle" size={18} color={C.faint} />
          </FocusPressable>
        ) : null}
      </View>

      {/* Subject filter chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: S.xs, paddingTop: S.md, paddingBottom: 2 }}
      >
        {(['ALL', ...SUBJECTS] as Array<'ALL' | SubjectId>).map((item) => {
          const active = filterSubject === item;
          const col = item === 'ALL' ? C.accent : subjectColor(item, C.mode);
          return (
            <FocusPressable
              key={item}
              accessibilityLabel={`Filter by ${item}`}
              accessibilityState={{ selected: active }}
              onPress={() => setFilterSubject(item)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                paddingHorizontal: S.md,
                paddingVertical: 7,
                borderRadius: R.pill,
                backgroundColor: active ? tint(col, C.mode === 'light' ? 0.14 : 0.2) : C.surface,
                borderWidth: 1,
                borderColor: active ? col : C.border,
              }}
            >
              {item !== 'ALL' ? <Ionicons name={SUBJECT_ICON[item]} size={13} color={active ? col : C.muted} /> : null}
              <Text style={[T.micro, { color: active ? col : C.muted, fontWeight: '700' }]}>
                {item === 'ALL' ? 'All subjects' : item}
              </Text>
            </FocusPressable>
          );
        })}
      </ScrollView>

      {!ready ? (
        <View style={{ marginTop: S.xl }}>
          <Loading />
        </View>
      ) : q ? (
        <View style={{ marginTop: S.lg, gap: S.lg }}>
          {/* Folder results */}
          <View style={{ gap: S.xs }}>
            <SectionHead title={`Folders (${folderMatches.length})`} />
            {folderMatches.length === 0 ? (
              <Text style={[T.small, { color: C.faint }]}>No matching folder names.</Text>
            ) : (
              folderMatches.map((f) => {
                const col = subjectColor(f.subject, C.mode);
                return (
                  <Row
                    key={f.id}
                    onPress={() => router.push({ pathname: '/folder/[id]', params: { id: f.id } })}
                    accessibilityLabel={`${f.name}, ${breadcrumb(state, f.id)}`}
                  >
                    <View
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: R.sm,
                        backgroundColor: tint(col, 0.16),
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Ionicons name="folder-outline" size={14} color={col} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text numberOfLines={1} style={[T.h2, { fontSize: 15 }]}>
                        {f.name}
                      </Text>
                      <Text numberOfLines={1} style={T.micro}>
                        {breadcrumb(state, f.id)}
                      </Text>
                    </View>
                    <Pill label={`${folderCounts(state, f.id, now).total}`} color={col} />
                  </Row>
                );
              })
            )}
          </View>

          {/* Card results */}
          <View style={{ gap: S.xs }}>
            <SectionHead title={`Cards (${cardMatches.length})`} />
            {q.length < 2 ? (
              <Text style={[T.small, { color: C.faint }]}>Type at least 2 characters to search card content.</Text>
            ) : cardMatches.length === 0 ? (
              <Panel>
                <Text style={T.h2}>No cards match “{query.trim()}”</Text>
                <Text style={[T.small, { marginTop: 4 }]}>Try another keyword or clear the subject filter.</Text>
              </Panel>
            ) : (
              cardMatches.map((card) => {
                const f = state.folders[card.folderId];
                const col = f ? subjectColor(f.subject, C.mode) : C.accent;
                return (
                  <Row
                    key={card.id}
                    onPress={() => router.push({ pathname: '/card/[id]', params: { id: card.id } })}
                    accessibilityLabel={card.q.slice(0, 80)}
                  >
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text numberOfLines={2} style={[T.small, { color: C.text, fontWeight: '600' }]}>
                        {card.q}
                      </Text>
                      {card.a ? (
                        <Text numberOfLines={1} style={[T.micro, { color: C.muted }]}>
                          {card.a}
                        </Text>
                      ) : null}
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.xs, flexWrap: 'wrap' }}>
                        <Pill label={f?.subject ?? 'Deck'} color={col} />
                        <Text numberOfLines={1} style={[T.micro, { flex: 1 }]}>
                          {f?.name ?? 'Unsorted'}
                        </Text>
                      </View>
                    </View>
                  </Row>
                );
              })
            )}
          </View>
        </View>
      ) : (
        <View style={{ marginTop: S.xl, gap: S.xl }}>
          {visibleSubjects.map((subject) => {
            const roots = rootsOf(state, subject);
            const color = subjectColor(subject, C.mode);
            let due = 0;
            let total = 0;
            roots.forEach((f) => {
              const c = folderCounts(state, f.id, now);
              due += c.due;
              total += c.total;
            });
            return (
              <View key={subject} style={{ gap: S.sm }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
                  <View
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: R.sm,
                      backgroundColor: tint(color, C.mode === 'light' ? 0.12 : 0.18),
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Ionicons name={SUBJECT_ICON[subject]} size={15} color={color} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[T.h2, { color }]}>{subject}</Text>
                    <Text style={T.micro}>{SUBJECT_LABEL[subject]}</Text>
                  </View>
                  <Text style={[T.micro, { color: C.muted }]}>
                    {total.toLocaleString()} cards{due ? ` · ${due} due` : ''}
                  </Text>
                </View>
                {roots.map((f) => (
                  <FolderBranch
                    key={f.id}
                    state={state}
                    folderId={f.id}
                    depth={0}
                    onSelect={(id) => router.push({ pathname: '/folder/[id]', params: { id } })}
                    now={now}
                  />
                ))}
                {roots.length === 0 ? (
                  <Row
                    onPress={() => router.push({ pathname: '/add', params: { subject, mode: 'folder' } })}
                    accessibilityLabel={`Add the first folder in ${subject}`}
                    style={{ borderStyle: 'dashed', backgroundColor: tint(color, 0.06) }}
                  >
                    <Text style={[T.small, { color: C.muted }]}>No folders yet — add the first one.</Text>
                  </Row>
                ) : null}
              </View>
            );
          })}
        </View>
      )}
    </Screen>
  );
}
