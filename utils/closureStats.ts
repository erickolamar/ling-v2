import type { DailyReport } from '@/services/dailyReportService';

/**
 * Clôture d'une journée = son rapport du jour validé (avec l'heure de validation).
 * Niveau Complet : « à temps » = clôturée avant l'heure limite du jour même.
 */
export type ClosureMark = 'ontime' | 'late' | 'missed' | 'pending' | 'none';
export type ClosureStats = {
  days: { date: string; mark: ClosureMark }[];
  onTime: number;
  late: number;
  missed: number;
  counted: number;
  /** Part de jours à temps (0–100), null si aucun jour compté. */
  percent: number | null;
  streak: number;
  /** Heure moyenne de clôture (minutes depuis minuit, modulo 24 h), null si aucune. */
  avgMinutes: number | null;
};

/** Calcule les repères de clôture sur `span` jours se terminant aujourd'hui. */
const pad = (n: number) => String(n).padStart(2, '0');
const dateToKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (key: string) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0); };
const addDays = (key: string, n: number) => { const d = parse(key); d.setDate(d.getDate() + n); return dateToKey(d); };

export function computeClosure(reports: Record<string, DailyReport>, now: Date, limitHour: number, span = 30): ClosureStats {
  const today = dateToKey(now);
  const validatedDates = Object.entries(reports).filter(([, r]) => r.validated && r.validatedAt).map(([d]) => d).sort();
  const start = validatedDates[0] ?? today;
  const days: ClosureStats['days'] = [];
  let onTime = 0; let late = 0; let missed = 0; const minutes: number[] = [];
  for (let i = span - 1; i >= 0; i -= 1) {
    const date = addDays(today, -i);
    const report = reports[date];
    const base = parse(date);
    const limit = new Date(base.getFullYear(), base.getMonth(), base.getDate(), limitHour, 0, 0, 0);
    let mark: ClosureMark = 'none';
    if (date < start) mark = 'none';
    else if (report?.validated && report.validatedAt) {
      const at = new Date(report.validatedAt);
      mark = at.getTime() <= limit.getTime() ? 'ontime' : 'late';
      minutes.push(Math.round((at.getTime() - base.getTime()) / 60000) % 1440);
    } else if (date < today || now.getTime() >= limit.getTime()) mark = 'missed';
    else mark = 'pending';
    if (mark === 'ontime') onTime += 1; else if (mark === 'late') late += 1; else if (mark === 'missed') missed += 1;
    days.push({ date, mark });
  }
  const counted = onTime + late + missed;
  let streak = 0;
  for (let i = days.length - 1; i >= 0; i -= 1) {
    const m = days[i].mark;
    if (m === 'pending' || m === 'none') continue;
    if (m === 'ontime') streak += 1; else break;
  }
  const avg = minutes.length ? Math.round(minutes.reduce((a, b) => a + b, 0) / minutes.length) : null;
  return { days, onTime, late, missed, counted, percent: counted ? Math.round((onTime / counted) * 100) : null, streak, avgMinutes: avg };
}

export const hourLabel = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}h${String(minutes % 60).padStart(2, '0')}`;

