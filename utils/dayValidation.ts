import { addDays, dateKeyToDate } from './date';
import { calculateDayScore, defaultDayScoreSettings, type DayScoreSettings } from './dayScore';
import type { ProgramSessionV2 } from './reformV2';
import { followLevelOf, type FollowLevel } from '@/utils/followLevel';
import { resolveDay } from './scheduleRules';
import { isSuspendedOn } from './suspensions';
import type { Execution, Task } from './types';

/**
 * Règle unique « jour validé » (tableaux de bord, calendriers, agenda, accueil).
 *  ✓ validé : plus que le seuil (80 % par défaut) · ◐ partiel : de 20 % au seuil · ✗ raté : moins de 20 %.
 *  Atteindre 100 % valide toujours le jour, même avec un seuil à 100 %.
 */
export type DayMark = 'y' | 'o' | 'n' | 't' | '';
export const LOW_LIMIT = 20;
export const DEFAULT_THRESHOLD = 80;

const clampThreshold = (value: unknown) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.min(100, Math.max(LOW_LIMIT, Math.round(n))) : undefined;
};

/** Seuil réglé pour toutes les Ling (Ma journée). */
export const globalThreshold = (settings?: Pick<DayScoreSettings, 'validThreshold'>) => clampThreshold(settings?.validThreshold) ?? DEFAULT_THRESHOLD;

/** Objectif d'un jour, comme dayScore le calcule pour un comptage (le total de la période réparti sur sa durée). */
const approxDayTarget = (task: Task) => {
  const duration = task.valueConfig?.durationDays ?? 1;
  const target = Number(task.targetValue) || 0;
  return task.reporting?.frequency === 'daily' && duration > 1 ? target / duration : target;
};

/** Les durées et grandes quantités demandent l'objectif atteint par défaut ; le reste suit le réglage général. */
export function defaultThresholdFor(task: Task, settings?: Pick<DayScoreSettings, 'validThreshold'>, dayTarget = 0) {
  const general = globalThreshold(settings);
  if (clampThreshold(settings?.validThreshold) != null) return general;
  const type = task.trackingType as string;
  const quantity = ['chronometer', 'chronocompta'].includes(type) || (type === 'counter' && (dayTarget || approxDayTarget(task)) > 10);
  return quantity ? 100 : general;
}

/** Seuil appliqué à une Ling : le sien, sinon le général (ou 100 % pour une durée / grande quantité sans réglage). */
export const thresholdOf = (task: Task, settings?: Pick<DayScoreSettings, 'validThreshold'>, dayTarget = 0) =>
  clampThreshold(task.dayThreshold) ?? defaultThresholdFor(task, settings, dayTarget);

export const isValidated = (progress: number | null, threshold: number) => progress != null && (progress >= 100 - 1e-9 || progress > threshold);

export function markOf(progress: number | null, closed: boolean, threshold = DEFAULT_THRESHOLD): DayMark {
  if (progress == null) return '';
  if (isValidated(progress, threshold)) return 'y';
  if (!closed) return 't';
  return progress < LOW_LIMIT ? 'n' : 'o';
}

export type LingDay = { date: string; progress: number | null; closed: boolean; mark: DayMark; actual: number; target: number; unit: string; threshold: number; expected: number; late: boolean; excluded?: boolean; level?: FollowLevel;
  /** Rigoureux : tout est fait, mais une réalisation au moins hors de l'heure. Le jour n'est pas validé. */
  offHour?: boolean };

/** Jours d'une seule Ling (le « Ma journée » mélange toutes les Ling ; ici chaque Ling se juge seule). */
export function lingDays(
  task: Task, executions: readonly Execution[], dates: readonly string[], settings: DayScoreSettings = defaultDayScoreSettings,
  now = new Date(), programs: Record<string, readonly ProgramSessionV2[]> = {},
): LingDay[] {
  const own = executions.filter((row) => row.taskId === task.id);
  const alone: DayScoreSettings = { ...defaultDayScoreSettings, restDays: settings.restDays, closingTime: settings.closingTime };
  const scores = dates.map((date) => calculateDayScore([task], own, date, alone, now, programs));
  // Objectif d'un jour (le plus récent connu) : il décide du seuil par défaut d'une grande quantité.
  const dayTarget = [...scores].reverse().map((score) => score.entries[0]?.target ?? 0).find((value) => value > 0) ?? 0;
  const threshold = thresholdOf(task, settings, dayTarget);
  const level = followLevelOf(task, settings.defaultFollowLevel);
  return dates.map((date, index) => {
    const score = scores[index];
    const entry = score.entries[0];
    let progress = score.possible > 0 ? score.progress : null;
    let target = entry?.target ?? 0;
    // En pause : le jour ne compte ni comme tenu, ni comme raté.
    if (isSuspendedOn(task, date)) return { date, progress: null, closed: score.closed, mark: '' as DayMark, actual: 0, target: 0, unit: '', threshold, expected: 0, late: false, excluded: true, level };
    // Exclusions et exceptions posées dans la feuille Date : le jour exclu ne compte pas, une exception change l'objectif du jour.
    if (task.scheduleRules?.length && entry) {
      const rule = resolveDay(task.scheduleRules, date, entry.target);
      if (rule.source === 'exclusion' || (rule.source === 'exception' && rule.value <= 0)) {
        return { date, progress: null, closed: score.closed, mark: '' as DayMark, actual: entry.actual, target: 0, unit: entry.unit, threshold, expected: 0, late: false, excluded: true, level };
      }
      if (rule.source === 'exception') { target = rule.value; progress = Math.min(100, entry.actual / rule.value * 100); }
    }
    // Libre : « sans reproche intermédiaire ». Un jour validé se félicite, un jour partiel ou raté ne se marque pas.
    const raw = markOf(progress, score.closed, threshold);
    const mark = (level === 'libre' || level === 'sans_suivi') && (raw === 'o' || raw === 'n') ? '' as DayMark : raw;
    return { date, progress, closed: score.closed, mark,
      actual: entry?.actual ?? 0, target, unit: entry?.unit ?? '', threshold, expected: entry?.expected ?? 0, late: entry?.late ?? false, level };
  });
}

export type DayTally = { validated: number; counted: number; percent: number | null; mark: DayMark; pending: boolean };

/** « X/Y jours validés » : seuls les jours finis, prévus et chiffrables comptent. */
export function tallyDays(days: readonly LingDay[], threshold = DEFAULT_THRESHOLD): DayTally {
  const counted = days.filter((day) => day.closed && day.progress != null);
  const validated = counted.filter((day) => isValidated(day.progress, threshold) && !day.offHour).length;
  const percent = counted.length ? validated / counted.length * 100 : null;
  // Libre : le bilan se juge à l'échéance ; tant que la période n'est pas finie, il reste « en cours ».
  const waiting = days.some((day) => day.level === 'libre') && days.some((day) => !day.closed && day.progress != null);
  return { validated, counted: counted.length, percent, mark: percent == null ? '' : waiting ? 't' : markOf(percent, true, threshold),
    pending: days.some((day) => !day.closed && day.progress != null) };
}

/** Un type sans pourcentage de jour (budget, rechute, « éviter ») ne produit aucun jour chiffrable. */
export const hasDayScore = (days: readonly LingDay[]) => days.some((day) => day.progress != null);

export const monthKeyOf = (date: string) => date.slice(0, 7);
export const monthDates = (month: string) => {
  const count = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 0)).getUTCDate();
  return Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
};

/** Semaines (lundi → dimanche) d'une liste de jours, coupées aux bords de la liste. */
export function weeksOf(dates: readonly string[]): { key: string; number: number; from: string; to: string; dates: string[] }[] {
  const weeks: { key: string; number: number; from: string; to: string; dates: string[] }[] = [];
  for (const date of dates) {
    const dow = (dateKeyToDate(date).getDay() + 6) % 7;
    const monday = addDays(date, -dow);
    let week = weeks[weeks.length - 1];
    if (!week || week.key !== monday) {
      week = { key: monday, number: isoWeek(monday), from: date, to: date, dates: [] };
      weeks.push(week);
    }
    week.to = date; week.dates.push(date);
  }
  return weeks;
}

export function isoWeek(date: string) {
  const d = dateKeyToDate(date);
  const target = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - day);
  const first = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  return Math.ceil(((target.getTime() - first.getTime()) / 86400000 + 1) / 7);
}

/** Phrase courte d'un total : « 13 jours sur 18 ». */
export const tallyText = (t: DayTally) => t.counted ? `${t.validated} jour${t.validated > 1 ? 's' : ''} sur ${t.counted}` : 'Pas encore de jour fini';

/** Ce que représente un ✓ pour une Ling : une journée, une occurrence (chaque semaine, mois, règle…) ou toute la période. */
export type ValidationUnit = { kind: 'day' | 'occurrence' | 'period'; many: string; one: string; sentence: string };

export function validationUnitOf(task: Pick<Task, 'reporting' | 'trackingType'>): ValidationUnit {
  const f = task.reporting?.frequency ?? 'daily';
  if (f === 'once' || f.startsWith('duration:')) {
    return { kind: 'period', many: 'périodes validées', one: 'période', sentence: 'Pour cette Ling, un ✓ se juge sur toute la période, pas jour par jour.' };
  }
  if (f === 'daily' || f === 'weekdays' || f.startsWith('weekdays:') || !f) {
    return { kind: 'day', many: 'jours validés', one: 'jour', sentence: task.trackingType === 'execution'
      ? 'Pour cette Ling, un ✓ est une journée. Si elle a plusieurs créneaux, chacun compte dans le pourcentage du jour.'
      : 'Pour cette Ling, un ✓ est une journée.' };
  }
  return { kind: 'occurrence', many: 'occurrences validées', one: 'occurrence', sentence: 'Pour cette Ling, un ✓ est une occurrence : chaque jour prévu (chaque semaine, chaque mois ou selon la règle choisie) se juge seul.' };
}

/** La même chose, sans parler de seuil. */
export const SPAN_FACT = 'Une semaine ou un mois est validé quand la plupart de ses jours le sont.';
export const SPAN_SENTENCE = 'Un ✓ de semaine ou de mois veut dire : plus du seuil des jours (ou occurrences) de la période sont validés.';
