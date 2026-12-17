import { StyleSheet, Text, View } from 'react-native';

import { activePalette as p } from '@/utils/activePalette';
import { delayMinutes, hourLabel, hourStats, hourStatus, hourTrackingOf } from '@/utils/hourTracking';
import type { Execution, Task } from '@/utils/types';

import { cardLook } from '@/components/kit/elevation';
const at = (iso: string) => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', ' h ');

/** Rapport : heure prévue, lancée, retard, justification (Ling de durée avec heure). */
export function HourReportBlock({ task, report }: { task: Task; report: Execution }) {
  const ht = hourTrackingOf(task);
  const time = report.plannedTime ?? ht?.time;
  if (!ht || !time || !report.actualStartAt || report.plannedTime == null) return null;
  const delay = report.executionDelayMinutes ?? delayMinutes(report.date, time, report.actualStartAt);
  const st = hourStatus(delay, ht.tolerance);
  const tone = st === 'late' ? '#B45B10' : p.success;
  return (
    <View style={s.card}>
      <Text style={s.title}>Exécution à l’heure</Text>
      <Row k="Prévue" v={hourLabel(time)} />
      <Row k="Lancée" v={at(report.actualStartAt)} />
      <Row k="Retard" v={delay <= 0 ? 'à l’heure' : st === 'late' ? `+${delay} min · hors tolérance` : `+${delay} min · dans la tolérance`} color={tone} />
      {report.justification ? <Row k="Justification" v={report.justification} /> : null}
    </View>
  );
}

/** Tableau de bord : jours à l'heure, tolérés, en retard, retard moyen, rythme visé, série, courbe des retards. */
export function HourDashboardBlock({ task, rows, today }: { task: Task; rows: Execution[]; today: string }) {
  const ht = hourTrackingOf(task);
  const st = ht ? hourStats(task, rows, today, 14) : undefined;
  if (!ht || !st) return null;
  const pct = st.tracked ? Math.round((st.onTime / st.tracked) * 100) : 0;
  const maxDelay = Math.max(30, ...st.recent.map((r) => r.delay ?? 0));
  const target = ht.weeklyTarget;
  return (
    <View style={s.card}>
      <Text style={s.muted}>Exécution à l’heure · {hourLabel(ht.time)} · tolérance {ht.tolerance} min</Text>
      <Text style={s.big}>{st.onTime} / {st.tracked} jours <Text style={{ color: p.success, fontSize: 13 }}>{pct} %</Text></Text>
      <View style={s.pills}>
        <Text style={[s.pill, { backgroundColor: p.successContainer, color: p.success }]}>{st.onTime} à l’heure</Text>
        {st.tolerated ? <Text style={[s.pill, { backgroundColor: p.warningContainer, color: p.warning }]}>dont {st.tolerated} tolérés</Text> : null}
        <Text style={[s.pill, { backgroundColor: '#FFF1E4', color: '#B45B10' }]}>{st.late} en retard</Text>
        {st.missed ? <Text style={[s.pill, { backgroundColor: p.surfaceSecondary, color: p.textMuted }]}>{st.missed} manqués</Text> : null}
      </View>
      <Text style={s.muted}>
        Retard moyen : {st.averageDelay} min · série à l’heure : {st.streak} j{st.bestStreak > st.streak ? ` (record ${st.bestStreak})` : ''}
        {target ? ` · rythme visé ${target} sur 7 : ` : ''}
        {target ? <Text style={{ color: st.weekDone >= target ? p.success : '#B45B10', fontWeight: '800' }}>{st.weekDone >= target ? 'tenu cette semaine' : `${st.weekDone} / ${target} cette semaine`}</Text> : null}
      </Text>
      <Text style={[s.muted, { marginTop: 10, fontWeight: '800' }]}>Retard au lancement · 14 derniers jours</Text>
      <View style={s.bars}>
        {st.recent.map((r) => {
          const late = r.delay != null && hourStatus(r.delay, ht.tolerance) === 'late';
          return <View key={r.date} style={[s.bar, { height: Math.max(4, ((r.delay ?? 0) / maxDelay) * 70), backgroundColor: r.delay == null ? p.surfaceSecondary : late ? '#E58A3A' : p.success }]} />;
        })}
      </View>
    </View>
  );
}

function Row({ k, v, color }: { k: string; v: string; color?: string }) {
  return <View style={s.row}><Text style={s.muted}>{k}</Text><Text style={[s.strong, color ? { color } : null]}>{v}</Text></View>;
}

const s = StyleSheet.create({
  card: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 16, borderWidth: 1, gap: 6, padding: 14, ...cardLook(1) },
  title: { color: p.text, fontSize: 16, fontWeight: '800' },
  row: { alignItems: 'center', borderTopColor: p.border, borderTopWidth: StyleSheet.hairlineWidth, flexDirection: 'row', gap: 10, justifyContent: 'space-between', paddingTop: 6 },
  muted: { color: p.textMuted, fontSize: 13 },
  strong: { color: p.text, flexShrink: 1, fontSize: 14, fontWeight: '800', textAlign: 'right' },
  big: { color: p.text, fontSize: 24, fontWeight: '800' },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pill: { borderRadius: 999, fontSize: 12, fontWeight: '800', overflow: 'hidden', paddingHorizontal: 10, paddingVertical: 4 },
  bars: { alignItems: 'flex-end', flexDirection: 'row', gap: 4, height: 70 },
  bar: { borderRadius: 4, flex: 1 },
});
