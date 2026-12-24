import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Text, TextInput, View } from 'react-native';

import * as haptics from '@/data/haptics';
import { specParams } from '@/data/session';
import { breadcrumb, cardIdsIn, childrenOf, descendantIds, folderCounts, missingAnswers } from '@/data/stats';
import { useStore } from '@/data/store';
import { dueLabel, plural } from '@/lib/format';
import { goBack } from '@/lib/nav';
import { R, S, subjectColor, tint, usePalette, useTypography } from '@/theme';
import { StudyActions } from '@/ui/StudyActions';
import { Btn, Empty, Field, IconBtn, Loading, Panel, Pill, Row, Screen, SectionHead, Toggle, useNow } from '@/ui/kit';

export default function FolderScreen() {
  const router = useRouter();
  const C = usePalette();
  const T = useTypography();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, ready, dispatch } = useStore();
  const now = useNow();
  const [showAll, setShowAll] = useState(false);
  const [filter, setFilter] = useState('');
  const [renaming, setRenaming] = useState(false);
  const [renameVal, setRenameVal] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const folder = id ? state.folders[id] : undefined;
  const kids = useMemo(() => (id ? childrenOf(state, id) : []), [state, id]);
  const counts = useMemo(
    () => (id ? folderCounts(state, id, now) : { total: 0, due: 0, fresh: 0, weak: 0, strong: 0 }),
    [state, id, now],
  );
  const cards = useMemo(() => {
    if (!id) return [];
    const direct = Object.values(state.cards).filter((c) => c.folderId === id);
    const f = filter.trim().toLowerCase();
    const filtered = f
      ? direct.filter(
          (c) =>
            c.q.toLowerCase().includes(f) || c.a.toLowerCase().includes(f) || (c.tag ?? '').toLowerCase().includes(f),
        )
      : direct;
    return filtered.sort((a, b) => {
      const ad = state.srs[a.id]?.due ?? 0;
      const bd = state.srs[b.id]?.due ?? 0;
      return ad - bd;
    });
  }, [state, id, filter]);

  const missing = useMemo(
    () => (id ? missingAnswers(state, 50, cardIdsIn(state, descendantIds(state, id))) : []),
    [state, id],
  );
  const shown = showAll || filter.trim() ? cards : cards.slice(0, 15);

  if (!ready) {
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  }

  if (!folder) {
    return (
      <Screen>
        <Btn
          label="Back"
          icon="chevron-back"
          variant="quiet"
          small
          onPress={() => goBack(router, '/folders')}
          style={{ alignSelf: 'flex-start', paddingHorizontal: 0 }}
        />
        <View style={{ marginTop: S.lg }}>
          <Empty
            title="Folder not found"
            body="It may have been removed. Pick another folder from the library."
            action={<Btn label="Open library" onPress={() => router.replace('/folders')} full />}
          />
        </View>
      </Screen>
    );
  }

  const color = subjectColor(folder.subject, C.mode);
  const parent = folder.parentId ? state.folders[folder.parentId] : undefined;

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: S.sm }}>
        <Btn
          label={parent ? parent.name : folder.subject}
          icon="chevron-back"
          variant="quiet"
          small
          onPress={() =>
            parent
              ? router.push({ pathname: '/folder/[id]', params: { id: parent.id } })
              : router.push({ pathname: '/subject/[subject]', params: { subject: folder.subject } })
          }
          style={{ paddingHorizontal: 0, maxWidth: '65%' }}
        />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.xs }}>
          <IconBtn
            icon="add"
            label="Add card here"
            size={44}
            onPress={() => router.push({ pathname: '/add', params: { folderId: folder.id } })}
          />
          <IconBtn
            icon="pencil-outline"
            label="Rename folder"
            size={44}
            onPress={() => {
              setRenameVal(folder.name);
              setRenaming((v) => !v);
              setConfirmDelete(false);
            }}
          />
        </View>
      </View>

      <Text numberOfLines={3} style={[T.h1, { marginTop: S.sm }]}>
        {folder.name}
      </Text>
      <Text style={[T.micro, { color: C.muted, marginTop: 2 }]}>{breadcrumb(state, folder.id)}</Text>

      {/* Inline Rename Panel */}
      {renaming ? (
        <Panel style={{ marginTop: S.md, gap: S.sm }}>
          <Field label="Folder name" value={renameVal} onChangeText={setRenameVal} />
          <View style={{ flexDirection: 'row', gap: S.sm }}>
            <Btn
              label="Save name"
              small
              onPress={() => {
                if (renameVal.trim()) {
                  dispatch({ type: 'renameFolder', id: folder.id, name: renameVal.trim() });
                  haptics.success();
                  setRenaming(false);
                }
              }}
              grow
            />
            <Btn label="Cancel" variant="secondary" small onPress={() => setRenaming(false)} grow />
          </View>
        </Panel>
      ) : null}

      <Panel elevated tone={color} style={{ marginTop: S.lg, gap: S.md }}>
        <View style={{ flexDirection: 'row', gap: S.md }}>
          <View style={{ flex: 1 }}>
            <Text style={[T.h1, { color }]}>{counts.due}</Text>
            <Text style={T.micro}>due now</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={T.h1}>{counts.total.toLocaleString()}</Text>
            <Text style={T.micro}>cards</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={T.h1}>{kids.length}</Text>
            <Text style={T.micro}>subtopics</Text>
          </View>
        </View>
        <StudyActions scope={{ folder: folder.id }} now={now} />
        <View style={{ borderTopWidth: 1, borderTopColor: C.border, paddingTop: S.sm }}>
          <Toggle
            label="Focus here"
            hint="Take each day’s new cards from this folder first."
            value={state.settings.focus.includes(folder.id)}
            onChange={() => {
              haptics.tick();
              dispatch({ type: 'toggleFocus', folderId: folder.id });
            }}
          />
        </View>
      </Panel>

      {kids.length ? (
        <View style={{ marginTop: S.xl, gap: S.sm }}>
          <SectionHead title="Subtopics" right={<Text style={T.micro}>{plural(kids.length, 'folder')}</Text>} />
          {kids.map((k) => {
            const c = folderCounts(state, k.id, now);
            const subKids = childrenOf(state, k.id).length;
            return (
              <Row
                action={
                  <IconBtn
                    icon="shuffle"
                    label={`Shuffle all of ${k.name}`}
                    size={44}
                    color={color}
                    onPress={() =>
                      router.push({
                        pathname: '/study',
                        params: specParams({ folder: k.id, pool: 'all', order: 'shuffle' }),
                      })
                    }
                  />
                }
                key={k.id}
                onPress={() => router.push({ pathname: '/folder/[id]', params: { id: k.id } })}
                accessibilityLabel={`${k.name}, ${c.total} cards, ${c.due} due`}
              >
                <View
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: R.sm,
                    backgroundColor: tint(color, C.mode === 'light' ? 0.12 : 0.16),
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons name="folder-outline" size={15} color={color} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[T.h2, { fontSize: 15 }]}>{k.name}</Text>
                  <Text style={T.micro}>
                    {c.total} cards{c.due ? ` · ${c.due} due` : ''}
                    {subKids ? ` · ${plural(subKids, 'subtopic')}` : ''}
                  </Text>
                </View>
              </Row>
            );
          })}
        </View>
      ) : null}

      <View style={{ marginTop: S.xl, gap: S.sm }}>
        <SectionHead
          title={`Cards here (${cards.length})`}
          right={
            cards.length > 15 && !filter.trim() ? (
              <Btn
                label={showAll ? 'Show fewer' : `Show all ${cards.length}`}
                variant="quiet"
                small
                onPress={() => setShowAll((v) => !v)}
              />
            ) : undefined
          }
        />

        {counts.total > 8 && cards.length > 0 ? (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: S.sm,
              backgroundColor: C.surface,
              borderRadius: R.md,
              borderWidth: 1,
              borderColor: C.border,
              paddingHorizontal: S.md,
              minHeight: 42,
            }}
          >
            <Ionicons name="filter-outline" size={16} color={C.faint} />
            <TextInput
              value={filter}
              onChangeText={setFilter}
              placeholder="Filter cards in this folder…"
              placeholderTextColor={C.faint}
              style={{ flex: 1, color: C.text, fontSize: 14, paddingVertical: 6 }}
            />
          </View>
        ) : null}

        {cards.length === 0 ? (
          <Empty
            title={filter.trim() ? 'No matching cards' : 'No cards directly in this folder'}
            body={
              filter.trim()
                ? 'Try a different filter keyword.'
                : kids.length
                  ? 'This folder groups subtopics above — open one, or add a card directly here.'
                  : 'Add a single card or paste a batch to populate this folder.'
            }
            action={
              !filter.trim() ? (
                <Btn
                  label="Add card here"
                  icon="add"
                  onPress={() => router.push({ pathname: '/add', params: { folderId: folder.id } })}
                  full
                />
              ) : undefined
            }
          />
        ) : (
          shown.map((card) => {
            const srs = state.srs[card.id];
            const isNew = !srs || srs.reps === 0;
            const due = !srs || srs.due <= now;
            return (
              <Row
                key={card.id}
                onPress={() => router.push({ pathname: '/card/[id]', params: { id: card.id } })}
                accessibilityLabel={`${card.q.slice(0, 70)}${isNew ? ', new card' : due ? ', due' : ''}`}
              >
                <View style={{ flex: 1, gap: 4 }}>
                  <Text numberOfLines={2} style={[T.small, { color: C.text, fontWeight: '600' }]}>
                    {card.q}
                  </Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.xs, flexWrap: 'wrap' }}>
                    <Text style={T.micro}>
                      {isNew ? 'new' : due ? 'due now' : dueLabel(srs.due, now)}
                      {srs && srs.ivl >= 1 ? ` · ${srs.ivl}d apart` : ''}
                    </Text>
                    {card.tag ? <Pill label={card.tag} color={C.muted} /> : null}
                  </View>
                </View>
                {card.starred ? <Ionicons name="star" size={16} color={C.star} /> : null}
                {card.needsAnswer || !card.a.trim() ? <Pill label="no answer" color={C.accent} /> : null}
              </Row>
            );
          })
        )}
        {missing.length ? (
          <Text style={[T.micro, { color: C.danger, marginTop: S.xs }]}>
            {plural(missing.length, 'card')} in this subtree still need flip-side answers.
          </Text>
        ) : null}
      </View>

      <View style={{ marginTop: S.xl, gap: S.sm }}>
        <Btn
          label="Add subtopic"
          icon="folder-open-outline"
          variant="secondary"
          onPress={() => router.push({ pathname: '/add', params: { folderId: folder.id, mode: 'folder' } })}
          full
        />
        {confirmDelete ? (
          <Panel style={{ gap: S.sm, borderColor: tint(C.danger, 0.45) }}>
            <Text style={[T.h2, { fontSize: 15 }]}>Delete “{folder.name}”?</Text>
            <Text style={T.small}>
              Removes this folder, {kids.length ? `${plural(kids.length, 'subtopic')}, ` : ''}and all {counts.total}{' '}
              cards inside it.
            </Text>
            <View style={{ flexDirection: 'row', gap: S.sm }}>
              <Btn
                label="Yes, delete"
                variant="danger"
                small
                onPress={() => {
                  const destParent = folder.parentId;
                  const destSubject = folder.subject;
                  dispatch({ type: 'deleteFolder', id: folder.id });
                  haptics.warn();
                  if (destParent) router.replace({ pathname: '/folder/[id]', params: { id: destParent } });
                  else router.replace({ pathname: '/subject/[subject]', params: { subject: destSubject } });
                }}
                grow
              />
              <Btn label="Cancel" variant="secondary" small onPress={() => setConfirmDelete(false)} grow />
            </View>
          </Panel>
        ) : (
          <Btn label="Delete folder" variant="ghost" small onPress={() => setConfirmDelete(true)} />
        )}
      </View>
      <View style={{ height: R.lg }} />
    </Screen>
  );
}
