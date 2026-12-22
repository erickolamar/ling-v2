import type { RealDay } from '@/utils/realisations';
import { getExecutionEffectiveValue, type Execution, type Task } from '@/utils/types';
import type { FollowLevel } from '@/utils/followLevel';
import { hasGap, type Fact } from '@/utils/whereIAm';

/** Repas, mois, cours, temps, colis… ne perdent pas leur s ; dans le doute, on garde le mot tel quel. */
const INVARIABLE = /(as|is|us|os|ss|ours|emps)$/i;
const round = (n: number) => Math.round(n * 100) / 100;

/** « 7 », « 7,5 », « 1 250 ». */
export function quantityText(n: number): string {
  const [whole, part] = String(Math.abs(round(n))).split('.');
  return `${n < 0 ? '−' : ''}${whole.replace(/\B(?=(\d{3})+(?!\d))/g, "\u202f")}${part ? `,${part}` : ''}`;
}
/** « unités » et « points » n'apprennent rien : on ne les écrit pas. */
export function quantityUnit(task: Pick<Task, 'valueConfig'>): string {
  const unit = task.valueConfig?.valueUnit?.trim() ?? '';
  return /^(unités?|points?)?$/i.test(unit) ? '' : unit;
}
/** « 1 verre », « 5 verres », « 30 min ». */
export function withUnit(n: number, unit: string): string {
  const word = Math.abs(n) < 2 && /s$/i.test(unit) && !/\s/.test(unit) && !INVARIABLE.test(unit) ? unit.slice(0, -1) : unit;
  return `${quantityText(n)}${word ? ` ${word}` : ''}`;
}

type Kind = Pick<Task, 'trackingType' | 'valueConfig'>;
/** Une valeur simple « relevée » (poids, solde) : on note où l'on en est, on n'ajoute pas. */
export const isReading = (task: Kind) => task.trackingType === 'valeur_simple' && !!task.valueConfig?.valueEntryMode && task.valueConfig.valueEntryMode !== 'realized';
/** Une Ling qui additionne des quantités : compteur, valeur simple ajoutée. */
export const isQuantity = (task: Kind) => task.trackingType === 'counter' || (task.trackingType === 'valeur_simple' && !isReading(task));
/** « Début et fin » : on enregistre des minutes. */
export const isInterval = (task: Kind) => task.trackingType === 'simple' && task.valueConfig?.intervalMode === 'time';
export const isDown = (task: Kind) => (task.trackingType === 'counter' ? task.valueConfig?.counterDirection === 'down' : isQuantity(task) && task.valueConfig?.valueDirection === 'negative');
export const startOf = (task: Kind) => Number(task.trackingType === 'valeur_simple' ? task.valueConfig?.simpleStartValue : task.valueConfig?.counterInitialValue) || 0;
export const readingOf = (row: Execution) => row.cumulativeValue ?? getExecutionEffectiveValue(row);

export type ReadingFacts = { latest: number; date: string; change: number | null; gap: number | null; reached: boolean; count: number; goal: number; list: { date: string; value: number; change: number }[] };
/** Les faits d'une valeur relevée : dernier relevé, écart avec celui d'avant, ce qui reste jusqu'à l'objectif. */
export function readingFacts(task: Task, rows: readonly Execution[]): ReadingFacts | null {
  const list = rows.filter((row) => row.status !== 'pending' && row.status !== 'not_done').sort((a, b) => `${a.date}${a.createdAt ?? ''}`.localeCompare(`${b.date}${b.createdAt ?? ''}`));
  if (!list.length) return null;
  const values = list.map((row, i) => ({ date: row.date, value: readingOf(row), change: i ? round(readingOf(row) - readingOf(list[i - 1])) : round(readingOf(row) - startOf(task)) }));
  const last = values[values.length - 1];
  const goal = Math.max(0, Number(task.targetValue) || 0);
  const down = task.valueConfig?.valueDirection ? task.valueConfig.valueDirection === 'negative' : (startOf(task) || values[0].value) > goal;
  const gap = goal ? round(down ? last.value - goal : goal - last.value) : null;
  return { latest: last.value, date: last.date, change: values.length > 1 ? last.change : null, gap: gap == null ? null : Math.max(0, gap), reached: gap != null && gap <= 0, count: values.length, goal, list: values };
}

export type QuantityFacts = {
  today: { done: number; target: number; left: number };
  /** Depuis le début, valeur de départ comprise ; `goal` vaut 0 sans objectif. */
  total: number; goal: number;
  /** Écart avec ce qui était prévu jusqu'à hier : négatif = à rattraper. null quand un jour raté reste raté. */
  balance: number | null;
  /** Jours finis où il a manqué quelque chose. */
  short: Fact[];
  best: { date: string; value: number } | null;
  series: { count: number; from: string; to: string } | null;
};

/** Les faits d'une Ling qui compte une quantité : aujourd'hui, en tout, avance ou retard, jours incomplets, records. */
export function quantityFacts(task: Task, rows: readonly Execution[], days: readonly RealDay[], level: FollowLevel, today: string): QuantityFacts {
  const unit = quantityUnit(task);
  const byDay = new Map<string, number>();
  let total = startOf(task);
  for (const row of rows) {
    if (row.status === 'pending' || row.status === 'not_done') continue;
    const value = getExecutionEffectiveValue(row);
    total += value; byDay.set(row.date, (byDay.get(row.date) ?? 0) + value);
  }
  const doneToday = round(byDay.get(today) ?? 0);
  const target = round(days.find((day) => day.date === today)?.target ?? 0);
  const closed = days.filter((day) => day.closed && day.date < today && day.progress != null && !day.excluded);
  const due = closed.reduce((sum, day) => sum + day.target, 0);
  // Ce qui est fait un jour de repos compte aussi : seul le prévu est limité aux jours prévus.
  const before = [...byDay].reduce((sum, [date, value]) => sum + (date < today && date >= (days[0]?.date ?? '') ? value : 0), 0);
  const short: Fact[] = closed.filter((day) => day.target > 0 && (byDay.get(day.date) ?? 0) < day.target - 1e-6).map((day) => {
    const done = byDay.get(day.date) ?? 0;
    return { date: day.date, time: '', text: done > 0 ? `${quantityText(done)} sur ${withUnit(day.target, unit)}, il a manqué ${quantityText(day.target - done)}` : `Rien fait sur ${withUnit(day.target, unit)}`, tone: done > 0 ? 'warn' : 'bad' };
  });
  let best: QuantityFacts['best'] = null;
  for (const [date, value] of [...byDay].sort((a, b) => a[0].localeCompare(b[0]))) if (value > 0 && (!best || value >= best.value)) best = { date, value: round(value) };
  let run: string[] = []; let top: string[] = [];
  for (const day of closed) { run = hasGap(day, level) ? [] : [...run, day.date]; if (run.length > top.length) top = run; }
  return {
    today: { done: doneToday, target, left: Math.max(0, round(target - doneToday)) },
    total: round(total), goal: Math.max(0, Number(task.targetValue) || 0),
    balance: task.rhythmCarry === false || !closed.length ? null : round(before - due),
    short, best, series: top.length ? { count: top.length, from: top[0], to: top[top.length - 1] } : null,
  };
}
