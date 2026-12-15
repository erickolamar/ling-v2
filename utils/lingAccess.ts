import type { Group, GroupMember, Task } from '@/utils/types';

export type LingAccessLevel = 'owner' | 'write' | 'read' | 'group' | 'none';

export type LingAccess = {
  level: LingAccessLevel;
  /** Ouvrir la fiche, le tableau de bord, l'historique, les rapports. */
  canOpen: boolean;
  canEdit: boolean;
  canExecute: boolean;
  /** Raison à afficher quand l'ouverture est refusée. */
  reason?: string;
};

export type Viewer = { uid?: string | null; email?: string | null };

const norm = (value?: string | null) => (value ?? '').trim().toLowerCase();

/**
 * Droits d'une personne sur un Ling.
 * - propriétaire : tout
 * - partage en écriture : ouvrir, modifier, exécuter
 * - partage en lecture : ouvrir seulement
 * - superviseur actif d'un groupe qui suit ce Ling : ouvrir en lecture
 * - sinon : résultat visible ailleurs, détail refusé
 */
export function lingAccess(
  task: Pick<Task, 'ownerId' | 'sharedWithEmails' | 'sharedWithWriteEmails'>,
  viewer: Viewer,
  groups: { group: Pick<Group, 'sharedTaskId' | 'combinationId'>; members: GroupMember[]; linkedTaskIds?: string[]; taskId?: string }[] = [],
): LingAccess {
  const email = norm(viewer.email);
  if (viewer.uid && task.ownerId === viewer.uid) {
    return { level: 'owner', canOpen: true, canEdit: true, canExecute: true };
  }
  if (email && (task.sharedWithWriteEmails ?? []).some((item) => norm(item) === email)) {
    return { level: 'write', canOpen: true, canEdit: true, canExecute: true };
  }
  if (email && (task.sharedWithEmails ?? []).some((item) => norm(item) === email)) {
    return { level: 'read', canOpen: true, canEdit: false, canExecute: false };
  }
  const supervises = groups.some(({ members, linkedTaskIds, taskId }) =>
    (linkedTaskIds ?? []).includes(taskId ?? '') &&
    members.some(
      (member) =>
        member.status === 'active' &&
        member.role === 'supervisor' &&
        ((viewer.uid && member.userId === viewer.uid) || (email && norm(member.email) === email)),
    ),
  );
  if (supervises) return { level: 'group', canOpen: true, canEdit: false, canExecute: false };
  return {
    level: 'none',
    canOpen: false,
    canEdit: false,
    canExecute: false,
    reason: 'Ce Ling appartient à un autre responsable. Vous voyez le résultat, pas le détail.',
  };
}
