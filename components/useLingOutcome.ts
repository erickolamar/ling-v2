import { useEffect, useMemo, useState } from 'react';

import { subscribeExecutionsForTask } from '@/services/tasksService';
import { subscribeProgramSessions } from '@/services/programSessionsService';
import { programActivityResults } from '@/utils/programActivities';
import { combinedPercent, lingOutcome, outcomeFromPercent, type LinkedRatio } from '@/utils/lingOutcome';
import { buildFocusSummary } from '@/utils/trackingFocus';
import { todayKey } from '@/utils/date';
import type { ProgramSessionV2 } from '@/utils/reformV2';
import type { Execution, Task } from '@/utils/types';

export type LinkedRow = LinkedRatio & { key: string; title: string; unit: string; phase: string; linkedLing: boolean; fusion?: string };

/** Résultat de clôture d'une Ling : % de l'objectif, intégrant pour un Programme ses Ling liées (fusionnées ou non). */
export function useLingOutcomeModel(task: Task | null | undefined) {
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [sessions, setSessions] = useState<ProgramSessionV2[]>();
  const id = task?.id;
  const isProgram = task?.trackingType === 'program';
  useEffect(() => {
    if (!id) return undefined;
    return subscribeExecutionsForTask(id, setExecutions, () => undefined);
  }, [id]);
  useEffect(() => {
    if (!id || !isProgram) return undefined;
    return subscribeProgramSessions(id, setSessions);
  }, [id, isProgram]);

  return useMemo(() => {
    if (!task || (isProgram && !sessions)) return undefined;
    const summary = buildFocusSummary(task, executions, todayKey(), undefined, sessions);
    const mother = summary?.progress == null ? null : Math.round(summary.progress);
    const linked: LinkedRow[] = [];
    if (isProgram && sessions) {
      const map = new Map<string, LinkedRow>();
      const now = Date.now();
      for (const session of sessions.filter((item) => item.status !== 'cancelled')) {
        for (const result of programActivityResults(session, sessions, executions, now)) {
          if (result.fusion === 'attendance') continue;
          const key = result.phase + '|' + result.title;
          const row = map.get(key) ?? { key, title: result.title, unit: result.unit, phase: result.phase, value: 0, target: 0,
            fused: !!result.fusion, fusion: result.fusion, linkedLing: !!result.taskId };
          row.value += result.value; row.target += result.target; map.set(key, row);
        }
      }
      linked.push(...map.values());
    }
    const percent = mother == null ? null : combinedPercent(mother, linked);
    return { summary, mother, linked, percent, kind: percent == null ? undefined : outcomeFromPercent(percent), executions, sessions,
      outcome: lingOutcome(task, percent) };
  }, [task, executions, sessions, isProgram]);
}
