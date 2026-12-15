import AsyncStorage from '@react-native-async-storage/async-storage';
import { collection, getDocs, query, where } from 'firebase/firestore';

import { requireCurrentUser } from '@/services/authService';
import { requireDb } from '@/firebaseConfig';

const BACKUP_KEY = 'ling.migration.backups.v1';
const MAX_BACKUPS = 3;

export type MigrationBackup = {
  id: string;
  createdAt: string;
  tasks: number;
  combinations: number;
  groups: number;
  members: number;
  payload: {
    tasks: Record<string, unknown>[];
    combinations: Record<string, unknown>[];
    groups: Record<string, unknown>[];
    groupMembers: Record<string, Record<string, unknown>[]>;
  };
};

function rows(snapshot: Awaited<ReturnType<typeof getDocs>>) {
  return snapshot.docs.map((item) => ({ id: item.id, ...(item.data() ?? {}) }));
}

export async function createMigrationBackup(): Promise<MigrationBackup> {
  const firestore = requireDb();
  const ownerId = requireCurrentUser().uid;
  const tasksSnapshot = await getDocs(query(collection(firestore, 'tasks'), where('ownerId', '==', ownerId)));
  const combinationsSnapshot = await getDocs(query(collection(firestore, 'combinations'), where('ownerId', '==', ownerId)));
  const groupsSnapshot = await getDocs(query(collection(firestore, 'groups'), where('ownerId', '==', ownerId)));
  const groupMembers: Record<string, Record<string, unknown>[]> = {};
  let members = 0;
  for (const group of groupsSnapshot.docs) {
    const snapshot = await getDocs(collection(firestore, 'groups', group.id, 'members'));
    groupMembers[group.id] = rows(snapshot);
    members += snapshot.size;
  }
  const backup: MigrationBackup = {
    id: `backup-${Date.now()}`,
    createdAt: new Date().toISOString(),
    tasks: tasksSnapshot.size,
    combinations: combinationsSnapshot.size,
    groups: groupsSnapshot.size,
    members,
    payload: {
      tasks: rows(tasksSnapshot),
      combinations: rows(combinationsSnapshot),
      groups: rows(groupsSnapshot),
      groupMembers,
    },
  };
  const stored = await AsyncStorage.getItem(BACKUP_KEY);
  const parsed = stored ? JSON.parse(stored) as MigrationBackup[] : [];
  const next = [backup, ...(Array.isArray(parsed) ? parsed : [])].slice(0, MAX_BACKUPS);
  await AsyncStorage.setItem(BACKUP_KEY, JSON.stringify(next));
  return backup;
}

export async function listMigrationBackups(): Promise<MigrationBackup[]> {
  const stored = await AsyncStorage.getItem(BACKUP_KEY);
  if (!stored) return [];
  try {
    const parsed = JSON.parse(stored);
    return Array.isArray(parsed) ? parsed as MigrationBackup[] : [];
  } catch {
    return [];
  }
}
