import { countPlannedOccurrences, getExecutionEffectiveValue, type Execution, type Group, type GroupMember, type Task } from '@/utils/types';

export type MemberLingContribution = {
  task: Task;
  done: number;
  planned: number;
  value: number;
  /** 0–100, plafonné. null si rien n'était attendu. */
  percent: number | null;
  /** Part de ce Ling dans l'attendu total du membre (0–100). */
  weight: number;
};

export type MemberContribution = {
  performance: number | null;
  received: number;
  planned: number;
  lings: MemberLingContribution[];
  last?: Execution;
  recent: Execution[];
};

const mine = (member: GroupMember, execution: Execution) =>
  (!!member.userId && execution.ownerId === member.userId) ||
  (!!member.email && execution.ownerEmail === member.email);

/**
 * Performance d'un membre = exécutions reçues ÷ exécutions attendues, tous Ling du groupe confondus.
 * Chaque Ling pèse selon son attendu : le total des parts fait 100 %.
 */
export function computeMemberContribution(input: {
  group: Pick<Group, 'startDate' | 'endDate'>;
  member: GroupMember;
  linkedTasks: Task[];
  executions: Execution[];
  today?: string;
}): MemberContribution {
  const { group, member, linkedTasks, executions } = input;
  const today = input.today ?? new Date().toISOString().slice(0, 10);
  const periodEnd = group.endDate < today ? group.endDate : today;
  const rows = executions.filter((execution) => mine(member, execution) && execution.status !== 'pending');
  const base = linkedTasks.map((task) => {
    const own = rows.filter((execution) => execution.taskId === task.id);
    const planned = group.startDate <= periodEnd ? countPlannedOccurrences(group.startDate, periodEnd, task.reporting.frequency) : 0;
    return { task, own, planned };
  });
  const plannedTotal = base.reduce((sum, item) => sum + item.planned, 0);
  const lings = base
    .map(({ task, own, planned }) => ({
      task,
      done: own.length,
      planned,
      value: own.reduce((sum, execution) => sum + getExecutionEffectiveValue(execution), 0),
      percent: planned > 0 ? Math.min(100, Math.round((own.length / planned) * 100)) : null,
      weight: plannedTotal > 0 ? Math.round((planned / plannedTotal) * 100) : 0,
    }))
    .sort((a, b) => b.weight - a.weight);
  const received = base.reduce((sum, item) => sum + Math.min(item.own.length, item.planned || item.own.length), 0);
  const sorted = rows.slice().sort((a, b) => b.date.localeCompare(a.date));
  return {
    performance: plannedTotal > 0 ? Math.min(100, Math.round((received / plannedTotal) * 100)) : null,
    received,
    planned: plannedTotal,
    lings,
    last: sorted[0],
    recent: sorted.slice(0, 5),
  };
}
