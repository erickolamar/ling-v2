/**
 * Fiche de Ling : calculs purs des rubriques Progression, Évolution, Échéances, Reporting, Historique.
 * Aucune dépendance à Firebase ni à l'interface : testable seul.
 */
export type FicheExec = {
  id: string;
  date: string;
  value: number; // valeur effective
  status: 'pending' | 'done' | 'not_done';
  reportStatus?: 'awaiting' | 'draft' | 'saved' | 'sent';
  plannedTime?: string;
};
export type FicheTask = { startDate: string; endDate: string; targetValue: number };

const DAY = 86400000;
const t = (k: string) => Date.parse(`${k}T12:00:00Z`);
export const addDaysKey = (k: string, n: number) => new Date(t(k) + n * DAY).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string) => Math.round((t(b) - t(a)) / DAY);

/** Progression : cible, réalisé, reste, attendu à ce jour (linéaire sur la durée). */
export function ficheProgress(task: FicheTask, execs: FicheExec[], today: string) {
  const target = Math.max(0, task.targetValue || 0);
  const done = execs.reduce((n, e) => n + (e.status === 'not_done' ? 0 : e.value), 0);
  const total = Math.max(1, daysBetween(task.startDate, task.endDate) + 1);
  const elapsed = Math.min(total, Math.max(0, daysBetween(task.startDate, today) + 1));
  const expected = Math.round(((target * elapsed) / total) * 10) / 10;
  return {
    target, done, remaining: Math.max(0, target - done), expected,
    percent: target > 0 ? Math.min(100, Math.round((done / target) * 100)) : 0,
    gap: Math.round((done - expected) * 10) / 10,
    dayIndex: elapsed, dayTotal: total,
  };
}

export type FicheOccurrence = {
  date: string; time?: string; target: number; done: number;
  state: 'past_done' | 'past_partial' | 'past_missed' | 'today' | 'upcoming';
};

/** Échéances : une ligne par jour prévu ; cible = répartition égale de la cible globale. */
export function ficheOccurrences(task: FicheTask, execs: FicheExec[], today: string, isPlanned: (day: string) => boolean, limit = 400): FicheOccurrence[] {
  const days: string[] = [];
  for (let d = task.startDate, i = 0; d <= task.endDate && i < limit; d = addDaysKey(d, 1), i++) if (isPlanned(d)) days.push(d);
  const each = days.length ? Math.round(((task.targetValue || 0) / days.length) * 10) / 10 : 0;
  return days.map((date) => {
    const rows = execs.filter((e) => e.date === date && e.status !== 'not_done');
    const done = rows.reduce((n, e) => n + e.value, 0);
    const time = rows.find((e) => e.plannedTime)?.plannedTime;
    const state: FicheOccurrence['state'] =
      date > today ? 'upcoming' : date === today ? 'today' : done >= each && each > 0 ? 'past_done' : done > 0 ? 'past_partial' : 'past_missed';
    return { date, time, target: each, done, state };
  });
}
export function occurrenceCounts(list: FicheOccurrence[]) {
  return {
    past: list.filter((o) => o.state.startsWith('past')).length,
    today: list.filter((o) => o.state === 'today').length,
    upcoming: list.filter((o) => o.state === 'upcoming').length,
  };
}

/** Évolution : cumul réalisé et attendu à la fin de chaque période (semaine ou mois). */
export function ficheEvolution(task: FicheTask, execs: FicheExec[], today: string, grain: 'week' | 'month') {
  const total = Math.max(1, daysBetween(task.startDate, task.endDate) + 1);
  const step = grain === 'week' ? 7 : 30;
  const points: { label: string; end: string; done: number | null; expected: number }[] = [];
  for (let off = step - 1, n = 1; off < total + step - 1; off += step, n++) {
    const end = addDaysKey(task.startDate, Math.min(off, total - 1));
    const elapsed = daysBetween(task.startDate, end) + 1;
    const expected = Math.round(((task.targetValue || 0) * elapsed) / total * 10) / 10;
    const done = end > today && addDaysKey(end, -step) >= today ? null : execs.filter((e) => e.date <= end && e.status !== 'not_done').reduce((s, e) => s + e.value, 0);
    points.push({ label: `${grain === 'week' ? 'S' : 'M'}${n}`, end, done, expected });
    if (Math.min(off, total - 1) === total - 1) break;
  }
  return points;
}

/** Reporting : états distincts « envoyé » et « à envoyer ». */
export function ficheReporting(execs: FicheExec[]) {
  const sent = execs.filter((e) => e.reportStatus === 'sent').length;
  const draft = execs.filter((e) => e.reportStatus === 'draft').length;
  const awaiting = execs.filter((e) => e.status === 'done' && (!e.reportStatus || e.reportStatus === 'awaiting')).length;
  const saved = execs.filter((e) => e.status === 'done' && e.reportStatus === 'saved').length;
  // saved = rapports d'exécution enregistrés, à consolider dans un rapport de suivi (c'est ce qui reste « à envoyer »).
  return { sent, draft, awaiting, saved, total: execs.length };
}
