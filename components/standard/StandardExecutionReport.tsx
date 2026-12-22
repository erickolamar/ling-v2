import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
import { Press } from '@/components/kit/Press';
import { ScreenBar } from '@/components/kit/ScreenBar';
import { ExecutionProofPicker } from '@/components/ExecutionProofPicker';
import { ValueBox } from '@/components/standard/ValueBox';
import { uploadExecutionProofImage } from '@/services/taskAssetService';
import { dayVerdict } from '@/utils/appreciation';
import { useDaySettings } from '@/components/day/useDaySettings';
import { updateExecution } from '@/services/tasksService';
import { activePalette as p } from '@/utils/activePalette';
import { formatHumanDate } from '@/utils/date';
import { followDue, pendingForFollow } from '@/utils/followReport';
import { realisationDays, type Realisation } from '@/utils/realisations';
import { isDown, isQuantity, isReading, quantityFacts, quantityText, quantityUnit, readingOf, withUnit } from '@/utils/quantityFacts';
import { getElapsedRhythmTarget, getExecutionEffectiveValue, type Execution, type Task } from '@/utils/types';
import { hasTypeBoard, reportHead } from '@/utils/typeFacts';
import { realisationText } from '@/utils/whereIAm';

const toneOf = (item: Realisation, focus: boolean) => {
  const s = item.raw ?? item.status;
  return s === 'y' ? { fg: p.success, bg: p.successContainer } : s === 'late' || s === 'off' ? { fg: p.warning, bg: p.warningContainer } : s === 'n' && !focus ? { fg: p.danger, bg: p.dangerContainer } : { fg: p.textSecondary, bg: p.surfaceSecondary };
};

/** Listes : le début de la note est écrit par l'application (les lignes changées), la suite par la personne, après « Note: ». */
function noteParts(row: Execution): { lines: string; own: string } {
  const note = (row.note ?? '').trim();
  if (!['list_calculated', 'pointage_calculation'].includes(row.trackingType ?? '') || !row.actionHistory?.length) return { lines: '', own: note };
  const at = note.lastIndexOf('\n\nNote:');
  return at < 0 ? { lines: note, own: '' } : { lines: note.slice(0, at), own: note.slice(at + 7).trim() };
}

/** Rapport d'exécution du parcours standard : ce qui vient d'être fait, une note, un seul bouton. Le suivi s'ouvre ensuite s'il est exigible. */
export function StandardExecutionReport({ task, execution, executions, onDetails }: { task: Task; execution: Execution; executions: Execution[]; onDetails: () => void }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const settings = useDaySettings();
  const [note, setNote] = useState(() => noteParts(execution).own);
  const parts = noteParts(execution);
  const [proof, setProof] = useState<string | null>(execution.proofImageUri ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const day = useMemo(() => realisationDays(task, executions, [execution.date], settings, new Date())[0], [task, executions, execution.date, settings]);
  const done = execution.status !== 'not_done';
  const counting = isQuantity(task);
  const reading = isReading(task);
  const unit = quantityUnit(task);
  const value = getExecutionEffectiveValue(execution);
  const sameDay = useMemo(() => { const own = executions.filter((row) => row.date === execution.date); return own.some((row) => row.id === execution.id) ? own : [...own, execution]; }, [executions, execution]);
  const verdict = dayVerdict(task, sameDay, day) ?? { value: '✓', label: 'Fait', tone: 'ok' as const, sub: '', done: 0, due: 0 };
  const total = counting ? quantityFacts(task, executions, [], 'vigilant', execution.date) : null;
  const items = task.trackingType === 'execution' ? day?.items ?? [] : [];
  const head = hasTypeBoard(task) ? reportHead(task, execution) : null;
  const mine = items.find((item) => !!item.time && item.time === execution.plannedTime);
  const late = !!mine && ['late', 'off'].includes(mine.raw ?? mine.status);
  /** Un motif est attendu en retard, si la Ling le demande. */
  const reasonNeeded = !head && !!task.requireJustificationOnLate && !execution.justification?.trim() &&
    (execution.plannedTime ? late : (total ? total.total : executions.reduce((sum, row) => sum + getExecutionEffectiveValue(row), 0)) < getElapsedRhythmTarget(task, new Date()));
  const goDashboard = () => router.dismissTo({ pathname: '/LingDashboardScreen', params: { taskId: task.id, page: 'dashboard' } } as never);

  const save = async () => {
    if (busy) return;
    if (reasonNeeded && !note.trim()) { setError('Écris le motif du retard avant d’enregistrer.'); return; }
    setBusy(true); setError('');
    try {
      const text = note.trim();
      const already = execution.reportStatus === 'sent' || execution.reportStatus === 'saved';
      const photo = proof && proof !== execution.proofImageUri ? (proof.startsWith('http') ? proof : await uploadExecutionProofImage(task.id, proof)) : undefined;
      const noteChanged = text !== parts.own;
      if (!already || noteChanged || photo) await updateExecution(task.id, execution.id, { ...(already ? {} : { reportStatus: 'saved' as const }), ...(noteChanged ? { note: parts.lines ? (text ? `${parts.lines}\n\nNote: ${text}` : parts.lines) : text } : {}), ...(photo ? { proofImageUri: photo } : {}) });
      const others = pendingForFollow(executions).filter((row) => row.id !== execution.id).length;
      // Une exécution non faite n'entre pas dans le suivi : seules les exécutions faites sont consolidées.
      const count = others + (execution.status === 'done' && execution.reportStatus !== 'sent' ? 1 : 0);
      if (followDue(task, count)) router.replace({ pathname: '/LingFollowReportScreen', params: { taskId: task.id, flow: '1' } } as never);
      else goDashboard();
    } catch (e) { setError(e instanceof Error ? e.message : 'Enregistrement impossible. Réessaie.'); setBusy(false); }
  };

  return (
    <View style={[st.root, { paddingTop: Math.max(insets.top, 8) }]}>
      <View style={{ paddingHorizontal: 14 }}><ScreenBar title="Rapport d’exécution" subtitle={task.title} onBack={goDashboard} /></View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[st.content, { paddingBottom: insets.bottom + 110 }]} showsVerticalScrollIndicator={false}>
        <View style={[st.card, { alignItems: 'center', flexDirection: 'row' }]}>
          <View style={{ flex: 1, gap: 4, minWidth: 0 }}>
            <Text style={st.big}>{head ? head.title : !done ? 'Pas fait' : reading ? withUnit(readingOf(execution), unit) : counting ? `${value > 0 ? '+' : ''}${withUnit(value, unit)}` : mine ? realisationText(mine) : 'Fait'}</Text>
            <Text style={st.muted}>{formatHumanDate(execution.date)}{execution.plannedTime ? ` · prévu à ${execution.plannedTime}` : task.trackingType !== 'execution' && execution.createdAt ? ` · ${new Date(execution.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : ''}</Text>
            {verdict.sub && !items.length ? <Text style={st.text}>{verdict.sub}{counting && verdict.label === 'En cours' ? ' à faire aujourd’hui' : ''}</Text> : null}
            {head?.missing.length ? <Text style={st.text}>Il manque : {head.missing.slice(0, 4).join(', ')}{head.missing.length > 4 ? ` et ${head.missing.length - 4} de plus` : ''}</Text> : null}
            {total ? <Text style={st.muted}>En tout : {withUnit(total.total, unit)}{total.goal && !isDown(task) ? ` sur ${quantityText(total.goal)}` : ''}</Text> : null}
          </View>
          <ValueBox big value={verdict.value} label={verdict.label} tone={verdict.tone} />
        </View>
        {items.length > 1 ? (
          <View style={st.card}>
            <Text style={st.k}>CE JOUR-LÀ</Text>
            <View style={st.row}>
              {items.map((item) => { const tone = toneOf(item, item === mine); return (
                <View key={item.key} style={[st.slot, { backgroundColor: tone.bg, borderColor: tone.fg }]}>
                  <Text style={[st.slotT, { color: tone.fg }]}>{item.time ?? item.label}</Text>
                  <Text style={st.slotS}>{realisationText(item)}</Text>
                </View>
              ); })}
            </View>
          </View>
        ) : null}
        {parts.lines ? <View style={st.card}><Text style={st.k}>CE QUI A CHANGÉ</Text><Text style={st.text}>{parts.lines}</Text></View> : null}
        <View style={st.card}>
          <Text style={st.title}>{late ? 'Pourquoi ce retard ?' : done ? 'Observation' : 'Que s’est-il passé ?'}</Text>
          <TextInput value={note} onChangeText={setNote} multiline placeholder={reasonNeeded ? 'Motif attendu' : 'Ce qui s’est passé, si tu veux le noter'} placeholderTextColor={p.textMuted} accessibilityLabel="Observation" style={st.input} />
          {execution.justification ? <Text style={st.muted}>Motif déjà donné : {execution.justification}</Text> : null}
          <ExecutionProofPicker value={proof} onChange={setProof} disabled={busy} />
        </View>
        <Press accessibilityRole="button" onPress={onDetails} style={st.more}><Text style={st.moreT}>Voir le rapport complet</Text></Press>
      </ScrollView>
      <View style={[st.bar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        {error ? <Text accessibilityRole="alert" style={[st.muted, { color: p.danger }]}>{error}</Text> : null}
        <Press accessibilityRole="button" disabled={busy} onPress={() => void save()} style={[st.cta, busy && { opacity: 0.6 }]}>
          {busy ? <ActivityIndicator color={p.primaryText} /> : <Text style={st.ctaT}>Enregistrer le rapport d’exécution</Text>}
        </Press>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  root: { backgroundColor: p.background, flex: 1 },
  content: { gap: 12, paddingHorizontal: 14, paddingTop: 6 },
  card: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 18, borderWidth: 1, gap: 9, padding: 15 },
  big: { color: p.text, fontSize: 21, fontWeight: '800', lineHeight: 27 },
  text: { color: p.text, fontSize: 14.5, fontWeight: '700', lineHeight: 19 },
  title: { color: p.text, fontSize: 16.5, fontWeight: '800' },
  muted: { color: p.textMuted, fontSize: 14, fontWeight: '600', lineHeight: 19 },
  k: { color: p.textMuted, fontSize: 12, fontWeight: '800', letterSpacing: 0.6 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  slot: { borderRadius: 14, borderWidth: 1.5, flexBasis: '30%', flexGrow: 1, gap: 2, minWidth: 0, padding: 10 },
  slotT: { fontSize: 19, fontWeight: '800' },
  slotS: { color: p.text, fontSize: 12.5, fontWeight: '600', lineHeight: 16 },
  input: { backgroundColor: p.surfaceSecondary, borderColor: p.border, borderRadius: 12, borderWidth: 1, color: p.text, fontSize: 16, minHeight: 80, padding: 12, textAlignVertical: 'top' },
  more: { alignItems: 'center', justifyContent: 'center', minHeight: 44 },
  moreT: { color: p.primary, fontSize: 14.5, fontWeight: '800' },
  bar: { backgroundColor: p.background, borderTopColor: p.border, borderTopWidth: 1, bottom: 0, gap: 6, left: 0, padding: 12, position: 'absolute', right: 0 },
  cta: { alignItems: 'center', backgroundColor: p.primary, borderRadius: 14, justifyContent: 'center', minHeight: 54 },
  ctaT: { color: p.primaryText, fontSize: 16, fontWeight: '800' },
});
