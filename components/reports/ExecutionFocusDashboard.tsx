import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';
import { FocusButton, FocusDetails, FocusGrid } from '@/components/FocusLayout';
import { LingFocusOverview } from '@/components/reports/LingFocusOverview';
import { AnimatedResult } from '@/components/reports/AnimatedResult';
import { activePalette as p } from '@/utils/activePalette';
import { isTaskPlannedOnDate } from '@/utils/dailyProgress';
import { dateKeyToDate, dateToKey, formatHumanDate } from '@/utils/date';
import { buildFocusSummary, focusExecutionTimes } from '@/utils/trackingFocus';
import { DateSheet } from '@/components/DateSheet';
import { useLingDays } from '@/components/day/DaysValidated';
import { useDaySettings } from '@/components/day/useDaySettings';
import { hasDayScore } from '@/utils/dayValidation';
import type { Execution, Task } from '@/utils/types';

const captions = { done: 'Fait', late: 'Fait en retard', missed: 'Non fait déclaré', pending: 'À déclarer', future: 'À venir', off: 'Jour non prévu' };
const icons = { done: '✓', late: '◷', missed: '×', pending: '•', future: '', off: '' };
const fill = { partial: p.warning, done: p.success, late: p.warning, missed: p.surface, pending: p.surface, future: p.surface, off: p.surfaceSecondary };
const shade = { done: '#9CE0BD', late: '#FFB473', missed: '#FF929E', pending: p.primary, future: p.textSecondary, off: p.textMuted };

export function ExecutionFocusDashboard({ task, executions, onDeclare, onReport, onQuickMark, canDeclare = true }: {
  task: Task;
  executions: Execution[];
  onDeclare: (date: string, time?: string, outcome?: '0' | '1') => void;
  onReport: (id: string) => void;
  /** Appui long sur une date : marquage automatique sans modal. */
  onQuickMark?: (date: string, time?: string) => void;
  canDeclare?: boolean;
}) {
  const [now, setNow] = useState(Date.now);
  const today = dateToKey(new Date(now));
  const [only, setOnly] = useState(false);
  const daySettings = useDaySettings();
  const { days: lingDaysAll } = useLingDays(task, executions, daySettings);
  const scored = hasDayScore(lingDaysAll);
  const lingDayOf = useMemo(() => new Map(lingDaysAll.map((x) => [x.date, x])), [lingDaysAll]);
  const [extra, setExtra] = useState(false);
  const [dateOpen, setDateOpen] = useState<string | null>(null);
  const [month, setMonth] = useState(() => dateKeyToDate(today));
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);
  const model = useMemo(() => buildFocusSummary(task, executions, today), [task, executions, today]);
  const indexed = new Map<string, NonNullable<typeof model>['points'][number]>();
  model?.points.forEach((point) => indexed.set(point.id, point));
  const times = focusExecutionTimes(task);
  const slots = times.length ? times : [''];
  const latest = (date: string, time: string) => indexed.get(time ? date + 'T' + time : date);
  function getDay(date: string) {
    const allowed = isTaskPlannedOnDate(task, date);
    const rows = slots.map((time) => {
      const point = latest(date, time);
      const state: keyof typeof captions = !allowed ? 'off' : point?.display === 'Fait en retard' ? 'late' : point?.value === 1 ? 'done'
        : point?.value === -1 ? 'missed' : date > today || (time && Date.parse(date + 'T' + time + ':00') > now) ? 'future' : 'pending';
      return { time, point, state };
    });
    const state = (['late', 'missed', 'pending', 'future', 'done', 'off'] as const).find((value) => rows.some((slot) => slot.state === value)) ?? 'off';
    return { date, rows, state };
  }

  const active = getDay(today);
  const priority = [...active.rows].reverse().find((slot) => slot.state === 'pending') ?? active.rows.find((slot) => slot.state === 'future');
  const handled = active.rows.filter((slot) => ['done', 'late', 'missed'].includes(slot.state)).length;
  const next = active.rows.find((slot) => slot.state === 'future');
  const until = next?.time ? Math.max(0, Math.ceil((Date.parse(today + 'T' + next.time + ':00') - now) / 60000)) : 0;
  const first = new Date(month.getFullYear(), month.getMonth(), 1, 12);
  const start = (first.getDay() + 6) % 7;
  const totalDays = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const days = Array.from({ length: totalDays }, (_, index) => getDay(dateToKey(new Date(month.getFullYear(), month.getMonth(), index + 1, 12))));
  const entries: (typeof days[number] | null)[] = [...Array.from({ length: start }, () => null), ...days];
  while (entries.length % 7) entries.push(null);
  const results = model?.points ?? [];
  const doneCount = results.filter((row) => row.value === 1).length;
  const lateCount = results.filter((row) => row.display === 'Fait en retard').length;
  const noCount = results.filter((row) => row.value === -1).length;

  const cell = (day: typeof days[number]) => {
    const off = day.state === 'off';
    const open = day.rows.find((slot) => slot.state === 'pending') ?? day.rows[0];
    const reportId = day.rows.find((slot) => slot.point?.source.executionId)?.point?.source.executionId;
    const canMark = canDeclare && !!onQuickMark && !off && day.date <= today && day.state !== 'done' && day.state !== 'late' && day.state !== 'missed';
    // Même règle que les autres calendriers : ✓ validé (⏱ s'il était en retard), ◐ partiel, ✕ raté.
    const mark = scored && day.date <= today && !off ? lingDayOf.get(day.date)?.mark : undefined;
    const filled = mark ? mark === 'y' || mark === 'o' : day.state === 'done' || day.state === 'late';
    const tint = mark === 'y' ? p.success : mark === 'o' ? p.warning : mark === 'n' ? p.danger : fill[day.state];
    const glyph = mark === 'y' ? (day.state === 'late' ? '⏱' : '✓') : mark === 'o' ? '◐' : mark === 'n' ? '✕'
      : filled ? (day.state === 'late' ? '⏱' : '✓') : day.state === 'missed' ? '✕' : Number(day.date.slice(-2));
    return <Pressable key={day.date} accessibilityRole="button" accessibilityLabel={formatHumanDate(day.date) + ' · ' + (mark === 'y' ? 'Jour validé' : mark === 'o' ? 'Jour partiel' : mark === 'n' ? 'Jour raté' : captions[day.state])}
      disabled={off || (!reportId && !canDeclare && !(scored && day.date <= today))} delayLongPress={450}
      onPress={() => (scored && day.date <= today && !off ? setDateOpen(day.date) : reportId ? onReport(reportId) : onDeclare(day.date, open?.time || undefined))}
      onLongPress={canMark ? () => onQuickMark!(day.date, open?.time || undefined) : undefined}
      style={[styles.day, { backgroundColor: filled ? tint : p.surface, borderColor: off ? p.borderLight : tint }, day.state === 'future' && styles.future, day.date === today && styles.today]}>
      <Text style={[styles.dayText, { color: filled ? p.background : off ? p.textMuted : p.text }]}>{glyph}</Text>
    </Pressable>;
  };

  const openDay = dateOpen ? days.find((x) => x.date === dateOpen) : undefined;
  const openReport = openDay?.rows.find((slot) => slot.point?.source.executionId)?.point?.source.executionId;
  const openTime = openDay ? (openDay.rows.find((slot) => slot.state === 'pending') ?? openDay.rows[0])?.time : undefined;
  return <View style={styles.content}>
    <DateSheet task={task} date={dateOpen} rows={executions} onClose={() => setDateOpen(null)}
      onReport={openReport ? () => onReport(openReport) : undefined}
      onDeclareDay={canDeclare && dateOpen ? () => onDeclare(dateOpen, openTime || undefined) : undefined} />
    <View style={styles.card}>
      <View style={styles.pair}>
        <Pressable accessibilityLabel="Mois précédent" hitSlop={8} onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1, 12))}><Text style={styles.heading}>‹</Text></Pressable>
        <Text style={[styles.heading, styles.flex, { textAlign: 'center', textTransform: 'capitalize' }]}>{new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(first)}</Text>
        <Pressable accessibilityLabel="Mois suivant" hitSlop={8} onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1, 12))}><Text style={styles.heading}>›</Text></Pressable>
      </View>
      {only ? <FocusGrid items={days.filter((day) => day.state !== 'off')} itemKey={(day) => day.date} label="Jours avec occurrence"
        renderItem={(day) => cell(day)} /> : <>
        <View style={styles.calendarRow}>{['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((label, index) => <Text key={index} style={styles.weekday}>{label}</Text>)}</View>
        {Array.from({ length: entries.length / 7 }, (_, row) => <View key={row} style={styles.calendarRow}>
          {entries.slice(row * 7, row * 7 + 7).map((day, index) => day ? cell(day) : <View key={index} style={styles.empty} />)}
        </View>)}
      </>}
      <View style={styles.legend}>
        {(scored ? [['done', 'Validé'], ['partial', 'Partiel'], ['missed', 'Raté'], ['off', 'Pas une occurrence']] as const : [['done', 'À l’heure'], ['late', 'En retard ⏱'], ['missed', 'Non fait'], ['off', 'Pas une occurrence']] as const).map(([key, label]) =>
          <View key={key} style={styles.legendItem}><View style={[styles.dot, { backgroundColor: fill[key], borderColor: key === 'missed' ? p.danger : fill[key] }]} /><Text style={styles.secondary}>{label}</Text></View>)}
      </View>
      {scored ? <Text style={styles.secondary}>⏱ : jour validé, mais fait en retard.</Text> : null}
      <View style={styles.pair}>
        <Text style={[styles.secondary, styles.flex]}>Afficher seulement les jours d’occurrence</Text>
        <Switch value={only} onValueChange={setOnly} trackColor={{ true: p.primary, false: p.border }} />
      </View>
      {canDeclare ? <Text style={styles.secondary}>Appui long sur une date : marquage automatique. Un clic : ouvrir l’exécution.</Text> : null}
    </View>
    <View style={[styles.card, styles.hero]}>
      <Text style={styles.accent}>{priority ? 'À DÉCLARER' : 'SUIVI DU JOUR'}</Text>
      <Text style={styles.title}>{priority?.time ? 'Créneau de ' + priority.time.replace(':', ' h ') :
        active.state === 'off' ? task.endDate < today ? 'Période terminée' : 'Aucune occurrence aujourd’hui' : priority ? 'Activité du jour' : 'Journée renseignée'}</Text>
      <Text style={styles.secondary}>{next?.time ? 'Prochain créneau dans ' + (until >= 60 ? Math.floor(until / 60) + ' h ' : '') + until % 60 + ' min' :
        active.state === 'off' ? 'Retrouvez les occurrences dans le calendrier.' : slots.length > 1 ? handled + ' créneaux renseignés sur ' + slots.length : captions[active.state]}</Text>
      {priority && canDeclare ? <View style={styles.pair}>
        <View style={styles.flex}><FocusButton primary label="✓ Fait" onPress={() => onDeclare(today, priority.time || undefined, '1')} /></View>
        <View style={styles.flex}><FocusButton label="× Non fait" onPress={() => onDeclare(today, priority.time || undefined, '0')} /></View>
      </View> : null}
    </View>
    <Pressable accessibilityRole="button" onPress={() => setExtra(true)} style={styles.card}>
      <View style={styles.pair}><View style={styles.flex}><Text style={styles.heading}>Progression</Text><Text style={styles.secondary}>{model?.result.value ?? '0'} occurrences réalisées</Text></View>
        <AnimatedResult value={Math.round(model?.progress ?? 0) + ' %'} style={styles.big} onEntry /></View>
      <View style={styles.track}><View style={[styles.fill, { width: `${Math.round(model?.progress ?? 0)}%` }]} /></View>
      <View style={styles.pair}>{[[doneCount, 'Faits'], [lateCount, 'Dont en retard'], [noCount, 'Non faits']].map(([count, label]) =>
        <View key={label} style={styles.flex}><Text style={styles.heading}>{count}</Text><Text style={styles.secondary}>{label}</Text></View>)}</View>
    </Pressable>
    {times.length && active.state !== 'off' ? <>
      <Text style={styles.heading}>Créneaux du jour</Text>
      <FocusGrid items={active.rows} itemKey={(slot) => slot.time} label="Créneaux du jour" renderItem={(slot) => (
        <Pressable accessibilityRole="button" disabled={!canDeclare && !slot.point?.source.executionId}
          onPress={() => slot.point?.source.executionId ? onReport(slot.point.source.executionId) : onDeclare(today, slot.time)}
          style={styles.card}><Text style={styles.heading}>{slot.time}</Text><Text style={[styles.secondary, { color: shade[slot.state] }]}>{captions[slot.state]}</Text></Pressable>
      )} />
    </> : null}
    <FocusDetails title="Comprendre les résultats" visible={extra} onClose={() => setExtra(false)}>
      <LingFocusOverview task={task} executions={executions} />
    </FocusDetails>
  </View>;
}

const styles = StyleSheet.create({
  content: { gap: 12, minWidth: 0 },
  card: { borderWidth: 1, borderColor: p.border, backgroundColor: p.surface, borderRadius: 16, gap: 8, padding: 13, minWidth: 0 },
  hero: { borderColor: p.primary, backgroundColor: p.surfaceSecondary },
  accent: { fontSize: 13, fontWeight: '800', color: p.primary },
  title: { fontSize: 23, fontWeight: '800', color: p.text },
  heading: { fontSize: 16, fontWeight: '800', color: p.text },
  secondary: { fontSize: 14, color: p.textSecondary },
  big: { fontSize: 24, fontWeight: '800', color: p.primary },
  pair: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  flex: { flex: 1, minWidth: 0 },
  track: { height: 7, borderRadius: 10, overflow: 'hidden', backgroundColor: p.surfaceElevated },
  fill: { height: 7, backgroundColor: p.primary },
  calendarRow: { flexDirection: 'row', gap: 4 },
  weekday: { flex: 1, textAlign: 'center', fontSize: 13, color: p.textSecondary },
  day: { flex: 1, minWidth: 0, minHeight: 42, borderRadius: 8, borderWidth: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: p.surface },
  dayText: { fontSize: 13, fontWeight: '700' },
  empty: { flex: 1, minWidth: 0 },
  future: { borderStyle: 'dashed' },
  today: { borderWidth: 2 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 1 },
});
