import { collection, getDocs, query, where } from 'firebase/firestore';

import { requireCurrentUser } from '@/services/authService';
import { requireDb } from '@/firebaseConfig';
import type { Combination, Group, Task } from '@/utils/types';

export type ReformAuditReport = {
  lines: string[];
  counts: {
    tasks: number;
    programs: number;
    combinations: number;
    groups: number;
    linkedGroups: number;
    combinationsWithoutMembers: number;
    sessions: number;
    zeroDurationSessions: number;
    provisionalIdentities: number;
  };
};

export async function runReformAudit(): Promise<ReformAuditReport> {
  const firestore = requireDb();
  const ownerId = requireCurrentUser().uid;
  const [tasksSnapshot, combinationsSnapshot, groupsSnapshot] = await Promise.all([
    getDocs(query(collection(firestore, 'tasks'), where('ownerId', '==', ownerId))),
    getDocs(query(collection(firestore, 'combinations'), where('ownerId', '==', ownerId))),
    getDocs(query(collection(firestore, 'groups'), where('ownerId', '==', ownerId))),
  ]);
  const tasks = tasksSnapshot.docs.map((item) => ({ id: item.id, ...item.data() } as Task));
  const combinations = combinationsSnapshot.docs.map((item) => ({ id: item.id, ...item.data() } as Combination));
  const groups = groupsSnapshot.docs.map((item) => ({ id: item.id, ...item.data() } as Group));
  const programs = tasks.filter((task) => task.trackingType === 'program');
  let sessions = 0;
  let zeroDurationSessions = 0;
  for (const program of programs) {
    const snapshot = await getDocs(collection(firestore, 'tasks', program.id, 'programSessions'));
    sessions += snapshot.size;
    zeroDurationSessions += snapshot.docs.filter((item) => Number(item.data().durationMinutes ?? 0) <= 0).length;
  }

  let combinationsWithoutMembers = 0;
  let relationCount = 0;
  let combinationSessionCount = 0;
  for (const combination of combinations) {
    const [members, relations, comboSessions] = await Promise.all([
      getDocs(collection(firestore, 'combinations', combination.id, 'members')),
      getDocs(collection(firestore, 'combinations', combination.id, 'relations')),
      getDocs(collection(firestore, 'combinations', combination.id, 'sessions')),
    ]);
    if (!members.size) combinationsWithoutMembers += 1;
    relationCount += relations.size;
    combinationSessionCount += comboSessions.size;
  }

  let linkedGroups = 0;
  let provisionalIdentities = 0;
  for (const group of groups) {
    if (group.combinationId || group.sharedTaskId) linkedGroups += 1;
    const members = await getDocs(collection(firestore, 'groups', group.id, 'members'));
    provisionalIdentities += members.docs.filter((item) => item.data().identityStatus === 'provisional').length;
  }

  const lines = [
    `Ling : ${tasks.length} · programmes : ${programs.length} · combinaisons : ${combinations.length} · groupes : ${groups.length}`,
    `Programmes : ${sessions} séance(s) · ${zeroDurationSessions} durée(s) à compléter`,
    `Combinaisons : ${combinationsWithoutMembers} sans membre · ${relationCount} relation(s) · ${combinationSessionCount} session(s)`,
    `Groupes : ${linkedGroups}/${groups.length} liés · ${provisionalIdentities} identité(s) provisoire(s)`,
  ];
  if (combinationsWithoutMembers) lines.push(`⚠ ${combinationsWithoutMembers} combinaison(s) sans membre`);
  if (zeroDurationSessions) lines.push(`⚠ ${zeroDurationSessions} séance(s) sans durée`);
  if (linkedGroups < groups.length) lines.push(`⚠ ${groups.length - linkedGroups} groupe(s) sans ressource liée`);

  return {
    lines,
    counts: {
      tasks: tasks.length,
      programs: programs.length,
      combinations: combinations.length,
      groups: groups.length,
      linkedGroups,
      combinationsWithoutMembers,
      sessions,
      zeroDurationSessions,
      provisionalIdentities,
    },
  };
}
