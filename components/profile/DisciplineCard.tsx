import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';

import { useAuth } from '@/providers/AuthProvider';
import { subscribeAllExecutions, subscribeTasks } from '@/services/tasksService';
import { activePalette as p } from '@/utils/activePalette';
import { addDays, todayKey } from '@/utils/date';
import { calculateDayScore, defaultDayScoreSettings } from '@/utils/dayScore';
import { DISCIPLINE_LEVELS, disciplineSummary } from '@/utils/discipline';
import type { Execution, Task } from '@/utils/types';

import { cardLook } from '@/components/kit/elevation';
const GOOD = '#2E8B57';
const BAD = '#C23B4E';
const DAYS = 30;

/** « Ma discipline » : niveau, courbe sur 30 jours avec les périodes de baisse, progression par semaine, analyses. */
export function DisciplineCard({ width, simple = false }: { width: number; simple?: boolean }) {
  const { user } = useAuth();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [executions, setExecutions] = useState<Execution[]>([]);
  useEffect(() => {
    if (!user) return undefined;
    const a = subscribeTasks(setTasks, () => undefined);
    const b = subscribeAllExecutions(setExecutions, () => undefined);
    return () => { a(); b(); };
  }, [user]);

  const today = todayKey();
  const points = useMemo(() => {
    const own = executions.filter((row) => row.ownerId === user?.uid);
    return Array.from({ length: DAYS }, (_, i) => {
      const date = addDays(today, i - (DAYS - 1));
      const score = calculateDayScore(tasks, own, date, defaultDayScoreSettings, new Date());
      const value = score.rhythm ?? score.progress;
      return { date, value: value == null ? null : Math.round(value) };
    });
  }, [tasks, executions, today, user?.uid]);
  const sum = useMemo(() => disciplineSummary(points), [points]);

  const w = Math.max(240, width - 56), h = 96;
  const x = (i: number) => 6 + (i / (DAYS - 1)) * (w - 12);
  const y = (v: number) => h - 8 - (Math.min(100, v) / 100) * (h - 18);
  let path = '', pen = false;
  points.forEach((pt, i) => { if (pt.value == null) { pen = false; return; } path += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(pt.value).toFixed(1)} `; pen = true; });

  return (
    <View style={s.card}>
      <View style={s.head}>
        <Text style={s.title}>{simple ? 'Ma parole' : 'Ma discipline'}</Text>
        <View style={s.badge}><Text style={s.badgeText}>{sum.level.label}</Text></View>
      </View>
      {simple ? <Text style={s.say}>{sum.streak > 0 ? `Vous tenez parole : ${sum.streak} jour${sum.streak > 1 ? 's' : ''} de suite.` : 'Un jour après l’autre, vous tenez parole.'}</Text> : <Text style={s.big}>{sum.average == null ? '—' : `${sum.average} %`}<Text style={s.bigSub}>  de rythme sur 30 jours</Text></Text>}
      <View style={s.ladder}>
        {DISCIPLINE_LEVELS.map((level, i) => (
          <View key={level.id} style={s.step}>
            <View style={[s.bar, i <= sum.index && { backgroundColor: p.primary }]} />
            <Text style={[s.stepText, i === sum.index && { color: p.text, fontWeight: '800' }]}>{level.label}</Text>
          </View>
        ))}
      </View>
      {simple ? null : <>
      {sum.next ? <Text style={s.hint}>Encore {sum.toNext} points pour devenir « {sum.next.label} ».</Text> : <Text style={s.hint}>Niveau maximal atteint. Gardez le rythme.</Text>}

      <Svg width="100%" height={h} viewBox={`0 0 ${w} ${h}`}>
        {sum.declines.map((d) => <Rect key={d.from} x={x(d.from) - 4} y={0} width={x(d.to) - x(d.from) + 8} height={h} rx={6} fill="rgba(194,59,78,0.12)" />)}
        <Line x1={0} x2={w} y1={y(80)} y2={y(80)} stroke={p.border} strokeDasharray="4 4" />
        {path ? <Path d={path.trim()} fill="none" stroke={p.primary} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" /> : null}
        {points.map((pt, i) => (i === DAYS - 1 && pt.value != null ? <Circle key={i} cx={x(i)} cy={y(pt.value)} r={4} fill={p.primary} /> : null))}
      </Svg>
      <View style={s.axis}><Text style={s.axisText}>il y a 30 j</Text>{sum.declines.length ? <Text style={[s.axisText, { color: BAD }]}>■ baisses</Text> : null}<Text style={s.axisText}>aujourd’hui</Text></View>

      <Text style={s.section}>Progression par semaine</Text>
      {sum.weeks.map((week) => (
        <View key={week.label} style={s.weekRow}>
          <Text style={s.weekLabel}>{week.label}</Text>
          <Text style={s.weekValue}>{week.average == null ? '—' : `${Math.round(week.average)} %`}</Text>
          <View style={s.delta}>
            {week.delta == null ? null : (
              <>
                <Ionicons name={week.delta >= 0 ? 'trending-up' : 'trending-down'} size={14} color={week.delta >= 0 ? GOOD : BAD} />
                <Text style={[s.deltaText, { color: week.delta >= 0 ? GOOD : BAD }]}>{week.delta > 0 ? '+' : ''}{week.delta} pts</Text>
              </>
            )}
          </View>
        </View>
      ))}

      <Text style={s.section}>Analyses</Text>
      {sum.best ? <Text style={s.line}>Votre meilleur jour : <Text style={s.strong}>{sum.best.day}</Text> ({sum.best.value} %).</Text> : null}
      {sum.worst && sum.worst.day !== sum.best?.day ? <Text style={s.line}>Le plus fragile : <Text style={s.strong}>{sum.worst.day}</Text> ({sum.worst.value} %).</Text> : null}
      <Text style={s.line}>{sum.streak > 0 ? `${sum.streak} jour${sum.streak > 1 ? 's' : ''} de suite au-dessus de 80 %.` : 'Pas de série en cours au-dessus de 80 %.'}</Text>
      {sum.declines.length ? <Text style={s.line}>{sum.declines.length} période{sum.declines.length > 1 ? 's' : ''} de baisse sur 30 jours (2 jours ou plus sous 50 %).</Text> : null}
      </>}
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: p.surface, borderColor: p.border, borderWidth: 1, borderRadius: 16, padding: 14, gap: 6, ...cardLook(1) },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: p.text, fontSize: 16, fontWeight: '800' },
  badge: { backgroundColor: p.primaryContainer, borderRadius: 99, paddingHorizontal: 12, paddingVertical: 4 },
  badgeText: { color: p.primary, fontWeight: '800', fontSize: 12.5 },
  big: { color: p.text, fontSize: 34, fontWeight: '800', letterSpacing: -1 },
  bigSub: { color: p.textMuted, fontSize: 12.5, fontWeight: '600', letterSpacing: 0 },
  ladder: { flexDirection: 'row', gap: 6, marginTop: 4 },
  step: { flex: 1, gap: 4 },
  bar: { height: 6, borderRadius: 3, backgroundColor: p.surfaceSecondary },
  stepText: { color: p.textMuted, fontSize: 10.5, fontWeight: '600', textAlign: 'center' },
  say: { color: p.text, fontSize: 16, fontWeight: '800' },
  hint: { color: p.textSecondary, fontSize: 12.5, marginBottom: 6 },
  axis: { flexDirection: 'row', justifyContent: 'space-between' },
  axisText: { color: p.textMuted, fontSize: 10.5 },
  section: { color: p.textMuted, fontSize: 11.5, fontWeight: '800', letterSpacing: 0.4, textTransform: 'uppercase', marginTop: 10 },
  weekRow: { flexDirection: 'row', alignItems: 'center', minHeight: 30 },
  weekLabel: { flex: 1, color: p.text, fontSize: 13.5, fontWeight: '600' },
  weekValue: { color: p.text, fontSize: 14.5, fontWeight: '800', width: 56, textAlign: 'right' },
  delta: { width: 78, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 3 },
  deltaText: { fontSize: 12, fontWeight: '800' },
  line: { color: p.textSecondary, fontSize: 13.5, lineHeight: 19 },
  strong: { color: p.text, fontWeight: '800' },
});
