import { saveTask } from '@/services/tasksService';
import { addDays, dateKeyToDate, formatHumanDate, todayKey } from '@/utils/date';
import type { SmartParse } from '@/utils/smartInput';
import { createEmptyTaskForm, getTrackingTypeLabel, type Task, type TaskFormValues, type TrackingType } from '@/utils/types';

/**
 * « Mon engagement » : brouillon de Ling construit à partir d'une phrase.
 * Règle : on ne termine pas un formulaire pour commencer un suivi. Tout a une valeur par défaut
 * raisonnable, seule une information réellement indispensable bloque « Créer et commencer ».
 */
export type Origin = 'understood' | 'default' | 'edited';

export type EngagementDraft = {
  title: string;
  type: TrackingType;
  value?: number;
  unit?: string;
  stepMinutes?: number;
  frequency: 'daily' | 'weekly' | 'monthly';
  frequencyLabel: string;
  startDate: string;
  durationDays: number;
  origins: { value: Origin; frequency: Origin; duration: Origin };
};

const FREQ_LABEL = { daily: 'Chaque jour', weekly: 'Chaque semaine', monthly: 'Chaque mois' } as const;
const DAY = 24 * 60 * 60 * 1000;

/** Types gérés par d'autres parcours (plan de médicaments, groupes). */
export function isSpecialFlow(parse: SmartParse) {
  return parse.type === 'medication_plan' || parse.type === 'group';
}

export function draftFromParse(parse: SmartParse): EngagementDraft {
  const freqText = (parse.frequency ?? '').toLowerCase();
  const frequency: EngagementDraft['frequency'] = /semaine/.test(freqText) ? 'weekly' : /mois/.test(freqText) ? 'monthly' : 'daily';
  let type = (parse.type ?? 'valeur_simple') as TrackingType;
  const hasValue = typeof parse.value === 'number' && parse.value > 0;
  // Sans quantité comprise : « fait / pas fait », jamais de quantité inventée.
  if ((type === 'valeur_simple' || type === 'counter') && !hasValue) type = 'execution';
  // Pas de quantité à suivre pour un programme ou une rechute : « 12 » désigne alors des jours.
  const hasQuantity = hasValue && type !== 'program' && type !== 'rechute';
  const plain = (parse.raw || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const startDate = /\bdemain\b/.test(plain) ? addDays(todayKey(), 1) : todayKey();
  return {
    title: (parse.draftTitle || parse.raw || 'Nouvelle Ling').trim(),
    type,
    value: hasQuantity ? parse.value : undefined,
    unit: parse.unit,
    stepMinutes: parse.stepMinutes,
    frequency,
    frequencyLabel: FREQ_LABEL[frequency],
    startDate,
    durationDays: parse.durationDays && parse.durationDays > 0 ? parse.durationDays : 30,
    origins: {
      value: hasQuantity ? 'understood' : 'default',
      frequency: parse.frequency ? 'understood' : 'default',
      duration: parse.durationDays ? 'understood' : 'default',
    },
  };
}

export const endDateOf = (startDate: string, durationDays: number) => addDays(startDate, Math.max(1, durationDays) - 1);
export const durationBetween = (startDate: string, endDate: string) =>
  Math.max(1, Math.floor((dateKeyToDate(endDate).getTime() - dateKeyToDate(startDate).getTime()) / DAY) + 1);

export function periodLabel(d: Pick<EngagementDraft, 'startDate' | 'durationDays'>) {
  const end = endDateOf(d.startDate, d.durationDays);
  const from = d.startDate === todayKey() ? 'Aujourd’hui' : d.startDate === addDays(todayKey(), 1) ? 'Demain' : formatHumanDate(d.startDate);
  return `${from} → ${formatHumanDate(end)} (${d.durationDays} jour${d.durationDays > 1 ? 's' : ''})`;
}

/** Informations réellement indispensables qui manquent (vide = prêt). */
export function missingFor(d: EngagementDraft): string[] {
  const missing: string[] = [];
  if (!d.title.trim()) missing.push('le nom');
  if (d.type === 'list_calculated' && !(d.value && d.value > 0)) missing.push('le budget');
  if (d.type === 'chronocompta' && !(d.value && d.value > 0)) missing.push('l’objectif en heures');
  if (d.type === 'chronometer' && !(d.value && d.value > 0)) missing.push('la durée visée');
  if (d.type === 'pointage') missing.push('les points à suivre');
  return missing;
}

/** Types dont le paramétrage complet passe par une fenêtre dédiée. */
export const SPECIFIC_WINDOW: Partial<Record<TrackingType, { pathname: string }>> = {
  program: { pathname: '/ProgramCreateScreen' },
};

export function occurrencesIn(d: Pick<EngagementDraft, 'frequency' | 'durationDays'>) {
  if (d.frequency === 'weekly') return Math.max(1, Math.ceil(d.durationDays / 7));
  if (d.frequency === 'monthly') return Math.max(1, Math.ceil(d.durationDays / 30));
  return d.durationDays;
}

export function formFromDraft(d: EngagementDraft): TaskFormValues {
  const base = createEmptyTaskForm();
  const endDate = endDateOf(d.startDate, d.durationDays);
  const form: TaskFormValues = {
    ...base,
    title: d.title.trim(),
    description: d.title.trim(),
    trackingType: d.type,
    startDate: d.startDate,
    endDate,
    durationDays: String(d.durationDays),
    reportingFrequencyPreset: d.frequency,
    reportingFrequency: d.frequency,
    status: 'in_progress',
    valueUnit: d.unit || (d.type === 'list_calculated' ? 'FCFA' : base.valueUnit),
    simpleValueMode: 'number',
  };
  const v = d.value ?? 0;
  if (d.type === 'execution') form.targetValue = String(occurrencesIn(d));
  else if (d.type === 'chronometer') form.targetValue = String((d.unit === 'heures' ? v * 3600 : v * 60) || 1800);
  else if (d.type === 'chronocompta') {
    form.targetValue = String(v || 1);
    form.chronocomptaMinutes = String(d.stepMinutes || 12);
  } else if (d.type === 'list_calculated') {
    form.targetValue = String(v || 1);
    form.listeReference = /budget/i.test(d.title) ? 'budget' : 'aucune';
  } else if (d.type === 'rechute') form.targetValue = '1';
  else form.targetValue = String(v || 1);
  return form;
}

/** Crée la Ling immédiatement (sans passer par l'assistant en six étapes). */
export async function createEngagement(d: EngagementDraft): Promise<Task> {
  return saveTask(formFromDraft(d));
}

/** Étiquette du type, seulement quand elle aide : le type générique (valeur simple) reste implicite. */
export function typeLabelOf(d: Pick<EngagementDraft, 'type'>): string | null {
  if (d.type === 'valeur_simple') return null;
  return d.type === 'execution' ? 'Fait / pas fait' : getTrackingTypeLabel(d.type);
}
