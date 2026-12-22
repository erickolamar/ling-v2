import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { DateSheet } from '@/components/DateSheet';
import { useDaySettings } from '@/components/day/useDaySettings';
import { WhereIAmCard } from '@/components/day/WhereIAmCard';
import { OptionsSheet } from '@/components/kit/OptionsSheet';
import { Press } from '@/components/kit/Press';
import { ThresholdSheet } from '@/components/ThresholdSheet';
import { WindowSheet, windowsText } from '@/components/WindowSheet';
import { activePalette as p } from '@/utils/activePalette';
import { dayVerdict, unitOfTask } from '@/utils/appreciation';
import { fmtMin } from '@/utils/chronoStats';
import { dailyTargetOf, rhythmScale } from '@/utils/dayScore';
import { isInterval, quantityText, withUnit } from '@/utils/quantityFacts';
import { useComfort } from '@/utils/comfort';
import { addDays, dateKeyToDate, formatHumanDate, todayKey } from '@/utils/date';
import type { DayScoreSettings } from '@/utils/dayScore';
import {
  LOW_LIMIT, SPAN_FACT, SPAN_SENTENCE, hasDayScore, monthDates, monthKeyOf, tallyDays, tallyText, thresholdOf, validationUnitOf, weeksOf, type DayMark, type DayTally, type LingDay,
} from '@/utils/dayValidation';
import { clockLabel, countText, disciplineOf, realisationDays, tallyRealisations, type RealDay, type Realisation, type RealTally } from '@/utils/realisations';
import { FOLLOW_PERIODS, followLevelOf, followPeriodOf } from '@/utils/followLevel';
import { computePace } from '@/utils/rhythmPace';
import { getElapsedRhythmTarget } from '@/utils/types';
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
    return realisationDays(task, rows, dates, settings, new Date());
  }, [task, rows, settings, today]);
  const threshold = days[days.length - 1]?.threshold ?? thresholdOf(task, settings);
  return { days, threshold, tally: useMemo(() => tallyDays(days, threshold), [days, threshold]), real: useMemo(() => tallyRealisations(days, threshold), [days, threshold]), today };
}

const tallyOf = (days: readonly LingDay[], threshold: number) => tallyDays(days, threshold);
const unitText = (task: Task, day: LingDay) => {
  if (!day.target) return '';
  return task.trackingType === 'chronometer' || isInterval(task) ? `${fmtMin(day.actual)} sur ${fmtMin(day.target)}` : `${quantityText(day.actual)} sur ${withUnit(day.target, unitOfTask(task))}`;
};

function Mark({ mark, size = 15 }: { mark: DayMark; size?: number }) {
  // Le demi-rond du texte devient minuscule sur certains téléphones : on dessine l'icône.
  if (mark === 'o') return <Ionicons name="contrast" size={size} color={p.warning} style={{ minWidth: 18, textAlign: 'center' }} />;
  return <Text style={{ color: colorOf(mark), fontSize: size, fontWeight: '800', minWidth: 18, textAlign: 'center' }}>{GLYPH[mark]}</Text>;
}

/** Ce qui s'est passé ce jour-là, en une phrase : « Il a manqué 12 min ». */
function dayFactText(task: Task, rows: readonly Execution[], day: RealDay): string {
  if (day.excluded) return 'Ce jour ne compte pas.';
  const verdict = dayVerdict(task, rows.filter((row) => row.date === day.date), day);
  return verdict ? verdict.sub || (day.closed ? verdict.label : verdict.done > 0 ? 'En cours' : 'À faire aujourd’hui') : 'Rien de prévu';
}

function Legend({ threshold, plain }: { threshold: number; plain?: boolean }) {
  if (plain) return (
    <View style={st.legend}>
      <Text style={st.legendT}><Text style={{ color: p.success }}>✓</Text> Validé</Text>
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: 4 }}><Ionicons name="contrast" size={12} color={p.warning} /><Text style={st.legendT}>Partiel</Text></View>
      <Text style={st.legendT}><Text style={{ color: p.danger }}>✗</Text> Raté</Text>
    </View>
  );
  return (
    <View style={st.legend}>
      <Text style={st.legendT}><Text style={{ color: p.success }}>✓</Text> plus de {threshold} %</Text>
      <Text style={st.legendT}><Text style={{ color: p.warning }}>◐</Text> {LOW_LIMIT} à {threshold} %</Text>
      <Text style={st.legendT}><Text style={{ color: p.danger }}>✗</Text> moins de {LOW_LIMIT} %</Text>
    </View>
  );
}

function TallyBig({ tally, showNumbers, noun = 'jours validés', real }: { tally: DayTally; showNumbers: boolean; noun?: string; real?: RealTally }) {
  const color = colorOf((real ? real.mark : tally.mark) || 't');
  if (real && real.due > 0 && showNumbers) return <View style={st.bigRow}><Text style={[st.big, { color }]}>{real.done}</Text><Text style={st.bigSub}>/{real.due}</Text><Text style={st.bigCap}>réalisations</Text></View>;
  if (!showNumbers) return <Text style={[st.say, { color }]}>{tally.counted ? (tally.validated >= tally.counted ? 'Tous les jours tenus' : tally.validated > 0 ? 'Une partie des jours tenue' : 'Aucun jour tenu pour l’instant') : 'Pas encore de jour fini'}</Text>;
  return tally.counted
    ? <View style={st.bigRow}><Text style={[st.big, { color }]}>{tally.validated}</Text><Text style={st.bigSub}>/{tally.counted}</Text><Text style={st.bigCap}>{noun}</Text></View>
    : <Text style={st.say}>Pas encore de jour fini</Text>;
}

type View_ = { kind: 'months' } | { kind: 'month'; month: string } | { kind: 'week'; month: string; week: string } | { kind: 'day'; month: string; week: string; date: string };

/** Total d'un groupe de jours : « 75/90 » en réalisations, ou « 13/18 » en jours quand la Ling se compte en quantité. */
export function aggOf(list: readonly RealDay[], threshold: number) {
  const r = tallyRealisations(list, threshold);
  const t = tallyOf(list, threshold);
  const real = r.unit === 'realisations' && r.due > 0;
  const text = real ? countText(r) : t.counted ? `${t.validated}/${t.counted}` : 'en cours';
  return { r, t, real, text, mark: (real ? r.mark : t.mark) as DayMark, noun: real ? 'réalisations' : '' };
}

function NodeRow({ title, sub, text, mark, onPress, indent = 0 }: { title: string; sub?: string; text?: string; mark: DayMark; onPress?: () => void; indent?: number }) {
  const body = (
    <>
      <View style={{ flex: 1, paddingLeft: indent }}><Text style={st.dayName}>{title}</Text>{sub ? <Text style={st.sub}>{sub}</Text> : null}</View>
      <View style={st.dayRight}>{text ? <Text style={st.dayQty}>{text}</Text> : null}<Mark mark={mark} />{onPress ? <Text style={st.chev}>›</Text> : null}</View>
    </>
  );
  return onPress
    ? <Press accessibilityRole="button" onPress={onPress} style={st.dayRow}>{body}</Press>
    : <View style={st.dayRow}>{body}</View>;
}

function ItemRow({ item, indent = 0 }: { item: Realisation; indent?: number }) {
  const color = item.status === 'late' || item.status === 'off' ? p.warning : item.status === 'n' ? p.danger : item.status === 'y' ? p.success : p.textMuted;
  return (
    <View style={st.dayRow}>
      <View style={{ flex: 1, paddingLeft: indent }}>
        <Text style={st.dayName}>{item.time ? `${clockLabel(item.time)} · ` : ''}{item.label}</Text>
        {item.note ? <Text style={st.sub}>{item.note}</Text> : null}
      </View>
      <Text style={{ color, fontSize: 15, fontWeight: '800', minWidth: 22, textAlign: 'center' }}>{item.status === 'late' ? '⏱' : item.status === 'off' ? '◔' : item.status === 'skip' ? '–' : item.status === 'todo' ? '…' : item.status === 'y' ? '✓' : '✗'}</Text>
    </View>
  );
}

/** Arborescence : mois → semaines → jours → réalisations. Même ligne à chaque niveau : nom · X/Y · marque. */
export function PeriodSheet({ task, rows, visible, onClose, startAt, startMonth, startWeek }: { task: Task; rows: Execution[]; visible: boolean; onClose: () => void; startAt?: 'months' | 'month'; startMonth?: string; startWeek?: string }) {
  const settings = useDaySettings();
  const level = useLingLevel(task);
  const { showNumbers } = useComfort();
  const { days, threshold, today } = useLingDays(task, rows, settings);
  const unit = validationUnitOf(task);
  const months = useMemo(() => Array.from(new Set(days.map((d) => monthKeyOf(d.date)))).reverse(), [days]);
  const [view, setView] = useState<View_ | null>(null);
  const [flat, setFlat] = useState(false);
  const [dateOpen, setDateOpen] = useState<string | null>(null);
  const current: View_ = view ?? (startWeek && startMonth ? { kind: 'week', month: startMonth, week: startWeek } : startAt === 'months' && months.length > 1 ? { kind: 'months' } : { kind: 'month', month: startMonth ?? monthKeyOf(today) });
  const byDate = useMemo(() => new Map(days.map((d) => [d.date, d])), [days]);
  const inMonth = (month: string) => monthDates(month).map((d) => byDate.get(d)).filter((d): d is RealDay => !!d);
  const simple = level === 'simple';
  /* Programme garde ses explications ; ailleurs, des faits. */
  const program = task.trackingType === 'program';
  const judged = followLevelOf(task, settings.defaultFollowLevel) !== 'libre';
  const gapsOf = (list: readonly RealDay[]) => {
    if (program || !judged) return null;
    const closed = list.filter((d) => d.closed && d.progress != null && !d.excluded);
    if (!closed.length) return null;
    const bad = closed.filter((d) => d.mark !== 'y');
    if (!bad.length) return 'Tous les jours finis sont validés.';
    const missed = bad.filter((d) => d.mark === 'n').length;
    const names = bad.slice(-3).reverse().map((d) => dayLabel(d.date)).join(', ');
    return `${[missed ? `${missed} jour${missed > 1 ? 's' : ''} raté${missed > 1 ? 's' : ''}` : '', bad.length - missed ? `${bad.length - missed} jour${bad.length - missed > 1 ? 's' : ''} partiel${bad.length - missed > 1 ? 's' : ''}` : ''].filter(Boolean).join(', ')}. ${bad.length > 1 ? 'Les derniers' : 'C’était'} : ${names}`;
  };
  const close = () => { setView(null); setFlat(false); onClose(); };
  const go = (v: View_) => { setFlat(false); setView(v); };
  const txt = (a: { text: string }) => (showNumbers ? a.text : undefined);

  let body: React.ReactNode; let title = 'Les jours';
  const crumbs: { label: string; go: () => void }[] = [];
  if (months.length > 1) crumbs.push({ label: 'Tout', go: () => go({ kind: 'months' }) });
  const dayList = (list: RealDay[], indent: number) => list.map((d) => {
    const label = dayLabel(d.date);
    return (
      <View key={d.date}>
        <NodeRow title={label} sub={program ? (d.excluded ? 'exclu' : undefined) : dayFactText(task, rows, d)} text={d.countable ? (showNumbers ? `${d.done}/${d.due}` : undefined) : showNumbers ? unitText(task, d) : undefined}
          mark={d.mark} onPress={() => (flat ? setDateOpen(d.date) : go({ kind: 'day', month: monthKeyOf(d.date), week: weeksOf(monthDates(monthKeyOf(d.date))).find((w) => w.dates.includes(d.date))?.key ?? '', date: d.date }))} indent={indent} />
        {flat ? d.items.map((it) => <ItemRow key={it.key} item={it} indent={indent + 16} />) : null}
      </View>
    );
  });
  const flatToggle = (
    <Press accessibilityRole="button" onPress={() => setFlat((v) => !v)}><Text style={st.link}>{flat ? 'Revenir à l’arborescence' : 'Tout le détail d’un coup'}</Text></Press>
  );
  if (current.kind === 'months') {
    const all = aggOf(days, threshold);
    title = 'Toute la période';
    body = <>
      <TallyBig tally={all.t} showNumbers={showNumbers} noun={unit.many} real={all.real ? all.r : undefined} />
      {gapsOf(days) ? <Text style={st.t}>{gapsOf(days)}</Text> : null}
      {months.map((m) => { const a = aggOf(inMonth(m), threshold); return <NodeRow key={m} title={monthLabel(m)} text={txt(a)} mark={a.mark} onPress={() => go({ kind: 'month', month: m })} />; })}
    </>;
  } else if (current.kind === 'month') {
    const list = inMonth(current.month);
    const a = aggOf(list, threshold);
    const weeks = weeksOf(list.map((d) => d.date));
    title = monthLabel(current.month);
    crumbs.push({ label: monthLabel(current.month).split(' ')[0].replace(/^./, (c) => c.toUpperCase()), go: () => go({ kind: 'month', month: current.month }) });
    body = <>
      <TallyBig tally={a.t} showNumbers={showNumbers} noun={unit.many} real={a.real ? a.r : undefined} />
      {gapsOf(list) ? <Text style={st.t}>{gapsOf(list)}</Text> : null}
      {program && !simple && a.r.percent != null && showNumbers ? <Text style={st.sub}>{Math.round(a.r.percent)} % {a.real ? 'des réalisations' : 'des jours'}</Text> : null}
      {flat ? dayList(list, 0) : weeks.map((w) => { const wa = aggOf(list.filter((d) => w.dates.includes(d.date)), threshold);
        return <NodeRow key={w.key} title={`Semaine ${w.number}`} sub={shortRange(w.from, w.to)} text={txt(wa)} mark={wa.mark} onPress={() => go({ kind: 'week', month: current.month, week: w.key })} />; })}
      {flatToggle}
    </>;
  } else {
    const list = inMonth(current.month);
    const week = weeksOf(list.map((d) => d.date)).find((w) => w.key === current.week);
    const weekDays = list.filter((d) => week?.dates.includes(d.date));
    const a = aggOf(weekDays, threshold);
    crumbs.push({ label: monthLabel(current.month).split(' ')[0].replace(/^./, (c) => c.toUpperCase()), go: () => go({ kind: 'month', month: current.month }) });
    if (week) crumbs.push({ label: `Semaine ${week.number}`, go: () => go({ kind: 'week', month: current.month, week: current.week }) });
    if (current.kind === 'week') {
      title = week ? `Semaine ${week.number}` : 'Semaine';
      body = <>
        <TallyBig tally={a.t} showNumbers={showNumbers} noun={unit.many} real={a.real ? a.r : undefined} />
        {week ? <Text style={st.sub}>{shortRange(week.from, week.to)}</Text> : null}
        {gapsOf(weekDays) ? <Text style={st.t}>{gapsOf(weekDays)}</Text> : null}
        {dayList(weekDays, 0)}
        {flatToggle}
      </>;
    } else {
      const d = byDate.get(current.date);
      title = d ? dayLabel(d.date) : 'Jour';
      if (d) crumbs.push({ label: dayLabel(d.date), go: () => undefined });
      body = d ? <>
        {d.countable
          ? <View style={st.bigRow}><Text style={[st.big, { color: colorOf(d.mark || 't') }]}>{d.done}</Text><Text style={st.bigSub}>/{d.due}</Text><Text style={st.bigCap}>réalisations</Text></View>
          : <Text style={st.say}>{unitText(task, d) || '—'}</Text>}
        {program ? null : <Text style={st.t}>{dayFactText(task, rows, d)}</Text>}
        {d.countable && !d.closed ? <Text style={st.sub}>{d.dueNow} attendues à cette heure</Text> : null}
        {d.items.map((it) => <ItemRow key={it.key} item={it} />)}
        <Press accessibilityRole="button" onPress={() => setDateOpen(d.date)}><Text style={st.link}>Voir et modifier ce jour ›</Text></Press>
      </> : null;
    }
  }
  return (
    <>
      <OptionsSheet visible={visible} onClose={close} title={title}>
        <View style={{ gap: 8 }}>
          {crumbs.length > 1 ? (
            <View style={{ alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap' }}>
              {crumbs.map((c, i) => (
                <View key={`${c.label}${i}`} style={{ alignItems: 'center', flexDirection: 'row' }}>
                  {i > 0 ? <Text style={st.sub}> › </Text> : null}
                  {i < crumbs.length - 1 ? <Press accessibilityRole="button" onPress={c.go}><Text style={st.back}>{c.label}</Text></Press> : <Text style={st.dayName}>{c.label}</Text>}
                </View>
              ))}
            </View>
          ) : null}
          {body}
          {!simple && judged ? <Legend threshold={threshold} plain={!program} /> : null}
          {program ? <Text style={st.sub}>{unit.sentence}{current.kind === 'months' || current.kind === 'month' ? ` ${SPAN_SENTENCE}` : ''}</Text> : current.kind === 'months' || current.kind === 'month' ? <Text style={st.sub}>{SPAN_FACT}</Text> : null}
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
  const ma = aggOf(list, threshold);
  const tally = ma.t;
  const weeks = weeksOf(list.map((d) => d.date));
  return (
    <View style={st.card}>
      <PeriodSheet task={task} rows={rows} visible={open !== false} onClose={() => setOpen(false)} startMonth={month} startWeek={open || undefined} />
      <Text style={st.k}>{unit.many.toUpperCase()} · {monthLabel(month).toUpperCase()}</Text>
      <TallyBig tally={tally} showNumbers={showNumbers} noun={unit.many} real={ma.real ? ma.r : undefined} />
      {task.trackingType === 'program' && level !== 'simple' && ma.r.percent != null && showNumbers ? <Text style={st.sub}>{Math.round(ma.r.percent)} % {ma.real ? 'des réalisations' : 'des jours'}</Text> : null}
      {weeks.map((w) => { const wa = aggOf(list.filter((d) => w.dates.includes(d.date)), threshold); return (
        <NodeRow key={w.key} title={`Semaine ${w.number}`} sub={shortRange(w.from, w.to)} text={showNumbers ? wa.text : undefined} mark={wa.mark} onPress={() => setOpen(w.key)} />); })}
    </View>
  );
}

/** « 41 à l'heure, 3 en retard, 2 pas faites » : la ponctualité dite en nombres. */
function timing(days: readonly RealDay[]): string {
  const states = days.filter((d) => !d.excluded).flatMap((d) => d.items.map((item) => item.raw ?? item.status));
  const n = (...wanted: string[]) => states.filter((s) => wanted.includes(s)).length;
  return [`${n('y')} à l’heure`, n('late', 'off') ? `${n('late', 'off')} en retard ou hors de la plage` : '', n('n') ? `${n('n')} pas faites` : ''].filter(Boolean).join(', ');
}

/** Explication facultative : pourquoi ce jour est validé, partiel ou raté. */
export function WhySheet({ task, rows, days, visible, onClose, onThreshold, onHistory, onTree }: { task: Task; rows: Execution[]; days: readonly RealDay[]; visible: boolean; onClose: () => void; onThreshold: () => void; onHistory?: () => void; onTree?: () => void }) {
  const settings = useDaySettings();
  const level = useLingLevel(task);
  const threshold = thresholdOf(task, settings);
  const program = task.trackingType === 'program';
  const target = task.reporting.frequency !== 'daily' ? 0 : program ? getRhythmDailyTarget(task) : dailyTargetOf(task, todayKey()) ?? 0;
  const minimum = target ? (threshold >= 100 ? target : Math.min(target, Math.floor(threshold * target / 100 + 1e-9) + 1)) : 0;
  const kindUnit = validationUnitOf(task);
  const follow = followLevelOf(task, settings.defaultFollowLevel);
  const unit = task.trackingType === 'chronometer' ? ' min' : task.valueConfig.valueUnit?.trim() ? ` ${task.valueConfig.valueUnit.trim()}` : '';
  const show = (n: number) => (task.trackingType === 'chronometer' || isInterval(task) ? fmtMin(Math.ceil(n - 1e-9)) : withUnit(Math.round(n * 10) / 10, unitOfTask(task)));
  /* Les derniers jours où il y a eu un écart, puis le dernier jour validé : ce sont eux qui expliquent le résultat. */
  const closed = days.filter((d) => d.closed && d.progress != null && !d.excluded);
  const shown = [...closed.filter((d) => d.mark !== 'y').slice(-4), ...closed.filter((d) => d.mark === 'y').slice(-1)].sort((a, b) => b.date.localeCompare(a.date));
  if (!program) return (
    <OptionsSheet visible={visible} onClose={onClose} title="Pourquoi ?">
      <View style={{ gap: 9 }}>
        <View style={st.card}>
          <Text style={st.k}>TES DERNIERS JOURS</Text>
          {shown.length ? shown.map((d) => <NodeRow key={d.date} title={dayLabel(d.date)} sub={dayFactText(task, rows, d)} text={d.countable ? `${d.done} sur ${d.due}` : unitText(task, d)} mark={follow === 'libre' && d.mark !== 'y' ? '' : d.mark} />) : <Text style={st.t}>Aucun jour fini pour l’instant.</Text>}
        </View>
        {follow === 'libre'
          ? <View style={st.card}><Text style={st.t}>Suivi libre : aucun jour n’est marqué raté. Le bilan se fait à la fin.</Text></View>
          : <View style={st.card}>
              <Text style={st.t}>{target && minimum ? (minimum >= target ? `Un jour est validé quand tu fais tout : ${show(target)}.` : `Un jour est validé à partir de ${show(minimum)} sur ${show(target)}.`) : 'Un jour est validé quand tu as fait presque tout ce qui était prévu.'}</Text>
              <Text style={st.t}>Fait en partie, il est partiel. Presque rien ou rien, il est raté.</Text>
              {follow === 'rigoureux' ? <Text style={st.t}>Suivi rigoureux : faire en dehors de l’heure prévue est aussi un écart.</Text> : null}
            </View>}
        {onTree ? <Press accessibilityRole="button" onPress={() => { onClose(); setTimeout(onTree, 250); }} style={st.tile}><Text style={st.tileT}>Tous les jours</Text><Text style={st.tileH}>mois, semaines, puis jours</Text></Press> : null}
        <View style={st.row}>
          <Press accessibilityRole="button" onPress={() => { onClose(); setTimeout(onThreshold, 250); }} style={st.tile}><Text style={st.tileT}>Suivi et seuil</Text><Text style={st.tileH}>changer ce qui valide un jour</Text></Press>
          {onHistory ? <Press accessibilityRole="button" onPress={() => { onClose(); onHistory(); }} style={st.tile}><Text style={st.tileT}>Voir mes exécutions</Text><Text style={st.tileH}>le détail</Text></Press> : null}
        </View>
      </View>
    </OptionsSheet>
  );
  return (
    <OptionsSheet visible={visible} onClose={onClose} title="Pourquoi ?">
      <View style={{ gap: 9 }}>
        <View style={st.card}>
          <Text style={st.t}>{kindUnit.sentence}</Text>
          <Text style={st.t}>Un jour est <Text style={st.b}>validé</Text> quand tu dépasses {threshold} % de ce qui est prévu ce jour-là{target && minimum ? ` : pour ${fmt(target)}${unit}, il faut ${fmt(minimum)}${unit}` : ''}.</Text>
          <Text style={st.t}>Entre {LOW_LIMIT} % et {threshold} %, le jour est <Text style={st.b}>partiel</Text>. En dessous de {LOW_LIMIT} %, il est <Text style={st.b}>raté</Text>. Le jour en cours reste « en cours » jusqu’à la fin du jour.</Text>
        </View>
        {follow !== 'vigilant' ? <View style={st.card}><Text style={st.k}>NIVEAU DE SUIVI · {follow.toUpperCase()}</Text><Text style={st.t}>{follow === 'libre' ? 'Suivi libre : aucun jour n’est marqué raté ou partiel en route. Le bilan se fait à l’échéance de la période.' : 'Suivi rigoureux : en plus des marques, la ponctualité (à l’heure, dans la plage) et la régularité sont mesurées.'}</Text></View> : null}
        <View style={st.card}><Text style={st.k}>UNE SEMAINE, UN MOIS</Text><Text style={st.t}>{SPAN_SENTENCE}</Text></View>
        {level !== 'simple' ? <View style={st.card}><Text style={st.k}>LE RYTHME</Text><Text style={st.t}>L’avance ou le retard se mesure à part, selon le réglage « Rattrapage ». Il ne change jamais un ✓ ou un ✗.</Text></View> : null}
        {onTree ? <Press accessibilityRole="button" onPress={() => { onClose(); setTimeout(onTree, 250); }} style={st.tile}><Text style={st.tileT}>Du mois aux réalisations</Text><Text style={st.tileH}>mois › semaines › jours › réalisations</Text></Press> : null}
        <View style={st.row}>
          <Press accessibilityRole="button" onPress={() => { onClose(); setTimeout(onThreshold, 250); }} style={st.tile}><Text style={st.tileT}>Suivi et seuil</Text><Text style={st.tileH}>{follow === 'libre' ? 'Libre' : `${threshold} % pour cette Ling`}</Text></Press>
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
  const { days, threshold, tally, real, today } = useLingDays(task, rows, settings);
  const [list, setList] = useState(false);
  const [why, setWhy] = useState(false);
  const [thr, setThr] = useState(false);
  const todayDay = days.find((d) => d.date === today);
  const unitKind = validationUnitOf(task);
  const simple = level === 'simple';
  const partial = days.filter((d) => d.closed && d.mark === 'o').length;
  const missed = days.filter((d) => d.closed && d.mark === 'n').length;
  const bar = todayDay?.progress != null ? Math.min(100, todayDay.progress) : null;
  const carry = task.rhythmCarry === true;
  const noCarry = task.rhythmCarry === false;
  const follow = followLevelOf(task, settings.defaultFollowLevel);
  const libre = follow === 'libre';
  const periodId = followPeriodOf(task);
  const periodDates = useMemo(() => {
    if (!periodId) return null;
    if (periodId === 'day') return [today];
    if (periodId === 'month') return monthDates(monthKeyOf(today));
    const dow = (dateKeyToDate(today).getDay() + 6) % 7;
    return Array.from({ length: 7 }, (_, i) => addDays(today, i - dow));
  }, [periodId, today]);
  const pList = useMemo(() => (periodDates ? days.filter((d) => periodDates.includes(d.date)) : days), [periodDates, days]);
  const hTally = useMemo(() => (periodDates ? tallyDays(pList, threshold) : tally), [periodDates, pList, threshold, tally]);
  const hReal = useMemo(() => (periodDates ? tallyRealisations(pList, threshold) : real), [periodDates, pList, threshold, real]);
  const counted = hReal.unit === 'realisations' && hReal.due > 0 && showNumbers;
  const [windowOpen, setWindowOpen] = useState(false);
  const discipline = useMemo(() => (follow === 'rigoureux' && !simple ? disciplineOf(task, days) : null), [follow, simple, task, days]);
  const [lateOpen, setLateOpen] = useState(false);
  const pace = useMemo(() => {
    if (!noCarry) return null;
    const doneByDay = new Map(days.map((d) => [d.date, d.actual] as [string, number]));
    const scale = rhythmScale(task);
    return computePace({ expectedAt: (d) => getElapsedRhythmTarget(task, d) * scale, doneByDay, startKey: task.startDate || today, now: new Date(), carry: false });
  }, [noCarry, days, task, today]);
  const toRecover = Math.max(0, hReal.due - hReal.done);
  const nextTime = todayDay?.items.find((i) => i.status === 'todo' && i.time && i.time > new Date().toTimeString().slice(0, 5))?.time;
  const dayLine = todayDay?.countable && !todayDay.closed
    ? `${todayDay.done}/${todayDay.dueNow} attendues à cette heure · ${todayDay.due} en tout aujourd’hui${nextTime ? ` · prochain ${clockLabel(nextTime)}` : ''}` : '';
  const dayFirst = counted && noCarry && !!dayLine;
  const markColor = colorOf((hReal.mark || hTally.mark) || 't');
  if (!hasDayScore(days)) return null;
  return (
    <View style={st.wrap}>
      <ThresholdSheet task={task} settings={settings} visible={thr} onClose={() => setThr(false)} />
      <WindowSheet task={task} visible={windowOpen} onClose={() => setWindowOpen(false)} />
      <PeriodSheet task={task} rows={rows} visible={list} onClose={() => setList(false)} startAt={periodId ? 'month' : 'months'}
        startMonth={periodId ? monthKeyOf(today) : undefined}
        startWeek={periodId === 'week' || periodId === 'day' ? weeksOf(monthDates(monthKeyOf(today))).find((w) => w.dates.includes(today))?.key : undefined} />
      <WhySheet task={task} rows={rows} days={days} visible={why} onClose={() => setWhy(false)} onThreshold={() => setThr(true)} onHistory={onHistory} onTree={() => setList(true)} />
      {showNumbers && task.trackingType !== 'program' ? <WhereIAmCard task={task} rows={rows} days={days} level={follow} /> : null}
      <Press accessibilityRole="button" accessibilityLabel="Voir le détail" onPress={() => setList(true)} style={st.card}>
        <Text style={st.k}>{periodId ? `${FOLLOW_PERIODS.find((x) => x.id === periodId)?.title} · ${libre ? 'BILAN EN COURS' : 'RÉALISATIONS'}` : libre ? `BILAN EN COURS · ${unitKind.many.toUpperCase()}` : counted ? (dayFirst ? 'AUJOURD’HUI · AU RYTHME' : 'RÉALISATIONS') : `RESPECT DU RYTHME · ${unitKind.many.toUpperCase()}`}</Text>
        {dayFirst && todayDay ? (
          <>
            <View style={st.bigRow}><Text style={[st.big, { color: colorOf(todayDay.done >= todayDay.dueNow ? 'y' : 'o') }]}>{todayDay.done}</Text><Text style={st.bigSub}>/{todayDay.dueNow}</Text><Text style={st.bigCap}>attendues à cette heure</Text></View>
            <Text style={st.sub}>{todayDay.due} en tout aujourd’hui{nextTime ? ` · prochain ${clockLabel(nextTime)}` : ''}</Text>
            <Text style={st.t}>{periodId ? 'Depuis le début' : 'Total'} <Text style={st.b}>{real.done}/{real.due}</Text> · un jour raté reste raté</Text>
          </>
        ) : (
          <>
            <TallyBig tally={hTally} showNumbers={showNumbers} noun={unitKind.many} real={counted ? hReal : undefined} />
            {periodId && counted ? <Text style={st.sub}>Depuis le début {real.done}/{real.due}</Text> : null}
            {counted && carry && toRecover > 0 ? <Text style={[st.sub, { color: markColor }]}>{toRecover} à rattraper</Text> : null}
            {counted && carry && dayLine ? <Text style={st.t}>Aujourd’hui : {dayLine}</Text> : null}
            {counted && !carry && !dayLine ? <Text style={st.sub}>un jour raté reste raté</Text> : null}
          </>
        )}
        {libre ? <Text style={st.sub}>Suivi libre : le bilan se fait à l’échéance, sans reproche en route. {counted ? '' : tally.counted ? `Jours validés ${tally.validated}/${tally.counted}.` : ''}</Text> : null}
        {!libre && tally.counted && !simple ? <Text style={st.sub}>{counted ? `Jours validés ${tally.validated}/${tally.counted}` : ''}{counted && (partial || missed) ? ' · ' : ''}{[partial ? `${partial} jour${partial > 1 ? 's' : ''} partiel${partial > 1 ? 's' : ''}` : '', missed ? `${missed} jour${missed > 1 ? 's' : ''} raté${missed > 1 ? 's' : ''}` : ''].filter(Boolean).join(', ') || (counted ? '' : 'Tous les jours sont validés.')}</Text> : null}
        {tally.counted && simple && showNumbers ? <Text style={st.sub}>{tally.validated >= tally.counted ? 'Parole tenue chaque jour.' : `Vous avez tenu parole ${tallyText(tally)}.`}</Text> : null}
        {discipline && discipline.applicable && discipline.punctuality != null && showNumbers ? <Text style={st.sub}>{timing(days)}{discipline.alerts.includes('discipline_critique') ? ' · discipline à reprendre' : ''}</Text> : null}
        {!simple && !libre ? <Legend threshold={threshold} plain={task.trackingType !== 'program'} /> : null}
        {todayDay && todayDay.progress != null && !todayDay.closed && !dayFirst && !counted ? (
          <View style={{ gap: 5, marginTop: 4 }}>
            <View style={st.todayRow}><Text style={st.todayT}>Aujourd’hui · {todayDay.mark === 'y' ? 'validé' : 'en cours'}</Text>{showNumbers && todayDay.target ? <Text style={st.todayT}>{todayDay.countable ? `${todayDay.done}/${todayDay.due}` : unitText(task, todayDay)}</Text> : null}</View>
            {bar != null ? <View style={st.track}><View style={[st.fill, { width: `${bar}%`, backgroundColor: todayDay.mark === 'y' ? p.success : p.primary }]} /></View> : null}
          </View>
        ) : null}
      </Press>
      {pace && pace.state !== 'none' && !libre ? (
        <View style={st.card}>
          <Press accessibilityRole="button" accessibilityState={{ expanded: lateOpen }} disabled={pace.lateCount === 0} onPress={() => setLateOpen((v) => !v)} style={st.todayRow}>
            <Text style={[st.t, { color: pace.lateCount ? p.warning : p.success }]}>{pace.lateCount === 0 ? 'Jamais sous le rythme' : `${pace.lateCount} fois sous le rythme`}</Text>
            {pace.lateCount > 0 ? <Text style={st.link}>{lateOpen ? 'Masquer' : 'Voir les dates'}</Text> : null}
          </Press>
          {lateOpen ? pace.lateDays.slice().reverse().slice(0, 12).map((k) => <Text key={k} style={st.sub}>{formatHumanDate(k)}{k === today ? ' · en cours' : ''}</Text>) : null}
          <Text style={st.sub}>Sans rattrapage : chaque jour compte seul.</Text>
        </View>
      ) : null}
      <View style={st.row}>
        <Press accessibilityRole="button" onPress={() => setList(true)}><Text style={st.link}>Voir le détail ›</Text></Press>
        <Press accessibilityRole="button" onPress={() => setWhy(true)}><Text style={st.link}>Pourquoi ? ›</Text></Press>
      </View>
      {!simple ? (
        <View style={st.row}>
          <Press accessibilityRole="button" onPress={() => setThr(true)} style={st.tile}><Text style={st.tileT}>Suivi et seuil</Text><Text style={st.tileH}>{follow === 'libre' ? 'Libre' : follow === 'rigoureux' ? 'Rigoureux' : 'Vigilant'}{libre || task.trackingType !== 'program' ? '' : ` · ${threshold} %`}</Text></Press>
          <Press accessibilityRole="button" onPress={() => setWindowOpen(true)} style={st.tile}><Text style={st.tileT}>Quand ?</Text><Text style={st.tileH}>{windowsText(task)}</Text></Press>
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
  say: { color: p.text, fontSize: 20, fontWeight: '800' },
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
