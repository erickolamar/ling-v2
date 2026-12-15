import type { Execution, Task } from './types';
import { pointagePeriodStart } from './pointageOccurrence';

export type PointageRhythmPeriod = 'daily' | 'weekly' | 'monthly';
export type PointageRhythm = {
  period: PointageRhythmPeriod;
  from: string;
  actual: number;
  target: number;
};

export function parseChecklistImport(text: string) {
  return text.split(/\r?\n/).map((line) => line.trim()
    .replace(/^\|\s*|\s*\|$/g, '')
    .replace(/^(?:[-*•·▪‣]\s+|\d+[.)°]\s+|[☐☑☒✓✔□]\s*|\[[ xX✓]?\]\s*)+/u, '')
    .split(/\t+|\s*\|\s*/).map((cell) => cell.trim()).filter(Boolean).join(' · '))
    .filter((line) => line && !/^[:\-–— ·]+$/.test(line));
}

export function readPointageItems(value: string) {
  if (!value.trim().startsWith('[')) return value.split(/[,;\n]/).map((item) => item.trim()).filter(Boolean);
  try {
    const items: unknown = JSON.parse(value);
    if (Array.isArray(items) && items.every((item) => typeof item === 'string')) return items as string[];
  } catch { /* accept legacy text */ }
  return value.split(/[,;\n]/).map((item) => item.trim()).filter(Boolean);
}

export function writePointageItems(items: readonly string[]) {
  return JSON.stringify(items);
}

export function pointageValidationDate(row: Execution) {
  return row.pointageEventDate || row.date;
}

export function calculatePointageRhythm(task: Task, rows: readonly Execution[], date: string, delta?: number): PointageRhythm | undefined {
  if (delta == null) return undefined;
  const period = task.valueConfig.pointageRhythmPeriod ?? 'daily';
  const from = pointagePeriodStart(period, task.startDate, date);
  let actual = delta;
  for (const row of rows) {
    if (row.trackingType !== 'pointage') continue;
    for (const entry of [...(row.pointageRevisions ?? []), row]) {
      const eventDate = 'validatedAt' in entry ? entry.pointageEventDate || entry.date : pointageValidationDate(entry);
      if (eventDate < from || eventDate > date) continue;
      const changes = entry.pointageCheckChanges;
      actual += entry.pointageDelta ?? (changes ? changes.added.length - changes.removed.length : 0);
    }
  }
  return { period, from, actual, target: task.valueConfig.pointageRhythmTarget ?? 0 };
}

export const pointagePeriodLabel: Record<PointageRhythmPeriod, string> = {
  daily: 'du jour', weekly: 'de la semaine', monthly: 'du mois',
};

/** « 15/12 · 06:40 » à partir d'un horodatage ISO (heure locale). */
export function formatItemStamp(iso: string | undefined) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(d.getDate())}/${two(d.getMonth() + 1)} · ${two(d.getHours())}:${two(d.getMinutes())}`;
}

/** Remplace le jour (décalage en jours par rapport à `now`) et/ou l'heure « HH:MM » d'un horodatage. */
export function editItemStamp(iso: string | undefined, change: { dayOffset?: number; time?: string }, now = new Date()) {
  const base = iso ? new Date(iso) : new Date(now);
  const d = Number.isNaN(base.getTime()) ? new Date(now) : base;
  if (change.dayOffset != null) {
    const day = new Date(now);
    day.setDate(day.getDate() + change.dayOffset);
    d.setFullYear(day.getFullYear(), day.getMonth(), day.getDate());
  }
  if (change.time) {
    const m = /^(\d{1,2})[:h](\d{2})$/.exec(change.time.trim());
    if (m && Number(m[1]) < 24 && Number(m[2]) < 60) d.setHours(Number(m[1]), Number(m[2]), 0, 0);
  }
  return d.toISOString();
}
