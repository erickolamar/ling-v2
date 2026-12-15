import { getGroups } from '@/services/groupsService';
import { getAllExecutions, getTasks } from '@/services/tasksService';
import { getExecutionEffectiveValue, getTrackingTypeLabel, normalizeTask } from '@/utils/types';
import type { Execution, Group, ReportingSummary, Task, TaskProgressItem } from '@/utils/types';

export function buildTaskProgressItems(tasks: Task[], executions: Execution[]): TaskProgressItem[] {
  return tasks.map((rawTask) => {
    const task = normalizeTask(rawTask);
    const matchingExecutions = executions.filter((item) => item.taskId === task.id);
    const currentValue = matchingExecutions.reduce((total, item) => total + getExecutionEffectiveValue(item), 0);
    const progressPercent = task.targetValue > 0 ? Math.round((currentValue / task.targetValue) * 100) : 0;

    return {
      taskId: task.id,
      title: task.title,
      currentValue,
      targetValue: task.targetValue,
      progressPercent,
      trackingTypeLabel: getTrackingTypeLabel(task.trackingType),
    };
  });
}

export async function getTaskProgressItems(): Promise<TaskProgressItem[]> {
  const [tasks, executions] = await Promise.all([getTasks(), getAllExecutions()]);
  return buildTaskProgressItems(tasks, executions);
}

export function buildReportingSummary(
  tasks: Task[],
  executions: Execution[],
  groups: Group[]
): ReportingSummary {
  const progressByTask = buildTaskProgressItems(tasks, executions);
  const completedCount = progressByTask.filter((item) => item.progressPercent >= 100).length;
  const completionRate = tasks.length ? Math.round((completedCount / tasks.length) * 100) : 0;

  return {
    totalTasks: tasks.length,
    totalExecutions: executions.length,
    completionRate,
    totalGroups: groups.length,
    progressByTask,
  };
}

export async function getReportingSummary(): Promise<ReportingSummary> {
  const [tasks, executions, groups] = await Promise.all([
    getTasks(),
    getAllExecutions(),
    getGroups(),
  ]);

  return buildReportingSummary(tasks, executions, groups);
}
