import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import * as haptics from '@/data/haptics';
import { retrievability } from '@/data/scheduler';
import { breadcrumb } from '@/data/stats';
import { useStore } from '@/data/store';
import { dueLabel, plural } from '@/lib/format';
import { goBack } from '@/lib/nav';
import { S, subjectColor, usePalette, useTypography } from '@/theme';
import { Btn, Empty, Field, IconBtn, Loading, Notice, Panel, Pill, Screen, useNow } from '@/ui/kit';

export default function CardScreen() {
  const router = useRouter();
  const C = usePalette();
  const T = useTypography();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, ready, dispatch } = useStore();
  const now = useNow();
  const card = id ? state.cards[id] : undefined;

  const [q, setQ] = useState(card?.q ?? '');
  const [a, setA] = useState(card?.a ?? '');
  const [note, setNote] = useState(card?.note ?? '');
  const [tag, setTag] = useState(card?.tag ?? '');
  const [hook, setHook] = useState(card ? (state.hooks[card.id] ?? '') : '');
  const [hydratedId, setHydratedId] = useState<string | null>(card?.id ?? null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Sync form fields when storage hydrates or route id changes
  useEffect(() => {
    if (card && card.id !== hydratedId) {
      setQ(card.q);
      setA(card.a);
      setNote(card.note ?? '');
      setTag(card.tag ?? '');
      setHook(state.hooks[card.id] ?? '');
      setHydratedId(card.id);
      setSaved(false);
      setError(null);
    }
  }, [card, hydratedId, state.hooks]);

  if (!ready) {
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  }

  if (!card) {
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
            title="Card not found"
            body="It may have been deleted. Return to the library to continue."
            action={<Btn label="Open library" onPress={() => router.replace('/folders')} full />}
          />
        </View>
      </Screen>
    );
  }

  const folder = state.folders[card.folderId];
  const backTo = folder ? (`/folder/${folder.id}` as const) : ('/folders' as const);
  const color = folder ? subjectColor(folder.subject, C.mode) : C.accent;
  const srs = state.srs[card.id];
  const missing = !a.trim();

  function onSave() {
    if (!q.trim()) {
      setError('The question cannot be empty.');
      haptics.warn();
      return;
    }
    const patch = { q: q.trim(), a: a.trim(), note: note.trim(), tag: tag.trim() };
    // An edited card stops receiving pack updates, so a hook on its own must not count as an edit.
    const edited =
      patch.q !== card!.q || patch.a !== card!.a || patch.note !== (card!.note ?? '') || patch.tag !== (card!.tag ?? '');
    if (edited) dispatch({ type: 'updateCard', id: card!.id, patch: { ...patch, needsAnswer: !patch.a } });
    if (hook.trim() !== (state.hooks[card!.id] ?? '')) dispatch({ type: 'setHook', cardId: card!.id, text: hook });
    setError(null);
    setSaved(true);
    haptics.success();
  }

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: S.sm }}>
        <Btn
          label="Back"
          icon="chevron-back"
          variant="quiet"
          small
          onPress={() => goBack(router, backTo)}
          style={{ paddingHorizontal: 0 }}
        />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.xs }}>
          <Pill label={folder ? folder.subject : 'Unsorted'} color={color} />
          <IconBtn
            icon={card.starred ? 'star' : 'star-outline'}
            label={card.starred ? 'Remove star' : 'Star card'}
            color={C.star}
            active={!!card.starred}
            size={36}
            onPress={() => {
              haptics.tick();
              dispatch({ type: 'toggleStar', cardId: card.id });
            }}
          />
        </View>
      </View>

      <Text style={[T.eyebrow, { marginTop: S.sm }]}>Card editor</Text>
      <Text numberOfLines={2} style={[T.h1, { marginTop: 2 }]}>
        {folder?.name ?? 'Unsorted'}
      </Text>
      <Text style={[T.micro, { color: C.muted, marginTop: 2 }]}>{breadcrumb(state, card.folderId)}</Text>

      <View style={{ flexDirection: 'row', gap: S.xs, marginTop: S.md, flexWrap: 'wrap' }}>
        <Pill label={card.source === 'pack' ? 'deck pack' : 'custom / edited'} color={C.muted} />
        {srs ? (
          <Pill label={`${Math.round(retrievability(srs, now) * 100)}% likely to recall`} color={C.accent} />
        ) : (
          <Pill label="new" color={C.muted} />
        )}
        {srs ? <Pill label={srs.due <= now ? 'due now' : dueLabel(srs.due, now)} color={srs.due <= now ? C.accent : C.muted} /> : null}
        {srs && srs.lapses > 0 ? <Pill label={plural(srs.lapses, 'miss', 'misses')} color={C.danger} /> : null}
      </View>

      {missing ? (
        <View style={{ marginTop: S.md }}>
          <Notice tone="info" text="This archived card has no answer saved. Fill it in below so it can be graded." />
        </View>
      ) : null}

      <View style={{ marginTop: S.lg, gap: S.md }}>
        <Field label="Question" value={q} onChangeText={setQ} multiline placeholder="The prompt on the card face" />
        <Field
          label="Answer"
          value={a}
          onChangeText={setA}
          multiline
          placeholder="Flip side — the fact, figure or argument"
          inputStyle={{ minHeight: 120 }}
        />
        <Field label="Note (optional)" value={note} onChangeText={setNote} multiline placeholder="Caveat, reference, mnemonic" />
        <Field
          label="Memory hook (optional)"
          value={hook}
          onChangeText={setHook}
          multiline
          placeholder="An acronym, an image, a link to something you know"
          hint="Shown as a hint while you study."
        />
        <Field label="Tag (optional)" value={tag} onChangeText={setTag} placeholder="Prelims · Topic" />
        {error ? <Notice tone="error" text={error} /> : null}
        {saved ? <Notice tone="success" text="Saved. Syncing will keep your version." /> : null}
        <View style={{ flexDirection: 'row', gap: S.sm }}>
          <Btn label="Save changes" icon="checkmark" onPress={onSave} grow />
          <Btn label="Close" variant="secondary" onPress={() => goBack(router, backTo)} grow />
        </View>
      </View>

      <View style={{ marginTop: S.xl, gap: S.sm }}>
        <Panel style={{ gap: S.sm }}>
          <Text style={[T.h2, { fontSize: 15 }]}>Scheduling</Text>
          <Text style={T.small}>
            {srs
              ? `${plural(srs.reps, 'review')}. Next one ${srs.due <= now ? 'is due now' : dueLabel(srs.due, now)}. Left alone, recall drops to 90% ${srs.s < 1 ? 'within a day' : `after ${plural(Math.round(srs.s), 'day')}`}. Difficulty ${srs.d.toFixed(1)} of 10.`
              : 'Not studied yet.'}
          </Text>
          <Btn
            label="Study this folder"
            icon="play-outline"
            variant="secondary"
            small
            onPress={() => router.push({ pathname: '/study', params: { folder: card.folderId, pool: 'all' } })}
          />
        </Panel>
      </View>

      <View style={{ marginTop: S.xl, gap: S.sm }}>
        {confirmDelete ? (
          <Panel style={{ gap: S.sm }}>
            <Text style={T.h2}>Delete this card?</Text>
            <Text style={T.small}>Removes the question, answer, and review history permanently.</Text>
            <View style={{ flexDirection: 'row', gap: S.sm }}>
              <Btn
                label="Yes, delete"
                variant="danger"
                onPress={() => {
                  dispatch({ type: 'deleteCard', id: card.id });
                  haptics.warn();
                  goBack(router, backTo);
                }}
                grow
              />
              <Btn label="Keep it" variant="secondary" onPress={() => setConfirmDelete(false)} grow />
            </View>
          </Panel>
        ) : (
          <Btn label="Delete card" icon="trash-outline" variant="danger" onPress={() => setConfirmDelete(true)} full />
        )}
      </View>
    </Screen>
  );
}
