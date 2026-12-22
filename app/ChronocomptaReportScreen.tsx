import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  subscribeExecutionsForTask,
  subscribeTaskById,
} from '@/services/tasksService';
import {
  computeChronocomptaTargetCount,
  getElapsedRhythmTarget,
  type Execution,
  type Task,
} from '@/utils/types';
import {
  formatChronocomptaNextSessionLabel,
  getChronocomptaNextSessionShiftHours,
  todayKey,
} from '@/utils/date';
import { logAppError } from '@/utils/logger';
import { activePalette } from '@/utils/activePalette';

const palette = {
  background: activePalette.background,
  surface: activePalette.surface,
  surfaceSoft: activePalette.surfaceSecondary,
  border: activePalette.border,
  text: activePalette.text,
  textSecondary: activePalette.textSecondary,
  gold: activePalette.gold,
  goldSoft: activePalette.surfaceSecondary,
  tick: activePalette.textMuted,
  green: activePalette.primary,
  greenDark: activePalette.primary,
  danger: activePalette.danger,
};

function pad(value: number) {
  return String(value).padStart(2, '0');
}

function formatClock(value: string | Date) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatDuration(seconds: number) {
  const safe = Math.max(0, Math.round(seconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  if (hours > 0) return `${hours} h ${pad(minutes)}`;
  return `${minutes} min`;
}

function getActionIcon(type: string) {
  switch (type) {
    case 'start':
      return 'play-circle-outline' as const;
    case 'pause':
      return 'pause-circle-outline' as const;
    case 'reset':
      return 'refresh-outline' as const;
    case 'milestone':
      return 'flag-outline' as const;
    case 'save':
      return 'checkmark-circle-outline' as const;
    case 'adjust':
      return 'time-outline' as const;
    default:
      return 'ellipse-outline' as const;
  }
}

export default function ChronocomptaReportScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { taskId, executionId } = useLocalSearchParams<{
    taskId: string;
    executionId: string;
  }>();
  const [task, setTask] = useState<Task | null>(null);
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!taskId) return undefined;
    const unsubscribe = subscribeTaskById(
      taskId,
      (data) => {
        setTask(data ?? null);
        setLoading(false);
      },
      (serviceError) => {
        logAppError('ChronocomptaReportScreen.task', serviceError);
        setError(serviceError.message);
        setLoading(false);
      },
    );
    return unsubscribe;
  }, [taskId]);

  useEffect(() => {
    if (!taskId) return undefined;
    return subscribeExecutionsForTask(
      taskId,
      setExecutions,
      (serviceError) => logAppError('ChronocomptaReportScreen.executions', serviceError),
    );
  }, [taskId]);

  const execution = useMemo(
    () => executions.find((item) => item.id === executionId) ?? null,
    [executions, executionId],
  );
  const stepMinutes = Math.max(1, task?.valueConfig.chronocomptaMinutes ?? 12);
  const stepSeconds = stepMinutes * 60;
  const durationDays = task
    ? Math.max(
        1,
        task.valueConfig.durationDays ??
          Math.max(
            1,
            Math.floor(
              (new Date(`${task.endDate}T00:00:00`).getTime() -
                new Date(`${task.startDate}T00:00:00`).getTime()) /
                86_400_000,
            ) + 1,
          ),
      )
    : 1;
  const totalTarget = task
    ? task.valueConfig.pointageTarget ??
      computeChronocomptaTargetCount(
        task.targetValue ?? 0,
        task.valueConfig.chronocomptaStartHours ?? 0,
        stepMinutes,
      )
    : 0;
  const dailyTarget = Math.max(1, Math.ceil((totalTarget || 1) / durationDays));
  const reportDate = execution?.date ?? todayKey();
  const todayExecutions = useMemo(
    () => executions.filter((item) => item.date === reportDate),
    [executions, reportDate],
  );
  const todayHits = todayExecutions.reduce(
    (total, item) => total + (item.chronocomptaHits ?? item.value ?? 0),
    0,
  );
  const todayDuration = todayExecutions.reduce(
    (total, item) => total + Math.max(0, item.durationSeconds ?? 0),
    0,
  );
  const sessionHits = execution?.chronocomptaHits ?? execution?.value ?? 0;
  const sessionDuration = execution?.durationSeconds ?? 0;
  const percent = dailyTarget > 0 ? Math.min(100, Math.round((todayHits / dailyTarget) * 100)) : 0;
  const rhythmTarget = task
    ? getElapsedRhythmTarget(
        task,
        execution?.createdAt ? new Date(execution.createdAt) : new Date(),
      )
    : 0;
  const rhythmDelta = todayHits - rhythmTarget;
  const rhythmLabel = rhythmDelta < 0 ? 'En retard' : rhythmDelta > 0 ? 'En avance' : 'À jour';
  const nextSession = task
    ? formatChronocomptaNextSessionLabel(
        task.reminders?.[0],
        new Date(),
        getChronocomptaNextSessionShiftHours(rhythmDelta),
        stepMinutes,
      )
    : '—';

  if (loading) {
    return (
      <View style={[styles.root, styles.center]}>
        <Text style={styles.secondary}>Chargement du rapport…</Text>
      </View>
    );
  }

  if (!task || !execution) {
    return (
      <View style={[styles.root, styles.center, { padding: 24 }]}>
        <Text style={styles.title}>Rapport introuvable</Text>
        <Text style={[styles.secondary, { textAlign: 'center', marginTop: 8 }]}>
          {error ?? 'Cette exécution n’est plus disponible.'}
        </Text>
        <Pressable style={styles.primary} onPress={() => router.back()}>
          <Text style={styles.primaryLabel}>Retour</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <View style={[styles.topBar, { paddingTop: Math.max(insets.top, 10) }]}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={styles.iconButton}>
          <Ionicons name="chevron-back" size={24} color={palette.text} />
        </Pressable>
        <Text style={styles.topTitle}>Rapport d’exécution</Text>
        <Pressable
          onPress={() =>
            router.push({
              pathname: '/TaskDetailParamScreen',
              params: { taskId: task.id, tab: 'graphs' },
            } as never)
          }
          hitSlop={12}
          style={styles.iconButton}
        >
          <Ionicons name="stats-chart-outline" size={21} color={palette.text} />
        </Pressable>
      </View>

      <ScrollView
        bounces={false}
        overScrollMode="never"
        contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 24) + 24 }]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.kicker}>{task.title}</Text>
        <Text style={styles.date}>{execution.date}</Text>

        <View style={styles.hero}>
          <Text style={styles.heroLabel}>Valeur de cette exécution</Text>
          <Text style={styles.heroValue}>
            {sessionHits} palier{sessionHits > 1 ? 's' : ''}
          </Text>
          <Text style={styles.heroMeta}>
            {formatDuration(sessionDuration)} · {sessionHits} × {stepMinutes} min
          </Text>
        </View>

        <View style={styles.grid}>
          <View style={styles.cell}>
            <Text style={styles.cellLabel}>Cumul journalier</Text>
            <Text style={styles.cellValue}>{todayHits} / {dailyTarget}</Text>
          </View>
          <View style={styles.cell}>
            <Text style={styles.cellLabel}>{todayHits >= dailyTarget ? 'Objectif du jour' : 'Encore à faire'}</Text>
            <Text style={styles.cellValue}>{todayHits >= dailyTarget ? 'Atteint' : `${dailyTarget - todayHits} palier${dailyTarget - todayHits > 1 ? 's' : ''}`}</Text>
          </View>
          <View style={styles.cell}>
            <Text style={styles.cellLabel}>Temps cumulé</Text>
            <Text style={styles.cellValue}>{formatDuration(todayDuration)}</Text>
          </View>
          <View style={styles.cell}>
            <Text style={styles.cellLabel}>Objectif total</Text>
            <Text style={styles.cellValue}>{totalTarget} paliers</Text>
          </View>
        </View>

        <View style={styles.row}>
          <Text style={styles.rowLabel}>Rythme global</Text>
          <Text style={[styles.rowValue, rhythmDelta < 0 ? { color: palette.danger } : null]}>
            {rhythmLabel} ({rhythmDelta >= 0 ? '+' : ''}{Math.round(rhythmDelta)})
          </Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Prochaine séance</Text>
          <Text style={styles.rowValue}>{nextSession}</Text>
        </View>

        <Text style={styles.section}>Détail de la séance</Text>
        {[...(execution.actionHistory ?? [])]
          .sort((left, right) => left.timestamp.localeCompare(right.timestamp))
          .slice(-12)
          .map((action) => (
          <View key={action.id} style={styles.actionRow}>
            <Ionicons
              name={getActionIcon(action.type)}
              size={14}
              color={action.type === 'pause' ? palette.danger : palette.gold}
              style={{ marginTop: 2 }}
            />
            <Text style={styles.actionTime}>{formatClock(action.timestamp)}</Text>
            <Text style={styles.actionLabel}>{action.label}</Text>
          </View>
        ))}
        {!execution.actionHistory?.length ? (
          <Text style={styles.secondary}>Aucune action détaillée pour cette exécution.</Text>
        ) : null}

        <Text style={styles.section}>Commentaire</Text>
        <Text style={styles.comment}>
          {execution.note?.trim() || 'Aucun commentaire.'}
        </Text>

        <Pressable
          style={styles.primary}
          onPress={() =>
            router.push({
              pathname: '/TaskDetailParamScreen',
              params: { taskId: task.id, tab: 'graphs' },
            } as never)
          }
        >
          <Text style={styles.primaryLabel}>Voir le dashboard</Text>
        </Pressable>
        <Pressable
          style={styles.ghost}
          onPress={() =>
            router.push({
              pathname: '/ChronocomptaScreenV2',
              params: { taskId: task.id },
            } as never)
          }
        >
          <Text style={styles.ghostLabel}>Nouvelle séance</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.background },
  center: { alignItems: 'center', justifyContent: 'center', gap: 10 },
  topBar: {
    alignItems: 'center',
    flexDirection: 'row',
    paddingHorizontal: 12,
    paddingBottom: 8,
    gap: 8,
  },
  iconButton: { alignItems: 'center', justifyContent: 'center', height: 40, width: 40 },
  topTitle: { color: palette.text, fontSize: 17, fontWeight: '700', flex: 1, textAlign: 'center' },
  content: { paddingHorizontal: 20, paddingTop: 10 },
  kicker: { color: palette.textSecondary, fontSize: 14, textTransform: 'uppercase', letterSpacing: 0.6 },
  date: { color: palette.text, fontSize: 28, fontWeight: '800', marginTop: 4 },
  hero: {
    backgroundColor: palette.surface,
    borderColor: palette.border,
    borderRadius: 20,
    borderWidth: 1,
    marginTop: 18,
    padding: 20,
  },
  heroLabel: { color: palette.textSecondary, fontSize: 13, textTransform: 'uppercase', letterSpacing: 0.5 },
  heroValue: { color: palette.gold, fontSize: 38, fontWeight: '900', marginTop: 6 },
  heroMeta: { color: palette.textSecondary, fontSize: 14, marginTop: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 16 },
  cell: {
    backgroundColor: palette.surface,
    borderColor: palette.border,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 10,
    padding: 14,
    width: '48%',
    marginRight: '2%',
  },
  cellLabel: { color: palette.textSecondary, fontSize: 13 },
  cellValue: { color: palette.text, fontSize: 20, fontWeight: '800', marginTop: 4 },
  row: {
    borderBottomColor: palette.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 12,
  },
  rowLabel: { color: palette.textSecondary, fontSize: 14 },
  rowValue: { color: palette.text, fontSize: 15, fontWeight: '700' },
  section: { color: palette.text, fontSize: 17, fontWeight: '800', marginTop: 22, marginBottom: 8 },
  actionRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingVertical: 5 },
  bullet: { backgroundColor: palette.gold, borderRadius: 999, height: 7, width: 7, marginTop: 6 },
  actionTime: { color: palette.textSecondary, fontSize: 13, width: 44 },
  actionLabel: { color: palette.text, fontSize: 14, flex: 1 },
  comment: { color: palette.text, fontSize: 15, lineHeight: 21 },
  primary: {
    alignItems: 'center',
    backgroundColor: palette.green,
    borderRadius: 22,
    justifyContent: 'center',
    marginTop: 24,
    minHeight: 56,
  },
  primaryLabel: { color: activePalette.primaryText, fontSize: 17, fontWeight: '800' },
  ghost: { alignItems: 'center', justifyContent: 'center', marginTop: 10, minHeight: 46 },
  ghostLabel: { color: palette.textSecondary, fontSize: 15, fontWeight: '700' },
  secondary: { color: palette.textSecondary, fontSize: 14 },
  title: { color: palette.text, fontSize: 20, fontWeight: '800' },
});
