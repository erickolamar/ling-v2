import { pointagePeriodStart } from './pointageOccurrence';
import { resolveDay, type ScheduleRule } from './scheduleRules';

export type OccurrenceStatus = 'done' | 'late' | 'current' | 'future' | 'excluded';
export type Occurrence = {
  start: string;
  end: string;
  label: string;
  status: OccurrenceStatus;
  /** Éléments pointés / éléments de la liste. */
  checked: number;
  total: number;
  /** Une exception (règle) modifie cette occurrence. */
  exception: boolean;
};

export type OccurrenceRow = { date: string; trackingType?: string; pointedCount?: number; pointageCheckedItems?: string[]; createdAt?: string };

const DAY = 86400000;
const ms = (d: string) => { const [y, m, j] = d.split('-').map(Number); return Date.UTC(y, m - 1, j); };
const key = (n: number) => new Date(n).toISOString().slice(0, 10);
const SHORT_DAYS = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
const SHORT_MONTHS = ['Janv', 'Févr', 'Mars', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sept', 'Oct', 'Nov', 'Déc'];

/**
 * Occurrences d'une checklist « même liste à chaque occurrence », du début de la période jusqu'à `today`
 * (la suivante est ajoutée pour pouvoir la voir arriver). Les jours exclus par les règles ne comptent pas.
 */
export function buildOccurrences(input: {
  frequency: string;
  startDate: string;
  endDate?: string;
  today: string;
  rules?: readonly ScheduleRule[];
  rows: readonly OccurrenceRow[];
  total: number;
}): Occurrence[] {
  const { frequency, startDate, today, rules, rows, total } = input;
  if (!startDate) return [];
  const horizon = key(ms(today) + DAY * 45);
  const stop = input.endDate && input.endDate < horizon ? input.endDate : horizon;
  if (stop < startDate) return [];
  const groups = new Map<string, string[]>();
  for (let t = ms(startDate); key(t) <= stop; t += DAY) {
    const day = key(t);
    const start = pointagePeriodStart(frequency, startDate, day, true);
    const list = groups.get(start) ?? [];
    list.push(day);
    groups.set(start, list);
  }
  const all = Array.from(groups.keys()).sort();
  const firstFuture = all.findIndex((k) => k > today);
  const starts = firstFuture === -1 ? all : all.slice(0, firstFuture + 1);
  return starts.map((start, index) => {
    const days = groups.get(start)!;
    const end = days[days.length - 1];
    const resolved = days.map((d) => resolveDay(rules, d, 1));
    const excluded = resolved.every((r) => r.source === 'exclusion');
    const exception = resolved.some((r) => r.source === 'exception');
    const exec = rows
      .filter((r) => r.trackingType === 'pointage' && r.date >= start && r.date <= end)
      .sort((a, b) => (b.date + (b.createdAt ?? '')).localeCompare(a.date + (a.createdAt ?? '')))[0];
    const checked = exec ? (exec.pointageCheckedItems?.length ?? exec.pointedCount ?? 0) : 0;
    const past = end < today;
    const current = start <= today && today <= end;
    const status: OccurrenceStatus = excluded ? 'excluded' : current ? 'current' : past ? (checked >= total && total > 0 ? 'done' : 'late') : 'future';
    const label = frequency === 'daily' ? `${SHORT_DAYS[new Date(ms(start)).getUTCDay()]} ${start.slice(8)}`
      : frequency === 'weekly' ? `S${index + 1}`
      : frequency === 'monthly' ? SHORT_MONTHS[Number(start.slice(5, 7)) - 1]
      : `${start.slice(8)}/${start.slice(5, 7)}`;
    return { start, end, label, status, checked, total, exception };
  });
}

export type OccurrenceRhythm = { expected: number; actual: number; late: number; planned: number; excluded: number; exceptions: number; passed: number };

/** Rythme réel à ce jour : attendu = éléments × occurrences terminées non exclues. */
export function occurrenceRhythm(occurrences: readonly Occurrence[], total: number): OccurrenceRhythm {
  const counted = occurrences.filter((o) => o.status === 'done' || o.status === 'late');
  const expected = counted.length * total;
  const actual = counted.reduce((n, o) => n + Math.min(o.checked, total), 0);
  return {
    expected, actual, late: Math.max(0, expected - actual),
    planned: occurrences.filter((o) => o.status !== 'excluded').length,
    excluded: occurrences.filter((o) => o.status === 'excluded').length,
    exceptions: occurrences.filter((o) => o.exception).length,
    passed: counted.length,
  };
}
