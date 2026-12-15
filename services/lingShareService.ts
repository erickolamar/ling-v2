import { createGroupInviteLink, saveGroup, subscribeGroups } from '@/services/groupsService';
import type { Group, GroupRole, Task } from '@/utils/types';

/**
 * Partage par lien : on donne un lien, pas de groupe à créer d'abord.
 * Le groupe technique « partage de cette Ling » est créé (ou retrouvé) en coulisse ;
 * la personne qui ouvre le lien le voit comme une invitation à une Ling, avec la
 * description de l'objectif, puis accède directement à cette Ling (et à elle seule).
 * Fonctionne aussi pour une Todo / une action : le lien donne accès à cette action.
 */
export type ShareRight = 'follow' | 'participate';

const RIGHT_TO_ROLE: Record<ShareRight, GroupRole> = {
  follow: 'observer', // suivi partagé : consultation
  participate: 'member', // participation : ses propres réalisations, points et rapports
};

function firstGroups(): Promise<Group[]> {
  return new Promise((resolve, reject) => {
    let stop: (() => void) | undefined;
    let done = false;
    stop = subscribeGroups((rows) => {
      if (done) return;
      done = true;
      queueMicrotask(() => stop?.());
      resolve(rows);
    }, (error: Error) => reject(error));
  });
}

export function describeObjective(task: Pick<Task, 'title' | 'targetValue' | 'startDate' | 'endDate'> & { unit?: string; objectiveText?: string }) {
  if (task.objectiveText?.trim()) return task.objectiveText.trim();
  const target = Number(task.targetValue) > 0 ? `${task.targetValue}${task.unit ? ` ${task.unit}` : ''}` : '';
  const period = task.startDate && task.endDate && task.startDate !== task.endDate ? ` du ${task.startDate} au ${task.endDate}` : '';
  return `${task.title}${target ? ` · objectif ${target}` : ''}${period}`.trim();
}

export async function createLingShareLink(
  task: Task & { unit?: string; objectiveText?: string },
  right: ShareRight = 'participate',
  origin = typeof window !== 'undefined' ? window.location.origin : '',
) {
  const existing = (await firstGroups()).find((g) => g.sharedTaskId === task.id);
  const group =
    existing ??
    (await saveGroup({
      name: task.title,
      description: describeObjective(task),
      mode: 'shared_ling',
      sharedTaskId: task.id,
      groupTarget: Number(task.targetValue) > 0 ? Number(task.targetValue) : undefined,
      startDate: task.startDate,
      endDate: task.endDate,
    }));
  const token = await createGroupInviteLink(group.id, RIGHT_TO_ROLE[right]);
  return { token, groupId: group.id, url: `${origin}/GroupInviteScreen?token=${token}` };
}
