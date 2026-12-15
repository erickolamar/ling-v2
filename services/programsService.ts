import { collection, doc, getDocs, query, updateDoc, where } from 'firebase/firestore';

import { requireCurrentUser } from '@/services/authService';
import { requireDb } from '@/firebaseConfig';
import { saveTask } from '@/services/tasksService';
import { addDays, todayKey } from '@/utils/date';
import {
  createEmptyTaskForm,
  normalizeTask,
  type Task,
  type TaskFormValues,
} from '@/utils/types';

function formFromTask(task: Task): TaskFormValues {
  const form = createEmptyTaskForm();
  const valueConfig = task.valueConfig ?? {};
  return {
    ...form,
    title: task.title,
    description: task.description,
    startDate: task.startDate,
    startTime: task.startTime ?? '00:00',
    endDate: task.endDate,
    executionTime: task.executionTime ?? '08:00',
    executionPreciseTimeEnabled: Boolean(valueConfig.executionPreciseTimeEnabled),
    executionTimes: (valueConfig.executionTimes ?? []).join(', '),
    targetValue: String(task.targetValue ?? 0),
    reminders: task.reminders?.[0] ?? '',
    subGoals: (task.subGoals ?? []).join(', '),
    reportingFrequency: task.reporting?.frequency ?? 'daily',
    reportingFrequencyPreset: task.reporting?.frequency === 'weekly' || task.reporting?.frequency === 'monthly' ? task.reporting.frequency : 'custom',
    reportingNotes: task.reporting?.notes ?? '',
    reportExtraFieldsData: JSON.stringify(task.reporting?.extraFields ?? []),
    requireJustificationOnLate: Boolean(task.requireJustificationOnLate),
    trackingType: task.trackingType,
    simpleStartValue: String(valueConfig.simpleStartValue ?? 0),
    durationDays: String(valueConfig.durationDays ?? 30),
    chronocomptaMinutes: String(valueConfig.chronocomptaMinutes ?? 12),
    chronocomptaStartHours: String(valueConfig.chronocomptaStartHours ?? 0),
    chronocomptaTargetMode: valueConfig.chronocomptaTargetMode ?? 'auto',
    pointageMode: valueConfig.pointageMode ?? 'count',
    pointageTarget: String(valueConfig.pointageTarget ?? 1),
    pointageItems: (valueConfig.pointageItems ?? []).join(', '),
    pointageResponseMode: valueConfig.pointageResponseMode ?? 'check',
    pointageFollowMode: valueConfig.pointageFollowMode ?? 'single',
    pointageOptions: valueConfig.pointageOptions,
    listType: valueConfig.listType ?? 'single',
    listItems: (valueConfig.listItems ?? []).join(', '),
    listeOrganisation: valueConfig.listeOrganisation ?? 'unique',
    listeReference: valueConfig.listeReference ?? 'aucune',
    listeReferenceInitiale: String(valueConfig.listeReferenceInitiale ?? 0),
    listeDevise: valueConfig.listeDevise ?? 'FCFA',
    listeGroupesAutorises: valueConfig.listeGroupesAutorises ?? true,
    countingColumnsData: JSON.stringify(valueConfig.countingColumns ?? []),
    countingPrimary: (valueConfig.countingPrimary ?? []).join(','),
    countingSecondary: (valueConfig.countingSecondary ?? []).join(','),
    evolutionSteps: (valueConfig.evolutionSteps ?? []).join(', '),
    evolutionStepperName: valueConfig.evolutionStepperName ?? 'defaut',
    evolutionStepperNames: (valueConfig.evolutionStepperNames ?? ['defaut']).join(', '),
    evolutionSteppersData: JSON.stringify(valueConfig.evolutionSteppers ?? {}),
    simpleValueMode: valueConfig.simpleValueMode ?? 'number',
    valueEntryMode: valueConfig.valueEntryMode ?? 'realized',
    valueUnit: valueConfig.valueUnit ?? 'unités',
    valueDirection: valueConfig.valueDirection ?? 'positive',
    valueMin: String(valueConfig.valueMin ?? ''),
    valueMax: String(valueConfig.valueMax ?? ''),
    objectiveMode: valueConfig.objectiveMode ?? 'achieve',
    scheduleWindows: task.scheduleWindows ?? [],
    appearance: task.appearance ?? { mode: 'auto' },
    category: task.category ?? '',
    archived: Boolean(task.archived),
    status: task.startDate > todayKey() ? 'planned' : 'in_progress',
    groupId: task.groupId ?? '',
    parentTaskId: task.parentTaskId ?? '',
    sharedWithEmails: (task.sharedWithEmails ?? []).join(', '),
    sharedWithAccessModesData: JSON.stringify(task.sharedWithAccessModes ?? []),
  };
}

export async function ensureProgram(task: Task): Promise<string> {
  if (task.programId) return task.programId;
  const firestore = requireDb();
  const programId = task.id;
  await updateDoc(doc(firestore, 'tasks', task.id), {
    programId,
    programName: task.programName || task.title,
    programRunNumber: task.programRunNumber ?? 1,
  });
  return programId;
}

export async function startProgramEdition(template: Task, startDate: string): Promise<Task> {
  const programId = await ensureProgram(template);
  const firestore = requireDb();
  const ownerId = requireCurrentUser().uid;
  const editions = await getDocs(query(collection(firestore, 'tasks'), where('ownerId', '==', ownerId)));
  const sameProgram = editions.docs
    .map((item) => normalizeTask({ ...(item.data() as Omit<Task, 'id'>), id: item.id }))
    .filter((item) => item.programId === programId);
  const nextRun = Math.max(1, ...sameProgram.map((item) => item.programRunNumber ?? 1)) + 1;
  const safeStart = startDate || todayKey();
  const duration = Math.max(1, Number(template.valueConfig.durationDays) || 30);
  const form = formFromTask(template);
  form.startDate = safeStart;
  form.endDate = addDays(safeStart, duration - 1);
  form.status = safeStart > todayKey() ? 'planned' : 'in_progress';
  const created = await saveTask(form);
  await updateDoc(doc(firestore, 'tasks', created.id), {
    programId,
    programName: template.programName || template.title,
    programRunNumber: nextRun,
    ...(template.folderId ? { folderId: template.folderId } : {}),
  });
  return normalizeTask({
    ...created,
    programId,
    programName: template.programName || template.title,
    programRunNumber: nextRun,
  });
}
