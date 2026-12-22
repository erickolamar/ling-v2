import { fmtMin } from '@/utils/chronoStats';
import { quantityUnit, withUnit } from '@/utils/quantityFacts';
import { getTrackingTypeLabel, type Execution, type Task } from '@/utils/types';

export type ValueInfo = {
  label: string;
  value: string;
  definition: string;
  sourceLabel: string;
  sourceType: 'Ling' | 'Exécution' | 'Programme' | 'Dossier' | 'Calcul' | 'Système';
  personLabel?: string;
  period?: string;
  formula?: string;
  lastUpdated?: string;
  details?: { label: string; value: string }[];
  note?: string;
};

function formatDate(value?: string) {
  if (!value) return undefined;
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
}

export function taskValueInfo(
  task: Task,
  executions: Execution[],
  value: string,
  label: string,
  definition: string,
  options: { formula?: string; sourceType?: ValueInfo['sourceType']; period?: string; note?: string } = {},
): ValueInfo {
  const rows = executions.filter((execution) => execution.taskId === task.id);
  const latest = rows.slice().sort((left, right) => right.date.localeCompare(left.date))[0];
  const person = latest?.ownerDisplayName?.trim()
    || latest?.ownerEmail?.trim()
    || 'Propriétaire de la Ling';
  return {
    label,
    value,
    definition,
    sourceLabel: task.title,
    sourceType: options.sourceType ?? 'Ling',
    personLabel: person,
    period: options.period ?? `${formatDate(task.startDate)} → ${formatDate(task.endDate)}`,
    formula: options.formula,
    lastUpdated: latest?.date ? (formatDate(latest.date) ?? undefined) : formatDate(task.createdAt),
    details: [
      { label: 'Type de Ling', value: getTrackingTypeLabel(task.trackingType) },
      { label: 'Objectif', value: task.trackingType === 'chronometer' ? `${fmtMin((task.targetValue || 0) / 60)} par jour` : withUnit(task.valueConfig.pointageTarget || task.targetValue || 0, task.trackingType === 'chronocompta' ? 'paliers' : task.trackingType === 'counting_list' ? 'lignes' : task.trackingType === 'list_calculated' ? task.valueConfig.listeDevise ?? '' : quantityUnit(task)) },
      { label: 'Exécutions prises en compte', value: `${rows.length}` },
      { label: 'Dernière exécution', value: latest?.date ? (formatDate(latest.date) ?? 'Aucune') : 'Aucune' },
      ...(latest?.ownerEmail ? [{ label: 'Compte source', value: latest.ownerEmail }] : []),
      ...(task.folderId ? [{ label: 'Dossier', value: task.folderId }] : []),
      ...(task.programId ? [{ label: 'Programme', value: task.programName || task.programId }] : []),
    ],
    note: options.note,
  };
}

export function valueInfo(
  label: string,
  value: string,
  definition: string,
  sourceLabel: string,
  options: Partial<Omit<ValueInfo, 'label' | 'value' | 'definition' | 'sourceLabel'>> = {},
): ValueInfo {
  return {
    label,
    value,
    definition,
    sourceLabel,
    sourceType: options.sourceType ?? 'Calcul',
    ...options,
  };
}
