import { isSuspendedOn } from './suspensions';
import { addDays, dateKeyToDate, dateToKey } from './date';
import { isTaskPlannedOnDate, plannedExecutionTimesOnDate, taskPlanningSlots } from './dailyProgress';
import { programScheduledStart, type ProgramSessionV2 } from './reformV2';
import { getDateRangeDurationDays, getExecutionEffectiveValue, getRhythmDailyTarget, type Execution, type Task } from './types';

export type DayScoreSettings = { weights: Record<string, number>; excluded: string[]; restDays: number[]; closingTime: string; validThreshold?: number; defaultFollowLevel?: 'libre' | 'vigilant' | 'rigoureux' };
export const defaultDayScoreSettings: DayScoreSettings = { weights: {}, excluded: [], restDays: [], closingTime: '24:00' };
export type DayContribution = {
  taskId: string; title: string; category: string; actual: number; target: number;
  expected: number; weight: number; points: number; rhythmPoints: number; impact: number;
  sources: string[]; status: 'done' | 'upcoming' | 'partial' | 'missed';
  late: boolean; unit: string;
};
export type DayScore = {
  date: string; timezone: string; at: string; closed: boolean;
  obtained: number; possible: number; progress: number | null; rhythm: number | null;
  entries: DayContribution[];
};

const cap = (value: number) => Math.min(1, Math.max(0, value));
const sum = <T>(values: readonly T[], f: (value: T) => number) => values.reduce((a, b) => a + f(b), 0);
const hm = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const validTime = (time = '') => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time);
const dayHours = (at: Date) => at.getHours() * 60 + at.getMinutes() + at.getSeconds() / 60;
export const dayScorePercent = (value: number | null) => value == null ? '—' :
  new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(value) + ' %';

function windowFraction(task: Task, date: string, minute: number) {
  const weekday = dateKeyToDate(date).getDay();
  const windows = (task.scheduleWindows ?? []).filter((window) => !window.days?.length || window.days.includes(weekday));
  const extents = windows.filter(({ startTime, endTime }) => validTime(startTime) && validTime(endTime)).map(({ startTime, endTime }) => {
    const start = hm(startTime!);
    const end = hm(endTime!);
    return { start, end: end > start ? end : end + 1440 };
  });
  const total = sum(extents, ({ start, end }) => end - start);
  return total > 0 ? sum(extents, ({ start, end }) => Math.max(0, Math.min(end, minute) - start)) / total : null;
}

function dayTarget(task: Task, rows: readonly Execution[], date:string) {
  const config = task.valueConfig;
  const frequency = task.reporting.frequency;
  if (task.trackingType === 'execution') {
    const times = plannedExecutionTimesOnDate(task,date);
    const occurrences = times.length || Math.max(1, Number(config.pointageTarget) || 1);
    return { target: occurrences, unit: 'fois' };
  }
  if (task.trackingType === 'pointage') {
    if (config.pointageResponseMode === 'three' && !config.pointageOptions?.some((option) => option.countsAsDone === true)) return;
    const named = config.pointageItems?.filter((item) => !item.startsWith('§ ')).length ?? 0;
    if (!named && !config.pointageTarget) return;
    return { target: config.pointageMode === 'percent' ? 100 : named || config.pointageTarget || 0, unit: config.pointageMode === 'percent' ? '%' : 'points' };
  }
  if (task.trackingType === 'list_calculated' || task.trackingType === 'rechute' ||
    config.objectiveMode === 'avoid' || (task.trackingType === 'valeur_simple' && (config.valueMin ?? 0) > 0 && (config.valueMax ?? 0) > 0)) return;
  if (rows.length && task.trackingType === 'evolution' && config.evolutionMode !== 'measurement') return;
  // Chrono : l'objectif est une durée PAR JOUR, enregistrée en secondes. Chronocompta : un total de paliers sur la période.
  if (task.trackingType === 'chronometer') return { target: task.targetValue / 60, unit: 'min' };
  // Début et fin : des minutes par jour, comme l'annonce sa fenêtre d'exécution.
  if (task.trackingType === 'simple' && config.intervalMode === 'time') return { target: task.targetValue, unit: 'min' };
  if (task.trackingType === 'chronocompta') return { target: frequency === 'daily' ? getRhythmDailyTarget(task) : config.pointageTarget || task.targetValue, unit: 'paliers' };
  // Pointage calculé : l'objectif est le total de la liste, à chaque contrôle.
  if (task.trackingType === 'pointage_calculation' && frequency !== 'once') return { target: task.targetValue, unit: config.valueUnit?.trim() ?? '' };
  const duration = config.durationDays ?? 1;
  const target = frequency === 'daily' && duration > 1 ? task.targetValue / duration : task.targetValue;
  return { target, unit: config.valueUnit?.trim() ?? '' };
}

/** Ce qui est prévu un jour donné, dans l'unité affichée (minutes pour un chrono). undefined : ce type ne se chiffre pas par jour. */
export const dailyTargetOf = (task: Task, date: string): number | undefined => dayTarget(task, [], date)?.target;

/** Le rythme commun répartit l'objectif sur la période ; un chrono ou un début-fin porte déjà un objectif par jour. */
export function rhythmScale(task: Task): number {
  const chrono = task.trackingType === 'chronometer';
  if (!chrono && !(task.trackingType === 'simple' && task.valueConfig.intervalMode === 'time')) return 1;
  return Math.max(1, task.valueConfig.durationDays ?? getDateRangeDurationDays(task.startDate, task.endDate)) / (chrono ? 60 : 1);
}

export function calculateDayScore(
  tasks: readonly Task[], executions: readonly Execution[], date: string,
  settings: DayScoreSettings = defaultDayScoreSettings,
  now = new Date(), programs: Record<string, readonly ProgramSessionV2[]> = {},
): DayScore {
  const today = dateToKey(now);
  const closing = settings.closingTime === '24:00' ? 1440 : validTime(settings.closingTime) ? hm(settings.closingTime) : 1440;
  const closed = date < today || (date === today && dayHours(now) >= closing);
  const minute = closed ? closing : date > today ? 0 : dayHours(now);
  const empty: DayScore = { date, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, at: now.toISOString(), closed,
    obtained: 0, possible: 0, progress: null, rhythm: null, entries: [] };
  if (settings.restDays.includes(dateKeyToDate(date).getDay())) return empty;

  const rowsByTask = new Map<string, Execution[]>();
  for (const row of executions) {
    if (row.date !== date || row.status === 'not_done') continue;
    if (!closed && row.createdAt?.startsWith(date) && Date.parse(row.actualEndAt ?? row.createdAt) > now.getTime()) continue;
    rowsByTask.set(row.taskId, [...(rowsByTask.get(row.taskId) ?? []), row]);
  }
  const candidates = tasks.filter((task) => !task.archived && !task.toolOnly && !task.consultationOnly && (closed || !['suspended', 'ended'].includes(task.engagementState ?? 'active'))
    && !isSuspendedOn(task, date) && !settings.excluded.includes(task.id) && task.followLevel !== 'sans_suivi' && task.trackingType !== 'combination' && (!!task.startDate || !!task.calendarMoves)
    && (task.trackingType === 'program' ? programs[task.id]?.some((s) => s.date === date && s.status !== 'cancelled') :
      isTaskPlannedOnDate(task, date)));
  const entries: DayContribution[] = candidates.flatMap((task) => {
    const rows = rowsByTask.get(task.id) ?? [];
    const weight = Number(settings.weights[task.id] ?? 1);
    if (!Number.isFinite(weight) || weight <= 0) return [];
    const sessions = task.trackingType === 'program' ? (programs[task.id] ?? []).filter((s) => s.date === date && s.status !== 'cancelled') : [];
    const doneSessions = sessions.filter((s) => (s.status === 'done' || s.status === 'reported') &&
      (closed || !s.actualEndAt || Date.parse(s.actualEndAt) <= now.getTime()));
    const goal = sessions.length ? { target: sessions.length, unit: 'séances' } : dayTarget(task, rows,date);
    if (!goal || !Number.isFinite(goal.target) || goal.target <= 0) return [];
    const { target, unit } = goal;
    const times = plannedExecutionTimesOnDate(task,date);
    const latest = [...rows].sort((a,b) => (b.pointageValidatedAt ?? b.createdAt ?? '').localeCompare(a.pointageValidatedAt ?? a.createdAt ?? ''))[0];
    const actual = sessions.length ? doneSessions.length : task.trackingType === 'pointage' ? (latest ? getExecutionEffectiveValue(latest) : 0)
      : sum(rows, (row) => task.trackingType === 'chronometer' ? (row.durationSeconds ?? getExecutionEffectiveValue(row)) / 60 : getExecutionEffectiveValue(row));
    const fraction = windowFraction(task, date, minute);
    const time=task.calendarMoves?taskPlanningSlots(task,date)[0]?.time:task.executionTime;
    const scheduledTime = time && time !== '08:00' && validTime(time) ? hm(time) : closing;
    let expected = 0;
    if (closed) expected = target;
    else if (date <= today) {
      if (sessions.length) expected = sessions.filter((s) => programScheduledStart(s) <= now.getTime()).length;
      else if (times.length) expected = times.filter((time) => hm(time) <= minute).length;
      else if (fraction != null) expected = target * cap(fraction);
      else if (task.trackingType === 'counter' || task.trackingType === 'counting_list') expected = target * cap(minute / Math.max(1, closing));
      else expected = minute >= scheduledTime ? target : 0;
    }
    const ratio = cap(actual / target);
    const status = ratio >= 1 ? 'done' : expected === 0 && actual <= 0 ? 'upcoming' : actual > 0 ? 'partial' : 'missed';
    const eligibility = expected > 0 || ratio >= 1;
    const late = sessions.length ? doneSessions.some((s) => (s.lateMinutes ?? 0) > (s.toleranceMinutes ?? 15)) :
      rows.some((row) => (row.executionDelayMinutes ?? 0) > 0);
    return [{ taskId: task.id, title: task.title, category: task.category ?? '', actual, target, expected, weight,
      points: weight * ratio, rhythmPoints: eligibility ? weight * (expected > 0 ? cap(actual / expected) : 1) : 0,
      impact: 0, sources: sessions.length ? doneSessions.map((s) => s.id) : rows.map((row) => row.id), status, late, unit }];
  });

  const ids = new Set(entries.map((entry) => entry.taskId));
  const representedParents = new Set(candidates.filter((task) => ids.has(task.id) && !!task.parentTaskId).map((task) => task.parentTaskId));
  const applicable = entries.filter((entry) => !representedParents.has(entry.taskId));
  const possible = sum(applicable, (entry) => entry.weight);
  const obtained = sum(applicable, (entry) => entry.points);
  const due = applicable.filter((entry) => entry.expected > 0 || entry.status === 'done');
  const dueWeight = sum(due, (entry) => entry.weight);
  return { ...empty, possible, obtained, progress: possible > 0 ? obtained / possible * 100 : null,
    rhythm: dueWeight ? sum(due, (entry) => entry.rhythmPoints) / dueWeight * 100 : null,
    entries: applicable.map((entry) => ({ ...entry, impact: (entry.weight - entry.points) / possible * 100 })) };
}

export function consolidateDayScores(days: readonly DayScore[]) {
  const points = sum(days, (entry) => entry.obtained);
  const weights = sum(days, (entry) => entry.possible);
  return { points, weights, percent: weights ? points / weights * 100 : null };
}

export function dayScoreRange(start: string, through: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(through) ||
    dateToKey(dateKeyToDate(start)) !== start || dateToKey(dateKeyToDate(through)) !== through || start > through) return [];
  const keys: string[] = [];
  for (let day = start; day <= through && keys.length <= 366; day = addDays(day, 1)) keys.push(day);
  return keys.length <= 366 ? keys : [];
}
