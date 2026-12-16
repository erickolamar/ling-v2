import { dateToKey } from '@/utils/date';
import type { Execution, HourTracking, Task } from '@/utils/types';

export const TOLERANCES = [0, 5, 10, 15, 30] as const;
export const JUSTIFICATION_REASONS = ['Réveil tardif', 'Imprévu', 'Fatigue', 'Autre'] as const;

/** Heure proposée pour une Ling de durée : sa première heure de rappel, si elle en a une. */
export function proposedHour(task: Task): string | undefined {
  const time = task.reminders?.find((value) => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value));
  return time;
}

export function isDurationTask(task: Task) {
  return task.trackingType === 'chronometer' || task.trackingType === 'chronocompta';
}

/** Suivi actif, ou undefined. */
export function hourTrackingOf(task: Task): HourTracking | undefined {
  const h = task.hourTracking;
  return h && h.enabled && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(h.time) ? h : undefined;
}

/** Faut-il suivre l'heure ce jour-là ? */
export function hourTrackedOn(task: Task, date: string): boolean {
  const h = hourTrackingOf(task);
  if (!h) return false;
  if (h.excludedDates?.includes(date)) return false;
  if (h.weekdays?.length) {
    const d = new Date(`${date}T12:00:00`);
    const weekday = (d.getDay() + 6) % 7;
    if (!h.weekdays.includes(weekday)) return false;
  }
  return true;
}

/** Retard en minutes du lancement `startIso` par rapport à l'heure prévue du jour (jamais négatif). */
export function delayMinutes(date: string, time: string, startIso: string): number {
  const planned = Date.parse(`${date}T${time}:00`);
  const started = Date.parse(startIso);
  if (!Number.isFinite(planned) || !Number.isFinite(started)) return 0;
  return Math.max(0, Math.floor((started - planned) / 60000));
}

export type HourStatus = 'on_time' | 'tolerated' | 'late';
export function hourStatus(delay: number, tolerance: number): HourStatus {
  if (delay <= 0) return 'on_time';
  return delay <= tolerance ? 'tolerated' : 'late';
}

/** « 6 h 00 » */
export function hourLabel(time: string) {
  const [h, m] = time.split(':');
  return `${Number(h)} h ${m}`;
}

/** Première exécution de la journée (la lancée à l'heure, ou la plus proche de l'heure prévue). */
export function firstOfDay(rows: Execution[], date: string): Execution | undefined {
  return rows.filter((e) => e.date === date && e.actualStartAt).sort((a, b) => String(a.actualStartAt).localeCompare(String(b.actualStartAt)))[0];
}

export type HourStats = {
  tracked: number;
  onTime: number;
  tolerated: number;
  late: number;
  missed: number;
  averageDelay: number;
  streak: number;
  bestStreak: number;
  recent: { date: string; delay: number | null }[];
  weekDone: number;
  weekTarget?: number;
};

/** Statistiques sur les `days` derniers jours jusqu'à `today` inclus. */
export function hourStats(task: Task, rows: Execution[], today: string, days = 14): HourStats | undefined {
  const h = hourTrackingOf(task);
  if (!h) return undefined;
  const out: HourStats = { tracked: 0, onTime: 0, tolerated: 0, late: 0, missed: 0, averageDelay: 0, streak: 0, bestStreak: 0, recent: [], weekDone: 0, weekTarget: h.weeklyTarget };
  const base = new Date(`${today}T12:00:00`);
  let delaySum = 0; let delayCount = 0; let run = 0;
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(base); d.setDate(d.getDate() - i);
    const key = dateToKey(d);
    if (!hourTrackedOn(task, key)) continue;
    const first = firstOfDay(rows, key);
    if (!first?.actualStartAt) {
      if (key !== today) { out.tracked += 1; out.missed += 1; run = 0; out.recent.push({ date: key, delay: null }); }
      continue;
    }
    const delay = delayMinutes(key, h.time, first.actualStartAt);
    const st = hourStatus(delay, h.tolerance);
    out.tracked += 1; delaySum += delay; delayCount += 1;
    out.recent.push({ date: key, delay });
    if (st === 'late') { out.late += 1; run = 0; } else { out.onTime += 1; if (st === 'tolerated') out.tolerated += 1; run += 1; out.bestStreak = Math.max(out.bestStreak, run); }
  }
  out.streak = run;
  out.averageDelay = delayCount ? Math.round(delaySum / delayCount) : 0;
  // semaine en cours (lundi → aujourd'hui)
  const monday = new Date(base); monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  for (let d = new Date(monday); dateToKey(d) <= today; d.setDate(d.getDate() + 1)) {
    const key = dateToKey(d); const first = firstOfDay(rows, key);
    if (first?.actualStartAt && hourTrackedOn(task, key) && hourStatus(delayMinutes(key, h.time, first.actualStartAt), h.tolerance) !== 'late') out.weekDone += 1;
  }
  return out;
}
