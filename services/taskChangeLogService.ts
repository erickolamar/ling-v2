import { addDoc, collection, onSnapshot, orderBy, query } from 'firebase/firestore';

import { requireCurrentUser } from '@/services/authService';
import { requireDb } from '@/firebaseConfig';
import { type Task } from '@/utils/types';

export type TaskChange = {
  id: string;
  field: string;
  before: string;
  after: string;
  changedAt: string;
  actorEmail?: string;
  source: string;
};

const FIELD_LABELS: Record<string, string> = {
  title: 'Titre',
  description: 'Description',
  trackingType: 'Type',
  startDate: 'Date de début',
  startTime: 'Heure de début',
  endDate: 'Date de fin',
  executionTime: 'Heure d’exécution',
  targetValue: 'Objectif',
  reporting: 'Reporting',
  sharedWithEmails: 'Partage',
};

function printable(value: unknown): string {
  if (value == null) return '';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

export async function logTaskChanges(
  taskId: string,
  before: Task,
  after: Task,
  source: string,
) {
  const actor = requireCurrentUser();
  const firestore = requireDb();
  const fields = Object.keys(FIELD_LABELS);
  const writes = fields
    .filter((field) => printable((before as unknown as Record<string, unknown>)[field]) !== printable((after as unknown as Record<string, unknown>)[field]))
    .map((field) =>
      addDoc(collection(firestore, 'tasks', taskId, 'changeLog'), {
        field,
        label: FIELD_LABELS[field],
        before: printable((before as unknown as Record<string, unknown>)[field]),
        after: printable((after as unknown as Record<string, unknown>)[field]),
        changedAt: new Date().toISOString(),
        actorEmail: actor.email ?? undefined,
        source,
      }),
    );
  await Promise.all(writes);
}

export function subscribeTaskChangeLog(
  taskId: string,
  onData: (changes: TaskChange[]) => void,
  onError?: (error: Error) => void,
) {
  const firestore = requireDb();
  const ref = query(
    collection(firestore, 'tasks', taskId, 'changeLog'),
    orderBy('changedAt', 'desc'),
  );
  return onSnapshot(
    ref,
    (snapshot) => {
      onData(
        snapshot.docs.map((item) => {
          const data = item.data() as Record<string, unknown>;
          return {
            id: item.id,
            field: String(data.field ?? ''),
            before: String(data.before ?? ''),
            after: String(data.after ?? ''),
            changedAt: String(data.changedAt ?? ''),
            actorEmail: typeof data.actorEmail === 'string' ? data.actorEmail : undefined,
            source: String(data.source ?? ''),
          };
        }),
      );
    },
    (error) => onError?.(error),
  );
}
