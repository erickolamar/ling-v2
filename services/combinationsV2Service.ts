import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';

import { requireCurrentUser } from '@/services/authService';
import { getTaskById, saveExecution } from '@/services/tasksService';
import { requireDb } from '@/firebaseConfig';
import { createId, dateToKey } from '@/utils/date';
import type { Combination, Execution, Task } from '@/utils/types';
import {
  COMBINATION_SCHEMA_VERSION,
  planLegacyCombinationMigration,
  type CombinationMemberV2,
  type CombinationRelationV2,
  type CombinationSessionV2,
  type LegacyMigrationPlan,
} from '@/utils/reformV2';

function ownerId() {
  return requireCurrentUser().uid;
}

export async function migrateCombinationToV2(combinationId: string): Promise<LegacyMigrationPlan> {
  const firestore = requireDb();
  const combinationRef = doc(firestore, 'combinations', combinationId);
  const snapshot = await getDoc(combinationRef);
  if (!snapshot.exists()) throw new Error('Combinaison introuvable.');
  const data = snapshot.data();
  if (data.ownerId !== ownerId()) throw new Error('Cette migration est réservée au propriétaire.');
  const combination = {
    id: combinationId,
    ownerId: String(data.ownerId ?? ''),
    name: String(data.name ?? 'Combinaison'),
    description: String(data.description ?? ''),
    memberIds: Array.isArray(data.memberIds) ? data.memberIds.map(String) : [],
    taskId: typeof data.taskId === 'string' ? data.taskId : undefined,
    primaryTaskId: typeof data.primaryTaskId === 'string' ? data.primaryTaskId : undefined,
    createdAt: String(data.createdAt ?? new Date().toISOString()),
    updatedAt: String(data.updatedAt ?? new Date().toISOString()),
  } as Combination;
  const tasks = await getDocs(query(collection(firestore, 'tasks'), where('ownerId', '==', ownerId())));
  const taskRows = tasks.docs.map((item) => ({ id: item.id, ...item.data() } as Task));
  const members = combination.memberIds
    .map((id) => taskRows.find((task) => task.id === id))
    .filter((task): task is Task => Boolean(task));
  const executions = combination.taskId
    ? (await getDocs(collection(firestore, 'tasks', combination.taskId, 'executions'))).docs.map((item) => ({ id: item.id, ...item.data() } as Execution))
    : [];
  const plan = planLegacyCombinationMigration(combination, members, executions);

  const batch = writeBatch(firestore);
  plan.members.forEach((member) => {
    batch.set(doc(firestore, 'combinations', combinationId, 'members', member.taskId), member);
  });
  plan.relations.forEach((relation) => {
    batch.set(doc(firestore, 'combinations', combinationId, 'relations', relation.id), relation);
  });
  batch.update(combinationRef, {
    schemaVersion: COMBINATION_SCHEMA_VERSION,
    migratedAt: new Date().toISOString(),
    legacyNonDetaille: plan.legacyValues,
    legacyWarnings: plan.warnings,
  });
  await batch.commit();
  return plan;
}

export async function migrateAllCombinationsToV2(): Promise<{ migrated: number; plans: LegacyMigrationPlan[] }> {
  const firestore = requireDb();
  const snapshot = await getDocs(query(collection(firestore, 'combinations'), where('ownerId', '==', ownerId())));
  const plans: LegacyMigrationPlan[] = [];
  for (const row of snapshot.docs) {
    if (row.data().schemaVersion === COMBINATION_SCHEMA_VERSION) continue;
    plans.push(await migrateCombinationToV2(row.id));
  }
  return { migrated: plans.length, plans };
}

export function subscribeCombinationMembersV2(
  combinationId: string,
  onData: (members: CombinationMemberV2[]) => void,
  onError?: (error: Error) => void,
) {
  const firestore = requireDb();
  return onSnapshot(
    query(collection(firestore, 'combinations', combinationId, 'members'), orderBy('order', 'asc')),
    (snapshot) => onData(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as CombinationMemberV2))),
    (error) => onError?.(error),
  );
}

export function subscribeCombinationRelationsV2(
  combinationId: string,
  onData: (relations: CombinationRelationV2[]) => void,
  onError?: (error: Error) => void,
) {
  const firestore = requireDb();
  return onSnapshot(
    collection(firestore, 'combinations', combinationId, 'relations'),
    (snapshot) => onData(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as CombinationRelationV2))),
    (error) => onError?.(error),
  );
}

export function subscribeCombinationSessionsV2(
  combinationId: string,
  onData: (sessions: CombinationSessionV2[]) => void,
  onError?: (error: Error) => void,
) {
  const firestore = requireDb();
  return onSnapshot(
    query(collection(firestore, 'combinations', combinationId, 'sessions'), orderBy('startedAt', 'desc')),
    (snapshot) => onData(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as CombinationSessionV2))),
    (error) => onError?.(error),
  );
}

export async function addCombinationRelationV2(
  combinationId: string,
  input: Omit<CombinationRelationV2, 'id' | 'combinationId' | 'version'>,
): Promise<CombinationRelationV2> {
  const firestore = requireDb();
  const relation: CombinationRelationV2 = {
    ...input,
    id: createId('relation'),
    combinationId,
    version: 1,
  };
  await setDoc(doc(firestore, 'combinations', combinationId, 'relations', relation.id), relation);
  return relation;
}

export async function deleteCombinationRelationV2(combinationId: string, relationId: string): Promise<void> {
  const firestore = requireDb();
  await deleteDoc(doc(firestore, 'combinations', combinationId, 'relations', relationId));
}

export async function startCombinationSession(
  combinationId: string,
  actorId: string,
  commandId = createId('session'),
): Promise<CombinationSessionV2> {
  const firestore = requireDb();
  const me = ownerId();
  if (me !== actorId) throw new Error('Impossible de démarrer une session pour un autre compte.');
  const record = await getDoc(doc(firestore, 'combinations', combinationId));
  if (!record.exists() || record.data().ownerId !== me) throw new Error('Cette combinaison n’est pas accessible en écriture.');
  const active = await getDocs(query(collection(record.ref, 'sessions'), where('status', '==', 'active')));
  const existing = active.docs.find((row) => row.data().actorId === me);
  if (existing) {
    const session = { ...existing.data(), id: existing.id } as CombinationSessionV2;
    await recordFusedSessionValues(combinationId, session, 'start', session.startedAt);
    return session;
  }
  const session: CombinationSessionV2 = {
    id: commandId,
    combinationId,
    startedAt: new Date().toISOString(),
    status: 'active',
    actorId,
    commandId,
  };
  await setDoc(doc(firestore, 'combinations', combinationId, 'sessions', commandId), session, { merge: true });
  await recordFusedSessionValues(combinationId, session, 'start', session.startedAt);
  return session;
}

export async function closeCombinationSession(combinationId: string, sessionId: string): Promise<void> {
  const firestore = requireDb();
  const reference = doc(firestore, 'combinations', combinationId, 'sessions', sessionId);
  const saved = await getDoc(reference);
  if (!saved.exists() || saved.data().actorId !== ownerId()) throw new Error('Cette session ne peut pas être clôturée.');
  if (saved.data().status === 'closed') return;
  await updateDoc(reference, {
    endedAt: new Date().toISOString(),
    status: 'closed',
  });
}

export async function saveCombinationSessionValues(combinationId: string, session: CombinationSessionV2, values: Record<string, number>) {
  const db = requireDb();
  const saved = await getDoc(doc(db, 'combinations', combinationId, 'sessions', session.id));
  if (!saved.exists() || saved.data().actorId !== ownerId()) throw new Error('Cette session ne peut pas être enregistrée.');
  if (saved.data().status === 'closed') return;
  const members = await getDocs(collection(db, 'combinations', combinationId, 'members'));
  const ids = new Set(members.docs.map((row) => row.data().taskId));
  const selected = await Promise.all(Object.entries(values).map(async ([id, value]) => {
    const task = ids.has(id) ? await getTaskById(id) : undefined;
    if (!task || !Number.isFinite(value)) throw new Error('Une valeur de la session est invalide.');
    return { task, value };
  }));
  for (const { task, value } of selected) {
    await saveExecution(task.id, { date: dateToKey(new Date()), value, status: task.trackingType === 'execution' && value === 0 ? 'not_done' : 'done',
      trackingType: task.trackingType, source: 'manual', sessionId: session.id }, { executionId: 'combo-' + session.id + '-' + task.id });
  }
  await recordFusedSessionValues(combinationId, session, 'end', new Date().toISOString());
  await closeCombinationSession(combinationId, session.id);
}

async function recordFusedSessionValues(combinationId: string, session: CombinationSessionV2, event: 'start' | 'end', at: string) {
  const db = requireDb();
  const snapshot = await getDocs(collection(db, 'combinations', combinationId, 'relations'));
  const targets = [...new Set(snapshot.docs.map((row) => row.data() as CombinationRelationV2)
    .filter((row) => row.type === 'fusion' && row.eventMode === event).map((row) => row.targetTaskId ?? row.sourceTaskId))];
  for (const id of targets) {
    const task = await getTaskById(id);
    if (!task) continue;
    const timeBased = task.trackingType === 'chronometer' || (task.trackingType === 'simple' && task.valueConfig.intervalMode === 'time');
    if (task.trackingType !== 'execution' && (!timeBased || event !== 'end')) continue;
    const elapsed = Math.max(0, Math.floor((Date.parse(at) - Date.parse(session.startedAt)) / 1000));
    await saveExecution(id, { date: dateToKey(new Date(at)), trackingType: task.trackingType, status: 'done',
      value: task.trackingType === 'execution' ? 1 : elapsed / 60, sessionId: session.id,
      ...(task.trackingType === 'execution' ? { executionValue: 1 } : {
        actualStartAt: session.startedAt, actualEndAt: at, durationSeconds: elapsed,
      }) }, { executionId: 'combo-fusion-' + session.id + '-' + id });
  }
}

export async function addCombinationMemberV2(
  combinationId: string,
  member: Omit<CombinationMemberV2, 'id' | 'combinationId'>,
) {
  const firestore = requireDb();
  const id = createId('member');
  await setDoc(doc(firestore, 'combinations', combinationId, 'members', id), {
    ...member,
    id,
    combinationId,
  });
  return id;
}
