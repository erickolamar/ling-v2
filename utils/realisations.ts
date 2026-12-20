import { plannedExecutionTimesOnDate } from './dailyProgress';
import { type DayScoreSettings } from './dayScore';
import { isValidated, lingDays, markOf, type DayMark, type LingDay } from './dayValidation';
import type { ProgramSessionV2 } from './reformV2';
import { getExecutionEffectiveValue, type Execution, type Task } from './types';

/** Tolérance d'une réalisation à heure inscrite : au-delà, elle est « en retard » ; sans rien fait, elle est « ratée ». */
export const TOLERANCE_MIN = 30;
const MAX_COUNTABLE = 20;

export type RealisationStatus = 'y' | 'late' | 'n' | 'todo';
export type Realisation = { key: string; time: string | null; label: string; status: RealisationStatus; doneAt?: string; note?: string };
export type RealDay = LingDay & {
  /** Vrai si la journée se compte en réalisations (7/10) ; sinon en quantité (45/60 min). */
  countable: boolean;
  /** Réalisations faites (plafonnées à ce qui est prévu), prévues sur la journée, attendues à cette heure. */
  done: number; due: number; dueNow: number;
  items: Realisation[];
};

const minutesOf = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return (h || 0) * 60 + (m || 0); };
const hhmm = (minutes: number) => `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
export const clockLabel = (value: string) => { const [h, m] = value.split(':'); return `${Number(h)} h ${m}`; };
const clockOfIso = (iso?: string) => { if (!iso) return undefined; const d = new Date(iso); return Number.isNaN(d.getTime()) ? undefined : hhmm(d.getHours() * 60 + d.getMinutes()); };

/** Une Ling se compte en réalisations quand son objectif d'un jour est un petit nombre entier (verres, prises, créneaux). */
export function isCountable(task: Task, target: number) {
  return ['execution', 'counter', 'pointage', 'simple'].includes(task.trackingType as string) && Number.isInteger(target) && target > 0 && target <= MAX_COUNTABLE;
}

/** Les réalisations d'un jour, avec leur heure inscrite : faite, faite en retard, ratée ou à venir. */
export function dayItems(task: Task, rows: readonly Execution[], day: LingDay, now: Date): Realisation[] {
  const target = Math.round(day.target);
  if (!isCountable(task, day.target)) return [];
  const today = now.toISOString().slice(0, 10) === day.date || new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10) === day.date;
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const mine = rows.filter((row) => row.taskId === task.id && row.date === day.date && row.status !== 'not_done')
    .sort((a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? ''));
  const unitWord = task.trackingType === 'execution' ? 'Réalisation' : (task.valueConfig?.valueUnit?.trim() || 'Réalisation').replace(/s$/, '');
  const word = unitWord.charAt(0).toUpperCase() + unitWord.slice(1);
  const times = task.trackingType === 'execution' ? [...plannedExecutionTimesOnDate(task, day.date)].sort() : [];
  const slots = Math.max(target, times.length);
  const used = new Set<string>();
  const items: Realisation[] = [];
  // Les mouvements faits, ramenés à des unités : une ligne de valeur 3 vaut 3 réalisations.
  const units: { time?: string; plannedTime?: string; delay?: number; rowId: string }[] = [];
  for (const row of mine) {
    const count = Math.max(1, Math.round(getExecutionEffectiveValue(row) || 1));
    for (let i = 0; i < count && units.length < slots + 5; i += 1) {
      units.push({ time: clockOfIso(row.actualEndAt ?? row.createdAt), plannedTime: row.plannedTime, delay: row.executionDelayMinutes, rowId: row.id });
    }
  }
  for (let index = 0; index < slots; index += 1) {
    const time = times[index] ?? null;
    let match = time ? units.findIndex((u, i) => !used.has(String(i)) && u.plannedTime === time) : -1;
    if (match < 0) match = units.findIndex((_, i) => !used.has(String(i)));
    const label = `${word} ${index + 1}`;
    if (match >= 0) {
      used.add(String(match));
      const u = units[match];
      const delay = u.delay ?? (time && u.time ? minutesOf(u.time) - minutesOf(time) : 0);
      items.push({ key: `${day.date}-${index}`, time, label, status: time && delay > TOLERANCE_MIN ? 'late' : 'y', doneAt: u.time,
        note: u.time ? `fait à ${clockLabel(u.time)}` : 'fait' });
    } else if (day.date < (today ? '0000' : day.date) || (!today && day.closed)) {
      items.push({ key: `${day.date}-${index}`, time, label, status: 'n', note: 'ratée' });
    } else if (time && today && nowMin > minutesOf(time) + TOLERANCE_MIN) {
      items.push({ key: `${day.date}-${index}`, time, label, status: 'n', note: `ratée · ${clockLabel(hhmm(minutesOf(time) + TOLERANCE_MIN))}` });
    } else {
      items.push({ key: `${day.date}-${index}`, time, label, status: 'todo', note: index < day.expected ? 'attendue' : 'à venir' });
    }
  }
  return items;
}

/** Jours de la Ling avec leurs réalisations (comptes, attendues à cette heure, statut à l'heure inscrite). */
export function realisationDays(
  task: Task, executions: readonly Execution[], dates: readonly string[], settings: DayScoreSettings,
  now = new Date(), programs: Record<string, readonly ProgramSessionV2[]> = {},
): RealDay[] {
  const own = executions.filter((row) => row.taskId === task.id);
  return lingDays(task, own, dates, settings, now, programs).map((day) => {
    const countable = day.progress != null && !day.excluded && isCountable(task, day.target);
    const target = countable ? Math.round(day.target) : 0;
    const done = countable ? Math.min(target, Math.round(day.actual)) : 0;
    const dueNow = countable ? (day.closed ? target : Math.min(target, Math.max(0, Math.round(day.expected)))) : 0;
    return { ...day, countable, done, due: target, dueNow, items: countable ? dayItems(task, own, day, now) : [] };
  });
}

export type RealTally = {
  /** « realisations » (7/10) quand toutes les journées se comptent ainsi, sinon « jours » (13/18). */
  unit: 'realisations' | 'jours';
  done: number; due: number; mark: DayMark; percent: number | null;
  /** Lecture secondaire : jours validés sur jours finis. */
  daysValidated: number; daysCounted: number;
  /** Jour en cours : fait / attendu à cette heure. */
  todayDone: number; todayDueNow: number; todayDue: number; hasToday: boolean;
};

/** Total à ce jour : les jours finis comptent en entier, le jour en cours compte ce qui est attendu à cette heure. */
export function tallyRealisations(days: readonly RealDay[], threshold: number): RealTally {
  const scored = days.filter((d) => d.progress != null && !d.excluded);
  const countable = scored.length > 0 && scored.every((d) => d.countable);
  const closed = scored.filter((d) => d.closed);
  const today = scored.find((d) => !d.closed);
  const daysCounted = closed.length;
  const daysValidated = closed.filter((d) => isValidated(d.progress, threshold)).length;
  let done: number; let due: number;
  if (countable) {
    done = closed.reduce((s, d) => s + d.done, 0) + (today ? Math.min(today.done, today.dueNow || today.done) : 0);
    due = closed.reduce((s, d) => s + d.due, 0) + (today ? today.dueNow : 0);
  } else { done = daysValidated; due = daysCounted; }
  const percent = due > 0 ? Math.min(100, done / due * 100) : null;
  return { unit: countable ? 'realisations' : 'jours', done, due, mark: percent == null ? '' : markOf(percent, true, threshold), percent,
    daysValidated, daysCounted,
    todayDone: today?.done ?? 0, todayDueNow: today?.dueNow ?? 0, todayDue: today?.due ?? 0, hasToday: !!today && today.countable };
}

/** « 7/10 » : réalisations faites sur prévues (ou jours, pour une quantité). */
export const countText = (t: Pick<RealTally, 'done' | 'due'>) => `${t.done}/${t.due}`;
