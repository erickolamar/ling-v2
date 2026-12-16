/**
 * Chiffres du tableau de bord Ling Chrono.
 * L'objectif du Chrono est un objectif PAR JOUR, exprimé en secondes (comme dans la fenêtre d'exécution).
 * Tout est calculé en minutes ici.
 */
export type ChronoExec = { date: string; seconds: number; startIso?: string };

const dayDiff = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000);
const addDay = (key: string, n: number) => new Date(Date.parse(`${key}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

/** « 25 min », « 1 h », « 34 h 08 ». */
export function fmtMin(min: number): string {
  const m = Math.max(0, Math.round(min));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r === 0 ? `${h} h` : `${h} h ${String(r).padStart(2, '0')}`;
}
export const fmtSignedMin = (min: number) => `${min >= 0 ? '+' : '−'}${fmtMin(Math.abs(min))}`;

export type ChronoStats = {
  objectiveMin: number;
  doneTodayMin: number;
  expectedTodayMin: number;
  gapDayMin: number;
  totalMin: number;
  totalObjectiveMin: number;
  expectedGlobalMin: number;
  rhythmGlobalPct: number | null;
  gapGlobalMin: number;
  streak: number;
  avgDayMin: number;
  bestDayMin: number;
  projectionMin: number | null;
  avgSessionMin: number;
  longestMin: number;
  slot: string | null;
  dayTotalsMin: Map<string, number>;
  last12: { date: string; min: number; reached: boolean }[];
};

export function chronoStats(a: { objectiveSeconds: number; startDate?: string; endDate?: string; today: string; secondsOfDay: number; execs: ChronoExec[] }): ChronoStats {
  const objectiveMin = Math.max(0, a.objectiveSeconds) / 60;
  const start = a.startDate || a.today;
  const end = a.endDate && a.endDate >= start ? a.endDate : a.today;
  const totalDays = Math.max(1, dayDiff(start, end) + 1);
  const elapsedDays = Math.min(totalDays, Math.max(1, dayDiff(start, a.today) + 1));
  const frac = Math.min(1, Math.max(0, a.secondsOfDay) / 86400);
  const dayTotalsMin = new Map<string, number>();
  a.execs.forEach((e) => dayTotalsMin.set(e.date, (dayTotalsMin.get(e.date) ?? 0) + e.seconds / 60));
  const totalMin = Array.from(dayTotalsMin.values()).reduce((n, v) => n + v, 0);
  const doneTodayMin = dayTotalsMin.get(a.today) ?? 0;
  const expectedTodayMin = objectiveMin * frac;
  const expectedGlobalMin = objectiveMin * (elapsedDays - 1 + frac);
  const reachedOn = (d: string) => objectiveMin > 0 && (dayTotalsMin.get(d) ?? 0) >= objectiveMin;
  let streak = 0;
  let cursor = reachedOn(a.today) ? a.today : addDay(a.today, -1);
  while (cursor >= start && reachedOn(cursor)) { streak += 1; cursor = addDay(cursor, -1); }
  const perExec = a.execs.map((e) => e.seconds / 60).filter((v) => v > 0);
  const bands = new Map<number, number>();
  a.execs.forEach((e) => {
    if (!e.startIso) return;
    const h = new Date(e.startIso).getHours();
    const b = Math.floor(h / 3) * 3;
    bands.set(b, (bands.get(b) ?? 0) + 1);
  });
  let slot: string | null = null;
  let top = 0;
  bands.forEach((n, b) => { if (n > top) { top = n; slot = `${b} h–${b + 3} h`; } });
  const values = Array.from(dayTotalsMin.values());
  return {
    objectiveMin,
    doneTodayMin,
    expectedTodayMin,
    gapDayMin: doneTodayMin - expectedTodayMin,
    totalMin,
    totalObjectiveMin: objectiveMin * totalDays,
    expectedGlobalMin,
    rhythmGlobalPct: expectedGlobalMin > 0 ? Math.round((totalMin / expectedGlobalMin) * 100) : null,
    gapGlobalMin: totalMin - expectedGlobalMin,
    streak,
    avgDayMin: totalMin / elapsedDays,
    bestDayMin: values.length ? Math.max(...values) : 0,
    projectionMin: objectiveMin > 0 ? (totalMin / elapsedDays) * totalDays : null,
    avgSessionMin: perExec.length ? perExec.reduce((n, v) => n + v, 0) / perExec.length : 0,
    longestMin: perExec.length ? Math.max(...perExec) : 0,
    slot,
    dayTotalsMin,
    last12: Array.from({ length: 12 }, (_, i) => {
      const date = addDay(a.today, i - 11);
      const min = dayTotalsMin.get(date) ?? 0;
      return { date, min, reached: reachedOn(date) };
    }),
  };
}
