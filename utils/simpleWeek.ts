import { addDays, dateKeyToDate } from '@/utils/date';
import { calculateDayScore, defaultDayScoreSettings } from '@/utils/dayScore';
import { DEFAULT_THRESHOLD, markOf, type DayMark } from '@/utils/dayValidation';
import type { Execution, Task } from '@/utils/types';

/** ✓ vert : plus du seuil (80 % par défaut) · orange : de 20 % au seuil · ✗ rouge : moins de 20 % · « t » : aujourd'hui, pas fini · vide : rien d'attendu ou à venir. */
export type { DayMark };

export function weekDates(today: string): string[] {
  const dow = (dateKeyToDate(today).getDay() + 6) % 7; // lundi = 0
  const monday = addDays(today, -dow);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

export function dayMark(tasks: readonly Task[], executions: readonly Execution[], date: string, today: string, now: Date, threshold = DEFAULT_THRESHOLD): DayMark {
  if (date > today) return '';
  const score = calculateDayScore(tasks, executions, date, defaultDayScoreSettings, now);
  if (score.progress == null || score.possible <= 0) return '';
  return markOf(score.progress, score.closed, threshold);
}

/** Marques de la semaine qui contient `anchor` ; `today` borne ce qui est déjà passé (par défaut : `anchor`). */
export const weekMarks = (tasks: readonly Task[], executions: readonly Execution[], anchor: string, now: Date, today: string = anchor, threshold = DEFAULT_THRESHOLD): DayMark[] =>
  weekDates(anchor).map((date) => dayMark(tasks, executions, date, today, now, threshold));
