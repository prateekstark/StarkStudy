import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Text, View } from 'react-native';

import { openBackup, saveBackup } from '@/data/backup';
import { effectiveNewPerDay, NEXT_CYCLE, pace } from '@/data/coach';
import * as haptics from '@/data/haptics';
import { examTime, todayKey } from '@/data/scheduler';
import { openAccessSettings, supported, useDndAllowed } from '@/data/noNonsense';
import { exportState, importState, useStore } from '@/data/store';
import { DEFAULT_SYNC_URL } from '@/data/sync';
import { dateLabel, plural, relativeTime } from '@/lib/format';
import { goBack } from '@/lib/nav';
import { S, usePalette, useTypography } from '@/theme';
import type { StudyState } from '@/types';
import { Btn, Choices, Field, Loading, Notice, Panel, Screen, Toggle, TopBar, useNow } from '@/ui/kit';

type Message = { tone: 'success' | 'error'; text: string };

export default function SettingsScreen() {
  const router = useRouter();
  const C = usePalette();
  const T = useTypography();
  const { state, ready, dispatch, sync, syncNow } = useStore();
  const now = useNow();
  const dndAllowed = useDndAllowed();
  const { settings } = state;
  const [prelims, setPrelims] = useState<string | null>(null);
  const [mains, setMains] = useState<string | null>(null);
  const [message, setMessage] = useState<Message | null>(null);
  const [pending, setPending] = useState<StudyState | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const p = useMemo(() => pace(state, now), [state, now]);
  const daily = useMemo(() => effectiveNewPerDay(state, now), [state, now]);

  if (!ready) {
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  }

  const prelimsText = prelims ?? settings.exams.prelims ?? '';
  const mainsText = mains ?? settings.exams.mains ?? '';
  const bad = (v: string) => (v.trim() && !examTime(v.trim()) ? 'Use year-month-day, like 2027-05-23.' : undefined);
  const dirty =
    prelimsText.trim() !== (settings.exams.prelims ?? '') || mainsText.trim() !== (settings.exams.mains ?? '');

  const saveExams = (exams: { prelims?: string; mains?: string }) => {
    dispatch({ type: 'setExams', exams });
    setPrelims(null);
    setMains(null);
    haptics.success();
  };

  const backup = async () => {
    try {
      await saveBackup(`starkstudy-${todayKey()}.json`, exportState(state));
      setMessage({ tone: 'success', text: 'Backup saved.' });
    } catch {
      setMessage({ tone: 'error', text: 'No backup was saved. Choose a folder this app may write to and try again.' });
    }
  };

  const restore = async () => {
    try {
      const text = await openBackup();
      if (text === null) return;
      setPending(importState(text));
      setMessage(null);
    } catch (err) {
      setMessage({ tone: 'error', text: err instanceof Error ? err.message : 'That file could not be read.' });
    }
  };

  return (
    <Screen>
      <TopBar onBack={() => goBack(router)} />
      <Text accessibilityRole="header" style={[T.display, { marginTop: S.sm }]}>
        Settings
      </Text>

      {supported ? (
        <Section title="No-nonsense mode">
          <Toggle
            label="Block everything while I study"
            hint="Full screen, with no calls, messages, notifications or alarms while StarkStudy is open. This includes emergencies and family. Everything comes back when you leave the app."
            value={settings.noNonsense}
            onChange={(noNonsense) => {
              dispatch({ type: 'setSetting', patch: { noNonsense } });
              if (noNonsense && !dndAllowed) openAccessSettings();
            }}
          />
          {settings.noNonsense && !dndAllowed ? (
            <Notice
              tone="error"
              text="Calls and notifications still get through. Allow Do Not Disturb access for StarkStudy."
              action={<Btn label="Allow" small onPress={openAccessSettings} />}
            />
          ) : null}
        </Section>
      ) : null}

      <Section title="Exam dates">
        <Text style={T.small}>
          No card is scheduled past the next exam. Every card you know comes back in the two weeks before it.
        </Text>
        <View style={{ flexDirection: 'row', gap: S.sm }}>
          <Field
            label="Prelims"
            placeholder="2027-05-23"
            value={prelimsText}
            onChangeText={setPrelims}
            error={bad(prelimsText)}
            style={{ flex: 1 }}
            autoCorrect={false}
          />
          <Field
            label="Mains"
            placeholder="2027-08-20"
            value={mainsText}
            onChangeText={setMains}
            error={bad(mainsText)}
            style={{ flex: 1 }}
            autoCorrect={false}
          />
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
          <Btn
            label="Save dates"
            small
            disabled={!dirty || !!bad(prelimsText) || !!bad(mainsText)}
            onPress={() =>
              saveExams({ prelims: prelimsText.trim() || undefined, mains: mainsText.trim() || undefined })
            }
          />
          <Btn
            label={`Use ${NEXT_CYCLE.label}`}
            small
            variant="secondary"
            onPress={() => saveExams({ prelims: NEXT_CYCLE.prelims, mains: NEXT_CYCLE.mains })}
          />
        </View>
      </Section>

      <Section title="New cards a day">
        <Toggle
          label="Set the pace from my exam date"
          hint={
            p
              ? `${plural(p.unseen, 'card')} unseen. Finishing a month early takes ${p.needed} a day.`
              : 'Add an exam date first.'
          }
          value={settings.autoPace && !!p}
          disabled={!p}
          onChange={(autoPace) => dispatch({ type: 'setSetting', patch: { autoPace } })}
        />
        {settings.autoPace && p ? (
          <Text style={T.body}>Today’s share: {daily} new cards.</Text>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
            <Btn
              label="−5"
              variant="secondary"
              onPress={() => dispatch({ type: 'setNewPerDay', value: settings.newPerDay - 5 })}
            />
            <Text style={[T.h1, { flex: 1, textAlign: 'center' }]}>{settings.newPerDay}</Text>
            <Btn
              label="+5"
              variant="secondary"
              onPress={() => dispatch({ type: 'setNewPerDay', value: settings.newPerDay + 5 })}
            />
          </View>
        )}
      </Section>

      {settings.focus.some((id) => state.folders[id]) ? (
        <Section title="Focus folders">
          <Text style={T.small}>New cards come from these first.</Text>
          {settings.focus
            .filter((id) => state.folders[id])
            .map((id) => (
              <View key={id} style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
                <Text style={[T.body, { flex: 1 }]}>{state.folders[id].name}</Text>
                <Btn
                  label="Remove"
                  small
                  variant="ghost"
                  onPress={() => dispatch({ type: 'toggleFocus', folderId: id })}
                />
              </View>
            ))}
        </Section>
      ) : null}

      <Section title="Memory target">
        <Text style={T.small}>
          How likely you should be to recall a card when it comes back. Higher means safer and many more reviews.
        </Text>
        <Choices
          label="Memory target"
          value={Math.round(settings.retention * 100)}
          options={[85, 90, 93, 95].map((n) => ({ value: n, label: n === 90 ? '90% (balanced)' : `${n}%` }))}
          onChange={(n) => dispatch({ type: 'setSetting', patch: { retention: n / 100 } })}
        />
        <Text style={T.small}>Applies from each card’s next review.</Text>
      </Section>

      <Section title="While studying">
        <Toggle
          label="Ask how sure I am"
          hint="One tap before each answer. It shows whether your confidence can be trusted, which decides what to attempt in Prelims."
          value={settings.confidence}
          onChange={(confidence) => dispatch({ type: 'setSetting', patch: { confidence } })}
        />
        <View style={{ gap: S.sm }}>
          <Text style={[T.body, { fontWeight: '600' }]}>Appearance</Text>
          <Choices
            label="Appearance"
            value={settings.theme}
            options={[
              { value: 'dark' as const, label: 'Slate' },
              { value: 'light' as const, label: 'Paper' },
            ]}
            onChange={(theme) => dispatch({ type: 'setTheme', theme })}
          />
        </View>
      </Section>

      <Section title="Backup">
        <Text style={T.small}>
          Your progress lives only on this device. Save a file now and then, and before you change phones.
        </Text>
        {message ? <Notice tone={message.tone} text={message.text} /> : null}
        {pending ? (
          <View style={{ gap: S.sm }}>
            <Text style={T.body}>
              This backup has {plural(Object.keys(pending.srs).length, 'studied card')} out of{' '}
              {Object.keys(pending.cards).length.toLocaleString()}. Restoring it replaces everything here, including{' '}
              {plural(Object.keys(state.srs).length, 'studied card')}.
            </Text>
            <View style={{ flexDirection: 'row', gap: S.sm }}>
              <Btn
                label="Replace my progress"
                small
                variant="danger"
                onPress={() => {
                  dispatch({ type: 'hydrate', state: pending });
                  setPending(null);
                  setMessage({ tone: 'success', text: 'Backup restored.' });
                }}
              />
              <Btn label="Cancel" small variant="secondary" onPress={() => setPending(null)} />
            </View>
          </View>
        ) : (
          <View style={{ flexDirection: 'row', gap: S.sm }}>
            <Btn label="Save backup" small onPress={() => void backup()} />
            <Btn label="Restore backup" small variant="secondary" onPress={() => void restore()} />
          </View>
        )}
      </Section>

      <Section title="Study material">
        <Text style={T.small}>
          Pack v{state.packVersion},{' '}
          {state.lastSyncedAt ? `synced ${relativeTime(state.lastSyncedAt, now)}` : 'not synced yet'}. Syncing adds new
          cards and never touches your progress or your own cards.
        </Text>
        {sync.phase !== 'idle' && sync.message ? (
          <Notice
            tone={sync.phase === 'error' ? 'error' : sync.phase === 'syncing' ? 'info' : 'success'}
            text={sync.message}
          />
        ) : null}
        <View style={{ flexDirection: 'row', gap: S.sm }}>
          <Btn label="Sync now" small loading={sync.phase === 'syncing'} onPress={() => void syncNow()} />
          <Btn
            label={url === null ? 'Change source' : 'Hide source'}
            small
            variant="ghost"
            onPress={() => setUrl(url === null ? settings.syncUrl : null)}
          />
        </View>
        {url !== null ? (
          <View style={{ gap: S.sm }}>
            <Field
              label="Pack address"
              value={url}
              onChangeText={setUrl}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder={DEFAULT_SYNC_URL}
            />
            <View style={{ flexDirection: 'row', gap: S.sm }}>
              <Btn
                label="Save source"
                small
                variant="secondary"
                onPress={() => {
                  dispatch({ type: 'setSyncUrl', url });
                  setUrl(null);
                }}
              />
              <Btn label="Use default" small variant="ghost" onPress={() => setUrl(DEFAULT_SYNC_URL)} />
            </View>
          </View>
        ) : null}
      </Section>

      <Section title="Start over">
        {confirmReset ? (
          <View style={{ gap: S.sm }}>
            <Text style={T.body}>
              This erases every schedule, streak, sprint and written-answer score
              {state.srs && Object.keys(state.srs).length
                ? ` for ${plural(Object.keys(state.srs).length, 'card')}`
                : ''}
              . Your cards, folders and memory hooks stay. It cannot be undone without a backup.
            </Text>
            <View style={{ flexDirection: 'row', gap: S.sm }}>
              <Btn
                label="Erase my progress"
                small
                variant="danger"
                onPress={() => {
                  dispatch({ type: 'resetProgress' });
                  setConfirmReset(false);
                }}
              />
              <Btn label="Cancel" small variant="secondary" onPress={() => setConfirmReset(false)} />
            </View>
          </View>
        ) : (
          <Btn
            label="Erase my progress…"
            small
            variant="ghost"
            style={{ alignSelf: 'flex-start' }}
            onPress={() => setConfirmReset(true)}
          />
        )}
      </Section>
      {settings.exams.prelims && examTime(settings.exams.prelims) ? (
        <Text style={[T.micro, { marginTop: S.lg, color: C.faint }]}>
          Prelims set for {dateLabel(examTime(settings.exams.prelims) as number)}. Check upsc.gov.in for changes.
        </Text>
      ) : null}
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const T = useTypography();
  return (
    <View style={{ marginTop: S.xl, gap: S.sm }}>
      <Text accessibilityRole="header" style={T.h2}>
        {title}
      </Text>
      <Panel style={{ gap: S.md }}>{children}</Panel>
    </View>
  );
}
