/** Calculs du chronomètre quotidien (maquette « Ling Chronomètre »). Durées en secondes. */
export type ChronoDayStat = {
  realised: number;
  objective: number;
  rest: number;
  pct: number;
  expected: number;
  gap: number;
  reached: boolean;
  late: boolean;
  label: 'Objectif atteint' | 'En avance ou au rythme' | 'En retard sur le rythme' | 'Pas commencé';
};

/**
 * Rythme = réalisé / attendu ; attendu = objectif × part écoulée de la journée (24 h) ;
 * écart = réalisé − attendu. Règle de la maquette, à arbitrer (non écrite dans le cahier).
 */
export function chronoDayStat(realised: number, objective: number, secondsOfDay: number): ChronoDayStat {
  const r = Math.max(0, Math.round(realised));
  const obj = Math.max(0, Math.round(objective));
  const expected = Math.round(obj * Math.min(1, Math.max(0, secondsOfDay) / 86400));
  const reached = obj > 0 && r >= obj;
  const gap = r - expected;
  const late = !reached && gap < 0 && r > 0;
  return {
    realised: r,
    objective: obj,
    rest: Math.max(0, obj - r),
    pct: obj > 0 ? Math.min(100, Math.round((r / obj) * 1000) / 10) : 0,
    expected,
    gap,
    reached,
    late,
    label: reached ? 'Objectif atteint' : r === 0 ? 'Pas commencé' : late ? 'En retard sur le rythme' : 'En avance ou au rythme',
  };
}

export const signedMinutes = (seconds: number) => `${seconds >= 0 ? '+' : '−'}${Math.round(Math.abs(seconds) / 60)} min`;
