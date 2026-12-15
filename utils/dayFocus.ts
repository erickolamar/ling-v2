import { dateToKey, formatTimeLabel } from './date';
import { isTaskPlannedOnDate, plannedExecutionTimesOnDate, taskPlanningSlots, type TaskStatusKind } from './dailyProgress';
import { programScheduledStart, type ProgramSessionV2 } from './reformV2';
import type { Execution, Task } from './types';

type Entry = { task: Task; statusKind: TaskStatusKind; scheduleDate: Date };
export type DayFocusAction = { task: Task; label: string; reason: string; rank: number; scheduled: number; sessionId?: string; plannedTime?: string };

const verbs: Partial<Record<Task['trackingType'], string>> = {
  valeur_simple: 'Ajouter une valeur',
  execution: 'Déclarer le résultat',
  list_calculated: 'Ouvrir la liste',
  pointage: 'Ouvrir le pointage',
  counting_list: 'Ajouter une ligne',
  counter: 'Mettre à jour le compteur',
  pointage_calculation: 'Ouvrir le contrôle',
  chronometer: 'Ouvrir le chronomètre',
  evolution: 'Noter la progression',
};

export function dayFocusActions(
  entries: readonly Entry[],
  executions: readonly Execution[],
  programs: Record<string, readonly ProgramSessionV2[]>,
  now: Date,
): DayFocusAction[] {
  const today = dateToKey(now);
  const todayRows = new Map<string, Execution[]>();
  for (const row of executions) {
    if (row.date !== today || row.trackingType !== 'execution') continue;
    const same = todayRows.get(row.taskId) ?? [];
    same.push(row);
    todayRows.set(row.taskId, same);
  }
  return entries.flatMap(({ task, statusKind, scheduleDate }): DayFocusAction[] => {
    if (task.trackingType === 'combination' || task.archived || task.engagementState === 'suspended' || task.engagementState === 'ended') return [];
    if (task.trackingType === 'program') {
      const sessions = programs[task.id] ?? [];
      const open = sessions.filter((session) => !['done', 'reported', 'cancelled'].includes(session.status));
      return open.filter((session) => session.actualStartAt || session.date === today).map((session) => {
        if (session.status === 'pending_review') return { task, rank: 1, scheduled: programScheduledStart(session),
          label: 'Voir la séance à valider', reason: session.title + ' · Rapport à valider', sessionId: session.id };
        if (session.actualStartAt) return { task, rank: 0, scheduled: Date.parse(session.actualStartAt),
          label: 'Reprendre la séance', reason: session.title + ' · En cours', sessionId: session.id };
        const scheduled = programScheduledStart(session);
        const available = scheduled <= now.getTime();
        const due = session.launchMode === 'confirmation' && available;
        return { task, rank: due ? 1 : available ? 2 : 3, scheduled, sessionId: session.id,
          label: due ? 'Confirmer le départ' : available ? 'Lancer la séance' : 'Voir la prochaine séance',
          reason: session.title + ' · Départ prévu à ' + formatTimeLabel(session.startTime) };
      });
    }

    if (!isTaskPlannedOnDate(task, today)) return [];
    const explicit = task.calendarMoves ? taskPlanningSlots(task,today)[0]?.time : task.executionTime?.trim();
    const time = explicit && /^\d{2}:\d{2}$/.test(explicit) ? explicit : undefined;
    const scheduled = time ? Date.parse(today + 'T' + time + ':00') : scheduleDate.getTime();
    if (task.trackingType === 'execution') {
      const times = plannedExecutionTimesOnDate(task,today);
      const slots = times.length ? times : [''];
      const recorded = todayRows.get(task.id) ?? [];
      const pending = slots.filter((slot) => !recorded.some((row) => (row.status === 'done' || row.status === 'not_done') &&
        (!slot || row.plannedTime === slot || (slots.length === 1 && !row.plannedTime))));
      return pending.map((slot) => {
        const expected = slot ? Date.parse(today + 'T' + slot + ':00') : scheduled;
        const upcoming = !!slot && expected > now.getTime();
        return { task, rank: upcoming ? 3 : 2, scheduled: expected,
          plannedTime: slot || undefined, label: upcoming ? 'Voir le créneau' : 'Déclarer le résultat',
          reason: slot ? 'Créneau prévu à ' + formatTimeLabel(slot) : 'Occurrence du jour à déclarer' };
      });
    }
    if (statusKind === 'done') return [];
    const progress = statusKind === 'progress';
    const rank = progress ? 0 : time && scheduled > now.getTime() ? 3 : 2;
    return [{ task, rank, scheduled, label: verbs[task.trackingType] ?? 'Ouvrir le suivi',
      reason: progress ? 'Suivi du jour en cours' : time ? 'Prévu à ' + formatTimeLabel(time) : 'À faire aujourd’hui' }];
  }).sort((a, b) => a.rank - b.rank || a.scheduled - b.scheduled || a.task.title.localeCompare(b.task.title));
}
