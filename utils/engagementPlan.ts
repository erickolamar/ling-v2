/**
 * Moteur pur du plan d'engagement V3.
 *
 * Ce fichier ne dépend ni de React, ni de Firebase. Il porte les calculs
 * objectif ↔ cibles, la couverture, les natures d'objectif et le barème
 * disciplinaire. Les écrans et les adaptateurs de stockage s'appuient sur
 * ces fonctions : une règle calculée ici ne doit pas être réimplémentée
 * différemment dans un écran.
 */

export type EngagementNature = 'achieve' | 'cap' | 'maintain' | 'reduce';
export type MeasureMode = 'flow' | 'level';
export type AllocationMode = 'objective_to_targets' | 'targets_to_objective';
export type TargetRounding = 'minutes' | 'integer' | 'currency' | 'decimal';
export type ToleranceMode = 'absolute' | 'percent';
export type DisciplineLevel = 'libre' | 'vigilant' | 'rigoureux';
export type DisciplineMode = 'due' | 'progressive';
export type DisciplineSlotStatus = 'on_time' | 'late' | 'off_window' | 'missed' | 'excluded';

export type EngagementSlot = {
  id: string;
  occurrenceId: string;
  date?: string;
  time?: string;
  target: number;
  locked?: boolean;
  excluded?: boolean;
};

export type OccurrenceSlotTemplate = {
  id: string;
  date: string;
  /** Heures d'exécution du jour, par exemple ['12:00', '18:00']. */
  times?: readonly string[];
  /** Utilisé si `times` n'est pas fourni. */
  subOccurrenceCount?: number;
};

export type AllocationInput = {
  mode: AllocationMode;
  objective?: number;
  slots: readonly EngagementSlot[];
  rounding?: TargetRounding;
};

export type AllocationResult = {
  mode: AllocationMode;
  objective: number;
  plannedTotal: number;
  lockedTotal: number;
  residual: number;
  slots: EngagementSlot[];
  occurrenceTargets: Record<string, number>;
  activeSlotCount: number;
  freeSlotCount: number;
};

export type EngagementStatus =
  | 'undefined'
  | 'invalid'
  | 'not_started'
  | 'in_progress'
  | 'achieved'
  | 'within'
  | 'at_limit'
  | 'over'
  | 'maintained'
  | 'partial'
  | 'not_maintained'
  | 'not_applicable'
  | 'aggravated';

export type EngagementMetrics = {
  nature: EngagementNature;
  status: EngagementStatus;
  objective: number | null;
  plannedTotal: number | null;
  realized: number;
  validated: number | null;
  coverage: number | null;
  planningGap: number | null;
  executionGap: number | null;
  progress: number | null;
  remaining: number | null;
  overage: number | null;
  margin: number | null;
  overrun: number | null;
  consumption: number | null;
  respect: boolean | null;
  maintenanceRate: number | null;
  deviationAverage: number | null;
  shortfall: number | null;
  excess: number | null;
  baseline: number | null;
  expectedReduction: number | null;
  achievedReduction: number | null;
  remainingReduction: number | null;
  extraReduction: number | null;
  warnings: string[];
};

export type MaintainPoint = {
  id: string;
  target: number;
  realized: number;
  excluded?: boolean;
};

export type EngagementMetricsInput = {
  nature: EngagementNature;
  objective?: number;
  plannedTotal?: number;
  realized?: number;
  validated?: number;
  baseline?: number;
  measureMode?: MeasureMode;
  tolerance?: { mode: ToleranceMode; value: number };
  points?: readonly MaintainPoint[];
};

export type DisciplineSlot = {
  id: string;
  target: number;
  realized: number;
  expected?: number;
  status: DisciplineSlotStatus;
};

export type DisciplineInput = {
  slots: readonly DisciplineSlot[];
  mode: DisciplineMode;
  level: DisciplineLevel;
  resultScore?: number;
};

export type DisciplineResult = {
  applicable: boolean;
  expectedSlots: number;
  punctuality: number | null;
  regularity: number | null;
  rhythm: number | null;
  discipline: number | null;
  adjustedResultScore: number | null;
  alerts: string[];
};

function assertFiniteNonNegative(value: number, label: string) {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${label} doit être un nombre positif ou nul.`);
  }
}

function roundTo(value: number, digits: number) {
  const factor = 10 ** digits;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

function roundingScale(rounding: TargetRounding) {
  return rounding === 'minutes' || rounding === 'integer' ? 1 : 100;
}

function splitAmount(amount: number, count: number, rounding: TargetRounding) {
  const scale = roundingScale(rounding);
  const units = Math.round(amount * scale);
  const base = Math.floor(units / count);
  const remainder = units - base * count;
  return Array.from({ length: count }, (_, index) => (base + (index < remainder ? 1 : 0)) / scale);
}

function sumActiveTargets(slots: readonly EngagementSlot[], rounding: TargetRounding) {
  const scale = roundingScale(rounding);
  const sum = slots.filter((slot) => !slot.excluded).reduce((total, slot) => total + slot.target, 0);
  return Math.round(sum * scale) / scale;
}

function groupOccurrenceTargets(slots: readonly EngagementSlot[], rounding: TargetRounding) {
  const scale = roundingScale(rounding);
  return slots.reduce<Record<string, number>>((result, slot) => {
    if (slot.excluded) return result;
    result[slot.occurrenceId] = Math.round(((result[slot.occurrenceId] ?? 0) + slot.target) * scale) / scale;
    return result;
  }, {});
}

/**
 * Répartit un objectif sur des créneaux libres, ou calcule l'objectif à partir
 * des cibles déjà saisies. Les cellules verrouillées ne sont jamais modifiées.
 *
 * En mode `objective_to_targets`, si les cellules verrouillées dépassent déjà
 * l'objectif, les cellules libres reçoivent 0 et `residual` devient négatif :
 * l'appelant doit afficher ce dépassement, pas le masquer.
 */
export function allocateTargets(input: AllocationInput): AllocationResult {
  const rounding = input.rounding ?? 'decimal';
  const cloned = input.slots.map((slot) => ({ ...slot }));
  const active = cloned.filter((slot) => !slot.excluded);
  const free = active.filter((slot) => !slot.locked);
  const lockedTotal = Math.round(
    active.filter((slot) => slot.locked).reduce((total, slot) => total + slot.target, 0) * roundingScale(rounding),
  ) / roundingScale(rounding);

  if (input.mode === 'targets_to_objective') {
    const plannedTotal = sumActiveTargets(cloned, rounding);
    return {
      mode: input.mode,
      objective: plannedTotal,
      plannedTotal,
      lockedTotal,
      residual: 0,
      slots: cloned,
      occurrenceTargets: groupOccurrenceTargets(cloned, rounding),
      activeSlotCount: active.length,
      freeSlotCount: free.length,
    };
  }

  if (input.objective === undefined) {
    throw new Error('Une cible globale est nécessaire pour répartir un objectif.');
  }
  assertFiniteNonNegative(input.objective, 'La cible globale');
  if (!free.length) {
    const plannedTotal = sumActiveTargets(cloned, rounding);
    return {
      mode: input.mode,
      objective: input.objective,
      plannedTotal,
      lockedTotal,
      residual: roundTo(input.objective - plannedTotal, 2),
      slots: cloned,
      occurrenceTargets: groupOccurrenceTargets(cloned, rounding),
      activeSlotCount: active.length,
      freeSlotCount: 0,
    };
  }

  const remaining = input.objective - lockedTotal;
  const allocated = splitAmount(Math.max(0, remaining), free.length, rounding);
  let index = 0;
  for (const slot of cloned) {
    if (slot.excluded || slot.locked) continue;
    slot.target = allocated[index] ?? 0;
    index += 1;
  }
  const plannedTotal = sumActiveTargets(cloned, rounding);
  return {
    mode: input.mode,
    objective: input.objective,
    plannedTotal,
    lockedTotal,
    residual: roundTo(input.objective - plannedTotal, 2),
    slots: cloned,
    occurrenceTargets: groupOccurrenceTargets(cloned, rounding),
    activeSlotCount: active.length,
    freeSlotCount: free.length,
  };
}

export function calculateObjectiveFromTargets(
  slots: readonly EngagementSlot[],
  rounding: TargetRounding = 'decimal',
) {
  return sumActiveTargets(slots, rounding);
}

function parseDateKey(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error(`Date invalide : ${value}`);
  const date = new Date(`${value}T12:00:00.000Z`);
  if (Number.isNaN(date.getTime())) throw new Error(`Date invalide : ${value}`);
  return date;
}

function formatDateKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function addDays(dateKey: string, days: number) {
  const date = parseDateKey(dateKey);
  date.setUTCDate(date.getUTCDate() + days);
  return formatDateKey(date);
}

export function countDateRange(startDate: string, endDate: string) {
  const start = parseDateKey(startDate).getTime();
  const end = parseDateKey(endDate).getTime();
  if (end < start) throw new Error('La date de fin précède la date de début.');
  return Math.floor((end - start) / 86400000) + 1;
}

/**
 * Placement déterministe d'occurrences « simples » sur une période.
 * Exemple : 3 occurrences dans une semaine placent les dates au milieu des
 * trois tiers de la semaine. L'utilisateur voit et peut corriger ces dates
 * avant validation.
 */
export function placeOccurrencesEvenly(startDate: string, endDate: string, count: number) {
  if (!Number.isInteger(count) || count < 0) throw new Error('Le nombre d’occurrences doit être un entier positif ou nul.');
  const days = countDateRange(startDate, endDate);
  if (count > days) throw new Error('Le nombre d’occurrences dépasse le nombre de jours de la période.');
  if (count === 0) return [];
  const start = parseDateKey(startDate);
  return Array.from({ length: count }, (_, index) => {
    const offset = Math.floor(((index + 0.5) * days) / count);
    const date = new Date(start.getTime());
    date.setUTCDate(date.getUTCDate() + offset);
    return formatDateKey(date);
  });
}

function normalizeTime(value: string) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) throw new Error(`Heure invalide : ${value}`);
  return value;
}

/**
 * Transforme des occurrences en créneaux d'exécution. Une sous-occurrence est
 * un créneau horaire à l'intérieur de l'occurrence, jamais une Sous-Ling.
 * Si `times` est fourni, chaque heure crée un créneau ; sinon on crée
 * `subOccurrenceCount` créneaux numérotés, sans heure.
 */
export function buildOccurrenceSlots(occurrences: readonly OccurrenceSlotTemplate[]): EngagementSlot[] {
  const slots: EngagementSlot[] = [];
  for (const occurrence of occurrences) {
    parseDateKey(occurrence.date);
    const times = (occurrence.times ?? []).map(normalizeTime);
    if (new Set(times).size !== times.length) throw new Error(`Heures en double pour l’occurrence ${occurrence.id}.`);
    if (times.length && occurrence.subOccurrenceCount !== undefined && occurrence.subOccurrenceCount !== times.length) {
      throw new Error(`Le nombre de sous-occurrences de ${occurrence.id} ne correspond pas aux heures fournies.`);
    }
    const count = times.length || Math.max(0, occurrence.subOccurrenceCount ?? 0);
    for (let index = 0; index < count; index += 1) {
      slots.push({
        id: `${occurrence.id}:${times[index] ?? index + 1}`,
        occurrenceId: occurrence.id,
        date: occurrence.date,
        ...(times[index] ? { time: times[index] } : {}),
        target: 0,
        locked: false,
        excluded: false,
      });
    }
  }
  return slots;
}

export function createSimpleOccurrenceTemplates(input: {
  startDate: string;
  endDate: string;
  occurrenceCount: number;
  idPrefix?: string;
  times?: readonly string[];
  subOccurrenceCount?: number;
}): OccurrenceSlotTemplate[] {
  const prefix = input.idPrefix ?? 'occ';
  return placeOccurrencesEvenly(input.startDate, input.endDate, input.occurrenceCount).map((date, index) => ({
    id: `${prefix}-${index + 1}`,
    date,
    ...(input.times ? { times: input.times } : {}),
    ...(input.subOccurrenceCount !== undefined ? { subOccurrenceCount: input.subOccurrenceCount } : {}),
  }));
}

function normalizeTolerance(
  point: MaintainPoint,
  tolerance?: { mode: ToleranceMode; value: number },
) {
  if (!tolerance) return (point.target * 10) / 100;
  assertFiniteNonNegative(tolerance.value, 'La tolérance');
  return tolerance.mode === 'percent' ? (point.target * tolerance.value) / 100 : tolerance.value;
}

function emptyMetrics(nature: EngagementNature): EngagementMetrics {
  return {
    nature,
    status: 'undefined',
    objective: null,
    plannedTotal: null,
    realized: 0,
    validated: null,
    coverage: null,
    planningGap: null,
    executionGap: null,
    progress: null,
    remaining: null,
    overage: null,
    margin: null,
    overrun: null,
    consumption: null,
    respect: null,
    maintenanceRate: null,
    deviationAverage: null,
    shortfall: null,
    excess: null,
    baseline: null,
    expectedReduction: null,
    achievedReduction: null,
    remainingReduction: null,
    extraReduction: null,
    warnings: [],
  };
}

export function computeAchieveMetrics(input: {
  objective?: number;
  plannedTotal: number;
  realized: number;
  validated?: number;
}): EngagementMetrics {
  const metrics = emptyMetrics('achieve');
  assertFiniteNonNegative(input.plannedTotal, 'Le total programmé');
  assertFiniteNonNegative(input.realized, 'Le réalisé');
  if (input.validated !== undefined) assertFiniteNonNegative(input.validated, 'Le validé');
  const objective = input.objective;
  metrics.plannedTotal = input.plannedTotal;
  metrics.realized = input.realized;
  metrics.validated = input.validated ?? null;
  if (objective === undefined) {
    metrics.status = 'undefined';
    metrics.warnings.push('Objectif global non défini.');
    return metrics;
  }
  assertFiniteNonNegative(objective, 'L’objectif global');
  metrics.objective = objective;
  metrics.planningGap = roundTo(input.plannedTotal - objective, 2);
  metrics.executionGap = roundTo(input.realized - input.plannedTotal, 2);
  metrics.coverage = objective > 0 ? roundTo(input.plannedTotal / objective, 6) : null;
  metrics.progress = objective > 0 ? roundTo(input.realized / objective, 6) : null;
  metrics.remaining = Math.max(0, objective - input.realized);
  metrics.overage = Math.max(0, input.realized - objective);
  if (objective <= 0) {
    metrics.status = 'invalid';
    metrics.warnings.push('L’objectif global doit être strictement positif.');
  } else {
    metrics.status = input.realized >= objective ? 'achieved' : input.realized > 0 ? 'in_progress' : 'not_started';
  }
  return metrics;
}

export function computeCapMetrics(input: {
  limit?: number;
  plannedTotal: number;
  realized: number;
  validated?: number;
}): EngagementMetrics {
  const metrics = emptyMetrics('cap');
  assertFiniteNonNegative(input.plannedTotal, 'Le total programmé');
  assertFiniteNonNegative(input.realized, 'Le réalisé');
  if (input.validated !== undefined) assertFiniteNonNegative(input.validated, 'Le validé');
  metrics.plannedTotal = input.plannedTotal;
  metrics.realized = input.realized;
  metrics.validated = input.validated ?? null;
  if (input.limit === undefined) {
    metrics.status = 'undefined';
    metrics.warnings.push('Plafond non défini.');
    return metrics;
  }
  assertFiniteNonNegative(input.limit, 'Le plafond');
  metrics.objective = input.limit;
  metrics.margin = Math.max(0, input.limit - input.realized);
  metrics.overrun = Math.max(0, input.realized - input.limit);
  metrics.respect = input.realized <= input.limit;
  metrics.consumption = input.limit > 0 ? roundTo(input.realized / input.limit, 6) : null;
  metrics.coverage = input.limit > 0 ? roundTo(input.plannedTotal / input.limit, 6) : null;
  metrics.planningGap = roundTo(input.plannedTotal - input.limit, 2);
  metrics.executionGap = roundTo(input.realized - input.plannedTotal, 2);
  if (input.limit === 0) {
    metrics.status = input.realized === 0 ? 'within' : 'over';
    if (input.realized === 0) metrics.warnings.push('Plafond nul : consommation non calculable.');
  } else if (input.realized > input.limit) {
    metrics.status = 'over';
  } else if (input.realized === input.limit) {
    metrics.status = 'at_limit';
  } else {
    metrics.status = 'within';
  }
  return metrics;
}

export type MaintainMetricsInput = {
  points: readonly MaintainPoint[];
  tolerance?: { mode: ToleranceMode; value: number };
  measureMode?: MeasureMode;
  validated?: number;
};

export function computeMaintainMetrics(input: MaintainMetricsInput): EngagementMetrics {
  const metrics = emptyMetrics('maintain');
  const measureMode = input.measureMode ?? 'flow';
  const points = input.points.filter((point) => !point.excluded);
  metrics.realized = roundTo(points.reduce((total, point) => total + point.realized, 0), 2);
  metrics.validated = input.validated ?? null;
  if (!points.length) {
    metrics.status = 'not_applicable';
    metrics.warnings.push('Aucun point de contrôle de maintien.');
    return metrics;
  }
  points.forEach((point) => {
    assertFiniteNonNegative(point.target, 'La cible de maintien');
    assertFiniteNonNegative(point.realized, 'Le réalisé de maintien');
  });
  let inside = 0;
  let deviationTotal = 0;
  for (const point of points) {
    const tolerance = normalizeTolerance(point, input.tolerance);
    const lower = Math.max(0, point.target - tolerance);
    const upper = point.target + tolerance;
    const below = Math.max(0, lower - point.realized);
    const above = Math.max(0, point.realized - upper);
    if (below === 0 && above === 0) inside += 1;
    deviationTotal += point.realized - point.target;
  }
  metrics.plannedTotal = measureMode === 'flow'
    ? roundTo(points.reduce((total, point) => total + point.target, 0), 2)
    : null;
  metrics.maintenanceRate = roundTo(inside / points.length, 6);
  metrics.deviationAverage = roundTo(deviationTotal / points.length, 6);
  metrics.status = inside === points.length ? 'maintained' : inside > 0 ? 'partial' : 'not_maintained';
  if (measureMode === 'flow' && metrics.plannedTotal !== null) {
    metrics.shortfall = Math.max(0, roundTo(metrics.plannedTotal - metrics.realized, 2));
    metrics.excess = Math.max(0, roundTo(metrics.realized - metrics.plannedTotal, 2));
  }
  return metrics;
}

export function computeReduceMetrics(input: {
  baseline?: number;
  objective?: number;
  plannedTotal: number;
  realized: number;
  validated?: number;
}): EngagementMetrics {
  const metrics = emptyMetrics('reduce');
  assertFiniteNonNegative(input.plannedTotal, 'Le total programmé');
  assertFiniteNonNegative(input.realized, 'Le réalisé');
  if (input.validated !== undefined) assertFiniteNonNegative(input.validated, 'Le validé');
  metrics.plannedTotal = input.plannedTotal;
  metrics.realized = input.realized;
  metrics.validated = input.validated ?? null;
  if (input.baseline === undefined || input.objective === undefined) {
    metrics.status = 'undefined';
    metrics.warnings.push('Référence initiale ou cible finale manquante.');
    return metrics;
  }
  assertFiniteNonNegative(input.baseline, 'La référence initiale');
  assertFiniteNonNegative(input.objective, 'La cible finale');
  metrics.baseline = input.baseline;
  metrics.objective = input.objective;
  if (input.baseline <= input.objective) {
    metrics.status = 'invalid';
    metrics.warnings.push('La cible d’une réduction doit être inférieure à la référence initiale.');
    return metrics;
  }
  const expected = input.baseline - input.objective;
  metrics.expectedReduction = expected;
  metrics.achievedReduction = roundTo(input.baseline - input.realized, 2);
  metrics.remainingReduction = Math.max(0, roundTo(input.realized - input.objective, 2));
  metrics.extraReduction = Math.max(0, roundTo(input.objective - input.realized, 2));
  metrics.progress = roundTo((input.baseline - input.realized) / expected, 6);
  metrics.planningGap = roundTo(input.plannedTotal - input.objective, 2);
  metrics.executionGap = roundTo(input.realized - input.plannedTotal, 2);
  metrics.status = input.realized <= input.objective
    ? 'achieved'
    : input.realized > input.baseline
      ? 'aggravated'
      : 'partial';
  return metrics;
}

export function computeEngagementMetrics(input: EngagementMetricsInput): EngagementMetrics {
  const plannedTotal = input.plannedTotal ?? 0;
  const realized = input.realized ?? 0;
  switch (input.nature) {
    case 'achieve':
      return computeAchieveMetrics({ objective: input.objective, plannedTotal, realized, validated: input.validated });
    case 'cap':
      return computeCapMetrics({ limit: input.objective, plannedTotal, realized, validated: input.validated });
    case 'maintain':
      return computeMaintainMetrics({
        points: input.points ?? [],
        tolerance: input.tolerance,
        measureMode: input.measureMode,
        validated: input.validated,
      });
    case 'reduce':
      return computeReduceMetrics({ baseline: input.baseline, objective: input.objective, plannedTotal, realized, validated: input.validated });
  }
}

function clampUnit(value: number) {
  return Math.max(0, Math.min(1, value));
}

/**
 * Barème disciplinaire. L'unité est la sous-occurrence (créneau d'exécution).
 * Les créneaux exclus sont retirés du dénominateur. Une correction de rapport
 * ne change pas la ponctualité du créneau.
 */
export function computeDiscipline(input: DisciplineInput): DisciplineResult {
  const active = input.slots.filter((slot) => slot.status !== 'excluded');
  if (!active.length) {
    return {
      applicable: false,
      expectedSlots: 0,
      punctuality: null,
      regularity: null,
      rhythm: null,
      discipline: null,
      adjustedResultScore: null,
      alerts: [],
    };
  }
  const punctualityPoints: number[] = active.map((slot) => {
    if (slot.status === 'on_time') return 1;
    if (slot.status === 'late' || slot.status === 'off_window') return 0.5;
    return 0;
  });
  const regularityPoints: number[] = active.map((slot) => (slot.status === 'missed' ? 0 : 1));
  const rhythmPoints = input.mode === 'progressive'
    ? active.map((slot) => {
      if (slot.status === 'missed') return 0;
      const expected = slot.expected ?? slot.target;
      if (expected <= 0) return 1;
      return clampUnit(slot.realized / expected);
    })
    : [];
  const punctuality = 100 * punctualityPoints.reduce((total, value) => total + value, 0) / active.length;
  const regularity = 100 * regularityPoints.reduce((total, value) => total + value, 0) / active.length;
  const rhythm = input.mode === 'progressive'
    ? 100 * rhythmPoints.reduce((total, value) => total + value, 0) / active.length
    : null;
  const discipline = input.mode === 'progressive' && rhythm !== null
    ? 0.5 * punctuality + 0.3 * regularity + 0.2 * rhythm
    : 0.6 * punctuality + 0.4 * regularity;
  const applicable = input.level !== 'libre';
  const adjustedResultScore = input.level === 'rigoureux' && input.resultScore !== undefined
    ? roundTo(input.resultScore * (0.8 + 0.2 * discipline / 100), 2)
    : input.resultScore ?? null;
  const alerts: string[] = [];
  if (applicable) {
    if (punctuality < 70) alerts.push('ponctualite_faible');
    if (discipline < 60) alerts.push('discipline_faible');
    if (discipline < 40) alerts.push('discipline_critique');
  }
  return {
    applicable,
    expectedSlots: active.length,
    punctuality: roundTo(punctuality, 2),
    regularity: roundTo(regularity, 2),
    rhythm: rhythm === null ? null : roundTo(rhythm, 2),
    discipline: roundTo(discipline, 2),
    adjustedResultScore: adjustedResultScore === null ? null : roundTo(adjustedResultScore, 2),
    alerts,
  };
}
