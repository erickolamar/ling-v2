import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { DayBreakdownSheet } from '@/components/day/DayBreakdownSheet';
import { Press } from '@/components/kit/Press';
import { useDaySettings } from '@/components/day/useDaySettings';
import { activePalette as p } from '@/utils/activePalette';
import { useComfort } from '@/utils/comfort';
import { addDays, todayKey } from '@/utils/date';
import { calculateDayScore } from '@/utils/dayScore';
import { globalThreshold, hasDayScore, markOf, tallyDays, thresholdOf, type DayMark } from '@/utils/dayValidation';
import { countText, realisationDays, tallyRealisations } from '@/utils/realisations';
import type { ProgramSessionV2 } from '@/utils/reformV2';
import type { Execution, Task } from '@/utils/types';

const GLYPH: Record<DayMark, string> = { y: '✓', o: '◐', n: '✗', t: '…', '': '·' };
const colorOf = (mark: DayMark) => mark === 'y' ? p.success : mark === 'o' ? p.warning : mark === 'n' ? p.danger : p.textMuted;

/** Semaine ou mois de l'agenda : « Ma journée » (toutes les Ling ensemble) puis chaque Ling avec « X/Y jours validés ». */
export function PeriodBilan({ tasks, executions, programs, from, through }: { tasks: Task[]; executions: Execution[]; programs: Record<string, readonly ProgramSessionV2[]>; from: string; through: string }) {
  const router = useRouter();
  const settings = useDaySettings();
  const { showNumbers } = useComfort();
  const today = todayKey();
  const last = through < today ? through : today;
  const data = useMemo(() => {
    if (from > last) return null;
    const dates: string[] = [];
    for (let d = from; d <= last && dates.length < 400; d = addDays(d, 1)) dates.push(d);
    const now = new Date();
    const general = globalThreshold(settings);
    const scores = dates.map((date) => calculateDayScore(tasks, executions, date, { ...settings, excluded: [] }, now, programs));
    const closed = scores.filter((s) => s.closed && s.progress != null);
    const wholeValid = closed.filter((s) => markOf(s.progress, true, general) === 'y').length;
    const whole = { validated: wholeValid, counted: closed.length, mark: closed.length ? markOf(wholeValid / closed.length * 100, true, general) : '' as DayMark };
    const lings = tasks.filter((t) => !t.archived && !t.toolOnly && !t.consultationOnly).flatMap((task) => {
      const own = executions.filter((e) => e.taskId === task.id);
      const days = realisationDays(task, own, dates, settings, now, programs);
      if (!hasDayScore(days)) return [];
      const threshold = thresholdOf(task, settings);
      const tally = tallyDays(days, threshold);
      const real = tallyRealisations(days, threshold);
      const counted = real.unit === 'realisations' && real.due > 0;
      return tally.counted || counted ? [{ task, tally: counted ? { ...tally, mark: real.mark } : tally, text: counted ? countText(real) : `${tally.validated}/${tally.counted}` }] : [];
    }).sort((a, b) => a.task.title.localeCompare(b.task.title)).slice(0, 12);
    return { whole, lings };
  }, [tasks, executions, programs, settings, from, last]);
  if (!data || (!data.whole.counted && !data.lings.length)) return null;
  const { whole, lings } = data;
  return (
    <View style={st.card}>
      <Text style={st.k}>MA JOURNÉE · TOUTES LES LING</Text>
      <Text style={[st.big, { color: colorOf(whole.mark) }]}>{showNumbers ? `${whole.validated}/${whole.counted} journées validées` : whole.validated >= whole.counted ? 'Toutes les journées tenues' : 'Journées partiellement tenues'}</Text>
      {lings.length ? <Text style={[st.k, { marginTop: 6 }]}>PAR LING</Text> : null}
      {lings.map(({ task, tally, text }) => (
        <Press key={task.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/TaskDetailParamScreen', params: { taskId: task.id } } as never)} style={st.row}>
          <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={st.name}>{task.title}</Text></View>
          {showNumbers ? <Text style={st.qty}>{text}</Text> : null}
          <Text style={[st.mark, { color: colorOf(tally.mark) }]}>{GLYPH[tally.mark]}</Text>
        </Press>
      ))}
    </View>
  );
}

/** Jour de l'agenda : « Ma journée » en une ligne ; la toucher ouvre le pourcentage exact et les Ling qui composent le jour. */
export function DayBilanChip({ tasks, executions, programs, date }: { tasks: Task[]; executions: Execution[]; programs: Record<string, readonly ProgramSessionV2[]>; date: string }) {
  const settings = useDaySettings();
  const { showNumbers } = useComfort();
  const [open, setOpen] = useState(false);
  const score = useMemo(() => calculateDayScore(tasks, executions, date, { ...settings, excluded: [] }, new Date(), programs), [tasks, executions, programs, settings, date]);
  if (score.possible <= 0 || score.progress == null) return null;
  const mark = markOf(score.progress, score.closed, globalThreshold(settings));
  return (
    <>
      <Press accessibilityRole="button" accessibilityLabel="Voir de quoi se compose la journée" onPress={() => setOpen(true)} style={[st.card, st.chip]}>
        <View style={{ flex: 1 }}><Text style={st.k}>MA JOURNÉE · TOUTES LES LING</Text>
          <Text style={[st.big, { color: colorOf(mark) }]}>{GLYPH[mark]} {showNumbers ? `${Math.round(score.progress)} %` : mark === 'y' ? 'Journée tenue' : mark === 't' ? 'En cours' : 'Journée partielle'}</Text></View>
        <Text style={st.qty}>Détail ›</Text>
      </Press>
      {open ? <DayBreakdownSheet date={date} tasks={tasks} executions={executions} programs={programs} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

const st = StyleSheet.create({
  chip: { alignItems: 'center', flexDirection: 'row' },
  card: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 16, borderWidth: 1, gap: 5, padding: 14 },
  k: { color: p.textMuted, fontSize: 11, fontWeight: '800', letterSpacing: 0.7 },
  big: { fontSize: 18, fontWeight: '800' },
  row: { alignItems: 'center', borderTopColor: p.border, borderTopWidth: 1, flexDirection: 'row', gap: 9, minHeight: 42, paddingVertical: 6 },
  name: { color: p.text, fontSize: 14, fontWeight: '800' },
  qty: { color: p.textMuted, fontSize: 12.5, fontWeight: '700' },
  mark: { fontSize: 15, fontWeight: '800', minWidth: 18, textAlign: 'center' },
});
