import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Text, View } from 'react-native';

import * as haptics from '@/data/haptics';
import { childrenOf, folderCounts, rootsOf } from '@/data/stats';
import { useStore } from '@/data/store';
import { parseBulk } from '@/lib/parse';
import { goBack } from '@/lib/nav';
import { R, S, SUBJECTS, subjectColor, usePalette, useTypography } from '@/theme';
import type { SubjectId } from '@/types';
import { FolderPicker } from '@/ui/FolderPicker';
import { Btn, Eyebrow, Field, Notice, Panel, Pill, Screen, SectionHead, useNow } from '@/ui/kit';

type Mode = 'card' | 'bulk' | 'folder';

export default function AddScreen() {
  const router = useRouter();
  const C = usePalette();
  const T = useTypography();
  const params = useLocalSearchParams<{ folderId?: string; subject?: string; mode?: string }>();
  const { state, dispatch } = useStore();
  const now = useNow();

  const startFolder = params.folderId && state.folders[params.folderId] ? params.folderId : null;
  const startSubject = (startFolder ? state.folders[startFolder].subject : (params.subject as SubjectId)) ?? 'GS1';
  const [subject, setSubject] = useState<SubjectId>(SUBJECTS.includes(startSubject) ? startSubject : 'GS1');
  const [folderId, setFolderId] = useState<string | null>(startFolder);
  const [mode, setMode] = useState<Mode>(params.mode === 'folder' ? 'folder' : 'card');

  const [q, setQ] = useState('');
  const [a, setA] = useState('');
  const [note, setNote] = useState('');
  const [tag, setTag] = useState('');
  const [bulk, setBulk] = useState('');
  const [folderName, setFolderName] = useState('');
  const [parentId, setParentId] = useState<string | null>(startFolder);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<{ kind: Mode; count: number; folder: string } | null>(null);

  const parsed = useMemo(() => parseBulk(bulk), [bulk]);
  const target = folderId && state.folders[folderId] ? state.folders[folderId] : null;
  const targetCounts = target ? folderCounts(state, target.id, now) : null;

  function resetFields() {
    setQ('');
    setA('');
    setNote('');
    setTag('');
    setError(null);
  }

  function saveCard() {
    if (!folderId || !state.folders[folderId]) {
      setError('Choose the folder this card belongs to.');
      haptics.warn();
      return;
    }
    if (!q.trim()) {
      setError('The question cannot be empty.');
      haptics.warn();
      return;
    }
    dispatch({ type: 'addCards', folderId, items: [{ q: q.trim(), a: a.trim(), note, tag }] });
    setSaved({ kind: 'card', count: 1, folder: state.folders[folderId].name });
    haptics.success();
    resetFields();
  }

  function saveBulk() {
    if (!folderId || !state.folders[folderId]) {
      setError('Choose the folder for this batch.');
      haptics.warn();
      return;
    }
    if (parsed.items.length === 0) {
      setError(parsed.errors[0] ?? 'Nothing to import yet — paste at least one pair.');
      haptics.warn();
      return;
    }
    dispatch({ type: 'addCards', folderId, items: parsed.items });
    setSaved({ kind: 'bulk', count: parsed.items.length, folder: state.folders[folderId].name });
    haptics.success();
    setBulk('');
    setError(null);
  }

  function createFolder() {
    const name = folderName.trim();
    if (!name) {
      setError('Give the folder a name.');
      haptics.warn();
      return;
    }
    const clash = Object.values(state.folders).some(
      (f) => f.parentId === parentId && f.name.toLowerCase() === name.toLowerCase() && f.subject === subject,
    );
    if (clash) {
      setError(`"${name}" already exists at that level.`);
      haptics.warn();
      return;
    }
    const id = `u-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
    dispatch({ type: 'addFolder', id, name, parentId, subject });
    setFolderId(id);
    setSaved({ kind: 'folder', count: 1, folder: name });
    setFolderName('');
    setError(null);
    haptics.success();
  }

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Eyebrow>Add material</Eyebrow>
        <Btn label="Close" icon="close" variant="ghost" small onPress={() => goBack(router)} />
      </View>
      <Text style={[T.h1, { marginTop: S.xs }]}>Add cards or folders</Text>
      <Text style={[T.small, { marginTop: 2 }]}>
        Custom items stay local and are preserved across future deck syncs.
      </Text>

      <View style={{ flexDirection: 'row', gap: S.xs, marginTop: S.lg }}>
        {(
          [
            { id: 'card', label: 'One card', icon: 'document-text-outline' as const },
            { id: 'bulk', label: 'Bulk paste', icon: 'albums-outline' as const },
            { id: 'folder', label: 'New folder', icon: 'folder-open-outline' as const },
          ] as const
        ).map((m) => {
          const active = mode === m.id;
          return (
            <Btn
              key={m.id}
              label={m.label}
              icon={m.icon}
              small
              grow
              variant={active ? 'primary' : 'secondary'}
              onPress={() => {
                setMode(m.id);
                setError(null);
              }}
            />
          );
        })}
      </View>

      {saved ? (
        <View style={{ marginTop: S.lg }}>
          <Notice
            tone="success"
            text={
              saved.kind === 'folder'
                ? `Folder "${saved.folder}" created.`
                : `${saved.count} card${saved.count === 1 ? '' : 's'} added to ${saved.folder}.`
            }
            action={
              saved.kind !== 'folder' && folderId ? (
                <Btn
                  label="Study"
                  small
                  onPress={() => router.replace({ pathname: '/study', params: { folder: folderId } })}
                />
              ) : null
            }
          />
        </View>
      ) : null}

      {mode === 'folder' ? (
        <View style={{ marginTop: S.lg, gap: S.md }}>
          <SectionHead title="Placement" />
          <FolderPicker
            state={state}
            subject={subject}
            onSubject={(s) => {
              setSubject(s);
              setParentId(null);
              setFolderId(null);
            }}
            value={parentId}
            onChange={(id) => setParentId(id)}
            now={now}
          />
          <Btn
            label="Place at top level of subject"
            variant={parentId ? 'ghost' : 'secondary'}
            small
            onPress={() => setParentId(null)}
          />
          <Field
            label="Folder name"
            value={folderName}
            onChangeText={setFolderName}
            placeholder="e.g. Constitutional Amendments"
            hint="Creates a folder at the chosen level, ready for cards."
          />
          {error ? <Notice tone="error" text={error} /> : null}
          <Btn label="Create folder" icon="checkmark" onPress={createFolder} full />
          <Text style={T.micro}>
            {parentId && state.folders[parentId]
              ? `Inside ${state.folders[parentId].name} (${subject})`
              : `At the top of ${subject}`}
          </Text>
        </View>
      ) : (
        <>
          <View style={{ marginTop: S.lg, gap: S.md }}>
            <SectionHead
              title="Target folder"
              right={
                targetCounts ? (
                  <Pill
                    label={`${targetCounts.total} cards`}
                    color={target ? subjectColor(target.subject, C.mode) : C.accent}
                  />
                ) : undefined
              }
            />
            <FolderPicker
              state={state}
              subject={subject}
              onSubject={(s) => {
                setSubject(s);
                setFolderId(null);
              }}
              value={folderId}
              onChange={(id) => setFolderId(id)}
              now={now}
            />
          </View>

          {mode === 'card' ? (
            <View style={{ marginTop: S.lg, gap: S.md }}>
              <Field
                label="Question"
                value={q}
                onChangeText={setQ}
                placeholder="What does Article 356 provide?"
                multiline
                hint="One concise concept per card schedules best."
              />
              <Field
                label="Answer"
                value={a}
                onChangeText={setA}
                placeholder="President's Rule on failure of constitutional machinery in a state."
                multiline
                hint="Leave blank only if you want to fill it in later."
              />
              <View style={{ flexDirection: 'row', gap: S.md }}>
                <Field label="Note (optional)" value={note} onChangeText={setNote} placeholder="Reference or example" style={{ flex: 1 }} />
                <Field label="Tag (optional)" value={tag} onChangeText={setTag} placeholder="Prelims" style={{ flex: 1 }} />
              </View>
              {error ? <Notice tone="error" text={error} /> : null}
              <Btn label="Add card" icon="add" onPress={saveCard} full />
            </View>
          ) : (
            <View style={{ marginTop: S.lg, gap: S.md }}>
              <Field
                label="Paste cards"
                value={bulk}
                onChangeText={setBulk}
                placeholder={'Q: What is the Basic Structure doctrine?\nA: Parliament cannot amend essential features of the Constitution.\n\nKesavananda Bharati | 1973, 13-judge bench'}
                multiline
                inputStyle={{ minHeight: 150, fontSize: 14 }}
                hint={'Supports "Q:" / "A:" blocks separated by blank lines, or one line per card using "question | answer".'}
              />
              {bulk.trim() ? (
                <Panel style={{ gap: S.xs }}>
                  <Text style={[T.h2, { fontSize: 15 }]}>
                    {parsed.items.length} card{parsed.items.length === 1 ? '' : 's'} ready
                  </Text>
                  {parsed.errors.length ? (
                    <Text style={[T.micro, { color: C.danger }]}>
                      {parsed.errors.length} issue{parsed.errors.length === 1 ? '' : 's'}: {parsed.errors[0]}
                    </Text>
                  ) : null}
                  {parsed.items.slice(0, 3).map((p, i) => (
                    <View key={i} style={{ gap: 2, paddingTop: S.xs, borderTopWidth: i ? 1 : 0, borderTopColor: C.border }}>
                      <Text numberOfLines={1} style={[T.small, { color: C.text }]}>
                        {p.q}
                      </Text>
                      <Text numberOfLines={1} style={T.micro}>
                        {p.a}
                      </Text>
                    </View>
                  ))}
                  {parsed.items.length > 3 ? <Text style={T.micro}>+{parsed.items.length - 3} more…</Text> : null}
                </Panel>
              ) : null}
              {error ? <Notice tone="error" text={error} /> : null}
              <Btn
                label={parsed.items.length ? `Add ${parsed.items.length} cards` : 'Add cards'}
                icon="albums-outline"
                onPress={saveBulk}
                full
              />
            </View>
          )}

          {!folderId ? (
            <View style={{ marginTop: S.md }}>
              <Notice tone="info" text="Pick a folder above to enable saving." />
            </View>
          ) : null}
        </>
      )}

      <View style={{ marginTop: S.xl, gap: S.sm }}>
        <SectionHead title={`${subject} overview`} />
        <Panel style={{ gap: S.xs }}>
          {rootsOf(state, subject).slice(0, 6).map((f) => {
            const kids = childrenOf(state, f.id);
            return (
              <Text key={f.id} numberOfLines={1} style={[T.micro, { color: C.muted }]}>
                {f.name}
                {kids.length ? ` — ${kids.map((k) => k.name).slice(0, 3).join(', ')}${kids.length > 3 ? '…' : ''}` : ''}
              </Text>
            );
          })}
        </Panel>
        <View style={{ height: R.md }} />
      </View>
    </Screen>
  );
}
