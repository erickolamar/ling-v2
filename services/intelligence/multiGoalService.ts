import { addDays, todayKey } from '@/utils/date';
import { saveTask } from '@/services/tasksService';
import { createCombination } from '@/services/combinationsService';
import { createEmptyTaskForm } from '@/utils/types';

export type MultiGoal = {
  title: string;
  value: number;
  unit?: string;
  frequency?: string;
  durationDays?: number;
};

export type MultiGoalResult = {
  taskIds: string[];
  combinationId: string;
  combinationName: string;
};

function cleanTitle(title: string) {
  return title
    .replace(/^je\s+(veux|voudrais|aimerais)\s+/i, '')
    .replace(/^j\s*(ai|aimerais)\s+/i, '')
    .replace(/^et\s+/i, '')
    .replace(/^puis\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function createMultiGoalCombination(goals: MultiGoal[]): Promise<MultiGoalResult> {
  const valid = goals.filter((goal) => Number(goal.value) > 0 && goal.title.trim());
  if (valid.length < 2) {
    throw new Error('Deux objectifs valides sont nécessaires pour créer une combinaison.');
  }

  const taskIds: string[] = [];
  for (const goal of valid) {
    const form = createEmptyTaskForm();
    const duration = Math.max(1, Number(goal.durationDays) || 30);
    form.title = `Valeur simple — ${cleanTitle(goal.title)}`;
    form.description = `Objectif créé depuis la phrase de combinaison : ${goal.title}.`;
    form.targetValue = String(goal.value);
    form.valueUnit = goal.unit || 'unités';
    form.trackingType = 'valeur_simple';
    form.simpleValueMode = 'number';
    form.startDate = todayKey();
    form.endDate = addDays(todayKey(), duration - 1);
    form.reportingFrequencyPreset = 'daily';
    form.reportingFrequency = goal.frequency || 'daily';
    form.status = 'in_progress';
    const task = await saveTask(form);
    taskIds.push(task.id);
  }

  const combinationName = `COMB — ${valid.map((goal) => cleanTitle(goal.title)).join(' + ')}`;
  const combinationId = await createCombination({
    name: combinationName,
    description: 'Combinaison créée depuis une phrase contenant plusieurs objectifs.',
    memberIds: taskIds,
    primaryTaskId: taskIds[0],
  });

  return { taskIds, combinationId, combinationName };
}
