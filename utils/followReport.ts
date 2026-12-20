import { getExecutionEffectiveValue, type Execution, type Task } from '@/utils/types';

/**
 * Deux rapports, un même contenu de critères :
 *  - rapport d'exécution : une seule exécution, enregistré (jamais envoyé) ;
 *  - rapport de suivi : consolide plusieurs rapports d'exécution, envoyé, exigible à une heure.
 */

export const isDoneExec = (e: Execution) => e.status === 'done';

/** Rapports d'exécution enregistrés, pas encore consolidés dans un suivi envoyé. */
export function pendingForFollow(rows: Execution[]): Execution[] {
  return rows.filter((e) => isDoneExec(e) && e.reportStatus === 'saved')
    .sort((a, b) => `${a.date}${a.createdAt ?? ''}`.localeCompare(`${b.date}${b.createdAt ?? ''}`));
}

/** Dernier rapport de suivi envoyé (sert de base de comparaison). */
export function lastFollowReport(rows: Execution[]): Execution | undefined {
  return rows.filter((e) => e.reportKind === 'reporting' && e.reportStatus === 'sent')
    .sort((a, b) => `${b.date}${b.createdAt ?? ''}`.localeCompare(`${a.date}${a.createdAt ?? ''}`))[0];
}

export type FollowDay = { date: string; times: string[]; count: number; value: number };
export type FollowSummary = {
  count: number;
  total: number;
  days: FollowDay[];
  /** Valeur ajoutée depuis le dernier rapport de suivi envoyé. */
  added: number;
  previousTotal: number | null;
  firstDate: string | null;
  lastDate: string | null;
};

const timeOf = (e: Execution) => {
  if (e.plannedTime) return e.plannedTime;
  if (!e.createdAt) return '';
  const d = new Date(e.createdAt);
  return Number.isNaN(d.getTime()) ? '' : `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/** Consolidation : combien de fois, quels jours, à quelle heure, et ce que ça ajoute au dernier suivi. */
export function summarizeFollow(pending: Execution[], last?: Execution): FollowSummary {
  const map = new Map<string, FollowDay>();
  let total = 0;
  for (const e of pending) {
    const v = getExecutionEffectiveValue(e);
    total += v;
    const day = map.get(e.date) ?? { date: e.date, times: [], count: 0, value: 0 };
    day.count += 1;
    day.value += v;
    const t = timeOf(e);
    if (t) day.times.push(t);
    map.set(e.date, day);
  }
  const days = [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
  const previousTotal = last?.reportSnapshot?.total ?? null;
  return {
    count: pending.length, total, days,
    added: total,
    previousTotal,
    firstDate: days[0]?.date ?? null,
    lastDate: days[days.length - 1]?.date ?? null,
  };
}

/** Le rapport de suivi est-il exigible maintenant ? Sans heure définie : dès qu'il y a quelque chose à rendre. */
export function followDue(task: Pick<Task, 'reporting'>, pendingCount: number, now = new Date()): boolean {
  if (pendingCount === 0) return false;
  const due = task.reporting?.dueTime;
  if (!due || !/^\d{1,2}:\d{2}$/.test(due)) return true;
  const [h, m] = due.split(':').map(Number);
  return now.getHours() * 60 + now.getMinutes() >= h * 60 + m;
}

export function reportPillOf(e: Pick<Execution, 'reportStatus' | 'reportKind' | 'status'>): { label: string; ok: boolean } {
  if (e.reportStatus === 'sent') return { label: 'Dans un suivi envoyé', ok: true };
  if (e.reportStatus === 'saved') return { label: 'Enregistré', ok: true };
  if (e.reportStatus === 'draft') return { label: 'Brouillon', ok: false };
  return { label: 'À enregistrer', ok: false };
}

/** Ce que la supervision peut lire d'une exécution : les données dès l'enregistrement, le texte du rapport selon le réglage. */
export function supervisorSees(task: Pick<Task, 'reporting'> | undefined, e: Pick<Execution, 'reportStatus' | 'reportKind'>) {
  const live = task?.reporting?.supervision === 'live';
  const reportText = live || e.reportStatus === 'sent';
  const data = e.reportStatus === 'saved' || e.reportStatus === 'sent' || live;
  return { data, reportText };
}
