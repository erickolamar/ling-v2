import { hasClosureReport, isLingClosed } from '@/utils/lingOutcome';
import type { Task, TrackingType } from '@/utils/types';

/** Verbe du bouton d'action du tableau de bord, propre à chaque type de Ling. */
const VERB: Partial<Record<TrackingType, string>> = {
  counter: 'Ajouter',
  counting_list: 'Ajouter',
  execution: 'Exécuter',
  list_calculated: 'Ajouter une ligne',
  valeur_simple: 'Saisir la valeur',
  evolution: 'Saisir la mesure',
  chronometer: 'Démarrer',
  chronocompta: 'Démarrer',
  pointage: 'Pointer',
  pointage_calculation: 'Pointer',
  rechute: 'Faire le point',
  simple: 'Valider',
  combination: 'Saisir',
  program: 'Lancer la séance',
};

export function actionLabel(task: Pick<Task, 'trackingType' | 'valueConfig'>) {
  if (task.trackingType === 'simple' && task.valueConfig?.intervalMode === 'time') return 'Démarrer';
  return VERB[task.trackingType] ?? 'Exécuter';
}

/**
 * Types qui gardent leur tableau de bord actuel (à ne pas remplacer) :
 * Rechute, Chronocompta, Programme, Todo (outil rapide), Pointage calculé.
 * Les autres utilisent le tableau de bord commun (LingDashboardScreen).
 */
const KEEP_OWN_DASHBOARD: TrackingType[] = ['rechute', 'chronocompta', 'program', 'pointage_calculation'];

export function keepsOwnDashboard(task: Pick<Task, 'trackingType' | 'toolOnly'>) {
  return KEEP_OWN_DASHBOARD.includes(task.trackingType) || !!task.toolOnly;
}

/**
 * Parcours standard : tableau de bord → exécution → rapport d'exécution → rapport de suivi (s'il est exigible) → tableau de bord.
 * Programme, Todo et combinaisons gardent leur parcours.
 */
const STANDARD_TYPES: TrackingType[] = ['execution', 'counter', 'valeur_simple', 'chronometer', 'chronocompta', 'pointage', 'pointage_calculation', 'counting_list', 'list_calculated', 'rechute', 'simple'];
export function usesStandardPath(task: Pick<Task, 'trackingType'> & Partial<Pick<Task, 'toolOnly' | 'reporting' | 'scheduleRules'>>) {
  return STANDARD_TYPES.includes(task.trackingType) && !task.toolOnly;
}

export type LingPage = 'dashboard' | 'history' | 'calendar' | 'reports' | 'settings';
export const LING_PAGES: { id: LingPage; label: string; short: string; icon: 'grid-outline' | 'time-outline' | 'calendar-outline' | 'document-text-outline' | 'options-outline' }[] = [
  { id: 'dashboard', label: 'Tableau de bord', short: 'Tableau', icon: 'grid-outline' },
  { id: 'history', label: 'Historique', short: 'Historique', icon: 'time-outline' },
  { id: 'calendar', label: 'Calendrier des occurrences', short: 'Calendrier', icon: 'calendar-outline' },
  { id: 'reports', label: 'Rapports', short: 'Rapports', icon: 'document-text-outline' },
  { id: 'settings', label: 'Paramétrage', short: 'Paramétrage', icon: 'options-outline' },
];

/** Écran de paramétrage propre au type (sinon l'assistant générique). */
export function settingsRoute(task: Pick<Task, 'id' | 'trackingType'>) {
  if (task.trackingType === 'program') return { pathname: '/ProgramCreateScreen', params: { taskId: task.id, afterSave: 'back' } };
  // Paramétrage unique : l'assistant connaît chaque type (les champs propres au type, préremplis).
  return { pathname: '/LingWizardScreen', params: { taskId: task.id, mode: 'settings' } };
}

/**
 * Où mène « Tableau de bord » depuis la fiche : l'écran propre du type quand il existe,
 * sinon le tableau de bord commun. L'exécution n'est jamais utilisée comme tableau de bord.
 */
export function dashboardRoute(task: Pick<Task, 'id' | 'trackingType' | 'toolOnly' | 'combinationId'> & Partial<Pick<Task, 'reporting' | 'scheduleRules' | 'status' | 'engagementState' | 'endDate' | 'consultationOnly'>>, page: LingPage = 'dashboard') {
  if (task.trackingType === 'combination' && task.combinationId) return { pathname: '/CombinationWindowScreen', params: { combinationId: task.combinationId } };
  if (usesStandardPath(task) || (hasClosureReport(task) && isLingClosed({ status: 'in_progress', ...task }))) return { pathname: '/LingDashboardScreen', params: { taskId: task.id, page } };
  if (page === 'dashboard' && keepsOwnDashboard(task)) {
    if (task.trackingType === 'program') return { pathname: '/ProgramSessionsScreen', params: { taskId: task.id } };
    return { pathname: '/TaskDetailParamScreen', params: { taskId: task.id, tab: 'graphs' } };
  }
  if (page === 'dashboard' && task.trackingType === 'valeur_simple') return { pathname: '/ValeurSimpleScreen', params: { taskId: task.id } };
  if (page === 'dashboard' && task.trackingType === 'execution') return { pathname: '/TaskDetailParamScreen', params: { taskId: task.id, tab: 'graphs' } };
  return { pathname: '/LingDashboardScreen', params: { taskId: task.id, page } };
}
