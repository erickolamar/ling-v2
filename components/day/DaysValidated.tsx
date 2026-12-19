import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { DateSheet } from '@/components/DateSheet';
import { useDaySettings } from '@/components/day/useDaySettings';
import { OptionsSheet } from '@/components/kit/OptionsSheet';
import { Press } from '@/components/kit/Press';
import { ThresholdSheet } from '@/components/ThresholdSheet';
import { activePalette as p } from '@/utils/activePalette';
import { useComfort } from '@/utils/comfort';
import { addDays, dateKeyToDate, todayKey } from '@/utils/date';
import type { DayScoreSettings } from '@/utils/dayScore';
import {
  LOW_LIMIT, SPAN_SENTENCE, hasDayScore, lingDays, monthDates, monthKeyOf, tallyDays, tallyText, thresholdOf, validationUnitOf, weeksOf, type DayMark, type DayTally, type LingDay,
} from '@/utils/dayValidation';
import { trackingLevelOf, useTrackingLevel, type TrackingLevel } from '@/utils/trackingLevel';
import { getRhythmDailyTarget, type Execution, type Task } from '@/utils/types';

const GLYPH: Record<DayMark, string> = { y: '✓', o: '◐', n: '✗', t: '…', '': '·' };
const colorOf = (mark: DayMark) => mark === 'y' ? p.success : mark === 'o' ? p.warning : mark === 'n' ? p.danger : p.textMuted;
const WEEKDAY = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const MONTH = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const fmt = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',');
const dayLabel = (date: string) => { const d = dateKeyToDate(date); return `${WEEKDAY[d.getDay()]} ${d.getDate()}`; };
const monthLabel = (key: string) => new Date(`${key}-01T12:00:00Z`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const shortRange = (from: string, to: string) => {
  const a = dateKeyToDate(from), b = dateKeyToDate(to);
  return a.getMonth() === b.getMonth() ? `${a.getDate()} – ${b.getDate()} ${MONTH[b.getMonth()]}` : `${a.getDate()} ${MONTH[a.getMonth()]} – ${b.getDate()} ${MONTH[b.getMonth()]}`;
};

/** Niveau de suivi effectif d'une Ling (le mode enfant impose Simple). */
export function useLingLevel(task: Task): TrackingLevel {
  const { level } = useTrackingLevel();
  const { kidMode } = useComfort();
  return kidMode ? 'simple' : trackingLevelOf(task, level);
}

/** Tous les jours de la Ling depuis son départ jusqu'à aujourd'hui (au plus 400), jugés avec le seuil de cette Ling. */
export function useLingDays(task: Task, rows: readonly Execution[], settings: DayScoreSettings) {
  const today = todayKey();
  const days = useMemo(() => {
    const start = task.startDate && task.startDate <= today ? task.startDate : today;
    const from = start < addDays(today, -399) ? addDays(today, -399) : start;
    const dates: string[] = [];
    for (let d = from; d <= today; d = addDays(d, 1)) dates.push(d);
    return lingDays(task, rows, dates, settings, new Date());
  }, [task, rows, settings, today]);
  const threshold = days[days.length - 1]?.threshold ?? thresholdOf(task, settings);
  return { days, threshold, tally: useMemo(() => tallyDays(days, threshold), [days, threshold]), today };
}

const tallyOf = (days: readonly LingDay[], threshold: number) => tallyDays(days, threshold);
const unitText = (task: Task, day: LingDay) => {
  if (!day.target) return '';
  const unit = day.unit && day.unit !== 'fois' && day.unit !== 'points' ? ` ${day.unit}` : '';
  return `${fmt(day.actual)}/${fmt(day.target)}${unit}`;
};

function Mark({ mark, size = 15 }: { mark: DayMark; size?: number }) {
  return <Text style={{ color: colorOf(mark), fontSize: size, fontWeight: '800', minWidth: 18, textAlign: 'center' }}>{GLYPH[mark]}</Text>;
}

function Legend({ threshold }: { threshold: number }) {
  return (
    <View style={st.legend}>
      <Text style={st.legendT}><Text style={{ color: p.success }}>✓</Text> plus de {threshold} %</Text>
      <Text style={st.legendT}><Text style={{ color: p.warning }}>◐</Text> {LOW_LIMIT} à {threshold} %</Text>
      <Text style={st.legendT}><Text style={{ color: p.danger }}>✗</Text> moins de {LOW_LIMIT} %</Text>
    </View>
  );
}

function TallyBig({ tally, showNumbers, noun = 'jours validés' }: { tally: DayTally; showNumbers: boolean; noun?: string }) {
  const color = colorOf(tally.mark || 't');
  if (!showNumbers) return <Text style={[st.say, { color }]}>{tally.counted ? (tally.validated >= tally.counted ? 'Tous les jours tenus' : tally.validated > 0 ? 'Une partie des jours tenue' : 'Aucun jour tenu pour l’instant') : 'Pas encore de jour fini'}</Text>;
  return tally.counted
    ? <View style={st.bigRow}><Text style={[st.big, { color }]}>{tally.validated}</Text><Text style={st.bigSub}>/{tally.counted}</Text><Text style={st.bigCap}>{noun}</Text></View>
    : <Text style={st.say}>Pas encore de jour fini</Text>;
}

/** Une ligne par jour : marque, quantité, pourcentage (Détaillé), écart (Complet). */
function DayRow({ task, day, level, showNumbers, onPress }: { task: Task; day: LingDay; level: TrackingLevel; showNumbers: boolean; onPress: () => void }) {
  const simple = level === 'simple';
  const gap = day.closed && day.target ? day.actual - day.target : null;
  return (
    <Press accessibilityRole="button" accessibilityLabel={`${dayLabel(day.date)}, ${day.mark === 'y' ? 'validé' : day.mark === 'n' ? 'raté' : day.mark === 't' ? 'en cours' : 'partiel'}`} onPress={onPress} style={st.dayRow}>
      <Text style={st.dayName}>{dayLabel(day.date)}</Text>
      <View style={st.dayRight}>
        {showNumbers && day.target ? <Text style={st.dayQty}>{unitText(task, day)}</Text> : null}
        {!simple && showNumbers && day.progress != null ? <Text style={st.dayPct}>{Math.round(day.progress)} %</Text> : null}
        {level === 'rigoureux' && showNumbers && gap != null && Math.abs(gap) > 1e-9 ? <Text style={[st.dayGap, { color: gap < 0 ? p.warning : p.success }]}>{gap > 0 ? '+' : '−'}{fmt(Math.abs(gap))}</Text> : null}
        {day.mark === 't' ? <Text style={st.dayQty}>en cours</Text> : <Mark mark={day.mark} />}
        <Text style={st.chev}>›</Text>
      </View>
    </Press>
  );
}

type View_ = { kind: 'months' } | { kind: 'month'; month: string } | { kind: 'week'; month: string; week: string };

/** Mois → semaines → jours, avec la même règle partout. */
export function PeriodSheet({ task, rows, visible, onClose, startAt, startMonth, startWeek }: { task: Task; rows: Execution[]; visible: boolean; onClose: () => void; startAt?: 'months' | 'month'; startMonth?: string; startWeek?: string }) {
  const settings = useDaySettings();
  const level = useLingLevel(task);
  const { showNumbers } = useComfort();
  const { days, threshold, today } = useLingDays(task, rows, settings);
  const unit = validationUnitOf(task);
  const months = useMemo(() => Array.from(new Set(days.map((d) => monthKeyOf(d.date)))).reverse(), [days]);
  const [view, setView] = useState<View_ | null>(null);
  const [dateOpen, setDateOpen] = useState<string | null>(null);
  const current: View_ = view ?? (startWeek && startMonth ? { kind: 'week', month: startMonth, week: startWeek } : startAt === 'months' && months.length > 1 ? { kind: 'months' } : { kind: 'month', month: startMonth ?? monthKeyOf(today) });
  const byDate = useMemo(() => new Map(days.map((d) => [d.date, d])), [days]);
  const inMonth = (month: string) => monthDates(month).map((d) => byDate.get(d)).filter((d): d is LingDay => !!d);
  const simple = level === 'simple';
  const close = () => { setView(null); onClose(); };

  let body: React.ReactNode; let title = 'Les jours'; let back: (() => void) | undefined;
  if (current.kind === 'months') {
    const all = tallyOf(days, threshold);
    title = 'Toute la période';
    body = <>
      <TallyBig tally={all} showNumbers={showNumbers} noun={unit.many} />
      {months.map((m) => { const t = tallyOf(inMonth(m), threshold); return (
        <Press key={m} accessibilityRole="button" onPress={() => setView({ kind: 'month', month: m })} style={st.dayRow}>
          <Text style={st.dayName}>{monthLabel(m)}</Text>
          <View style={st.dayRight}>{showNumbers ? <Text style={st.dayQty}>{t.counted ? `${t.validated}/${t.counted}` : '—'}</Text> : null}<Mark mark={t.mark} /><Text style={st.chev}>›</Text></View>
        </Press>); })}
    </>;
  } else if (current.kind === 'month') {
    const list = inMonth(current.month);
    const t = tallyOf(list, threshold);
    const weeks = weeksOf(list.map((d) => d.date));
    title = monthLabel(current.month);
    back = months.length > 1 ? () => setView({ kind: 'months' }) : undefined;
    body = <>
      <TallyBig tally={t} showNumbers={showNumbers} noun={unit.many} />
      {!simple && t.percent != null && showNumbers ? <Text style={st.sub}>{Math.round(t.percent)} % des jours</Text> : null}
      {weeks.map((w) => { const wt = tallyOf(list.filter((d) => w.dates.includes(d.date)), threshold); return (
        <Press key={w.key} accessibilityRole="button" onPress={() => setView({ kind: 'week', month: current.month, week: w.key })} style={st.dayRow}>
          <View><Text style={st.dayName}>Semaine {w.number}</Text><Text style={st.sub}>{shortRange(w.from, w.to)}</Text></View>
          <View style={st.dayRight}>{showNumbers ? <Text style={st.dayQty}>{wt.counted ? `${wt.validated}/${wt.counted}` : 'en cours'}</Text> : null}<Mark mark={wt.mark} /><Text style={st.chev}>›</Text></View>
        </Press>); })}
    </>;
  } else {
    const list = inMonth(current.month);
    const week = weeksOf(list.map((d) => d.date)).find((w) => w.key === current.week);
    const weekDays = list.filter((d) => week?.dates.includes(d.date));
    const t = tallyOf(weekDays, threshold);
    title = week ? `Semaine ${week.number}` : 'Semaine';
    back = () => setView({ kind: 'month', month: current.month });
    body = <>
      <TallyBig tally={t} showNumbers={showNumbers} noun={unit.many} />
      {week ? <Text style={st.sub}>{shortRange(week.from, week.to)}</Text> : null}
      {weekDays.map((d) => <DayRow key={d.date} task={task} day={d} level={level} showNumbers={showNumbers} onPress={() => setDateOpen(d.date)} />)}
    </>;
  }
  return (
    <>
      <OptionsSheet visible={visible} onClose={close} title={title}>
        <View style={{ gap: 8 }}>
          {back ? <Press accessibilityRole="button" onPress={back}><Text style={st.back}>‹ Retour</Text></Press> : null}
          {body}
          {!simple ? <Legend threshold={threshold} /> : null}
          <Text style={st.sub}>{unit.sentence}{current.kind !== 'week' ? ` ${SPAN_SENTENCE}` : ''}</Text>
        </View>
      </OptionsSheet>
      <DateSheet task={task} date={dateOpen} rows={rows} onClose={() => setDateOpen(null)} />
    </>
  );
}

/** Résumé d'un mois affiché dans un calendrier : « X/Y jours validés » puis ses semaines (toucher une semaine : ses jours). */
export function MonthSummary({ task, rows, month }: { task: Task; rows: Execution[]; month: string }) {
  const settings = useDaySettings();
  const level = useLingLevel(task);
  const { showNumbers } = useComfort();
  const { days, threshold } = useLingDays(task, rows, settings);
  const unit = validationUnitOf(task);
  const [open, setOpen] = useState<string | null | false>(false);
  if (!hasDayScore(days)) return null;
  const list = days.filter((d) => monthKeyOf(d.date) === month);
  if (!list.length) return null;
  const tally = tallyOf(list, threshold);
  const weeks = weeksOf(list.map((d) => d.date));
  return (
    <View style={st.card}>
      <PeriodSheet task={task} rows={rows} visible={open !== false} onClose={() => setOpen(false)} startMonth={month} startWeek={open || undefined} />
      <Text style={st.k}>{unit.many.toUpperCase()} · {monthLabel(month).toUpperCase()}</Text>
      <TallyBig tally={tally} showNumbers={showNumbers} noun={unit.many} />
      {level !== 'simple' && tally.percent != null && showNumbers ? <Text style={st.sub}>{Math.round(tally.percent)} % des jours</Text> : null}
      {weeks.map((w) => { const wt = tallyOf(list.filter((d) => w.dates.includes(d.date)), threshold); return (
        <Press key={w.key} accessibilityRole="button" onPress={() => setOpen(w.key)} style={st.dayRow}>
          <View><Text style={st.dayName}>Semaine {w.number}</Text><Text style={st.sub}>{shortRange(w.from, w.to)}</Text></View>
          <View style={st.dayRight}>{showNumbers ? <Text style={st.dayQty}>{wt.counted ? `${wt.validated}/${wt.counted}` : 'en cours'}</Text> : null}<Mark mark={wt.mark} /><Text style={st.chev}>›</Text></View>
        </Press>); })}
    </View>
  );
}

/** Explication facultative : pourquoi ce jour est validé, partiel ou raté. */
export function WhySheet({ task, visible, onClose, onThreshold, onHistory }: { task: Task; visible: boolean; onClose: () => void; onThreshold: () => void; onHistory?: () => void }) {
  const settings = useDaySettings();
  const level = useLingLevel(task);
  const threshold = thresholdOf(task, settings);
  const target = task.reporting.frequency === 'daily' ? getRhythmDailyTarget(task) : 0;
  const minimum = target ? (threshold >= 100 ? target : Math.min(target, Math.floor(threshold * target / 100 + 1e-9) + 1)) : 0;
  const kindUnit = validationUnitOf(task);
  const unit = task.trackingType === 'chronometer' ? ' min' : task.valueConfig.valueUnit?.trim() ? ` ${task.valueConfig.valueUnit.trim()}` : '';
  return (
    <OptionsSheet visible={visible} onClose={onClose} title="Pourquoi ?">
      <View style={{ gap: 9 }}>
        <View style={st.card}>
          <Text style={st.t}>{kindUnit.sentence}</Text>
          <Text style={st.t}>Un jour est <Text style={st.b}>validé</Text> quand tu dépasses {threshold} % de ce qui est prévu ce jour-là{target && minimum ? ` : pour ${fmt(target)}${unit}, il faut ${fmt(minimum)}${unit}` : ''}.</Text>
          <Text style={st.t}>Entre {LOW_LIMIT} % et {threshold} %, le jour est <Text style={st.b}>partiel</Text>. En dessous de {LOW_LIMIT} %, il est <Text style={st.b}>raté</Text>. Le jour en cours reste « en cours » jusqu’à la fin du jour.</Text>
        </View>
        <View style={st.card}><Text style={st.k}>UNE SEMAINE, UN MOIS</Text><Text style={st.t}>{SPAN_SENTENCE}</Text></View>
        {level !== 'simple' ? <View style={st.card}><Text style={st.k}>LE RYTHME</Text><Text style={st.t}>L’avance ou le retard se mesure à part, selon le réglage « Rattrapage ». Il ne change jamais un ✓ ou un ✗.</Text></View> : null}
        <View style={st.row}>
          <Press accessibilityRole="button" onPress={() => { onClose(); setTimeout(onThreshold, 250); }} style={st.tile}><Text style={st.tileT}>Régler le seuil</Text><Text style={st.tileH}>{threshold} % pour cette Ling</Text></Press>
          {onHistory ? <Press accessibilityRole="button" onPress={() => { onClose(); onHistory(); }} style={st.tile}><Text style={st.tileT}>Voir mes exécutions</Text><Text style={st.tileH}>le détail</Text></Press> : null}
        </View>
      </View>
    </OptionsSheet>
  );
}

/**
 * Réponse claire d'abord : « X/Y jours validés ». Le jour en cours, la liste (mois → semaines → jours) et « Pourquoi ? » viennent ensuite.
 * Ne s'affiche pas pour les Ling sans pourcentage de jour (budget, rechute, « éviter »).
 */
export function DaysValidatedCard({ task, rows, onHistory }: { task: Task; rows: Execution[]; onHistory?: () => void }) {
  const settings = useDaySettings();
  const level = useLingLevel(task);
  const { showNumbers } = useComfort();
  const { days, threshold, tally, today } = useLingDays(task, rows, settings);
  const [list, setList] = useState(false);
  const [why, setWhy] = useState(false);
  const [thr, setThr] = useState(false);
  if (!hasDayScore(days)) return null;
  const todayDay = days.find((d) => d.date === today);
  const unitKind = validationUnitOf(task);
  const simple = level === 'simple';
  const partial = days.filter((d) => d.closed && d.mark === 'o').length;
  const missed = days.filter((d) => d.closed && d.mark === 'n').length;
  const bar = todayDay?.progress != null ? Math.min(100, todayDay.progress) : null;
  return (
    <View style={st.wrap}>
      <ThresholdSheet task={task} settings={settings} visible={thr} onClose={() => setThr(false)} />
      <PeriodSheet task={task} rows={rows} visible={list} onClose={() => setList(false)} startAt="months" />
      <WhySheet task={task} visible={why} onClose={() => setWhy(false)} onThreshold={() => setThr(true)} onHistory={onHistory} />
      <Press accessibilityRole="button" accessibilityLabel="Voir les jours" onPress={() => setList(true)} style={st.card}>
        <Text style={st.k}>RESPECT DU RYTHME · {unitKind.many.toUpperCase()}</Text>
        <TallyBig tally={tally} showNumbers={showNumbers} noun={unitKind.many} />
        {tally.counted && !simple ? <Text style={st.sub}>{[partial ? `${partial} jour${partial > 1 ? 's' : ''} partiel${partial > 1 ? 's' : ''}` : '', missed ? `${missed} jour${missed > 1 ? 's' : ''} raté${missed > 1 ? 's' : ''}` : ''].filter(Boolean).join(', ') || 'Tous les jours sont validés.'}</Text> : null}
        {tally.counted && simple && showNumbers ? <Text style={st.sub}>{tally.validated >= tally.counted ? 'Parole tenue chaque jour.' : `Vous avez tenu parole ${tallyText(tally)}.`}</Text> : null}
        {!simple ? <Legend threshold={threshold} /> : null}
        {todayDay && todayDay.progress != null && !todayDay.closed ? (
          <View style={{ gap: 5, marginTop: 4 }}>
            <View style={st.todayRow}><Text style={st.todayT}>Aujourd’hui · {todayDay.mark === 'y' ? 'validé' : 'en cours'}</Text>{showNumbers && todayDay.target ? <Text style={st.todayT}>{unitText(task, todayDay)}</Text> : null}</View>
            {bar != null ? <View style={st.track}><View style={[st.fill, { width: `${bar}%`, backgroundColor: todayDay.mark === 'y' ? p.success : p.primary }]} /></View> : null}
          </View>
        ) : null}
      </Press>
      <View style={st.row}>
        <Press accessibilityRole="button" onPress={() => setList(true)}><Text style={st.link}>Voir les jours ›</Text></Press>
        <Press accessibilityRole="button" onPress={() => setWhy(true)}><Text style={st.link}>Pourquoi ? ›</Text></Press>
      </View>
      {level === 'rigoureux' ? (
        <View style={st.row}>
          <Press accessibilityRole="button" onPress={() => setThr(true)} style={st.tile}><Text style={st.tileT}>Régler le seuil</Text><Text style={st.tileH}>{threshold} % pour cette Ling</Text></Press>
        </View>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { gap: 6 },
  card: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 16, borderWidth: 1, gap: 6, padding: 14 },
  k: { color: p.textMuted, fontSize: 11, fontWeight: '800', letterSpacing: 0.7 },
  t: { color: p.text, fontSize: 14, fontWeight: '600', lineHeight: 20 },
  b: { fontWeight: '800' },
  sub: { color: p.textMuted, fontSize: 12.5, fontWeight: '600', lineHeight: 17 },
  say: { fontSize: 20, fontWeight: '800' },
  bigRow: { alignItems: 'baseline', flexDirection: 'row', gap: 4 },
  big: { fontSize: 44, fontWeight: '800', lineHeight: 48 },
  bigSub: { color: p.textMuted, fontSize: 22, fontWeight: '800' },
  bigCap: { color: p.textSecondary, fontSize: 14, fontWeight: '700', marginLeft: 6 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  legendT: { color: p.textMuted, fontSize: 11.5, fontWeight: '700' },
  todayRow: { flexDirection: 'row', justifyContent: 'space-between' },
  todayT: { color: p.text, fontSize: 13.5, fontWeight: '800' },
  track: { backgroundColor: p.surfaceSecondary, borderRadius: 4, height: 7, overflow: 'hidden' },
  fill: { borderRadius: 4, height: 7 },
  row: { flexDirection: 'row', gap: 8, justifyContent: 'center' },
  link: { color: p.primary, fontSize: 13.5, fontWeight: '800', paddingHorizontal: 8, paddingVertical: 4 },
  back: { color: p.primary, fontSize: 13.5, fontWeight: '800' },
  dayRow: { alignItems: 'center', borderTopColor: p.border, borderTopWidth: 1, flexDirection: 'row', justifyContent: 'space-between', minHeight: 44, paddingVertical: 6 },
  dayName: { color: p.text, fontSize: 14, fontWeight: '800' },
  dayRight: { alignItems: 'center', flexDirection: 'row', gap: 9 },
  dayQty: { color: p.textMuted, fontSize: 12.5, fontWeight: '700' },
  dayPct: { color: p.textMuted, fontSize: 12, fontWeight: '700', minWidth: 36, textAlign: 'right' },
  dayGap: { fontSize: 12, fontWeight: '800', minWidth: 28, textAlign: 'right' },
  chev: { color: p.textMuted, fontSize: 16 },
  tile: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 14, borderWidth: 1, flex: 1, gap: 3, padding: 11 },
  tileT: { color: p.text, fontSize: 13.5, fontWeight: '800' },
  tileH: { color: p.textMuted, fontSize: 11.5, fontWeight: '600' },
});
