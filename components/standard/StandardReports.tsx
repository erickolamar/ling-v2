import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useLingDays } from '@/components/day/DaysValidated';
import { useDaySettings } from '@/components/day/useDaySettings';
import { Press } from '@/components/kit/Press';
import { TONES, ValueBox } from '@/components/standard/ValueBox';
import { activePalette as p } from '@/utils/activePalette';
import { dayVerdict, periodVerdict, reportVerdict, weekStart, type Verdict } from '@/utils/appreciation';
import { addDays, formatHumanDate, todayKey } from '@/utils/date';
import { followDue, lastFollowReport, pendingForFollow } from '@/utils/followReport';
import type { Execution, Task } from '@/utils/types';
import type { WhereTone } from '@/utils/whereIAm';

/** Les rapports : ce qu'il faut envoyer, les derniers rapports d'exécution, les bilans. La valeur est toujours à droite. */
export function StandardReports({ task, rows }: { task: Task; rows: Execution[] }) {
  const router = useRouter();
  const today = todayKey();
  const { days } = useLingDays(task, rows, useDaySettings());
  const byDate = useMemo(() => new Map(days.map((day) => [day.date, day])), [days]);
  const pending = useMemo(() => pendingForFollow(rows), [rows]);
  const last = useMemo(() => lastFollowReport(rows), [rows]);
  const recent = useMemo(() => rows.filter((row) => row.status !== 'pending').sort((a, b) => `${b.date}${b.createdAt ?? ''}`.localeCompare(`${a.date}${a.createdAt ?? ''}`)), [rows]);
  const covered = new Set(pending.map((row) => row.date));
  const dayOf = (date: string): Verdict => dayVerdict(task, rows.filter((row) => row.date === date), byDate.get(date)) ?? { value: '—', label: 'Rien', tone: 'plain', sub: '', done: 0, due: 0 };
  const go = (pathname: string, params: Record<string, string> = {}) => router.push({ pathname, params: { taskId: task.id, ...params } } as never);
  const when = (row: Execution) => {
    const day = row.date === today ? 'Aujourd’hui' : row.date === addDays(today, -1) ? 'Hier' : formatHumanDate(row.date);
    const time = row.plannedTime || (row.createdAt ? new Date(row.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '');
    return time ? `${day}, ${time}` : day;
  };
  const state = (row: Execution): { text: string; tone: WhereTone } => row.reportStatus === 'sent' ? { text: 'Envoyé', tone: 'plain' } : row.reportStatus === 'saved' ? { text: 'Enregistré', tone: 'ok' } : { text: 'À enregistrer', tone: 'warn' };
  const monday = weekStart(today);
  const sunday = addDays(monday, 6);
  const month = today.slice(0, 7);
  const ended = !!task.endDate && today > task.endDate;
  const suivi = pending.length ? periodVerdict(task, rows, days, (date) => covered.has(date), today, true) : null;
  const span = pending.length ? (pending[0].date === pending[pending.length - 1].date ? formatHumanDate(pending[0].date) : `du ${formatHumanDate(pending[0].date)} au ${formatHumanDate(pending[pending.length - 1].date)}`) : '';
  const due = followDue(task, pending.length);

  const card = (key: string, title: string, sub: string, verdict: Pick<Verdict, 'value' | 'label' | 'tone'>, onPress: () => void, pill?: { text: string; tone: WhereTone }) => (
    <Press key={key} accessibilityRole="button" accessibilityLabel={`${title} : ${verdict.value} ${verdict.label}`} onPress={onPress} style={st.card}>
      <View style={{ flex: 1, gap: 3, minWidth: 0 }}>
        <Text style={st.title}>{title}</Text>
        {sub ? <Text numberOfLines={2} style={st.muted}>{sub}</Text> : null}
        {pill ? <View style={[st.pill, { backgroundColor: TONES[pill.tone].bg }]}><Text style={[st.pillT, { color: TONES[pill.tone].fg }]}>{pill.text}</Text></View> : null}
      </View>
      <ValueBox value={verdict.value} label={verdict.label} tone={verdict.tone} />
    </Press>
  );

  return (
    <View style={{ gap: 10 }}>
      <View style={[st.follow, !!suivi && { borderColor: p.primary }]}>
        <View style={st.row}>
          <View style={{ flex: 1, gap: 3, minWidth: 0 }}>
            <Text style={st.title}>Rapport de suivi</Text>
            <Text style={st.muted}>{suivi ? `${pending.length} rapport${pending.length > 1 ? 's' : ''} d’exécution prêt${pending.length > 1 ? 's' : ''}, ${span}${!due && task.reporting?.dueTime ? `. À envoyer à ${task.reporting.dueTime}` : ''}` : last ? `Dernier envoyé le ${formatHumanDate(last.reportSnapshot?.at ?? last.date)}` : 'Il réunira tes rapports d’exécution enregistrés'}</Text>
          </View>
          {suivi ? <ValueBox value={suivi.value} label="À envoyer" tone={suivi.tone} /> : <ValueBox value="0" label="À envoyer" tone="plain" />}
        </View>
        {suivi ? <Press accessibilityRole="button" onPress={() => go('/LingFollowReportScreen')} style={st.cta}><Text style={st.ctaT}>Envoyer le rapport de suivi</Text></Press> : null}
      </View>

      <Text style={st.section}>Rapports d’exécution</Text>
      {recent.length ? recent.slice(0, 5).map((row) => { const verdict = reportVerdict(task, row, rows, byDate.get(row.date)) ?? dayOf(row.date); return card(row.id, when(row), row.note ? `« ${row.note} »` : verdict.sub, verdict, () => go('/reportDetail', { executionId: row.id }), state(row)); }) : <Text style={st.muted}>Aucune exécution pour le moment.</Text>}
      {recent.length > 5 ? <Press accessibilityRole="button" onPress={() => go('/LingReportsScreen')} style={st.more}><Text style={st.moreT}>Voir les {recent.length} rapports</Text></Press> : null}

      <Text style={st.section}>Bilans</Text>
      {card('day', 'Aujourd’hui', formatHumanDate(today), dayOf(today), () => go('/LingReportsScreen', { period: 'day' }))}
      {card('week', 'Cette semaine', `Du ${formatHumanDate(monday)} au ${formatHumanDate(sunday)}`, periodVerdict(task, rows, days, (date) => date >= monday && date <= sunday, today, false), () => go('/LingReportsScreen', { period: 'week' }))}
      {card('month', 'Ce mois', new Date(`${month}-15T12:00:00Z`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }), periodVerdict(task, rows, days, (date) => date.startsWith(month), today, false), () => go('/LingReportsScreen', { period: 'month' }))}
      {card('final', 'Bilan final', task.endDate ? `Fin le ${formatHumanDate(task.endDate)}` : 'À la fin du suivi', periodVerdict(task, rows, days, () => true, today, ended), () => go('/LingFinalReportScreen'))}
    </View>
  );
}

const st = StyleSheet.create({
  card: { alignItems: 'center', backgroundColor: p.surface, borderColor: p.border, borderRadius: 18, borderWidth: 1, flexDirection: 'row', gap: 10, padding: 13 },
  follow: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 18, borderWidth: 1.5, gap: 11, padding: 13 },
  row: { alignItems: 'center', flexDirection: 'row', gap: 10 },
  title: { color: p.text, fontSize: 16.5, fontWeight: '800' },
  muted: { color: p.textMuted, fontSize: 13, fontWeight: '600', lineHeight: 18 },
  section: { color: p.textSecondary, fontSize: 14, fontWeight: '800', marginTop: 6 },
  pill: { alignSelf: 'flex-start', borderRadius: 99, marginTop: 3, paddingHorizontal: 10, paddingVertical: 3 },
  pillT: { fontSize: 12, fontWeight: '800' },
  cta: { alignItems: 'center', backgroundColor: p.primary, borderRadius: 14, justifyContent: 'center', minHeight: 50 },
  ctaT: { color: p.primaryText, fontSize: 15.5, fontWeight: '800' },
  more: { alignItems: 'center', justifyContent: 'center', minHeight: 44 },
  moreT: { color: p.primary, fontSize: 14.5, fontWeight: '800' },
});
