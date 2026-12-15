import type { TrackingType } from '@/utils/types';

export type LingParameterKind =
  | 'choice'
  | 'multi'
  | 'date'
  | 'time'
  | 'number'
  | 'text'
  | 'list';

export type LingParameterDefinition = {
  key: string;
  label: string;
  kind: LingParameterKind;
  step: 1 | 2 | 3 | 4 | 5 | 6;
  required?: boolean;
  unit?: string;
  help?: string;
  options?: { label: string; value: string }[];
};

const commonPlanning: LingParameterDefinition[] = [
  { key: 'startDate', label: 'Début', kind: 'date', step: 4, required: true },
  { key: 'endDate', label: 'Fin', kind: 'date', step: 4, required: true },
  { key: 'startTime', label: 'Heure de début', kind: 'time', step: 4 },
  { key: 'executionTime', label: 'Heure d’exécution', kind: 'time', step: 4 },
  { key: 'durationDays', label: 'Durée', kind: 'number', step: 4, unit: 'jours' },
];

const commonReporting: LingParameterDefinition[] = [
  { key: 'reportingFrequency', label: 'Fréquence', kind: 'choice', step: 5, required: true },
  { key: 'reportingNotes', label: 'Notes de reporting', kind: 'text', step: 5 },
  { key: 'reminders', label: 'Rappel', kind: 'time', step: 5 },
  { key: 'sharedWithEmails', label: 'Partage', kind: 'text', step: 5 },
];

export const lingParameterSchemas: Record<TrackingType, LingParameterDefinition[]> = {
  simple: [
    { key: 'targetValue', label: 'Objectif', kind: 'number', step: 3, required: true },
    { key: 'simpleStartValue', label: 'Valeur de départ', kind: 'number', step: 3 },
    { key: 'valueUnit', label: 'Unité', kind: 'text', step: 3 },
    { key: 'objectiveMode', label: 'Type d’objectif', kind: 'choice', step: 3, options: [{ label: 'Atteindre', value: 'achieve' }, { label: 'Ne pas dépasser', value: 'avoid' }] },
    { key: 'valueDirection', label: 'Direction', kind: 'choice', step: 3, options: [{ label: 'Positive', value: 'positive' }, { label: 'Négative', value: 'negative' }] },
    ...commonPlanning,
    ...commonReporting,
  ],
  execution: [
    { key: 'targetValue', label: 'Occurrences', kind: 'number', step: 3, required: true },
    ...commonPlanning,
    ...commonReporting,
  ],
  valeur_simple: [
    { key: 'targetValue', label: 'Objectif', kind: 'number', step: 3, required: true },
    { key: 'valueUnit', label: 'Unité', kind: 'text', step: 3 },
    { key: 'valueEntryMode', label: 'Mode de saisie', kind: 'choice', step: 3, options: [{ label: 'Réalisée', value: 'realized' }, { label: 'Cumulée + différence', value: 'cumulative_difference' }, { label: 'Cumulée + total', value: 'cumulative_total' }] },
    { key: 'simpleValueMode', label: 'Affichage', kind: 'choice', step: 3, options: [{ label: 'Nombre', value: 'number' }, { label: 'Pourcentage', value: 'percent' }] },
    { key: 'valueMin', label: 'Valeur minimale', kind: 'number', step: 3 },
    { key: 'valueMax', label: 'Valeur maximale', kind: 'number', step: 3 },
    ...commonPlanning,
    ...commonReporting,
  ],
  counter: [
    { key: 'targetValue', label: 'Objectif', kind: 'number', step: 3, required: true },
    { key: 'simpleStartValue', label: 'Valeur de départ', kind: 'number', step: 3 },
    { key: 'valueUnit', label: 'Unité', kind: 'text', step: 3 },
    ...commonPlanning,
    ...commonReporting,
  ],
  chronometer: [
    { key: 'targetValue', label: 'Durée cible', kind: 'number', step: 3, required: true, unit: 'secondes' },
    ...commonPlanning,
    ...commonReporting,
  ],
  chronocompta: [
    { key: 'targetValue', label: 'Objectif', kind: 'number', step: 3, required: true },
    { key: 'chronocomptaMinutes', label: 'Minutes par palier', kind: 'number', step: 3 },
    { key: 'chronocomptaStartHours', label: 'Décalage de départ', kind: 'number', step: 3, unit: 'heures' },
    { key: 'chronocomptaTargetMode', label: 'Calcul de la cible', kind: 'choice', step: 3, options: [{ label: 'Automatique', value: 'auto' }, { label: 'Manuel', value: 'manual' }] },
    ...commonPlanning,
    ...commonReporting,
  ],
  pointage: [
    { key: 'targetValue', label: 'Points', kind: 'number', step: 3, required: true },
    { key: 'pointageMode', label: 'Mode', kind: 'choice', step: 3, options: [{ label: 'Nombre', value: 'count' }, { label: 'Pourcentage', value: 'percent' }] },
    ...commonPlanning,
    ...commonReporting,
  ],
  list_calculated: [
    { key: 'targetValue', label: 'Budget / objectif', kind: 'number', step: 3, required: true },
    { key: 'listType', label: 'Type de liste', kind: 'choice', step: 3, options: [{ label: 'Une liste', value: 'single' }, { label: 'Plusieurs listes', value: 'multiple' }] },
    { key: 'listItems', label: 'Éléments', kind: 'list', step: 3 },
    ...commonPlanning,
    ...commonReporting,
  ],
  counting_list: [
    { key: 'targetValue', label: 'Objectif de lignes', kind: 'number', step: 3 },
    { key: 'valueUnit', label: 'Unité', kind: 'text', step: 3 },
    ...commonPlanning,
    ...commonReporting,
  ],
  pointage_calculation: [
    { key: 'targetValue', label: 'Objectif', kind: 'number', step: 3, required: true },
    { key: 'pointageTarget', label: 'Points par element', kind: 'number', step: 3 },
    { key: 'pointageItems', label: 'Points valorisés', kind: 'list', step: 3 },
    ...commonPlanning,
    ...commonReporting,
  ],
  evolution: [
    { key: 'targetValue', label: 'Objectif', kind: 'number', step: 3 },
    { key: 'evolutionSteps', label: 'Étapes', kind: 'list', step: 3 },
    ...commonPlanning,
    ...commonReporting,
  ],
  rechute: [
    { key: 'startDate', label: 'Date de départ', kind: 'date', step: 3, required: true },
    ...commonPlanning,
    ...commonReporting,
  ],
  program: [...commonPlanning, ...commonReporting],
  combination: [...commonPlanning, ...commonReporting],
};

export function getLingParameterSchema(type: TrackingType) {
  return lingParameterSchemas[type] ?? lingParameterSchemas.simple;
}

export function getRequiredParameters(type: TrackingType) {
  return getLingParameterSchema(type).filter((parameter) => parameter.required);
}

export function isParameterFilled(value: unknown): boolean {
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === 'number') return Number.isFinite(value) && value > 0;
  return String(value ?? '').trim().length > 0;
}

export function getMissingRequiredParameters(
  type: TrackingType,
  values: Record<string, unknown>,
): LingParameterDefinition[] {
  return getRequiredParameters(type).filter((parameter) => {
    const value = values[parameter.key];
    if (parameter.key === 'targetValue') {
      return !(Number(value) > 0);
    }
    return !isParameterFilled(value);
  });
}
