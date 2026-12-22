import { timeToleranceOf } from '@/utils/followLevel';
import { countPlannedOccurrences, type Execution, type Task } from '@/utils/types';

/**
 * Saisie des fenêtres d'exécution (Exécution et Valeur simple) :
 *  - libre : le clavier ;
 *  - pulse : un bouton qui propose la valeur ;
 *  - programmée : des heures fixes, avec compte à rebours, retard signalé et pointages à venir grisés.
 */
export type EntryType = 'libre' | 'pulse' | 'programmee';
export type EntryPresentation = 'cards' | 'timeline' | 'button';
export type PulseShape = 'round' | 'rect';

export const ENTRY_TYPES: { id: EntryType; label: string; hint: string }[] = [
  { id: 'libre', label: 'Libre', hint: 'Le clavier : on tape la valeur.' },
  { id: 'pulse', label: 'Pulse', hint: 'Un bouton qui propose la valeur ; on clique, on balaie pour modifier.' },
  { id: 'programmee', label: 'Programmée', hint: 'Des heures fixes : compte à rebours, retard signalé.' },
];
export const PRESENTATIONS: { id: EntryPresentation; label: string }[] = [
  { id: 'cards', label: 'Cartes' }, { id: 'timeline', label: 'Frise' }, { id: 'button', label: 'Bouton' },
];

export const DEFAULT_OPEN_MIN = 30;
const HHMM = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

type Cfg = Pick<Task, 'valueConfig' | 'executionTime' | 'timeToleranceMin'>;

/** Des heures inscrites suffisent : une Exécution à heures précises s'ouvre en saisie programmée, sauf choix contraire. */
export const entryTypeOf = (task: Pick<Task, 'valueConfig'> & Partial<Pick<Task, 'trackingType' | 'reporting'>>): EntryType => {
  const v = task.valueConfig?.entryType;
  if (v === 'pulse' || v === 'programmee' || v === 'libre') return v;
  const c = task.valueConfig;
  // Valeur simple qu'on ajoute : le bouton intelligent par défaut.
  if (task.trackingType === 'valeur_simple') return !c?.valueEntryMode || c.valueEntryMode === 'realized' ? 'pulse' : 'libre';
  return task.trackingType === 'execution' && task.reporting?.frequency !== 'once' && c?.executionPreciseTimeEnabled && c.executionTimes?.length ? 'programmee' : 'libre';
};
export const presentationOf = (task: Pick<Task, 'valueConfig'>): EntryPresentation => {
  const v = task.valueConfig?.entryPresentation;
  return v === 'timeline' || v === 'button' ? v : 'cards';
};
export const pulseShapeOf = (task: Pick<Task, 'valueConfig'>): PulseShape => (task.valueConfig?.pulseShape === 'rect' ? 'rect' : 'round');
export const openMinOf = (task: Pick<Task, 'valueConfig'>) => {
  const v = Number(task.valueConfig?.entryOpenMin);
  return Number.isFinite(v) && v >= 0 && v <= 240 ? Math.round(v) : DEFAULT_OPEN_MIN;
};
export const defaultValueOf = (task: Pick<Task, 'valueConfig'>) => {
  const v = Number(task.valueConfig?.simpleDefaultValue);
  return Number.isFinite(v) && v > 0 ? v : 1;
};
export const amountOf = (task: Pick<Task, 'valueConfig'>, time: string) => {
  const v = Number(task.valueConfig?.entryAmounts?.[time]);
  return Number.isFinite(v) && v > 0 ? v : defaultValueOf(task);
};

/** Heures de saisie programmée : celles du paramétrage (HH:MM valides), sinon l'heure d'exécution de la Ling. */
export function entryTimesOf(task: Cfg): string[] {
  const configured = (task.valueConfig?.executionTimes ?? []).filter((t) => HHMM.test(t));
  const base = configured.length ? configured : task.executionTime && HHMM.test(task.executionTime) ? [task.executionTime] : [];
  return [...new Set(base)].sort();
}

export type PointState = 'done' | 'open' | 'late' | 'upcoming' | 'missed';
export type Point = {
  time: string;
  state: PointState;
  /** Minutes jusqu'à l'heure (négatif si dépassée). */
  minutesTo: number;
  /** Minutes de retard (0 si pas en retard). */
  lateMin: number;
  /** Heure d'ouverture (HH:MM). */
  opensAt: string;
  /** Le pointage actif : le seul qui n'est pas grisé. */
  current: boolean;
};

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
export const fromMin = (m: number) => { const x = Math.max(0, m); return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`; };

/**
 * États des pointages à l'instant `now` :
 *  - done : déjà pointé ; upcoming : pas encore ouvert (grisé) ; open : on peut pointer (compte à rebours) ;
 *  - late : l'heure et la tolérance sont dépassées, le pointage reste possible mais le retard est signalé ;
 *  - missed : dépassé au-delà de la tolérance, et le pointage suivant est déjà ouvert.
 * Un seul pointage est « actif » : le plus ancien encore à faire.
 */
export function pointStates(times: string[], doneTimes: ReadonlySet<string>, now: Date, opts: { openMin?: number; toleranceMin?: number } = {}): Point[] {
  const openMin = opts.openMin ?? DEFAULT_OPEN_MIN;
  const tol = opts.toleranceMin ?? 0;
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const sorted = [...times].sort();
  const pts: Point[] = sorted.map((time, i) => {
    const tm = toMin(time);
    const opens = Math.max(0, tm - openMin);
    const nextOpen = i + 1 < sorted.length ? Math.max(0, toMin(sorted[i + 1]) - openMin) : Infinity;
    const minutesTo = tm - nowMin;
    const lateMin = Math.max(0, nowMin - tm);
    let state: PointState;
    if (doneTimes.has(time)) state = 'done';
    else if (nowMin < opens) state = 'upcoming';
    else if (nowMin <= tm) state = 'open';
    else if (nowMin >= nextOpen && lateMin > tol) state = 'missed';
    else state = lateMin <= tol ? 'open' : 'late';
    return { time, state, minutesTo, lateMin: state === 'late' || (state === 'open' && lateMin > 0) ? lateMin : 0, opensAt: fromMin(opens), current: false };
  });
  const cur = pts.find((p) => p.state === 'open' || p.state === 'late');
  if (cur) cur.current = true;
  return pts;
}

export const currentPoint = (pts: Point[]) => pts.find((p) => p.current);

/** « 12 min », « 1 h 05 ». */
export function countdownText(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
}

/** Heures déjà pointées aujourd'hui (une exécution faite rattachée à une heure prévue). */
export function doneTimesOn(executions: Pick<Execution, 'date' | 'status' | 'plannedTime'>[], date: string): Set<string> {
  return new Set(executions.filter((e) => e.date === date && e.status === 'done' && e.plannedTime).map((e) => e.plannedTime as string));
}

export const entryToleranceOf = (task: Pick<Task, 'timeToleranceMin'>) => timeToleranceOf(task);

/**
 * Ce qui change quand on modifie les heures : la saisie programmée suit les heures, et l'objectif suit leur nombre
 * (trois heures par jour = trois réalisations par jour prévu).
 */
export function hoursPatch(task: Pick<Task, 'trackingType' | 'valueConfig' | 'startDate' | 'endDate' | 'reporting'>, times: readonly string[]): { valueConfig: Partial<Task['valueConfig']>; targetValue?: number } {
  const c = task.valueConfig;
  const executionTimes = [...new Set(times.filter((t) => HHMM.test(t)))].sort();
  if (task.trackingType !== 'execution') return { valueConfig: { executionTimes, entryType: executionTimes.length ? 'programmee' : c?.entryType === 'programmee' ? 'libre' : c?.entryType ?? 'libre' } };
  const before = c?.executionPreciseTimeEnabled && c.executionTimes?.length ? c.executionTimes.length : Math.max(1, Number(c?.pointageTarget) || 1);
  const count = executionTimes.length;
  const changed = count > 0 && count !== before && c?.objectiveMode !== 'avoid';
  return {
    valueConfig: { executionTimes, executionPreciseTimeEnabled: count > 0, entryType: count ? 'programmee' : 'libre', ...(changed ? { pointageTarget: count } : {}) },
    ...(changed ? { targetValue: count * countPlannedOccurrences(task.startDate, task.endDate, task.reporting?.frequency ?? 'daily') } : {}),
  };
}
