import { addDays, dateKeyToDate } from '@/utils/date';
import { isTaskPlannedOnDate } from '@/utils/dailyProgress';
import type { Execution, Task } from '@/utils/types';

const DAY_NAMES = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const between = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000);

/** « Jour 22 sur 60 », « Commence dans 3 jours » ou « Terminé » : où l'on est dans la durée de l'engagement. */
export function dayOfEngagement(task: Pick<Task, 'startDate' | 'endDate'>, today: string): string {
  const wait = between(today, task.startDate);
  if (wait > 0) return wait === 1 ? 'Commence demain' : `Commence dans ${wait} jours`;
  const day = 1 - wait;
  if (!task.endDate) return `Jour ${day}`;
  if (today > task.endDate) return 'Terminé';
  return `Jour ${day} sur ${between(task.startDate, task.endDate) + 1}`;
}

/** Prévue une seule fois : elle se juge sur toute la période, jamais jour par jour. */
export const isOnce = (task: Pick<Task, 'trackingType' | 'reporting' | 'scheduleRules'>) =>
  task.trackingType === 'execution' && ['once', ''].includes(task.reporting?.frequency ?? 'once') && !task.scheduleRules?.length;

/** Où en est une Ling prévue une seule fois : faite, pas encore, ou plus dans les temps. */
export function onceState(task: Pick<Task, 'startDate' | 'endDate'>, rows: readonly Execution[], today: string): { tone: 'ok' | 'plain' | 'bad'; head: string; done: string[]; daysLeft: number | null } {
  const done = [...new Set(rows.filter((row) => row.status === 'done').map((row) => row.date))].sort();
  const daysLeft = task.endDate && today <= task.endDate ? between(today, task.endDate) : null;
  if (done.length) return { tone: 'ok', head: 'C’est fait', done, daysLeft };
  return task.endDate && today > task.endDate ? { tone: 'bad', head: 'Pas fait, la date est passée', done, daysLeft } : { tone: 'plain', head: 'Pas encore fait', done, daysLeft };
}

/** Les jours prévus, dits simplement : « Tous les jours », « lundi, mercredi et vendredi », « 4 jours par mois ». */
export function plannedDaysText(task: Task, today: string): string {
  if (isOnce(task)) return 'Une seule fois';
  const from = task.startDate > today ? task.startDate : today;
  const planned = Array.from({ length: 28 }, (_, i) => addDays(from, i)).filter((date) => (!task.endDate || date <= task.endDate) && isTaskPlannedOnDate(task, date));
  const span = task.endDate ? Math.min(28, between(from, task.endDate) + 1) : 28;
  if (span <= 0) return '';
  if (planned.length >= span) return 'Tous les jours';
  if (!planned.length) return 'Aucun jour à venir';
  const weekdays = [...new Set(planned.map((date) => dateKeyToDate(date).getDay()))].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
  // Un jour de semaine n'est annoncé que s'il revient chaque semaine.
  const steady = span >= 14 && weekdays.every((day) => { const all = Array.from({ length: span }, (_, i) => addDays(from, i)).filter((date) => dateKeyToDate(date).getDay() === day); return all.every((date) => planned.includes(date)); });
  if (!steady) return `${planned.length} jour${planned.length > 1 ? 's' : ''} prévu${planned.length > 1 ? 's' : ''} sur les ${span} prochains`;
  const names = weekdays.map((day) => DAY_NAMES[day]);
  const text = names.length === 1 ? `Chaque ${names[0]}` : `${names.slice(0, -1).join(', ')} et ${names[names.length - 1]}`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}
