import { Ionicons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AlivePressable as Pressable } from '@/components/kit/Alive';
import { TimeInput } from '@/components/kit/DateTimeInput';
import { subscribeExecutionsForTask, subscribeTaskById, updateExecution, updateTaskFields } from '@/services/tasksService';
import { activePalette as p } from '@/utils/activePalette';
import { formatHumanDate } from '@/utils/date';
import { unitOfTask } from '@/utils/appreciation';
import { fmtMin } from '@/utils/chronoStats';
import { isInterval, quantityText, withUnit } from '@/utils/quantityFacts';
import { followDue, lastFollowReport, pendingForFollow, summarizeFollow } from '@/utils/followReport';
import { trackingLevelOf, useTrackingLevel } from '@/utils/trackingLevel';
import { getExecutionEffectiveValue, type Execution, type Task } from '@/utils/types';


/**
 * Rapport de suivi : consolide les rapports d'exécution enregistrés depuis le dernier suivi envoyé.
 * Il est envoyé, et exigible à l'heure définie par le suivi. Son contenu suit le niveau d'affichage.
 */
export default function LingFollowReportScreen() {
  const { taskId, flow } = useLocalSearchParams<{ taskId?: string; flow?: string }>();
  /** Dans le parcours (exécution → rapport → suivi), on revient au tableau de bord, qu'on envoie ou non. */
  const inFlow = flow === '1';
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { level: globalLevel } = useTrackingLevel();
  const [task, setTask] = useState<Task | null>(null);
  const [rows, setRows] = useState<Execution[]>([]);
  const [busy, setBusy] = useState(false);
  const [rules, setRules] = useState(false);

  useEffect(() => {
    if (!taskId) return undefined;
    const a = subscribeTaskById(taskId, (t) => setTask(t ?? null));
    const b = subscribeExecutionsForTask(taskId, setRows);
    return () => { a(); b(); };
  }, [taskId]);

  const pending = useMemo(() => pendingForFollow(rows), [rows]);
  const last = useMemo(() => lastFollowReport(rows), [rows]);
  const sum = useMemo(() => summarizeFollow(pending, last), [pending, last]);
  const lvl = trackingLevelOf(task, globalLevel);
  const due = task ? followDue(task, pending.length) : false;
  const dueTime = task?.reporting?.dueTime;
  /* Chaque valeur avec l'unité de son type : 25 min, 3 paliers, 18 500 FCFA. */
  const show = (n: number) => (!task ? '' : task.trackingType === 'chronometer' || isInterval(task) ? fmtMin(task.trackingType === 'chronometer' ? n / 60 : n) : task.trackingType === 'execution' ? quantityText(n) : withUnit(n, unitOfTask(task)));

  if (!task) return <View style={st.center}><ActivityIndicator color={p.primary} /></View>;

  const goDashboard = () => router.dismissTo({ pathname: '/LingDashboardScreen', params: { taskId: task.id, page: 'dashboard' } } as never);

  const send = async () => {
    if (!pending.length || busy) return;
    setBusy(true);
    try {
      const lastExec = pending[pending.length - 1];
      for (const e of pending) if (e.id !== lastExec.id) await updateExecution(task.id, e.id, { reportStatus: 'sent' });
      const cumul = rows.filter((e) => e.status === 'done' && `${e.date}${e.createdAt ?? ''}` <= `${lastExec.date}${lastExec.createdAt ?? ''}`)
        .reduce((s, e) => s + getExecutionEffectiveValue(e), 0);
      await updateExecution(task.id, lastExec.id, {
        reportStatus: 'sent',
        reportKind: 'reporting',
        reportCovers: pending.map((e) => e.id),
        reportSnapshot: { at: new Date().toISOString().slice(0, 10), total: cumul, lines: [] },
      });
      if (inFlow) { goDashboard(); return; }
      Alert.alert('Rapport de suivi envoyé', `${pending.length} rapport${pending.length > 1 ? 's' : ''} d’exécution consolidé${pending.length > 1 ? 's' : ''}.`);
    } catch (error) {
      Alert.alert('Envoi impossible', error instanceof Error ? error.message : 'Réessayez.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[st.root, { paddingTop: Math.max(insets.top, 8) }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={st.header}>
        <Pressable accessibilityLabel="Retour" onPress={() => (inFlow ? goDashboard() : router.back())} style={st.back}><Ionicons name="chevron-back" size={22} color={p.text} /></Pressable>
        <View style={{ flex: 1 }}>
          <Text style={st.title}>Rapport de suivi</Text>
          <Text numberOfLines={1} style={st.meta}>{task.title}</Text>
        </View>
        <Pressable accessibilityLabel="Réglages du suivi" onPress={() => setRules(true)} style={st.back}><Ionicons name="options-outline" size={20} color={p.text} /></Pressable>
      </View>
      <ScrollView contentContainerStyle={[st.content, { paddingBottom: insets.bottom + 110 }]} showsVerticalScrollIndicator={false}>
        <View style={st.hero}>
          <Text style={st.eyebrow}>{pending.length === 0 ? 'RIEN À CONSOLIDER' : due ? 'À ENVOYER MAINTENANT' : 'EXIGIBLE PLUS TARD'}</Text>
          <Text style={st.heroValue}>{sum.count}</Text>
          <Text style={st.heroLabel}>rapport{sum.count > 1 ? 's' : ''} d’exécution enregistré{sum.count > 1 ? 's' : ''}</Text>
          <Text style={st.heroHint}>{dueTime ? `Exigible à ${dueTime}.` : 'Aucune heure d’exigibilité définie.'}</Text>
        </View>

        {pending.length ? (
          <View style={st.grid}>
            {task.trackingType === 'rechute' ? null : <View style={st.tile}><Text style={st.hint}>Valeur ajoutée</Text><Text style={st.strong}>{show(sum.added)}</Text></View>}
            {lvl !== 'simple' ? <View style={st.tile}><Text style={st.hint}>Dernier suivi</Text><Text style={st.strong}>{sum.previousTotal == null ? '—' : show(sum.previousTotal)}</Text></View> : null}
            {lvl !== 'simple' ? <View style={st.tile}><Text style={st.hint}>Fois</Text><Text style={st.strong}>{sum.count}</Text></View> : null}
            {lvl !== 'simple' ? <View style={st.tile}><Text style={st.hint}>Période</Text><Text numberOfLines={1} style={st.strong}>{sum.firstDate === sum.lastDate ? formatHumanDate(sum.firstDate ?? '') : `${formatHumanDate(sum.firstDate ?? '')} → ${formatHumanDate(sum.lastDate ?? '')}`}</Text></View> : null}
          </View>
        ) : null}

        {lvl === 'complet' && sum.days.length ? (
          <View style={st.card}>
            <Text style={st.strong}>Quand et combien de fois</Text>
            {sum.days.map((d) => (
              <View key={d.date} style={st.line}>
                <View style={{ flex: 1 }}>
                  <Text style={st.text}>{formatHumanDate(d.date)}</Text>
                  <Text style={st.hint}>{d.count} fois{d.times.length ? ` · ${d.times.join(', ')}` : ''}</Text>
                </View>
                <Text style={st.strong}>{show(d.value)}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {last ? <Text style={st.hint}>Dernier rapport de suivi envoyé le {formatHumanDate(last.reportSnapshot?.at ?? last.date)}.</Text> : <Text style={st.hint}>Aucun rapport de suivi envoyé pour le moment.</Text>}
      </ScrollView>

      <View style={[st.bar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <Pressable disabled={!pending.length || busy} onPress={send} style={[st.send, (!pending.length || busy) && { opacity: 0.45 }]}>
          {busy ? <ActivityIndicator size="small" color={p.primaryText} /> : <Ionicons name="paper-plane-outline" size={17} color={p.primaryText} />}
          <Text style={st.sendText}>Envoyer le rapport de suivi</Text>
        </Pressable>
        {inFlow ? <Pressable accessibilityRole="button" disabled={busy} onPress={goDashboard} style={st.later}><Text style={st.laterText}>Plus tard</Text></Pressable> : null}
      </View>

      <RulesSheet visible={rules} task={task} onClose={() => setRules(false)} />
    </View>
  );
}

/** Réglages du rapport de suivi : heure d'exigibilité et ce que voit la supervision. */
function RulesSheet({ visible, task, onClose }: { visible: boolean; task: Task; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [time, setTime] = useState(task.reporting?.dueTime ?? '');
  const [sup, setSup] = useState<'afterReport' | 'live'>(task.reporting?.supervision ?? 'afterReport');
  useEffect(() => { if (visible) { setTime(task.reporting?.dueTime ?? ''); setSup(task.reporting?.supervision ?? 'afterReport'); } }, [visible, task]);
  const save = async () => {
    await updateTaskFields(task.id, { reporting: { ...task.reporting, dueTime: time.trim() || undefined, supervision: sup } } as never);
    onClose();
  };
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' }} onPress={onClose} />
        <View style={[st.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
          <View style={st.grip} />
          <Text style={st.title}>Réglages du suivi</Text>
          <Text style={st.hint}>Quand le rapport de suivi est dû</Text>
          <TimeInput value={time} onChangeText={setTime} accessibilityLabel="Heure d’exigibilité" style={st.time} />
          <Text style={st.hint}>Ce que voit la supervision</Text>
          <View style={st.grid}>
            {([
              ['afterReport', 'Après envoi', 'Données enregistrées ; le rapport de suivi après son envoi'],
              ['live', 'Temps réel', 'Données et rapports dès qu’ils existent (horloges déclenchées)'],
            ] as const).map(([id, label, hint]) => (
              <Pressable key={id} onPress={() => setSup(id)} style={[st.tile, sup === id && { borderColor: p.gold, borderWidth: 1.5 }]}>
                <Text style={st.strong}>{label}</Text>
                <Text style={st.hint}>{hint}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable onPress={save} style={st.send}><Text style={st.sendText}>Enregistrer</Text></Pressable>
        </View>
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  root: { backgroundColor: p.background, flex: 1 },
  center: { alignItems: 'center', backgroundColor: p.background, flex: 1, justifyContent: 'center' },
  header: { alignItems: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 10 },
  back: { alignItems: 'center', height: 42, justifyContent: 'center', width: 42 },
  title: { color: p.text, fontSize: 18, fontWeight: '800' },
  meta: { color: p.textSecondary, fontSize: 12, marginTop: 1 },
  content: { gap: 10, paddingHorizontal: 16, paddingTop: 6 },
  hero: { backgroundColor: p.primaryContainer, borderColor: p.border, borderRadius: 16, borderWidth: 1, padding: 14 },
  eyebrow: { color: p.primary, fontSize: 12, fontWeight: '800', letterSpacing: 1.4 },
  heroValue: { color: p.text, fontSize: 38, fontWeight: '900', marginTop: 2 },
  heroLabel: { color: p.textSecondary, fontSize: 13 },
  heroHint: { color: p.textMuted, fontSize: 12, marginTop: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { backgroundColor: p.surfaceSecondary, borderColor: 'transparent', borderRadius: 14, borderWidth: 1.5, flexBasis: '47%', flexGrow: 1, gap: 2, minHeight: 72, padding: 12 },
  card: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 14, borderWidth: 1, gap: 4, padding: 12 },
  line: { alignItems: 'center', borderTopColor: p.border, borderTopWidth: 1, flexDirection: 'row', minHeight: 48 },
  text: { color: p.text, fontSize: 15, fontWeight: '600' },
  strong: { color: p.text, fontSize: 15, fontWeight: '800' },
  hint: { color: p.textMuted, fontSize: 13 },
  bar: { backgroundColor: p.background, borderTopColor: p.border, borderTopWidth: 1, bottom: 0, left: 0, padding: 12, position: 'absolute', right: 0 },
  send: { alignItems: 'center', backgroundColor: p.gold, borderRadius: 14, flexDirection: 'row', gap: 8, justifyContent: 'center', minHeight: 50 },
  later: { alignItems: 'center', justifyContent: 'center', minHeight: 44 },
  laterText: { color: p.primary, fontSize: 15, fontWeight: '800' },
  sendText: { color: p.primaryText, fontSize: 15, fontWeight: '800' },
  sheet: { backgroundColor: p.surface, borderTopLeftRadius: 22, borderTopRightRadius: 22, gap: 10, paddingHorizontal: 16, paddingTop: 8 },
  grip: { alignSelf: 'center', backgroundColor: p.border, borderRadius: 99, height: 4, width: 38 },
  time: { backgroundColor: p.surfaceSecondary, borderRadius: 12, color: p.text, fontSize: 20, fontWeight: '800', minHeight: 52, paddingHorizontal: 12 },
});
