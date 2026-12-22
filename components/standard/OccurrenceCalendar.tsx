import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { OptionsSheet } from '@/components/kit/OptionsSheet';
import { Press } from '@/components/kit/Press';
import { activePalette as p } from '@/utils/activePalette';
import { isTaskPlannedOnDate, plannedExecutionTimesOnDate } from '@/utils/dailyProgress';
import { addDays, dateKeyToDate, formatHumanDate, todayKey } from '@/utils/date';
import { unitOfTask } from '@/utils/appreciation';
import { quantityText, withUnit } from '@/utils/quantityFacts';
import type { FollowLevel } from '@/utils/followLevel';
import type { RealDay } from '@/utils/realisations';
import { resolveDay } from '@/utils/scheduleRules';
import { isSuspendedOn } from '@/utils/suspensions';
import type { Task } from '@/utils/types';
import { hasGap, outlookOf, realisationText } from '@/utils/whereIAm';

type View3 = 'day' | 'week' | 'month';
const pad = (n: number) => String(n).padStart(2, '0');
const monthName = (key: string) => new Date(`${key}-01T12:00:00Z`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const moveMonth = (key: string, by: number) => { const d = new Date(`${key}-01T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + by); return d.toISOString().slice(0, 7); };
const mondayOf = (date: string) => addDays(date, -((dateKeyToDate(date).getDay() + 6) % 7));
const LOOK = {
  ok: { bg: p.successContainer, fg: p.success }, part: { bg: p.warningContainer, fg: p.warning }, bad: { bg: p.dangerContainer, fg: p.danger },
};
const gapText = (day: RealDay, level: FollowLevel, task: Task) => {
  if (task.trackingType === 'rechute') return 'Rechute';
  const bad = day.items.filter((item) => { if (!item.time) return false; const s = item.raw ?? item.status; return s === 'n' || (level === 'rigoureux' && (s === 'late' || s === 'off')); });
  return bad.length ? bad.map((item) => `${item.time} : ${realisationText(item).toLowerCase()}`).join(' ; ') : day.target ? `${quantityText(day.actual)} sur ${withUnit(day.target, unitOfTask(task))}` : 'Objectif du jour pas atteint';
};

/** Le calendrier des occurrences : ce qui s'est passé (Historique) ou ce qui vient (Futur), par jour, semaine ou mois. */
export function OccurrenceCalendar({ task, days, level, once, pastOnly, startMonth, onDay }: { /** Ling terminée : plus de futur. */ pastOnly?: boolean; startMonth?: string; once?: boolean; task: Task; days: readonly RealDay[]; level: FollowLevel; onDay: (date: string) => void }) {
  const today = todayKey();
  const [future, setFuture] = useState(false);
  const [view, setView] = useState<View3>('day');
  const [onlyPlanned, setOnlyPlanned] = useState(true);
  const [month, setMonth] = useState(startMonth ?? today.slice(0, 7));
  const [ahead, setAhead] = useState<string | null>(null);
  const byDate = useMemo(() => new Map(days.map((day) => [day.date, day])), [days]);
  const planned = (date: string) => date >= task.startDate && (!task.endDate || date <= task.endDate) && (once || isTaskPlannedOnDate(task, date)) && !isSuspendedOn(task, date) && resolveDay(task.scheduleRules ?? [], date, 1).source !== 'exclusion';
  const first = month <= task.startDate.slice(0, 7);
  const last = !!task.endDate && month >= task.endDate.slice(0, 7);

  const cells = useMemo(() => {
    const [year, m] = month.split('-').map(Number);
    const count = new Date(Date.UTC(year, m, 0)).getUTCDate();
    const lead = (dateKeyToDate(`${month}-01`).getDay() + 6) % 7;
    return [...Array.from({ length: lead }, () => null), ...Array.from({ length: count }, (_, i) => `${month}-${pad(i + 1)}`)];
  }, [month]);

  const cell = (date: string | null, index: number) => {
    if (!date) return <View key={`v${index}`} style={st.cell} />;
    const n = Number(date.slice(8));
    const isToday = date === today;
    const on = planned(date);
    if (!on && onlyPlanned) return <View key={date} style={st.cell} />;
    const day = byDate.get(date);
    let look: (typeof LOOK)['ok'] | null = null; let glyph = ''; let word = on ? 'à venir' : 'pas une occurrence';
    if (!future && on && day?.closed && day.progress != null && !day.excluded && level !== 'sans_suivi') {
      if (day.mark === 'y') { look = LOOK.ok; glyph = '✓'; word = 'validé'; } else if (day.mark === 'o') { look = LOOK.part; glyph = '◐'; word = 'partiel'; } else if (day.mark === 'n') { look = LOOK.bad; glyph = '✕'; word = 'raté'; } else word = 'pas évalué';
    } else if (!future && isToday) { glyph = day?.mark === 'y' ? '✓' : ''; word = 'aujourd’hui'; } else if (future && on && date > today && level !== 'libre' && level !== 'sans_suivi') {
      const { state } = outlookOf(days, level, date);
      look = state === 'danger' ? LOOK.bad : state === 'risk' ? LOOK.part : LOOK.ok; glyph = state === 'danger' ? '!' : state === 'risk' ? '◐' : '✓'; word = state === 'danger' ? 'en danger' : state === 'risk' ? 'à risque' : 'couvert';
    }
    const open = on && (future ? date >= today : true);
    return (
      <Press key={date} accessibilityRole="button" accessibilityLabel={`${formatHumanDate(date)}, ${word}`} disabled={!open} onPress={() => (date > today ? setAhead(date) : onDay(date))}
        style={[st.cell, st.box, look && { backgroundColor: look.bg, borderColor: look.fg }, isToday && st.today]}>
        <Text style={[st.num, look && { color: p.text }]}>{n}</Text>
        {glyph === '◐' ? <Ionicons name="contrast" size={16} color={look?.fg} style={{ marginVertical: 1 }} /> : glyph ? <Text style={[st.glyph, { color: look?.fg ?? p.success }]}>{glyph}</Text> : null}
      </Press>
    );
  };

  /** Semaines ou mois : on dit quels jours ont eu un écart, pas un pourcentage. */
  const periods = useMemo(() => {
    const groups = new Map<string, { label: string; dates: string[] }>();
    const add = (date: string) => {
      const key = view === 'week' ? mondayOf(date) : date.slice(0, 7);
      const g = groups.get(key) ?? { label: view === 'week' ? `Semaine du ${formatHumanDate(key)}` : monthName(key), dates: [] };
      g.dates.push(date); groups.set(key, g);
    };
    if (future) {
      const end = task.endDate && task.endDate < addDays(today, 90) ? task.endDate : addDays(today, 90);
      for (let d = addDays(today, 1); d <= end; d = addDays(d, 1)) if (planned(d)) add(d);
    } else days.forEach((day) => { if (day.closed && day.progress != null && !day.excluded) add(day.date); });
    const list = [...groups.values()];
    return (future ? list : list.reverse()).slice(0, 8);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- planned dépend de task
  }, [days, future, view, task, today]);
  const periodText = (dates: string[]) => {
    if (level === 'libre' || level === 'sans_suivi') return `${dates.length} jour${dates.length > 1 ? 's' : ''} prévu${dates.length > 1 ? 's' : ''}`;
    const bad = future ? dates.filter((d) => outlookOf(days, level, d).state !== 'ok') : dates.filter((d) => { const day = byDate.get(d); return day && hasGap(day, level); });
    if (!bad.length) return future ? 'Rien à signaler' : 'Aucun écart';
    const names = bad.slice(0, 4).map((d) => new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric' }).format(dateKeyToDate(d))).join(', ');
    return `${future ? 'Attention : ' : 'Écarts : '}${names}${bad.length > 4 ? ` et ${bad.length - 4} autre${bad.length > 5 ? 's' : ''}` : ''}`;
  };

  const outlook = ahead ? outlookOf(days, level, ahead) : null;
  const times = ahead ? plannedExecutionTimesOnDate(task, ahead) : [];
  const legend = future ? [['✓ Couvert', p.success], ['◐ Risque', p.warning], ['! Danger', p.danger]] : [['✓ Validé', p.success], ['◐ Partiel', p.warning], ['✕ Raté', p.danger]];
  return (
    <View style={st.card}>
      <OptionsSheet visible={!!ahead} onClose={() => setAhead(null)} title={ahead ? formatHumanDate(ahead) : ''}>
        <View style={{ gap: 9 }}>
          <Text style={st.body}>{once ? 'Tu peux encore le faire ce jour-là.' : times.length ? `Prévu à ${times.join(', ')}.` : 'Une occurrence est prévue ce jour-là.'}</Text>
          {outlook?.gaps.length && level !== 'libre' && level !== 'sans_suivi' ? <>
            <Text style={st.body}>Les dernières fois, ce même jour :</Text>
            {outlook.gaps.map((day) => <View key={day.date} style={st.fact}><Text style={st.factT}>{formatHumanDate(day.date)}</Text><Text style={st.muted}>{gapText(day, level, task)}</Text></View>)}
          </> : null}
        </View>
      </OptionsSheet>
      <View style={st.between}>
        {pastOnly ? <View style={st.mode}><Text style={[st.modeT, { color: p.text }]}>Historique</Text></View> : <Press accessibilityRole="button" accessibilityLabel={`${future ? 'Futur' : 'Historique'}. Changer`} onPress={() => { setFuture((v) => !v); setMonth(today.slice(0, 7)); }} style={st.mode}><Text style={st.modeT}>{future ? 'Futur' : 'Historique'} ⌄</Text></Press>}
        <View style={{ flexDirection: 'row' }}>
          {([['day', 'Jour'], ['week', 'Semaine'], ['month', 'Mois']] as const).map(([id, label]) => (
            <Press key={id} accessibilityRole="tab" accessibilityState={{ selected: view === id }} onPress={() => setView(id)} style={[st.tab, view === id && { borderBottomColor: p.primary }]}><Text style={[st.tabT, view === id && { color: p.primary }]}>{label}</Text></Press>
          ))}
        </View>
      </View>
      {view === 'day' ? <>
        <View style={st.between}>
          <Press accessibilityRole="button" accessibilityLabel="Mois précédent" disabled={first} onPress={() => setMonth((m) => moveMonth(m, -1))} style={[st.arrow, first && { opacity: 0.3 }]}><Text style={st.arrowT}>‹</Text></Press>
          <Text style={st.month}>{monthName(month)}</Text>
          <Press accessibilityRole="button" accessibilityLabel="Mois suivant" disabled={last} onPress={() => setMonth((m) => moveMonth(m, 1))} style={[st.arrow, last && { opacity: 0.3 }]}><Text style={st.arrowT}>›</Text></Press>
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {([[true, 'Jours d’occurrence'], [false, 'Tous les jours']] as const).map(([id, label]) => (
            <Press key={label} accessibilityRole="button" accessibilityState={{ selected: onlyPlanned === id }} onPress={() => setOnlyPlanned(id)} style={[st.chip, onlyPlanned === id && st.chipOn]}><Text style={[st.chipT, onlyPlanned === id && { color: p.primaryText }]}>{label}</Text></Press>
          ))}
        </View>
        <View style={st.grid}>{['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => <Text key={i} style={[st.cell, st.dow]}>{d}</Text>)}</View>
        {Array.from({ length: Math.ceil(cells.length / 7) }, (_, r) => <View key={r} style={st.grid}>{Array.from({ length: 7 }, (_x, c) => cell(cells[r * 7 + c] ?? null, r * 7 + c))}</View>)}
      </> : periods.length ? periods.map((g) => <View key={g.label} style={st.fact}><Text style={st.factT}>{g.label.charAt(0).toUpperCase() + g.label.slice(1)}</Text><Text style={st.muted}>{periodText(g.dates)}</Text></View>) : <Text style={st.muted}>{future ? 'Plus aucune occurrence à venir.' : 'Aucun jour fini pour l’instant.'}</Text>}
      {level !== 'libre' && level !== 'sans_suivi' ? <View style={st.between}>{legend.map(([label, color]) => <View key={label} style={{ alignItems: 'center', flexDirection: 'row', gap: 4 }}>{label.startsWith('◐') ? <Ionicons name="contrast" size={14} color={color} /> : null}<Text style={[st.legend, { color }]}>{label.replace('◐ ', '')}</Text></View>)}</View> : null}
      <Text style={st.muted}>{future ? 'Danger : ce jour de la semaine a eu un écart les 3 dernières fois.' : 'Touche un jour pour voir ce qui s’est passé.'}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  card: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 18, borderWidth: 1, gap: 8, padding: 13 },
  between: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  mode: { justifyContent: 'center', minHeight: 44 },
  modeT: { color: p.primary, fontSize: 17, fontWeight: '800' },
  tab: { borderBottomColor: 'transparent', borderBottomWidth: 3, justifyContent: 'center', minHeight: 44, paddingHorizontal: 8 },
  tabT: { color: p.text, fontSize: 14, fontWeight: '700' },
  arrow: { alignItems: 'center', height: 44, justifyContent: 'center', width: 44 },
  arrowT: { color: p.text, fontSize: 26, fontWeight: '700' },
  month: { color: p.text, fontSize: 16, fontWeight: '800' },
  chip: { borderColor: p.border, borderRadius: 999, borderWidth: 1, justifyContent: 'center', minHeight: 44, paddingHorizontal: 13 },
  chipOn: { backgroundColor: p.primary, borderColor: p.primary },
  chipT: { color: p.textSecondary, fontSize: 13, fontWeight: '800' },
  grid: { flexDirection: 'row', gap: 4 },
  cell: { flex: 1, minWidth: 0 },
  dow: { color: p.textMuted, fontSize: 12, fontWeight: '700', textAlign: 'center' },
  box: { alignItems: 'center', backgroundColor: p.background, borderColor: p.border, borderRadius: 11, borderWidth: 1, justifyContent: 'center', minHeight: 46 },
  today: { borderColor: p.text, borderStyle: 'dashed', borderWidth: 2 },
  num: { color: p.textSecondary, fontSize: 13, fontWeight: '700' },
  glyph: { fontSize: 15, fontWeight: '800', lineHeight: 18 },
  legend: { fontSize: 13, fontWeight: '800' },
  muted: { color: p.textMuted, fontSize: 12.5, fontWeight: '600', lineHeight: 17 },
  body: { color: p.text, fontSize: 15, fontWeight: '600', lineHeight: 21 },
  fact: { borderTopColor: p.border, borderTopWidth: 1, gap: 2, paddingVertical: 9 },
  factT: { color: p.text, fontSize: 15, fontWeight: '800' },
});
