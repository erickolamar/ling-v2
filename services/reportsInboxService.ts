import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  setDoc,
} from 'firebase/firestore';

import { getCurrentUser } from '@/services/authService';
import { requireDb } from '@/firebaseConfig';
import { logAppError } from '@/utils/logger';
import { subscribeAllExecutions, subscribeTasks } from '@/services/tasksService';
import type { Execution, Task, TrackingType } from '@/utils/types';
import { executionReportDisplay } from '@/utils/trackingFocus';

export type LingReportItem = {
  id: string;
  executionId: string;
  taskId: string;
  ownerDisplayName?: string;
  ownerEmail?: string;
  taskTitle: string;
  taskDescription: string;
  date: string;
  createdAt?: string;
  trackingType: TrackingType;
  value: number;
  displayValue: string;
  actionLabel?: string;
};

const openedReportIds = new Set<string>();
const openedReportListeners = new Set<() => void>();
let openedReportsUnsubscribe: (() => void) | null = null;
let openedReportsCurrentUserId: string | null = null;
let openedReportsSubscriberCount = 0;

function getReportSortKey(report: Pick<LingReportItem, 'createdAt' | 'date'>) {
  return report.createdAt ?? `${report.date}T00:00:00.000Z`;
}

function emitOpenedReportChange() {
  openedReportListeners.forEach((listener) => listener());
}

function getOpenedReportsCollection(userId: string) {
  return collection(requireDb(), 'users', userId, 'reportReads');
}

function stopOpenedReportsListener() {
  openedReportsUnsubscribe?.();
  openedReportsUnsubscribe = null;
  openedReportsCurrentUserId = null;
}

function startOpenedReportsListener(userId: string) {
  if (openedReportsCurrentUserId === userId && openedReportsUnsubscribe) {
    return;
  }

  stopOpenedReportsListener();
  openedReportIds.clear();
  emitOpenedReportChange();

  openedReportsCurrentUserId = userId;
  openedReportsUnsubscribe = onSnapshot(
    query(getOpenedReportsCollection(userId), orderBy('openedAt', 'desc')),
    (snapshot) => {
      openedReportIds.clear();
      snapshot.docs.forEach((item) => {
        openedReportIds.add(item.id);
      });
      emitOpenedReportChange();
    },
    (error) => {
      logAppError('ReportsInboxService.subscribeOpenedReports', error);
    }
  );
}

export function buildLingReportItems(tasks: Task[], executions: Execution[]): LingReportItem[] {
  const taskById = new Map(tasks.map((task) => [task.id, task] as const));

  return executions
    .filter((execution) => execution.reportStatus !== 'awaiting' && execution.reportStatus !== 'draft')
    .map((execution) => {
      const task = taskById.get(execution.taskId);
      if (!task) return null;

      return {
        id: execution.id,
        executionId: execution.id,
        taskId: task.id,
        ownerDisplayName: execution.ownerDisplayName?.trim() || undefined,
        ownerEmail: execution.ownerEmail?.trim() || undefined,
        taskTitle: task.title,
        taskDescription: task.description,
        date: execution.date,
        createdAt: execution.createdAt,
        trackingType: execution.trackingType,
        value: execution.value,
        displayValue: executionReportDisplay(task, execution),
        actionLabel: execution.justificationRequired && !execution.justification?.trim() ? 'Justification à ajouter' :
          execution.reportStatus === 'awaiting' ? 'Rapport à compléter' : undefined,
      } as LingReportItem;
    })
    .filter((item): item is LingReportItem => Boolean(item))
    .sort((left, right) => getReportSortKey(right).localeCompare(getReportSortKey(left)));
}

export function subscribeLingReports(
  onData: (items: LingReportItem[]) => void,
  onError?: (error: Error) => void
) {
  let tasks: Task[] = [];
  let executions: Execution[] = [];

  const emit = () => onData(buildLingReportItems(tasks, executions));

  const stopTasks = subscribeTasks(
    (nextTasks) => {
      tasks = nextTasks;
      emit();
    },
    onError
  );

  const stopExecutions = subscribeAllExecutions(
    (nextExecutions) => {
      executions = nextExecutions;
      emit();
    },
    onError
  );

  return () => {
    stopTasks();
    stopExecutions();
  };
}

export function markReportOpened(reportId: string) {
  if (openedReportIds.has(reportId)) return;
  openedReportIds.add(reportId);
  emitOpenedReportChange();

  const currentUser = getCurrentUser();
  if (!currentUser) return;

  void setDoc(doc(requireDb(), 'users', currentUser.uid, 'reportReads', reportId), {
    reportId,
    openedAt: new Date().toISOString(),
    ownerId: currentUser.uid,
  }).catch((error) => {
    logAppError('ReportsInboxService.markReportOpened', error);
  });
}

export function isReportOpened(reportId: string) {
  return openedReportIds.has(reportId);
}

export function subscribeOpenedReports(onChange: () => void) {
  openedReportListeners.add(onChange);
  openedReportsSubscriberCount += 1;

  const currentUser = getCurrentUser();
  if (currentUser) {
    startOpenedReportsListener(currentUser.uid);
  }

  return () => {
    openedReportListeners.delete(onChange);
    openedReportsSubscriberCount = Math.max(0, openedReportsSubscriberCount - 1);
    if (openedReportsSubscriberCount === 0) {
      stopOpenedReportsListener();
      openedReportIds.clear();
    }
  };
}
