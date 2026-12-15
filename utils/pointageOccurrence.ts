import type { Execution, PointageRevision } from './types';

export function snapshotPointage(execution: Execution): PointageRevision {
  const { value, status, date, pointedCount, pointedTotal, pointageResponses, pointageLineComments, pointageItemsSnapshot,
    pointageCheckedItems, pointageCheckChanges, pointageOptionsSnapshot, pointageResponseMode, pointageComment,
    note, proofImageUri, focusReference, justification, justificationRequired, pointageEventDate, pointageDelta,
    pointageRhythm, pointageResponseChanges, pointageAuthor, reportStatus, quickSource } = execution;
  return { value, status, date, pointedCount, pointedTotal, pointageResponses, pointageLineComments, pointageItemsSnapshot,
    pointageCheckedItems, pointageCheckChanges, pointageOptionsSnapshot, pointageResponseMode, pointageComment,
    note, proofImageUri, focusReference, justification, justificationRequired, pointageEventDate, pointageDelta,
    pointageRhythm, pointageResponseChanges, pointageAuthor, reportStatus, quickSource,
    validatedAt: execution.pointageValidatedAt ?? execution.createdAt ?? `${date}T00:00:00` };
}

export function selectPointageRevision(execution: Execution, validatedAt: string | undefined): Execution {
  const revision = execution.pointageRevisions?.find((item) => item.validatedAt === validatedAt);
  if (!revision) return execution;
  const { validatedAt: _, ...cleared } = snapshotPointage({
    id: execution.id, taskId: execution.taskId, ownerId: execution.ownerId,
    trackingType: 'pointage', date: revision.date, value: revision.value, status: revision.status,
  });
  const { validatedAt: savedAt, ...values } = revision;
  return { ...execution, ...cleared, ...values, pointageValidatedAt: savedAt };
}

export function pointagePeriodStart(frequency: string, startDate: string, date: string, anchored = false) {
  const now = new Date(date + "T12:00:00");
  if (frequency === 'once') return startDate || date;
  if (frequency === 'weekly') {
    const day = now.getDay();
    const first = anchored && startDate ? new Date(startDate + 'T12:00:00').getDay() : 1;
    const diff = (day - first + 7) % 7;
    now.setDate(now.getDate() - diff);
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }
  const customMonth = /^month:(1|2|3|4|last):(dim|lun|mar|mer|jeu|ven|sam)$/.exec(frequency);
  if (customMonth) {
    const [, nth, name] = customMonth;
    const weekday = ['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam'].indexOf(name);
    const getOccurrence = (year: number, month: number) => {
      if (nth === 'last') {
        const last = new Date(year, month + 1, 0, 12);
        last.setDate(last.getDate() - (last.getDay() - weekday + 7) % 7);
        return last;
      }
      const first = new Date(year, month, 1, 12);
      first.setDate(1 + (weekday - first.getDay() + 7) % 7 + (Number(nth) - 1) * 7);
      return first;
    };
    const occurrence = getOccurrence(now.getFullYear(), now.getMonth());
    const start = occurrence <= now ? occurrence : getOccurrence(now.getFullYear(), now.getMonth() - 1);
    return `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`;
  }
  if (frequency === 'monthly') {
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
  }
  if (frequency === 'yearly') return `${now.getFullYear()}-01-01`;
  return date;
}

export function latestPointageInPeriod(
  executions: readonly Execution[],
  start: string,
  through: string,
) {
  return executions
    .filter((item) => item.trackingType === 'pointage' && item.date >= start && item.date <= through)
    .sort((left, right) =>
      (right.date + (right.createdAt ?? '')).localeCompare(left.date + (left.createdAt ?? ''))
    )[0];
}

export function comparePointageChecks(execution: Execution | undefined, checked: string[]) {
  const previous = execution?.pointageCheckedItems;
  if (!previous && (execution?.pointedCount ?? 0) > 0) return undefined;
  const before = previous ?? [];
  return {
    added: checked.filter((item) => !before.includes(item)),
    removed: before.filter((item) => !checked.includes(item)),
  };
}
