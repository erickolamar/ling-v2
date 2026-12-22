import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
import { Press } from '@/components/kit/Press';
import { ScreenBar } from '@/components/kit/ScreenBar';
import { useDaySettings } from '@/components/day/useDaySettings';
import { updateExecution } from '@/services/tasksService';
import { activePalette as p } from '@/utils/activePalette';
import { formatHumanDate } from '@/utils/date';
import { followDue, pendingForFollow } from '@/utils/followReport';
import { realisationDays, type Realisation } from '@/utils/realisations';
import { quantityFacts, quantityText, quantityUnit, withUnit } from '@/utils/quantityFacts';
import { getExecutionEffectiveValue, type Execution, type Task } from '@/utils/types';
import { realisationText } from '@/utils/whereIAm';

const toneOf = (item: Realisation, focus: boolean) => {
  const s = item.raw ?? item.status;
  return s === 'y' ? { fg: p.success, bg: p.successContainer } : s === 'late' || s === 'off' ? { fg: p.warning, bg: p.warningContainer } : s === 'n' && !focus ? { fg: p.danger, bg: p.dangerContainer } : { fg: p.textSecondary, bg: p.surfaceSecondary };
};

/** Rapport d'exécution du parcours standard : ce qui vient d'être fait, une note, un seul bouton. Le suivi s'ouvre ensuite s'il est exigible. */
export function StandardExecutionReport({ task, execution, executions, onDetails }: { task: Task; execution: Execution; executions: Execution[]; onDetails: () => void }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const settings = useDaySettings();
  const [note, setNote] = useState(execution.note ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const day = useMemo(() => realisationDays(task, executions, [execution.date], settings, new Date())[0], [task, executions, execution.date, settings]);
  const done = execution.status !== 'not_done';
  const counting = task.trackingType === 'counter';
  const unit = quantityUnit(task);
  const value = counting ? getExecutionEffectiveValue(execution) : 0;
  const amount = counting && day ? quantityFacts(task, executions, [day], 'vigilant', execution.date) : null;
  const down = task.valueConfig?.counterDirection === 'down';
  const items = counting ? [] : day?.items ?? [];
  const mine = items.find((item) => !!item.time && item.time === execution.plannedTime);
  const late = !!mine && ['late', 'off'].includes(mine.raw ?? mine.status);
  const color = !done ? p.danger : late ? p.warning : p.success;
  const goDashboard = () => router.dismissTo({ pathname: '/LingDashboardScreen', params: { taskId: task.id, page: 'dashboard' } } as never);

  const save = async () => {
    if (busy) return;
    setBusy(true); setError('');
    try {
      const text = note.trim();
      const already = execution.reportStatus === 'sent' || execution.reportStatus === 'saved';
      if (!already || text !== (execution.note ?? '')) await updateExecution(task.id, execution.id, { ...(already ? {} : { reportStatus: 'saved' as const }), ...(text !== (execution.note ?? '') ? { note: text } : {}) });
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
        <View style={[st.card, { alignItems: 'center' }]}>
          <View style={[st.badge, { backgroundColor: color }]}><Ionicons name={done ? 'checkmark' : 'close'} size={34} color="#fff" /></View>
          <Text style={st.big}>{!done ? 'Pas fait' : counting ? `${value > 0 ? '+' : ''}${withUnit(value, unit)}` : mine ? realisationText(mine) : 'Fait'}</Text>
          <Text style={st.muted}>{formatHumanDate(execution.date)}{execution.plannedTime ? ` · prévu à ${execution.plannedTime}` : counting && execution.createdAt ? ` · ${new Date(execution.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : ''}</Text>
        </View>
        {amount ? (
          <View style={st.row}>
            {([
              { v: quantityText(Math.abs(amount.today.done)), l: down ? 'retirés ce jour-là' : amount.today.target ? `ce jour-là, sur ${quantityText(amount.today.target)}` : 'ce jour-là', ok: !down && amount.today.target > 0 && amount.today.left === 0 },
              ...(!down && amount.today.target ? [{ v: amount.today.left ? quantityText(amount.today.left) : '✓', l: amount.today.left ? 'encore à faire' : 'jour complet', ok: amount.today.left === 0 }] : []),
              { v: quantityText(amount.total), l: down ? 'restent au compteur' : amount.goal ? `en tout, sur ${quantityText(amount.goal)}` : 'en tout', ok: !down && amount.goal > 0 && amount.total >= amount.goal },
            ]).map((w) => (
              <View key={w.l} style={[st.tile, w.ok && { backgroundColor: p.successContainer, borderColor: p.success }]}>
                <Text numberOfLines={1} adjustsFontSizeToFit style={[st.tileV, w.ok && { color: p.success }]}>{w.v}</Text>
                <Text style={st.tileL}>{w.l}</Text>
              </View>
            ))}
          </View>
        ) : null}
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
        {execution.proofImageUri ? <Image source={{ uri: execution.proofImageUri }} style={st.photo} contentFit="cover" /> : null}
        <View style={st.card}>
          <Text style={st.k}>{late ? 'POURQUOI CE RETARD ?' : done ? 'UNE NOTE ?' : 'QUE S’EST-IL PASSÉ ?'}</Text>
          <TextInput value={note} onChangeText={setNote} multiline placeholder="Facultatif" placeholderTextColor={p.textMuted} accessibilityLabel="Note du rapport" style={st.input} />
          {execution.justification ? <Text style={st.muted}>Motif déjà donné : {execution.justification}</Text> : null}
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
  badge: { alignItems: 'center', borderRadius: 32, height: 64, justifyContent: 'center', width: 64 },
  big: { color: p.text, fontSize: 21, fontWeight: '800', lineHeight: 26, textAlign: 'center' },
  muted: { color: p.textMuted, fontSize: 14, fontWeight: '600', lineHeight: 19 },
  k: { color: p.textMuted, fontSize: 12, fontWeight: '800', letterSpacing: 0.6 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  slot: { borderRadius: 14, borderWidth: 1.5, flexBasis: '30%', flexGrow: 1, gap: 2, minWidth: 0, padding: 10 },
  slotT: { fontSize: 19, fontWeight: '800' },
  slotS: { color: p.text, fontSize: 12.5, fontWeight: '600', lineHeight: 16 },
  tile: { alignItems: 'center', backgroundColor: p.surface, borderColor: p.border, borderRadius: 16, borderWidth: 1.5, flexBasis: '28%', flexGrow: 1, gap: 4, minWidth: 0, padding: 12 },
  tileV: { color: p.text, fontSize: 27, fontWeight: '800' },
  tileL: { color: p.text, fontSize: 13, fontWeight: '700', lineHeight: 17, textAlign: 'center' },
  photo: { borderRadius: 18, height: 200, width: '100%' },
  input: { backgroundColor: p.surfaceSecondary, borderColor: p.border, borderRadius: 12, borderWidth: 1, color: p.text, fontSize: 16, minHeight: 80, padding: 12, textAlignVertical: 'top' },
  more: { alignItems: 'center', justifyContent: 'center', minHeight: 44 },
  moreT: { color: p.primary, fontSize: 14.5, fontWeight: '800' },
  bar: { backgroundColor: p.background, borderTopColor: p.border, borderTopWidth: 1, bottom: 0, gap: 6, left: 0, padding: 12, position: 'absolute', right: 0 },
  cta: { alignItems: 'center', backgroundColor: p.primary, borderRadius: 14, justifyContent: 'center', minHeight: 54 },
  ctaT: { color: p.primaryText, fontSize: 16, fontWeight: '800' },
});
