import type { CountingColumn } from './types';

export type CountingDraft = Record<string, string | boolean>;
export type CountingRow = Record<string, string | number | boolean>;
type StepResult = { issue: string; message: string } | { row: CountingRow } | { step: number };

const isEmpty = (value: string | number | boolean | undefined) => !String(value ?? '').trim();

export function validateCountingStep(columns: CountingColumn[], draft: CountingDraft, step: number): StepResult {
  const column = columns[step];
  if (!column) return { issue: 'Colonne indisponible', message: 'Rouvrez la saisie pour reprendre cette ligne.' };
  const value = draft[column.id];
  if (column.required && isEmpty(value)) return { issue: 'Champ requis', message: 'Renseignez ' + column.label + '.' };
  if (step < columns.length - 1) return { step: step + 1 };
  if (columns.every((item) => isEmpty(draft[item.id]))) {
    return { issue: 'Ligne vide', message: 'Renseignez au moins une information.' };
  }
  const row: CountingRow = {};
  for (const item of columns) {
    const entry = draft[item.id];
    row[item.id] = item.type === 'number' ? Number(entry) || 0 : entry ?? '';
  }
  return { row };
}

