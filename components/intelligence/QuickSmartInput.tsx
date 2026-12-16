import { useRouter } from 'expo-router';

import { SmartInput } from '@/components/intelligence/SmartInput';
import { executionRoute } from '@/utils/executionNavigation';
import type { Execution, Task } from '@/utils/types';

/** Saisie intelligente câblée sur la navigation de l'application (utilisée dans la feuille du bouton « + »). */
export function QuickSmartInput({ tasks, executions }: { tasks: Task[]; executions: Execution[] }) {
  const router = useRouter();
  return (
    <SmartInput
                compact
                autoFocus
                tasks={tasks}
                onOpenTask={(selection, mode) => {
                  if (mode === "detail") {
                    router.push({ pathname: "/TaskDetailParamScreen", params: { taskId: selection.task.id, tab: "graphs" } } as never);
                    return;
                  }
                  router.push(executionRoute(selection.task, {
                    openExecution: true,
                    smartFlow: mode,
                    smartValue: selection.parse.value ? String(selection.parse.value) : "",
                    smartDate: selection.parse.date,
                  }) as never);
                }}
                onCollective={(draft) => router.push({
                  pathname: draft.kind === "group" ? "/GroupsScreen" : "/CombinationsScreen",
                  params: draft.kind === "group"
                    ? {
                        smartCreate: "1",
                        smartName: draft.title,
                        smartTarget: draft.targetValue ? String(draft.targetValue) : "",
                        smartDurationDays: draft.durationDays ? String(draft.durationDays) : "30",
                      }
                    : {
                        smartCreate: "1",
                        smartName: draft.title,
                        smartDescription: draft.tasks.map((task) => task.title).join(" · "),
                        smartTaskIds: JSON.stringify(draft.tasks.map((task) => task.id)),
                      },
                } as never)}
                executions={executions}
                onModify={(task, draft) => router.push({ pathname: "/LingWizardScreen", params: { taskId: task.id, smartTarget: draft.value !== undefined ? String(draft.value) : "" } } as never)}
                onReports={(task) => router.push({ pathname: "/LingReportsScreen", params: { taskId: task.id } } as never)}
                onOpenReport={(taskId, executionId) => router.push({ pathname: "/reportDetail", params: { taskId, executionId } } as never)}
                onCombinationCreated={(result) => router.push({ pathname: "/CombinationDetailScreen", params: { combinationId: result.combinationId } } as never)}
                onCreate={(draft) => router.push({
                  pathname: "/LingWizardScreen",
                  params: {
                    smartTitle: draft.draftTitle || draft.raw,
                    smartTarget: draft.value !== undefined ? String(draft.value) : "",
                    smartUnit: draft.unit || "",
                    smartFrequency: draft.frequency || "",
                    smartDurationDays: draft.durationDays ? String(draft.durationDays) : "",
                  },
                } as never)}
              />
  );
}
