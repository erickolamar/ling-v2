import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';

import { DateSheet } from '@/components/DateSheet';
import { aggOf, useLingDays } from '@/components/day/DaysValidated';
import { useDaySettings } from '@/components/day/useDaySettings';
import { Press } from '@/components/kit/Press';
import { activePalette as p } from '@/utils/activePalette';
import { useComfort } from '@/utils/comfort';
import { addDays, dateKeyToDate } from '@/utils/date';
import { hasDayScore, monthDates, monthKeyOf, type DayMark } from '@/utils/dayValidation';
import type { Execution, Task } from '@/utils/types';

const GLYPH: Record<DayMark, string> = { y: '✓', o: '◐', n: '✗', t: '…', '': '' };
const colorOf = (mark: DayMark) => mark === 'y' ? p.success : mark === 'o' ? p.warning : mark === 'n' ? p.danger : p.textMuted;
const monthName = (key: string) => { const t = new Date(`${key}-01T12:00:00Z`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' }); return t.charAt(0).toUpperCase() + t.slice(1); };
const mondayOffset = (date: string) => (dateKeyToDate(date).getDay() + 6) % 7;
const shiftMonth = (key: string, by: number) => { const [y, m] = key.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + by, 1)); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`; };
const DAY_NAMES = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

/**
 * Tableau de bord Complet : au lieu de la courbe d'abord, un carré de statut (un carré par jour, avec sa marque).
 * On balaie vers la gauche dans la carte (ou on touche l'onglet) pour la courbe : réalisé contre attendu au rythme.
 */
export function StatusCurve({ task, rows, curve }: { task: Task; rows: Execution[]; curve: React.ReactNode }) {
  const settings = useDaySettings();
  const { showNumbers } = useComfort();
  const { days, threshold, real, today } = useLingDays(task, rows, settings);
  const [tab, setTab] = useState<0 | 1>(0);
  const [width, setWidth] = useState(0);
  const [month, setMonth] = useState(monthKeyOf(today));
  const [mode, setMode] = useState<'month' | 'week'>('month');
  const [weekEnd, setWeekEnd] = useState(today);
  const [dateOpen, setDateOpen] = useState<string | null>(null);
  const pager = useRef<ScrollView>(null);
  if (!hasDayScore(days)) return <>{curve}</>;
  const byDate = new Map(days.map((d) => [d.date, d]));
  const list = monthDates(month).map((d) => byDate.get(d)).filter((d) => !!d) as typeof days;
  const m = aggOf(list, threshold);
  const weekDates = Array.from({ length: 7 }, (_, i) => addDays(weekEnd, i - 6));
  const w = aggOf(weekDates.map((d) => byDate.get(d)).filter((d) => !!d) as typeof days, threshold);
  const shown = mode === 'month' ? m : w;
  const goTab = (t: 0 | 1) => { setTab(t); pager.current?.scrollTo({ x: t * width, animated: true }); };
  const gap = real.unit === 'realisations' ? real.done - real.due : null;
  const onLayout = (e: LayoutChangeEvent) => setWidth(Math.max(0, e.nativeEvent.layout.width - 30));
  const lead = monthDates(month)[0] ? mondayOffset(monthDates(month)[0]) : 0;
  const cells: (string | null)[] = [...Array(lead).fill(null), ...monthDates(month)];
  const title = mode === 'month' ? monthName(month) : `Semaine du ${dateKeyToDate(weekDates[0]).getDate()} au ${dateKeyToDate(weekDates[6]).getDate()}`;
  return (
    <View style={st.card} onLayout={onLayout}>
      <DateSheet task={task} date={dateOpen} rows={rows} onClose={() => setDateOpen(null)} />
      <View style={st.tabs}>
        {(['Statut', 'Courbe'] as const).map((label, i) => (
          <Press key={label} accessibilityRole="tab" accessibilityState={{ selected: tab === i }} onPress={() => goTab(i as 0 | 1)} style={[st.tab, tab === i && st.tabOn]}>
            <Text style={[st.tabT, tab === i && st.tabTOn]}>{label}</Text>
          </Press>
        ))}
      </View>
      <ScrollView ref={pager} horizontal pagingEnabled showsHorizontalScrollIndicator={false} nestedScrollEnabled scrollEventThrottle={16}
        onMomentumScrollEnd={(e) => setTab(Math.round(e.nativeEvent.contentOffset.x / Math.max(1, width)) ? 1 : 0)}>
        <View style={{ width: width || undefined, gap: 8, minWidth: width ? undefined : 260 }}>
          <View style={st.head}>
            <Press accessibilityRole="button" accessibilityLabel="Mois précédent" onPress={() => (mode === 'month' ? setMonth(shiftMonth(month, -1)) : setWeekEnd(addDays(weekEnd, -7)))}><Text style={st.arrow}>‹</Text></Press>
            <View style={{ flex: 1 }}>
              <Text style={st.title}>{title}</Text>
              <Text style={[st.sum, { color: colorOf(shown.mark) }]}>{showNumbers ? `${shown.text}${shown.noun ? ` ${shown.noun}` : ''}${shown.r.percent != null ? ` · ${Math.round(shown.r.percent)} %` : ''} ${GLYPH[shown.mark]}` : GLYPH[shown.mark]}</Text>
            </View>
            <Press accessibilityRole="button" accessibilityLabel="Mois suivant" onPress={() => (mode === 'month' ? setMonth(shiftMonth(month, 1)) : setWeekEnd(addDays(weekEnd, 7) > today ? today : addDays(weekEnd, 7)))}><Text style={st.arrow}>›</Text></Press>
          </View>
          {mode === 'month' ? (
            <>
              <View style={st.grid}>{DAY_NAMES.map((n, i) => <Text key={i} style={st.dn}>{n}</Text>)}</View>
              <View style={st.grid}>
                {cells.map((d, i) => {
                  const day = d ? byDate.get(d) : undefined;
                  return (
                    <View key={d ?? `e${i}`} style={st.cellBox}>
                      {d ? (
                        <Press accessibilityRole="button" accessibilityLabel={`${dateKeyToDate(d).getDate()}`} onPress={() => day && setDateOpen(d)}
                          style={[st.cell, day?.mark ? { backgroundColor: colorOf(day.mark) + '22', borderColor: colorOf(day.mark) } : null, d === today && st.cellToday]}>
                          <Text style={st.cellN}>{dateKeyToDate(d).getDate()}</Text>
                          <Text style={[st.cellM, { color: colorOf(day?.mark ?? '') }]}>{day?.excluded ? '–' : day ? GLYPH[day.mark] : ''}</Text>
                        </Press>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            </>
          ) : (
            <View style={st.week}>
              {weekDates.map((d) => {
                const day = byDate.get(d);
                return (
                  <Press key={d} accessibilityRole="button" onPress={() => day && setDateOpen(d)} style={[st.wcell, day?.mark ? { borderColor: colorOf(day.mark), backgroundColor: colorOf(day.mark) + '22' } : null]}>
                    <Text style={st.cellN}>{DAY_NAMES[mondayOffset(d)]} {dateKeyToDate(d).getDate()}</Text>
                    <Text style={[st.wM, { color: colorOf(day?.mark ?? '') }]}>{day ? GLYPH[day.mark] : ''}</Text>
                    {showNumbers && day?.countable ? <Text style={st.cellN}>{day.done}/{day.due}</Text> : null}
                  </Press>
                );
              })}
            </View>
          )}
          <View style={st.foot}>
            <Text style={st.legend}><Text style={{ color: p.success }}>✓</Text> validé  <Text style={{ color: p.warning }}>◐</Text> partiel  <Text style={{ color: p.danger }}>✗</Text> raté</Text>
            <View style={st.toggle}>
              {(['month', 'week'] as const).map((k) => (
                <Press key={k} accessibilityRole="button" onPress={() => setMode(k)} style={[st.tg, mode === k && st.tgOn]}><Text style={[st.tgT, mode === k && st.tgTOn]}>{k === 'month' ? 'Mois' : 'Semaine'}</Text></Press>
              ))}
            </View>
          </View>
        </View>
        <View style={{ width: width || undefined, gap: 6, minWidth: width ? undefined : 260 }}>
          {curve}
          {gap != null && showNumbers ? <Text style={[st.sum, { color: gap < 0 ? p.warning : p.success }]}>Écart au rythme : {gap > 0 ? '+' : gap < 0 ? '−' : ''}{Math.abs(gap)}</Text> : null}
          <Text style={st.legend}>Réalisé (trait plein) contre attendu au rythme (pointillé).</Text>
        </View>
      </ScrollView>
      <View style={st.dots}>{[0, 1].map((i) => <View key={i} style={[st.dot, tab === i && st.dotOn]} />)}</View>
    </View>
  );
}

const st = StyleSheet.create({
  card: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 16, borderWidth: 1, gap: 10, overflow: 'hidden', padding: 14 },
  tabs: { flexDirection: 'row', gap: 6 },
  tab: { alignItems: 'center', borderRadius: 999, flex: 1, paddingVertical: 7 },
  tabOn: { backgroundColor: p.primary },
  tabT: { color: p.textMuted, fontSize: 13, fontWeight: '800' },
  tabTOn: { color: p.primaryText },
  head: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  arrow: { color: p.primary, fontSize: 26, fontWeight: '800', paddingHorizontal: 8 },
  title: { color: p.text, fontSize: 15, fontWeight: '800' },
  sum: { fontSize: 13.5, fontWeight: '800' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  dn: { color: p.textMuted, fontSize: 11, fontWeight: '800', textAlign: 'center', width: `${100 / 7}%` },
  cellBox: { padding: 2, width: `${100 / 7}%` },
  cell: { alignItems: 'center', aspectRatio: 1, borderColor: p.border, borderRadius: 8, borderWidth: 1, justifyContent: 'center' },
  cellToday: { borderWidth: 2 },
  cellN: { color: p.textSecondary, fontSize: 10.5, fontWeight: '700' },
  cellM: { fontSize: 13, fontWeight: '800' },
  week: { flexDirection: 'row', gap: 4 },
  wcell: { alignItems: 'center', borderColor: p.border, borderRadius: 10, borderWidth: 1, flex: 1, gap: 2, paddingVertical: 10 },
  wM: { fontSize: 18, fontWeight: '800' },
  foot: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  legend: { color: p.textMuted, fontSize: 11.5, fontWeight: '700' },
  toggle: { flexDirection: 'row', gap: 4 },
  tg: { borderColor: p.border, borderRadius: 999, borderWidth: 1, paddingHorizontal: 11, paddingVertical: 5 },
  tgOn: { backgroundColor: p.primary, borderColor: p.primary },
  tgT: { color: p.textMuted, fontSize: 12, fontWeight: '800' },
  tgTOn: { color: p.primaryText },
  dots: { flexDirection: 'row', gap: 6, justifyContent: 'center' },
  dot: { backgroundColor: p.border, borderRadius: 4, height: 6, width: 6 },
  dotOn: { backgroundColor: p.primary, width: 16 },
});
