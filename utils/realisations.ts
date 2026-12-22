import { dateKeyToDate } from './date';
import { plannedExecutionTimesOnDate } from './dailyProgress';
import { computeDiscipline, type DisciplineSlot } from './engagementPlan';
import { timeToleranceOf } from './followLevel';
import { type DayScoreSettings } from './dayScore';
import { isValidated, lingDays, markOf, type DayMark, type LingDay } from './dayValidation';
import type { ProgramSessionV2 } from './reformV2';
import { getExecutionEffectiveValue, type Execution, type Task } from './types';

const MAX_COUNTABLE = 20;

/** y fait · late fait en retard · off fait hors de la plage · n ratée · skip non faite (suivi Libre, sans reproche) · todo à venir */
export type RealisationStatus = 'y' | 'late' | 'off' | 'n' | 'skip' | 'todo';
export type Realisation = {
  /** Statut brut (avant adoucissement du suivi Libre), pour le barème de discipline. */
  raw?: RealisationStatus; /** Exécution qui a rempli cette réalisation. */ rowId?: string; key: string; time: string | null; label: string; status: RealisationStatus; doneAt?: string; note?: string };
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

/** Plages de réalisation du jour (heures de début et de fin, en minutes). */
export function windowsOn(task: Task, date: string) {
  const weekday = dateKeyToDate(date).getDay();
  return (task.scheduleWindows ?? [])
    .filter((w) => (!w.days?.length || w.days.includes(weekday)) && /^\d{1,2}:\d{2}$/.test(w.startTime ?? '') && /^\d{1,2}:\d{2}$/.test(w.endTime ?? ''))
    .map((w) => { const start = minutesOf(w.startTime); const end = minutesOf(w.endTime); return { start, end: end > start ? end : end + 1440 }; });
}

/** Une Ling se compte en réalisations quand son objectif d'un jour est un petit nombre entier (verres, prises, créneaux). */
export function isCountable(task: Task, target: number) {
  if (!['execution', 'counter', 'pointage', 'simple'].includes(task.trackingType as string)) return false;
  if (!(Number.isInteger(target) && target > 0 && target <= MAX_COUNTABLE)) return false;
  // Un intervalle se compte en minutes, pas en réalisations.
  if (task.trackingType === 'simple' && task.valueConfig?.intervalMode === 'time') return false;
  if (task.trackingType !== 'counter') return true;
  // Un compteur se compte en réalisations quand chaque pas vaut 1 (verres, prises) ; pas pour des minutes, des kilos ou des pas de 5.
  const step = Number(task.valueConfig?.counterStep ?? 1) || 1;
  const unit = (task.valueConfig?.valueUnit ?? '').trim().toLowerCase();
  return step === 1 && !/^(min|minutes?|h|heures?|sec|secondes?|kg|g|km|m|l|litres?|%)$/.test(unit);
}

/** Les réalisations d'un jour, avec leur heure inscrite : faite, faite en retard, ratée ou à venir. */
export function dayItems(task: Task, rows: readonly Execution[], day: LingDay, now: Date): Realisation[] {
  const target = Math.round(day.target);
  if (!isCountable(task, day.target)) return [];
  const level = day.level;
  const tolerance = timeToleranceOf(task);
  const localToday = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const today = localToday === day.date;
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const mine = rows.filter((row) => row.taskId === task.id && row.date === day.date && row.status !== 'not_done')
    .sort((a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? ''));
  const unitWord = task.trackingType === 'execution' ? 'Réalisation' : (task.valueConfig?.valueUnit?.trim() || 'Réalisation').replace(/s$/, '');
  const word = unitWord.charAt(0).toUpperCase() + unitWord.slice(1);
  const times = task.trackingType === 'execution' ? [...plannedExecutionTimesOnDate(task, day.date)].sort() : [];
  const windows = windowsOn(task, day.date);
  const slots = Math.max(target, times.length);
  const used = new Set<number>();
  const units: { id: string; time?: string; plannedTime?: string; delay?: number }[] = [];
  for (const row of mine) {
    const count = Math.max(1, Math.round(getExecutionEffectiveValue(row) || 1));
    for (let i = 0; i < count && units.length < slots + 5; i += 1) {
      units.push({ id: row.id, time: clockOfIso(row.actualEndAt ?? row.createdAt), plannedTime: row.plannedTime, delay: row.executionDelayMinutes });
    }
  }
  // Chaque réalisation va à l'heure pour laquelle elle a été faite ; sans heure prévue, à l'heure libre la plus proche.
  const forTime = new Map<string, number>();
  units.forEach((u, i) => { if (u.plannedTime && times.includes(u.plannedTime) && !forTime.has(u.plannedTime)) forTime.set(u.plannedTime, i); });
  units.forEach((u, i) => {
    if (u.plannedTime && times.includes(u.plannedTime)) return;
    const free = times.filter((time) => !forTime.has(time));
    const at = u.time ? minutesOf(u.time) : null;
    const nearest = at == null ? free[0] : [...free].sort((x, y) => Math.abs(minutesOf(x) - at) - Math.abs(minutesOf(y) - at))[0];
    if (nearest) forTime.set(nearest, i);
  });
  forTime.forEach((i) => used.add(i));
  const items: Realisation[] = [];
  for (let index = 0; index < slots; index += 1) {
    const time = times[index] ?? null;
    const match = time ? forTime.get(time) ?? -1 : units.findIndex((_, i) => !used.has(i));
    const base = { key: `${day.date}-${index}`, time, label: `${word} ${index + 1}` };
    let raw: RealisationStatus; let note: string; let doneAt: string | undefined; let rowId: string | undefined;
    if (match >= 0) {
      used.add(match);
      const u = units[match];
      doneAt = u.time; rowId = u.id;
      const delay = u.delay ?? (time && u.time ? minutesOf(u.time) - minutesOf(time) : 0);
      const at = u.time ? minutesOf(u.time) : null;
      const outside = at != null && windows.length > 0 && !windows.some((w) => (at >= w.start && at <= w.end + tolerance) || (at + 1440 >= w.start && at + 1440 <= w.end + tolerance));
      raw = outside ? 'off' : time && delay > tolerance ? 'late' : 'y';
      note = !u.time ? 'fait' : raw === 'off' ? `fait à ${clockLabel(u.time)} · hors de la plage` : `fait à ${clockLabel(u.time)}`;
    } else if (day.closed) {
      raw = 'n'; note = 'ratée';
    } else if (time && today && nowMin > minutesOf(time) + tolerance) {
      raw = 'n'; note = `ratée · après ${clockLabel(hhmm(minutesOf(time) + tolerance))}`;
    } else {
      raw = 'todo'; note = index < day.expected ? 'attendue' : 'à venir';
    }
    // Libre : aucune faute en route. Le retard et le hors-plage comptent comme faits, le manqué reste neutre.
    const status: RealisationStatus = level === 'libre' ? (raw === 'late' || raw === 'off' ? 'y' : raw === 'n' ? 'skip' : raw) : raw;
    items.push({ ...base, raw, status, doneAt, ...(rowId ? { rowId } : {}), note: level === 'libre' && raw === 'n' ? 'pas faite' : note });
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
    const items = countable ? dayItems(task, own, day, now) : [];
    // Rigoureux : l'heure fait partie de l'engagement. Un jour complet mais fait hors de l'heure devient partiel.
    const offHour = day.level === 'rigoureux' && day.mark === 'y' && items.some((item) => item.time && (item.status === 'late' || item.status === 'off'));
    return { ...day, ...(offHour ? { mark: 'o' as DayMark, offHour } : {}), countable, done, due: target, dueNow, items };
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
  const daysValidated = closed.filter((d) => isValidated(d.progress, threshold) && !d.offHour).length;
  let done: number; let due: number;
  if (countable) {
    done = closed.reduce((s, d) => s + d.done, 0) + (today ? Math.min(today.done, today.dueNow || today.done) : 0);
    due = closed.reduce((s, d) => s + d.due, 0) + (today ? today.dueNow : 0);
  } else { done = daysValidated; due = daysCounted; }
  const percent = due > 0 ? Math.min(100, done / due * 100) : null;
  const waiting = scored.some((d) => d.level === 'libre') && scored.some((d) => !d.closed);
  return { unit: countable ? 'realisations' : 'jours', done, due, mark: percent == null ? '' : waiting ? 't' : markOf(percent, true, threshold), percent,
    daysValidated, daysCounted,
    todayDone: today?.done ?? 0, todayDueNow: today?.dueNow ?? 0, todayDue: today?.due ?? 0, hasToday: !!today && today.countable };
}

/** « 7/10 » : réalisations faites sur prévues (ou jours, pour une quantité). */
export const countText = (t: Pick<RealTally, 'done' | 'due'>) => `${t.done}/${t.due}`;

/**
 * Barème de discipline (ponctualité, régularité) : réservé au suivi Vigilant et Rigoureux, jamais en Libre.
 * Les créneaux à venir ne comptent pas ; « hors plage » et « en retard » valent un demi-point de ponctualité.
 */
export function disciplineOf(_task: Task, days: readonly RealDay[]) {
  const level = days[0]?.level ?? 'vigilant';
  if (level === 'libre' || level === 'sans_suivi') return null;
  const map: Partial<Record<RealisationStatus, DisciplineSlot['status']>> = { y: 'on_time', late: 'late', off: 'off_window', n: 'missed' };
  const slots: DisciplineSlot[] = days.flatMap((d) => d.items.flatMap((item) => {
    const status = map[item.raw ?? item.status];
    return status ? [{ id: item.key, target: 1, realized: status === 'missed' ? 0 : 1, status }] : [];
  }));
  if (!slots.length) return null;
  return computeDiscipline({ slots, mode: 'due', level });
}
