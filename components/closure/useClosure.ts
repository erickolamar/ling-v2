import { useMemo } from 'react';

import { useDaySettings } from '@/components/day/useDaySettings';
import { addDays, todayKey } from '@/utils/date';
import { followLevelOf } from '@/utils/followLevel';
import { buildClosure, closureEnd, type Closure } from '@/utils/lingClosure';
import { listDeltas } from '@/utils/listDeltas';
import { realisationDays } from '@/utils/realisations';
import type { Execution, Task } from '@/utils/types';

const MAX_DAYS = 800;

/** Le contenu du rapport de clôture d'une Ling, jours et saisies compris. */
export function useClosure(task: Task | null | undefined, raw: readonly Execution[]): Closure | null {
  const settings = useDaySettings();
  const today = todayKey();
  return useMemo(() => {
    if (!task) return null;
    // Calcul list : chaque saisie ne compte que ce qu'elle ajoute.
    let rows = raw;
    if (task.trackingType === 'list_calculated') {
      const deltas = listDeltas(task, raw.filter((row) => row.status !== 'pending' || row.listIncomplete));
      rows = raw.map((row) => (deltas.has(row.id) ? { ...row, value: deltas.get(row.id)?.value ?? row.value } : row));
    }
    const end = closureEnd(task, today);
    const dates: string[] = [];
    for (let date = task.startDate; date && date <= end && dates.length < MAX_DAYS; date = addDays(date, 1)) dates.push(date);
    return buildClosure(task, rows, realisationDays(task, rows, dates, settings, new Date()), followLevelOf(task, settings.defaultFollowLevel), today);
  }, [task, raw, settings, today]);
}
