import {
  createEmptyTaskForm,
  type Task,
  type TaskFormValues,
} from '@/utils/types';

/**
 * Convertit une Ling complète en formulaire réutilisable.
 * Utilisé pour dupliquer une Ling sans copier ses exécutions.
 */
export function taskToForm(task: Task): TaskFormValues {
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
    counterInitialValue: String(valueConfig.counterInitialValue ?? 0),
    counterStep: String(valueConfig.counterStep ?? 1),
    counterDirection: valueConfig.counterDirection ?? 'up',
    intervalMode: valueConfig.intervalMode,
    evolutionMode: valueConfig.evolutionMode,
    chronocomptaMinutes: String(valueConfig.chronocomptaMinutes ?? 12),
    chronocomptaStartHours: String(valueConfig.chronocomptaStartHours ?? 0),
    chronocomptaTargetMode: valueConfig.chronocomptaTargetMode ?? 'auto',
    pointageMode: valueConfig.pointageMode ?? 'count',
    pointageTarget: String(valueConfig.pointageTarget ?? 1),
    pointageItems: JSON.stringify(valueConfig.pointageItems ?? []),
    pointageRhythmTarget: valueConfig.pointageRhythmTarget == null ? undefined : String(valueConfig.pointageRhythmTarget),
    pointageRhythmPeriod: valueConfig.pointageRhythmPeriod,
    pointageResponseMode: valueConfig.pointageResponseMode ?? 'check',
    pointageFollowMode: valueConfig.pointageFollowMode ?? 'single',
    pointageOptions: valueConfig.pointageOptions,
    pointageAllowPartial: valueConfig.pointageAllowPartial,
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
    status: task.status,
    groupId: task.groupId ?? '',
    parentTaskId: '',
    sharedWithEmails: '',
    sharedWithAccessModesData: '[]',
  };
}

/**
 * Formulaire de MODIFICATION d'une Ling : tout ce que le formulaire sait porter, identité et partage compris.
 * Un écran qui n'affiche qu'une partie des réglages part d'ici, pour ne pas remettre les autres à leur valeur d'origine.
 */
export function taskToEditForm(task: Task): TaskFormValues {
  return {
    ...taskToForm(task),
    id: task.id,
    ...(task.followLevel ? { followLevel: task.followLevel } : {}),
    ...(task.reporting?.dueTime ? { dueTime: task.reporting.dueTime } : {}),
    coverImageUri: task.coverImageUri ?? '',
    parentTaskId: task.parentTaskId ?? '',
    sharedWithEmails: (task.sharedWithEmails ?? []).join(', '),
    sharedWithAccessModesData: JSON.stringify(task.sharedWithAccessModes ?? (task.sharedWithEmails ?? []).map(() => 'read')),
  };
}

const defined = <T extends object>(value: T) => Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined)) as Partial<T>;

/**
 * Enregistrement d'une Ling existante : le formulaire écrit ce qu'il porte, et rien d'autre n'est perdu
 * (saisie programmée, montants par heure, révisions du budget, heure du rapport de suivi, suspensions…).
 */
export function mergeTaskUpdate(existing: Task, next: Task): Task {
  const sameType = existing.trackingType === next.trackingType;
  return {
    ...next,
    ownerId: existing.ownerId,
    createdAt: existing.createdAt,
    ...(existing.engagementState ? { engagementState: existing.engagementState } : {}),
    ...(existing.closedAt ? { closedAt: existing.closedAt } : {}),
    ...(existing.outcomePercent != null ? { outcomePercent: existing.outcomePercent } : {}),
    ...(existing.closingNote ? { closingNote: existing.closingNote } : {}),
    ...(existing.relaunchedFromId ? { relaunchedFromId: existing.relaunchedFromId } : {}),
    ...(existing.suspensions ? { suspensions: existing.suspensions } : {}),
    reporting: { ...existing.reporting, ...defined(next.reporting) } as Task['reporting'],
    valueConfig: sameType ? { ...existing.valueConfig, ...defined(next.valueConfig) } as Task['valueConfig'] : next.valueConfig,
  };
}
