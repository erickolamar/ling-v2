import { calculatePointageRhythm, pointagePeriodLabel } from './pointageChecklist';
import { addDays, dateKeyToDate, dateToKey, formatHumanDate } from './date';
import { focusExecutionTimes, isTaskPlannedOnDate } from './dailyProgress';
import { getCashierExecutionTotal } from './cashier';
import { fmtMin, fmtSignedMin } from './chronoStats';
import { quantityUnit, withUnit } from './quantityFacts';
import type { ProgramSessionV2 } from './reformV2';
import type { CashierLineItem, Execution, Task, TrackingType } from './types';

export const focusTrackingTypes = [
  'valeur_simple', 'execution', 'list_calculated', 'pointage', 'counting_list',
  'counter', 'program', 'pointage_calculation', 'simple', 'chronometer', 'evolution',
] as const satisfies readonly TrackingType[];

export function hasFocusTracking(type: TrackingType) {
  return focusTrackingTypes.some((item) => item === type);
}

export function pointageCalculationUnit(task: Task) {
  const unit = task.valueConfig.valueUnit?.trim();
  return unit && unit !== 'unités' ? unit : 'points';
}

export function focusReference(task: Task): Execution['focusReference'] {
  if (!hasFocusTracking(task.trackingType)) return undefined;
  const config = task.valueConfig;
  return {
    targetValue: task.targetValue, startDate: task.startDate, endDate: task.endDate, frequency: task.reporting.frequency,
    valueConfig: {
      intervalMode: config.intervalMode, evolutionMode: config.evolutionMode, valueEntryMode: config.valueEntryMode,
      simpleStartValue: config.simpleStartValue, counterInitialValue: config.counterInitialValue, counterDirection: config.counterDirection,
      valueUnit: config.valueUnit, valueDirection: config.valueDirection, valueMin: config.valueMin, valueMax: config.valueMax,
      pointageMode: config.pointageMode, pointageTarget: config.pointageTarget, listeOrganisation: config.listeOrganisation,
      listeReference: config.listeReference, listeReferenceActuelle: config.listeReferenceActuelle, listeDevise: config.listeDevise,
      countingColumns: config.countingColumns, listeComptageColumns: config.listeComptageColumns,
      executionPreciseTimeEnabled: config.executionPreciseTimeEnabled, executionTimes: focusExecutionTimes(task),
    },
  };
}

export type FocusValue = {
  id: string;
  label: string;
  value?: string;
  explanation?: string;
  children?: FocusValue[];
  executionId?: string;
  startsAt?: string;
};

export type FocusPoint = { id: string; date: string; value: number; display: string; source: FocusValue };
export type FocusSummary = {
  result: FocusValue;
  target: FocusValue;
  rhythm: FocusValue;
  highlights: FocusValue[];
  movement?: FocusValue;
  points: FocusPoint[];
  progress?: number;
  kind: 'curve' | 'calendar' | 'budget' | 'checklist' | 'register' | 'counter' | 'program' | 'score' | 'interval' | 'time' | 'steps';
  historyTitle: string;
  observation?: string;
};

const formatter = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });
const n = (value: number) => formatter.format(value);
const count = (value: number, unit = '') => unit === '%' ? n(value) + ' %' : unit ? withUnit(value, unit) : n(value);
const signed = (value: number, unit = '') => (value > 0 ? '+' : '') + count(value, unit);
const duration = (seconds: number) => count(seconds / 60, 'min');
/** Une durée d'exécution : « 25 min », « 1 h 10 ». */
const spent = (seconds: number) => (seconds > 0 && seconds < 30 ? 'Moins de 1 min' : fmtMin(seconds / 60));
const valid = (value: number | undefined): value is number => typeof value === 'number' && Number.isFinite(value);
const latest = <T>(rows: readonly T[]) => rows[rows.length - 1];
const sum = <T>(rows: readonly T[], get: (item: T) => number) => rows.reduce((result, item) => result + get(item), 0);
const node = (id: string, label: string, value?: string, children?: FocusValue[], explanation?: string): FocusValue =>
  ({ id, label, value, children, explanation });

function sortRows(rows: readonly Execution[]) {
  return [...rows].sort((a, b) => a.date.localeCompare(b.date) ||
    (a.createdAt ?? '').localeCompare(b.createdAt ?? '') || a.id.localeCompare(b.id));
}

export function executionsThrough(task: Task, executions: readonly Execution[], selected?: Execution) {
  const rows = sortRows(executions.filter((item) => item.taskId === task.id && (item.trackingType === task.trackingType ||
    (task.trackingType === 'valeur_simple' && item.trackingType === 'simple' && item.focusReference == null))));
  if (!selected) return rows;
  const index = rows.findIndex((item) => item.id === selected.id);
  if (index >= 0) return [...rows.slice(0, index), selected];
  return sortRows([...rows, selected]).filter((row, index, sorted) =>
    index <= sorted.findIndex((item) => item.id === selected.id));
}

function executionSource(row: Execution, value: string, facts: FocusValue[] = [], fallback?: string): FocusValue {
  return {
    ...node(row.id, formatHumanDate(row.date), value, facts, row.note?.trim() || (facts.length ? undefined : fallback)),
    executionId: row.id,
  };
}

function pointsFor(rows: Execution[], read: (row: Execution, index: number) => number, format: (value: number) => string,
  details?: (row: Execution) => FocusValue[]): FocusPoint[] {
  return rows.map((row, index) => {
    const value = read(row, index);
    const display = format(value);
    return { id: row.id, date: row.date, value, display, source: executionSource(row, display, details?.(row)) };
  });
}

function percent(result: number, target?: number) {
  return target != null && target > 0 ? Math.max(0, Math.min(100, result / target * 100)) : undefined;
}

function comparison(actual: number, expected: number | undefined, unit: string, reverse = false) {
  if (expected == null) return node('rhythm', 'Rythme', 'Sans référence', undefined, 'Aucune cible datée disponible.');
  const delta = actual - expected;
  const direction = reverse ? -delta : delta;
  return node('rhythm', 'Rythme', Math.abs(direction) < 0.005 ? 'Dans les temps' : direction > 0 ? 'En avance' : 'En retard', [
    node('actual', 'Réalisé', count(actual, unit)),
    node('expected', 'Attendu', count(expected, unit)),
    node('delta', 'Écart', signed(delta, unit)),
  ], unit === 'séances' ? 'Écart = réalisé − attendu.' : Math.abs(delta) < 0.005 ? 'Juste ce qui était prévu à cette date.' : delta > 0 ? `${count(delta, unit)} de plus que prévu à cette date.` : `Il manque ${count(-delta, unit)} sur ce qui était prévu à cette date.`);
}

function goal(target: number | undefined, unit: string) {
  return node('target', 'Objectif', target != null && target > 0 ? count(target, unit) : 'Sans objectif');
}

function base(kind: FocusSummary['kind'], historyTitle: string, result: FocusValue, target: FocusValue, rhythm: FocusValue,
  points: FocusPoint[], highlights: FocusValue[], movement?: FocusValue, progress?: number): FocusSummary {
  return { kind, historyTitle, result, target, rhythm, points, highlights, movement, progress };
}

const dateFormat = /^\d{4}-\d{2}-\d{2}$/;
const formatTime = (value: string) => new Date(value).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

export { focusExecutionTimes } from './dailyProgress';

export function executionLateMinutes(date: string, time: string, capturedAt: string) {
  const scheduled = Date.parse(`${date}T${time}:00`);
  const captured = Date.parse(capturedAt);
  return Number.isFinite(scheduled) && Number.isFinite(captured) ? Math.max(0, Math.floor((captured - scheduled) / 60000)) : undefined;
}

export function executionReportDisplay(task: Task, row: Execution): string {
  const config = row.focusReference?.valueConfig ?? task.valueConfig;
  const value = row.value;
  if (row.trackingType === 'execution') {
    if (row.status === 'not_done') return 'Non fait';
    if (row.status !== 'done') return 'À déclarer';
    const delay = row.executionDelayMinutes ?? (row.plannedTime && row.createdAt ? executionLateMinutes(row.date, row.plannedTime, row.createdAt) : undefined);
    return (delay ?? 0) > 0 ? 'Fait en retard' : 'Fait';
  }
  if (row.trackingType === 'chronometer') return spent(row.durationSeconds ?? value);
  if (row.trackingType === 'simple' && config.intervalMode === 'time') return fmtMin(row.simpleValue ?? value);
  if (row.trackingType === 'counting_list') {
    const lines = row.countedRows?.length ?? value;
    return count(lines, lines === 1 ? 'ligne' : 'lignes');
  }
  if (row.trackingType === 'list_calculated') return count(value, config.listeDevise || 'FCFA');
  if (row.trackingType === 'pointage_calculation') return count(value, pointageCalculationUnit({ ...task, valueConfig: config }));
  if (row.trackingType === 'pointage') {
    if (row.pointageResponseMode === 'three' && !(row.pointageOptionsSnapshot ?? []).some((option) => option.countsAsDone === true)) return count(Object.keys(row.pointageResponses ?? {}).length, 'réponses');
    if (config.pointageMode === 'percent') return count(row.pointedTotal && row.pointedCount != null ? row.pointedCount / row.pointedTotal * 100 : value, '%');
    return row.pointedTotal ? n(row.pointedCount ?? value) + ' / ' + n(row.pointedTotal) + ' points' : count(row.pointedCount ?? value, 'points');
  }
  if (row.trackingType === 'evolution' && config.evolutionMode !== 'measurement') return count(value, '%');
  return count(row.counterValue ?? row.simpleValue ?? value, quantityUnit({ valueConfig: config } as Task));
}

function expectedFromCalendar(task: Task, asOf: string, target: number, initial = 0) {
  if (!dateFormat.test(task.startDate) || !dateFormat.test(task.endDate) || asOf < task.startDate) return undefined;
  let total = 0;
  let due = 0;
  for (let day = task.startDate; day <= task.endDate; day = addDays(day, 1)) {
    if (!isTaskPlannedOnDate(task, day)) continue;
    total++;
    if (day <= asOf) due++;
  }
  return total ? initial + (target - initial) * due / total : undefined;
}

function countedDetails(task: Task, row: Execution) {
  const columns = task.valueConfig.countingColumns ?? task.valueConfig.listeComptageColumns ?? [];
  return (row.countedRows ?? []).map((item, index) => {
    const fields = Object.entries(item).map(([key, value]) =>
      node(key, columns.find((col) => col.id === key)?.label ?? key,
        typeof value === 'boolean' ? (value ? 'Oui' : 'Non') : String(value)));
    return node('line-' + index, fields[0]?.value || 'Ligne ' + (index + 1), fields[1]?.value, fields);
  });
}

function lineSource(line: CashierLineItem, unit: string, budget: boolean) {
  const included = budget || typeof line.priceValidated === 'boolean';
  return node(line.id, line.product, count(included ? getCashierExecutionTotal(line) : 0, unit), [
    node('quantity', 'Quantité', n(line.quantity)),
    node('price', budget ? 'Prix unitaire' : 'Valeur unitaire', count(line.unitPrice, unit)),
    ...(!budget ? [node('state', 'État du contrôle', line.priceValidated === true ? 'Réalisé' : included ? 'Partiel' : 'Non pointé')] : []),
  ]);
}

function listKey(row: Execution) {
  return row.listeId || (row.listeTitre || row.listTitle)?.trim().toLocaleLowerCase('fr') || 'unique';
}

function listTotal(task: Task, rows: Execution[]) {
  if ((task.valueConfig.listeOrganisation ?? task.valueConfig.listType) === 'multiple') {
    const current = new Map(rows.map((row) => [listKey(row), row]));
    return [...current.values()].filter((row) => !row.listIncomplete && row.listeStatut !== 'a_completer');
  }
  const last = latest(rows);
  return last ? [last] : [];
}

function pointageSources(row: Execution) {
  const items = row.pointageItemsSnapshot ?? Object.keys(row.pointageResponses ?? {});
  return items.map((name, index) => {
    const response = row.pointageResponses?.[name];
    const label = row.pointageResponseMode === 'three'
      ? row.pointageOptionsSnapshot?.find((option) => option.id === response)?.label ?? (response ? 'Réponse enregistrée' : 'Sans réponse')
      : row.pointageCheckedItems ? (row.pointageCheckedItems.includes(name) ? 'Fait' : 'Non coché') : 'Détail indisponible';
    return node('check-' + index, name, label, undefined, row.pointageLineComments?.[name]);
  });
}

function asOfRows(rows: Execution[], asOf: string, selected?: Execution) {
  return selected ? rows : rows.filter((row) => row.date <= asOf);
}

export function buildFocusSummary(task: Task, executions: readonly Execution[], asOf: string, selected?: Execution,
  sessions: readonly ProgramSessionV2[] = [], selectedSession?: ProgramSessionV2): FocusSummary | undefined {
  if (!hasFocusTracking(task.trackingType)) return;
  if (selected?.focusReference) {
    const { frequency, ...reference } = selected.focusReference;
    task = { ...task, ...reference, reporting: { ...task.reporting, frequency } };
  }
  const rows = asOfRows(executionsThrough(task, executions, selected), asOf, selected);
  const last = selected ?? latest(rows);
  const targetValue = task.targetValue > 0 ? task.targetValue : undefined;
  const unit = quantityUnit(task);
  const requestedDate = last && selected ? selected.date : asOf;
  const sourceList = (points: FocusPoint[]) => points.slice().reverse().map((point) => point.source);
  const aggregate = (label: string, value: string, points: FocusPoint[], why?: string) =>
    node('result', label, value, sourceList(points), why);
  const attach = (summary: FocusSummary) => ({ ...summary, observation: last?.note || last?.pointageComment });

  if (task.trackingType === 'program') {
    const ordered = [...sessions].sort((a, b) => a.date.localeCompare(b.date) ||
      a.startTime.localeCompare(b.startTime) || a.index - b.index);
    const completed = (s: ProgramSessionV2) => s.status === 'done' || s.status === 'reported';
    const cutoff = selectedSession?.date ?? asOf;
    const cutoffTime = selectedSession?.actualEndAt;
    const through = ordered.filter((s) => s.status !== 'cancelled' && s.date <= cutoff &&
      (!cutoffTime || !s.actualEndAt || s.actualEndAt <= cutoffTime));
    const finished = through.filter(completed);
    const sessionSource = (s: ProgramSessionV2) => node(s.id, s.title, completed(s) ? 'Réalisée' :
      s.status === 'cancelled' ? 'Annulée' : s.actualStartAt ? 'En cours' : 'Prévue', [
      node('scheduled', 'Début prévu', formatHumanDate(s.date) + ' · ' + s.startTime),
      node('plannedDuration', 'Durée prévue', count(s.durationMinutes, 'min')),
      ...(s.actualStartAt ? [node('actualStart', 'Début réel', formatTime(s.actualStartAt))] : []),
      ...(s.actualEndAt ? [node('actualEnd', 'Fin réelle', formatTime(s.actualEndAt))] : []),
      ...(s.actualStartAt && s.actualEndAt ? [node('duration', 'Durée réalisée', duration((Date.parse(s.actualEndAt) - Date.parse(s.actualStartAt)) / 1000))] : []),
      ...(valid(s.lateMinutes) ? [node('lateness', 'Décalage au départ', count(s.lateMinutes, 'min'))] : []),
      node('tolerance', 'Tolérance de retard', count(s.toleranceMinutes ?? 15, 'min')),
      ...(s.justification ? [node('justification', 'Justification', undefined, undefined, s.justification)] : []),
      ...(s.postponedFrom ? [node('previous-date', 'Date initiale', s.postponedFrom)] : []),
      ...(s.objective ? [node('objective', 'Objectif de la séance', s.objective)] : []),
    ]);
    const points = through.map((s) => ({ id: s.id, date: s.date, value: completed(s) ? 1 : 0,
      display: completed(s) ? 'Réalisée' : 'À faire', source: sessionSource(s) }));
    const active = ordered.find((s) => !completed(s) && s.status !== 'cancelled' && !!s.actualStartAt);
    const next = active ?? ordered.find((s) => !completed(s) && s.status !== 'cancelled' && s.date >= cutoff);
    const planned = ordered.filter((session) => session.status !== 'cancelled').length;
    const late = through.filter((s) => (s.lateMinutes ?? 0) > (s.toleranceMinutes ?? 15));
    const actual = selectedSession?.actualStartAt && selectedSession.actualEndAt ? (Date.parse(selectedSession.actualEndAt) - Date.parse(selectedSession.actualStartAt)) / 1000 : undefined;
    const rhythm = selectedSession && actual != null ? node('rhythm', 'Durée réalisée', duration(actual), [
      node('expected', 'Durée prévue', count(selectedSession.durationMinutes, 'min')),
      node('gap', 'Écart de durée', signed(actual / 60 - selectedSession.durationMinutes, 'min')),
      sessionSource(selectedSession),
    ]) : comparison(finished.length, through.length, 'séances');
    const summary = base('program', 'Itinéraire des séances',
      aggregate('Séances terminées', n(finished.length) + ' / ' + n(planned), points),
      node('target', 'Séances au programme', n(planned), ordered.map(sessionSource)),
      rhythm, points,
      [...(next ? [{ ...node('next', active ? 'Séance en cours' : 'Prochaine séance', next.title, [sessionSource(next)]),
        startsAt: !active && !selectedSession ? `${next.date}T${next.startTime}:00` : undefined }] : []),
        node('late', 'Séances démarrées en retard', n(late.length), late.map(sessionSource))],
      selectedSession ? node('movement', 'Cette séance', completed(selectedSession) ? '+1 séance' : 'Séance en cours', [sessionSource(selectedSession)]) : undefined,
      percent(finished.length, planned));
    return { ...summary, observation: selectedSession?.observation };
  }

  if (task.trackingType === 'execution') {
    const byDate = new Map<string, Execution[]>();
    for (const row of rows) byDate.set(row.date, [...(byDate.get(row.date) ?? []), row]);
    const plannedTimes = focusExecutionTimes(task);
    const delay = (row: Execution) => row.executionDelayMinutes ?? (row.plannedTime && row.createdAt ? executionLateMinutes(row.date, row.plannedTime, row.createdAt) : undefined);
    const displayFor = (row: Execution) => row.status === 'done' ? ((delay(row) ?? 0) > 0 ? 'Fait en retard' : 'Fait') :
      row.status === 'not_done' ? 'Non fait déclaré' : 'À déclarer';
    const executionFacts = (row: Execution) => [
      ...(row.plannedTime ? [node('planned', 'Heure prévue', row.plannedTime)] : []),
      ...(row.createdAt ? [node('captured', 'Heure d’enregistrement', formatTime(row.createdAt))] : []),
      ...(valid(delay(row)) ? [node('delay', 'Retard déclaré', count(delay(row)!, 'min'))] : []),
    ];
    const scheduled: FocusPoint[] = [];
    const start = dateFormat.test(task.startDate) ? task.startDate : requestedDate;
    const end = task.endDate && task.endDate < requestedDate ? task.endDate : requestedDate;
    for (let date = start; date <= end; date = addDays(date, 1)) {
      if (!isTaskPlannedOnDate(task, date)) continue;
      const entries = byDate.get(date) ?? [];
      const unknownTimes = entries.filter((row) => !row.plannedTime);
      for (const time of plannedTimes.length ? plannedTimes : ['']) {
        const row = time ? latest(entries.filter((item) => item.plannedTime === time))
          ?? (plannedTimes.length === 1 ? latest(unknownTimes) : undefined) : latest(entries);
        const display = row ? displayFor(row) : unknownTimes.length && plannedTimes.length > 1 ? 'Saisie sans horaire associé' : 'Sans saisie';
        const id = time ? date + 'T' + time : date;
        const label = formatHumanDate(date) + (time ? ' · ' + time : '');
        scheduled.push({ id, date, value: row?.status === 'done' ? 1 : row?.status === 'not_done' ? -1 : 0,
          display, source: row ? { ...executionSource(row, display, executionFacts(row)), label } : node(id, label, display) });
      }
    }
    const done = scheduled.filter((p) => p.value === 1).length;
    const missed = scheduled.filter((p) => p.value === -1);
    const missing = scheduled.filter((p) => p.value === 0);
    const late = scheduled.filter((p) => p.display === 'Fait en retard');
    const previousDeclaration = last ? latest((byDate.get(last.date) ?? []).filter((row) => row.id !== last.id &&
      (!plannedTimes.length || (plannedTimes.length === 1 && (!row.plannedTime || !last.plannedTime)) || row.plannedTime === last.plannedTime))) : undefined;
    const included = last ? scheduled.some((point) => point.source.executionId === last.id) : false;
    const impact = included ? (last?.status === 'done' ? 1 : 0) - (previousDeclaration?.status === 'done' ? 1 : 0) : 0;
    const exclusion = last && !included ? (last.date < start || last.date > end ? 'Date hors période de suivi' :
      !isTaskPlannedOnDate(task, last.date) ? 'Aucune occurrence prévue ce jour' : 'Créneau non associé au planning') : undefined;
    const lateValue = node('late', 'Faits en retard', n(late.length), sourceList(late), 'Ces résultats font partie du total réalisé.');
    const rhythm = node('rhythm', 'Planning à date', scheduled.length ? n(done) + ' sur ' + n(scheduled.length) : 'Aucune occurrence attendue',
      [lateValue, node('declared', 'Non fait déclaré', n(missed.length), sourceList(missed)), node('missing', 'Sans saisie', n(missing.length), sourceList(missing))],
      'Ce qui est fait sur ce qui était attendu jusqu’à ce jour. Une saisie sans heure ne compte pour aucune heure prévue.');
    return attach(base('calendar', 'Calendrier des occurrences',
      aggregate('Occurrences réalisées', n(done) + ' / ' + n(targetValue ?? scheduled.length), scheduled), goal(targetValue ?? scheduled.length, 'occurrences'),
      rhythm, scheduled, rhythm.children ?? [], last ? node('movement', displayFor(last), exclusion ?? (impact === 1 ? '+1 fait' : impact === -1 ? '−1 fait' : 'Total réalisé inchangé'),
        [executionSource(last, displayFor(last), executionFacts(last))], exclusion ? 'La déclaration est conservée dans l’historique. Elle ne modifie pas le total du planning.' : undefined) : undefined,
      percent(done, targetValue ?? scheduled.length)));
  }

  if (task.trackingType === 'pointage') {
    const distributionOnly = (row: Execution) => row.pointageResponseMode === 'three' &&
      !(row.pointageOptionsSnapshot ?? []).some((option) => option.countsAsDone === true);
    const rate = (row: Execution) => row.pointedTotal ? (row.pointedCount ?? 0) / row.pointedTotal * 100 : 0;
    const isPercent = (selected?.focusReference?.valueConfig ?? task.valueConfig).pointageMode === 'percent';
    const unscored = !!last && distributionOnly(last);
    const unit = unscored ? 'réponses' : isPercent ? '%' : 'points';
    const current = last ? (isPercent && !unscored && last.pointedTotal ? rate(last) : last.pointedCount ?? last.value) : 0;
    const goalValue = last?.pointedTotal ?? (task.valueConfig.pointageItems ?? []).filter((line) => !line.startsWith('§ ')).length;
    const scored = rows.filter((row) => !distributionOnly(row) && !!row.pointedTotal);
    const points = pointsFor(rows, (row) => distributionOnly(row) ? row.pointedCount ?? row.value : rate(row),
      (value) => n(value), pointageSources).map((point, index) => {
      const row = rows[index];
      const display = distributionOnly(row) ? count(point.value, 'réponses') : isPercent || !row.pointedTotal ? count(point.value, '%') : n(row.pointedCount ?? 0) + ' sur ' + count(row.pointedTotal, 'points');
      return { ...point, display, source: { ...point.source, value: display } };
    });
    const changes = last?.pointageCheckChanges;
    const delta = last?.pointageDelta ?? (changes ? changes.added.length - changes.removed.length : undefined);
    const responseChanges = last?.pointageResponseChanges ?? [];
    const pointDetails = last ? pointageSources(last) : [];
    const optionLabel = (id: string | undefined) => last?.pointageOptionsSnapshot?.find((option) => option.id === id)?.label ?? (id ? 'Réponse antérieure' : 'Sans réponse');
    const total = last?.pointedTotal ?? goalValue;
    const answered = last?.pointageResponseMode === 'three'
      ? Object.values(last.pointageResponses ?? {}).filter(Boolean).length : total;
    const distribution = (last?.pointageResponseMode === 'three' ? last.pointageOptionsSnapshot ?? [] : []).map((option, index) => {
      const countOption = Object.values(last?.pointageResponses ?? {}).filter((id) => id === option.id).length;
      return node('option-' + index, option.label, n(countOption) + (total ? ' sur ' + n(total) : ''),
        pointDetails.filter((item) => last?.pointageResponses?.[item.label] === option.id), 'Le nombre de points qui ont reçu cette réponse.');
    });
    const top = [...scored].sort((a, b) => rate(b) - rate(a))[0];
    const full = scored.filter((row) => (row.pointedCount ?? 0) >= (row.pointedTotal ?? 0));
    const best = top ? node('best', 'Meilleure fois', isPercent ? count(rate(top), '%') : n(top.pointedCount ?? 0) + ' sur ' + n(top.pointedTotal ?? 0), undefined, 'Le ' + formatHumanDate(top.date) + '.') : undefined;
    const average = scored.length ? node('average', 'Tout coché', count(full.length, 'fois') + ' sur ' + n(scored.length)) : undefined;
    const comparablePrevious = last && !unscored && last.pointedTotal ? scored.filter((row) => row.id !== last.id).at(-1) : undefined;
    const evolution = last && comparablePrevious ? node('change-rate', 'Depuis la fois d’avant',
      signed((last.pointedCount ?? 0) - (comparablePrevious.pointedCount ?? 0), 'points'), undefined, 'La fois d’avant : ' + n(comparablePrevious.pointedCount ?? 0) + ' sur ' + n(comparablePrevious.pointedTotal ?? 0) + ', le ' + formatHumanDate(comparablePrevious.date) + '.') : undefined;
    const breakdown = last?.pointageResponseMode === 'three' ? [
      node('answered', 'Points renseignés', n(answered)), node('unanswered', 'Non renseignés', n(Math.max(0, total - answered)),
        pointDetails.filter((item) => item.value === 'Sans réponse')), ...distribution,
    ] : last ? [
      node('checked', 'Cochés', n(last.pointedCount ?? 0)),
      node('unchecked', 'Non cochés', n(Math.max(0, total - (last.pointedCount ?? 0)))),
    ] : [];
    const movement = changes ? node('movement', 'Variation de cette saisie', signed(delta ?? 0, Math.abs(delta ?? 0) === 1 ? 'coche' : 'coches'), [
      node('added', 'Coches ajoutées', n(changes.added.length), changes.added.map((name) => node(name, name, 'Coché'))),
      node('removed', 'Coches retirées', n(changes.removed.length), changes.removed.map((name) => node(name, name, 'Décoché'))),
    ]) : last?.pointageResponseMode === 'three' ? node('movement', 'Appréciations modifiées',
      unscored ? count(responseChanges.length, 'changements') : signed(delta ?? 0, 'réalisés'),
      responseChanges.map(({ item, before, after }, index) => node('response-change-' + index, item, optionLabel(before) + ' → ' + optionLabel(after))),
      unscored ? 'Une réponse par point. La répartition des réponses sert de synthèse.' : 'Ce qui a changé depuis la validation d’avant.') :
      last ? (task.valueConfig.pointageFollowMode === 'occurrence' && total
        ? node('movement', 'Occurrence', n(Math.min(total, last.pointedCount ?? 0)) + ' / ' + n(total) + ((last.pointedCount ?? 0) >= total ? ' · Complète' : ' · Incomplète'), pointDetails, 'Objectif : tout coché dans cette occurrence.')
        : total
          ? node('movement', 'Cochés', n(Math.min(total, last.pointedCount ?? 0)) + ' / ' + n(total) + ' cochés', [
              node('added-now', 'Ajouté dans cette exécution', signed(delta ?? 0, Math.abs(delta ?? 0) === 1 ? 'coche' : 'coches')), ...pointDetails,
            ], (last.pointedCount ?? 0) >= total ? 'Tout est coché.' : 'Reste ' + n(total - (last.pointedCount ?? 0)) + ' à cocher.')
          : node('movement', 'Ajouté dans cette exécution', signed(delta ?? 0, Math.abs(delta ?? 0) === 1 ? 'point' : 'points'), pointDetails)) : undefined;
    const periodRhythm = selected ? selected.pointageRhythm :
      last && !unscored && (task.valueConfig.pointageRhythmTarget || last.pointageDelta != null)
        ? calculatePointageRhythm(task, rows, asOf, 0) : undefined;
    const rhythm = periodRhythm ? node('rhythm', 'Rythme ' + pointagePeriodLabel[periodRhythm.period],
      periodRhythm.target ? n(periodRhythm.actual) + ' / ' + n(periodRhythm.target) : count(periodRhythm.actual, 'points'),
      [node('period', 'Début de la période', formatHumanDate(periodRhythm.from)),
        ...(periodRhythm.target ? [node('gap', 'Écart', signed(periodRhythm.actual - periodRhythm.target, 'points'))] : [])],
      'Tous les points cochés depuis le début de la période.') :
      node('rhythm', unscored ? 'Non renseignés' : 'État de la liste',
        last ? count(Math.max(0, total - (unscored ? answered : last.pointedCount ?? 0)), unscored ? 'sans réponse' : 'à traiter') : 'À renseigner',
        pointDetails.filter((point) => point.value === 'Non coché' || point.value === 'Sans réponse'));
    const stats = [average, best, evolution].filter((item): item is FocusValue => item != null);
    const result = last ? node('result', 'Dernier pointage', count(current, unit), [
      node('all-lines', 'Détail de la liste', count(total, 'points'), pointDetails), ...breakdown, ...stats,
    ]) : node('result', 'Dernier pointage', 'Aucun pointage');
    return attach(base('checklist', 'Résultats par occurrence', result, goal(goalValue || task.valueConfig.pointageTarget, 'points'),
      rhythm, points, [...stats, ...distribution, ...pointDetails.slice(0, 3)], movement,
      last && !unscored && last.pointedTotal ? rate(last) : undefined));
  }

  if (task.trackingType === 'pointage_calculation' && last?.quickSource) {
    const source = last.quickSource;
    const evaluated = source.rows.filter((row) => source.options.some((item) => item.id === row.answer));
    const distribution = source.options.map((item) => node(item.id, item.label, count(evaluated.filter((row) => row.answer === item.id).length, 'réponses')));
    const points = pointsFor(rows.filter((row) => !!row.quickSource), (row) => row.value, (value) => count(value, '%'));
    const score = count(last.value, '%');
    return attach(base('score','Contrôles pondérés',aggregate('Score obtenu', score, points),goal(targetValue,'%'),
      node('coverage','Éléments évalués',evaluated.length + ' / ' + source.rows.length,distribution),points,distribution,
      node('movement','Score de ce contrôle',score,[node('origin','Répartition des réponses',undefined,distribution)],
        'Chaque réponse rapporte plus ou moins, selon tes réglages.')));
  }

  if (task.trackingType === 'list_calculated' || task.trackingType === 'pointage_calculation') {
    const budget = task.trackingType === 'list_calculated';
    const currency = budget ? task.valueConfig.listeDevise || 'FCFA' : pointageCalculationUnit(task);
    const contributors = budget ? listTotal(task, rows) : last ? [last] : [];
    const present = (row: Execution) => row.cashierItems?.map((line) => lineSource(line, currency, budget)) ?? [];
    const balance = sum(contributors, (row) => row.value);
    const earlier = rows.slice(0, -1);
    const before = budget ? sum(listTotal(task, earlier), (row) => row.value) : latest(earlier)?.value;
    const goalValue = budget && task.valueConfig.listeReference === 'aucune' ? undefined : budget ? (task.valueConfig.listeReferenceActuelle ?? targetValue) : targetValue;
    const points = pointsFor(rows, (row, i) => budget ? sum(listTotal(task, rows.slice(0, i + 1)), (item) => item.value) : row.value,
      (v) => count(v, currency), present);
    const status = goalValue == null ? 'Sans cible' : budget ? (balance > goalValue ? 'Budget dépassé' : 'Budget respecté') :
      balance >= goalValue ? 'Seuil atteint' : 'Sous le seuil';
    const movement = last ? node('movement', budget ? 'Mouvement du solde retenu' : 'Variation du score',
      before == null ? 'Pas de comparaison précédente' : signed(balance - before, currency), [
        ...(valid(before) ? [node('before', 'Avant', count(before, currency))] : []),
        node('after', 'Après', count(balance, currency)),
        node('inputs', 'Saisie enregistrée', count(last.value, currency), present(last),
          last.listIncomplete || last.listeStatut === 'a_completer' ? 'Liste à compléter.' : undefined),
        ...(last.actionHistory?.length ? [node('changes', 'Mouvements de cette saisie', undefined,
          last.actionHistory.map((entry) => node(entry.id, entry.label, undefined, undefined, entry.timestamp)))] : []),
      ]) : undefined;
    return attach(base(budget ? 'budget' : 'score', budget ? 'Mouvements de la liste' : 'Scores par contrôle',
      node('result', budget ? 'Montant retenu' : 'Score obtenu', last ? count(balance, currency) : 'Aucune saisie',
        contributors.map((row) => executionSource(row, count(row.value, currency), present(row))),
        budget ? 'Une liste corrigée ne compte qu’une fois. Une liste à compléter ne compte pas encore.' : undefined),
      goal(goalValue, currency), node('rhythm', budget ? 'Appréciation du budget' : 'Appréciation du score', status,
        goalValue == null ? undefined : [node('gap', budget ? (balance > goalValue ? 'Dépensé en trop' : 'Reste à dépenser') : balance >= goalValue ? 'De plus que prévu' : 'Il manque', count(Math.abs(balance - goalValue), currency))]),
      points, contributors.flatMap(present).slice(0, 3), movement, percent(balance, goalValue)));
  }

  if (task.trackingType === 'counting_list') {
    const read = (row: Execution) => row.countedRows?.length ?? row.value;
    const points = pointsFor(rows, read, (v) => count(v, 'lignes'), (row) => countedDetails(task, row));
    const total = sum(rows, read);
    const lastCount = last ? read(last) : 0;
    return attach(base('register', 'Entrées par occurrence',
      aggregate('Lignes enregistrées', count(total, 'lignes'), points, 'Toutes les lignes ajoutées depuis le début. Une ligne écrite deux fois compte deux fois.'),
      goal(targetValue, 'lignes'), node('rhythm', 'Cette période', last ? count(lastCount, 'lignes dans la dernière saisie') : 'Aucune saisie'),
      points, last ? countedDetails(task, last).slice(0, 3) : [], last ? node('movement', 'Lignes de cette saisie', '+' + count(lastCount, 'lignes'),
        [executionSource(last, count(lastCount, 'lignes'), countedDetails(task, last))]) : undefined, percent(total, targetValue)));
  }

  if (task.trackingType === 'chronometer') {
    const read = (row: Execution) => row.durationSeconds ?? row.value;
    const total = sum(rows, read);
    const points = pointsFor(rows, read, spent, (row) => [
      ...(row.actualStartAt ? [node('start', 'Début', formatTime(row.actualStartAt))] : []),
      ...(row.actualEndAt ? [node('end', 'Fin', formatTime(row.actualEndAt))] : []),
      ...(valid(row.pauseSeconds) ? [node('pause', 'Pauses', spent(row.pauseSeconds))] : []),
      node('active', 'Temps compté', spent(read(row))),
    ]);
    const today = sum(rows.filter((row) => row.date === requestedDate), read);
    return attach(base('time', 'Durées actives par session',
      aggregate('Temps passé en tout', spent(total), points, 'Toutes tes sessions depuis le début, sans les pauses.'),
      node('target', 'Objectif par jour', targetValue == null ? 'Sans objectif' : spent(targetValue)), node('rhythm', 'Temps du jour', spent(today),
        sourceList(points.filter((point) => point.date === requestedDate))),
      points, points.length ? [node('last', 'Dernière session', points.at(-1)?.display, [points.at(-1)!.source])] : [],
      last ? node('movement', 'Temps ajouté', (read(last) >= 30 ? '+' : '') + spent(read(last)), points.length ? [points.at(-1)!.source] : []) : undefined,
      percent(today, targetValue)));
  }

  if (task.trackingType === 'evolution' && task.valueConfig.evolutionMode !== 'measurement') {
    const points = pointsFor(rows, (row) => row.value, (v) => count(v, '%'), (row) => [
      node('milestone', 'Jalon enregistré', row.evolutionStepLabel ?? 'Intitulé indisponible'),
      ...(row.evolutionStepIndex != null ? [node('rank', 'Rang', n(row.evolutionStepIndex + 1))] : []),
    ]);
    const result = last?.value ?? 0;
    const before = rows.at(-2)?.value;
    return attach(base('steps', 'Jalons et progression',
      aggregate('Progression des étapes', last ? count(result, '%') : 'Aucun jalon', points, 'La progression notée à la dernière étape.'),
      goal(100, '%'), node('rhythm', 'Dernier jalon', last?.evolutionStepLabel ?? 'Non renseigné'),
      points, last?.evolutionStepLabel ? [node('step', 'Étape actuelle', last.evolutionStepLabel)] : [],
      last ? node('movement', 'Effet du jalon', before == null ? count(result, '%') : signed(result - before, 'points de pourcentage'),
        [executionSource(last, count(result, '%'))]) : undefined, percent(result, 100)));
  }

  const isCounter = task.trackingType === 'counter';
  const isInterval = task.trackingType === 'simple' && task.valueConfig.intervalMode === 'time';
  const read = (row: Execution) => isCounter ? row.counterValue ?? row.value : row.simpleValue ?? row.value;
  const initial = isCounter ? task.valueConfig.counterInitialValue ?? 0 : task.valueConfig.simpleStartValue ?? 0;
  const numericUnit = isInterval ? 'min' : unit;
  const isMeasurement = task.trackingType === 'evolution' && task.valueConfig.evolutionMode === 'measurement';
  const isSnapshot = isMeasurement || (!isCounter && !isInterval && task.valueConfig.valueEntryMode?.startsWith('cumulative') === true);
  const startsAt = (subset: Execution[]) => initial + sum(subset, read);
  const totalAt = (subset: Execution[]) => isSnapshot ? latest(subset)?.cumulativeValue ?? startsAt(subset) : startsAt(subset);
  const facts = (row: Execution) => isInterval ? [
    ...(row.actualStartAt ? [node('start', 'Début', formatTime(row.actualStartAt))] : []),
    ...(row.actualEndAt ? [node('end', 'Fin', formatTime(row.actualEndAt))] : []),
    ...(valid(row.pauseSeconds) ? [node('pause', 'Pauses', spent(row.pauseSeconds))] : []),
    node('net', 'Temps compté', count(read(row), 'min')),
  ] : [
    ...(valid(row.cumulativeValue) ? [node('recorded', 'Valeur cumulée enregistrée', count(row.cumulativeValue, numericUnit))] : []),
    node('delta', isCounter ? 'Mouvement du compteur' : 'Valeur réalisée', signed(read(row), numericUnit)),
  ];
  const points = pointsFor(rows, (row, index) => isInterval ? read(row) : totalAt(rows.slice(0, index + 1)), (v) => count(v, numericUnit), facts);
  const current = isInterval ? (last ? read(last) : 0) : totalAt(rows);
  const previous = totalAt(rows.slice(0, -1));
  const move = last ? node('movement', isInterval ? 'Intervalle clôturé' : 'Valeur ajoutée',
    isInterval ? count(read(last), 'min') : signed(current - previous, numericUnit), [
      ...(isInterval ? [] : [node('before', 'Avant', count(previous, numericUnit)), node('after', 'Après', count(current, numericUnit))]),
      executionSource(last, count(read(last), numericUnit), facts(last)),
    ]) : undefined;
  const min = task.valueConfig.valueMin, max = task.valueConfig.valueMax;
  const hasMin = valid(min) && min !== 0;
  const hasMax = valid(max) && max !== 0;
  const bounded = hasMin || hasMax;
  const below = hasMin && current < min, above = hasMax && current > max;
  const expected = targetValue == null || isInterval || isMeasurement ? undefined : expectedFromCalendar(task, requestedDate, targetValue, initial);
  const rhythm = bounded && last ? node('rhythm', 'Appréciation', below ? 'Sous le minimum' : above ? 'Au-dessus du maximum' : 'Dans les seuils',
    [...(hasMin ? [node('min', 'Minimum', count(min, numericUnit))] : []), ...(hasMax ? [node('max', 'Maximum', count(max, numericUnit))] : [])])
    : isInterval && last && targetValue != null ? node('rhythm', 'Écart avec le prévu', fmtSignedMin(current - targetValue),
      [node('actual', 'Durée réalisée', count(current, 'min')), node('target-time', 'Durée prévue', count(targetValue, 'min'))])
    : expected != null && !(current === 0 && task.startDate === requestedDate) ? comparison(current, expected, numericUnit, task.valueConfig.valueDirection === 'negative')
    : node('rhythm', 'Appréciation', targetValue == null ? 'Sans cible' : current >= targetValue ? 'Cible atteinte' : 'Cible en cours',
      targetValue != null ? [node('remaining', 'Reste à la cible', count(Math.max(0, targetValue - current), numericUnit))] : undefined,
      'Sur l’objectif de toute la période.');
  return attach(base(isCounter ? 'counter' : isInterval ? 'interval' : 'curve',
    isCounter ? 'Compteur par palier' : isInterval ? 'Durée des intervalles' : 'Évolution de la valeur',
    isInterval && !last ? node('result', 'Dernier intervalle', 'Aucun intervalle') :
      aggregate(isCounter ? 'Total actuel' : isInterval ? 'Dernière séance' : isMeasurement ? 'Dernière mesure' : 'Valeur suivie', count(current, numericUnit),
        points, isCounter ? 'Le départ, puis tout ce que tu as ajouté ou retiré.' : isSnapshot ? 'Ton dernier relevé.' : undefined),
    goal(targetValue, numericUnit), rhythm, points, last ? facts(last) : [], move, percent(current, targetValue)));
}

export type FocusPeriod = 'day' | 'week' | 'month' | 'all';

export function focusPeriodRange(asOf: string, period: FocusPeriod): [string | undefined, string] {
  if (period === 'day') return [asOf, asOf];
  if (period === 'week') {
    const day = dateKeyToDate(asOf).getDay();
    return [addDays(asOf, -((day + 6) % 7)), asOf];
  }
  if (period === 'month') {
    const first = dateKeyToDate(asOf);
    first.setDate(1);
    return [dateToKey(first), asOf];
  }
  return [undefined, asOf];
}
