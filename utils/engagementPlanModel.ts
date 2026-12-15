import {
  allocateTargets,
  buildOccurrenceSlots,
  calculateObjectiveFromTargets,
  countDateRange,
  createSimpleOccurrenceTemplates,
  type EngagementNature,
  type EngagementSlot,
  type DisciplineLevel,
  type MeasureMode,
  type TargetRounding,
  type ToleranceMode,
} from '@/utils/engagementPlan';
import { countPlannedOccurrences, type Task, type TrackingType } from '@/utils/types';

export const ENGAGEMENT_PLAN_SCHEMA_VERSION = 1 as const;
export const ENGAGEMENT_PLAN_PILOT_TYPES: readonly TrackingType[] = ['valeur_simple', 'chronocompta', 'execution'];

export type EngagementPlanConfig = {
  schemaVersion: typeof ENGAGEMENT_PLAN_SCHEMA_VERSION;
  nature: EngagementNature;
  measureMode: MeasureMode;
  unit: string;
  rounding: TargetRounding;
  allocationMode: 'objective_to_targets' | 'targets_to_objective';
  objective?: number;
  baseline?: number;
  tolerance?: { mode: ToleranceMode; value: number };
  slots: EngagementSlot[];
  disciplineLevel?: DisciplineLevel;
  reportingEnabled?: boolean;
  reportingCadence?: 'per_occurrence' | 'weekly' | 'monthly';
  reportingRequired?: boolean;
  supervisionEnabled?: boolean;
  remindersEnabled?: boolean;
  priority?: { importance: number; urgency: number };
};

export type StoredEngagementPlan = {
  id: string;
  taskId: string;
  version: number;
  status: 'active' | 'superseded';
  effectiveFrom: string;
  createdAt: string;
  createdBy: string;
  reason?: string;
  config: EngagementPlanConfig;
};

export type PlanOccurrenceView = {
  occurrenceId: string;
  date: string;
  slots: EngagementSlot[];
  target: number;
};

export function isEngagementPlanPilotType(type: TrackingType) {
  return ENGAGEMENT_PLAN_PILOT_TYPES.includes(type);
}

export function planUnitForTask(task: Task) {
  if (task.trackingType === 'chronocompta') return 'minutes';
  if (task.trackingType === 'execution') return 'occurrences';
  return task.valueConfig.valueUnit?.trim() || 'unités';
}

export function planRoundingForTask(task: Task): TargetRounding {
  if (task.trackingType === 'chronocompta' || task.trackingType === 'execution') return 'integer';
  const unit = (task.valueConfig.valueUnit ?? '').toLowerCase();
  return /(fcfa|euro|€|\$|dollar|xaf|xof)/.test(unit) ? 'currency' : 'decimal';
}

export function planObjectiveForTask(task: Task): number | undefined {
  const target = Number(task.targetValue);
  if (!Number.isFinite(target) || target <= 0) return undefined;
  return task.trackingType === 'chronocompta' ? Math.round(target * 60) : target;
}

export function planNatureForTask(task: Task): EngagementNature {
  return task.valueConfig.objectiveMode === 'avoid' ? 'cap' : 'achieve';
}

function taskPeriod(task: Task) {
  const start = task.startDate || new Date().toISOString().slice(0, 10);
  let end = task.endDate || start;
  if (end < start) end = start;
  try {
    const days = countDateRange(start, end);
    return { start, end, days };
  } catch {
    return { start, end: start, days: 1 };
  }
}

function taskExecutionTimes(task: Task) {
  const explicit = (task.valueConfig.executionTimes ?? []).map((time) => String(time).trim()).filter(Boolean);
  if (explicit.length) return explicit;
  if (task.trackingType === 'execution') return [task.executionTime || '08:00'];
  return [];
}

function buildDefaultConfig(task: Task): EngagementPlanConfig {
  const period = taskPeriod(task);
  const rawCount = countPlannedOccurrences(period.start, period.end, task.reporting?.frequency ?? 'once');
  const occurrenceCount = Math.max(1, Math.min(period.days, Math.max(1, rawCount)));
  const times = taskExecutionTimes(task);
  const templates = times.length
    ? createSimpleOccurrenceTemplates({ startDate: period.start, endDate: period.end, occurrenceCount, times })
    : createSimpleOccurrenceTemplates({
        startDate: period.start,
        endDate: period.end,
        occurrenceCount,
        subOccurrenceCount: 1,
      });
  const slots = buildOccurrenceSlots(templates);
  const objective = planObjectiveForTask(task);
  const config: EngagementPlanConfig = {
    schemaVersion: ENGAGEMENT_PLAN_SCHEMA_VERSION,
    nature: planNatureForTask(task),
    measureMode: 'flow',
    unit: planUnitForTask(task),
    rounding: planRoundingForTask(task),
    allocationMode: 'objective_to_targets',
    ...(objective !== undefined ? { objective } : {}),
    disciplineLevel: 'vigilant',
    reportingEnabled: false,
    reportingCadence: 'weekly',
    reportingRequired: false,
    supervisionEnabled: false,
    remindersEnabled: false,
    priority: { importance: 3, urgency: 3 },
    slots,
  };
  return objective !== undefined ? allocatePlan(config, objective) : config;
}

export function createPlanConfigFromTask(task: Task): EngagementPlanConfig {
  return buildDefaultConfig(task);
}

export function clonePlanConfig(config: EngagementPlanConfig): EngagementPlanConfig {
  return {
    ...config,
    ...(config.tolerance ? { tolerance: { ...config.tolerance } } : {}),
    slots: config.slots.map((slot) => ({ ...slot })),
  };
}

export function plannedTotalOf(config: EngagementPlanConfig) {
  return calculateObjectiveFromTargets(config.slots, config.rounding);
}

export function allocatePlan(config: EngagementPlanConfig, objective?: number): EngagementPlanConfig {
  const next = clonePlanConfig(config);
  const nextObjective = objective ?? next.objective;
  if (nextObjective === undefined) return next;
  const allocation = allocateTargets({
    mode: 'objective_to_targets',
    objective: nextObjective,
    slots: next.slots,
    rounding: next.rounding,
  });
  return {
    ...next,
    objective: nextObjective,
    allocationMode: 'objective_to_targets',
    slots: allocation.slots,
  };
}

export function adaptObjectiveToTargets(config: EngagementPlanConfig): EngagementPlanConfig {
  const next = clonePlanConfig(config);
  const plannedTotal = plannedTotalOf(next);
  return {
    ...next,
    objective: plannedTotal,
    allocationMode: 'targets_to_objective',
  };
}

export function reallocatePlan(config: EngagementPlanConfig): EngagementPlanConfig {
  if (config.objective === undefined) return clonePlanConfig(config);
  return allocatePlan(config, config.objective);
}

export function updatePlanSlotTarget(
  config: EngagementPlanConfig,
  slotId: string,
  target: number,
  lock = false,
): EngagementPlanConfig {
  const next = clonePlanConfig(config);
  const nextTarget = Number.isFinite(target) ? Math.max(0, target) : 0;
  return {
    ...next,
    allocationMode: 'targets_to_objective',
    slots: next.slots.map((slot) => (slot.id === slotId ? { ...slot, target: nextTarget, locked: lock ? true : slot.locked } : slot)),
  };
}

export function togglePlanSlotLock(config: EngagementPlanConfig, slotId: string): EngagementPlanConfig {
  return {
    ...clonePlanConfig(config),
    slots: config.slots.map((slot) => (slot.id === slotId ? { ...slot, locked: !slot.locked } : slot)),
  };
}

export function rebuildPlanSlotsForTask(
  plan: EngagementPlanConfig,
  task: Task,
  occurrenceCount: number,
  times: readonly string[],
): EngagementPlanConfig {
  const period = taskPeriod(task);
  const safeCount = Math.max(1, Math.min(period.days, Math.max(1, Math.floor(occurrenceCount))));
  const safeTimes = times.map((time) => time.trim()).filter(Boolean);
  const templates = safeTimes.length
    ? createSimpleOccurrenceTemplates({ startDate: period.start, endDate: period.end, occurrenceCount: safeCount, times: safeTimes })
    : createSimpleOccurrenceTemplates({
        startDate: period.start,
        endDate: period.end,
        occurrenceCount: safeCount,
        subOccurrenceCount: 1,
      });
  const slots = buildOccurrenceSlots(templates);
  const next: EngagementPlanConfig = {
    ...clonePlanConfig(plan),
    slots,
    allocationMode: 'objective_to_targets',
  };
  return next.objective !== undefined ? allocatePlan(next, next.objective) : next;
}

export function planOccurrences(config: EngagementPlanConfig): PlanOccurrenceView[] {
  const groups = new Map<string, EngagementSlot[]>();
  for (const slot of config.slots) {
    const list = groups.get(slot.occurrenceId) ?? [];
    list.push(slot);
    groups.set(slot.occurrenceId, list);
  }
  return Array.from(groups.entries()).map(([occurrenceId, slots]) => ({
    occurrenceId,
    date: slots[0]?.date ?? '',
    slots,
    target: slots.filter((slot) => !slot.excluded).reduce((total, slot) => total + slot.target, 0),
  }));
}

export function planCoverage(config: EngagementPlanConfig) {
  const plannedTotal = plannedTotalOf(config);
  const objective = config.objective;
  return {
    objective,
    plannedTotal,
    coverage: objective !== undefined && objective > 0 ? plannedTotal / objective : null,
    planningGap: objective !== undefined ? plannedTotal - objective : null,
  };
}

export function planOccurrenceCount(config: EngagementPlanConfig) {
  return new Set(config.slots.map((slot) => slot.occurrenceId)).size;
}

export function planSubOccurrenceCount(config: EngagementPlanConfig) {
  return config.slots.length;
}
