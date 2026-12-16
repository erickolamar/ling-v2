import { useEffect, useState } from 'react';
import { subscribeDayReportRange, type DailyReport } from '@/services/dailyReportService';
import { addDays, todayKey } from '@/utils/date';
export { computeClosure, hourLabel } from '@/utils/closureStats';
import { readPref, writePref } from '@/utils/syncPrefs';

export type { ClosureMark, ClosureStats } from '@/utils/closureStats';

export const DEFAULT_LIMIT_HOUR = 23;
export const SNOOZE_MAX = 3;
export const SNOOZE_MINUTES = 30;
const LIMIT_KEY = 'ling.closure.limitHour.v1';
const SNOOZE_KEY = 'ling.closure.snooze.v1';

export function closureLimitHour(): number {
  try { const v = Number(readPref(LIMIT_KEY)); return Number.isFinite(v) && v >= 18 && v <= 24 ? v : DEFAULT_LIMIT_HOUR; } catch { return DEFAULT_LIMIT_HOUR; }
}
const limitListeners = new Set<(h: number) => void>();
export function setClosureLimitHour(hour: number) {
  const v = Math.max(18, Math.min(24, Math.round(hour)));
  writePref(LIMIT_KEY, String(v));
  limitListeners.forEach((fn) => fn(v));
}
export function useClosureLimitHour() {
  const [h, setH] = useState(closureLimitHour());
  useEffect(() => { limitListeners.add(setH); setH(closureLimitHour()); return () => { limitListeners.delete(setH); }; }, []);
  return h;
}

/** Rappels reportés (« Me le rappeler dans 30 min ») : au plus SNOOZE_MAX par journée. */
type Snooze = { date: string; count: number; until: number };
export function readSnooze(date: string): Snooze {
  try {
    const raw = JSON.parse(readPref(SNOOZE_KEY) ?? 'null') as Snooze | null;
    if (raw && raw.date === date) return raw;
  } catch { /* ignore */ }
  return { date, count: 0, until: 0 };
}
export function bumpSnooze(date: string, now: number): Snooze {
  const prev = readSnooze(date);
  const next = { date, count: prev.count + 1, until: now + SNOOZE_MINUTES * 60000 };
  writePref(SNOOZE_KEY, JSON.stringify(next));
  return next;
}

/** « Je n'ai pas pu » : plus de rappel pour cette journée jusqu'à la fin du jour donné. */
export function excuseDay(date: string, untilMs: number): Snooze {
  const next = { date, count: SNOOZE_MAX, until: untilMs };
  writePref(SNOOZE_KEY, JSON.stringify(next));
  return next;
}

const parse = (key: string) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0); };

/** Rapports du jour des `span` derniers jours (abonnement temps réel). */
export function useClosureReports(span = 30, enabled = true) {
  const [reports, setReports] = useState<Record<string, DailyReport>>({});
  useEffect(() => {
    if (!enabled) return undefined;
    const today = todayKey();
    return subscribeDayReportRange(addDays(today, -(span - 1)), today, setReports, () => undefined);
  }, [span, enabled]);
  return reports;
}
