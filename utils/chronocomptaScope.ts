export type ChronocomptaScope = 'today' | 'week' | 'month' | 'period';

export const CHRONOCOMPTA_SCOPES: { id: ChronocomptaScope; label: string; title: string; done: string; objective: string }[] = [
  { id: 'today', label: "Aujourd'hui", title: 'Progression du jour', done: 'Réalisé ce jour', objective: 'Objectif du jour' },
  { id: 'week', label: 'Semaine', title: 'Progression de la semaine', done: 'Cette semaine', objective: 'Objectif de la semaine' },
  { id: 'month', label: 'Mois', title: 'Progression du mois', done: 'Ce mois', objective: 'Objectif du mois' },
  { id: 'period', label: 'Période', title: 'Progression de la période', done: 'Sur la période', objective: 'Objectif de la période' },
];

const toDate = (key: string) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, (m ?? 1) - 1, d ?? 1); };
const toKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const clamp = (key: string, min: string, max: string) => (key < min ? min : key > max ? max : key);

/** Bornes (incluses) d'un filtre, limitées à la période de la Ling ; semaine du lundi au dimanche. */
export function chronocomptaScopeRange(scope: ChronocomptaScope, today: string, startDate: string, endDate: string) {
  let from = startDate;
  let to = endDate;
  if (scope === 'today') { from = today; to = today; }
  if (scope === 'week') {
    const date = toDate(today);
    const offset = (date.getDay() + 6) % 7;
    const monday = new Date(date); monday.setDate(date.getDate() - offset);
    const sunday = new Date(monday); sunday.setDate(monday.getDate() + 6);
    from = toKey(monday); to = toKey(sunday);
  }
  if (scope === 'month') {
    const date = toDate(today);
    from = toKey(new Date(date.getFullYear(), date.getMonth(), 1));
    to = toKey(new Date(date.getFullYear(), date.getMonth() + 1, 0));
  }
  const end = endDate < startDate ? startDate : endDate;
  from = clamp(from, startDate, end);
  to = clamp(to, startDate, end);
  if (to < from) to = from;
  const days = Math.round((toDate(to).getTime() - toDate(from).getTime()) / 86400000) + 1;
  return { from, to, days };
}
