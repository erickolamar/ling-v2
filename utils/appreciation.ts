import { fmtMin } from '@/utils/chronoStats';
import { addDays } from '@/utils/date';
import { isOnce } from '@/utils/engagementFacts';
import { isDown, isInterval, isReading, quantityText, quantityUnit, readingOf, withUnit } from '@/utils/quantityFacts';
import type { RealDay, Realisation } from '@/utils/realisations';
import { getExecutionEffectiveValue, type Execution, type Task } from '@/utils/types';
import { durationText, isLateItem, type WhereTone } from '@/utils/whereIAm';

/** Ce qui se lit à droite d'une ligne : « 1/2 · Incomplet ». `sub` dit le fait en clair, à gauche. */
export type Verdict = { value: string; label: string; tone: WhereTone; sub: string; done: number; due: number };

const one = (n: number) => Math.round(n * 10) / 10;
const real = (rows: readonly Execution[]) => rows.filter((row) => row.status !== 'pending');
const lastOf = (rows: readonly Execution[]) => [...rows].sort((a, b) => `${a.date}${a.createdAt ?? ''}`.localeCompare(`${b.date}${b.createdAt ?? ''}`))[rows.length - 1];
export const amountOfRow = (task: Task, row: Execution) => (task.trackingType === 'chronometer' ? (row.durationSeconds ?? getExecutionEffectiveValue(row)) / 60 : getExecutionEffectiveValue(row));
export const unitOfTask = (task: Task) => (task.trackingType === 'chronometer' || isInterval(task) ? 'min' : task.trackingType === 'pointage' ? 'points' : task.trackingType === 'list_calculated' ? task.valueConfig?.listeDevise?.trim() ?? '' : task.trackingType === 'chronocompta' ? 'paliers' : task.trackingType === 'counting_list' ? 'lignes' : task.trackingType === 'pointage_calculation' ? 'points' : quantityUnit(task));

/** Fait et prévu d'un jour, dans l'unité de la Ling. due = 0 : rien n'était chiffré ce jour-là. */
export function doneAndDue(task: Task, rows: readonly Execution[], day?: RealDay): { done: number; due: number } {
  const mine = real(rows).filter((row) => row.status !== 'not_done');
  if (task.trackingType === 'execution') {
    const items = day?.items ?? [];
    if (items.length) return { done: items.filter((item) => ['y', 'late', 'off'].includes(item.raw ?? item.status)).length, due: items.length };
    return { done: mine.length, due: 0 };
  }
  if (task.trackingType === 'pointage') {
    const last = mine.length ? lastOf(mine) : undefined;
    const total = last?.pointedTotal ?? day?.target ?? 0;
    return { done: last ? last.pointedCount ?? last.pointageCheckedItems?.length ?? getExecutionEffectiveValue(last) : 0, due: total };
  }
  if (task.trackingType === 'pointage_calculation') {
    const last = mine.length ? lastOf(mine) : undefined;
    const planned = (last?.cashierItems ?? []).reduce((sum, item) => sum + (Number(item.originalTotal ?? item.total) || 0), 0);
    return { done: last ? getExecutionEffectiveValue(last) : 0, due: planned || (day?.target ?? 0) };
  }
  // Des minutes entières : « 25/60 », jamais « 25,1/60 ».
  const near = task.trackingType === 'chronometer' || isInterval(task) ? Math.round : one;
  return { done: near(mine.reduce((sum, row) => sum + amountOfRow(task, row), 0)), due: near(day?.excluded || isDown(task) || isReading(task) ? 0 : day?.target ?? 0) };
}

/** L'appréciation d'un jour. null : rien de prévu et rien de fait. */
export function dayVerdict(task: Task, rows: readonly Execution[], day: RealDay | undefined): Verdict | null {
  const mine = real(rows);
  const unit = unitOfTask(task);
  if (task.trackingType === 'rechute') {
    if (!mine.length) return null;
    const relapse = mine.some((row) => row.relapseEvent === 'relapse');
    return { value: relapse ? '✕' : '✓', label: relapse ? 'Rechute' : 'Tenu', tone: relapse ? 'bad' : 'ok', sub: '', done: 0, due: 0 };
  }
  if (isReading(task)) {
    if (!mine.length) return null;
    const row = lastOf(mine); const change = getExecutionEffectiveValue(row);
    return { value: quantityText(readingOf(row)), label: unit || 'Relevé', tone: 'plain', sub: change ? `${change > 0 ? '+' : ''}${withUnit(change, unit)} depuis le relevé d’avant` : 'Comme au relevé d’avant', done: 0, due: 0 };
  }
  if (isOnce(task)) {
    if (!mine.length) return null;
    const ok = mine.some((row) => row.status === 'done');
    return { value: ok ? '✓' : '✕', label: ok ? 'Fait' : 'Pas fait', tone: ok ? 'ok' : 'bad', sub: '', done: 0, due: 0 };
  }
  const { done, due } = doneAndDue(task, mine, day);
  if (!(due > 0)) return mine.length ? { value: task.trackingType === 'execution' ? '✓' : quantityText(done), label: task.trackingType === 'execution' ? 'Fait' : unit || 'En tout', tone: 'ok', sub: '', done, due: 0 } : null;
  if (!day && !mine.length) return null;
  const value = `${quantityText(done)}/${quantityText(due)}`;
  const libre = day?.level === 'libre' || day?.level === 'sans_suivi';
  const running = !!day && !day.closed;
  const items = day?.items.filter((item) => item.time) ?? [];
  const missed = items.filter((item) => (item.raw ?? item.status) === 'n');
  const late = items.filter(isLateItem);
  const soft = (tone: WhereTone): WhereTone => (libre && tone !== 'ok' ? 'plain' : tone);
  const facts = [
    missed.length ? `Il a manqué ${missed.map((item) => item.time).join(', ')}` : '',
    late.length ? late.map((item) => `${item.time} fait à ${item.doneAt ?? 'une autre heure'}`).join(', ') : '',
  ].filter(Boolean).join(' · ');
  if (done >= due - 1e-6) {
    if (late.length && day?.level === 'rigoureux') return { value, label: 'En retard', tone: 'warn', sub: facts, done, due };
    const over = one(done - due);
    return { value, label: over > 0 ? 'Dépassé' : 'Atteint', tone: 'ok', sub: facts || (over > 0 ? `${withUnit(over, unit)} de plus que prévu` : ''), done, due };
  }
  const left = one(due - done);
  const amount = items.length ? facts : done > 0 ? (running ? `Encore ${withUnit(left, unit)}` : `Il a manqué ${withUnit(left, unit)}`) : running ? '' : 'Rien de saisi';
  if (running) return { value, label: done > 0 ? 'En cours' : 'À faire', tone: done > 0 ? soft('warn') : 'plain', sub: amount, done, due };
  return done > 0 ? { value, label: 'Incomplet', tone: soft('warn'), sub: amount, done, due } : { value, label: 'Pas fait', tone: soft('bad'), sub: amount, done, due };
}

/** L'appréciation d'une saisie : « À l'heure », « +1 h 10 », « Pas fait », « +5 », « 71,6 kg ». */
export function rowVerdict(task: Task, row: Execution | undefined, item?: Realisation): { text: string; tone: WhereTone } {
  if (task.trackingType === 'execution') {
    const state = item ? item.raw ?? item.status : undefined;
    if (state === 'n' || state === 'skip' || row?.status === 'not_done') return { text: 'Pas fait', tone: 'bad' };
    if (item && isLateItem(item)) {
      if (state === 'off') return { text: 'Hors plage', tone: 'warn' };
      const late = item.time && item.doneAt ? toMin(item.doneAt) - toMin(item.time) : 0;
      return { text: late > 0 ? `+${durationText(late)}` : 'En retard', tone: 'warn' };
    }
    return { text: item?.time ? 'À l’heure' : 'Fait', tone: 'ok' };
  }
  if (!row) return { text: 'Pas fait', tone: 'bad' };
  if (task.trackingType === 'rechute') return row.relapseEvent === 'relapse' ? { text: 'Rechute', tone: 'bad' } : row.relapseEvent === 'near_miss' ? { text: 'Failli', tone: 'warn' } : { text: 'Tenu', tone: 'ok' };
  if (row.status === 'not_done') return { text: 'Pas fait', tone: 'bad' };
  if (isReading(task)) return { text: withUnit(readingOf(row), unitOfTask(task)), tone: 'plain' };
  if (task.trackingType === 'pointage' || task.trackingType === 'pointage_calculation') {
    const { done, due } = doneAndDue(task, [row]);
    return { text: due ? `${quantityText(done)}/${quantityText(due)}` : quantityText(done), tone: due && done >= due ? 'ok' : done > 0 ? 'warn' : 'bad' };
  }
  if (task.trackingType === 'chronometer' || isInterval(task)) { const min = amountOfRow(task, row); return { text: min < 1 ? 'Moins de 1 min' : fmtMin(min), tone: 'plain' }; }
  const value = one(amountOfRow(task, row));
  return { text: `${value > 0 ? '+' : ''}${quantityText(value)}`, tone: 'plain' };
}
/** À droite d'un rapport d'exécution : une heure se juge seule (« ✓ À l'heure ») ; une quantité, sur sa journée (« 1/2 »). */
export function reportVerdict(task: Task, row: Execution, rows: readonly Execution[], day: RealDay | undefined): Verdict | null {
  const item = task.trackingType === 'execution' ? day?.items.find((entry) => entry.time && entry.rowId === row.id) : undefined;
  if (!item) return dayVerdict(task, rows.filter((entry) => entry.date === row.date), day);
  const { text, tone } = rowVerdict(task, row, item);
  return text.startsWith('+') ? { value: text, label: 'En retard', tone, sub: '', done: 1, due: 1 } : { value: tone === 'bad' ? '✕' : '✓', label: text, tone, sub: '', done: tone === 'bad' ? 0 : 1, due: 1 };
}
const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** Total d'une période (semaine, mois, suivi) : la somme des jours, jusqu'à aujourd'hui. */
export function periodVerdict(task: Task, rows: readonly Execution[], days: readonly RealDay[], keep: (date: string) => boolean, today: string, ended: boolean): Verdict {
  const mine = real(rows).filter((row) => keep(row.date));
  const unit = unitOfTask(task);
  if (isReading(task) && mine.length) return dayVerdict(task, mine, undefined)!;
  if (isOnce(task) || task.trackingType === 'rechute') return dayVerdict(task, mine, undefined) ?? { value: '—', label: 'Rien encore', tone: 'plain', sub: '', done: 0, due: 0 };
  const planned = new Map(days.filter((day) => keep(day.date) && day.date <= today && day.progress != null && !day.excluded).map((day) => [day.date, day]));
  const dates = new Set([...planned.keys(), ...mine.map((row) => row.date)]);
  let done = 0; let due = 0;
  for (const date of dates) { const part = doneAndDue(task, mine.filter((row) => row.date === date), planned.get(date)); done += part.done; due += part.due; }
  done = one(done); due = one(due);
  if (!mine.length && !due) return { value: '—', label: 'Rien encore', tone: 'plain', sub: '', done, due };
  if (!due) return { value: quantityText(done), label: task.trackingType === 'execution' ? 'fois' : unit || 'en tout', tone: 'plain', sub: '', done, due };
  const libre = days.some((day) => day.level === 'libre' || day.level === 'sans_suivi');
  const ok = done >= due - 1e-6;
  return { value: `${quantityText(done)}/${quantityText(due)}`, label: ended ? (ok ? 'Atteint' : done > 0 ? 'Incomplet' : 'Pas fait') : 'jusqu’ici', tone: ok ? 'ok' : libre ? 'plain' : ended && !done ? 'bad' : 'warn', sub: '', done, due };
}

/** Lundi de la semaine d'un jour. */
export const weekStart = (date: string) => addDays(date, -((new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7));
