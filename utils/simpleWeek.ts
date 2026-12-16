import { addDays, dateKeyToDate } from '@/utils/date';
import { calculateDayScore, defaultDayScoreSettings } from '@/utils/dayScore';
import type { Execution, Task } from '@/utils/types';

/** ✓ tenu · ✗ pas tenu · « t » aujourd'hui, pas encore fini · vide : rien d'attendu ou à venir. */
export type DayMark = 'y' | 'n' | 't' | '';

export function weekDates(today: string): string[] {
  const dow = (dateKeyToDate(today).getDay() + 6) % 7; // lundi = 0
  const monday = addDays(today, -dow);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

export function dayMark(tasks: readonly Task[], executions: readonly Execution[], date: string, today: string, now: Date): DayMark {
  if (date > today) return '';
  const score = calculateDayScore(tasks, executions, date, defaultDayScoreSettings, now);
  if (score.progress == null || score.possible <= 0) return '';
  if (score.progress >= 99.5) return 'y';
  return date === today && !score.closed ? 't' : 'n';
}

export const weekMarks = (tasks: readonly Task[], executions: readonly Execution[], today: string, now: Date): DayMark[] =>
  weekDates(today).map((date) => dayMark(tasks, executions, date, today, now));
