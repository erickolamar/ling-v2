import type { Combination, Execution, Task } from '@/utils/types';

export const COMBINATION_SCHEMA_VERSION = 2;
export const GROUP_SCHEMA_VERSION = 2;

export type CombinationRelationType =
  | 'independence'
  | 'contribution'
  | 'calculation'
  | 'performance'
  | 'fusion'
  | 'sequence';

export type CombinationMemberV2 = {
  id: string;
  combinationId: string;
  taskId: string;
  role: 'member' | 'primary';
  required: boolean;
  order: number;
  moment?: 'before' | 'during' | 'between' | 'all';
};

export type CombinationRelationV2 = {
  id: string;
  combinationId: string;
  sourceTaskId: string;
  targetTaskId?: string;
  type: CombinationRelationType;
  formula?: string;
  weight?: number;
  eventMode?: 'start' | 'end' | 'pause' | 'cancel';
  version: number;
};

export type CombinationSessionV2 = {
  id: string;
  combinationId: string;
  occurrenceId?: string;
  startedAt: string;
  endedAt?: string;
  status: 'draft' | 'active' | 'closed' | 'cancelled';
  actorId: string;
  commandId: string;
};

export type ProgramActivity = {
  id: string; title: string; phase: 'before' | 'during' | 'between'; target: number;
  unit: string; required: boolean; taskId?: string; fusion?: 'attendance' | 'duration' | 'interval';
};
export type ProgramSessionV2 = {
  id: string;
  programTaskId: string;
  index: number;
  title: string;
  objective: string;
  date: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  status: 'planned' | 'ready' | 'in_progress' | 'late' | 'pending_review' | 'done' | 'reported' | 'cancelled';
  actualStartAt?: string;
  actualEndAt?: string;
  lateMinutes?: number;
  reportId?: string;
  sourceTaskId?: string;
  launchMode?: 'manual' | 'confirmation';
  toleranceMinutes?: number;
  reminders?: { beforeStart?: number; atStart?: number; beforeEnd?: number; atEnd?: number; report?: boolean };
  actions?: { before?: string; during?: string; after?: string };
  activityItems?: ProgramActivity[];
  activityValues?: Record<string, { value: number; at: string }>;
  validationMode?: 'close' | 'review';
  reportSentAt?: string;
  postponedFrom?: string;
  observation?: string;
  justification?: string;
  timeline?: ProgramSessionEvent[];
};

export type ProgramSessionEvent = { at: string } & (
  | { type: 'start'; actualStartAt: string }
  | { type: 'finish'; observation: string; justification: string }
  | { type: 'schedule'; date: string; startTime: string; endTime: string; objective: string; postponed: boolean; reason?: string }
  | { type: 'cancel'; observation: string }
  | { type: 'configure-activities'; items: ProgramActivity[]; validationMode: 'close' | 'review' }
  | { type: 'activity-value'; id: string; value: number }
  | { type: 'approve' }
  | { type: 'report' }
);

export const programTimeIsValid = (value: string) => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
export function programDateIsValid(value: string) {
  const date = parseDate(value);
  return !!date && formatDate(date) === value;
}

export function programDuration(start: string, end: string) {
  const minutes = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
  if (!programTimeIsValid(start) || !programTimeIsValid(end)) return 0;
  return (minutes(end) - minutes(start) + 1440) % 1440;
}

export function programScheduledStart(session: ProgramSessionV2) {
  return session.date ? new Date(`${session.date}T${session.startTime || '00:00'}:00`).getTime() : Number.POSITIVE_INFINITY;
}

export function projectProgramSession(session: ProgramSessionV2): ProgramSessionV2 {
  const { timeline = [], ...base } = session;
  return [...timeline].sort((a, b) => a.at.localeCompare(b.at) || Number(a.type === 'finish') - Number(b.type === 'finish') ||
    JSON.stringify(a).localeCompare(JSON.stringify(b)))
    .reduce<ProgramSessionV2>((row, event) => {
      if (row.status === 'cancelled') return row;
      if (event.type === 'report') return row.status === 'done' ? { ...row, status: 'reported', reportSentAt: event.at } : row;
      if (event.type === 'approve') return row.status === 'pending_review' ? { ...row, status: 'done' } : row;
      if (event.type === 'configure-activities') {
        if (!row.actualStartAt) return { ...row, activityItems: event.items, validationMode: event.validationMode };
        const duringAndBefore = (row.activityItems ?? []).filter((item) => item.phase !== 'between');
        return { ...row, activityItems: [...duringAndBefore, ...event.items.filter((item) => item.phase === 'between')] };
      }
      if (event.type === 'activity-value') {
        const item = row.activityItems?.find((activity) => activity.id === event.id);
        if (!item || item.taskId || item.fusion || (item.phase === 'before' && row.actualStartAt) ||
          (item.phase === 'during' && (!row.actualStartAt || row.actualEndAt)) ||
          (item.phase === 'between' && !['done', 'reported'].includes(row.status))) return row;
        return { ...row, activityValues: { ...row.activityValues, [event.id]: { value: event.value, at: event.at } } };
      }
      if (row.actualEndAt || ['done', 'reported'].includes(row.status)) return row;
      if (event.type === 'finish' && row.actualStartAt && event.at >= row.actualStartAt) {
        return { ...row, status: row.validationMode === 'review' ? 'pending_review' : 'done', actualEndAt: event.at, observation: event.observation, justification: event.justification };
      }
      if (row.actualStartAt) return row;
      if (event.type === 'start') {
        const minutes = row.date ? Math.max(0, Math.floor((Date.parse(event.actualStartAt) - programScheduledStart(row)) / 60000)) : 0;
        const real = new Date(event.actualStartAt);
        const date = row.date || formatDate(real);
        return { ...row, date, status: minutes > (row.toleranceMinutes ?? 15) ? 'late' : 'in_progress', actualStartAt: event.actualStartAt, lateMinutes: minutes };
      }
      if (event.type === 'cancel') return { ...row, status: 'cancelled', observation: event.observation };
      if (event.type === 'schedule') {
        const { date, startTime, endTime, objective } = event;
        return { ...row, date, startTime, endTime, objective, status: 'planned', durationMinutes: programDuration(startTime, endTime),
          ...(event.postponed ? { postponedFrom: row.date + ' · ' + row.startTime } : {}) };
      }
      return row;
    }, base);
}

export function selectProgramFocusSession(sessions: readonly ProgramSessionV2[], date: string) {
  const ordered = [...sessions].sort((a, b) =>
    a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime) || a.index - b.index
  );
  const pending = ordered.filter((session) => ['planned', 'ready', 'late'].includes(session.status));
  return ordered.find((session) => session.status === 'in_progress' ||
    (session.status === 'late' && !!session.actualStartAt))
    ?? pending.find((session) => session.date >= date)
    ?? pending.at(-1);
}

export type LegacyMigrationPlan = {
  combinationId: string;
  members: CombinationMemberV2[];
  relations: CombinationRelationV2[];
  legacyValues: { label: string; value: number; unit: string; taskId?: string }[];
  warnings: string[];
};

function parseDate(value: string) {
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function daysBetween(start: string, end: string) {
  const left = parseDate(start);
  const right = parseDate(end);
  if (!left || !right) return 0;
  return Math.floor((right.getTime() - left.getTime()) / 86400000);
}

export function generateProgramSessions(input: {
  startDate: string;
  endDate: string;
  frequency: 'daily' | 'weekly' | 'monthly' | 'manual' | 'weekdays' | 'every2days';
  manualDates?: string[];
  startTime?: string;
  endTime?: string;
  durationMinutes?: number;
  namingPrefix?: string;
  objective?: string;
  launchMode?: ProgramSessionV2['launchMode'];
  toleranceMinutes?: number;
  reminders?: ProgramSessionV2['reminders'];
  actions?: ProgramSessionV2['actions'];
  overrides?: Record<string, Partial<Pick<ProgramSessionV2, 'startTime' | 'endTime' | 'objective'>>>;
}): ProgramSessionV2[] {
  const start = parseDate(input.startDate);
  const end = parseDate(input.endDate);
  if (!start || !end || !programDateIsValid(input.startDate) || !programDateIsValid(input.endDate) || end < start) return [];
  const prefix = input.namingPrefix?.trim() || 'Séance';
  const startTime = input.startTime || '00:00';
  const endTime = input.endTime || '18:00';
  if (!programDuration(startTime, endTime) && !input.durationMinutes) return [];
  const dates: string[] = [];

  if (input.frequency === 'manual') {
    const unique = Array.from(new Set(input.manualDates ?? []))
      .filter(programDateIsValid).map((value) => parseDate(value))
      .filter((value): value is Date => Boolean(value) && value! >= start && value! <= end)
      .sort((left, right) => left.getTime() - right.getTime());
    unique.forEach((date) => dates.push(formatDate(date)));
  } else if (input.frequency === 'daily') {
    for (let cursor = new Date(start); cursor <= end; cursor.setDate(cursor.getDate() + 1)) {
      dates.push(formatDate(cursor));
    }
  } else if (input.frequency === 'weekdays') {
    for (let cursor = new Date(start); cursor <= end; cursor.setDate(cursor.getDate() + 1)) {
      const day = cursor.getDay();
      if (day !== 0 && day !== 6) dates.push(formatDate(cursor));
    }
  } else if (input.frequency === 'every2days') {
    for (let cursor = new Date(start); cursor <= end; cursor.setDate(cursor.getDate() + 2)) {
      dates.push(formatDate(cursor));
    }
  } else if (input.frequency === 'weekly') {
    for (let cursor = new Date(start); cursor <= end; cursor.setDate(cursor.getDate() + 7)) {
      dates.push(formatDate(cursor));
    }
  } else {
    const day = start.getDate();
    for (let month = 0; ; month += 1) {
      const cursor = new Date(start.getFullYear(), start.getMonth() + month, day);
      if (cursor > end) break;
      if (cursor.getDate() === day) dates.push(formatDate(cursor));
    }
  }

  return dates.map((date, index) => {
    const override = input.overrides?.[date];
    const from = override?.startTime || startTime;
    const to = override?.endTime || endTime;
    return ({
    id: `${date}-${index + 1}`,
    programTaskId: '',
    index: index + 1,
    title: `${prefix} ${index + 1}`,
    objective: override?.objective?.trim() || input.objective?.trim() || '',
    date,
    startTime: from,
    endTime: to,
    durationMinutes: input.durationMinutes ?? programDuration(from, to),
    status: 'planned',
    ...(input.launchMode ? { launchMode: input.launchMode } : {}),
    ...(input.toleranceMinutes != null ? { toleranceMinutes: input.toleranceMinutes } : {}),
    ...(input.reminders ? { reminders: input.reminders } : {}),
    ...(input.actions ? { actions: input.actions } : {}),
  }); });
}

export function validateRelations(
  members: CombinationMemberV2[],
  relations: CombinationRelationV2[],
): string[] {
  const issues: string[] = [];
  const memberIds = new Set(members.map((member) => member.taskId));
  const adjacency = new Map<string, string[]>();
  relations.forEach((relation) => {
    if (!memberIds.has(relation.sourceTaskId)) issues.push(`Source absente : ${relation.sourceTaskId}`);
    if (relation.targetTaskId && !memberIds.has(relation.targetTaskId)) issues.push(`Cible absente : ${relation.targetTaskId}`);
    if (relation.type === 'calculation' && !relation.formula?.trim()) issues.push('Un calcul doit avoir une formule.');
    if (relation.type === 'fusion' && !relation.eventMode) issues.push('Une fusion doit avoir un événement déclencheur.');
    if (relation.targetTaskId) {
      adjacency.set(relation.sourceTaskId, [...(adjacency.get(relation.sourceTaskId) ?? []), relation.targetTaskId]);
    }
  });

  const visiting = new Set<string>();
  const visited = new Set<string>();
  const visit = (node: string): boolean => {
    if (visiting.has(node)) return true;
    if (visited.has(node)) return false;
    visiting.add(node);
    for (const next of adjacency.get(node) ?? []) {
      if (visit(next)) return true;
    }
    visiting.delete(node);
    visited.add(node);
    return false;
  };
  if (members.some((member) => visit(member.taskId))) issues.push('Un cycle de calcul a été détecté.');
  return Array.from(new Set(issues));
}

export function unitOfTask(task: Pick<Task, 'trackingType' | 'valueConfig'>): string {
  if (task.trackingType === 'chronometer' || task.trackingType === 'chronocompta') return 'minutes';
  if (task.trackingType === 'pointage') return 'points';
  if (task.trackingType === 'list_calculated' || task.trackingType === 'pointage_calculation') return task.valueConfig.listeDevise || 'FCFA';
  if (task.trackingType === 'counting_list') return 'éléments';
  return task.valueConfig.valueUnit || 'unités';
}

export function validateRelationUnits(
  tasks: Pick<Task, 'id' | 'trackingType' | 'valueConfig'>[],
  relations: CombinationRelationV2[],
): string[] {
  const units = new Map(tasks.map((task) => [task.id, unitOfTask(task)]));
  const issues: string[] = [];
  relations.forEach((relation) => {
    if (!['contribution', 'performance', 'calculation'].includes(relation.type)) return;
    if (!relation.targetTaskId) return;
    const sourceUnit = units.get(relation.sourceTaskId);
    const targetUnit = units.get(relation.targetTaskId);
    if (sourceUnit && targetUnit && sourceUnit !== targetUnit) {
      issues.push(`Unités incompatibles : ${sourceUnit} et ${targetUnit}.`);
    }
  });
  return Array.from(new Set(issues));
}

export function planLegacyCombinationMigration(
  combination: Combination,
  members: Task[],
  executions: Execution[],
): LegacyMigrationPlan {
  const memberRows = members.map((task, index) => ({
    id: `${combination.id}_${task.id}`,
    combinationId: combination.id,
    taskId: task.id,
    role: index === 0 ? 'primary' as const : 'member' as const,
    required: true,
    order: index,
  }));
  const memberIds = new Set(members.map((task) => task.id));
  const orphans = combination.memberIds.filter((id) => !memberIds.has(id));
  const legacy = executions
    .filter((execution) => execution.taskId === combination.taskId)
    .map((execution) => ({
      label: 'Non détaillé',
      value: execution.value,
      unit: 'valeur historique',
      taskId: execution.taskId,
    }));
  return {
    combinationId: combination.id,
    members: memberRows,
    relations: [],
    legacyValues: legacy,
    warnings: [
      ...orphans.map((id) => `Membre introuvable : ${id}`),
      ...(legacy.length ? ['Les valeurs de la Ling mère sont conservées dans « Non détaillé ».'] : []),
      ...(!memberRows.length ? ['Aucun membre récupérable.'] : []),
    ],
  };
}

export type LegacyProgramMigrationPlan = {
  programId: string;
  title: string;
  startDate: string;
  endDate: string;
  taskIds: string[];
  sessions: {
    sourceTaskId: string;
    title: string;
    objective: string;
    date: string;
    startTime: string;
    endTime: string;
    durationMinutes: number;
    status: ProgramSessionV2['status'];
  }[];
  warnings: string[];
};

export function planLegacyProgramEditionMigration(tasks: Task[]): LegacyProgramMigrationPlan[] {
  const groups = new Map<string, Task[]>();
  tasks.forEach((task) => {
    if (!task.programId) return;
    groups.set(task.programId, [...(groups.get(task.programId) ?? []), task]);
  });
  return [...groups.entries()].map(([programId, editions]) => {
    const ordered = editions.slice().sort((left, right) => left.startDate.localeCompare(right.startDate));
    const startDate = ordered[0]?.startDate ?? '';
    const endDate = ordered.map((item) => item.endDate).sort().at(-1) ?? startDate;
    const title = ordered[0]?.programName?.trim()
      || ordered[0]?.title.replace(/\s*[—-]\s*Édition\s*\d+$/i, '').trim()
      || 'Programme';
    return {
      programId,
      title,
      startDate,
      endDate,
      taskIds: ordered.map((item) => item.id),
      sessions: ordered.map((task, index) => ({
        sourceTaskId: task.id,
        title: task.title,
        objective: task.description || '',
        date: task.startDate,
        startTime: task.startTime || '00:00',
        endTime: task.endDate === task.startDate ? '18:00' : '18:00',
        durationMinutes: 0,
        status: task.status === 'completed' || task.engagementState === 'ended' ? 'done' as const : 'planned' as const,
      })),
      warnings: [
        ...(ordered.length < 2 ? ['Une seule édition : elle sera transformée en séance unique.'] : []),
        'La durée historique de chaque édition n’est pas détaillée ; elle sera à compléter.',
      ],
    };
  });
}

export function sessionProgress(sessions: ProgramSessionV2[]) {
  const included = sessions.filter((session) => session.status !== 'cancelled');
  const counted = included.filter((session) => session.status === 'done' || session.status === 'reported').length;
  return {
    completed: counted,
    total: included.length,
    percent: included.length ? Math.round((counted / included.length) * 100) : 0,
  };
}

export function expectedSessionsAtDate(sessions: ProgramSessionV2[], date: string) {
  return sessions.filter((session) => session.date <= date && session.status !== 'cancelled').length;
}

export function isWithinPeriod(date: string, startDate: string, endDate: string) {
  return Boolean(parseDate(date)) && daysBetween(startDate, date) >= 0 && daysBetween(date, endDate) >= 0;
}
