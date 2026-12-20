import { doc, getDoc, writeBatch } from 'firebase/firestore';

import { requireDb } from '@/firebaseConfig';
import { requireCurrentUser } from '@/services/authService';
import { todayKey } from '@/utils/date';
import type { EngagementPlanConfig, StoredEngagementPlan } from '@/utils/engagementPlanModel';

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as T;
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([, entry]) => entry !== undefined)
        .map(([key, entry]) => [key, stripUndefinedDeep(entry)]),
    ) as T;
  }
  return value;
}

function normalizePlan(taskId: string, id: string, raw: Record<string, unknown>): StoredEngagementPlan {
  return {
    id,
    taskId,
    version: Number(raw.version ?? 1),
    status: raw.status === 'superseded' ? 'superseded' : 'active',
    effectiveFrom: String(raw.effectiveFrom ?? ''),
    createdAt: String(raw.createdAt ?? ''),
    createdBy: String(raw.createdBy ?? ''),
    ...(typeof raw.reason === 'string' ? { reason: raw.reason } : {}),
    config: raw.config as EngagementPlanConfig,
  };
}

export async function getActiveEngagementPlan(taskId: string): Promise<StoredEngagementPlan | null> {
  const firestore = requireDb();
  const taskSnapshot = await getDoc(doc(firestore, 'tasks', taskId));
  if (!taskSnapshot.exists()) return null;
  const versionId = taskSnapshot.data().engagementPlanVersionId;
  if (typeof versionId !== 'string' || !versionId) return null;
  const planSnapshot = await getDoc(doc(firestore, 'tasks', taskId, 'engagementPlans', versionId));
  if (!planSnapshot.exists()) return null;
  return normalizePlan(taskId, planSnapshot.id, planSnapshot.data() as Record<string, unknown>);
}

function validatePlan(config: EngagementPlanConfig) {
  if (!config || config.schemaVersion !== 1) throw new Error('Plan d’engagement invalide.');
  if (!Array.isArray(config.slots) || !config.slots.length) throw new Error('Le plan doit contenir au moins un créneau.');
  if (config.objective !== undefined && (!Number.isFinite(config.objective) || config.objective < 0)) {
    throw new Error('La cible globale doit être un nombre positif ou nul.');
  }
  for (const slot of config.slots) {
    if (!Number.isFinite(slot.target) || slot.target < 0) throw new Error('Une cible de créneau est invalide.');
  }
}

export async function saveEngagementPlanVersion(input: {
  taskId: string;
  config: EngagementPlanConfig;
  reason?: string;
  effectiveFrom?: string;
}): Promise<StoredEngagementPlan> {
  validatePlan(input.config);
  const user = requireCurrentUser();
  const firestore = requireDb();
  const taskRef = doc(firestore, 'tasks', input.taskId);
  const effectiveFrom = input.effectiveFrom || todayKey();
  const now = new Date().toISOString();

  // Lecture simple + batch : évite le batchGet des transactions, qui peut être
  // limité côté Firestore sur les connexions de test, tout en gardant les
  // trois écritures (ancienne version, nouvelle version, pointeur de Ling)
  // dans un seul commit.
  const taskSnapshot = await getDoc(taskRef);
  if (!taskSnapshot.exists()) throw new Error('Ling introuvable.');
  const rawTask = taskSnapshot.data() as Record<string, unknown>;
  const previousId = typeof rawTask.engagementPlanVersionId === 'string' ? rawTask.engagementPlanVersionId : '';
  const previousVersion = Number(rawTask.engagementPlanVersion ?? 0) || 0;
  const savedVersion = previousVersion + 1;
  const savedId = `v${savedVersion}`;
  const previousRef = previousId ? doc(firestore, 'tasks', input.taskId, 'engagementPlans', previousId) : null;
  const planRef = doc(firestore, 'tasks', input.taskId, 'engagementPlans', savedId);
  const batch = writeBatch(firestore);
  if (previousRef && previousId !== savedId) {
    batch.update(previousRef, { status: 'superseded', supersededAt: now });
  }
  batch.set(planRef, stripUndefinedDeep({
    taskId: input.taskId,
    version: savedVersion,
    status: 'active',
    effectiveFrom,
    createdAt: now,
    createdBy: user.uid,
    ...(input.reason?.trim() ? { reason: input.reason.trim() } : {}),
    config: input.config,
  }));
  batch.update(taskRef, {
    engagementPlanVersionId: savedId,
    engagementPlanVersion: savedVersion,
    // Le niveau de suivi du plan pilote aussi les tableaux de bord (lu sur la Ling, sans relire le plan).
    ...(input.config.disciplineLevel ? { followLevel: input.config.disciplineLevel } : {}),
    updatedAt: now,
  });
  await batch.commit();

  return {
    id: savedId,
    taskId: input.taskId,
    version: savedVersion,
    status: 'active',
    effectiveFrom,
    createdAt: now,
    createdBy: user.uid,
    ...(input.reason?.trim() ? { reason: input.reason.trim() } : {}),
    config: input.config,
  };
}
