import { dateToKey } from './date';
import { programScheduledStart, type ProgramActivity, type ProgramSessionV2 } from './reformV2';
import { getExecutionEffectiveValue, type Execution } from './types';

export type ProgramActivityResult = ProgramActivity & { value: number; complete: boolean; sources: string[] };
export const programPhases = [
  { id: 'before', label: 'Avant la séance' },
  { id: 'during', label: 'Pendant la séance' },
  { id: 'between', label: 'Inter-séance' },
] as const;

export function programSessionInterval(sessions: readonly ProgramSessionV2[], session: ProgramSessionV2) {
  const ordered = sessions.filter((item) => item.status !== 'cancelled').slice()
    .sort((a, b) => programScheduledStart(a) - programScheduledStart(b) || a.index - b.index);
  const index = ordered.findIndex((item) => item.id === session.id);
  return { prior: index > 0 ? ordered[index - 1] : undefined, next: index >= 0 ? ordered[index + 1] : undefined };
}

export function programActivityResults(
  session: ProgramSessionV2, sessions: readonly ProgramSessionV2[],
  executions: readonly Execution[], now: number,
): ProgramActivityResult[] {
  const { prior, next } = programSessionInterval(sessions, session);
  const started = session.actualStartAt ? Date.parse(session.actualStartAt) : programScheduledStart(session);
  const ended = session.actualEndAt ? Date.parse(session.actualEndAt) : now;
  return (session.activityItems ?? []).map((activity) => {
    let value = session.activityValues?.[activity.id]?.value ?? 0;
    const sources: string[] = [];
    if (activity.fusion === 'attendance') value = session.actualStartAt ? 1 : 0;
    else if (activity.fusion) value = session.actualStartAt ? Math.max(0, (ended - started) / 60000) : 0;
    if (activity.taskId) {
      const left = activity.phase === 'between' ? session.actualEndAt ? ended : Infinity : activity.phase === 'during' ? started :
        prior?.actualEndAt ? Date.parse(prior.actualEndAt) : Date.parse(session.date + 'T00:00:00');
      const right = activity.phase === 'between' ? next ? programScheduledStart(next) : now :
        activity.phase === 'during' ? ended : session.actualStartAt ? started : now;
      value = 0;
      for (const row of executions) {
        if (row.taskId !== activity.taskId || row.status === 'not_done' || !Number.isFinite(left)) continue;
        const observed = row.actualEndAt ?? row.createdAt;
        const accurate = observed && observed.slice(0, 10) === row.date;
        const at = accurate ? Date.parse(observed) : NaN;
        if (accurate ? at < left || at > right : row.date < dateToKey(new Date(left)) || row.date > dateToKey(new Date(right))) continue;
        value += getExecutionEffectiveValue(row);
        sources.push(row.id);
      }
    }
    return { ...activity, value, complete: value >= activity.target, sources };
  });
}

export function programActivityPerformance(results: readonly ProgramActivityResult[]) {
  const rows = results.filter((item) => item.target > 0);
  return rows.length ? rows.reduce((acc, row) => acc + Math.max(0, Math.min(1, row.value / row.target)), 0) / rows.length * 100 : null;
}

export function programGroupSummary(sessions: readonly ProgramSessionV2[], by: 'month' | 'cycle' | 'programme',
  executions: readonly Execution[], now: number,
) {
  const grouped = new Map<string, { label: string; count: number; expected: number; actual: number; delay: number; between: ProgramActivityResult[] }>();
  for (const session of sessions.filter((item) => item.status !== 'cancelled')) {
    const period = by === 'month' ? session.date.slice(0, 7) : by === 'cycle' ? 'Cycle ' + session.index : 'Ensemble du programme';
    const row = grouped.get(period) ?? { label: period, count: 0, expected: 0, actual: 0, delay: 0, between: [] };
    row.expected += session.durationMinutes;
    if (session.status === 'done' || session.status === 'reported') {
      row.count += 1;
      row.delay += session.lateMinutes ?? 0;
      if (session.actualStartAt && session.actualEndAt) row.actual += Math.max(0, (Date.parse(session.actualEndAt) - Date.parse(session.actualStartAt)) / 60000);
    }
    row.between.push(...programActivityResults(session, sessions, executions, now).filter((activity) => activity.phase === 'between'));
    grouped.set(period, row);
  }
  return [...grouped.values()];
}
