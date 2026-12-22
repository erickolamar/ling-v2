import { parseRuleText, ruleFrequency, ruleLabel } from '@/utils/frequencyRules';
import { saveEngagementPlanVersion } from '@/services/engagementPlanService';
import { saveTask, updateTaskFields, updateTaskScheduleRules } from '@/services/tasksService';
import { describeRule, type ScheduleRule } from '@/utils/scheduleRules';
import { createPlanConfigFromTask, isEngagementPlanPilotType } from '@/utils/engagementPlanModel';
import type { DisciplineLevel } from '@/utils/engagementPlan';
import { addDays, dateKeyToDate, formatHumanDate, todayKey } from '@/utils/date';
import type { SmartParse } from '@/utils/smartInput';
import {
  computeChronocomptaTargetCount,
  countPlannedOccurrences,
  createEmptyTaskForm,
  getTrackingTypeLabel,
  type Task,
  type TaskFormValues,
  type TrackingType,
} from '@/utils/types';

/**
 * « Mon engagement » : brouillon de Ling construit à partir d'une phrase.
 * Règle : on ne termine pas un formulaire pour commencer un suivi. Tout a une valeur par défaut
 * raisonnable, seule une information réellement indispensable bloque « Créer et commencer ».
 */
export type Origin = 'understood' | 'default' | 'edited';
export type Weekday = 'lun' | 'mar' | 'mer' | 'jeu' | 'ven' | 'sam' | 'dim';
export const WEEKDAYS: { id: Weekday; short: string; label: string }[] = [
  { id: 'lun', short: 'L', label: 'Lundi' }, { id: 'mar', short: 'M', label: 'Mardi' }, { id: 'mer', short: 'M', label: 'Mercredi' },
  { id: 'jeu', short: 'J', label: 'Jeudi' }, { id: 'ven', short: 'V', label: 'Vendredi' }, { id: 'sam', short: 'S', label: 'Samedi' },
  { id: 'dim', short: 'D', label: 'Dimanche' },
];
export type Rhythm = 'daily' | 'weekdays' | 'weekly' | 'monthly' | 'rule';

export type EngagementDraft = {
  title: string;
  type: TrackingType;
  /** Valeur de l'objectif : par occurrence (valeur, comptage), minutes par occurrence (chrono),
   *  heures (Nb Chrono), objectif final (Tracking Time), budget (liste). */
  value?: number;
  unit?: string;
  startValue: number;
  objectiveMode: 'achieve' | 'avoid';
  stepMinutes?: number;
  startHours: number;
  chronoAuto: boolean;
  rhythm: Rhythm;
  weekdays: Weekday[];
  /** Fréquence avancée (rhythm = 'rule'), ex. « nth:1:dim » = premier dimanche du mois. */
  rule?: string;
  time?: string;
  sessions: number;
  /** Heures choisies (« à 6h, 12h et 18h ») ; sinon les séances sont réparties dans la journée. */
  times?: string[];
  toleranceMin?: number;
  startDate: string;
  durationDays: number;
  origins: { value: Origin; frequency: Origin; duration: Origin };
  /** « Aller plus loin » : enregistré dans le plan d'engagement de la Ling. */
  more: MoreSettings;
  /** « Adapter mon programme » : pauses (exclusions) et exceptions de valeur, créées avec la Ling. */
  adapt: ScheduleRule[];
  /** Rattrapage du rythme : true = cumul, false = jour indépendant, absent = non précisé. */
  rhythmCarry?: boolean;
};

export type MoreSettings = {
  level: DisciplineLevel;
  reportingEnabled: boolean;
  reportingCadence: 'per_occurrence' | 'weekly' | 'monthly';
  reportingRequired: boolean;
  supervisionEnabled: boolean;
  remindersEnabled: boolean;
  importance: number;
  urgency: number;
};

export const DEFAULT_MORE: MoreSettings = {
  level: 'vigilant', reportingEnabled: false, reportingCadence: 'weekly', reportingRequired: false,
  supervisionEnabled: false, remindersEnabled: false, importance: 3, urgency: 3,
};

/** Le plan d'engagement n'existe que pour certains types ; « Aller plus loin » ne s'y propose que là. */
export const supportsMore = (type: TrackingType) => isEngagementPlanPilotType(type);
export const moreTouched = (m: MoreSettings) => (Object.keys(DEFAULT_MORE) as (keyof MoreSettings)[]).some((k) => m[k] !== DEFAULT_MORE[k]);

/** Types proposables dans « Mon objectif » (le Programme a sa propre fenêtre). */
export const ENGAGEMENT_TYPES: { id: TrackingType; label: string }[] = [
  { id: 'execution', label: 'Fait / pas fait' },
  { id: 'valeur_simple', label: 'Valeur' },
  { id: 'counter', label: 'Comptage' },
  { id: 'chronometer', label: 'Chrono' },
  { id: 'chronocompta', label: 'Nb Chrono' },
  { id: 'simple', label: 'Tracking Time' },
  { id: 'list_calculated', label: 'Liste calculée' },
  { id: 'rechute', label: 'Rechute' },
];

const DAY = 24 * 60 * 60 * 1000;
export const round2 = (n: number) => Math.round(n * 100) / 100;
export const fmtNum = (n: number | undefined) => (n === undefined || !Number.isFinite(n) ? '' : String(round2(n)).replace('.', ','));
export const parseNum = (text: string) => {
  const n = Number(text.replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : undefined;
};

/** Types gérés par d'autres parcours (plan de médicaments, groupes). */
export function isSpecialFlow(parse: SmartParse) {
  return parse.type === 'medication_plan' || parse.type === 'group';
}

export const endDateOf = (startDate: string, durationDays: number) => addDays(startDate, Math.max(1, durationDays) - 1);
export const durationBetween = (startDate: string, endDate: string) =>
  Math.max(1, Math.floor((dateKeyToDate(endDate).getTime() - dateKeyToDate(startDate).getTime()) / DAY) + 1);

export function frequencyString(d: Pick<EngagementDraft, 'rhythm' | 'weekdays' | 'rule'>) {
  if (d.rhythm === 'rule' && d.rule) return ruleFrequency(d.rule);
  if (d.rhythm === 'weekdays') return d.weekdays.length ? `weekdays:${d.weekdays.join(',')}` : 'daily';
  return d.rhythm;
}
export function rhythmLabel(d: Pick<EngagementDraft, 'rhythm' | 'weekdays' | 'rule'>) {
  if (d.rhythm === 'rule' && d.rule) return ruleLabel(d.rule);
  if (d.rhythm === 'daily') return 'Chaque jour';
  if (d.rhythm === 'weekly') return 'Chaque semaine';
  if (d.rhythm === 'monthly') return 'Chaque mois';
  if (d.weekdays.length === 7) return 'Chaque jour';
  return d.weekdays.map((id) => WEEKDAYS.find((w) => w.id === id)?.label.slice(0, 3)).join(', ') || 'Chaque jour';
}

/** Nombre d'occurrences prévues sur la période, selon rythme. */
export function occurrencesIn(d: Pick<EngagementDraft, 'rhythm' | 'weekdays' | 'rule' | 'startDate' | 'durationDays'>) {
  return Math.max(1, countPlannedOccurrences(d.startDate, endDateOf(d.startDate, d.durationDays), frequencyString(d)));
}

/** Durée minimale (en jours) pour obtenir `count` occurrences. */
export function durationForOccurrences(d: Pick<EngagementDraft, 'rhythm' | 'weekdays' | 'rule' | 'startDate'>, count: number) {
  const target = Math.max(1, Math.round(count));
  let days = 1;
  while (days < 3650 && countPlannedOccurrences(d.startDate, endDateOf(d.startDate, days), frequencyString(d)) < target) days += 1;
  return days;
}

/** Choix d'un type : valeurs de départ raisonnables, sans rien inventer pour « Fait / pas fait ». */
export function withType(d: EngagementDraft, type: TrackingType): EngagementDraft {
  const next: EngagementDraft = { ...d, type };
  if (type === 'execution' || type === 'rechute') next.value = undefined;
  else if (type === 'chronometer') next.value = d.type === 'chronometer' ? d.value : 30;
  else if (type === 'chronocompta') { next.value = d.type === 'chronocompta' ? d.value : 12; next.stepMinutes = d.stepMinutes || 12; }
  else if (type === 'list_calculated') next.value = d.type === 'list_calculated' ? d.value : undefined;
  else if (d.value === undefined || d.type === 'chronometer' || d.type === 'chronocompta' || d.type === 'list_calculated') next.value = 1;
  return next;
}

export function draftFromParse(parse: SmartParse): EngagementDraft {
  const freqText = (parse.frequency ?? '').toLowerCase();
  const rule = parseRuleText(parse.raw || '');
  const order: Weekday[] = ['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam'];
  const weekdays: Weekday[] = rule ? [] : WEEKDAYS.map((day) => day.id).filter((id) => (parse.weekdays ?? []).includes(order.indexOf(id)));
  const rhythm: Rhythm = rule ? 'rule' : weekdays.length && weekdays.length < 7 ? 'weekdays' : /semaine/.test(freqText) ? 'weekly' : /mois/.test(freqText) ? 'monthly' : 'daily';
  let type = (parse.type ?? 'valeur_simple') as TrackingType;
  const hasValue = typeof parse.value === 'number' && parse.value > 0;
  // Sans quantité comprise : « fait / pas fait », jamais de quantité inventée.
  if ((type === 'valeur_simple' || type === 'counter') && !hasValue) type = 'execution';
  // Pas de quantité à suivre pour un programme ou une rechute : « 12 » désigne alors des jours.
  const hasQuantity = hasValue && type !== 'program' && type !== 'rechute';
  const plain = (parse.raw || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const startDate = /\bdemain\b/.test(plain) ? addDays(todayKey(), 1) : todayKey();
  const durationDays = parse.durationDays && parse.durationDays > 0 ? parse.durationDays : 30;
  let value = hasQuantity ? parse.value : undefined;
  let unit = parse.unit;
  // Chrono : l'objectif se compte en minutes par occurrence (« 2 heures » = 120 min) ; Nb Chrono : en heures.
  if (value && type === 'chronometer' && unit === 'heures') { value = value * 60; unit = 'minutes'; }
  if (value && type === 'chronocompta' && unit === 'minutes') { value = round2(value / 60); unit = 'heures'; }
  // « Lire 300 pages pendant 30 jours » (sans rythme) : 300 est le total, pas la part de chaque jour.
  if (value && (type === 'valeur_simple' || type === 'counter') && !parse.frequency && parse.durationDays) {
    value = round2(value / occurrencesIn({ rhythm, weekdays, rule, startDate, durationDays }));
  }
  return {
    title: (parse.draftTitle || parse.raw || 'Nouvelle Ling').trim(),
    type,
    value,
    unit,
    startValue: 0,
    objectiveMode: 'achieve',
    stepMinutes: parse.stepMinutes,
    startHours: 0,
    chronoAuto: true,
    rhythm,
    weekdays: rhythm === 'weekdays' ? weekdays : [],
    rule,
    time: parse.time,
    sessions: parse.times?.length || parse.sessions || 1,
    ...(parse.times?.length ? { times: parse.times } : parse.toleranceMin !== undefined && parse.time ? { times: [parse.time] } : {}),
    ...(parse.toleranceMin !== undefined ? { toleranceMin: parse.toleranceMin } : {}),
    startDate,
    durationDays,
    more: { ...DEFAULT_MORE },
    adapt: [],
    origins: {
      value: hasQuantity ? 'understood' : 'default',
      frequency: parse.frequency || rule || weekdays.length ? 'understood' : 'default',
      duration: parse.durationDays ? 'understood' : 'default',
    },
  };
}

export function periodLabel(d: Pick<EngagementDraft, 'startDate' | 'durationDays'>) {
  const end = endDateOf(d.startDate, d.durationDays);
  const from = d.startDate === todayKey() ? 'Aujourd’hui' : d.startDate === addDays(todayKey(), 1) ? 'Demain' : formatHumanDate(d.startDate);
  return `${from} → ${formatHumanDate(end)} (${d.durationDays} jour${d.durationDays > 1 ? 's' : ''})`;
}

/** Informations réellement indispensables qui manquent (vide = prêt). */
export function missingFor(d: EngagementDraft): string[] {
  const missing: string[] = [];
  const has = d.value !== undefined && d.value > 0;
  if (!d.title.trim()) missing.push('le nom');
  if (['valeur_simple', 'counter', 'simple'].includes(d.type) && !has) missing.push('l’objectif');
  if (d.type === 'list_calculated' && !has) missing.push('le budget');
  if (d.type === 'chronocompta' && !has) missing.push('l’objectif en heures');
  if (d.type === 'chronometer' && !has) missing.push('la durée visée');
  if (d.type === 'pointage') missing.push('les points à suivre');
  return missing;
}

/** Types dont le paramétrage complet passe par une fenêtre dédiée. */
export const SPECIFIC_WINDOW: Partial<Record<TrackingType, { pathname: string }>> = {
  program: { pathname: '/ProgramCreateScreen' },
};

/** Total de l'objectif sur la période, pour les types où la valeur est « par occurrence ». */
export function totalOf(d: EngagementDraft) {
  return round2((d.value ?? 0) * occurrencesIn(d));
}

/** Paliers d'un Nb Chrono (objectif en heures ÷ minutes par palier). */
export function paliersOf(d: EngagementDraft) {
  return computeChronocomptaTargetCount(d.value ?? 0, d.startHours, d.stepMinutes || 12);
}

function spreadTimes(count: number, first = '07:00', last = '20:00') {
  const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const a = toMin(first); const b = toMin(last);
  return Array.from({ length: count }, (_, i) => {
    const m = Math.round(a + ((b - a) * i) / Math.max(1, count - 1));
    return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  });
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
    reportingFrequencyPreset: d.rhythm === 'weekdays' || d.rhythm === 'rule' ? 'custom' : d.rhythm,
    reportingFrequency: frequencyString(d),
    status: 'in_progress',
    valueUnit: d.unit || (d.type === 'list_calculated' ? 'FCFA' : base.valueUnit),
    simpleValueMode: 'number',
    objectiveMode: d.objectiveMode,
    simpleStartValue: String(d.startValue || 0),
  };
  if (d.time) form.executionTime = d.time;
  const v = d.value ?? 0;
  if (d.type === 'execution') {
    const times = d.times?.length ? d.times : d.sessions > 1 ? spreadTimes(d.sessions) : [];
    form.targetValue = String(occurrencesIn(d) * Math.max(1, times.length));
    if (times.length) {
      form.executionPreciseTimeEnabled = true;
      form.executionTimes = times.join(', ');
      form.entryType = 'programmee';
      form.pointageTarget = String(times.length);
    }
    if (d.toleranceMin !== undefined) form.timeToleranceMin = d.toleranceMin;
  } else if (d.type === 'chronometer') form.targetValue = String(Math.round(v * 60) || 1800);
  else if (d.type === 'chronocompta') {
    form.targetValue = String(v || 1);
    form.chronocomptaMinutes = String(d.stepMinutes || 12);
    form.chronocomptaStartHours = String(d.startHours || 0);
    form.chronocomptaTargetMode = d.chronoAuto ? 'auto' : 'manual';
    // Mode manuel : le nombre de paliers part de l'objectif en heures (sinon il restait à 1 par défaut).
    form.pointageTarget = String(computeChronocomptaTargetCount(v || 1, d.startHours || 0, d.stepMinutes || 12) || 1);
  } else if (d.type === 'list_calculated') {
    form.targetValue = String(v || 1);
    form.listeReference = /budget/i.test(d.title) || v > 0 ? 'budget' : 'aucune';
  } else if (d.type === 'rechute') {
    form.targetValue = '1';
    if (d.time) form.startTime = d.time;
  } else if (d.type === 'simple') form.targetValue = String(v || 1);
  else form.targetValue = String(round2(v * occurrencesIn(d)) || 1);
  return form;
}

/** Crée la Ling immédiatement (sans passer par l'assistant en six étapes). */
export async function createEngagement(d: EngagementDraft): Promise<Task> {
  const task = await saveTask(formFromDraft(d));
  if (d.rhythmCarry !== undefined) {
    try { await updateTaskFields(task.id, { rhythmCarry: d.rhythmCarry }); } catch { /* réglable ensuite depuis le tableau de bord */ }
  }
  if (d.adapt.length) {
    try {
      const now = new Date().toISOString();
      await updateTaskScheduleRules(task.id, d.adapt, { at: now, action: 'create', ruleId: d.adapt[0].id, summary: d.adapt.map((r) => describeRule(r, d.unit ?? '')).join(' ; ').slice(0, 300) });
    } catch {
      // La Ling est créée ; les adaptations s'ajoutent depuis son tableau de bord.
    }
  }
  // Réglages « Aller plus loin » : écrits dans le plan d'engagement de la Ling (types pilotes).
  if (moreTouched(d.more) && isEngagementPlanPilotType(task.trackingType)) {
    try {
      const config = createPlanConfigFromTask(task);
      await saveEngagementPlanVersion({
        taskId: task.id,
        reason: 'Création guidée (Aller plus loin)',
        config: {
          ...config,
          disciplineLevel: d.more.level,
          reportingEnabled: d.more.reportingEnabled,
          reportingCadence: d.more.reportingCadence,
          reportingRequired: d.more.reportingEnabled && d.more.reportingRequired,
          supervisionEnabled: d.more.supervisionEnabled,
          remindersEnabled: d.more.remindersEnabled,
          priority: { importance: d.more.importance, urgency: d.more.urgency },
        },
      });
    } catch {
      // La Ling est créée ; les réglages se retrouvent dans son plan d'engagement.
    }
  }
  return task;
}

/** Étiquette du type, seulement quand elle aide : le type générique (valeur simple) reste implicite. */
/** Les adaptations n'ont de sens que pour un suivi chiffré ou fait / pas fait, hors programme et rechute. */
/** Le rythme n'existe que pour les suivis chiffrés ou chronométrés. */
export const supportsRhythm = (type: TrackingType) => type === 'valeur_simple' || type === 'counter' || type === 'chronometer' || type === 'execution';
export const supportsAdapt = (type: TrackingType) => type !== 'program' && type !== 'rechute';

export function typeLabelOf(d: Pick<EngagementDraft, 'type'>): string | null {
  if (d.type === 'valeur_simple') return null;
  return d.type === 'execution' ? 'Fait / pas fait' : getTrackingTypeLabel(d.type);
}
