import { hasClosureReport, isLingClosed } from '@/utils/lingOutcome';
import type { Task } from '@/utils/types';

export type ExecutionRouteOptions = {
  openExecution?: boolean;
  /** Ouvre aussi le clavier sur la zone de saisie (ex. « Ajouter une ligne »). */
  keyboard?: boolean;
  smartValue?: string;
  smartDate?: string;
  smartFlow?: string;
};

/**
 * Chaque type de Ling possède sa vraie fenêtre d'exécution.
 * Le modal ne doit jamais tomber sur le formulaire générique
 * quand une fenêtre dédiée existe.
 */
export function executionRoute(task: Task, options: ExecutionRouteOptions = {}) {
  const taskId = task.id;
  // Ling terminée : on n'exécute plus, on lit son rapport de clôture.
  if (options.openExecution && hasClosureReport(task) && isLingClosed(task)) return { pathname: '/LingFinalReportScreen', params: { taskId } };
  if(task.trackingType==='combination' && task.combinationId){
    return {pathname:'/CombinationWindowScreen',params:{combinationId:task.combinationId}};
  }
  if (task.trackingType === 'simple' && task.valueConfig.intervalMode === 'time') {
    return { pathname: '/IntervalExecutionScreen', params: { taskId } };
  }
  if (task.trackingType === 'valeur_simple' || (task.trackingType === 'evolution' && task.valueConfig.evolutionMode === 'measurement')) {
    return {
      pathname: '/ValeurSimpleScreen',
      params: {
        taskId,
        ...(options.openExecution ? { openExecution: '1' } : {}),
        ...(options.smartValue ? { smartValue: options.smartValue } : {}),
        ...(options.smartDate ? { smartDate: options.smartDate } : {}),
      },
    };
  }
  if (task.trackingType === 'execution') {
    return {
      pathname: '/TaskDetailParamScreen',
      params: {
        taskId,
        tab: 'graphs',
        openExecution: '1',
        ...(options.smartValue ? { smartValue: options.smartValue } : {}),
        ...(options.smartDate ? { smartDate: options.smartDate } : {}),
      },
    };
  }
  if (task.trackingType === 'chronocompta') {
    return { pathname: '/ChronocomptaScreenV2', params: { taskId } };
  }
  if (task.trackingType === 'chronometer') {
    return { pathname: '/ChronometerScreen', params: { taskId } };
  }
  if (task.trackingType === 'program') {
    return { pathname: '/ProgramSessionsScreen', params: { taskId, focus: '1' } };
  }
  if (task.trackingType === 'counter') {
    return { pathname: '/CounterExecutionScreen', params: { taskId, ...(options.smartDate ? { smartDate: options.smartDate } : {}) } };
  }
  if (task.trackingType === 'counting_list') {
    return { pathname: '/CountingListScreen', params: { taskId } };
  }
  if (task.trackingType === 'pointage') {
    return { pathname: '/PointageScreen', params: { taskId } };
  }
  if (task.trackingType === 'rechute') {
    return { pathname: '/RechuteScreen', params: { taskId, ...(options.openExecution ? { openExecution: '1' } : {}), ...(options.smartDate ? { smartDate: options.smartDate } : {}) } };
  }
  return {
    pathname: '/TaskDetailParamScreen',
    params: {
      taskId,
      tab: 'graphs',
      ...(options.openExecution ? { openExecution: '1' } : {}),
      ...(options.keyboard ? { kb: '1' } : {}),
      ...(options.smartValue ? { smartValue: options.smartValue } : {}),
      ...(options.smartDate ? { smartDate: options.smartDate } : {}),
      ...(options.smartFlow ? { smartFlow: options.smartFlow } : {}),
    },
  };
}
