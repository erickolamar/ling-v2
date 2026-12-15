import {
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';

import { requireCurrentUser } from '@/services/authService';
import { getExecutionsForTask, getTaskById } from '@/services/tasksService';
import { programActivityResults } from '@/utils/programActivities';
import { requireDb } from '@/firebaseConfig';
import type { ProgramSessionEvent, ProgramSessionV2 } from '@/utils/reformV2';
import { generateProgramSessions, projectProgramSession, sessionProgress } from '@/utils/reformV2';

export async function createProgramSessions(
  programTaskId: string,
  input: Parameters<typeof generateProgramSessions>[0],
): Promise<ProgramSessionV2[]> {
  const firestore = requireDb();
  const generated = generateProgramSessions(input);
  if (!generated.length || generated.some((session) => session.durationMinutes <= 0)) throw new Error('Vérifiez les dates et les horaires des séances.');
  if (generated.length > 450) throw new Error('Limitez le programme à 450 séances.');
  const parent = doc(firestore, 'tasks', programTaskId);
  const existing = await getDocs(collection(parent, 'programSessions'));
  if (!existing.empty) return existing.docs.map((item) => projectProgramSession({ ...item.data(), id: item.id } as ProgramSessionV2));
  const batch = writeBatch(firestore);
  const sessions = generated.map((session) => {
    const id = session.id;
    const row = { ...session, id, programTaskId };
    batch.set(doc(firestore, 'tasks', programTaskId, 'programSessions', id), row);
    return row;
  });
  await batch.commit();
  return sessions;
}

export function subscribeProgramSessions(
  programTaskId: string,
  onData: (sessions: ProgramSessionV2[]) => void,
  onError?: (error: Error) => void,
) {
  const firestore = requireDb();
  return onSnapshot(
    query(collection(firestore, 'tasks', programTaskId, 'programSessions'), orderBy('index', 'asc')),
    (snapshot) => onData(snapshot.docs.map((item) => projectProgramSession({ ...item.data(), id: item.id } as ProgramSessionV2))),
    (error) => onError?.(error),
  );
}

export async function recordProgramSessionEvent(programTaskId: string, sessionId: string, event: ProgramSessionEvent) {
  const user = requireCurrentUser();
  const db = requireDb();
  const task = await getTaskById(programTaskId);
  if (!task || (task.ownerId !== user.uid && !task.sharedWithWriteEmails?.includes(user.email?.trim().toLowerCase() ?? ''))) {
    throw new Error('Vous n’avez pas le droit de modifier cette séance.');
  }
  if (event.type === 'approve' && task.ownerId !== user.uid) throw new Error('La validation est réservée au responsable du programme.');
  const ref = doc(db, 'tasks', programTaskId, 'programSessions', sessionId);
  const saved = await getDoc(ref);
  if (!saved.exists()) throw new Error('Séance introuvable.');
  const session = projectProgramSession({ ...saved.data(), id: saved.id } as ProgramSessionV2);
  if (event.type==='schedule' && (session.actualStartAt || ['done','reported','cancelled'].includes(session.status))) throw new Error('Cette séance ne peut plus être déplacée.');
  const phase = event.type === 'start' ? 'before' : event.type === 'finish' ? 'during' : undefined;
  const required = session.activityItems?.filter((item) => item.phase === phase && item.required && !item.fusion) ?? [];
  if (required.length) {
    const linked = [...new Set(required.flatMap((item) => item.taskId ? [item.taskId] : []))];
    const neighbors = await getDocs(collection(db, 'tasks', programTaskId, 'programSessions'));
    const sessions = neighbors.docs.map((row) => projectProgramSession({ ...row.data(), id: row.id } as ProgramSessionV2));
    const rows = (await Promise.all(linked.map(getExecutionsForTask))).flat();
    const incomplete = programActivityResults(session, sessions, rows, Date.parse(event.at))
      .filter((item) => item.phase === phase && item.required && !item.fusion && !item.complete);
    if (incomplete.length) throw new Error('À terminer avant de continuer : ' + incomplete.map((item) => item.title).join(', '));
  }
  if (event.type === 'activity-value' && (!Number.isFinite(event.value) || event.value < 0)) throw new Error('Entrez une valeur positive ou zéro.');
  if (event.type === 'configure-activities') {
    if (event.items.length > 40 || event.items.some((item) => !item.title.trim() || !Number.isFinite(item.target) || item.target <= 0 ||
      (item.fusion && item.phase !== 'during') || item.taskId === programTaskId)) throw new Error('Une activité présente un réglage invalide.');
  }
  if (event.type === 'approve' && session.status !== 'pending_review') return;
  if (event.type === 'report' && session.status !== 'done') return;
  await updateDoc(ref, { timeline: arrayUnion(event) });
}

export async function completeProgram(programTaskId: string): Promise<void> {
  const firestore = requireDb();
  const snapshot = await getDocs(collection(firestore, 'tasks', programTaskId, 'programSessions'));
  const sessions = snapshot.docs.map((item) => projectProgramSession(item.data() as ProgramSessionV2));
  const open = sessions.filter((session) => session.status !== 'cancelled' && !['done', 'reported'].includes(session.status));
  if (!sessions.length || open.length) {
    throw new Error('Toutes les séances doivent être terminées avant de clôturer le programme.');
  }
  await updateDoc(doc(firestore, 'tasks', programTaskId), {
    status: 'completed',
    engagementState: 'ended',
    completedAt: new Date().toISOString(),
  });
}

export async function getProgramProgress(programTaskId: string) {
  const firestore = requireDb();
  const snapshot = await getDocs(collection(firestore, 'tasks', programTaskId, 'programSessions'));
  return sessionProgress(snapshot.docs.map((item) => projectProgramSession(item.data() as ProgramSessionV2)));
}
