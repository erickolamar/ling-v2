import { addDays, dateKeyToDate } from '@/utils/date';
import { calculateDayScore, defaultDayScoreSettings } from '@/utils/dayScore';
import type { Execution, Task } from '@/utils/types';

/** ✓ vert : plus de 80 % · orange : de 20 à 80 % · ✗ rouge : moins de 20 % · « t » : aujourd'hui, pas fini · vide : rien d'attendu ou à venir. */
export type DayMark = 'y' | 'o' | 'n' | 't' | '';

export const MARK_LOW = 20;
export const MARK_HIGH = 80;

export function weekDates(today: string): string[] {
  const dow = (dateKeyToDate(today).getDay() + 6) % 7; // lundi = 0
  const monday = addDays(today, -dow);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

export function dayMark(tasks: readonly Task[], executions: readonly Execution[], date: string, today: string, now: Date): DayMark {
  if (date > today) return '';
  const score = calculateDayScore(tasks, executions, date, defaultDayScoreSettings, now);
  if (score.progress == null || score.possible <= 0) return '';
  if (score.progress > MARK_HIGH) return 'y';
  if (date === today && !score.closed) return 't';
  return score.progress < MARK_LOW ? 'n' : 'o';
}

/** Marques de la semaine qui contient `anchor` ; `today` borne ce qui est déjà passé (par défaut : `anchor`). */
export const weekMarks = (tasks: readonly Task[], executions: readonly Execution[], anchor: string, now: Date, today: string = anchor): DayMark[] =>
  weekDates(anchor).map((date) => dayMark(tasks, executions, date, today, now));
