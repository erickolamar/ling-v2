import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { LoadingState } from '@/components/LoadingState';
import { useAuth } from '@/providers/AuthProvider';
import { subscribeGroups } from '@/services/groupsService';
import { buildReportingSummary } from '@/services/reportingService';
import { subscribeAllExecutions, subscribeTasks } from '@/services/tasksService';
import { logAppError } from '@/utils/logger';
import { activePalette } from '@/utils/activePalette';
import {
  formatClockTime,
  formatHumanDate,
  todayKey,
} from '@/utils/date';
import {
  getElapsedRhythmTarget,
  getExecutionEffectiveValue,
  type Execution,
  type Group,
  type ReportingSummary,
  type Task,
} from '@/utils/types';

const palette = {
  background: activePalette.background,
  surface: activePalette.surface,
  card: activePalette.surfaceSecondary,
  border: activePalette.border,
  text: activePalette.text,
  muted: activePalette.textSecondary,
  faint: activePalette.textMuted,
  accent: activePalette.primary,
  accentSoft: activePalette.primaryContainer,
  gold: activePalette.gold,
  danger: activePalette.danger,
  note: activePalette.surfaceSecondary,
  noteBorder: activePalette.border,
};

const serif = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia',
});

type Period = 'day' | 'week' | 'month';

type Detail =
  | { kind: 'days' }
  | { kind: 'day'; date: string }
  | { kind: 'hours' }
  | { kind: 'hour'; hour: number }
  | { kind: 'lings' }
  | { kind: 'risk' }
  | { kind: 'ling'; taskId: string }
  | { kind: 'weeks' };

function startOfDay(value: Date) {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
}

function startOfWeek(value: Date) {
  const date = startOfDay(value);
  const offset = (date.getDay() + 6) % 7;
  date.setDate(date.getDate() - offset);
  return date;
}

function startOfMonth(value: Date) {
  const date = startOfDay(value);
  date.setDate(1);
  return date;
}

function dateKey(value: Date) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function periodBounds(period: Period, reference: Date) {
  if (period === 'day') {
    const start = startOfDay(reference);
    return { start, end: start, days: 1 };
  }
  if (period === 'week') {
    const start = startOfWeek(reference);
    const end = new Date(start);
    end.setDate(end.getDate() + 6);
    return { start, end, days: 7 };
  }
  const start = startOfMonth(reference);
  const end = new Date(start.getFullYear(), start.getMonth() + 1, 0);
  return { start, end, days: end.getDate() };
}

function countInRange(executions: Execution[], start: Date, end: Date) {
  const startKey = dateKey(start);
  const endKey = dateKey(end);
  return executions.filter(
    (item) => item.date >= startKey && item.date <= endKey,
  ).length;
}

function inDateRange(itemDate: string, start: Date, end: Date) {
  return itemDate >= dateKey(start) && itemDate <= dateKey(end);
}

function buildPath(points: { x: number; y: number }[]) {
  if (!points.length) return '';
  return points
    .map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x},${point.y}`)
    .join(' ');
}

function shiftReference(period: Period, reference: Date, direction: number) {
  const next = new Date(reference);
  if (period === 'day') next.setDate(next.getDate() + direction);
  else if (period === 'week') next.setDate(next.getDate() + direction * 7);
  else next.setMonth(next.getMonth() + direction, 1);
  return next;
}

export default function ReportingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, loading: authLoading } = useAuth();
  const [summary, setSummary] = useState<ReportingSummary | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [period, setPeriod] = useState<Period>('week');
  const [referenceDate, setReferenceDate] = useState(() => new Date());
  const [detail, setDetail] = useState<Detail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading) return undefined;
    if (!user) {
      setSummary(null);
      setLoading(false);
      setError(null);
      return undefined;
    }

    let nextTasks: Task[] = [];
    let nextExecutions: Execution[] = [];
    let nextGroups: Group[] = [];

    const recompute = () => {
      setTasks(nextTasks);
      setExecutions(nextExecutions);
      setGroups(nextGroups);
      setSummary(buildReportingSummary(nextTasks, nextExecutions, nextGroups));
      setLoading(false);
    };

    const handleError = (serviceError: Error) => {
      logAppError('ReportingScreen.subscription', serviceError);
      setError(serviceError.message);
      setLoading(false);
    };

    setLoading(true);
    setError(null);

    const stopTasks = subscribeTasks((value) => {
      nextTasks = value;
      recompute();
    }, handleError);
    const stopExecutions = subscribeAllExecutions((value) => {
      nextExecutions = value;
      recompute();
    }, handleError);
    const stopGroups = subscribeGroups((value) => {
      nextGroups = value;
      recompute();
    }, handleError);

    return () => {
      stopTasks();
      stopExecutions();
      stopGroups();
    };
  }, [authLoading, user]);

  const metrics = useMemo(() => {
    if (!summary) return null;
    const bounds = periodBounds(period, referenceDate);
    const dayMs = 86_400_000;
    const previousEnd = new Date(bounds.start.getTime() - dayMs);
    const previousStart = new Date(
      previousEnd.getTime() - (bounds.days - 1) * dayMs,
    );

    const periodExecutions = executions.filter((item) =>
      inDateRange(item.date, bounds.start, bounds.end),
    );
    const currentCount = periodExecutions.length;
    const previousCount = countInRange(
      executions,
      previousStart,
      previousEnd,
    );
    const deltaPercent =
      previousCount > 0
        ? Math.round(((currentCount - previousCount) / previousCount) * 100)
        : null;
    const average = currentCount / Math.max(1, bounds.days);

    const hourly = Array.from({ length: 24 }, () => 0);
    periodExecutions.forEach((item) => {
      if (!item.createdAt) return;
      const hour = new Date(item.createdAt).getHours();
      if (Number.isFinite(hour) && hour >= 0 && hour < 24) hourly[hour] += 1;
    });
    const hourlyMax = Math.max(1, ...hourly);
    const peakHour = hourly.some((value) => value > 0)
      ? hourly.indexOf(Math.max(...hourly))
      : null;
    const morningTotal = hourly.slice(5, 12).reduce((total, value) => total + value, 0);
    const hourlyTotal = hourly.reduce((total, value) => total + value, 0);
    const morningPercent = hourlyTotal
      ? Math.round((morningTotal / hourlyTotal) * 100)
      : 0;

    const taskById = new Map(tasks.map((task) => [task.id, task]));
    const dayMap = new Map<string, number>();
    const lingMap = new Map<string, number>();
    periodExecutions.forEach((item) => {
      dayMap.set(item.date, (dayMap.get(item.date) ?? 0) + 1);
      lingMap.set(item.taskId, (lingMap.get(item.taskId) ?? 0) + 1);
    });
    const days = [...dayMap.entries()]
      .map(([date, count]) => ({ date, count }))
      .sort((left, right) => right.date.localeCompare(left.date));
    const lingRows = [...lingMap.entries()]
      .map(([taskId, count]) => ({
        taskId,
        title: taskById.get(taskId)?.title ?? 'Autres',
        count,
        percent: currentCount ? Math.round((count / currentCount) * 100) : 0,
      }))
      .sort((left, right) => right.count - left.count);
    const topTasks = lingRows.slice(0, 3);

    const weeks = Array.from({ length: 8 }, (_, index) => {
      const weekStart = startOfWeek(
        new Date(referenceDate.getTime() - (7 - index) * 7 * dayMs),
      );
      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekEnd.getDate() + 6);
      return {
        start: weekStart,
        end: weekEnd,
        count: countInRange(executions, weekStart, weekEnd),
      };
    });

    const atRisk = tasks
      .map((task) => {
        const total = executions
          .filter((item) => item.taskId === task.id)
          .reduce((value, item) => value + getExecutionEffectiveValue(item), 0);
        const achieved =
          task.trackingType === 'simple'
            ? (task.valueConfig.simpleStartValue ?? 0) + total
            : total;
        return { task, achieved, target: getElapsedRhythmTarget(task, referenceDate) };
      })
      .filter(
        (item) =>
          item.task.status !== 'completed' && item.achieved < item.target,
      )
      .sort((left, right) => left.achieved - right.achieved)
      .slice(0, 3);

    return {
      bounds,
      periodExecutions,
      currentCount,
      previousCount,
      deltaPercent,
      average,
      hourly,
      hourlyMax,
      peakHour,
      morningPercent,
      days,
      lingRows,
      topTasks,
      weeks,
      atRisk,
      totalLings: summary.totalTasks,
      totalExecutions: summary.totalExecutions,
      totalGroups: summary.totalGroups,
    };
  }, [summary, executions, tasks, period, referenceDate]);

  const isCurrentPeriod = useMemo(() => {
    if (!metrics) return true;
    const current = periodBounds(period, new Date());
    return (
      dateKey(metrics.bounds.start) === dateKey(current.start) &&
      dateKey(metrics.bounds.end) === dateKey(current.end)
    );
  }, [metrics, period]);

  const detailLing = useMemo(() => {
    if (!detail || detail.kind !== 'ling') return null;
    return tasks.find((task) => task.id === detail.taskId) ?? null;
  }, [detail, tasks]);

  const detailExecutions = useMemo(() => {
    if (!detail || !metrics) return [];
    if (detail.kind === 'day') {
      return metrics.periodExecutions
        .filter((item) => item.date === detail.date)
        .sort((left, right) =>
          (right.createdAt ?? '').localeCompare(left.createdAt ?? ''),
        );
    }
    if (detail.kind === 'hour') {
      return metrics.periodExecutions
        .filter((item) => {
          if (!item.createdAt) return false;
          return new Date(item.createdAt).getHours() === detail.hour;
        })
        .sort((left, right) =>
          (right.createdAt ?? '').localeCompare(left.createdAt ?? ''),
        );
    }
    if (detail.kind === 'ling') {
      return metrics.periodExecutions
        .filter((item) => item.taskId === detail.taskId)
        .sort((left, right) =>
          (right.createdAt ?? '').localeCompare(left.createdAt ?? ''),
        );
    }
    return [];
  }, [detail, metrics]);

  const lingTotals = useMemo(() => {
    if (!detailLing) return null;
    const total = executions
      .filter((item) => item.taskId === detailLing.id)
      .reduce((value, item) => value + getExecutionEffectiveValue(item), 0);
    const achieved =
      detailLing.trackingType === 'simple'
        ? (detailLing.valueConfig.simpleStartValue ?? 0) + total
        : total;
    const target = detailLing.targetValue ?? 0;
    return {
      total,
      achieved,
      progress:
        target > 0 ? Math.min(100, Math.round((achieved / target) * 100)) : 0,
      rhythm: getElapsedRhythmTarget(detailLing, referenceDate),
      lastDate: executions
        .filter((item) => item.taskId === detailLing.id)
        .map((item) => item.date)
        .sort()
        .at(-1),
    };
  }, [detailLing, executions, referenceDate]);

  const periodLabel = useMemo(() => {
    if (!metrics) return '';
    if (period === 'day') return formatHumanDate(dateKey(metrics.bounds.start));
    if (period === 'week') {
      return `${formatHumanDate(dateKey(metrics.bounds.start))} – ${formatHumanDate(
        dateKey(metrics.bounds.end),
      )}`;
    }
    return referenceDate.toLocaleDateString('fr-FR', {
      month: 'long',
      year: 'numeric',
    });
  }, [metrics, period, referenceDate]);

  const hourlyPoints = useMemo(() => {
    if (!metrics) return [];
    return metrics.hourly.slice(5, 23).map((value, index) => ({
      x: 8 + (index / 17) * 284,
      y: 78 - (value / metrics.hourlyMax) * 62,
    }));
  }, [metrics]);

  const weeklyPoints = useMemo(() => {
    if (!metrics) return [];
    const max = Math.max(1, ...metrics.weeks.map((week) => week.count));
    return metrics.weeks.map((week, index) => ({
      x: 10 + (index / 7) * 280,
      y: 58 - (week.count / max) * 42,
    }));
  }, [metrics]);

  const insight = useMemo(() => {
    if (!metrics) return '';
    if (metrics.peakHour !== null) {
      const end = Math.min(23, metrics.peakHour + 2);
      return `Programme tes Lings importantes entre ${String(
        metrics.peakHour,
      ).padStart(2, '0')}h et ${String(end).padStart(2, '0')}h : c’est ton pic d’exécution.`;
    }
    if (metrics.atRisk.length > 0) {
      return `Reprends d’abord ${metrics.atRisk
        .map((item) => item.task.title)
        .slice(0, 2)
        .join(' et ')} : le rythme attendu n’est pas encore atteint.`;
    }
    return 'Continue ce rythme : il est régulier et sans retard.';
  }, [metrics]);

  const canGoBack =
    detail?.kind === 'day' ||
    detail?.kind === 'hour' ||
    detail?.kind === 'ling';

  const openBack = () => {
    if (detail?.kind === 'day') setDetail({ kind: 'days' });
    else if (detail?.kind === 'hour') setDetail({ kind: 'hours' });
    else if (detail?.kind === 'ling') setDetail({ kind: 'lings' });
    else setDetail(null);
  };

  const detailTitle =
    detail?.kind === 'days'
      ? 'Composition par jour'
      : detail?.kind === 'day'
        ? formatHumanDate(detail.date)
        : detail?.kind === 'hours'
          ? 'Composition par heure'
          : detail?.kind === 'hour'
            ? `${String(detail.hour).padStart(2, '0')}h – ${String(
                detail.hour + 1,
              ).padStart(2, '0')}h`
            : detail?.kind === 'lings'
              ? 'Analyse par Ling'
              : detail?.kind === 'risk'
                ? 'Lings à surveiller'
                : detail?.kind === 'ling'
                  ? detailLing?.title ?? 'Ling'
                  : detail?.kind === 'weeks'
                    ? '8 dernières semaines'
                    : '';

  return (
    <View style={styles.root}>
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 10) }]}>
        <View style={styles.headerSide} />
        <Text style={styles.headerTitle}>Statistiques</Text>
        <View style={styles.headerSide} />
      </View>

      <ScrollView
        bounces={false}
        overScrollMode="never"
        style={{ flex: 1 }}
        contentContainerStyle={[styles.content, { paddingBottom: 140 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.periodNav}>
          <Pressable
            accessibilityLabel="Période précédente"
            onPress={() =>
              setReferenceDate((current) =>
                shiftReference(period, current, -1),
              )
            }
            style={styles.periodArrow}
          >
            <Ionicons name="chevron-back" size={18} color={palette.muted} />
          </Pressable>
          <View style={styles.periodCenter}>
            <Text style={styles.periodLabel}>{periodLabel}</Text>
            {!isCurrentPeriod ? (
              <Pressable onPress={() => setReferenceDate(new Date())}>
                <Text style={styles.todayLink}>Aujourd’hui</Text>
              </Pressable>
            ) : null}
          </View>
          <Pressable
            accessibilityLabel="Période suivante"
            onPress={() =>
              setReferenceDate((current) =>
                shiftReference(period, current, 1),
              )
            }
            style={styles.periodArrow}
          >
            <Ionicons name="chevron-forward" size={18} color={palette.muted} />
          </Pressable>
        </View>

        <View style={styles.segmented}>
          {[
            { key: 'day', label: 'Jour' },
            { key: 'week', label: 'Semaine' },
            { key: 'month', label: 'Mois' },
          ].map((item) => (
            <Pressable
              key={item.key}
              onPress={() => setPeriod(item.key as Period)}
              style={[
                styles.segment,
                period === item.key && styles.segmentActive,
              ]}
            >
              <Text
                style={[
                  styles.segmentText,
                  period === item.key && styles.segmentTextActive,
                ]}
              >
                {item.label}
              </Text>
            </Pressable>
          ))}
        </View>

        {error ? (
          <ErrorState
            title="Impossible de charger les statistiques"
            description={error}
          />
        ) : loading || !metrics ? (
          <LoadingState label="Calcul des statistiques..." />
        ) : (
          <>
            <Section index="01" question="Combien ?">
              <Pressable
                onPress={() => setDetail({ kind: 'days' })}
                style={styles.heroCard}
              >
                <View style={styles.heroTop}>
                  <Text style={styles.heroEyebrow}>
                    {period === 'day'
                      ? 'Réalisations du jour'
                      : period === 'week'
                        ? 'Réalisations cette semaine'
                        : 'Réalisations ce mois'}
                  </Text>
                  <View
                    style={[
                      styles.heroBadge,
                      metrics.deltaPercent !== null &&
                        metrics.deltaPercent < 0 &&
                        styles.heroBadgeBad,
                    ]}
                  >
                    <Ionicons
                      name={
                        metrics.deltaPercent !== null &&
                        metrics.deltaPercent < 0
                          ? 'trending-down'
                          : 'checkmark'
                      }
                      size={12}
                      color={
                        metrics.deltaPercent !== null &&
                        metrics.deltaPercent < 0
                          ? palette.danger
                          : palette.accent
                      }
                    />
                    <Text
                      style={[
                        styles.heroBadgeText,
                        metrics.deltaPercent !== null &&
                          metrics.deltaPercent < 0 &&
                          styles.heroBadgeTextBad,
                      ]}
                    >
                      {metrics.deltaPercent === null
                        ? 'Nouveau'
                        : `${metrics.deltaPercent >= 0 ? '+' : ''}${metrics.deltaPercent}%`}
                    </Text>
                  </View>
                </View>
                <Text style={styles.heroNumber}>{metrics.currentCount}</Text>
                <Text style={styles.heroSummary}>
                  {metrics.currentCount === 1
                    ? '1 exécution enregistrée'
                    : `${metrics.currentCount} exécutions enregistrées`}
                </Text>
                <View style={styles.heroTrack}>
                  <View
                    style={[
                      styles.heroFill,
                      {
                        width: `${Math.min(
                          100,
                          metrics.currentCount === 0
                            ? 0
                            : metrics.deltaPercent === null
                              ? 50
                              : Math.max(8, metrics.deltaPercent + 50),
                        )}%`,
                      },
                    ]}
                  />
                </View>
                <View style={styles.heroFooter}>
                  <Text style={styles.heroFooterText}>
                    {metrics.deltaPercent === null
                      ? 'Pas de comparaison'
                      : `${metrics.deltaPercent >= 0 ? '+' : ''}${metrics.deltaPercent}% vs période précédente`}
                  </Text>
                  <Text style={styles.heroFooterText}>
                    moy. {metrics.average.toFixed(1)} / jour
                  </Text>
                </View>
                <Text style={styles.composeLink}>Voir la composition ›</Text>
              </Pressable>
            </Section>

            <Section index="02" question="Quand ?">
              <View style={styles.card}>
                <View style={styles.cardHeader}>
                  <Text style={styles.cardTitle}>Rythme</Text>
                  <View style={styles.rowActions}>
                    {metrics.peakHour !== null ? (
                      <View style={styles.softBadge}>
                        <Text style={styles.softBadgeText}>
                          Pic {String(metrics.peakHour).padStart(2, '0')}h
                        </Text>
                      </View>
                    ) : null}
                    <Pressable onPress={() => setDetail({ kind: 'hours' })}>
                      <Text style={styles.cardLink}>Détails</Text>
                    </Pressable>
                  </View>
                </View>
                <Pressable onPress={() => setDetail({ kind: 'hours' })}>
                  <Svg width={300} height={86} viewBox="0 0 300 86">
                    <Path
                      d={buildPath(hourlyPoints)}
                      fill="none"
                      stroke={palette.accent}
                      strokeWidth={2}
                    />
                    {metrics.peakHour !== null ? (
                      <Circle
                        cx={hourlyPoints[metrics.peakHour - 5]?.x ?? 0}
                        cy={hourlyPoints[metrics.peakHour - 5]?.y ?? 0}
                        r={4}
                        fill={palette.accent}
                      />
                    ) : null}
                  </Svg>
                </Pressable>
                <View style={styles.hourLabels}>
                  {['05h', '08h', '11h', '14h', '17h', '20h'].map((label) => (
                    <Text key={label} style={styles.hourLabel}>
                      {label}
                    </Text>
                  ))}
                </View>
                <Text style={styles.cardStrong}>
                  {metrics.peakHour !== null
                    ? `Ton pic : ${String(metrics.peakHour).padStart(2, '0')}h – ${String(
                        Math.min(23, metrics.peakHour + 2),
                      ).padStart(2, '0')}h`
                    : 'Pas encore de pic identifiable'}
                </Text>
                <Text style={styles.cardMuted}>
                  {metrics.morningPercent}% de tes réalisations le matin.
                </Text>
              </View>
            </Section>

            <Section index="03" question="Où ?">
              <View style={styles.card}>
                <View style={styles.cardHeader}>
                  <Text style={styles.cardTitle}>Répartition</Text>
                  <Pressable onPress={() => setDetail({ kind: 'lings' })}>
                    <Text style={styles.cardLink}>Détails</Text>
                  </Pressable>
                </View>
                <View style={styles.donutRow}>
                  <Svg width={94} height={94} viewBox="0 0 100 100">
                    <Circle
                      cx={50}
                      cy={50}
                      r={38}
                      fill="none"
                      stroke={palette.border}
                      strokeWidth={12}
                    />
                    {metrics.topTasks
                      .reduce<{ nodes: React.ReactNode[]; offset: number }>(
                        (state, item, index) => {
                          const circumference = 2 * Math.PI * 38;
                          const length = circumference * (item.percent / 100);
                          const colors = [palette.accent, palette.gold, '#7FA3D8'];
                          state.nodes.push(
                            <Circle
                              key={item.taskId}
                              cx={50}
                              cy={50}
                              r={38}
                              fill="none"
                              stroke={colors[index] ?? palette.faint}
                              strokeWidth={12}
                              strokeDasharray={`${length} ${circumference}`}
                              strokeDashoffset={-state.offset}
                              rotation={-90}
                              origin="50, 50"
                            />,
                          );
                          state.offset += length;
                          return state;
                        },
                        { nodes: [], offset: 0 },
                      )
                      .nodes}
                  </Svg>
                  <View style={styles.topTasks}>
                    {metrics.topTasks.length === 0 ? (
                      <Text style={styles.cardMuted}>
                        Aucune exécution sur la période.
                      </Text>
                    ) : (
                      metrics.topTasks.map((item, index) => (
                        <Pressable
                          key={item.taskId}
                          onPress={() =>
                            setDetail({ kind: 'ling', taskId: item.taskId })
                          }
                          style={styles.taskRow}
                        >
                          <View
                            style={[
                              styles.taskDot,
                              {
                                backgroundColor:
                                  [palette.accent, palette.gold, '#7FA3D8'][
                                    index
                                  ] ?? palette.faint,
                              },
                            ]}
                          />
                          <Text style={styles.taskName} numberOfLines={1}>
                            {item.title}
                          </Text>
                          <Text style={styles.taskValue}>
                            {item.percent}% · {item.count}
                          </Text>
                          <Ionicons
                            name="chevron-forward"
                            size={12}
                            color={palette.faint}
                          />
                        </Pressable>
                      ))
                    )}
                  </View>
                </View>
              </View>
            </Section>

            <Section index="04" question="Comment ça évolue ?">
              <View style={styles.card}>
                <View style={styles.cardHeader}>
                  <Text style={styles.cardTitle}>Évolution</Text>
                  <View style={styles.rowActions}>
                    <Text style={styles.softBadgeText}>
                      {metrics.weeks[7]?.count ?? 0} cette semaine
                    </Text>
                    <Pressable onPress={() => setDetail({ kind: 'weeks' })}>
                      <Text style={styles.cardLink}>Détails</Text>
                    </Pressable>
                  </View>
                </View>
                <Svg width={300} height={68} viewBox="0 0 300 68">
                  <Path
                    d={buildPath(weeklyPoints)}
                    fill="none"
                    stroke={palette.accent}
                    strokeWidth={2}
                  />
                  {weeklyPoints.map((point, index) => (
                    <Circle
                      key={index}
                      cx={point.x}
                      cy={point.y}
                      r={2.5}
                      fill={palette.accent}
                    />
                  ))}
                </Svg>
                <View style={styles.weekLabels}>
                  {metrics.weeks.map((week, index) => (
                    <Text key={index} style={styles.weekLabel}>
                      S{index + 1}
                    </Text>
                  ))}
                </View>
                <Text style={styles.cardStrong}>
                  {metrics.deltaPercent === null
                    ? 'Nouvelle dynamique.'
                    : metrics.deltaPercent >= 0
                      ? `${metrics.deltaPercent}% de plus que la période précédente.`
                      : `${Math.abs(metrics.deltaPercent)}% de moins que la période précédente.`}
                </Text>
                <Text style={styles.cardMuted}>
                  {metrics.totalLings} Lings suivies · {metrics.totalExecutions}{' '}
                  exécutions au total.
                </Text>
              </View>
            </Section>

            <Section index="05" question="Alors quoi ?">
              <Pressable
                onPress={() => setDetail({ kind: 'risk' })}
                style={styles.noteCard}
              >
                <Ionicons name="bulb-outline" size={20} color={palette.gold} />
                <Text style={styles.noteText}>{insight}</Text>
              </Pressable>
            </Section>

            <Pressable
              onPress={() => router.push('/ProgressList')}
              style={styles.detailLink}
            >
              <Text style={styles.detailLinkText}>Voir le détail par Ling</Text>
              <Ionicons name="arrow-forward" size={15} color={palette.accent} />
            </Pressable>
          </>
        )}
      </ScrollView>

      <Modal
        visible={detail !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setDetail(null)}
      >
        <View style={styles.modalOverlay}>
          <Pressable
            style={styles.modalBackdrop}
            onPress={() => setDetail(null)}
          />
          <View style={styles.sheet}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              {canGoBack ? (
                <Pressable onPress={openBack} style={styles.sheetIcon}>
                  <Ionicons
                    name="chevron-back"
                    size={20}
                    color={palette.text}
                  />
                </Pressable>
              ) : (
                <View style={styles.sheetIcon} />
              )}
              <Text style={styles.sheetTitle} numberOfLines={1}>
                {detailTitle}
              </Text>
              <Pressable
                onPress={() => setDetail(null)}
                style={styles.sheetIcon}
              >
                <Ionicons name="close" size={20} color={palette.muted} />
              </Pressable>
            </View>

            <ScrollView
              style={{ maxHeight: 520 }}
              showsVerticalScrollIndicator={false}
            >
              {detail?.kind === 'days' ? (
                <View>
                  <Text style={styles.sheetHero}>{metrics?.currentCount ?? 0}</Text>
                  <Text style={styles.sheetSub}>
                    exécutions sur la période
                  </Text>
                  {metrics?.days.length === 0 ? (
                    <Text style={styles.sheetSub}>
                      Aucune exécution sur cette période.
                    </Text>
                  ) : null}
                  {metrics?.days.map((row) => (
                    <Pressable
                      key={row.date}
                      onPress={() => setDetail({ kind: 'day', date: row.date })}
                      style={styles.sheetRow}
                    >
                      <Text style={styles.sheetRowLabel}>
                        {formatHumanDate(row.date)}
                      </Text>
                      <Text style={styles.sheetRowValue}>{row.count}</Text>
                      <Ionicons
                        name="chevron-forward"
                        size={14}
                        color={palette.faint}
                      />
                    </Pressable>
                  ))}
                </View>
              ) : null}

              {detail?.kind === 'hours' ? (
                <View>
                  <Text style={styles.sheetHero}>
                    {String(metrics?.peakHour ?? 0).padStart(2, '0')}h
                  </Text>
                  <Text style={styles.sheetSub}>heure de pic</Text>
                  {metrics?.hourly
                    .slice(5, 23)
                    .map((count, index) => ({ hour: index + 5, count }))
                    .filter((row) => row.count > 0)
                    .map((row) => (
                      <Pressable
                        key={row.hour}
                        onPress={() =>
                          setDetail({ kind: 'hour', hour: row.hour })
                        }
                        style={styles.sheetRow}
                      >
                        <Text style={styles.sheetRowLabel}>
                          {String(row.hour).padStart(2, '0')}h –{' '}
                          {String(row.hour + 1).padStart(2, '0')}h
                        </Text>
                        <Text style={styles.sheetRowValue}>{row.count}</Text>
                        <Ionicons
                          name="chevron-forward"
                          size={14}
                          color={palette.faint}
                        />
                      </Pressable>
                    ))}
                </View>
              ) : null}

              {detail?.kind === 'lings' ? (
                <View>
                  <Text style={styles.sheetHero}>{metrics?.currentCount ?? 0}</Text>
                  <Text style={styles.sheetSub}>exécutions par Ling</Text>
                  {metrics?.lingRows.length === 0 ? (
                    <Text style={styles.sheetSub}>
                      Aucune exécution sur cette période.
                    </Text>
                  ) : null}
                  {metrics?.lingRows.map((row) => (
                    <Pressable
                      key={row.taskId}
                      onPress={() =>
                        setDetail({ kind: 'ling', taskId: row.taskId })
                      }
                      style={styles.sheetRow}
                    >
                      <Text style={styles.sheetRowLabel} numberOfLines={1}>
                        {row.title}
                      </Text>
                      <Text style={styles.sheetRowValue}>
                        {row.percent}% · {row.count}
                      </Text>
                      <Ionicons
                        name="chevron-forward"
                        size={14}
                        color={palette.faint}
                      />
                    </Pressable>
                  ))}
                </View>
              ) : null}

              {detail?.kind === 'risk' ? (
                <View>
                  <Text style={styles.sheetHero}>{metrics?.atRisk.length ?? 0}</Text>
                  <Text style={styles.sheetSub}>Lings à surveiller</Text>
                  {metrics?.atRisk.map((item) => (
                    <Pressable
                      key={item.task.id}
                      onPress={() =>
                        setDetail({ kind: 'ling', taskId: item.task.id })
                      }
                      style={styles.sheetRow}
                    >
                      <Text style={styles.sheetRowLabel} numberOfLines={1}>
                        {item.task.title}
                      </Text>
                      <Text style={styles.sheetRowValue}>
                        {item.achieved} / {item.target}
                      </Text>
                      <Ionicons
                        name="chevron-forward"
                        size={14}
                        color={palette.faint}
                      />
                    </Pressable>
                  ))}
                </View>
              ) : null}

              {detail?.kind === 'weeks' ? (
                <View>
                  <Text style={styles.sheetHero}>
                    {metrics?.weeks[7]?.count ?? 0}
                  </Text>
                  <Text style={styles.sheetSub}>cette semaine</Text>
                  {metrics?.weeks.map((week, index) => (
                    <Pressable
                      key={index}
                      onPress={() => {
                        setReferenceDate(week.start);
                        setPeriod('week');
                        setDetail(null);
                      }}
                      style={styles.sheetRow}
                    >
                      <Text style={styles.sheetRowLabel}>
                        {formatHumanDate(dateKey(week.start))} –{' '}
                        {formatHumanDate(dateKey(week.end))}
                      </Text>
                      <Text style={styles.sheetRowValue}>{week.count}</Text>
                      <Ionicons
                        name="chevron-forward"
                        size={14}
                        color={palette.faint}
                      />
                    </Pressable>
                  ))}
                </View>
              ) : null}

              {detail?.kind === 'day' || detail?.kind === 'hour' ? (
                <View>
                  <Text style={styles.sheetHero}>
                    {detailExecutions.length}
                  </Text>
                  <Text style={styles.sheetSub}>
                    exécution{detailExecutions.length > 1 ? 's' : ''}
                  </Text>
                  {detailExecutions.map((execution) => {
                    const task = tasks.find(
                      (item) => item.id === execution.taskId,
                    );
                    return (
                      <View key={execution.id} style={styles.sheetExecRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.sheetRowLabel} numberOfLines={1}>
                            {task?.title ?? 'Autres'}
                          </Text>
                          <Text style={styles.sheetRowMeta}>
                            {formatHumanDate(execution.date)} ·{' '}
                            {execution.createdAt
                              ? formatClockTime(execution.createdAt)
                              : '—'}
                          </Text>
                        </View>
                        <Text style={styles.sheetRowValue}>
                          {getExecutionEffectiveValue(execution)}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              ) : null}

              {detail?.kind === 'ling' && detailLing && lingTotals ? (
                <View>
                  <Text style={styles.sheetLingType}>
                    {detailLing.trackingType}
                  </Text>
                  <Text style={styles.sheetLingTitle}>{detailLing.title}</Text>
                  <View style={styles.sheetMetrics}>
                    <View style={styles.sheetMetric}>
                      <Text style={styles.sheetMetricValue}>
                        {lingTotals.progress}%
                      </Text>
                      <Text style={styles.sheetMetricLabel}>Progression</Text>
                    </View>
                    <View style={styles.sheetMetric}>
                      <Text style={styles.sheetMetricValue}>
                        {detailExecutions.length}
                      </Text>
                      <Text style={styles.sheetMetricLabel}>Période</Text>
                    </View>
                    <View style={styles.sheetMetric}>
                      <Text style={styles.sheetMetricValue}>
                        {lingTotals.rhythm}
                      </Text>
                      <Text style={styles.sheetMetricLabel}>Attendu</Text>
                    </View>
                  </View>
                  <Text style={styles.sheetRowMeta}>
                    Dernière exécution :{' '}
                    {lingTotals.lastDate
                      ? formatHumanDate(lingTotals.lastDate)
                      : 'aucune'}
                  </Text>
                  <Text style={styles.sheetSection}>Dernières exécutions</Text>
                  {detailExecutions.slice(0, 6).map((execution) => (
                    <View key={execution.id} style={styles.sheetExecRow}>
                      <Text style={styles.sheetRowLabel}>
                        {formatHumanDate(execution.date)}
                      </Text>
                      <Text style={styles.sheetRowValue}>
                        {getExecutionEffectiveValue(execution)}
                      </Text>
                    </View>
                  ))}
                  <Pressable
                    onPress={() =>
                      router.push({
                        pathname: '/TaskDetailParamScreen',
                        params: { taskId: detailLing.id },
                      })
                    }
                    style={styles.sheetPrimary}
                  >
                    <Text style={styles.sheetPrimaryText}>Ouvrir la Ling</Text>
                  </Pressable>
                </View>
              ) : null}

              {detail?.kind === 'ling' && !detailLing ? (
                <Text style={styles.sheetSub}>
                  Cette Ling n’est plus disponible.
                </Text>
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function Section({
  index,
  question,
  children,
}: {
  index: string;
  question: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionIndex}>{index}</Text>
      <Text style={styles.sectionQuestion}>{question}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.background },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingBottom: 6,
  },
  headerSide: { width: 40 },
  headerTitle: {
    color: palette.text,
    flex: 1,
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'center',
  },
  content: { paddingHorizontal: 16, paddingTop: 4 },
  periodNav: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  periodArrow: {
    alignItems: 'center',
    height: 40,
    justifyContent: 'center',
    width: 40,
  },
  periodCenter: { alignItems: 'center', flex: 1 },
  periodLabel: { color: palette.text, fontSize: 13, fontWeight: '600' },
  todayLink: { color: palette.accent, fontSize: 12, marginTop: 2 },
  segmented: {
    backgroundColor: palette.surface,
    borderColor: palette.border,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    padding: 3,
  },
  segment: {
    alignItems: 'center',
    borderRadius: 11,
    flex: 1,
    height: 40,
    justifyContent: 'center',
  },
  segmentActive: { backgroundColor: palette.accentSoft },
  segmentText: { color: palette.muted, fontSize: 13, fontWeight: '600' },
  segmentTextActive: { color: palette.accent, fontWeight: '700' },
  section: { marginTop: 20 },
  sectionIndex: {
    color: palette.faint,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.2,
  },
  sectionQuestion: {
    color: palette.text,
    fontSize: 18,
    fontWeight: '700',
    marginTop: 2,
    marginBottom: 8,
  },
  heroCard: {
    backgroundColor: palette.surface,
    borderColor: palette.border,
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
  },
  heroTop: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  heroEyebrow: { color: palette.muted, fontSize: 12 },
  heroBadge: {
    alignItems: 'center',
    backgroundColor: palette.accentSoft,
    borderRadius: 999,
    flexDirection: 'row',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  heroBadgeText: { color: palette.accent, fontSize: 12, fontWeight: '700' },
  heroBadgeBad: { backgroundColor: 'rgba(255, 107, 107, 0.12)' },
  heroBadgeTextBad: { color: palette.danger },
  heroNumber: {
    color: palette.text,
    fontFamily: serif,
    fontSize: 76,
    fontWeight: '400',
    letterSpacing: -3,
    lineHeight: 82,
    marginTop: 6,
  },
  heroSummary: { color: palette.text, fontSize: 16, marginTop: -6 },
  heroTrack: {
    backgroundColor: palette.border,
    borderRadius: 999,
    height: 3,
    marginTop: 14,
    overflow: 'hidden',
  },
  heroFill: { backgroundColor: palette.accent, height: 3 },
  heroFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  heroFooterText: { color: palette.muted, fontSize: 12 },
  composeLink: {
    color: palette.accent,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 8,
    textAlign: 'right',
  },
  card: {
    backgroundColor: palette.surface,
    borderColor: palette.border,
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
  },
  cardHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  cardTitle: { color: palette.text, fontSize: 16, fontWeight: '600' },
  rowActions: { alignItems: 'center', flexDirection: 'row', gap: 10 },
  cardLink: { color: palette.accent, fontSize: 12, fontWeight: '600' },
  cardStrong: {
    color: palette.text,
    fontSize: 14,
    fontWeight: '600',
    marginTop: 8,
  },
  cardMuted: { color: palette.muted, fontSize: 12, marginTop: 4 },
  softBadge: {
    backgroundColor: palette.accentSoft,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  softBadgeText: { color: palette.accent, fontSize: 12, fontWeight: '700' },
  hourLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  hourLabel: { color: palette.faint, fontSize: 12 },
  donutRow: { alignItems: 'center', flexDirection: 'row', gap: 14 },
  topTasks: { flex: 1, gap: 8 },
  taskRow: { alignItems: 'center', flexDirection: 'row', gap: 7 },
  taskDot: { borderRadius: 999, height: 7, width: 7 },
  taskName: { color: palette.text, flex: 1, fontSize: 12 },
  taskValue: { color: palette.muted, fontSize: 12 },
  weekLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  weekLabel: { color: palette.faint, fontSize: 12 },
  noteCard: {
    backgroundColor: palette.note,
    borderColor: palette.noteBorder,
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 10,
    padding: 16,
  },
  noteText: { color: activePalette.gold, flex: 1, fontSize: 14, lineHeight: 20 },
  detailLink: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
    justifyContent: 'center',
    marginTop: 22,
    paddingVertical: 10,
  },
  detailLinkText: { color: palette.accent, fontSize: 13, fontWeight: '600' },
  modalOverlay: { flex: 1, justifyContent: 'flex-end' },
  modalBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  sheet: {
    backgroundColor: palette.surface,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderTopWidth: 1,
    borderColor: palette.border,
    padding: 16,
    paddingBottom: 28,
  },
  sheetHandle: {
    alignSelf: 'center',
    backgroundColor: palette.faint,
    borderRadius: 999,
    height: 4,
    marginBottom: 12,
    width: 38,
  },
  sheetHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    marginBottom: 8,
  },
  sheetIcon: {
    alignItems: 'center',
    height: 40,
    justifyContent: 'center',
    width: 40,
  },
  sheetTitle: {
    color: palette.text,
    flex: 1,
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  sheetHero: {
    color: palette.text,
    fontFamily: serif,
    fontSize: 54,
    fontWeight: '400',
    letterSpacing: -2,
  },
  sheetSub: { color: palette.muted, fontSize: 13, marginBottom: 12 },
  sheetRow: {
    alignItems: 'center',
    borderBottomColor: palette.border,
    borderBottomWidth: 1,
    flexDirection: 'row',
    gap: 8,
    minHeight: 48,
  },
  sheetRowLabel: { color: palette.text, flex: 1, fontSize: 14 },
  sheetRowMeta: { color: palette.muted, fontSize: 12, marginTop: 2 },
  sheetRowValue: { color: palette.text, fontSize: 14, fontWeight: '600' },
  sheetExecRow: {
    alignItems: 'center',
    borderBottomColor: palette.border,
    borderBottomWidth: 1,
    flexDirection: 'row',
    gap: 10,
    minHeight: 52,
  },
  sheetLingType: {
    color: palette.muted,
    fontSize: 12,
    letterSpacing: 1,
  },
  sheetLingTitle: {
    color: palette.text,
    fontSize: 20,
    fontWeight: '700',
    marginVertical: 4,
  },
  sheetMetrics: {
    borderBottomColor: palette.border,
    borderBottomWidth: 1,
    borderTopColor: palette.border,
    borderTopWidth: 1,
    flexDirection: 'row',
    marginVertical: 10,
    paddingVertical: 10,
  },
  sheetMetric: { flex: 1 },
  sheetMetricValue: { color: palette.text, fontSize: 20, fontWeight: '700' },
  sheetMetricLabel: { color: palette.muted, fontSize: 12, marginTop: 2 },
  sheetSection: {
    color: palette.text,
    fontSize: 14,
    fontWeight: '600',
    marginTop: 14,
    marginBottom: 4,
  },
  sheetPrimary: {
    alignItems: 'center',
    backgroundColor: palette.accent,
    borderRadius: 12,
    height: 48,
    justifyContent: 'center',
    marginTop: 16,
  },
  sheetPrimaryText: { color: activePalette.primaryText, fontSize: 15, fontWeight: '700' },
});
