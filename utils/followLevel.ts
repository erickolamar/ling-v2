import type { DisciplineLevel } from '@/utils/engagementPlan';
import type { Task } from '@/utils/types';

/**
 * Niveau de SUIVI d'une Ling (Libre / Vigilant / Rigoureux) : il décide de ce qu'on JUGE.
 * À ne pas confondre avec le niveau d'AFFICHAGE (Simple / Détaillé / Complet) : ce qu'on VOIT.
 * Un suivi Rigoureux peut s'afficher en Simple, et un suivi Libre en Complet.
 */
export type FollowLevel = DisciplineLevel | 'sans_suivi';
/** Niveaux qui entrent dans les analyses de discipline (tout sauf « Sans suivi »). */
export const isTracked = (level: FollowLevel): level is DisciplineLevel => level !== 'sans_suivi';

export const DEFAULT_FOLLOW_LEVEL: FollowLevel = 'vigilant';
/** Tolérance d'heure par défaut autour d'un créneau inscrit. */
export const DEFAULT_TIME_TOLERANCE = 30;
export const TIME_TOLERANCES = [0, 15, 30, 45, 60] as const;

export const FOLLOW_LEVELS: { id: FollowLevel; label: string; effect: string; example: string }[] = [
  { id: 'sans_suivi', label: 'Sans suivi', effect: 'Reste dans son dossier ; exclue des analyses de discipline. Programmée, elle apparaît dans Ma journée à son heure.', example: '« un outil », « un rendez-vous », « un aide-mémoire »' },
  { id: 'libre', label: 'Libre', effect: 'Bilan à l’échéance, sans reproche en route.', example: '« sans pression », « quand je peux »' },
  { id: 'vigilant', label: 'Vigilant', effect: 'Marques et écarts à titre indicatif, jamais de faute.', example: '« accompagne-moi », « rappelle-moi »' },
  { id: 'rigoureux', label: 'Rigoureux', effect: 'Marques, ponctualité, régularité et alertes.', example: '« je dois », « sois strict »' },
];

export const isFollowLevel = (value: unknown): value is FollowLevel => value === 'sans_suivi' || value === 'libre' || value === 'vigilant' || value === 'rigoureux';
/** Niveau de la Ling, sinon celui choisi pour toutes les Ling (Ma journée), sinon Vigilant. */
export const followLevelOf = (task: Pick<Task, 'followLevel'> | null | undefined, fallback?: FollowLevel): FollowLevel =>
  (isFollowLevel(task?.followLevel) ? task!.followLevel! : isFollowLevel(fallback) ? fallback : DEFAULT_FOLLOW_LEVEL);

export type FollowPeriod = 'day' | 'week' | 'month';
export const FOLLOW_PERIODS: { id: FollowPeriod; label: string; title: string }[] = [
  { id: 'day', label: 'Jour', title: 'AUJOURD’HUI' },
  { id: 'week', label: 'Semaine', title: 'CETTE SEMAINE' },
  { id: 'month', label: 'Mois', title: 'CE MOIS' },
];
export const followPeriodOf = (task: Pick<Task, 'followPeriod'> | null | undefined): FollowPeriod | undefined =>
  task?.followPeriod === 'day' || task?.followPeriod === 'week' || task?.followPeriod === 'month' ? task.followPeriod : undefined;
export const timeToleranceOf = (task: Pick<Task, 'timeToleranceMin'> | null | undefined) => {
  const value = Number(task?.timeToleranceMin);
  return Number.isFinite(value) && value >= 0 && value <= 180 ? Math.round(value) : DEFAULT_TIME_TOLERANCE;
};
