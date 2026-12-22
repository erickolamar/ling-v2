import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { LingFicheBody } from '@/components/LingFicheBody';
import { TransformListSheet } from '@/components/TransformListSheet';
import { subscribeExecutionsForTask, subscribeTasks } from '@/services/tasksService';
import { executionRoute } from '@/utils/executionNavigation';
import { dashboardRoute, settingsRoute } from '@/utils/lingActions';
import { activePalette as p } from '@/utils/activePalette';
import { getTrackingTypeLabel, type Execution, type Task } from '@/utils/types';

/**
 * La fiche d'une Ling : sa carte d'identité.
 *
 * Elle s'ouvre d'un appui sur le nom ou la carte d'une Ling, où que l'on soit
 * dans l'application. Un seul appel suffit : `openLingFiche(taskId)`.
 */

let currentId: string | null = null;
const listeners = new Set<() => void>();

/** Ouvre la fiche de cette Ling, depuis n'importe quel écran. */
export function openLingFiche(taskId: string) {
  currentId = taskId;
  listeners.forEach((l) => l());
}

/** Ferme la fiche. */
export function closeLingFiche() {
  currentId = null;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function useOpenFicheId() {
  return useSyncExternalStore(subscribe, () => currentId, () => currentId);
}

/** Monté une seule fois, dans la mise en page de l'application. */
export function LingFicheHost() {
  const taskId = useOpenFicheId();
  const router = useRouter();
  const [task, setTask] = useState<Task | null>(null);
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [transformOpen, setTransformOpen] = useState(false);

  useEffect(() => {
    if (!taskId) { setTask(null); setExecutions([]); return; }
    const stopTasks = subscribeTasks((list) => {
      setTask(list.find((t) => t.id === taskId) ?? null);
    }, undefined, true, true);
    const stopExecutions = subscribeExecutionsForTask(taskId, setExecutions);
    return () => { stopTasks?.(); stopExecutions?.(); };
  }, [taskId]);

  const paramRows = useMemo(() => {
    if (!task) return [];
    const cfg = task.valueConfig ?? {};
    const rows: { label: string; value: string }[] = [
      { label: 'Type', value: getTrackingTypeLabel(task.trackingType) },
    ];
    if (task.targetValue) rows.push({ label: 'Objectif', value: `${task.targetValue}${cfg.valueUnit ? ` ${cfg.valueUnit}` : ''}` });
    if (task.startDate) rows.push({ label: 'Période', value: `${task.startDate}${task.endDate ? ` → ${task.endDate}` : ''}` });
    if (cfg.listeDevise) rows.push({ label: 'Devise', value: cfg.listeDevise });
    return rows;
  }, [task]);

  const go = (route: unknown) => {
    closeLingFiche();
    router.push(route as never);
  };

  const latest = useMemo(
    () => [...executions].sort((a, b) => `${b.date}${b.createdAt ?? ''}`.localeCompare(`${a.date}${a.createdAt ?? ''}`))[0] ?? null,
    [executions],
  );

  if (!taskId || !task) return null;
  const canTransform = task.trackingType === 'list_calculated';
  const unit = task.valueConfig?.valueUnit?.trim() ?? '';

  return (
    <>
    {transformOpen ? (
      <TransformListSheet task={task} executions={executions} onClose={() => setTransformOpen(false)}
        onDone={(created) => { setTransformOpen(false); closeLingFiche(); router.push(dashboardRoute(created, 'dashboard') as never); }} />
    ) : null}
    <Modal animationType="slide" transparent visible={!transformOpen} onRequestClose={closeLingFiche}>
      <View style={styles.overlay}>
        <Pressable accessibilityLabel="Fermer la fiche" onPress={closeLingFiche} style={styles.backdrop} />
        <View style={[styles.sheet, { backgroundColor: p.surface, borderColor: p.border }]}>
          <View style={[styles.grip, { backgroundColor: p.border }]} />
          <View style={styles.header}>
            <View style={[styles.avatar, { backgroundColor: p.primaryContainer }]}>
              <Text style={[styles.avatarText, { color: p.primary }]}>{(task.title ?? '?').trim().slice(0, 1).toUpperCase()}</Text>
            </View>
            <View style={styles.headerText}>
              <Text numberOfLines={1} style={[styles.title, { color: p.text }]}>{task.title}</Text>
              <Text numberOfLines={1} style={[styles.subtitle, { color: p.textMuted }]}>
                {getTrackingTypeLabel(task.trackingType)}
              </Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Fermer" hitSlop={10} onPress={closeLingFiche}>
              <Text style={[styles.close, { color: p.textMuted }]}>✕</Text>
            </Pressable>
          </View>
          <LingFicheBody
            task={task}
            executions={executions}
            unit={unit}
            paramRows={paramRows}
            onExecute={() => go(executionRoute(task, { openExecution: true }))}
            onReport={() => go({ pathname: '/LingFollowReportScreen', params: { taskId: task.id } })}
            onEditParams={() => go(settingsRoute(task))}
            onOpenReports={() => go(dashboardRoute(task, 'reports'))}
            onOpenExecution={(executionId) => go({ pathname: '/reportDetail', params: { taskId: task.id, executionId } })}
            onOpenHistory={() => go(dashboardRoute(task, 'history'))}
            onOpenCalendar={() => go(dashboardRoute(task, 'calendar'))}
            more={[
              { icon: 'grid-outline', label: 'Tableau de bord', onPress: () => go(dashboardRoute(task, 'dashboard')) },
              { icon: 'time-outline', label: 'Historique', onPress: () => go(dashboardRoute(task, 'history')) },
              { icon: 'calendar-outline', label: 'Calendrier des occurrences', onPress: () => go(dashboardRoute(task, 'calendar')) },
              ...(canTransform ? [{ icon: 'swap-horizontal-outline' as const, label: 'Transformer en Calcul pointage', onPress: () => setTransformOpen(true) }] : []),
              { icon: 'options-outline', label: 'Paramètres de cette Ling', onPress: () => go(settingsRoute(task)) },
              ...(latest ? [{ icon: 'document-text-outline' as const, label: 'Dernier bilan', onPress: () => go({ pathname: '/reportDetail', params: { taskId: task.id, executionId: latest.id } }) }] : []),
              { icon: 'flag-outline', label: 'Bilan de fin', onPress: () => go({ pathname: '/LingFinalReportScreen', params: { taskId: task.id } }) },
              ...(task.trackingType === 'program'
                ? [{ icon: 'repeat-outline' as const, label: 'Séances du programme', onPress: () => go({ pathname: '/ProgramSessionsScreen', params: { taskId: task.id } }) }]
                : []),
              ...(task.folderId
                ? [{ icon: 'albums-outline' as const, label: 'Sa combinaison', onPress: () => go({ pathname: '/FolderDetailScreen', params: { folderId: task.folderId as string } }) }]
                : []),
              { icon: 'people-outline', label: 'Vue groupe', onPress: () => go({ pathname: '/LingGroupScreen', params: { taskId: task.id } }) },
            ]}
          />
        </View>
      </View>
    </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  avatar: { alignItems: 'center', borderRadius: 14, height: 42, justifyContent: 'center', width: 42 },
  avatarText: { fontSize: 18, fontWeight: '800' },
  backdrop: { flex: 1 },
  close: { fontSize: 17, fontWeight: '700', paddingHorizontal: 4 },
  header: { alignItems: 'center', flexDirection: 'row', gap: 10, marginBottom: 6 },
  headerText: { flex: 1, minWidth: 0 },
  subtitle: { fontSize: 11.5, fontWeight: '600' },
  title: { fontSize: 17, fontWeight: '800' },
  grip: { alignSelf: 'center', borderRadius: 3, height: 5, marginBottom: 8, marginTop: 8, width: 44 },
  overlay: { backgroundColor: 'rgba(4, 7, 14, 0.5)', flex: 1, justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 26, borderTopRightRadius: 26, borderTopWidth: 1, maxHeight: '92%', paddingBottom: 14, paddingHorizontal: 14 },
});
