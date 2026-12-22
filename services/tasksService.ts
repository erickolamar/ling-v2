import type { RuleLogEntry, ScheduleRule } from '@/utils/scheduleRules';
import {
  addDoc,
  arrayUnion,
  collection,
  collectionGroup,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  setDoc,
  writeBatch,
  updateDoc,
  where,
} from 'firebase/firestore';

import { getCurrentUser, requireCurrentUser } from '@/services/authService';
import { requireDb } from '@/firebaseConfig';
import { createId, todayKey } from '@/utils/date';
import { mergeTaskUpdate, taskToForm } from '@/utils/taskForm';
import { focusReference } from '@/utils/trackingFocus';
import { snapshotPointage } from '@/utils/pointageOccurrence';
import {
  createTaskFromForm,
  isTaskActiveOnDate,
  normalizeTask,
  getExecutionEffectiveValue,
  sortTasksByHierarchy,
  type Execution,
  type ExecutionFeedItem,
  type Task,
  type TaskFormValues,
} from '@/utils/types';

function getCurrentOwnerId() {
  return requireCurrentUser().uid;
}

function getCurrentEmail() {
  return (getCurrentUser()?.email ?? '').trim().toLowerCase();
}

function canCurrentUserWriteTask(task: Task) {
  const ownerId = getCurrentOwnerId();
  if (!task.ownerId || task.ownerId === ownerId) {
    return true;
  }

  const email = getCurrentEmail();
  return Boolean(email && (task.sharedWithWriteEmails ?? []).includes(email));
}

function getTasksCollection() {
  return collection(requireDb(), 'tasks');
}

function getOwnedTasksQuery(ownerId: string) {
  return query(getTasksCollection(), where('ownerId', '==', ownerId), orderBy('startDate', 'asc'));
}

function getSharedTasksQuery(email: string) {
  return query(getTasksCollection(), where('sharedWithEmails', 'array-contains', email));
}

function mapTaskSnapshot(snapshot: Awaited<ReturnType<typeof getDocs>>) {
  return snapshot.docs.map((item) => normalizeTask({ ...(item.data() as Omit<Task, 'id'>), id: item.id }));
}

function mergeAndSortTasks(owned: Task[], shared: Task[]) {
  const byId = new Map<string, Task>();
  owned.forEach((task) => byId.set(task.id, task));
  shared.forEach((task) => byId.set(task.id, task));
  return sortTasksByHierarchy(Array.from(byId.values()));
}

function getScopedExecutionsQuery() {
  return query(collectionGroup(requireDb(), 'executions'), orderBy('date', 'desc'));
}

function sortExecutions(executions: Execution[]) {
  return executions.slice().sort((left, right) => {
    const leftKey = left.createdAt ?? `${left.date}T00:00:00.000Z`;
    const rightKey = right.createdAt ?? `${right.date}T00:00:00.000Z`;
    return rightKey.localeCompare(leftKey);
  });
}

function sanitizeFirestoreValue<T>(value: T): T {
  if (value === undefined) {
    return undefined as T;
  }

  if (Array.isArray(value)) {
    return value
      .map((item) => sanitizeFirestoreValue(item))
      .filter((item) => item !== undefined) as T;
  }

  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .map(([key, item]) => [key, sanitizeFirestoreValue(item)] as const)
      .filter(([, item]) => item !== undefined);

    return Object.fromEntries(entries) as T;
  }

  return value;
}

export async function getTasks(): Promise<Task[]> {
  const ownerId = getCurrentOwnerId();
  const email = getCurrentEmail();
  const [ownedSnapshot, sharedSnapshot] = await Promise.all([
    getDocs(getOwnedTasksQuery(ownerId)),
    email ? getDocs(getSharedTasksQuery(email)) : Promise.resolve(null),
  ]);

  return mergeAndSortTasks(
    mapTaskSnapshot(ownedSnapshot),
    sharedSnapshot ? mapTaskSnapshot(sharedSnapshot) : []
  );
}

export function subscribeTasks(onData: (tasks: Task[]) => void, onError?: (error: Error) => void, includeTools = false, includeHidden = false) {
  const ownerId = getCurrentOwnerId();
  const email = getCurrentEmail();
  let ownedTasks: Task[] = [];
  let sharedTasks: Task[] = [];

  const emit = () => onData(mergeAndSortTasks(ownedTasks, sharedTasks).filter((task)=>(includeTools||!task.toolOnly)&&(includeHidden||!task.hidden)));

  const stopOwned = onSnapshot(
    getOwnedTasksQuery(ownerId),
    (snapshot) => {
      ownedTasks = mapTaskSnapshot(snapshot);
      emit();
    },
    (error) => onError?.(error)
  );

  if (!email) {
    emit();
    return stopOwned;
  }

  const stopShared = onSnapshot(
    getSharedTasksQuery(email),
    (snapshot) => {
      sharedTasks = mapTaskSnapshot(snapshot);
      emit();
    },
    (error) => onError?.(error)
  );

  return () => {
    stopOwned();
    stopShared();
  };
}

export function subscribeTasksForDate(
  date: string,
  onData: (tasks: Task[]) => void,
  onError?: (error: Error) => void
) {
  return subscribeTasks(
    (tasks) => onData(tasks.filter((task) => isTaskActiveOnDate(task, date))),
    onError
  );
}

export async function getTaskById(taskId: string): Promise<Task | undefined> {
  const firestore = requireDb();
  const snapshot = await getDoc(doc(firestore, 'tasks', taskId));
  if (!snapshot.exists()) return undefined;

  return normalizeTask({ ...(snapshot.data() as Omit<Task, 'id'>), id: snapshot.id });
}

export function subscribeTaskById(
  taskId: string,
  onData: (task: Task | undefined) => void,
  onError?: (error: Error) => void
) {
  const firestore = requireDb();
  return onSnapshot(
    doc(firestore, 'tasks', taskId),
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(undefined);
        return;
      }

      const task = normalizeTask({ ...(snapshot.data() as Omit<Task, 'id'>), id: snapshot.id });
      onData(task);
    },
    (error) => onError?.(error)
  );
}

export async function getTasksForDate(date: string): Promise<Task[]> {
  const tasks = await getTasks();
  return tasks.filter((task) => isTaskActiveOnDate(task, date));
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as T;
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([, item]) => item !== undefined)
        .map(([key, item]) => [key, stripUndefinedDeep(item)]),
    ) as T;
  }
  return value;
}

export async function saveTask(form: TaskFormValues): Promise<Task> {
  const task = createTaskFromForm(form);
  const ownerId = getCurrentOwnerId();
  const firestore = requireDb();

  if (form.id) {
    const existingTask = await getTaskById(form.id);
    if (!existingTask) {
      throw new Error('Tache introuvable.');
    }
    const canEdit = canCurrentUserWriteTask(existingTask);
    if (!canEdit) {
      throw new Error('Seul le proprietaire ou un collaborateur autorise peut modifier cette Ling.');
    }
    const preserveMode = task.trackingType === existingTask.trackingType;
    const existingMode = existingTask.valueConfig.intervalMode ?? 'numeric';
    const existingEvolution = existingTask.valueConfig.evolutionMode ?? 'steps';
    const changesMode = preserveMode && (
      (task.trackingType === 'simple' && form.intervalMode && form.intervalMode !== existingMode) ||
      (task.trackingType === 'evolution' && form.evolutionMode && form.evolutionMode !== existingEvolution)
    );
    if (changesMode) {
      const history = await getDocs(collection(firestore, 'tasks', form.id, 'executions'));
      if (!history.empty) throw new Error('Créez une nouvelle Ling pour changer de mode et conserver le sens de vos anciennes exécutions.');
    }
    const basePayload = {
      ...mergeTaskUpdate(existingTask, task),
      ...(existingTask.engagementPlanVersionId
        ? {
            engagementPlanVersionId: existingTask.engagementPlanVersionId,
            engagementPlanVersion: existingTask.engagementPlanVersion,
          }
        : {}),
    };
    const taskPayload =
      existingTask.ownerId === ownerId
        ? basePayload
        : (({ sharedWithEmails: _sharedWithEmails, sharedWithWriteEmails: _sharedWithWriteEmails, sharedWithAccessModes: _sharedWithAccessModes, ...safePayload }) => safePayload)(basePayload);
    await updateDoc(doc(firestore, 'tasks', form.id), stripUndefinedDeep(taskPayload));
    return { ...taskPayload, id: form.id };
  }

  const { id: _ignoredId, ...taskPayload } = { ...task, ownerId };
  const safeTaskPayload = stripUndefinedDeep(taskPayload);
  const reference = await addDoc(collection(firestore, 'tasks'), safeTaskPayload);
  return { ...safeTaskPayload, id: reference.id };
}

export async function inviteTaskMember(
  taskId: string,
  email: string,
  access: 'read' | 'write' = 'read',
): Promise<void> {
  const normalized = email.trim().toLowerCase();
  if (!normalized || !normalized.includes('@')) throw new Error('Adresse e-mail invalide.');
  const task = await getTaskById(taskId);
  if (!task) throw new Error('Ling introuvable.');
  if (!canCurrentUserWriteTask(task)) throw new Error('Vous n’avez pas les droits pour partager cette Ling.');
  const emails = task.sharedWithEmails ?? [];
  if (emails.map((item) => item.toLowerCase()).includes(normalized)) return;
  const modes = emails.map((_, index) => task.sharedWithAccessModes?.[index] ?? 'read');
  const firestore = requireDb();
  await updateDoc(doc(firestore, 'tasks', taskId), {
    sharedWithEmails: [...emails, normalized],
    sharedWithAccessModes: [...modes, access],
  });
}

export async function detachLingFromProgram(taskId: string): Promise<void> {
  const firestore = requireDb();
  await updateDoc(doc(firestore, 'tasks', taskId), {
    parentTaskId: deleteField(),
    programId: deleteField(),
    lingRole: deleteField(),
    legacyProgramMotherId: deleteField(),
  });
}

export async function duplicateLing(task: Task, title?: string): Promise<Task> {
  const form = taskToForm(task);
  form.id = undefined;
  form.title = (title || `${task.title} — copie`).trim();
  const created = await saveTask(form);
  if (task.folderId) {
    const firestore = requireDb();
    await updateDoc(doc(firestore, 'tasks', created.id), { folderId: task.folderId });
    return { ...created, folderId: task.folderId };
  }
  return created;
}

/**
 * Transforme une Calcul list en une NOUVELLE Ling Calcul pointage (duplication) :
 * chaque ligne devient un élément à pointer, les exécutions ne sont pas copiées.
 * L'originale est conservée, ou archivée si demandé (jamais supprimée ici).
 */
export async function transformListToPointage(
  task: Task,
  lines: string[],
  title: string,
  archiveOriginal: boolean,
): Promise<Task> {
  if (!lines.length) throw new Error('La liste est vide : ajoutez au moins une ligne avant de la transformer.');
  const form = taskToForm(task);
  form.id = undefined;
  form.title = (title || `${task.title} · pointage`).trim();
  form.trackingType = 'pointage_calculation';
  form.listItems = lines.map((line) => line.replace(/,/g, ' ').trim()).filter(Boolean).join(', ');
  form.pointageAllowPartial = true;
  const created = await saveTask(form);
  const firestore = requireDb();
  if (task.folderId) {
    await updateDoc(doc(firestore, 'tasks', created.id), { folderId: task.folderId });
  }
  if (archiveOriginal) {
    await updateDoc(doc(firestore, 'tasks', task.id), sanitizeFirestoreValue({ archived: true }));
  }
  return task.folderId ? { ...created, folderId: task.folderId } : created;
}

/**
 * Relancer une Ling terminée : une nouvelle Ling, mêmes réglages, sans ses exécutions. L'ancienne garde son rapport de clôture.
 */
export async function relaunchLing(task: Task, plan: { startDate: string; endDate: string; targetValue: number; times?: string[] }): Promise<Task> {
  const form = taskToForm(task);
  form.id = undefined;
  form.startDate = plan.startDate; form.endDate = plan.endDate;
  form.targetValue = String(plan.targetValue);
  form.status = 'planned'; form.archived = false;
  form.coverImageUri = task.coverImageUri ?? '';
  if (task.reporting?.dueTime) form.dueTime = task.reporting.dueTime;
  if (plan.times) { form.executionTimes = plan.times.join(', '); form.executionPreciseTimeEnabled = plan.times.length > 0; if (task.trackingType === 'execution' && plan.times.length) form.pointageTarget = String(plan.times.length); }
  const created = await saveTask(form);
  const extra = stripUndefinedDeep({
    relaunchedFromId: task.id, followLevel: task.followLevel, followPeriod: task.followPeriod, timeToleranceMin: task.timeToleranceMin, rhythmCarry: task.rhythmCarry,
    dayThreshold: task.dayThreshold, trackingLevel: task.trackingLevel, folderId: task.folderId, hourTracking: task.hourTracking,
    reporting: { ...task.reporting }, valueConfig: { ...task.valueConfig, ...created.valueConfig, ...(plan.times ? { executionTimes: plan.times } : {}) },
  }) as Partial<Task>;
  await updateDoc(doc(requireDb(), 'tasks', created.id), extra);
  return { ...created, ...extra };
}

/** Prolonger une Ling terminée : nouvelle date de fin. Les jours passés depuis l'ancienne fin comptent comme une pause, pas comme des jours manqués. */
export async function extendLing(task: Task, endDate: string, today: string): Promise<void> {
  const length = countDays(task.startDate, task.endDate);
  const next = countDays(task.startDate, endDate);
  const total = !['chronometer', 'pointage', 'pointage_calculation', 'list_calculated', 'rechute'].includes(task.trackingType)
    && !(task.trackingType === 'valeur_simple' && task.valueConfig?.valueEntryMode && task.valueConfig.valueEntryMode !== 'realized')
    && !(task.trackingType === 'execution' && ['once', ''].includes(task.reporting?.frequency ?? 'once'));
  const stopped = task.engagementState === 'ended' && task.closedAt ? task.closedAt.slice(0, 10) : '';
  const lastDay = stopped && stopped < task.endDate ? stopped : task.endDate;
  const gapStart = new Date(Date.parse(`${lastDay}T12:00:00Z`) + 86400000).toISOString().slice(0, 10);
  await updateTaskEngagement(task.id, {
    endDate, engagementState: 'active', status: 'in_progress', closedAt: '', outcomePercent: null as never,
    ...(gapStart < today ? { suspensions: [...(task.suspensions ?? []), { startDate: gapStart, endDate: today, reason: 'Entre la fin et la prolongation' }] } : {}),
  });
  await updateDoc(doc(requireDb(), 'tasks', task.id), {
    ...(total && task.targetValue > 0 ? { targetValue: Math.round(task.targetValue * next / length * 100) / 100 } : {}),
    'valueConfig.durationDays': next,
    ...(total && task.valueConfig?.pointageTarget && task.trackingType === 'chronocompta' ? { 'valueConfig.pointageTarget': Math.round(task.valueConfig.pointageTarget * next / length) } : {}),
  });
}
const countDays = (a: string, b: string) => Math.max(1, Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000) + 1);

export async function updateTaskValueConfig(
  taskId: string,
  currentValueConfig: NonNullable<Task['valueConfig']>,
  patch: Partial<NonNullable<Task['valueConfig']>>,
) {
  const firestore = requireDb();
  const mergedValueConfig = { ...currentValueConfig, ...patch };
  await updateDoc(
    doc(firestore, 'tasks', taskId),
    sanitizeFirestoreValue({ valueConfig: mergedValueConfig }),
  );
}

export async function updateTaskFields(
  taskId: string,
  patch: Partial<Pick<Task, 'groupId' | 'pinned' | 'category' | 'archived' | 'toolOnly' | 'targetValue' | 'hourTracking' | 'trackingLevel' | 'dayThreshold' | 'followLevel' | 'timeToleranceMin' | 'followPeriod' | 'scheduleWindows' | 'rhythmCarry' | 'appearance' | 'reporting' | 'closingNote' | 'relaunchedFromId' | 'requireJustificationOnLate'>>
) {
  const task = await getTaskById(taskId);
  if (!task) {
    throw new Error('Tache introuvable.');
  }
  if (!canCurrentUserWriteTask(task)) {
    throw new Error('Vous n avez pas les droits pour modifier cette Ling.');
  }

  const firestore = requireDb();
  await updateDoc(doc(firestore, 'tasks', taskId), sanitizeFirestoreValue(patch));
}

export async function updateTaskEngagement(
  taskId: string,
  patch: Partial<Pick<Task, 'engagementState' | 'suspensions' | 'endDate' | 'status' | 'outcomePercent' | 'closedAt'>>,
) {
  const task = await getTaskById(taskId);
  if (!task) throw new Error('Tache introuvable.');
  if (!canCurrentUserWriteTask(task)) throw new Error('Droits insuffisants.');
  const firestore = requireDb();
  await updateDoc(doc(firestore, 'tasks', taskId), sanitizeFirestoreValue(patch));
}

export async function updateTaskScheduleRules(
  taskId: string,
  rules: ScheduleRule[],
  log: RuleLogEntry,
) {
  const task = await getTaskById(taskId);
  if (!task) throw new Error('Tache introuvable.');
  if (!canCurrentUserWriteTask(task)) throw new Error('Droits insuffisants.');
  const firestore = requireDb();
  await updateDoc(
    doc(firestore, 'tasks', taskId),
    sanitizeFirestoreValue({ scheduleRules: rules, scheduleRulesLog: [...(task.scheduleRulesLog ?? []), log].slice(-200) }),
  );
}

export async function deleteTask(taskId: string) {
  const task = await getTaskById(taskId);
  if (!task) {
    throw new Error('Tache introuvable.');
  }
  if (!canCurrentUserWriteTask(task)) {
    throw new Error('Vous n avez pas les droits pour supprimer cette Ling.');
  }

  const firestore = requireDb();
  const currentUser = requireCurrentUser();
  const executionSnapshot = await getDocs(
    query(collectionGroup(firestore, 'executions'), where('taskId', '==', taskId))
  );

  for (let index = 0; index < executionSnapshot.docs.length; index += 400) {
    const batch = writeBatch(firestore);
    executionSnapshot.docs.slice(index, index + 400).forEach((item) => {
      batch.delete(item.ref);
    });
    await batch.commit();
  }

  const deletionLogRef = doc(collection(firestore, 'users', currentUser.uid, 'deletedTasks'));
  const deletionBatch = writeBatch(firestore);
  deletionBatch.set(deletionLogRef, {
    deletedAt: new Date().toISOString(),
    ownerId: currentUser.uid,
    taskId,
    taskTitle: task.title,
  });
  deletionBatch.delete(doc(firestore, 'tasks', taskId));
  await deletionBatch.commit();
}

export function subscribeDeletedTasksCount(
  onData: (count: number) => void,
  onError?: (error: Error) => void
) {
  const currentUser = getCurrentUser();
  if (!currentUser) {
    onData(0);
    return () => {};
  }

  const firestore = requireDb();
  return onSnapshot(
    collection(firestore, 'users', currentUser.uid, 'deletedTasks'),
    (snapshot) => onData(snapshot.size),
    (error) => onError?.(error)
  );
}

export async function getExecutionsForTask(taskId: string): Promise<Execution[]> {
  const firestore = requireDb();
  const snapshot = await getDocs(query(collection(firestore, 'tasks', taskId, 'executions'), orderBy('date', 'desc')));
  return sortExecutions(snapshot.docs.map((item) => item.data() as Execution));
}

export function subscribeExecutionsForTask(
  taskId: string,
  onData: (executions: Execution[]) => void,
  onError?: (error: Error) => void
) {
  const firestore = requireDb();
  return onSnapshot(
    query(collection(firestore, 'tasks', taskId, 'executions'), orderBy('date', 'desc')),
    (snapshot) => onData(sortExecutions(snapshot.docs.map((item) => item.data() as Execution))),
    (error) => onError?.(error)
  );
}

export async function saveExecution(
  taskId: string,
  execution: Omit<Execution, 'taskId' | 'id' | 'ownerId'>,
  options?: { executionId: string },
): Promise<Execution> {
  const task = await getTaskById(taskId);
  if (!task) {
    throw new Error('Tache introuvable.');
  }
  if (!canCurrentUserWriteTask(task)) {
    throw new Error('Vous n avez pas les droits pour modifier cette Ling.');
  }
  const currentUser = requireCurrentUser();
  const payload: Execution = {
    id: options?.executionId ?? createId('exec'),
    taskId,
    ownerId: currentUser.uid,
    ownerEmail: currentUser.email?.trim().toLowerCase(),
    ownerDisplayName: currentUser.displayName?.trim() || undefined,
    createdAt: execution.createdAt ?? new Date().toISOString(),
    focusReference: focusReference(task),
    ...execution,
    source: execution.source ?? 'manual',
  };
  const firestore = requireDb();
  const sanitizedPayload = sanitizeFirestoreValue(payload);
  const reference = doc(firestore, 'tasks', taskId, 'executions', payload.id);
  if (options) {
    const existing = (snapshot: Awaited<ReturnType<typeof getDoc>>) => {
      if (snapshot.exists()) {
        const previous = snapshot.data() as Execution;
        if (previous.ownerId !== currentUser.uid) throw new Error('Cette exécution appartient à un autre compte.');
        return previous;
      }
    };
    const browserLocks = typeof window !== 'undefined' ? window.navigator.locks : undefined;
    // Le brouillon du chrono est local à cet appareil. Le verrou couvre aussi les autres onglets.
    const saved = browserLocks ? await browserLocks.request(`ling-execution:${taskId}:${payload.id}`, async () => {
      const previous = existing(await getDocFromServer(reference));
      if (previous) return previous;
      await setDoc(reference, sanitizedPayload);
      return sanitizedPayload as Execution;
    }) : await runTransaction(firestore, async (transaction) => {
      const previous = existing(await transaction.get(reference));
      if (previous) return previous;
      transaction.set(reference, sanitizedPayload);
      return sanitizedPayload as Execution;
    });
    await refreshTaskStatus(taskId);
    return saved;
  }
  await setDoc(reference, sanitizedPayload);
  await refreshTaskStatus(taskId);
  return sanitizedPayload as Execution;
}

export async function saveExecutionForMember(
  taskId: string,
  member: { userId?: string; email: string; displayName?: string },
  execution: Omit<Execution, 'taskId' | 'id' | 'ownerId'>,
): Promise<Execution> {
  const task = await getTaskById(taskId);
  if (!task) throw new Error('Tache introuvable.');
  const currentUser = requireCurrentUser();
  const isSelf = Boolean(member.userId && member.userId === currentUser.uid);
  if (task.ownerId !== currentUser.uid && !isSelf) {
    throw new Error('Seul le superviseur peut saisir pour un autre membre.');
  }
  if (!canCurrentUserWriteTask(task)) {
    throw new Error('Vous n avez pas les droits pour modifier cette Ling.');
  }
  const payload: Execution = {
    id: createId('exec'),
    taskId,
    ownerId: member.userId || 'group-member',
    ownerEmail: member.email.trim().toLowerCase(),
    ownerDisplayName: member.displayName?.trim() || undefined,
    enteredById: currentUser.uid,
    enteredByName: currentUser.displayName?.trim() || currentUser.email || undefined,
    createdAt: execution.createdAt ?? new Date().toISOString(),
    ...execution,
    source: execution.source ?? 'group',
  };
  const firestore = requireDb();
  await setDoc(
    doc(firestore, 'tasks', taskId, 'executions', payload.id),
    sanitizeFirestoreValue(payload),
  );
  await refreshTaskStatus(taskId);
  return payload;
}

export async function updateExecutionJustification(
  taskId: string,
  executionId: string,
  justification: string,
): Promise<void> {
  const firestore = requireDb();
  await updateDoc(
    doc(firestore, 'tasks', taskId, 'executions', executionId),
    sanitizeFirestoreValue({
      justification: justification.trim(),
      justificationAt: new Date().toISOString(),
      justificationRequired: true,
    }),
  );
}

export async function replaceExecution(
  taskId: string,
  executionId: string,
  execution: Omit<Execution, 'taskId' | 'id' | 'ownerId'>
): Promise<Execution> {
  const task = await getTaskById(taskId);
  if (!task) {
    throw new Error('Tache introuvable.');
  }
  if (!canCurrentUserWriteTask(task)) {
    throw new Error('Vous n avez pas les droits pour modifier cette Ling.');
  }
  const currentUser = requireCurrentUser();
  const payload: Execution = {
    id: executionId,
    taskId,
    ownerId: currentUser.uid,
    ownerEmail: currentUser.email?.trim().toLowerCase(),
    ownerDisplayName: currentUser.displayName?.trim() || undefined,
    createdAt: execution.createdAt ?? new Date().toISOString(),
    ...execution,
  };
  const firestore = requireDb();
  const sanitizedPayload = sanitizeFirestoreValue(payload);
  await setDoc(doc(firestore, 'tasks', taskId, 'executions', executionId), sanitizedPayload);
  await refreshTaskStatus(taskId);
  return sanitizedPayload as Execution;
}

export async function deleteExecution(taskId: string, executionId: string) {
  const task = await getTaskById(taskId);
  if (!task) {
    throw new Error('Tache introuvable.');
  }
  if (!canCurrentUserWriteTask(task)) {
    throw new Error('Vous n avez pas les droits pour modifier cette Ling.');
  }
  const firestore = requireDb();
  await deleteDoc(doc(firestore, 'tasks', taskId, 'executions', executionId));
  await refreshTaskStatus(taskId);
}

export async function updateExecution(
  taskId: string,
  executionId: string,
  patch: Partial<Omit<Execution, 'id' | 'taskId' | 'ownerId'>>
) {
  const task = await getTaskById(taskId);
  if (!task) {
    throw new Error('Tache introuvable.');
  }
  if (!canCurrentUserWriteTask(task)) {
    throw new Error('Vous n avez pas les droits pour modifier cette Ling.');
  }
  const firestore = requireDb();
  await updateDoc(
    doc(firestore, 'tasks', taskId, 'executions', executionId),
    sanitizeFirestoreValue(patch),
  );
  await refreshTaskStatus(taskId);
}

export async function revisePointage(task: Task, previous: Execution, patch: Partial<Execution>) {
  if (!canCurrentUserWriteTask(task) || previous.taskId !== task.id || previous.trackingType !== 'pointage') {
    throw new Error('Ce pointage ne peut pas être modifié.');
  }
  const next = sanitizeFirestoreValue({ ...patch, focusReference: focusReference(task) });
  const changes = (saved: Execution) => ({
    ...next,
    pointageResponses: patch.pointageResponses ?? deleteField(),
    pointageCheckedItems: patch.pointageCheckedItems ?? deleteField(),
    pointageCheckChanges: patch.pointageCheckChanges ?? deleteField(),
    pointageComment: patch.pointageComment ?? deleteField(),
    note: patch.note ?? deleteField(),
    justification: patch.justification ?? deleteField(),
    pointageDelta: patch.pointageDelta ?? deleteField(),
    pointageRhythm: patch.pointageRhythm ?? deleteField(),
    quickSource: patch.quickSource ?? deleteField(),
    pointageResponseChanges: patch.pointageResponseChanges ?? deleteField(),
    pointageRevisions: arrayUnion(sanitizeFirestoreValue(snapshotPointage(saved))),
  });
  await withPointageRevision(task, previous, changes);
  await refreshTaskStatus(task.id);
}

async function withPointageRevision(task: Task, previous: Execution, changes: (saved: Execution) => Record<string, unknown>) {
  if (!canCurrentUserWriteTask(task) || previous.taskId !== task.id || previous.trackingType !== 'pointage') {
    throw new Error('Ce pointage ne peut pas être modifié.');
  }
  const db = requireDb();
  const ref = doc(db, 'tasks', task.id, 'executions', previous.id);
  const read = (snapshot: Awaited<ReturnType<typeof getDoc>>) => {
    const saved = snapshot.data() as Execution | undefined;
    if (!saved || snapshotPointage(saved).validatedAt !== snapshotPointage(previous).validatedAt) {
      throw new Error('Le pointage a changé. Rouvrez-le pour poursuivre sur la dernière version.');
    }
    return saved;
  };
  const locks = typeof window === 'undefined' ? undefined : window.navigator.locks;
  if (locks) {
    await locks.request('ling-pointage:' + task.id + ':' + previous.id, async () => {
      await updateDoc(ref, changes(read(await getDocFromServer(ref))));
    });
    return;
  }
  await runTransaction(db, async (transaction) => { transaction.update(ref, changes(read(await transaction.get(ref)))); });
}

export async function sendPointageReport(task: Task, report: Execution) {
  await withPointageRevision(task, report, (current) => {
    if (current.justificationRequired && !current.justification?.trim()) throw new Error('Le motif du retard est requis.');
    return { reportStatus: 'saved' };
  });
}

export async function getExecutionFeedForDate(date: string): Promise<ExecutionFeedItem[]> {
  const tasks = await getTasksForDate(date);
  const items = await Promise.all(tasks.map(async (task) => ({ task, execution: await getExecutionByDate(task.id, date) })));
  return items;
}

export async function getAllExecutions(): Promise<Execution[]> {
  const snapshot = await getDocs(getScopedExecutionsQuery());
  return snapshot.docs.map((item) => item.data() as Execution);
}

export function subscribeAllExecutions(
  onData: (executions: Execution[]) => void,
  onError?: (error: Error) => void
) {
  return onSnapshot(
    getScopedExecutionsQuery(),
    (snapshot) => onData(sortExecutions(snapshot.docs.map((item) => item.data() as Execution))),
    (error) => onError?.(error)
  );
}

async function getExecutionByDate(taskId: string, date: string): Promise<Execution | undefined> {
  const firestore = requireDb();
  const snapshot = await getDoc(doc(firestore, 'tasks', taskId, 'executions', date));
  if (!snapshot.exists()) return undefined;

  return snapshot.data() as Execution;
}

export function subscribeExecutionFeedForDate(
  date: string,
  onData: (items: ExecutionFeedItem[]) => void,
  onError?: (error: Error) => void
) {
  const firestore = requireDb();

  let tasks: Task[] = [];
  let executions: Execution[] = [];

  const emit = () => {
    const visibleTasks = tasks.filter((task) => isTaskActiveOnDate(task, date));
    onData(
      visibleTasks.map((task) => ({
        task,
        execution: sortExecutions(executions).find((item) => item.taskId === task.id && item.date === date),
      }))
    );
  };

  const stopTasks = subscribeTasks(
    (items) => {
      tasks = items;
      emit();
    },
    onError
  );

  const stopExecutions = onSnapshot(
    query(collectionGroup(firestore, 'executions'), where('date', '==', date)),
    (snapshot) => {
      executions = snapshot.docs.map((item) => item.data() as Execution);
      emit();
    },
    (error) => onError?.(error)
  );

  return () => {
    stopTasks();
    stopExecutions();
  };
}

async function refreshTaskStatus(taskId: string) {
  const firestore = requireDb();
  const task = await getTaskById(taskId);
  if (!task) return;
  if (task.ownerId !== getCurrentOwnerId()) return;
  if (task.trackingType === 'rechute' || task.toolOnly) return;

  const executions = await getExecutionsForTask(taskId);
  const aggregate = executions.reduce((total, item) => total + getExecutionEffectiveValue(item), 0);
  const nextStatus = aggregate >= task.targetValue ? 'completed' : executions.length > 0 ? 'in_progress' : task.status;
  await updateDoc(doc(firestore, 'tasks', taskId), { status: nextStatus });
}

export function createExecutionDraft(taskId: string): Execution {
  const currentUser = requireCurrentUser();
  return {
    id: createId('exec'),
    taskId,
    ownerId: currentUser.uid,
    ownerEmail: currentUser.email?.trim().toLowerCase(),
    ownerDisplayName: currentUser.displayName?.trim() || undefined,
    date: todayKey(),
    createdAt: new Date().toISOString(),
    status: 'pending',
    value: 0,
    trackingType: 'simple',
  };
}
