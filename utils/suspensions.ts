import type { Task } from './types';

/** Un jour de pause ne compte pas : ni tenu, ni raté. Le jour de la reprise compte de nouveau. */
export function isSuspendedOn(task: Pick<Task, 'suspensions'>, date: string): boolean {
  return (task.suspensions ?? []).some((pause) => !!pause.startDate && date >= pause.startDate && (!pause.endDate || date < pause.endDate));
}

/** Suspendre ouvre une pause aujourd'hui, reprendre la referme : le calendrier sait ainsi quels jours ne comptent pas. */
export function suspensionsFor(task: Pick<Task, 'suspensions' | 'engagementState'>, next: Task['engagementState'], today: string): Task['suspensions'] {
  const list = task.suspensions ?? [];
  const open = list.some((pause) => !pause.endDate);
  if (next === 'suspended') return open ? list : [...list, { startDate: today }];
  return open ? list.map((pause) => (pause.endDate ? pause : { ...pause, endDate: today })) : list;
}
