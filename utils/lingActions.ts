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
  rechute: 'Signaler un épisode',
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
  if (task.trackingType === 'counter') return { pathname: '/LingWizardScreen', params: { taskId: task.id, mode: 'settings' } };
  if (task.trackingType === 'counting_list') return { pathname: '/LingWizardScreen', params: { taskId: task.id, mode: 'settings' } };
  return { pathname: '/Parameters', params: { taskId: task.id, toolMode: 'window' } };
}

/**
 * Où mène « Tableau de bord » depuis la fiche : l'écran propre du type quand il existe,
 * sinon le tableau de bord commun. L'exécution n'est jamais utilisée comme tableau de bord.
 */
export function dashboardRoute(task: Pick<Task, 'id' | 'trackingType' | 'toolOnly' | 'combinationId'>, page: LingPage = 'dashboard') {
  if (task.trackingType === 'combination' && task.combinationId) return { pathname: '/CombinationWindowScreen', params: { combinationId: task.combinationId } };
  if (page === 'dashboard' && keepsOwnDashboard(task)) {
    if (task.trackingType === 'program') return { pathname: '/ProgramSessionsScreen', params: { taskId: task.id } };
    return { pathname: '/TaskDetailParamScreen', params: { taskId: task.id, tab: 'graphs' } };
  }
  if (page === 'dashboard' && task.trackingType === 'valeur_simple') return { pathname: '/ValeurSimpleScreen', params: { taskId: task.id } };
  if (page === 'dashboard' && task.trackingType === 'execution') return { pathname: '/TaskDetailParamScreen', params: { taskId: task.id, tab: 'graphs' } };
  return { pathname: '/LingDashboardScreen', params: { taskId: task.id, page } };
}
