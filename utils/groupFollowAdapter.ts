import type { FollowInput } from '@/utils/groupFollow';
import type { DisciplineLevel } from '@/utils/engagementPlan';
import { getExecutionEffectiveValue, type Execution, type Group, type GroupMember, type Task } from '@/utils/types';

/** Transforme les données Firestore (Ling, groupe, membres, réalisations) en entrée du suivi de groupe. */
export function buildFollowInput(
  task: Pick<Task, 'targetValue' | 'startDate' | 'endDate'>,
  group: Group,
  members: GroupMember[],
  executions: Execution[],
  today: string,
  level: DisciplineLevel = 'vigilant',
): FollowInput {
  const active = members.filter((m) => m.status !== 'removed' as string);
  const people = active.length
    ? active
    : [{ id: group.ownerId, userId: group.ownerId, email: '', displayName: 'Moi' } as GroupMember];
  const rows = people.map((m) => {
    const uid = m.userId ?? m.id;
    const days: Record<string, number> = {};
    for (const e of executions) {
      if (e.ownerId !== uid) continue;
      days[e.date] = (days[e.date] ?? 0) + getExecutionEffectiveValue(e);
    }
    return { id: m.id, name: m.displayName || m.email || 'Participant', days };
  });
  const sameDay = !group.endDate || group.endDate === group.startDate;
  return {
    members: rows,
    start: sameDay ? task.startDate : group.startDate,
    end: sameDay ? task.endDate : group.endDate,
    today,
    objective: group.groupTarget ?? (Number(task.targetValue) || 0) * rows.length,
    level,
  };
}
