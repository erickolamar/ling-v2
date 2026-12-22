import { useEffect, useMemo, useRef, useState } from 'react';
import { TimeInput } from '@/components/kit/DateTimeInput';
import { usesStandardPath } from '@/utils/lingActions';
import { useExecutionParams, useIsEmbeddedExecution } from '@/utils/embeddedExecution';
import { subscribeFusion } from '@/utils/fusionClock';
import { Alert, KeyboardAvoidingView, Modal, Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
import { Ionicons } from '@expo/vector-icons';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useRouter } from 'expo-router';

import { ExecutionProofPicker } from '@/components/ExecutionProofPicker';
import { ScreenContainer } from '@/components/ScreenContainer';
import { useLingClock } from '@/hooks/useLingClock';
import { useAuth } from '@/providers/AuthProvider';
import { saveExecution, subscribeExecutionsForTask, subscribeTaskById } from '@/services/tasksService';
import { uploadExecutionProofImage } from '@/services/taskAssetService';
import { activePalette as p } from '@/utils/activePalette';
import { dateToKey, formatDuration, formatHumanDate } from '@/utils/date';
import { clockOnDay, correctInterval, formatClockMs } from '@/utils/intervalTimes';
import type { Execution, Task } from '@/utils/types';

import { cardLook } from '@/components/kit/elevation';
const AGO_MINUTES = [5, 10, 15, 30];

export default function IntervalExecutionScreen() {
  const router = useRouter();
  const { taskId } = useExecutionParams<{ taskId: string }>();
  const { user } = useAuth();
  const [task, setTask] = useState<Task | null>(null);
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [noteOpen, setNoteOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [finishOpen, setFinishOpen] = useState(false);
  const [earlyOpen, setEarlyOpen] = useState(false);
  const [startText, setStartText] = useState('');
  const [endText, setEndText] = useState('');
  const [earlyText, setEarlyText] = useState('');
  const [proofUri, setProofUri] = useState<string | null>(null);
  const locked = useRef(false);
  const clock = useLingClock(user?.uid && taskId ? 'ling-interval-' + user.uid + '-' + taskId : undefined);

  useEffect(() => {
    if (!taskId) return;
    return subscribeTaskById(taskId, (data) => {
      setTask(data ?? null);
      if (!data) setError('Ling introuvable.');
    }, (failure) => setError(failure.message));
  }, [taskId]);
  useEffect(() => {
    if (!taskId) return undefined;
    return subscribeExecutionsForTask(taskId, setExecutions, () => undefined);
  }, [taskId]);

  const open = clock.session != null && clock.session.finishedAt == null;
  useEffect(() => {
    if (!clock.running) return undefined;
    activateKeepAwakeAsync('ling-interval').catch(() => undefined);
    return () => { deactivateKeepAwake('ling-interval').catch(() => undefined); };
  }, [clock.running]);

  const todayMinutes = useMemo(() => {
    const today = dateToKey(new Date());
    return Math.round(executions.filter((item) => item.date === today).reduce((total, item) => total + (Number(item.value) || 0), 0));
  }, [executions]);

  const embedded = useIsEmbeddedExecution();
  const standard = !!task && !embedded && usesStandardPath(task);

  function openFinish() {
    const session = clock.session;
    if (!session) return;
    const ended = session.finishedAt ?? Date.now();
    setStartText(formatClockMs(session.startedAt));
    setEndText(formatClockMs(ended));
    setFinishOpen(true);
  }

  async function closeInterval(silent = false) {
    if (!task || task.valueConfig.intervalMode !== 'time' || !clock.ready || locked.current) return;
    locked.current = true;
    setSaving(true);
    try {
      const session = clock.finish();
      if (!session || session.finishedAt == null) return;
      let figures = {
        start: session.startedAt,
        end: session.finishedAt,
        durationSeconds: Math.round(session.accumulatedMs / 1000),
        pauseSeconds: 0,
      };
      figures.pauseSeconds = Math.max(0, Math.round((session.finishedAt - session.startedAt) / 1000) - figures.durationSeconds);
      if (!silent) {
        const corrected = correctInterval({ startedAt: session.startedAt, finishedAt: session.finishedAt, accumulatedMs: session.accumulatedMs }, startText, endText);
        if (!corrected) {
          Alert.alert('Heures invalides', 'Vérifiez le début et la fin (format 14:05).');
          return;
        }
        figures = corrected;
      }
      let proofImageUri: string | undefined;
      if (proofUri) proofImageUri = proofUri.startsWith('http') ? proofUri : await uploadExecutionProofImage(task.id, proofUri);
      const saved = await saveExecution(task.id, {
        date: dateToKey(new Date(figures.end)),
        trackingType: 'simple',
        status: 'done',
        durationSeconds: figures.durationSeconds,
        actualStartAt: new Date(figures.start).toISOString(),
        actualEndAt: new Date(figures.end).toISOString(),
        pauseSeconds: figures.pauseSeconds,
        value: figures.durationSeconds / 60,
        simpleValue: figures.durationSeconds / 60,
        note: note.trim() || undefined,
        ...(proofImageUri ? { proofImageUri } : {}),
      }, { executionId: session.id });
      await clock.clear().catch(() => undefined);
      setFinishOpen(false);
      if (!silent) router.replace({ pathname: '/reportDetail', params: { taskId: task.id, executionId: saved.id, ...(standard ? { saved: '1' } : {}) } });
    } catch (failure) {
      Alert.alert('Clôture impossible', failure instanceof Error ? failure.message : 'Réessayez.');
    } finally {
      locked.current = false;
      setSaving(false);
    }
  }

  function startEarlier(startMs: number | null) {
    if (startMs == null) {
      Alert.alert('Heure invalide', 'Saisissez une heure comme 14:02.');
      return;
    }
    clock.startAt(startMs);
    setEarlyOpen(false);
    setEarlyText('');
  }

  const { width: winW } = useWindowDimensions();
  const fusion = useRef({ ready: false, started: false, toggle: () => undefined as void, close: closeInterval });
  fusion.current = { ready: clock.ready, started: open, toggle: clock.toggle, close: closeInterval };
  useEffect(() => {
    if (!embedded) return undefined;
    return subscribeFusion((command) => {
      const f = fusion.current;
      if (command === 'start' && f.ready && !f.started) f.toggle();
      if (command === 'stop' && f.started) void f.close(true);
    });
  }, [embedded]);

  const allowed = !!task && task.valueConfig.intervalMode === 'time' && !!user &&
    (task.ownerId === user.uid || task.sharedWithWriteEmails?.includes(user.email?.toLowerCase() ?? ''));
  const target = Number(task?.targetValue) || 0;
  const zoom = !!clock.session && clock.running;
  const stateLabel = clock.session ? (clock.session.finishedAt ? 'Clôture à confirmer' : clock.running ? 'En cours' : 'En pause') : 'Prêt';
  const preview = clock.session ? correctInterval({
    startedAt: clock.session.startedAt, finishedAt: clock.session.finishedAt ?? Date.now(), accumulatedMs: clock.seconds * 1000,
  }, startText || formatClockMs(clock.session.startedAt), endText || formatClockMs(Date.now())) : null;

  return (
    <ScreenContainer includeTopInset>
      <View style={[styles.content, zoom && { flex: 1 }]}>
        <View style={styles.head}>
          {embedded ? null : (
            <Pressable accessibilityRole="button" accessibilityLabel="Retour" hitSlop={10} onPress={() => router.back()} style={styles.back}>
              <Ionicons name="chevron-back" size={24} color={p.text} />
            </Pressable>
          )}
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text accessibilityRole="header" numberOfLines={1} style={styles.title}>{task?.title ?? 'Début et fin'}</Text>
            <Text style={styles.sub}>Début et fin{target > 0 ? ` · Objectif ${target} min` : ''}</Text>
          </View>
        </View>

        <View style={[styles.card, zoom && { flex: 1, justifyContent: 'center' }]}>
          <Text style={[styles.state, stateLabel === 'En pause' && { color: p.warning }]}>{stateLabel}</Text>
          <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.value, zoom && { fontSize: Math.round(Math.min(winW - 48, 360) * 0.26) }]}>{clock.session ? formatDuration(clock.seconds) : '00:00:00'}</Text>
          {clock.session ? <Text style={styles.label}>Début · {formatClockMs(clock.session.startedAt)}</Text> : null}
        </View>

        {zoom ? null : <View style={styles.kpis}>
          {target > 0 ? <View style={styles.kpi}><Text style={styles.kpiLabel}>Objectif</Text><Text style={styles.kpiValue}>{target} min</Text></View> : null}
          <View style={styles.kpi}><Text style={styles.kpiLabel}>Aujourd’hui</Text><Text style={styles.kpiValue}>{todayMinutes} min</Text></View>
        </View>}

        {error || clock.error ? <Text accessibilityRole="alert" style={styles.label}>{error || clock.error}</Text> : null}

        {!clock.session ? (
          <>
            <Pressable accessibilityRole="button" disabled={!allowed || !clock.ready} onPress={() => setEarlyOpen(true)} style={styles.linkWrap}>
              <Text style={styles.link}>J’ai déjà commencé…</Text>
            </Pressable>
            <Pressable accessibilityRole="button" disabled={!allowed || !clock.ready} onPress={clock.toggle} style={[styles.primary, (!allowed || !clock.ready) && styles.disabled]}>
              <Text style={styles.primaryText}>▶ Enregistrer le début</Text>
            </Pressable>
          </>
        ) : (
          <View style={styles.pair}>
            {open ? (
              <Pressable accessibilityRole="button" disabled={!allowed || !clock.ready || saving} onPress={clock.toggle} style={styles.secondary}>
                <Text style={styles.secondaryText}>{clock.running ? 'Pause' : 'Reprendre'}</Text>
              </Pressable>
            ) : null}
            <Pressable accessibilityRole="button" disabled={!allowed || !clock.ready || saving} onPress={openFinish} style={[styles.primary, { flex: 1 }]}>
              <Text style={styles.primaryText}>■ Terminer</Text>
            </Pressable>
          </View>
        )}
      </View>

      <Modal animationType="slide" transparent visible={finishOpen} onRequestClose={() => setFinishOpen(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <View style={styles.overlay}>
            <Pressable style={{ flex: 1 }} onPress={() => setFinishOpen(false)} />
            <View style={styles.sheet}>
              <Text style={styles.sheetTitle}>Terminer l’intervalle</Text>
              <View style={styles.pair}>
                <View style={[styles.field, { flex: 1 }]}>
                  <Text style={styles.kpiLabel}>Début</Text>
                  <TimeInput accessibilityLabel="Heure de début" value={startText} onChangeText={setStartText} style={styles.fieldInput} />
                </View>
                <View style={[styles.field, { flex: 1 }]}>
                  <Text style={styles.kpiLabel}>Fin</Text>
                  <TimeInput accessibilityLabel="Heure de fin" value={endText} onChangeText={setEndText} style={styles.fieldInput} />
                </View>
              </View>
              <View style={styles.kpis}>
                <View style={styles.kpi}><Text style={styles.kpiLabel}>Durée</Text><Text style={styles.kpiValue}>{preview ? Math.round(preview.durationSeconds / 60) + ' min' : '—'}</Text></View>
                <View style={styles.kpi}><Text style={styles.kpiLabel}>Pause</Text><Text style={styles.kpiValue}>{preview ? Math.round(preview.pauseSeconds / 60) + ' min' : '—'}</Text></View>
                {target > 0 && preview ? <View style={styles.kpi}><Text style={styles.kpiLabel}>Objectif</Text><Text style={styles.kpiValue}>{preview.durationSeconds / 60 >= target ? '✓ atteint' : 'reste ' + Math.ceil(target - preview.durationSeconds / 60) + ' min'}</Text></View> : null}
              </View>
              <View style={styles.chips}>
                <View style={styles.chip}><Ionicons name="calendar-outline" size={15} color={p.primary} /><Text style={styles.chipText}>{formatHumanDate(dateToKey(new Date(clock.session?.finishedAt ?? Date.now())))}</Text></View>
                {standard ? null : <><ExecutionProofPicker value={proofUri} onChange={setProofUri} disabled={saving} collapsed />
                <Pressable accessibilityRole="button" onPress={() => setNoteOpen((v) => !v)} style={styles.chip}>
                  <Ionicons name="create-outline" size={15} color={p.primary} /><Text style={styles.chipText}>Observation</Text>
                </Pressable></>}
              </View>
              {noteOpen ? <TextInput accessibilityLabel="Observation" value={note} onChangeText={setNote} multiline placeholder="Ajouter une observation…" placeholderTextColor={p.textMuted} style={styles.input} /> : null}
              <Pressable accessibilityRole="button" disabled={saving || !preview} onPress={() => void closeInterval()} style={[styles.primary, (saving || !preview) && styles.disabled]}>
                <Text style={styles.primaryText}>{saving ? 'Enregistrement…' : 'Enregistrer'}</Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal animationType="slide" transparent visible={earlyOpen} onRequestClose={() => setEarlyOpen(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <View style={styles.overlay}>
            <Pressable style={{ flex: 1 }} onPress={() => setEarlyOpen(false)} />
            <View style={styles.sheet}>
              <Text style={styles.sheetTitle}>J’ai commencé plus tôt</Text>
              <View style={styles.chips}>
                {AGO_MINUTES.map((minutes) => (
                  <Pressable key={minutes} accessibilityRole="button" onPress={() => startEarlier(Date.now() - minutes * 60000)} style={styles.chip}>
                    <Text style={styles.chipText}>Il y a {minutes} min</Text>
                  </Pressable>
                ))}
              </View>
              <View style={styles.field}>
                <Text style={styles.kpiLabel}>Ou une heure précise</Text>
                <TimeInput accessibilityLabel="Heure de début passée" value={earlyText} onChangeText={setEarlyText} style={styles.fieldInput} />
              </View>
              <Text style={styles.label}>L’horloge démarre avec cette heure de début.</Text>
              <Pressable accessibilityRole="button" onPress={() => startEarlier(clockOnDay(earlyText, Date.now()))} style={styles.primary}>
                <Text style={styles.primaryText}>Démarrer{earlyText ? ' à ' + earlyText : ''}</Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { gap: 12, paddingTop: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  back: { padding: 4 },
  title: { color: p.text, fontSize: 24, fontWeight: '800' },
  sub: { color: p.textSecondary, fontSize: 13 },
  card: { padding: 18, gap: 5, borderRadius: 20, backgroundColor: p.surfaceSecondary, borderWidth: 1, borderColor: p.border, alignItems: 'center' },
  state: { color: p.success, fontSize: 13, fontWeight: '800' },
  value: { color: p.text, fontSize: 46, fontWeight: '800', fontVariant: ['tabular-nums'] },
  label: { color: p.textSecondary, fontSize: 14 },
  kpis: { flexDirection: 'row', gap: 8 },
  kpi: { flex: 1, borderWidth: 1, borderColor: p.border, backgroundColor: p.surface, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 8, ...cardLook(1) },
  kpiLabel: { color: p.textSecondary, fontSize: 12 },
  kpiValue: { color: p.text, fontSize: 16, fontWeight: '800' },
  linkWrap: { alignSelf: 'center', padding: 6 },
  link: { color: p.primary, fontSize: 14, fontWeight: '800' },
  pair: { flexDirection: 'row', gap: 10 },
  primary: { minHeight: 52, borderRadius: 14, backgroundColor: p.primary, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  primaryText: { color: p.onAccent, fontSize: 16, fontWeight: '800' },
  secondary: { minHeight: 52, minWidth: 120, borderRadius: 14, borderWidth: 1, borderColor: p.border, backgroundColor: p.surface, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  secondaryText: { color: p.text, fontSize: 16, fontWeight: '800' },
  disabled: { opacity: 0.45 },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: p.background, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 18, gap: 12 },
  sheetTitle: { color: p.text, fontSize: 18, fontWeight: '800' },
  field: { borderWidth: 1, borderColor: p.border, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: p.surface },
  fieldInput: { color: p.text, fontSize: 18, fontWeight: '800', paddingVertical: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderColor: p.border, borderRadius: 999, paddingHorizontal: 13, paddingVertical: 8 },
  chipText: { color: p.text, fontSize: 13, fontWeight: '700' },
  input: { color: p.text, fontSize: 20, minHeight: 70, padding: 10, borderRadius: 10, borderWidth: 1, borderColor: p.border, fontWeight: '700', },
});
