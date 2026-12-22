import type { Task } from '@/utils/types';

export type OutcomeKind = 'success' | 'average' | 'poor';

export const OUTCOME_THRESHOLDS = { success: 90, average: 60 } as const;

export const OUTCOME_META: Record<OutcomeKind, { label: string; icon: 'checkmark' | 'remove' | 'alert'; color: string }> = {
  success: { label: 'Réussie', icon: 'checkmark', color: '#1F8A5F' },
  average: { label: 'Moyenne', icon: 'remove', color: '#C9890F' },
  poor: { label: 'Insuffisante', icon: 'alert', color: '#C0392B' },
};

export function outcomeFromPercent(percent: number): OutcomeKind {
  if (percent >= OUTCOME_THRESHOLDS.success) return 'success';
  if (percent >= OUTCOME_THRESHOLDS.average) return 'average';
  return 'poor';
}

/** Date du jour, à l'heure de l'appareil (ce fichier reste sans dépendance). */
const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
type Closable = Pick<Task, 'status' | 'engagementState'> & Partial<Pick<Task, 'endDate' | 'trackingType' | 'toolOnly' | 'reporting' | 'scheduleRules' | 'consultationOnly' | 'archived'>>;
/** Programme, combinaisons et outils (TAF) gardent leur propre fin. */
export const hasClosureReport = (task: Partial<Pick<Task, 'trackingType' | 'toolOnly' | 'consultationOnly'>>) =>
  !!task.trackingType && !['program', 'combination'].includes(task.trackingType) && !task.toolOnly && !task.consultationOnly;

/**
 * Une Ling est terminée quand on l'a clôturée, quand sa date de fin est passée, ou, prévue une seule fois, quand c'est fait.
 * Atteindre l'objectif avant la fin ne la termine pas : on peut encore tenir ses derniers jours.
 */
export function isLingClosed(task: Closable, today = localDay()) {
  if (task.engagementState === 'ended') return true;
  if (!hasClosureReport(task)) return task.status === 'completed';
  if (task.endDate && task.endDate < today) return true;
  const once = task.trackingType === 'execution' && ['once', ''].includes(task.reporting?.frequency ?? 'daily') && !task.scheduleRules?.length;
  return once && task.status === 'completed';
}

/** Note de clôture : valeur enregistrée à la clôture, sinon calculée à partir de la progression courante. */
export function lingOutcome(task: Closable & Pick<Task, 'outcomePercent'>, progress?: number | null) {
  if (!isLingClosed(task)) return undefined;
  const raw = typeof task.outcomePercent === 'number' ? task.outcomePercent : progress;
  if (raw == null || !Number.isFinite(raw)) return undefined;
  const percent = Math.max(0, Math.round(raw));
  const kind = outcomeFromPercent(percent);
  return { kind, percent, ...OUTCOME_META[kind] };
}

export type LinkedRatio = { value: number; target: number; fused?: boolean };

/**
 * Programme : la mère compte pour moitié, les Ling liées non fusionnées (moyenne de leurs ratios, plafonnés à 100 %)
 * pour l'autre moitié. Les Ling fusionnées sont déjà comptées dans la séance : jamais deux fois.
 */
export function combinedPercent(motherPercent: number, linked: readonly LinkedRatio[]) {
  const own = linked.filter((item) => !item.fused && item.target > 0);
  if (!own.length) return motherPercent;
  const mean = own.reduce((sum, item) => sum + Math.max(0, Math.min(1, item.value / item.target)), 0) / own.length * 100;
  return Math.round((motherPercent + mean) / 2);
}
