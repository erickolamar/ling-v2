import { amountOfRow, doneAndDue, unitOfTask } from '@/utils/appreciation';
import { fmtMin } from '@/utils/chronoStats';
import { addDays } from '@/utils/date';
import type { FollowLevel } from '@/utils/followLevel';
import { buildClosure, isIncompleteList, type Line } from '@/utils/lingClosure';
import { isInterval, quantityText, withUnit } from '@/utils/quantityFacts';
import type { RealDay } from '@/utils/realisations';
import { getExecutionEffectiveValue, type Execution, type Task, type TrackingType } from '@/utils/types';
import { hasGap, type Fact, type WhereTone } from '@/utils/whereIAm';

/** Un widget du tableau de bord : une valeur, ce qu'elle veut dire, et les jours qui l'expliquent quand on la touche. */
export type BoardWidget = { key: string; value: string; label: string; tone: WhereTone; date?: string; facts?: { title: string; intro?: string; list: Fact[] } };
export type TypeBoard = { chips: string[]; widgets: BoardWidget[]; detail: { title: string; lines: Line[] } | null };

const TYPES: TrackingType[] = ['chronometer', 'chronocompta', 'pointage', 'pointage_calculation', 'counting_list', 'list_calculated', 'rechute', 'simple'];
/** Ces types ont leurs propres widgets ; Exécution, Compteur et Valeur simple gardent les leurs. */
export const hasTypeBoard = (task: Pick<Task, 'trackingType'>) => TYPES.includes(task.trackingType);
/** Se fait en direct (minuteur, liste du jour) : on ne déclare pas une autre date. */
export const isLiveOnly = (task: Pick<Task, 'trackingType' | 'valueConfig'>) => ['chronometer', 'chronocompta', 'counting_list', 'pointage'].includes(task.trackingType) || isInterval(task);
/** Une liste ou une rechute ne se juge pas sur un objectif du jour. */
export const withoutCalendar = (task: Pick<Task, 'trackingType'>) => ['counting_list', 'list_calculated'].includes(task.trackingType);

const one = (n: number) => Math.round(n * 10) / 10;
const s = (n: number) => (Math.abs(n) < 2 ? '' : 's');
const hour = (iso?: string) => { if (!iso) return ''; const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); };
const minuteText = (min: number) => (min > 0 && min < 1 ? 'Moins de 1 min' : fmtMin(min));
const diff = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000);

/** Jours tenus jusqu'à une date, depuis la dernière rechute (ou le début). */
export function relapseRun(task: Task, rows: readonly Execution[], date: string): number {
  const last = rows.filter((row) => row.relapseEvent === 'relapse' && row.date <= date).map((row) => row.date).sort().pop();
  return Math.max(0, last ? diff(last, date) : diff(task.startDate, date) + 1);
}

/** Rechute : chaque jour fini est tenu, sauf ceux où une rechute est notée. */
export function relapseDays(rows: readonly Execution[], days: readonly RealDay[]): RealDay[] {
  const fell = new Set(rows.filter((row) => row.relapseEvent === 'relapse').map((row) => row.date));
  return days.map((day) => (day.excluded ? day : fell.has(day.date) ? { ...day, closed: true, progress: 0, mark: 'n' as const, items: [] } : day.closed ? { ...day, progress: 100, mark: 'y' as const, items: [] } : day));
}

/** Les faits d'une Ling en cours, selon son type. */
export function typeBoard(task: Task, allRows: readonly Execution[], days: readonly RealDay[], level: FollowLevel, today: string): TypeBoard {
  const type = task.trackingType;
  const interval = isInterval(task);
  const timed = type === 'chronometer' || interval;
  const unit = unitOfTask(task);
  const rows = allRows.filter((row) => (row.status !== 'pending' || (type === 'list_calculated' && isIncompleteList(row))) && row.date <= today).sort((a, b) => `${a.date}${a.createdAt ?? ''}`.localeCompare(`${b.date}${b.createdAt ?? ''}`));
  const done = rows.filter((row) => row.status !== 'not_done');
  const byDate = new Map<string, Execution[]>();
  rows.forEach((row) => byDate.set(row.date, [...(byDate.get(row.date) ?? []), row]));
  const judged = level !== 'libre' && level !== 'sans_suivi';
  const soft = (tone: WhereTone): WhereTone => (judged || tone === 'ok' ? tone : 'plain');
  const show = (n: number) => (timed ? fmtMin(n) : withUnit(n, unit));
  const goal = Math.max(0, Number(task.targetValue) || 0);
  const yesterday = addDays(today, -1);
  const past = (perDay: boolean) => {
    const until = perDay ? yesterday : today;
    if (task.startDate > until) return null;
    return buildClosure(task, rows.filter((row) => row.date <= until), days.filter((day) => day.date <= until), level, until);
  };
  const day = days.find((entry) => entry.date === today);
  const todayRows = byDate.get(today) ?? [];
  const now = doneAndDue(task, todayRows, day);
  const names = (task.valueConfig?.pointageItems ?? []).filter((item) => !item.startsWith('§ ')).length;
  if (type === 'pointage' && !now.due) now.due = names;

  // Les jours finis, avec ce qui était prévu et ce qui a été fait.
  let parts = days.filter((entry) => entry.closed && entry.date < today && entry.progress != null && !entry.excluded).map((entry) => ({ day: entry, ...doneAndDue(task, byDate.get(entry.date) ?? [], entry) })).filter((part) => part.due > 0);
  if (type === 'pointage' && !parts.length && names) parts = days.filter((entry) => entry.date < today && byDate.has(entry.date)).map((entry) => ({ day: entry, ...doneAndDue(task, byDate.get(entry.date) ?? [], entry), due: names }));
  const short: Fact[] = parts.filter((part) => part.done < part.due - 1e-6).map((part) => ({ date: part.day.date, time: '', tone: part.done > 0 ? 'warn' : 'bad',
    text: part.done > 0 ? `${timed ? fmtMin(part.done) : quantityText(part.done)} sur ${show(part.due)}, il a manqué ${timed ? fmtMin(one(part.due - part.done)) : quantityText(one(part.due - part.done))}` : `Rien fait sur ${show(part.due)}` }));
  let run: string[] = []; let series: string[] = [];
  for (const part of parts) { run = part.done >= part.due - 1e-6 && !(level === 'rigoureux' && part.day.progress != null && hasGap(part.day, level)) ? [...run, part.day.date] : []; if (run.length > series.length) series = run; }
  const shortW: BoardWidget = { key: 'short', value: String(short.length), label: short.length === 1 ? 'Jour incomplet' : 'Jours incomplets', tone: short.length ? soft('warn') : parts.length ? 'ok' : 'plain', facts: short.length ? { title: 'Jours incomplets', list: short } : undefined };
  const seriesW: BoardWidget = { key: 'best', value: `${series.length} j`, label: 'Ta meilleure série', tone: series.length ? 'ok' : 'plain', facts: series.length ? { title: 'Ta meilleure série', intro: series.length === 1 ? 'Un jour complet.' : `${series.length} jours complets de suite. Le premier et le dernier :`, list: [...new Set([series[0], series[series.length - 1]])].map((date) => ({ date, time: '', text: 'Complet', tone: 'ok' as const })) } : undefined };
  const rowFact = (row: Execution, text: string): Fact => ({ date: row.date, time: hour(row.actualStartAt ?? row.createdAt), text, tone: 'ok' });
  const slots = parts.length ? parts[parts.length - 1].due : now.due;
  const perDay = now.due || slots;

  if (timed || type === 'chronocompta') {
    const minutesOf = (row: Execution) => (timed ? amountOfRow(task, row) : getExecutionEffectiveValue(row) * (task.valueConfig?.chronocomptaMinutes ?? 12));
    const amount = (row: Execution) => (timed ? minuteText(minutesOf(row)) : withUnit(getExecutionEffectiveValue(row), unit));
    const total = done.reduce((sum, row) => sum + minutesOf(row), 0);
    const longest = done.reduce<Execution | null>((a, b) => (!a || minutesOf(b) >= minutesOf(a) ? b : a), null);
    return {
      chips: [...(perDay ? [`${show(one(perDay))} par jour`] : []), ...(type === 'chronocompta' && goal ? [`${withUnit(goal, 'heures')} en tout`] : [])],
      widgets: [
        { key: 'today', value: now.due ? `${quantityText(Math.round(now.done))}/${quantityText(Math.round(now.due))}` : quantityText(Math.round(now.done)), label: timed ? 'Minutes aujourd’hui' : 'Paliers aujourd’hui', tone: now.due && now.done >= now.due ? 'ok' : 'plain', facts: todayRows.length ? { title: 'Aujourd’hui', list: todayRows.map((row) => rowFact(row, amount(row))) } : undefined },
        { key: 'total', value: fmtMin(total), label: 'Temps passé depuis le début', tone: 'plain', facts: done.length ? { title: 'Tes séances', list: done.map((row) => rowFact(row, amount(row))) } : undefined },
        shortW, seriesW,
        ...(longest ? [{ key: 'longest', value: fmtMin(minutesOf(longest)), label: 'Plus longue séance', tone: 'ok' as WhereTone, date: longest.date }] : []),
        { key: 'count', value: String(done.length), label: `Séance${s(done.length)} faite${s(done.length)}`, tone: 'plain' },
      ],
      detail: past(false)?.detail ?? null,
    };
  }

  if (type === 'pointage' || type === 'pointage_calculation') {
    const calc = type === 'pointage_calculation';
    const value = now.due ? `${quantityText(now.done)}/${quantityText(now.due)}` : quantityText(now.done);
    const long = value.length > 7;
    const lost = one(parts.reduce((sum, part) => sum + Math.max(0, part.due - part.done), 0));
    const full = parts.filter((part) => part.done >= part.due - 1e-6);
    const scores = done.map((row) => ({ row, n: getExecutionEffectiveValue(row) }));
    const best = scores.reduce<(typeof scores)[number] | null>((a, b) => (!a || b.n >= a.n ? b : a), null);
    return {
      chips: calc ? (perDay ? [`${withUnit(perDay, 'points')} par contrôle`] : []) : names ? [`${names} point${s(names)} à cocher`] : perDay ? [`${withUnit(perDay, unit)} par jour`] : [],
      widgets: [
        { key: 'today', value: long ? quantityText(now.done) : value, label: `${calc ? 'Points obtenus' : 'Points cochés'} aujourd’hui${long ? `, sur ${quantityText(now.due)}` : ''}`, tone: now.due && now.done >= now.due ? 'ok' : 'plain', date: todayRows.length ? today : undefined },
        { key: 'full', value: String(full.length), label: calc ? `Contrôle${s(full.length)} complet${s(full.length)}` : `Jour${s(full.length)} complet${s(full.length)}`, tone: full.length ? 'ok' : 'plain', facts: full.length ? { title: calc ? 'Contrôles complets' : 'Jours complets', list: full.map((part) => ({ date: part.day.date, time: '', text: `${quantityText(part.done)} sur ${quantityText(part.due)}`, tone: 'ok' })) } : undefined },
        shortW,
        calc && best ? { key: 'top', value: quantityText(best.n), label: 'Ton meilleur contrôle', tone: 'ok', date: best.row.date } : { key: 'lost', value: quantityText(lost), label: `Point${s(lost)} oublié${s(lost)}`, tone: lost ? soft('warn') : 'ok', facts: short.length ? { title: 'Points oubliés', list: short } : undefined },
        seriesW,
      ],
      detail: past(true)?.detail ?? null,
    };
  }

  if (type === 'list_calculated') {
    const kept = done.filter((row) => !isIncompleteList(row));
    const spent = Math.round(kept.reduce((sum, row) => sum + getExecutionEffectiveValue(row), 0));
    const saved = task.valueConfig?.listeReference;
    const limit = Math.round(task.valueConfig?.listeReferenceActuelle || goal);
    const budget = saved === 'budget' && limit > 0;
    const left = limit - spent;
    const waiting = done.length - kept.length;
    const lines = done.reduce((n, row) => n + (row.cashierItems ?? []).filter((item) => !item.parentId).length, 0);
    const list = done.map((row) => rowFact(row, withUnit(getExecutionEffectiveValue(row), unit)));
    return {
      chips: [limit ? `${budget ? 'Budget' : 'Objectif'} ${withUnit(limit, unit)}` : 'Sans montant fixé'],
      widgets: [
        ...(limit ? [{ key: 'left', value: quantityText(Math.abs(left)), label: budget ? (left >= 0 ? 'Reste à dépenser' : 'Dépensé en trop') : left > 0 ? 'Encore à atteindre' : 'Au-dessus de l’objectif', tone: (budget ? (left >= 0 ? 'ok' : 'bad') : left > 0 ? 'plain' : 'ok') as WhereTone }] : []),
        { key: 'total', value: quantityText(spent), label: `${budget ? 'Dépensé' : 'En tout'}${limit ? `, sur ${quantityText(limit)}` : ''}`, tone: 'plain', facts: list.length ? { title: 'Tes saisies', list } : undefined },
        { key: 'count', value: String(done.length), label: `Liste${s(done.length)} saisie${s(done.length)}`, tone: 'plain', facts: list.length ? { title: 'Tes saisies', list } : undefined },
        waiting ? { key: 'wait', value: String(waiting), label: `Liste${s(waiting)} à compléter`, tone: 'warn', facts: { title: 'À compléter', list: done.filter(isIncompleteList).map((row) => rowFact(row, row.listeTitre || 'Liste à compléter')) } } : { key: 'lines', value: String(lines), label: `Ligne${s(lines)} en tout`, tone: 'plain' },
      ],
      detail: past(false)?.detail ?? null,
    };
  }

  if (type === 'rechute') {
    const falls = rows.filter((row) => row.relapseEvent === 'relapse'); const near = rows.filter((row) => row.relapseEvent === 'near_miss');
    const fell = [...new Set(falls.map((row) => row.date))].sort();
    const from = task.startDate > today ? today : task.startDate;
    const marks = [addDays(from, -1), ...fell, addDays(today, 1)]; let longest = { n: 0, start: from, end: from };
    marks.slice(1).forEach((date, i) => { const n = diff(marks[i], date) - 1; if (n > longest.n) longest = { n, start: addDays(marks[i], 1), end: addDays(date, -1) }; });
    const current = diff(marks[marks.length - 2], today);
    const facts = (list: Execution[], text: string, tone: WhereTone) => list.map((row) => ({ ...rowFact(row, row.note?.trim() || text), tone }));
    return {
      chips: ['Sans rechute'],
      widgets: [
        { key: 'current', value: `${current} j`, label: 'Sans rechute en ce moment', tone: current ? 'ok' : 'warn' },
        { key: 'best', value: `${longest.n} j`, label: longest.n && current >= longest.n ? 'Ton record, c’est maintenant' : 'Ton record', tone: 'ok', facts: longest.n ? { title: 'Ton record', intro: `${longest.n} jour${s(longest.n)} de suite. Le premier et le dernier :`, list: [...new Set([longest.start, longest.end])].map((date) => ({ date, time: '', text: 'Tenu', tone: 'ok' as const })) } : undefined },
        { key: 'falls', value: String(falls.length), label: `Rechute${s(falls.length)}`, tone: falls.length ? soft('warn') : 'ok', facts: falls.length ? { title: 'Rechutes', list: facts(falls, 'Rechute', 'warn') } : undefined },
        { key: 'near', value: String(near.length), label: 'Fois où tu as failli', tone: 'plain', facts: near.length ? { title: 'Tu as failli, et tu as tenu', list: facts(near, 'Tu as tenu', 'ok') } : undefined },
      ],
      detail: past(false)?.detail ?? null,
    };
  }

  // Liste de comptage, ou intervalle compté en nombre.
  const byDay = [...byDate.entries()].map(([date, list]) => ({ date, n: list.reduce((sum, row) => sum + (row.status === 'not_done' ? 0 : getExecutionEffectiveValue(row)), 0) })).filter((entry) => entry.n > 0);
  const total = one(byDay.reduce((sum, entry) => sum + entry.n, 0));
  const best = byDay.reduce<(typeof byDay)[number] | null>((a, b) => (!a || b.n >= a.n ? b : a), null);
  const required = (task.valueConfig?.countingColumns ?? []).filter((column) => column.required);
  const todo = done.filter((row) => (row.countedRows ?? []).some((line) => required.some((column) => !String(line[column.id] ?? '').trim())));
  const value = goal ? `${quantityText(total)}/${quantityText(goal)}` : quantityText(total);
  return {
    chips: [...(perDay ? [`${withUnit(one(perDay), unit)} par jour`] : []), ...(goal ? [`${withUnit(goal, unit)} en tout`] : [])],
    widgets: [
      { key: 'total', value: value.length > 7 ? quantityText(total) : value, label: `${type === 'counting_list' ? 'Lignes comptées' : 'En tout'}${goal && value.length > 7 ? `, sur ${quantityText(goal)}` : ''}`, tone: goal && total >= goal ? 'ok' : 'plain' },
      { key: 'today', value: quantityText(now.done), label: type === 'counting_list' ? 'Ajoutées aujourd’hui' : 'Aujourd’hui', tone: now.done ? 'ok' : 'plain', date: todayRows.length ? today : undefined },
      ...(best ? [{ key: 'top', value: quantityText(best.n), label: 'Ton meilleur jour', tone: 'ok' as WhereTone, date: best.date }] : []),
      required.length ? { key: 'todo', value: String(todo.length), label: todo.length === 1 ? 'Jour avec des lignes à compléter' : 'Jours avec des lignes à compléter', tone: todo.length ? 'warn' : 'ok', facts: todo.length ? { title: 'Lignes à compléter', list: todo.map((row) => rowFact(row, 'Une information manque')) } : undefined } : { key: 'days', value: String(byDay.length), label: `Jour${s(byDay.length)} avec un ajout`, tone: 'plain' },
    ],
    detail: past(false)?.detail ?? null,
  };
}

/** Le titre du rapport d'exécution : ce qui vient d'être fait, avec les mots du type. */
export function reportHead(task: Task, row: Execution): { title: string; missing: string[] } {
  const value = getExecutionEffectiveValue(row);
  const unit = unitOfTask(task);
  if (task.trackingType === 'rechute') return { title: row.relapseEvent === 'relapse' ? 'Rechute notée' : row.relapseEvent === 'near_miss' ? 'Tu as failli, et tu as tenu' : 'Tu tiens bon', missing: [] };
  if (task.trackingType === 'chronometer' || isInterval(task)) return { title: minuteText(amountOfRow(task, row)), missing: [] };
  if (task.trackingType === 'pointage') {
    const { done, due } = doneAndDue(task, [row]);
    const ok = new Set((row.pointageOptionsSnapshot ?? []).filter((option) => option.countsAsDone).map((option) => option.id));
    const names = row.pointageItemsSnapshot ?? [];
    const missing = row.pointageCheckedItems ? names.filter((name) => !row.pointageCheckedItems!.includes(name)) : ok.size ? names.filter((name) => !ok.has(row.pointageResponses?.[name] ?? '')) : [];
    // Appréciations sans réponse qui vaut « fait » : on compte des réponses, pas des points gagnés.
    if (row.pointageResponses && !ok.size) return { title: `${withUnit(done, 'réponses')}${due ? ` sur ${quantityText(due)}` : ''}`, missing: names.filter((name) => !row.pointageResponses?.[name]) };
    return { title: done ? `${withUnit(done, 'points')}${due ? ` sur ${quantityText(due)}` : ''}` : 'Aucun point coché', missing };
  }
  if (task.trackingType === 'pointage_calculation') {
    const { done, due } = doneAndDue(task, [row]);
    const missing = (row.cashierItems ?? []).filter((item) => { const planned = Number(item.originalTotal ?? item.total) || 0; return planned > (item.priceValidated === true ? planned : item.priceValidated === false ? item.total : 0) + 1e-6; }).map((item) => item.product);
    return { title: `${withUnit(done, 'points')}${due ? ` sur ${quantityText(due)}` : ''}`, missing };
  }
  if (task.trackingType === 'list_calculated') return { title: `${withUnit(value, unit)}${row.listeTitre ? `, ${row.listeTitre}` : ''}`, missing: [] };
  if (task.trackingType === 'chronocompta' && !value) return { title: 'Moins d’un palier', missing: [] };
  return { title: withUnit(value, unit), missing: [] };
}
