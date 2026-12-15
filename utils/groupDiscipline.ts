import {
  countPlannedOccurrences,
  getExecutionEffectiveValue,
  type Combination,
  type Execution,
  type Group,
  type GroupMember,
  type Task,
} from '@/utils/types';

export type DisciplineMember = {
  member: GroupMember;
  received: number;
  onTime: number;
  inTolerance: number;
  late: number;
  missing: number;
  performance: number | null;
  punctuality: number | null;
  value: number;
};

export type GroupDiscipline = {
  linkedTasks: Task[];
  rows: Execution[];
  activeMembers: GroupMember[];
  expected: number;
  received: number;
  onTime: number;
  inTolerance: number;
  late: number;
  missing: number;
  performance: number | null;
  punctuality: number | null;
  totalValue: number;
  attention: DisciplineMember[];
  perMember: DisciplineMember[];
};

export function computeGroupDiscipline(input: {
  group: Group;
  members: GroupMember[];
  tasks: Task[];
  combination?: Combination | null;
  executions: Execution[];
}): GroupDiscipline {
  const { group, members, tasks, combination, executions } = input;
  const linkedIds = group.sharedTaskId
    ? [group.sharedTaskId]
    : combination?.memberIds ?? [];
  const linkedTasks = tasks.filter((task) => linkedIds.includes(task.id));
  const activeMembers = members.filter((member) => member.status === 'active');
  const today = new Date().toISOString().slice(0, 10);
  const periodEnd = group.endDate < today ? group.endDate : today;
  const plannedPerMember = linkedTasks.length
    ? Math.max(
        ...linkedTasks.map((task) =>
          countPlannedOccurrences(group.startDate, periodEnd, task.reporting.frequency),
        ),
      )
    : 0;
  const expected = plannedPerMember * activeMembers.length;
  const rows = executions.filter(
    (execution) =>
      linkedIds.includes(execution.taskId) &&
      execution.date >= group.startDate &&
      execution.date <= periodEnd,
  );
  const deadline = group.reportDeadline || '23:59';
  const tolerance = Math.max(0, group.toleranceMinutes ?? 0);
  const toMinutes = (value: string) => {
    const [hours, minutes] = value.split(':').map(Number);
    return (hours || 0) * 60 + (minutes || 0);
  };
  const limit = toMinutes(deadline);

  const perMember: DisciplineMember[] = activeMembers.map((member) => {
    const memberRows = rows.filter(
      (execution) =>
        execution.ownerId === member.userId ||
        execution.ownerEmail === member.email,
    );
    let onTime = 0;
    let inTolerance = 0;
    let late = 0;
    memberRows.forEach((execution) => {
      const createdAt = execution.createdAt
        ? new Date(execution.createdAt)
        : new Date(`${execution.date}T23:59:59`);
      const minutes = createdAt.getHours() * 60 + createdAt.getMinutes();
      if (minutes <= limit) onTime += 1;
      else if (minutes <= limit + tolerance) inTolerance += 1;
      else late += 1;
    });
    const missing = Math.max(0, plannedPerMember - memberRows.length);
    return {
      member,
      received: memberRows.length,
      onTime,
      inTolerance,
      late,
      missing,
      performance:
        plannedPerMember > 0
          ? Math.min(100, Math.round((memberRows.length / plannedPerMember) * 100))
          : null,
      punctuality:
        plannedPerMember > 0
          ? Math.min(100, Math.round((onTime / plannedPerMember) * 100))
          : null,
      value: memberRows.reduce(
        (sum, execution) => sum + getExecutionEffectiveValue(execution),
        0,
      ),
    };
  });

  const onTime = perMember.reduce((sum, item) => sum + item.onTime, 0);
  const inTolerance = perMember.reduce((sum, item) => sum + item.inTolerance, 0);
  const late = perMember.reduce((sum, item) => sum + item.late, 0);
  const missing = perMember.reduce((sum, item) => sum + item.missing, 0);
  const received = rows.length;
  const totalValue = rows.reduce(
    (sum, execution) => sum + getExecutionEffectiveValue(execution),
    0,
  );

  return {
    linkedTasks,
    rows,
    activeMembers,
    expected,
    received,
    onTime,
    inTolerance,
    late,
    missing,
    performance:
      expected > 0 ? Math.min(100, Math.round((received / expected) * 100)) : null,
    punctuality:
      expected > 0 ? Math.min(100, Math.round((onTime / expected) * 100)) : null,
    totalValue,
    attention: perMember.filter(
      (item) =>
        (item.received === 0 || item.missing > 0 || item.late > 0) &&
        group.startDate <= today &&
        item.member.role !== 'observer',
    ),
    perMember,
  };
}
