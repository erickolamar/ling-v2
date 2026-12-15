import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore';

import { requireCurrentUser } from '@/services/authService';
import { requireDb } from '@/firebaseConfig';
import { saveExecution } from '@/services/tasksService';
import { todayKey } from '@/utils/date';
import type { Task } from '@/utils/types';

export type LegacyFixtureResult = {
  combinationId: string;
  combinationName: string;
  taskId: string;
  value: number;
};

export async function createLegacyNonDetailleFixture(): Promise<LegacyFixtureResult> {
  const firestore = requireDb();
  const ownerId = requireCurrentUser().uid;
  const combinations = await getDocs(
    query(collection(firestore, 'combinations'), where('ownerId', '==', ownerId)),
  );
  const candidate = combinations.docs.find((item) => typeof item.data().taskId === 'string');
  if (!candidate) {
    throw new Error('Aucune combinaison avec Ling mère disponible.');
  }
  const data = candidate.data();
  const taskId = String(data.taskId);
  const taskSnapshot = await getDoc(doc(firestore, 'tasks', taskId));
  if (!taskSnapshot.exists()) {
    throw new Error('Ling mère introuvable.');
  }
  const task = { id: taskSnapshot.id, ...taskSnapshot.data() } as Task;
  const value = 3;
  await saveExecution(taskId, {
    date: todayKey(),
    value,
    status: 'done',
    trackingType: task.trackingType,
    source: 'manual',
  });
  return {
    combinationId: candidate.id,
    combinationName: String(data.name ?? 'Combinaison'),
    taskId,
    value,
  };
}
