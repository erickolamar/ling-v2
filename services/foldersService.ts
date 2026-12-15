import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDocs,
  onSnapshot,
  query,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';

import { requireCurrentUser } from '@/services/authService';
import { requireDb } from '@/firebaseConfig';
import { createId } from '@/utils/date';
import type { LingFolder } from '@/utils/types';

function normalizeFolder(id: string, data: Record<string, unknown>): LingFolder {
  return {
    id,
    ownerId: String(data.ownerId ?? ''),
    name: String(data.name ?? 'Dossier'),
    color: typeof data.color === 'string' ? data.color : undefined,
    icon: typeof data.icon === 'string' ? data.icon : undefined,
    createdAt: String(data.createdAt ?? new Date().toISOString()),
    updatedAt: String(data.updatedAt ?? new Date().toISOString()),
  };
}

export function subscribeFolders(
  onData: (folders: LingFolder[]) => void,
  onError?: (error: Error) => void,
) {
  const firestore = requireDb();
  const ownerId = requireCurrentUser().uid;
  const foldersQuery = query(collection(firestore, 'folders'), where('ownerId', '==', ownerId));
  return onSnapshot(
    foldersQuery,
    (snapshot) => {
      const folders = snapshot.docs
        .map((item) => normalizeFolder(item.id, item.data()))
        .sort((left, right) => left.name.localeCompare(right.name, 'fr'));
      onData(folders);
    },
    (error) => onError?.(error),
  );
}

export async function createFolder(name: string): Promise<LingFolder> {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('Le nom du dossier est obligatoire.');
  const firestore = requireDb();
  const ownerId = requireCurrentUser().uid;
  const now = new Date().toISOString();
  const reference = await addDoc(collection(firestore, 'folders'), {
    ownerId,
    name: trimmed,
    createdAt: now,
    updatedAt: now,
  });
  return {
    id: reference.id,
    ownerId,
    name: trimmed,
    createdAt: now,
    updatedAt: now,
  };
}

export async function renameFolder(folderId: string, name: string): Promise<void> {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('Le nom du dossier est obligatoire.');
  const firestore = requireDb();
  await updateDoc(doc(firestore, 'folders', folderId), {
    name: trimmed,
    updatedAt: new Date().toISOString(),
  });
}

export async function deleteFolder(folderId: string): Promise<void> {
  const firestore = requireDb();
  const ownerId = requireCurrentUser().uid;
  const tasks = await getDocs(
    query(collection(firestore, 'tasks'), where('ownerId', '==', ownerId)),
  );
  const batch = writeBatch(firestore);
  tasks.docs.forEach((task) => {
    if (task.data().folderId === folderId) {
      batch.update(task.ref, { folderId: deleteField() });
    }
  });
  batch.delete(doc(firestore, 'folders', folderId));
  await batch.commit();
}

export async function assignTaskToFolder(taskId: string, folderId: string | null): Promise<void> {
  const firestore = requireDb();
  await updateDoc(
    doc(firestore, 'tasks', taskId),
    folderId ? { folderId } : { folderId: deleteField() },
  );
}

export function newFolderId() {
  return createId('folder');
}
