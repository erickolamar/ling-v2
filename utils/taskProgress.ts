import {
  getExecutionEffectiveValue,
  type Execution,
  type Task,
} from '@/utils/types';

export function getTaskProgressValue(task: Task, executions: Execution[]) {
  const rows = executions.filter((execution) => execution.taskId === task.id);
  if (task.trackingType === 'execution') {
    return rows.filter((execution) => execution.status === 'done').length;
  }
  if (task.trackingType === 'chronometer') {
    return rows.reduce((sum, execution) => sum + (execution.durationSeconds ?? 0), 0);
  }
  if (task.trackingType === 'evolution') {
    return rows.reduce((max, execution) => Math.max(max, (execution.evolutionStepIndex ?? 0) + 1), 0);
  }
  if (task.trackingType === 'simple') {
    const start = task.valueConfig.simpleStartValue ?? 0;
    return start + rows.reduce((sum, execution) => sum + getExecutionEffectiveValue(execution), 0);
  }
  return rows.reduce((sum, execution) => sum + getExecutionEffectiveValue(execution), 0);
}

export function getTaskProgress(task: Task, executions: Execution[]) {
  const value = getTaskProgressValue(task, executions);
  const target = Math.max(0, task.targetValue || 0);
  return {
    value,
    target,
    percent: target > 0 ? Math.min(100, Math.round((value / target) * 100)) : 0,
  };
}
