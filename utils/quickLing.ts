import { addDays, todayKey } from '@/utils/date';
import { createEmptyTaskForm, type TaskFormValues } from '@/utils/types';

export type QuickLingType = 'counter' | 'chronometer' | 'interval' | 'chronocompta';

export const QUICK_LING_TYPES: { id: QuickLingType; label: string; hint: string }[] = [
  { id: 'counter', label: 'Compteur', hint: 'Compter avec un grand bouton' },
  { id: 'chronometer', label: 'Chrono', hint: 'Mesurer un temps' },
  { id: 'interval', label: 'Tracking Time', hint: 'Enregistrer un début puis une fin' },
  { id: 'chronocompta', label: 'Nb Chrono', hint: 'Compter au déclenchement' },
];

/** Formulaire minimal : des valeurs simples, modifiables ensuite dans les paramètres du Ling. */
export function quickLingForm(title: string, type: QuickLingType, today = todayKey()): TaskFormValues {
  const base = createEmptyTaskForm();
  return {
    ...base,
    title: title.trim(),
    startDate: today,
    endDate: addDays(today, 365),
    reportingFrequency: 'daily',
    reportingFrequencyPreset: 'custom',
    status: 'in_progress',
    targetValue: type === 'chronometer' ? '1800' : type === 'interval' ? '1' : '100',
    trackingType: type === 'interval' ? 'simple' : type,
    ...(type === 'interval' ? { intervalMode: 'time' } : {}),
  } as TaskFormValues;
}
