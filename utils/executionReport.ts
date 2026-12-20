/**
 * Rapport d'exécution commun à toutes les Ling (calcul pur, sans dépendance d'écran).
 *
 * Règle : un rapport couvre TOUT ce qui a été enregistré depuis le dernier rapport envoyé,
 * jusqu'à l'exécution courante incluse. On peut donc enregistrer plusieurs exécutions
 * sans envoyer ; le prochain rapport les additionne.
 */
export type ReportExec = {
  id: string;
  date: string;
  createdAt?: string;
  status?: string;
  reportStatus?: 'awaiting' | 'draft' | 'saved' | 'sent';
};

export type Appreciation = 'avance' | 'au_rythme' | 'retard' | 'na';

export type ExecutionReportModel = {
  /** Valeur de l'exécution ouverte seule. */
  thisValue: number;
  /** Valeur ajoutée depuis le dernier rapport envoyé (exécution courante incluse). */
  addedValue: number;
  /** Exécutions couvertes par ce rapport, de la plus ancienne à la plus récente. */
  batch: ReportExec[];
  /** Vrai si le rapport couvre plusieurs exécutions. */
  multi: boolean;
  /** Vrai si l'exécution ouverte a déjà été envoyée. */
  alreadySent: boolean;
  impact: {
    cumulBefore: number;
    cumulAfter: number;
    target: number;
    percentBefore: number | null;
    percentAfter: number | null;
    expected: number;
    rhythmBefore: number | null;
    rhythmAfter: number | null;
    gapBefore: number;
    gapAfter: number;
    appreciation: Appreciation;
  };
};

const key = (e: ReportExec) => `${e.date}|${e.createdAt ?? ''}|${e.id}`;
const counts = (e: ReportExec) => e.status !== 'pending';

export function buildExecutionReport(input: {
  execution: ReportExec;
  executions: ReportExec[];
  valueOf: (e: ReportExec) => number;
  expected: number;
  target: number;
  /** Cumul imposé (types où le cumul n'est pas la somme, ex. valeur simple cumulée). */
  cumulAfterOverride?: number;
  rhythmApplies?: boolean;
  /** Rapport d'exécution : une seule exécution (le regroupement est le rôle du rapport de suivi). */
  single?: boolean;
}): ExecutionReportModel {
  const { execution, executions, valueOf, expected, target, rhythmApplies = true } = input;
  const ordered = executions.filter(counts).slice().sort((a, b) => key(a).localeCompare(key(b)));
  const k = key(execution);
  const upto = ordered.filter((e) => key(e) <= k);
  const prevSent = upto.filter((e) => e.id !== execution.id && e.reportStatus === 'sent').pop();
  const startKey = prevSent ? key(prevSent) : '';
  let batch = upto.filter((e) => key(e) > startKey && (e.id === execution.id || e.reportStatus !== 'sent'));
  if (!batch.some((e) => e.id === execution.id)) batch = [...batch, execution];
  if (input.single) batch = [execution];
  const thisValue = valueOf(execution);
  const addedValue = batch.reduce((s, e) => s + valueOf(e), 0);
  const cumulAfter = input.cumulAfterOverride ?? upto.reduce((s, e) => s + valueOf(e), 0);
  const cumulBefore = cumulAfter - addedValue;
  const pct = (v: number) => (target > 0 ? Math.round((v / target) * 100) : null);
  const ok = rhythmApplies && expected > 0;
  const rhythm = (v: number) => (ok ? Math.round((v / expected) * 100) : null);
  const gapAfter = cumulAfter - expected;
  const appreciation: Appreciation = !ok ? 'na' : Math.abs(gapAfter) < 1e-9 ? 'au_rythme' : gapAfter > 0 ? 'avance' : 'retard';
  return {
    thisValue,
    addedValue,
    batch,
    multi: batch.length > 1,
    alreadySent: execution.reportStatus === 'sent',
    impact: {
      cumulBefore, cumulAfter, target,
      percentBefore: pct(cumulBefore), percentAfter: pct(cumulAfter),
      expected: ok ? expected : 0,
      rhythmBefore: rhythm(cumulBefore), rhythmAfter: rhythm(cumulAfter),
      gapBefore: ok ? cumulBefore - expected : 0, gapAfter: ok ? gapAfter : 0,
      appreciation,
    },
  };
}
