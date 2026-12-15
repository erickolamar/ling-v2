import { addDoc, collection, doc, getDoc, getDocs, setDoc, updateDoc } from 'firebase/firestore';

import { requireDb } from '@/firebaseConfig';
import { GROUP_SCHEMA_VERSION } from '@/utils/reformV2';
import { migrateCombinationToV2 } from '@/services/combinationsV2Service';

export async function ensureGroupCombination(groupId: string): Promise<string | null> {
  const firestore = requireDb();
  const groupRef = doc(firestore, 'groups', groupId);
  const snapshot = await getDoc(groupRef);
  if (!snapshot.exists()) throw new Error('Groupe introuvable.');
  const data = snapshot.data();
  if (typeof data.combinationId === 'string' && data.combinationId) return data.combinationId;
  if (typeof data.sharedTaskId !== 'string' || !data.sharedTaskId) return null;
  const combination = await addDoc(collection(firestore, 'combinations'), {
    ownerId: String(data.ownerId ?? ''),
    name: String(data.name ?? 'Groupe'),
    description: String(data.description ?? ''),
    memberIds: [data.sharedTaskId],
    relationMode: 'independence',
    sessionMode: 'together',
    schemaVersion: 2,
    legacyGroupId: groupId,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });
  await setDoc(doc(firestore, 'combinations', combination.id, 'members', data.sharedTaskId), {
    id: data.sharedTaskId,
    combinationId: combination.id,
    taskId: data.sharedTaskId,
    role: 'primary',
    required: true,
    order: 0,
  });
  await updateDoc(groupRef, { combinationId: combination.id });
  return combination.id;
}

export async function migrateGroupToV2(groupId: string): Promise<{ migrated: boolean; warnings: string[] }> {
  const firestore = requireDb();
  const groupRef = doc(firestore, 'groups', groupId);
  const snapshot = await getDoc(groupRef);
  if (!snapshot.exists()) throw new Error('Groupe introuvable.');
  const data = snapshot.data();
  const warnings: string[] = [];
  const combinationId = typeof data.combinationId === 'string' ? data.combinationId : undefined;
  if (combinationId) {
    try {
      await migrateCombinationToV2(combinationId);
    } catch (error) {
      warnings.push(error instanceof Error ? error.message : 'Migration de la combinaison impossible.');
    }
  } else if (typeof data.sharedTaskId === 'string' && data.sharedTaskId) {
    const combination = await addDoc(collection(firestore, 'combinations'), {
      ownerId: String(data.ownerId ?? ''),
      name: String(data.name ?? 'Groupe'),
      description: String(data.description ?? ''),
      memberIds: [data.sharedTaskId],
      relationMode: 'independence',
      sessionMode: 'together',
      schemaVersion: 2,
      legacyGroupId: groupId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    await updateDoc(groupRef, { combinationId: combination.id });
    await setDoc(doc(firestore, 'combinations', combination.id, 'members', data.sharedTaskId), {
      id: data.sharedTaskId,
      combinationId: combination.id,
      taskId: data.sharedTaskId,
      role: 'primary',
      required: true,
      order: 0,
    });
    warnings.push('Groupe historique converti : Ling partagée conservée, combinaison V2 recréée avec session commune.');
  }

  const members = await getDocs(collection(firestore, 'groups', groupId, 'members'));
  for (const member of members.docs) {
    const row = member.data();
    await updateDoc(member.ref, {
      identityStatus: row.identityStatus ?? (row.status === 'active' ? 'confirmed' : 'provisional'),
      migratedAt: new Date().toISOString(),
    });
  }
  await updateDoc(groupRef, {
    schemaVersion: GROUP_SCHEMA_VERSION,
    personCategory: 'actor',
    migratedAt: new Date().toISOString(),
    migrationWarnings: warnings,
  });
  return { migrated: true, warnings };
}

export async function migrateAllGroupsToV2(): Promise<{ migrated: number; warnings: string[] }> {
  const firestore = requireDb();
  const groups = await getDocs(collection(firestore, 'groups'));
  let migrated = 0;
  const warnings: string[] = [];
  for (const group of groups.docs) {
    if (group.data().schemaVersion === GROUP_SCHEMA_VERSION) continue;
    const result = await migrateGroupToV2(group.id);
    migrated += 1;
    warnings.push(...result.warnings);
  }
  return { migrated, warnings };
}
