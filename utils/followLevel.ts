import type { DisciplineLevel } from '@/utils/engagementPlan';
import type { Task } from '@/utils/types';

/**
 * Niveau de SUIVI d'une Ling (Libre / Vigilant / Rigoureux) : il décide de ce qu'on JUGE.
 * À ne pas confondre avec le niveau d'AFFICHAGE (Simple / Détaillé / Complet) : ce qu'on VOIT.
 * Un suivi Rigoureux peut s'afficher en Simple, et un suivi Libre en Complet.
 */
export type FollowLevel = DisciplineLevel;

export const DEFAULT_FOLLOW_LEVEL: FollowLevel = 'vigilant';
/** Tolérance d'heure par défaut autour d'un créneau inscrit. */
export const DEFAULT_TIME_TOLERANCE = 30;
export const TIME_TOLERANCES = [0, 15, 30, 45, 60] as const;

export const FOLLOW_LEVELS: { id: FollowLevel; label: string; effect: string; example: string }[] = [
  { id: 'libre', label: 'Libre', effect: 'Bilan à l’échéance, sans reproche en route.', example: '« sans pression », « quand je peux »' },
  { id: 'vigilant', label: 'Vigilant', effect: 'Marques et écarts à titre indicatif, jamais de faute.', example: '« accompagne-moi », « rappelle-moi »' },
  { id: 'rigoureux', label: 'Rigoureux', effect: 'Marques, ponctualité, régularité et alertes.', example: '« je dois », « sois strict »' },
];

export const isFollowLevel = (value: unknown): value is FollowLevel => value === 'libre' || value === 'vigilant' || value === 'rigoureux';
export const followLevelOf = (task: Pick<Task, 'followLevel'> | null | undefined): FollowLevel => (isFollowLevel(task?.followLevel) ? task!.followLevel! : DEFAULT_FOLLOW_LEVEL);
export const timeToleranceOf = (task: Pick<Task, 'timeToleranceMin'> | null | undefined) => {
  const value = Number(task?.timeToleranceMin);
  return Number.isFinite(value) && value >= 0 && value <= 180 ? Math.round(value) : DEFAULT_TIME_TOLERANCE;
};
