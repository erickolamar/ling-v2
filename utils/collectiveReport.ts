import { addDays, dateKeyToDate } from './date';
import { unitOfTask, type CombinationRelationV2 } from './reformV2';
import { getExecutionEffectiveValue, type Execution, type Task } from './types';

export type ConsolidatedCell = { taskId: string; title: string; unit: string; value: number | null; target: number; additive: boolean; sourceIds: string[] };
export const collectiveFormula = { 'a+b': 'Somme', 'a-b': 'Différence', 'a/b': 'Ratio', '(a-b)/a': 'Marge' } as const;
const normalizedFormula = (input = '') => input.toLowerCase().replace(/\s+/g, '').replaceAll('−', '-');
export function supportedCollectiveFormula(value: string) {
  return Object.hasOwn(collectiveFormula, normalizedFormula(value));
}

export function consolidateSources(tasks: readonly Task[], executions: readonly Execution[]): ConsolidatedCell[] {
  const bySource = new Map<string, Execution[]>();
  const seen = new Set<string>();
  for (const row of executions) {
    const key = row.taskId + ':' + row.id;
    if (seen.has(key) || row.status === 'pending') continue;
    seen.add(key);
    bySource.set(row.taskId, [...(bySource.get(row.taskId) ?? []), row]);
  }
  return [...new Map(tasks.map((item) => [item.id, item])).values()].map((task) => {
    const rows = (bySource.get(task.id) ?? []).slice().sort((left, right) =>
      (left.date + (left.createdAt ?? '')).localeCompare(right.date + (right.createdAt ?? '')));
    const latest = rows.at(-1);
    const cfg = latest?.focusReference?.valueConfig ?? task.valueConfig;
    const lastValue = task.trackingType === 'evolution' || task.trackingType === 'pointage' ||
      (task.trackingType === 'valeur_simple' && cfg.valueEntryMode === 'cumulative_total');
    const unit = task.trackingType === 'execution' ? 'occurrences' :
      task.trackingType === 'pointage' && (cfg.pointageMode === 'percent' || latest?.pointageResponseMode === 'three') ?
        latest?.pointageResponseMode === 'three' && !latest.pointageOptionsSnapshot?.some((item) => item.countsAsDone) ? 'réponses' : '%' :
        task.trackingType === 'simple' && cfg.intervalMode === 'time' ? 'minutes' :
        task.trackingType === 'chronocompta' ? 'paliers' : unitOfTask({ ...task, valueConfig: { ...task.valueConfig, ...cfg } });
    const valueOf = (row: Execution) => {
      if (task.trackingType === 'execution') return row.status === 'done' ? 1 : 0;
      if (task.trackingType === 'chronometer' || (task.trackingType === 'simple' && cfg.intervalMode === 'time')) {
        return row.durationSeconds == null ? getExecutionEffectiveValue(row) : row.durationSeconds / 60;
      }
      return getExecutionEffectiveValue(row);
    };
    const value = !latest ? null : lastValue ? valueOf(latest) : rows.reduce((total, row) => total + valueOf(row), 0);
    return { taskId: task.id, title: task.title, unit, value, target: latest?.focusReference?.targetValue ?? task.targetValue,
      additive: !lastValue && task.trackingType !== 'program', sourceIds: rows.map((row) => row.id) };
  });
}

export function consolidateRelations(cells: readonly ConsolidatedCell[], relations: readonly CombinationRelationV2[]) {
  const map = new Map(cells.map((cell) => [cell.taskId, cell]));
  const results = relations.flatMap((relation) => {
    const left = map.get(relation.sourceTaskId);
    const right = relation.targetTaskId ? map.get(relation.targetTaskId) : undefined;
    if (!left || left.value == null || relation.type !== 'calculation' || right?.value == null || left.unit !== right.unit) return [];
    const key = normalizedFormula(relation.formula) as keyof typeof collectiveFormula;
    if (!supportedCollectiveFormula(key)) return [];
    const a = left.value;
    const b = right.value;
    const value = key === 'a+b' ? a + b : key === 'a-b' ? a - b : key === 'a/b' ? b ? a / b * 100 : null : a ? (a - b) / a * 100 : null;
    return [{ id: relation.id, title: collectiveFormula[key] + ' · ' + left.title + ' / ' + right.title,
      value, unit: key === 'a+b' || key === 'a-b' ? left.unit : '%' }];
  });
  const performanceWeights = new Map(relations.filter((relation) => relation.type === 'performance')
    .map((relation) => [relation.sourceTaskId, relation.weight && relation.weight > 0 ? relation.weight : 1]));
  const scores = cells.filter((cell) => performanceWeights.has(cell.taskId) && cell.target > 0 && cell.unit !== 'réponses');
  const weight = scores.reduce((total, cell) => total + (performanceWeights.get(cell.taskId) ?? 1), 0);
  if (weight) results.push({ id: 'performance', title: 'Performance pondérée', unit: '%',
    value: scores.reduce((total, cell) => total + Math.max(0, Math.min(1, (cell.value ?? 0) / cell.target)) *
      (performanceWeights.get(cell.taskId) ?? 1), 0) / weight * 100 });
  return results;
}

export function classifyConsolidatedDate(date: string, by: 'day' | 'week' | 'month' | 'quarter' | 'year') {
  if (by === 'year') return date.slice(0, 4);
  if (by === 'month') return date.slice(0, 7);
  if (by === 'quarter') return date.slice(0, 4) + ' · T' + Math.ceil(Number(date.slice(5, 7)) / 3);
  if (by === 'week') return addDays(date, -((dateKeyToDate(date).getDay() + 6) % 7));
  return date;
}
