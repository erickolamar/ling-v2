/** Niveaux de discipline, calculés sur le rythme de respect des engagements (30 derniers jours). */
export type DisciplineLevel = { id: 'debutant' | 'regulier' | 'solide' | 'maitre'; label: string; min: number };
export const DISCIPLINE_LEVELS: readonly DisciplineLevel[] = [
  { id: 'debutant', label: 'Débutant', min: 0 },
  { id: 'regulier', label: 'Régulier', min: 40 },
  { id: 'solide', label: 'Solide', min: 65 },
  { id: 'maitre', label: 'Maître', min: 85 },
];

export type DayPoint = { date: string; value: number | null };

const avg = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);
const WEEKDAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

export function levelOf(percent: number | null) {
  const value = percent ?? 0;
  let index = 0;
  DISCIPLINE_LEVELS.forEach((level, i) => { if (value >= level.min) index = i; });
  const next = DISCIPLINE_LEVELS[index + 1];
  return { level: DISCIPLINE_LEVELS[index], index, next, toNext: next ? Math.max(0, Math.ceil(next.min - value)) : 0 };
}

/** Résumé : moyenne, niveau, semaines, périodes de baisse, jours forts et faibles, série en cours. */
export function disciplineSummary(points: readonly DayPoint[], goal = 80) {
  const known = points.filter((p): p is { date: string; value: number } => p.value != null);
  const average = avg(known.map((p) => p.value));
  const weeks: { label: string; average: number | null; delta: number | null }[] = [];
  for (let w = 3; w >= 0; w--) {
    const slice = points.slice(Math.max(0, points.length - 7 * (w + 1)), points.length - 7 * w).map((p) => p.value).filter((v): v is number => v != null);
    weeks.push({ label: w === 0 ? 'Cette semaine' : w === 1 ? 'Semaine dernière' : `Il y a ${w} semaines`, average: avg(slice), delta: null });
  }
  weeks.forEach((week, i) => { if (i > 0 && week.average != null && weeks[i - 1].average != null) week.delta = Math.round(week.average - (weeks[i - 1].average as number)); });
  // baisse : au moins 2 jours de suite sous 50 %
  const declines: { from: number; to: number }[] = [];
  let start = -1;
  points.forEach((p, i) => {
    const low = p.value != null && p.value < 50;
    if (low && start < 0) start = i;
    if ((!low || i === points.length - 1) && start >= 0) {
      const end = low && i === points.length - 1 ? i : i - 1;
      if (end - start >= 1) declines.push({ from: start, to: end });
      start = -1;
    }
  });
  const byDay = new Map<number, number[]>();
  known.forEach((p) => { const d = new Date(p.date + 'T12:00:00').getDay(); byDay.set(d, [...(byDay.get(d) ?? []), p.value]); });
  const dayAverages = Array.from(byDay.entries()).filter(([, v]) => v.length >= 2).map(([d, v]) => ({ day: WEEKDAYS[d], value: Math.round(avg(v) as number) }));
  dayAverages.sort((a, b) => b.value - a.value);
  let streak = 0;
  for (let i = points.length - 1; i >= 0; i--) { const v = points[i].value; if (v != null && v >= goal) streak++; else if (i === points.length - 1 && v == null) continue; else break; }
  return {
    average: average == null ? null : Math.round(average),
    ...levelOf(average),
    weeks, declines,
    best: dayAverages[0], worst: dayAverages.length > 1 ? dayAverages[dayAverages.length - 1] : undefined,
    streak,
  };
}
