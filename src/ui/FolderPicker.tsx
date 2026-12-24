import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Text, View } from 'react-native';

import { childrenOf, descendantIds, folderCounts, folderPath, masteryPct } from '@/data/stats';
import { R, S, subjectColor, SUBJECTS, tint, usePalette, useTypography } from '@/theme';
import type { StudyState, SubjectId } from '@/types';
import { Chevron, FocusPressable, MIN_TOUCH, Pill, Row } from '@/ui/kit';

/** Expandable tree of a subject's folders; used for browsing and for picking a target. */
export function FolderBranch({
  state,
  folderId,
  depth,
  selectedId,
  onSelect,
  now,
  defaultOpenDepth = 0,
}: {
  state: StudyState;
  folderId: string;
  depth: number;
  selectedId?: string | null;
  onSelect: (id: string) => void;
  now: number;
  defaultOpenDepth?: number;
}) {
  const C = usePalette();
  const T = useTypography();
  const folder = state.folders[folderId];
  const [open, setOpen] = useState(depth < defaultOpenDepth);
  const kids = useMemo(() => childrenOf(state, folderId), [state, folderId]);
  const counts = useMemo(() => folderCounts(state, folderId, now), [state, folderId, now]);
  if (!folder) return null;
  const selected = selectedId === folderId;
  const color = subjectColor(folder.subject, C.mode);
  const pct = masteryPct(counts);

  return (
    <View>
      <Row
        action={
          kids.length ? (
            <FocusPressable
              accessibilityLabel={`${open ? 'Collapse' : 'Expand'} ${folder.name}`}
              hitSlop={10}
              onPress={() => setOpen((o) => !o)}
              style={{
                width: MIN_TOUCH,
                height: MIN_TOUCH,
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: R.sm,
              }}
            >
              <Chevron open={open} color={C.muted} />
            </FocusPressable>
          ) : null
        }
        indent={depth * 14}
        onPress={() => onSelect(folderId)}
        accessibilityLabel={`${folder.name}, ${counts.total} cards, ${counts.due} due`}
        accessibilityHint={kids.length ? 'Opens this folder' : 'Opens the cards in this folder'}
        style={{
          backgroundColor: selected ? tint(color, 0.14) : C.surface,
          borderColor: selected ? tint(color, 0.6) : C.border,
        }}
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
          <Ionicons
            name={kids.length ? (open ? 'folder-open-outline' : 'folder-outline') : 'documents-outline'}
            size={15}
            color={color}
          />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text numberOfLines={1} style={[T.h2, { fontSize: 14.5, color: selected ? C.heading : C.text }]}>
            {folder.name}
          </Text>
          <Text style={[T.micro, { color: C.muted }]}>
            {counts.total} cards{kids.length ? ` · ${kids.length} subtopics` : ''}
            {pct > 0 ? ` · ${pct}% mastered` : ''}
          </Text>
        </View>
        {counts.due > 0 ? <Pill label={`${counts.due} due`} color={color} /> : null}
      </Row>
      {open ? (
        <View
          style={{
            marginLeft: 16 + depth * 14,
            paddingLeft: 10,
            borderLeftWidth: 1.5,
            borderLeftColor: tint(color, 0.28),
            marginTop: S.xs,
            gap: S.xs,
          }}
        >
          {kids.map((k) => (
            <FolderBranch
              key={k.id}
              state={state}
              folderId={k.id}
              depth={0}
              selectedId={selectedId}
              onSelect={onSelect}
              now={now}
              defaultOpenDepth={defaultOpenDepth}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** Subject chips plus the tree, with the chosen folder's path spelled out. */
export function FolderPicker({
  state,
  subject,
  onSubject,
  value,
  onChange,
  now,
  topOnly,
}: {
  state: StudyState;
  subject: SubjectId;
  onSubject: (s: SubjectId) => void;
  value: string | null;
  onChange: (id: string) => void;
  now: number;
  topOnly?: boolean;
}) {
  const C = usePalette();
  const T = useTypography();
  const roots = useMemo(() => childrenOf(state, null, subject), [state, subject]);
  const selectedPath = value && state.folders[value] ? folderPath(state, value) : [];
  return (
    <View style={{ gap: S.md }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.xs }}>
        {SUBJECTS.map((s) => {
          const active = s === subject;
          const col = subjectColor(s, C.mode);
          return (
            <FocusPressable
              key={s}
              accessibilityLabel={`${s} subject folders`}
              accessibilityState={{ selected: active }}
              onPress={() => onSubject(s)}
              style={{
                paddingHorizontal: S.md,
                paddingVertical: S.sm,
                borderRadius: R.pill,
                minHeight: 36,
                justifyContent: 'center',
                backgroundColor: active ? tint(col, 0.2) : C.surface,
                borderWidth: 1,
                borderColor: active ? col : C.border,
              }}
            >
              <Text style={[T.micro, { color: active ? col : C.muted, fontWeight: '700' }]}>{s}</Text>
            </FocusPressable>
          );
        })}
      </View>

      {selectedPath.length ? (
        <Text style={[T.micro, { color: C.muted }]} numberOfLines={2}>
          {'Target:  '}
          <Text style={{ color: C.accent, fontWeight: '700' }}>{selectedPath.map((f) => f.name).join('  ›  ')}</Text>
        </Text>
      ) : (
        <Text style={[T.micro, { color: C.muted }]}>Pick the folder this card belongs to.</Text>
      )}

      <View style={{ gap: S.xs }}>
        {roots.length === 0 ? (
          <Text style={[T.small, { color: C.faint }]}>No folders in {subject} yet.</Text>
        ) : (
          roots.map((f) =>
            topOnly ? (
              <Row
                key={f.id}
                onPress={() => onChange(f.id)}
                accessibilityLabel={f.name}
                style={{
                  backgroundColor: value === f.id ? tint(subjectColor(subject, C.mode), 0.14) : C.surface,
                  borderColor: value === f.id ? subjectColor(subject, C.mode) : C.border,
                }}
              >
                <Text style={[T.h2, { fontSize: 15, flex: 1 }]}>{f.name}</Text>
                <Text style={T.micro}>{descendantIds(state, f.id).length - 1} subtopics</Text>
              </Row>
            ) : (
              <FolderBranch
                key={f.id}
                state={state}
                folderId={f.id}
                depth={0}
                selectedId={value}
                onSelect={onChange}
                now={now}
              />
            ),
          )
        )}
      </View>
    </View>
  );
}
