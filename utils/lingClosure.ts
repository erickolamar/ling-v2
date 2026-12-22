import { amountOfRow, doneAndDue, unitOfTask } from '@/utils/appreciation';
import { fmtMin } from '@/utils/chronoStats';
import { addDays, dateKeyToDate, formatHumanDate as humanDate } from '@/utils/date';
import { isOnce, onceState, plannedDaysText } from '@/utils/engagementFacts';
import { outcomeFromPercent, type OutcomeKind } from '@/utils/lingOutcome';
import { isDown, isInterval, isQuantity, isReading, quantityText, readingFacts, startOf, withUnit } from '@/utils/quantityFacts';
import type { RealDay } from '@/utils/realisations';
import { getExecutionEffectiveValue, type Execution, type Task } from '@/utils/types';
import { durationText, hasGap, isLateItem, type WhereTone } from '@/utils/whereIAm';
import type { FollowLevel } from '@/utils/followLevel';

export type Line = { label: string; value: string; tone: WhereTone };
export type Widget = { value: string; label: string; tone: WhereTone };
/** Une façon de relancer : ce qui change par rapport à la Ling terminée. */
export type RelaunchPlan = { id: 'same' | 'idea' | 'more' | 'less'; title: string; hint: string; times?: string[]; targetFactor?: number; daysFactor?: number };
export type Closure = {
  kind?: OutcomeKind; percent: number | null;
  start: string; end: string; days: number; totalDays: number; early: boolean;
  /** « Tu as prié 171 fois sur 180 » : la phrase, puis la valeur à droite. */
  say: string; value: string; valueLabel: string;
  promised: string; done: string; gapText: string;
  widgets: Widget[];
  weeks: { from: string; to: string; value: string; tone: WhereTone }[]; weeksText: string;
  detail: { title: string; lines: Line[] } | null;
  good: string; bad: string; idea: string; plans: RelaunchPlan[];
  lates: Line[]; notes: { date: string; text: string }[]; photos: number; saved: number; sent: number; pauses: number;
};

/** Une liste à compléter n'est pas encore retenue dans le total. */
export const isIncompleteList = (row: Execution) => row.listIncomplete === true || row.listeStatut === 'a_completer';
/** « 7 déc. » : l'année est déjà dite dans la période. */
export const shortDate = (date: string) => humanDate(date).replace(/ \d{4}$/, '').replace(/^0/, '');
/** « du 7 au 13 déc. », ou un seul jour. */
export const spanLabel = (from: string, to: string) => (from === to ? shortDate(from) : `${from.slice(0, 7) === to.slice(0, 7) ? Number(from.slice(8)) : shortDate(from)} au ${shortDate(to)}`);
const formatHumanDate = shortDate;
const WEEKDAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const diff = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000);
const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const pl = (n: number, one: string, many = `${one}s`) => `${quantityText(n)} ${Math.abs(n) < 2 ? one : many}`;
const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const clock = (n: number) => `${String(Math.floor(n / 60) % 24).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
const toneFor = (done: number, due: number): WhereTone => (due <= 0 ? (done > 0 ? 'ok' : 'plain') : done >= due * 0.9 - 1e-6 ? 'ok' : done >= due * 0.5 ? 'warn' : 'bad');
const top = (map: Map<string, number>) => [...map.entries()].sort((a, b) => b[1] - a[1])[0];

/** Dernier jour qui compte : la date de fin, ou le jour où l'on a clôturé avant. */
export function closureEnd(task: Pick<Task, 'endDate' | 'closedAt' | 'engagementState'>, today: string): string {
  const closed = task.engagementState === 'ended' && task.closedAt ? task.closedAt.slice(0, 10) : '';
  return [task.endDate, closed, today].filter(Boolean).sort()[0];
}

/** Tout ce que contient le rapport de clôture, calculé à partir des jours et des saisies : des faits, jamais une formule. */
export function buildClosure(task: Task, allRows: readonly Execution[], allDays: readonly RealDay[], level: FollowLevel, today: string): Closure {
  const end = closureEnd(task, today);
  const start = task.startDate;
  const rows = allRows.filter((row) => row.status !== 'pending' && row.date >= start && row.date <= end).sort((a, b) => `${a.date}${a.createdAt ?? ''}`.localeCompare(`${b.date}${b.createdAt ?? ''}`));
  const fait = rows.filter((row) => row.status !== 'not_done');
  const days = allDays.filter((day) => day.date >= start && day.date <= end && day.progress != null && !day.excluded).map((day) => ({ ...day, closed: true }));
  const byDate = new Map<string, Execution[]>();
  rows.forEach((row) => byDate.set(row.date, [...(byDate.get(row.date) ?? []), row]));
  const totalDays = task.endDate ? diff(start, task.endDate) + 1 : diff(start, end) + 1;
  const early = !!task.endDate && end < task.endDate;
  const unit = unitOfTask(task);
  const type = task.trackingType;
  const interval = isInterval(task);
  const chrono = type === 'chronometer' || interval;
  const show = (n: number) => (chrono ? fmtMin(n) : withUnit(n, unit));
  const bare = (n: number) => (chrono ? fmtMin(n) : quantityText(n));

  // Par jour : fait et prévu.
  let parts = days.map((day) => ({ day, ...doneAndDue(task, byDate.get(day.date) ?? [], day) }));
  // Pointage sans réponse qui « compte comme fait » : on juge les seuls jours pointés, sur les points remplis.
  if (type === 'pointage' && !parts.length) {
    const names = (task.valueConfig?.pointageItems ?? []).filter((item) => !item.startsWith('§ ')).length;
    if (names) parts = allDays.filter((day) => byDate.has(day.date) && day.date <= end).map((day) => { const { done: n } = doneAndDue(task, byDate.get(day.date) ?? [], day); return { day: { ...day, closed: true, progress: Math.min(100, n / names * 100) }, done: n, due: names }; });
  }
  const outside = [...byDate.entries()].filter(([date]) => !days.some((day) => day.date === date)).reduce((sum, [, list]) => sum + doneAndDue(task, list).done, 0);
  let done = parts.reduce((sum, part) => sum + part.done, 0) + (isQuantity(task) || chrono ? outside : 0);
  let due = parts.reduce((sum, part) => sum + part.due, 0);
  const complete = parts.filter((part) => part.due > 0 && part.done >= part.due - 1e-6 && !(level === 'rigoureux' && hasGap(part.day, level)));
  const partial = parts.filter((part) => part.due > 0 && part.done > 0 && part.done < part.due - 1e-6);
  const empty = parts.filter((part) => part.due > 0 && part.done <= 0);
  let run: string[] = []; let series: string[] = [];
  for (const part of parts) { run = complete.includes(part) ? [...run, part.day.date] : []; if (run.length > series.length) series = run; }
  const best = parts.reduce<(typeof parts)[number] | null>((a, b) => (b.done > (a?.done ?? 0) ? b : a), null);

  // Objectif total quand la Ling en porte un ; sinon la somme des jours prévus.
  const goal = Math.max(0, Number(task.targetValue) || 0);
  if (isQuantity(task) && !isDown(task)) { done += startOf(task); if (goal) due = goal; }
  if (['counting_list', 'simple'].includes(type) && !interval && goal) due = goal;
  if (early && type === 'execution' && !isOnce(task) && goal > due) due = goal;
  done = Math.round(done * 10) / 10; due = Math.round(due * 10) / 10;

  const c: Closure = {
    percent: due > 0 ? Math.round((done / due) * 100) : null, start, end, days: diff(start, end) + 1, totalDays, early,
    say: due > 0 ? `Tu as fait ${show(done)} sur ${bare(due)}` : `Tu as fait ${show(done)}`,
    value: due > 0 ? `${bare(done)}/${bare(due)}` : bare(done), valueLabel: due > 0 ? (done > due ? 'Dépassé' : done >= due * 0.9 ? 'Atteint' : 'Incomplet') : 'En tout',
    promised: '', done: show(done), gapText: '', widgets: [], weeks: [], weeksText: '', detail: null, good: '', bad: '', idea: '', plans: [], lates: [],
    notes: rows.filter((row) => row.note?.trim()).map((row) => ({ date: row.date, text: row.note!.trim() })), photos: rows.filter((row) => row.proofImageUri).length,
    saved: rows.filter((row) => row.reportStatus === 'saved' || row.reportStatus === 'sent').length, sent: rows.filter((row) => row.reportKind === 'reporting' && row.reportStatus === 'sent').length,
    pauses: (task.suspensions ?? []).length,
  };
  if (chrono && due > 0) { c.value = fmtMin(done); c.valueLabel = `sur ${fmtMin(due)}`; } else if (c.value.length > 9 && due > 0) { c.value = bare(done); c.valueLabel = `sur ${bare(due)}`; }
  const span = pl(totalDays, 'jour');
  const perDay = parts.length ? parts[parts.length - 1].due : 0;
  c.promised = perDay ? `${show(perDay)} par jour, ${span}` : span;
  const missing = Math.round((due - done) * 10) / 10;
  if (due > 0) c.gapText = missing > 0 ? `Il a manqué ${show(missing)}.` : missing < 0 ? `${cap(show(-missing))} de plus que prévu.` : 'Rien n’a manqué.';
  const seriesW: Widget = { value: `${series.length} j`, label: 'Ta meilleure série', tone: series.length ? 'ok' : 'plain' };
  const completeW: Widget = { value: String(complete.length), label: `jours complets sur ${parts.filter((part) => part.due > 0).length}`, tone: toneFor(complete.length, parts.filter((part) => part.due > 0).length) };

  // Semaines, du lundi au dimanche.
  const weekMap = new Map<string, typeof parts>();
  parts.forEach((part) => { const monday = addDays(part.day.date, -((dateKeyToDate(part.day.date).getDay() + 6) % 7)); weekMap.set(monday, [...(weekMap.get(monday) ?? []), part]); });
  const weekList = [...weekMap.values()].filter((list) => list.some((part) => part.due > 0)).map((list) => ({ from: list[0].day.date, to: list[list.length - 1].day.date, done: Math.round(list.reduce((n, part) => n + part.done, 0) * 10) / 10, due: Math.round(list.reduce((n, part) => n + part.due, 0) * 10) / 10 }));
  c.weeks = weekList.map((week) => ({ from: week.from, to: week.to, value: chrono ? fmtMin(week.done) : `${quantityText(week.done)}/${quantityText(week.due)}`, tone: toneFor(week.done, week.due) }));
  const hard = [...weekList].sort((a, b) => (b.due - b.done) - (a.due - a.done))[0];
  const spanText = (week: { from: string; to: string }) => `${week.from === week.to ? 'le ' : 'du '}${spanLabel(week.from, week.to)}`;
  if (hard && weekList.length > 1) c.weeksText = hard.done >= hard.due * 0.9 - 1e-6 ? 'Toutes les semaines sont tenues.' : `Semaine la plus dure : ${spanText(hard)}, il a manqué ${show(Math.round((hard.due - hard.done) * 10) / 10)}.`;

  // Jour de la semaine où ça a le plus manqué.
  const missByWeekday = new Map<string, number>(); const countByWeekday = new Map<string, number>();
  parts.filter((part) => part.due > 0).forEach((part) => { const name = WEEKDAYS[dateKeyToDate(part.day.date).getDay()]; countByWeekday.set(name, (countByWeekday.get(name) ?? 0) + 1); if (part.done < part.due - 1e-6) missByWeekday.set(name, (missByWeekday.get(name) ?? 0) + 1); });
  const weakDay = top(missByWeekday);
  const strongDay = [...countByWeekday.keys()].find((name) => !missByWeekday.has(name) && (countByWeekday.get(name) ?? 0) > 1);
  c.good = series.length > 1 ? `${series.length} jours de suite sans écart, du ${formatHumanDate(series[0])} au ${formatHumanDate(series[series.length - 1])}.` : strongDay ? `Le ${strongDay} : jamais manqué.` : best && best.done > Math.max(1, best.due) ? `Ton meilleur jour : ${show(best.done)}, le ${formatHumanDate(best.day.date)}.` : '';
  c.bad = weakDay && weakDay[1] > 1 ? `Le ${weakDay[0]} : ${weakDay[1]} fois incomplet ou manqué sur ${countByWeekday.get(weakDay[0])}.` : empty.length ? `${pl(empty.length, 'jour')} sans rien.` : '';
  c.widgets = [completeW, seriesW, { value: String(partial.length), label: partial.length > 1 ? 'jours incomplets' : 'jour incomplet', tone: partial.length ? 'warn' : 'ok' }, { value: String(empty.length), label: empty.length > 1 ? 'jours sans rien' : 'jour sans rien', tone: empty.length ? 'bad' : 'ok' }];

  if (type === 'execution') {
    if (isOnce(task)) {
      const state = onceState(task, rows, today);
      const ok = state.done.length > 0;
      Object.assign(c, { percent: ok ? 100 : 0, say: ok ? `C’est fait, le ${formatHumanDate(state.done[0])}` : 'Cela n’a pas été fait', value: ok ? '✓' : '✕', valueLabel: ok ? 'Fait' : 'Pas fait', promised: 'Le faire une fois', done: ok ? 'Fait' : 'Pas fait', gapText: '', weeks: [], weeksText: '', widgets: [], good: '', bad: '', detail: null, idea: ok ? '' : 'Relance-la avec une nouvelle date.' });
    } else {
      const items = parts.flatMap((part) => part.day.items.map((item) => ({ date: part.day.date, item })));
      const timed = items.filter(({ item }) => item.time);
      const missed = items.filter(({ item }) => (item.raw ?? item.status) === 'n' || (item.raw ?? item.status) === 'todo');
      const late = timed.filter(({ item }) => isLateItem(item));
      const times = [...new Set(timed.map(({ item }) => item.time!))].sort();
      c.say = `Tu l’as fait ${pl(done, 'fois', 'fois')} sur ${quantityText(due)}`;
      c.promised = `${times.length > 1 ? `${times.length} fois par jour` : cap(plannedDaysText({ ...task, endDate: task.endDate }, start)).toLowerCase()}, ${span}`;
      c.done = `${pl(done, 'fois', 'fois')}${timed.length ? `, dont ${done - late.length} à l’heure` : ''}`;
      const hours = times.map((time) => { const mine = timed.filter(({ item }) => item.time === time); const ok = mine.filter(({ item }) => ['y', 'late', 'off'].includes(item.raw ?? item.status)); return { time, done: ok.length, due: mine.length, miss: mine.filter((entry) => missed.includes(entry)), late: mine.filter((entry) => late.includes(entry)).length }; });
      const weak = [...hours].sort((a, b) => b.miss.length + b.late - a.miss.length - a.late)[0];
      const strong = [...hours].sort((a, b) => a.miss.length + a.late - b.miss.length - b.late)[0];
      const gone = quantityText(due - done);
      c.gapText = due > done ? `Il a manqué ${pl(due - done, 'fois', 'fois')}${weak && weak.miss.length > 1 && hours.length > 1 ? `, surtout à ${weak.time}` : ''}.` : 'Rien n’a manqué.';
      c.widgets = [{ value: String(complete.length), label: `jours sans écart sur ${parts.length}`, tone: toneFor(complete.length, parts.length) }, seriesW, { value: gone, label: 'Pas faites', tone: due > done ? 'bad' : 'ok' }, ...(timed.length ? [{ value: String(late.length), label: 'Faites en retard', tone: (late.length ? 'warn' : 'ok') as WhereTone }] : [])];
      if (hours.length) {
        c.detail = { title: hours.length > 1 ? 'Chaque heure' : 'À l’heure prévue', lines: hours.map((hour) => ({ label: hour.time, value: `${hour.done}/${hour.due}`, tone: toneFor(hour.done, hour.due) })) };
        if (hours.length > 1 && strong && strong.time !== weak?.time) c.good = strong.miss.length ? `${strong.time} : ${strong.miss.length > 1 ? `manqué ${strong.miss.length} fois` : 'manqué une seule fois'} en ${pl(strong.due, 'jour')}.` : `${strong.time} : jamais manqué.`;
        if (weak && weak.miss.length + weak.late > 0) {
          const names = new Map<string, number>(); weak.miss.forEach(({ date }) => { const name = WEEKDAYS[dateKeyToDate(date).getDay()]; names.set(name, (names.get(name) ?? 0) + 1); });
          const often = top(names);
          c.bad = `${weak.time} : ${[weak.miss.length ? `manqué ${weak.miss.length} fois${often && often[1] > 1 ? `, dont ${often[1]} fois un ${often[0]}` : ''}` : '', weak.late ? `${weak.late} fois en retard` : ''].filter(Boolean).join(', ')}.`;
          const next = hours.find((hour) => minutes(hour.time) > minutes(weak.time));
          const shifted = minutes(weak.time) + 60;
          if (weak.miss.length + weak.late > 2 && shifted < 1440 && (!next || shifted < minutes(next.time))) {
            c.idea = `Une idée pour la suite : déplacer ${weak.time} à ${clock(shifted)}.`;
            c.plans.push({ id: 'idea', title: 'Avec l’idée proposée', hint: `${weak.time} passe à ${clock(shifted)}`, times: times.map((time) => (time === weak.time ? clock(shifted) : time)) });
          }
          if (hours.length > 1) c.plans.push({ id: 'less', title: 'Plus facile', hint: `Sans ${weak.time} : ${hours.length - 1} fois par jour`, times: times.filter((time) => time !== weak.time) });
        }
      }
      c.lates = late.map(({ date, item }) => { const note = byDate.get(date)?.find((row) => row.id === item.rowId)?.note?.trim(); const by = item.doneAt && item.time ? minutes(item.doneAt) - minutes(item.time) : 0; return { label: `${formatHumanDate(date)} à ${item.time}${note ? `, ${note}` : ''}`, value: by > 0 ? `+${durationText(by)}` : 'En retard', tone: 'warn' as WhereTone }; });
      c.plans.push({ id: 'more', title: 'Plus longtemps', hint: `La même chose, ${pl(Math.round(totalDays * 1.5), 'jour')}`, daysFactor: 1.5 });
    }
  } else if (isReading(task)) {
    const read = readingFacts(task, fait);
    const from = startOf(task) || read?.list[0]?.value || 0;
    if (!read) Object.assign(c, { percent: null, say: 'Aucun relevé', value: '0', valueLabel: 'relevé', widgets: [], weeks: [], weeksText: '', good: '', bad: '', gapText: '', done: 'Aucun relevé' });
    else {
      const moved = Math.round((read.latest - from) * 100) / 100;
      const way = Math.abs(goal - from);
      const right = goal ? Math.sign(goal - from) === Math.sign(moved) || moved === 0 : true;
      const low = [...read.list].sort((a, b) => (goal >= from ? b.value - a.value : a.value - b.value))[0];
      const mids = read.list.length > 3 ? [read.list[Math.floor(read.list.length / 3)], read.list[Math.floor((read.list.length * 2) / 3)]] : [];
      Object.assign(c, {
        percent: goal && way ? (read.reached ? 100 : Math.max(0, Math.round((right ? Math.abs(moved) : 0) / way * 100))) : null,
        say: `Tu es passé de ${quantityText(from)} à ${show(read.latest)}`, value: `${moved > 0 ? '+' : ''}${quantityText(moved)}`, valueLabel: goal ? `sur ${goal - from > 0 ? '+' : ''}${quantityText(goal - from)}` : unit || 'en tout',
        promised: goal ? `Arriver à ${show(goal)}` : span, done: `${show(read.latest)} au dernier relevé`, gapText: goal ? (read.reached ? 'Objectif atteint.' : `Il restait ${show(read.gap ?? 0)}.`) : '',
        widgets: [{ value: quantityText(read.latest), label: 'Dernier relevé', tone: read.reached ? 'ok' : 'warn' }, { value: `${moved > 0 ? '+' : ''}${quantityText(moved)}`, label: 'Depuis le début', tone: right ? 'ok' : 'bad' }, { value: String(read.count), label: read.count > 1 ? 'relevés faits' : 'relevé fait', tone: 'plain' }, { value: quantityText(low.value), label: `${goal >= from ? 'Ton plus haut' : 'Ton plus bas'}, ${formatHumanDate(low.date)}`, tone: 'ok' }],
        weeks: [], weeksText: '', detail: { title: 'Le chemin', lines: [{ label: `${formatHumanDate(start)}, départ`, value: show(from), tone: 'plain' }, ...mids.map((entry) => ({ label: formatHumanDate(entry.date), value: show(entry.value), tone: 'plain' as WhereTone })), { label: `${formatHumanDate(read.date)}, fin`, value: show(read.latest), tone: read.reached ? 'ok' : 'warn' }] },
      });
      const wrong = [...read.list].slice(1).sort((a, b) => (goal >= from ? a.change - b.change : b.change - a.change))[0];
      c.good = `Ton meilleur relevé : ${show(low.value)}, le ${formatHumanDate(low.date)}.`;
      c.bad = wrong && (goal >= from ? wrong.change < 0 : wrong.change > 0) ? `${wrong.change > 0 ? '+' : ''}${show(wrong.change)} le ${formatHumanDate(wrong.date)}.` : '';
      c.idea = goal && !read.reached ? `Il reste ${show(read.gap ?? 0)} : prolonge ou relance pour finir le chemin.` : '';
    }
  } else if (type === 'rechute') {
    const falls = rows.filter((row) => row.relapseEvent === 'relapse'); const near = rows.filter((row) => row.relapseEvent === 'near_miss').length;
    const fell = [...new Set(falls.map((row) => row.date))].sort(); const span2 = diff(start, end) + 1; const held = span2 - fell.length;
    const marks = [addDays(start, -1), ...fell, addDays(end, 1)]; let longest = { n: 0, from: start, to: start };
    marks.slice(1).forEach((date, i) => { const n = diff(marks[i], date) - 1; if (n > longest.n) longest = { n, from: addDays(marks[i], 1), to: addDays(date, -1) }; });
    const lastRun = diff(marks[marks.length - 2], end);
    const weeks: Closure['weeks'] = [];
    for (let d = start; d <= end; d = addDays(d, 7)) { const to = addDays(d, 6) < end ? addDays(d, 6) : end; const n = fell.filter((date) => date >= d && date <= to).length; const len = diff(d, to) + 1; weeks.push({ from: d, to, value: `${len - n}/${len}`, tone: n === 0 ? 'ok' : n < 3 ? 'warn' : 'bad' }); }
    Object.assign(c, { percent: Math.round(held / span2 * 100), say: `Tu as tenu ${pl(held, 'jour')} sur ${span2}`, value: `${held}/${span2}`, valueLabel: 'jours tenus', promised: `${span} sans rechute`, done: `${pl(held, 'jour tenu', 'jours tenus')}, ${pl(falls.length, 'rechute')}`, gapText: falls.length ? 'Tu es reparti après chaque rechute.' : 'Aucune rechute.',
      widgets: [{ value: `${longest.n} j`, label: 'Ta plus longue série', tone: 'ok' }, { value: String(falls.length), label: falls.length > 1 ? 'rechutes' : 'rechute', tone: falls.length ? 'warn' : 'ok' }, { value: String(near), label: 'fois où tu as failli', tone: 'plain' }, { value: `${lastRun} j`, label: 'sans rechute à la fin', tone: 'ok' }],
      weeks, weeksText: fell.length ? `Rechutes : ${fell.slice(0, 6).map((date) => formatHumanDate(date)).join(', ')}${fell.length > 6 ? '…' : ''}.` : 'Aucune rechute du début à la fin.',
      good: longest.n ? `${pl(longest.n, 'jour')} de suite, du ${formatHumanDate(longest.from)} au ${formatHumanDate(longest.to)}.` : '', bad: '' });
    const days2 = new Map<string, number>(); falls.forEach((row) => { const name = WEEKDAYS[dateKeyToDate(row.date).getDay()]; days2.set(name, (days2.get(name) ?? 0) + 1); });
    if (falls.length) c.detail = { title: 'Quand c’est arrivé', lines: [...days2.entries()].sort((a, b) => b[1] - a[1]).map(([name, n]) => ({ label: cap(name), value: String(n), tone: 'warn' })) };
    const often = top(days2); if (often && often[1] > 1) c.bad = `Le ${often[0]} : ${often[1]} rechutes.`;
    c.idea = `Repars pour ${span} : tu finis sur ${pl(lastRun, 'jour tenu', 'jours tenus')}.`;
  } else if (type === 'list_calculated') {
    const spent = Math.round(fait.filter((row) => !isIncompleteList(row)).reduce((sum, row) => sum + getExecutionEffectiveValue(row), 0)); const ref = task.valueConfig?.listeReference ?? (goal ? 'objectif' : 'aucune'); const budget = ref === 'budget';
    const limit = ref === 'aucune' ? 0 : Math.round(task.valueConfig?.listeReferenceActuelle || goal);
    const source = (task.valueConfig?.listeOrganisation ?? 'unique') === 'multiple' ? fait : fait.slice(-1);
    const products = new Map<string, { total: number; n: number }>();
    source.flatMap((row) => row.cashierItems ?? []).forEach((item) => { const name = item.product?.trim() || 'Sans nom'; const old = products.get(name) ?? { total: 0, n: 0 }; products.set(name, { total: old.total + item.total * (item.groupeSign ?? 1), n: old.n + 1 }); });
    const sorted = [...products.entries()].sort((a, b) => b[1].total - a[1].total); const lines = sorted.reduce((n, [, item]) => n + item.n, 0); const rest = sorted.slice(3).reduce((n, [, item]) => n + item.total, 0);
    const over = limit ? spent - limit : 0;
    Object.assign(c, { percent: !limit ? null : budget ? (over <= 0 ? 100 : Math.max(0, 89 - Math.round(over / limit * 100))) : Math.round(spent / limit * 100),
      say: `${budget ? 'Tu as dépensé' : 'Tu as atteint'} ${show(spent)}${limit ? ` sur ${quantityText(limit)}` : ''}`, value: quantityText(spent), valueLabel: limit ? `sur ${quantityText(limit)}` : unit || 'en tout', promised: limit ? (budget ? `Rester sous ${show(limit)}` : `Atteindre ${show(limit)}`) : span, done: `${show(spent)}${budget ? ' dépensés' : ''}`,
      gapText: !limit ? '' : budget ? (over <= 0 ? `Il reste ${show(-over)}.` : `${cap(show(over))} de trop.`) : over >= 0 ? `${cap(show(over))} de plus que prévu.` : `Il a manqué ${show(-over)}.`,
      widgets: [...(limit ? [{ value: quantityText(Math.abs(over)), label: budget ? (over <= 0 ? 'économisés' : 'de trop') : over >= 0 ? 'de plus' : 'manquants', tone: (budget ? over <= 0 : over >= 0) ? 'ok' : 'bad' }] : []), { value: String(fait.length), label: fait.length > 1 ? 'saisies' : 'saisie', tone: 'plain' }, { value: String(lines), label: lines > 1 ? 'lignes' : 'ligne', tone: 'plain' }, ...(sorted[0] ? [{ value: quantityText(sorted[0][1].total), label: `Plus grosse ligne, ${sorted[0][0]}`, tone: 'plain' }] : [])] as Widget[],
      weeks: [], weeksText: '', detail: sorted.length ? { title: budget ? 'Où est parti l’argent' : 'Ce qui compte le plus', lines: [...sorted.slice(0, 3).map(([name, item]) => ({ label: `${name}${item.n > 1 ? `, ${item.n} fois` : ''}`, value: quantityText(item.total), tone: 'plain' as WhereTone })), ...(sorted.length > 3 ? [{ label: `Autres, ${pl(sorted.length - 3, 'ligne')}`, value: quantityText(rest), tone: 'plain' as WhereTone }] : [])] } : null,
      good: budget && limit && over <= 0 ? 'Le budget n’a pas été dépassé.' : '', bad: '' });
    const repeat = sorted.filter(([, item]) => item.n > 1).sort((a, b) => b[1].n - a[1].n)[0]; if (repeat) c.bad = `${repeat[0]} revient ${repeat[1].n} fois, pour ${show(repeat[1].total)}.`;
    c.idea = limit ? 'Relance avec les mêmes lignes.' : '';
  } else {
    const verb = type === 'pointage' ? 'coché' : type === 'pointage_calculation' ? 'obtenu' : type === 'counting_list' ? 'compté' : type === 'chronocompta' ? 'atteint' : chrono ? 'passé' : 'fait';
    const noun = type === 'chronocompta' ? 'paliers' : type === 'counting_list' ? 'lignes' : type === 'pointage_calculation' ? 'points' : type === 'simple' && !interval ? 'fois' : '';
    const named = (n: number) => (noun ? pl(n, noun.replace(/s$/, '') === 'foi' ? 'fois' : noun.replace(/s$/, ''), noun) : show(n));
    c.say = `Tu as ${verb} ${named(done)}${due > 0 ? ` sur ${bare(due)}` : ''}`; c.done = named(done);
    if (noun) { if (perDay) c.promised = `${named(Math.round(perDay * 10) / 10)} par jour, ${span}`; if (due > 0) c.gapText = missing > 0 ? `Il a manqué ${named(missing)}.` : missing < 0 ? `${cap(named(-missing))} de plus que prévu.` : 'Rien n’a manqué.'; }
    if ((type === 'counting_list' || type === 'simple') && !interval && goal) c.promised = `${named(goal)} en ${span}`;
    if (type === 'pointage') {
      const names = (task.valueConfig?.pointageItems ?? []).filter((item) => !item.startsWith('§ ')); const ok = new Set((task.valueConfig?.pointageOptions ?? []).filter((option) => option.countsAsDone).map((option) => option.id)); const nights = parts.filter((part) => part.due > 0).length;
      const last = new Map<string, Execution>(); fait.forEach((row) => last.set(row.date, row));
      const lines = names.map((name) => { let n = 0; last.forEach((row) => { const answer = row.pointageResponses?.[name]; const snapshot = (row.pointageOptionsSnapshot ?? []).filter((option) => option.countsAsDone).map((option) => option.id); const counts = snapshot.length ? snapshot : ok.size ? [...ok] : ['ok']; if (row.pointageCheckedItems?.includes(name) || (answer && counts.includes(answer))) n += 1; }); return { label: name, n }; });
      if (lines.length && nights) { c.detail = { title: 'Point par point', lines: lines.map((line) => ({ label: line.label, value: `${line.n}/${nights}`, tone: toneFor(line.n, nights) })) };
        const order = [...lines].sort((a, b) => b.n - a.n); const first = order[0]; const lastOne = order[order.length - 1];
        if (first.n > lastOne.n) { c.good = first.n >= nights ? `« ${first.label} » n’a jamais été oublié.` : `« ${first.label} » : ${first.n} fois sur ${nights}.`; c.bad = `« ${lastOne.label} » a manqué ${nights - lastOne.n} fois.`; c.idea = `Mets « ${lastOne.label} » en premier dans la liste.`; } }
      c.widgets[2] = { value: quantityText(Math.max(0, missing)), label: 'points oubliés', tone: missing > 0 ? 'warn' : 'ok' };
    } else if (type === 'pointage_calculation') {
      const lost = new Map<string, { n: number; total: number }>(); let full = 0; let bestScore = 0;
      fait.forEach((row) => { let clean = true; (row.cashierItems ?? []).forEach((item) => { const planned = Number(item.originalTotal ?? item.total) || 0; const got = item.priceValidated === true ? planned : item.priceValidated === false ? item.total : 0; if (planned - got > 1e-6) { clean = false; const old = lost.get(item.product) ?? { n: 0, total: 0 }; lost.set(item.product, { n: old.n + 1, total: old.total + planned - got }); } }); if (clean && row.cashierItems?.length) full += 1; bestScore = Math.max(bestScore, getExecutionEffectiveValue(row)); });
      const lines = [...lost.entries()].sort((a, b) => b[1].total - a[1].total);
      c.detail = lines.length ? { title: 'Ce qui a coûté des points', lines: lines.slice(0, 5).map(([name, item]) => ({ label: `${name}, manqué ${item.n} fois`, value: `−${quantityText(item.total)}`, tone: 'warn' })) } : null;
      c.widgets = [{ value: String(full), label: full > 1 ? 'contrôles complets' : 'contrôle complet', tone: full ? 'ok' : 'plain' }, { value: String(fait.length - full), label: 'incomplets', tone: fait.length - full ? 'warn' : 'ok' }, { value: quantityText(bestScore), label: 'Meilleur contrôle', tone: 'ok' }, { value: String(fait.length), label: fait.length > 1 ? 'contrôles faits' : 'contrôle fait', tone: 'plain' }];
      const often = [...lost.entries()].sort((a, b) => b[1].n - a[1].n)[0]; if (often) { c.bad = `${often[0]} a manqué ${often[1].n} fois.`; c.idea = `Commence le contrôle par ${often[0]}.`; }
    } else if (chrono || type === 'chronocompta') {
      const lengths = fait.map((row) => ({ row, min: chrono ? amountOfRow(task, row) : getExecutionEffectiveValue(row) * (task.valueConfig?.chronocomptaMinutes ?? 12) }));
      const longest = lengths.reduce((n, item) => Math.max(n, item.min), 0); const total = lengths.reduce((n, item) => n + item.min, 0);
      const moments: [string, number][] = [['Matin, avant 12:00', 0], ['Après-midi', 0], ['Soir, après 18:00', 0]];
      lengths.forEach(({ row, min }) => { const at = row.actualStartAt ?? row.createdAt; if (!at) return; const h = new Date(at).getHours(); moments[h < 12 ? 0 : h < 18 ? 1 : 2][1] += min; });
      const main = [...moments].sort((a, b) => b[1] - a[1])[0];
      c.detail = { title: chrono ? 'Tes moments' : 'Le temps', lines: [...(chrono ? [] : [{ label: 'Temps converti', value: fmtMin(total), tone: 'ok' as WhereTone }]), ...moments.filter(([, min]) => min > 0).map(([label, min]) => ({ label, value: fmtMin(min), tone: (label === main[0] ? 'ok' : 'plain') as WhereTone }))] };
      c.widgets = [completeW, seriesW, { value: fmtMin(longest), label: 'Plus longue séance', tone: 'ok' }, { value: String(fait.length), label: fait.length > 1 ? 'séances' : 'séance', tone: 'plain' }];
      if (main[1] > 0) c.idea = `Garde ce moment : ${main[0].toLowerCase()}.`;
    } else if (type === 'counting_list') {
      const dayCounts = [...byDate.entries()].map(([date, list]) => ({ date, n: list.reduce((sum, row) => sum + getExecutionEffectiveValue(row), 0) })).filter((entry) => entry.n > 0).sort((a, b) => b.n - a.n);
      const all = fait.flatMap((row) => row.countedRows ?? []); const columns = task.valueConfig?.countingColumns ?? [];
      const todo = all.filter((row) => columns.some((column) => column.required && !String(row[column.id] ?? '').trim())).length;
      const group = columns.slice(1).map((column) => { const map = new Map<string, number>(); all.forEach((row) => { const key = String(row[column.id] ?? '').trim(); if (key) map.set(key, (map.get(key) ?? 0) + 1); }); return { column, map }; }).find(({ map }) => map.size > 1 && map.size <= Math.max(8, all.length / 3));
      c.detail = group ? { title: `Par ${group.column.label.toLowerCase()}`, lines: [...group.map.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([label, n]) => ({ label, value: String(n), tone: 'plain' })) } : dayCounts.length ? { title: 'Tes meilleurs jours', lines: dayCounts.slice(0, 3).map((entry) => ({ label: formatHumanDate(entry.date), value: `+${quantityText(entry.n)}`, tone: 'ok' })) } : null;
      c.widgets = [{ value: quantityText(done), label: 'lignes comptées', tone: toneFor(done, due) }, { value: String(dayCounts.length), label: dayCounts.length > 1 ? 'jours avec un ajout' : 'jour avec un ajout', tone: 'ok' }, { value: quantityText(dayCounts[0]?.n ?? 0), label: 'Ton meilleur jour', tone: 'ok' }, ...(columns.some((column) => column.required) && all.length ? [{ value: String(todo), label: todo > 1 ? 'lignes à compléter' : 'ligne à compléter', tone: (todo ? 'warn' : 'ok') as WhereTone }] : [])];
      c.bad = todo ? `${pl(todo, 'ligne')} à compléter.` : ''; if (dayCounts[0]) c.good = `Ton meilleur jour : ${quantityText(dayCounts[0].n)}, le ${formatHumanDate(dayCounts[0].date)}.`; if (todo) c.idea = 'Complète les lignes avant d’archiver.';
    } else {
      const week = parts.filter((part) => part.due > 0 && ![0, 6].includes(dateKeyToDate(part.day.date).getDay())); const end2 = parts.filter((part) => part.due > 0 && [0, 6].includes(dateKeyToDate(part.day.date).getDay()));
      const kept = (list: typeof parts) => list.filter((part) => part.done >= part.due - 1e-6).length;
      if (isQuantity(task)) {
        const active = parts.filter((part) => part.done > 0);
        if (isDown(task)) Object.assign(c, { percent: null, say: `Tu as retiré ${show(Math.abs(done - startOf(task)))}`, value: quantityText(done), valueLabel: 'restent', gapText: '', widgets: [], weeks: [], weeksText: '' });
        else c.widgets = [completeW, seriesW, { value: quantityText(best?.done ?? 0), label: 'Ton meilleur jour', tone: 'ok' }, { value: String(empty.length), label: empty.length > 1 ? 'jours sans rien' : 'jour sans rien', tone: empty.length ? 'bad' : 'ok' }];
        c.detail = active.length ? { title: 'Tes records', lines: [...(best ? [{ label: `Meilleur jour, ${formatHumanDate(best.day.date)}`, value: quantityText(best.done), tone: 'ok' as WhereTone }] : []), { label: 'Moyenne d’un jour fait', value: quantityText(Math.round(active.reduce((n, part) => n + part.done, 0) / active.length * 10) / 10), tone: 'plain' }, { label: 'Jours incomplets', value: String(partial.length), tone: partial.length ? 'warn' : 'ok' }] } : null;
        const over = parts.filter((part) => part.due > 0 && part.done > part.due * 1.15).length;
        if (!isDown(task) && over > parts.length / 2) c.idea = `Tu dépasses souvent ta quantité du jour : vise un peu plus haut.`;
      } else if (week.length && end2.length) {
        c.detail = { title: 'Les jours', lines: [{ label: 'En semaine', value: `${kept(week)}/${week.length}`, tone: toneFor(kept(week), week.length) }, { label: 'Le week-end', value: `${kept(end2)}/${end2.length}`, tone: toneFor(kept(end2), end2.length) }] };
      }
    }
    const scalable = goal > 0 && !isDown(task) && ['counter', 'valeur_simple', 'counting_list', 'chronometer'].includes(type);
    if (scalable) c.plans.push({ id: 'more', title: 'Plus ambitieuse', hint: `${chrono ? `${fmtMin(goal / 60 * 1.2)} par jour` : `${named(Math.round(goal * 1.2))} en tout`}`, targetFactor: 1.2 }, { id: 'less', title: 'Plus facile', hint: `${chrono ? `${fmtMin(goal / 60 * 0.8)} par jour` : `${named(Math.round(goal * 0.8))} en tout`}`, targetFactor: 0.8 });
    else c.plans.push({ id: 'more', title: 'Plus longtemps', hint: `La même chose, ${pl(Math.round(totalDays * 1.5), 'jour')}`, daysFactor: 1.5 });
  }
  if (!c.plans.some((plan) => plan.id !== 'less')) c.plans.push({ id: 'more', title: 'Plus longtemps', hint: `La même chose, ${pl(Math.round(totalDays * 1.5), 'jour')}`, daysFactor: 1.5 });
  c.plans = [{ id: 'same' as const, title: 'La même', hint: `${span}, mêmes réglages` }, ...(['idea', 'more', 'less'] as const).flatMap((id) => c.plans.filter((plan) => plan.id === id))];
  // « 21 déc. » finit déjà par un point.
  for (const key of ['good', 'bad', 'weeksText', 'gapText'] as const) c[key] = c[key].replace(/\.\.$/, '.');
  if (c.percent != null) c.kind = outcomeFromPercent(c.percent);
  if (!c.idea) c.idea = c.percent == null ? '' : c.percent >= 90 ? 'Tu as tenu parole. Tu peux repartir.' : c.percent >= 60 ? 'Tu as fait le plus gros. Relance pour aller au bout.' : 'Relance avec un objectif plus facile à tenir.';
  return c;
}

/** Ce que change une relance : dates, heures, objectif. Un objectif « en tout » suit la durée ; un objectif « par jour » non. */
export function relaunchSettings(task: Task, plan: RelaunchPlan, startDate: string): { startDate: string; endDate: string; targetValue: number; times?: string[] } {
  const length = task.endDate ? diff(task.startDate, task.endDate) + 1 : 1;
  const days = Math.max(1, Math.round(length * (plan.daysFactor ?? 1)));
  const perDay = task.trackingType === 'chronometer' || task.trackingType === 'pointage' || task.trackingType === 'pointage_calculation' || isInterval(task) || isReading(task) || isOnce(task);
  const oldTimes = task.valueConfig?.executionTimes?.length ?? 0;
  const factor = (plan.targetFactor ?? 1) * (perDay ? 1 : days / length) * (plan.times && oldTimes ? plan.times.length / oldTimes : 1);
  return { startDate, endDate: addDays(startDate, days - 1), targetValue: Math.round((Number(task.targetValue) || 0) * factor * 100) / 100, ...(plan.times ? { times: plan.times } : {}) };
}
