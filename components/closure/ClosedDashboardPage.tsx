import { useState, type ReactNode } from 'react';
import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Card, GOLD, GOLD_SOFT, NIGHT, Tiles, Widgets } from '@/components/closure/ClosureParts';
import { ClosureSheets, type ClosureSheet } from '@/components/closure/ClosureSheets';
import { useClosure } from '@/components/closure/useClosure';
import { DateSheet } from '@/components/DateSheet';
import { useLingDays } from '@/components/day/DaysValidated';
import { useDaySettings } from '@/components/day/useDaySettings';
import { FocusDetails } from '@/components/FocusLayout';
import { Press } from '@/components/kit/Press';
import { OccurrenceCalendar } from '@/components/standard/OccurrenceCalendar';
import { TONES, ValueBox } from '@/components/standard/ValueBox';
import { activePalette as p } from '@/utils/activePalette';
import { formatHumanDate } from '@/utils/date';
import { followLevelOf } from '@/utils/followLevel';
import type { LingPage } from '@/utils/lingActions';
import { OUTCOME_META } from '@/utils/lingOutcome';
import type { Execution, Task } from '@/utils/types';

/** Tableau de bord d'une Ling terminée : on relit, on relance, on n'exécute plus. */
export function ClosedDashboardPage({ task, rows, go, details }: { task: Task; rows: Execution[]; go: (page: LingPage) => void; details?: (close: () => void) => ReactNode }) {
  const router = useRouter();
  const settings = useDaySettings();
  const closure = useClosure(task, rows);
  const { days } = useLingDays(task, rows, settings);
  const [sheet, setSheet] = useState<ClosureSheet>(null);
  const [date, setDate] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  if (!closure) return null;
  const report = () => router.push({ pathname: '/LingFinalReportScreen', params: { taskId: task.id } } as never);
  const tone = closure.kind === 'success' ? 'ok' : closure.kind === 'average' ? 'warn' : closure.kind === 'poor' ? 'bad' : 'plain';
  const showCalendar = !['list_calculated', 'rechute'].includes(task.trackingType) && days.some((day) => day.progress != null);
  return (
    <View style={{ gap: 12 }}>
      <View style={st.gold}>
        <View style={st.between}><Text style={st.goldK}>Mon engagement</Text><View style={st.goldPill}><Text style={st.goldPillT}>{closure.early ? `Arrêtée au jour ${closure.days} sur ${closure.totalDays}` : `Terminé, ${closure.totalDays} jour${closure.totalDays > 1 ? 's' : ''} sur ${closure.totalDays}`}</Text></View></View>
        <Text style={st.goldTitle}>{task.title}</Text>
        <Text style={st.goldS}>{closure.promised.charAt(0).toUpperCase() + closure.promised.slice(1)}</Text>
        <Text style={st.goldS}>{formatHumanDate(closure.start)} au {formatHumanDate(closure.end)}</Text>
      </View>
      <Press accessibilityRole="button" accessibilityLabel="Ling terminée. Voir le rapport de clôture" onPress={report} style={[st.banner, { borderColor: TONES[tone].fg }]}>
        <View style={{ flex: 1, gap: 3, minWidth: 0 }}>
          <Text style={st.title}>Ling terminée{closure.kind ? ` : ${OUTCOME_META[closure.kind].label}` : ''}</Text>
          <Text style={st.muted}>{closure.say}. On ne peut plus exécuter cette Ling.</Text>
        </View>
        <ValueBox big value={closure.value} label={closure.valueLabel} tone={tone} />
      </Press>
      <Widgets items={closure.widgets} />
      {showCalendar ? <OccurrenceCalendar task={task} days={days.filter((day) => day.date <= closure.end)} level={followLevelOf(task, settings.defaultFollowLevel)} startMonth={closure.end.slice(0, 7)} pastOnly onDay={setDate} /> : null}
      <Card title="Revoir">
        <Tiles items={[{ icon: 'time-outline', label: 'Historique', onPress: () => go('history') }, { icon: 'calendar-outline', label: 'Calendrier', onPress: () => go('calendar') }, { icon: 'document-text-outline', label: 'Rapports', onPress: () => go('reports') },
          ...(details ? [{ icon: 'grid-outline' as const, label: 'Tableau détaillé', onPress: () => setOpen(true) }] : [{ icon: 'ribbon-outline' as const, label: 'Rapport de clôture', onPress: report }])]} />
      </Card>
      <Card title="Et maintenant ?">
        {closure.idea ? <Text style={st.text}>{closure.idea}</Text> : null}
        <Tiles items={[{ icon: 'refresh-outline', label: 'Relancer', onPress: () => setSheet('relaunch') }, { icon: 'share-outline', label: 'Partager', onPress: () => setSheet('share') }, { icon: 'calendar-outline', label: 'Prolonger', onPress: () => setSheet('extend') }, { icon: 'archive-outline', label: task.archived ? 'Sortir des archives' : 'Archiver', onPress: () => setSheet('archive') }]} />
      </Card>
      {details ? <FocusDetails visible={open} title="Tableau détaillé" onClose={() => setOpen(false)}>{open ? details(() => setOpen(false)) : null}</FocusDetails> : null}
      <DateSheet task={task} date={date} rows={rows} onClose={() => setDate(null)} />
      <ClosureSheets task={task} closure={closure} sheet={sheet} onClose={() => setSheet(null)} />
    </View>
  );
}

const st = StyleSheet.create({
  gold: { backgroundColor: NIGHT, borderColor: GOLD, borderRadius: 18, borderWidth: 1.5, gap: 7, padding: 15 },
  between: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between' },
  goldK: { color: GOLD_SOFT, fontSize: 12.5, fontWeight: '800' },
  goldPill: { backgroundColor: '#1F8A5F', borderRadius: 99, paddingHorizontal: 12, paddingVertical: 4 },
  goldPillT: { color: '#fff', fontSize: 13, fontWeight: '800' },
  goldTitle: { color: '#fff', fontSize: 20, fontWeight: '800', lineHeight: 25 },
  goldS: { color: '#D5DBE8', fontSize: 13.5, fontWeight: '600', lineHeight: 18 },
  banner: { alignItems: 'center', backgroundColor: p.surface, borderRadius: 18, borderWidth: 1.5, flexDirection: 'row', gap: 12, padding: 14 },
  title: { color: p.text, fontSize: 18, fontWeight: '800', lineHeight: 23 },
  muted: { color: p.textMuted, fontSize: 14, fontWeight: '600', lineHeight: 19 },
  text: { color: p.text, fontSize: 14.5, fontWeight: '600', lineHeight: 20 },
});
