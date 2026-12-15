import { collection, doc, getDocs, query, where, writeBatch } from 'firebase/firestore';

import { requireCurrentUser } from '@/services/authService';
import { requireDb } from '@/firebaseConfig';
import { createId, todayKey } from '@/utils/date';
import { planLegacyProgramEditionMigration, type LegacyProgramMigrationPlan } from '@/utils/reformV2';
import { saveTask } from '@/services/tasksService';
import { createEmptyTaskForm, type Task } from '@/utils/types';

export type LegacyProgramMigrationResult = {
  migrated: number;
  createdProgramTaskIds: string[];
  plans: LegacyProgramMigrationPlan[];
  warnings: string[];
};

export async function migrateLegacyProgramEditions(): Promise<LegacyProgramMigrationResult> {
  const firestore = requireDb();
  const ownerId = requireCurrentUser().uid;
  const snapshot = await getDocs(query(collection(firestore, 'tasks'), where('ownerId', '==', ownerId)));
  const allTasks = snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as Task));
  const tasks = allTasks.filter((task) => task.programId && !task.legacyProgramMigratedAt);
  const plans = planLegacyProgramEditionMigration(tasks);
  const createdProgramTaskIds: string[] = [];
  const warnings: string[] = [];

  for (const plan of plans) {
    if (!plan.taskIds.length) continue;
    const existingMother = allTasks.find(
      (task) => task.trackingType === 'program'
        && task.legacyProgramId === plan.programId
        && task.lingRole === 'mother',
    );
    let motherId = existingMother?.id;
    if (!motherId) {
      const form = createEmptyTaskForm();
      form.title = plan.title;
      form.description = 'Programme migré depuis les anciennes éditions.';
      form.startDate = plan.startDate || todayKey();
      form.endDate = plan.endDate || plan.startDate || todayKey();
      form.trackingType = 'program';
      form.targetValue = String(plan.sessions.length);
      form.reportingFrequency = 'daily';
      form.reportingFrequencyPreset = 'daily';
      const mother = await saveTask(form);
      motherId = mother.id;
      createdProgramTaskIds.push(mother.id);
    } else {
      warnings.push(`${plan.title} : programme mère déjà présent, reprise sans doublon.`);
    }
    warnings.push(...plan.warnings.map((warning) => `${plan.title} : ${warning}`));

    const existingSessions = await getDocs(collection(firestore, 'tasks', motherId, 'programSessions'));
    const existingSources = new Set(
      existingSessions.docs.map((item) => item.data().sourceTaskId).filter((value): value is string => typeof value === 'string'),
    );
    const batch = writeBatch(firestore);
    batch.update(doc(firestore, 'tasks', motherId), {
      lingRole: 'mother',
      legacyProgramId: plan.programId,
    });
    plan.sessions.forEach((session, index) => {
      if (existingSources.has(session.sourceTaskId)) return;
      const id = createId('psession');
      batch.set(doc(firestore, 'tasks', motherId, 'programSessions', id), {
        id,
        programTaskId: motherId,
        index: index + 1,
        title: session.title,
        objective: session.objective,
        date: session.date,
        startTime: session.startTime,
        endTime: session.endTime,
        durationMinutes: session.durationMinutes,
        status: session.status,
        sourceTaskId: session.sourceTaskId,
      });
      batch.update(doc(firestore, 'tasks', session.sourceTaskId), {
        parentTaskId: motherId,
        programId: motherId,
        lingRole: 'sub',
        legacyProgramId: plan.programId,
        legacyProgramMotherId: motherId,
        legacyProgramMigratedAt: new Date().toISOString(),
      });
    });
    await batch.commit();
  }

  return {
    migrated: createdProgramTaskIds.length,
    createdProgramTaskIds,
    plans,
    warnings,
  };
}

export async function previewLegacyProgramEditions(): Promise<LegacyProgramMigrationPlan[]> {
  const firestore = requireDb();
  const ownerId = requireCurrentUser().uid;
  const snapshot = await getDocs(query(collection(firestore, 'tasks'), where('ownerId', '==', ownerId)));
  const tasks = snapshot.docs
    .map((item) => ({ id: item.id, ...item.data() } as Task))
    .filter((task) => task.programId && !task.legacyProgramMigratedAt);
  return planLegacyProgramEditionMigration(tasks);
}
