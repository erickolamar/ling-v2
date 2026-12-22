import { FocusButton, FocusGrid } from '@/components/FocusLayout';
import { DateInput } from '@/components/kit/DateTimeInput';
import { OptionLink, OptionsSheet, OptionTab } from '@/components/kit/OptionsSheet';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { dashboardRoute, usesStandardPath } from '@/utils/lingActions';
import { useExecutionParams, useIsEmbeddedExecution } from '@/utils/embeddedExecution';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect, Text as SvgText } from 'react-native-svg';

import {
  saveExecution,
  subscribeExecutionsForTask,
  subscribeTaskById,
} from '@/services/tasksService';
import { dateKeyToDate, formatHumanDate, todayKey } from '@/utils/date';
import { logAppError } from '@/utils/logger';
import { activePalette } from '@/utils/activePalette';
import { type Execution, type Task } from '@/utils/types';
import { PeriodTabs } from '@/components/kit/PeriodTabs';

type PointEvent = 'continue' | 'near_miss' | 'relapse';

type RelapseEvent = {
  id: string;
  at: Date;
  date: string;
  type: PointEvent;
  note?: string;
};

const dayMs = 86_400_000;

function eventTypeOf(execution: Execution): PointEvent {
  if (execution.relapseEvent) return execution.relapseEvent;
  if (execution.status === 'not_done') return 'relapse';
  return 'continue';
}

function eventDate(execution: Execution) {
  const created = execution.createdAt
    ? new Date(execution.createdAt)
    : dateKeyToDate(execution.date);
  const selected = dateKeyToDate(execution.date);
  if (
    created.getFullYear() === selected.getFullYear() &&
    created.getMonth() === selected.getMonth() &&
    created.getDate() === selected.getDate()
  ) {
    return created;
  }
  selected.setHours(12, 0, 0, 0);
  return selected;
}

function daysBetween(from: Date, to: Date) {
  return Math.max(0, Math.floor((to.getTime() - from.getTime()) / dayMs));
}

function decimalFr(value: number, digits = 2) {
  const rounded = Math.round(value * 10 ** digits) / 10 ** digits;
  if (Number.isInteger(rounded)) return `${rounded}`;
  return `${rounded}`.replace('.', ',');
}

/** Valeur courte pour les étiquettes du graphique : « 13 j », « 5 h ». */
function shortDuration(ms: number) {
  if (ms < dayMs) return `${decimalFr(ms / 3_600_000, 1)} h`;
  return `${decimalFr(ms / dayMs, 1)} j`;
}

function formatDays(ms: number) {
  if (ms < 60_000) {
    const seconds = Math.max(1, Math.round(ms / 1000));
    return `${seconds} s`;
  }
  if (ms < 3_600_000) {
    const minutes = Math.max(1, Math.round(ms / 60_000));
    return `${minutes} min`;
  }
  if (ms < dayMs) {
    return `${decimalFr(ms / 3_600_000)} h`;
  }
  const days = ms / dayMs;
  return `${decimalFr(days)} jour${days >= 2 ? 's' : ''}`;
}

function formatMonths(from: Date, to: Date) {
  const months = Math.max(
    0,
    (to.getFullYear() - from.getFullYear()) * 12 +
      (to.getMonth() - from.getMonth()),
  );
  if (months <= 0) return "Ce mois-ci";
  return `Il y a ${months} mois`;
}


/** Variante en diagramme : la valeur atteinte avant chaque rechute (et la période en cours). */
function FallBars({ falls, currentMs }: { falls: { id: string; number: number; ms: number }[]; currentMs: number }) {
  const shown = falls.slice(-11);
  const bars = [
    ...shown.map((fall) => ({ key: fall.id, label: `#${fall.number}`, ms: fall.ms, current: false })),
    { key: 'current', label: 'En cours', ms: currentMs, current: true },
  ];
  const max = Math.max(1, ...bars.map((bar) => bar.ms));
  const slot = 288 / bars.length;
  const barWidth = Math.min(26, slot * 0.6);
  return (
    <>
      <Svg width="100%" height={148} viewBox="0 0 300 140">
        <Path d="M6 118 H296" stroke={activePalette.border} strokeWidth={0.8} fill="none" />
        {bars.map((bar, index) => {
          const height = Math.max(2, (bar.ms / max) * 86);
          const x = 6 + index * slot + (slot - barWidth) / 2;
          return (
            <Rect
              key={bar.key}
              x={x}
              y={118 - height}
              width={barWidth}
              height={height}
              rx={3}
              fill={bar.current ? activePalette.primaryContainer : activePalette.dangerContainer}
              stroke={bar.current ? activePalette.primary : activePalette.danger}
              strokeWidth={1.2}
              strokeDasharray={bar.current ? '3 3' : undefined}
            />
          );
        })}
        {bars.map((bar, index) => {
          const height = Math.max(2, (bar.ms / max) * 86);
          const cx = 6 + index * slot + slot / 2;
          return (
            <SvgText key={`v-${bar.key}`} x={cx} y={118 - height - 5} fontSize={9} fontWeight="700" fill={bar.current ? activePalette.primary : activePalette.danger} textAnchor="middle">
              {shortDuration(bar.ms)}
            </SvgText>
          );
        })}
        {bars.map((bar, index) => (
          <SvgText key={`l-${bar.key}`} x={6 + index * slot + slot / 2} y={132} fontSize={8.5} fill={activePalette.textMuted} textAnchor="middle">
            {bar.label}
          </SvgText>
        ))}
      </Svg>
      {falls.length === 0 ? <Text style={styles.axisLabel}>Aucune rechute : la période en cours est votre record.</Text> : null}
    </>
  );
}

export default function RechuteScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { taskId, openExecution, smartDate } = useExecutionParams<{ taskId?: string; openExecution?: string; smartDate?: string }>();
  const embedded = useIsEmbeddedExecution();
  const [task, setTask] = useState<Task | null>(null);
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());
  /* « Faire le point » depuis le tableau de bord : la fenêtre s'ouvre directement, et la fermer ramène au tableau. */
  const direct = openExecution === '1' && !embedded;
  const [pointOpen, setPointOpen] = useState(direct);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [pointType, setPointType] = useState<PointEvent>('continue');
  const [pointDate, setPointDate] = useState(smartDate && smartDate <= todayKey() ? smartDate : todayKey());
  const [pointNote, setPointNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [period, setPeriod] = useState<'day' | 'week' | 'month' | 'period' | 'year'>('month');
  const [chartPage, setChartPage] = useState<'curve' | 'bars'>('curve');
  const [chartWidth, setChartWidth] = useState(0);
  const pagerRef = useRef<ScrollView>(null);
  const goChartPage = (page: 'curve' | 'bars') => {
    setChartPage(page);
    pagerRef.current?.scrollTo({ x: page === 'bars' ? chartWidth : 0, animated: true });
  };
  const [selectedPoint, setSelectedPoint] = useState<{
    date: Date;
    value: number;
    type: PointEvent;
    number?: number;
    note?: string;
  } | null>(null);

  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!taskId) {
      setLoading(false);
      return undefined;
    }
    setLoading(true);
    const stopTask = subscribeTaskById(
      taskId,
      (nextTask) => {
        setTask(nextTask ?? null);
        setLoading(false);
      },
      (serviceError) => {
        logAppError('RechuteScreen.task', serviceError);
        setError(serviceError.message);
        setLoading(false);
      },
    );
    const stopExecutions = subscribeExecutionsForTask(
      taskId,
      (nextExecutions) => setExecutions(nextExecutions),
      (serviceError) => {
        logAppError('RechuteScreen.executions', serviceError);
        setError(serviceError.message);
      },
    );
    return () => {
      stopTask();
      stopExecutions();
    };
  }, [taskId]);

  const stats = useMemo(() => {
    if (!task) return null;
    const events: RelapseEvent[] = executions
      .map((execution) => ({
        id: execution.id,
        at: eventDate(execution),
        date: execution.date,
        type: eventTypeOf(execution),
        note: execution.note,
      }))
      .sort((left, right) => left.at.getTime() - right.at.getTime());
    const relapses = events.filter((event) => event.type === 'relapse');
    const startAt = dateKeyToDate(task.startDate);
    const [startHour, startMinute] = (task.startTime ?? '00:00')
      .split(':')
      .map((part) => Number(part) || 0);
    startAt.setHours(startHour, startMinute, 0, 0);
    const lastRelapse = relapses[relapses.length - 1];
    const currentStart = lastRelapse?.at ?? startAt;
    const currentMs = Math.max(0, now.getTime() - currentStart.getTime());

    let bestMs = currentMs;
    let bestStart = currentStart;
    let bestEnd = now;
    let segmentStart = startAt;
    relapses.forEach((relapse) => {
      const segment = Math.max(0, relapse.at.getTime() - segmentStart.getTime());
      if (segment > bestMs) {
        bestMs = segment;
        bestStart = segmentStart;
        bestEnd = relapse.at;
      }
      segmentStart = relapse.at;
    });

    const percent =
      bestMs > 0 ? Math.min(100, Math.round((currentMs / bestMs) * 100)) : 0;

    const end = new Date(now);
    const startWindow =
      period === 'day'
        ? new Date(end.getTime() - dayMs)
        : period === 'week'
          ? new Date(end.getTime() - 7 * dayMs)
          : period === 'year'
            ? new Date(end.getTime() - 365 * dayMs)
            : period === 'period'
              ? startAt
              : new Date(end.getTime() - 30 * dayMs);
    const chartStart = startAt > startWindow ? startAt : startWindow;
    const isHourly = period === 'day';
    const unitMs = isHourly ? 3_600_000 : dayMs;
    const totalPoints = Math.max(
      2,
      Math.floor((end.getTime() - chartStart.getTime()) / unitMs) + 1,
    );
    const step = Math.max(1, Math.ceil(totalPoints / 70));
    const points: { date: Date; value: number }[] = [];
    for (let index = 0; index < totalPoints; index += step) {
      const date = new Date(chartStart.getTime() + index * unitMs);
      const previous = [...relapses]
        .reverse()
        .find((relapse) => relapse.at.getTime() <= date.getTime());
      const base = previous?.at ?? startAt;
      points.push({
        date,
        value: Math.max(0, (date.getTime() - base.getTime()) / unitMs),
      });
    }
    const lastPointDate = new Date(
      chartStart.getTime() + (totalPoints - 1) * unitMs,
    );
    const lastBase = [...relapses]
      .reverse()
      .find((relapse) => relapse.at.getTime() <= lastPointDate.getTime())?.at ?? startAt;
    points.push({
      date: lastPointDate,
      value: Math.max(0, (lastPointDate.getTime() - lastBase.getTime()) / unitMs),
    });

    const windowStartMs = chartStart.getTime();
    const eventMarkers = events
      .filter((event) => event.at.getTime() >= windowStartMs)
      .map((event) => {
        const previousRelapse = [...relapses]
          .reverse()
          .find((relapse) => relapse.at.getTime() < event.at.getTime());
        const base = previousRelapse?.at ?? startAt;
        const number =
          event.type === 'relapse'
            ? relapses.findIndex((relapse) => relapse.id === event.id) + 1
            : undefined;
        return {
          date: event.at,
          value: Math.max(0, (event.at.getTime() - base.getTime()) / unitMs),
          type: event.type,
          number,
          note: event.note,
          id: event.id,
        };
      });

    const maxValue = Math.max(
      1,
      ...points.map((point) => point.value),
      ...eventMarkers.map((point) => point.value),
    );
    const chartWidth = 300;
    const chartHeight = 130;
    const xForDate = (date: Date) =>
      4 +
      ((date.getTime() - chartStart.getTime()) /
        Math.max(1, end.getTime() - chartStart.getTime())) *
        (chartWidth - 8);
    const yForValue = (value: number) =>
      chartHeight - 12 - (value / maxValue) * (chartHeight - 28);
    const chartPoints = points.map((point) => ({
      ...point,
      x: xForDate(point.date),
      y: yForValue(point.value),
    }));
    const markerPoints = eventMarkers.map((point) => ({
      ...point,
      x: xForDate(point.date),
      y: yForValue(point.value),
    }));
    const path = chartPoints
      .map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x},${point.y}`)
      .join(' ');

    const falls = relapses.map((relapse, index) => ({
      id: relapse.id,
      number: index + 1,
      at: relapse.at,
      ms: Math.max(0, relapse.at.getTime() - (index > 0 ? relapses[index - 1].at.getTime() : startAt.getTime())),
    }));

    return {
      falls,
      events,
      relapses,
      currentMs,
      currentStart,
      lastRelapse,
      bestMs,
      bestStart,
      bestEnd,
      percent,
      chartPoints,
      markerPoints,
      path,
      maxValue,
      startAt,
      isHourly,
    };
  }, [executions, now, period, task]);

  const closePoint = () => {
    setPointOpen(false);
    if (direct && task) router.dismissTo(dashboardRoute(task) as never);
  };

  const savePoint = async () => {
    if (!task || saving) return;
    setSaving(true);
    try {
      const saved = await saveExecution(task.id, {
        date: pointDate,
        createdAt:
          pointDate === todayKey()
            ? new Date().toISOString()
            : `${pointDate}T12:00:00.000Z`,
        value: pointType === 'relapse' ? 0 : 1,
        status: pointType === 'relapse' ? 'not_done' : 'done',
        trackingType: 'rechute',
        note: pointNote.trim() || undefined,
        relapseEvent: pointType,
      });
      setPointOpen(false);
      setPointNote('');
      setPointType('continue');
      setPointDate(todayKey());
      const report = { pathname: '/reportDetail' as const, params: { taskId: task.id, executionId: saved.id, saved: '1' } };
      if (embedded || !usesStandardPath(task)) router.push(report); else router.replace(report);
    } catch (saveError) {
      Alert.alert(
        'Enregistrement impossible',
        saveError instanceof Error ? saveError.message : 'Réessayez.',
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={activePalette.primary} />
      </View>
    );
  }

  if (!task || !stats) {
    return (
      <View style={styles.center}>
        <Text style={{ color: activePalette.textSecondary }}>
          {error ?? 'Ling introuvable.'}
        </Text>
      </View>
    );
  }

  const history = [...stats.events].reverse().slice(0, 8);

  return (
    <View style={[styles.root, { paddingTop: embedded ? 0 : Math.max(insets.top, 8) }]}>
      {embedded ? null : <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.headerButton}>
          <Ionicons name="chevron-back" size={22} color={activePalette.text} />
        </Pressable>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {task.title}
        </Text>
        <Pressable
          accessibilityLabel="Réglages de la Rechute"
          onPress={() => setSettingsOpen(true)}
          style={styles.headerButton}
        >
          <Ionicons name="settings-outline" size={20} color={activePalette.text} />
        </Pressable>
      </View>}

      <OptionsSheet visible={settingsOpen} onClose={() => setSettingsOpen(false)} title="Réglages de la Rechute">
        <OptionTab label="Souvent">
          <OptionLink icon="refresh-circle-outline" label="Faire le point" hint="continue, rechute ou reprise" onPress={() => { setSettingsOpen(false); setPointOpen(true); }} />
          <OptionLink icon="flag-outline" label="Point zéro" hint={`depuis le ${formatHumanDate(task.startDate)}${(task.startTime ?? '00:00') !== '00:00' ? ` à ${task.startTime}` : ''}`}
            onPress={() => { setSettingsOpen(false); router.push({ pathname: '/LingWizardScreen', params: { taskId: task.id, mode: 'settings' } } as never); }} />
        </OptionTab>
        <OptionTab label="Parfois">
          <OptionLink icon="calendar-outline" label="Calendrier" hint="les jours sans rechute" onPress={() => { setSettingsOpen(false); router.push({ pathname: '/LingDashboardScreen', params: { taskId: task.id, page: 'calendar' } } as never); }} />
          <OptionLink icon="time-outline" label="Historique" hint="les points faits" onPress={() => { setSettingsOpen(false); router.push({ pathname: '/LingDashboardScreen', params: { taskId: task.id, page: 'history' } } as never); }} />
        </OptionTab>
        <OptionTab label="Rarement">
          <OptionLink icon="settings-outline" label="Tous les réglages" hint="nom, rappels, couleur" onPress={() => { setSettingsOpen(false); router.push({ pathname: '/LingWizardScreen', params: { taskId: task.id, mode: 'settings' } } as never); }} />
        </OptionTab>
      </OptionsSheet>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 18) + 92 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.periodCard}>
          <View style={styles.periodTop}>
            <View style={{ flex: 1 }}>
              <Text style={styles.eyebrow}>Période actuelle</Text>
              <Text style={styles.periodValue}>{formatDays(stats.currentMs)}</Text>
              <Text style={styles.periodLabel}>Sans faute</Text>
              <View style={styles.periodUnderline} />
              <Text style={styles.periodSince}>
                Depuis le {formatHumanDate(task.startDate)}
                {(task.startTime ?? '00:00') !== '00:00' ? ` à ${task.startTime}` : ''}
              </Text>
            </View>
            <View style={styles.ringWrap}>
              <Svg width={104} height={104} viewBox="0 0 104 104">
                <Circle
                  cx={52}
                  cy={52}
                  r={44}
                  fill="none"
                  stroke={activePalette.surfaceSecondary}
                  strokeWidth={11}
                />
                <Circle
                  cx={52}
                  cy={52}
                  r={44}
                  fill="none"
                  stroke={activePalette.primary}
                  strokeWidth={11}
                  strokeLinecap="round"
                  strokeDasharray={`${2 * Math.PI * 44} ${2 * Math.PI * 44}`}
                  strokeDashoffset={
                    2 * Math.PI * 44 * (1 - stats.percent / 100)
                  }
                  transform="rotate(-90 52 52)"
                />
              </Svg>
              <View style={styles.ringCopy}>
                <Text style={styles.ringValue}>{stats.percent >= 100 ? 'Record' : formatDays(Math.max(0, stats.bestMs - stats.currentMs)).replace(/ jours?$/, ' j')}</Text>
                <Text style={styles.ringLabel}>{stats.percent >= 100 ? 'battu' : 'à tenir'}</Text>
              </View>
            </View>
          </View>
        </View>

        <View style={styles.twoCols}>
          <View style={styles.smallCard}>
            <View style={styles.iconCircle}>
              <Ionicons name="trophy-outline" size={22} color={activePalette.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.smallLabel}>Meilleure période</Text>
              <Text style={styles.smallValue}>{formatDays(stats.bestMs)}</Text>
              <Text style={styles.smallMeta}>
                du {formatHumanDate(stats.bestStart.toISOString().slice(0, 10))} au{' '}
                {formatHumanDate(stats.bestEnd.toISOString().slice(0, 10))}
              </Text>
            </View>
          </View>
          <View style={styles.smallCard}>
            <View style={[styles.iconCircle, styles.relapseIcon]}>
              <Ionicons name="refresh-outline" size={22} color={activePalette.danger} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.smallLabel}>Rechutes</Text>
              <Text style={[styles.smallValue, { color: activePalette.danger }]}>
                {stats.relapses.length}
              </Text>
              <Text style={styles.smallMeta}>
                {stats.lastRelapse
                  ? `Dernière le ${formatHumanDate(
                      stats.lastRelapse.at.toISOString().slice(0, 10),
                    )}`
                  : 'Aucune rechute'}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.startCard}>
          <View style={styles.iconCircle}>
            <Ionicons name="calendar-outline" size={22} color={activePalette.primary} />
          </View>
          <View>
            <Text style={styles.smallLabel}>Suivi commencé</Text>
            <Text style={[styles.smallValue, { marginTop: 2 }]}>
              {formatMonths(stats.startAt, now)}
            </Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>Progression</Text>
        <View style={styles.chartCard}>
          <View style={{ alignItems: 'flex-end' }}>
            <PeriodTabs label="Variante du graphique" value={chartPage} onChange={goChartPage}
              items={[{ id: 'curve', label: 'Courbe' }, { id: 'bars', label: 'Barres' }]} />
          </View>
          {chartPage === 'curve' ? (
            <PeriodTabs label="Périodes du graphique" value={period} onChange={setPeriod}
              items={[{ id: 'day', label: 'Jour' }, { id: 'week', label: 'Semaine' }, { id: 'month', label: 'Mois' }, { id: 'period', label: 'Période' }, { id: 'year', label: 'Année' }]} />
          ) : <Text style={styles.axisLabel}>Valeur atteinte avant chaque rechute</Text>}
          <ScrollView
            ref={pagerRef}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onLayout={(event) => setChartWidth(event.nativeEvent.layout.width)}
            onMomentumScrollEnd={(event) => {
              const width = event.nativeEvent.layoutMeasurement.width || 1;
              setChartPage(event.nativeEvent.contentOffset.x >= width / 2 ? 'bars' : 'curve');
            }}
            scrollEventThrottle={32}
          >
            <View style={{ width: chartWidth || '100%' }}>
          <Svg width="100%" height={148} viewBox="0 0 300 140">
              {[0, 1, 2, 3].map((line) => (
                <Path
                  key={line}
                  d={`M28 ${118 - line * 30} H296`}
                  stroke={activePalette.border}
                  strokeWidth={0.6}
                  strokeDasharray="3 4"
                  fill="none"
                />
              ))}
              <Path
                d={stats.path}
                fill="none"
                stroke={activePalette.primary}
                strokeWidth={2.5}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              {stats.markerPoints.map((point) => (
                <Circle
                  key={point.id}
                  cx={point.x}
                  cy={point.y}
                  r={5}
                  fill={
                    point.type === 'relapse'
                      ? activePalette.dangerContainer
                      : point.type === 'near_miss'
                        ? activePalette.gold
                        : activePalette.primary
                  }
                  stroke={
                    point.type === 'relapse'
                      ? activePalette.danger
                      : point.type === 'near_miss'
                        ? activePalette.gold
                        : activePalette.primary
                  }
                  strokeWidth={2}
                  onPress={() =>
                    setSelectedPoint({
                      date: point.date,
                      value: point.value,
                      type: point.type,
                      number: point.number,
                      note: point.note,
                    })
                  }
                />
              ))}
              {stats.markerPoints.map((point) => (
                <Circle
                  key={`hit-${point.id}`}
                  cx={point.x}
                  cy={point.y}
                  r={14}
                  fill="transparent"
                  onPress={() =>
                    setSelectedPoint({
                      date: point.date,
                      value: point.value,
                      type: point.type,
                      number: point.number,
                      note: point.note,
                    })
                  }
                />
              ))}
              {stats.markerPoints.filter((point) => point.type === 'relapse').map((point) => (
                <SvgText
                  key={`lbl-${point.id}`}
                  x={Math.min(284, Math.max(16, point.x))}
                  y={Math.max(9, point.y - 9)}
                  fontSize={9}
                  fontWeight="700"
                  fill={activePalette.danger}
                  textAnchor="middle"
                >
                  {stats.isHourly ? `${decimalFr(point.value, 1)} h` : `${decimalFr(point.value, 1)} j`}
                </SvgText>
              ))}
            </Svg>
          <View style={styles.chartAxis}>
              <Text style={styles.axisLabel}>
                {formatHumanDate(
                  (stats.chartPoints[0]?.date ?? stats.startAt).toISOString().slice(0, 10),
                )}
              </Text>
              <Text style={styles.axisLabel}>Aujourd’hui</Text>
            </View>
              </View>
            <View style={{ width: chartWidth || '100%' }}>
              <FallBars falls={stats.falls} currentMs={stats.currentMs} />
            </View>
          </ScrollView>
        </View>

        <Text style={styles.sectionTitle}>Historique récent</Text>
        <View style={styles.history}>
          {history.length === 0 ? (
            <Text style={styles.emptyText}>Aucun point enregistré.</Text>
          ) : (
            history.map((event) => (
              <View key={event.id} style={styles.historyRow}>
                <View
                  style={[
                    styles.historyIcon,
                    {
                      backgroundColor:
                        event.type === 'relapse'
                          ? activePalette.dangerContainer
                          : activePalette.primaryContainer,
                    },
                  ]}
                >
                  <Ionicons
                    name={
                      event.type === 'relapse'
                        ? 'refresh-outline'
                        : event.type === 'near_miss'
                          ? 'leaf-outline'
                          : 'checkmark'
                    }
                    size={18}
                    color={
                      event.type === 'relapse'
                        ? activePalette.danger
                        : activePalette.primary
                    }
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.historyTitle}>
                    {event.at.toLocaleDateString('fr-FR', {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    })}{' '}
                    {event.at.toLocaleTimeString('fr-FR', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </Text>
                  <Text style={styles.historyMeta}>
                    {event.type === 'relapse'
                      ? 'Rechute enregistrée'
                      : event.type === 'near_miss'
                        ? 'J’ai failli rechuter'
                        : 'Je continue'}
                    {event.note ? ` — ${event.note}` : ''}
                  </Text>
                </View>
                <Ionicons
                  name="chevron-forward"
                  size={16}
                  color={activePalette.textMuted}
                />
              </View>
            ))
          )}
        </View>
      </ScrollView>

      <View
        style={[
          styles.footer,
          { paddingBottom: Math.max(insets.bottom, 12) },
        ]}
      >
        <Pressable onPress={() => setPointOpen(true)} style={styles.cta}>
          <Ionicons name="locate-outline" size={20} color={activePalette.primaryText}/>
          <Text style={styles.ctaText}>Faire le point</Text>
        </Pressable>
      </View>

      <Modal
        visible={selectedPoint !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedPoint(null)}
      >
        <View style={styles.overlay}>
          <Pressable style={styles.backdrop} onPress={() => setSelectedPoint(null)} />
          <View style={styles.sheet}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>
              {selectedPoint?.type === 'relapse'
                ? `Rechute n°${selectedPoint.number ?? ''}`
                : selectedPoint?.type === 'near_miss'
                  ? 'J’ai failli rechuter'
                  : 'Je continue'}
            </Text>
            <Text style={styles.sheetSubtitle}>
              {selectedPoint
                ? selectedPoint.date.toLocaleDateString('fr-FR', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })
                : ''}
            </Text>
            <View style={styles.pointValueCard}>
              <Text style={styles.fieldLabel}>Valeur atteinte</Text>
              <Text style={styles.pointValue}>
                {selectedPoint
                  ? formatDays(
                      selectedPoint.value *
                        (stats.isHourly ? 3_600_000 : dayMs),
                    )
                  : '—'}
              </Text>
            </View>
            <Text style={styles.fieldLabel}>Observation</Text>
            <Text style={styles.pointNote}>
              {selectedPoint?.note || 'Aucune observation.'}
            </Text>
            <Pressable
              onPress={() => setSelectedPoint(null)}
              style={[styles.saveButton, { marginTop: 16 }]}
            >
              <Text style={styles.saveText}>Fermer</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal
        visible={pointOpen}
        transparent
        animationType="slide"
        onRequestClose={closePoint}
      >
        <View style={styles.overlay}>
          <Pressable style={styles.backdrop} onPress={closePoint} />
          <View style={styles.sheet}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Faire le point</Text>
            <Text style={styles.sheetSubtitle}>Où en êtes-vous aujourd’hui ?</Text>

            <View style={styles.choiceRow}>
              <Pressable
                onPress={() => setPointType('continue')}
                style={[
                  styles.choice,
                  pointType === 'continue' && styles.choiceActive,
                ]}
              >
                <Ionicons
                  name="checkmark-circle-outline"
                  size={30}
                  color={
                    pointType === 'continue'
                      ? activePalette.primary
                      : activePalette.textSecondary
                  }
                />
                <Text
                  style={[
                    styles.choiceTitle,
                    pointType === 'continue' && { color: activePalette.primary },
                  ]}
                >
                  Je continue
                </Text>
                <Text style={styles.choiceHint}>Aucune rechute</Text>
              </Pressable>
              <Pressable
                onPress={() => setPointType('relapse')}
                style={[
                  styles.choice,
                  pointType === 'relapse' && styles.choiceDanger,
                ]}
              >
                <Ionicons
                  name="refresh-circle-outline"
                  size={30}
                  color={
                    pointType === 'relapse'
                      ? activePalette.danger
                      : activePalette.textSecondary
                  }
                />
                <Text
                  style={[
                    styles.choiceTitle,
                    pointType === 'relapse' && { color: activePalette.danger },
                  ]}
                >
                  J’ai rechuté
                </Text>
                <Text style={styles.choiceHint}>Enregistrer une rechute</Text>
              </Pressable>
            </View>

            <Pressable
              onPress={() =>
                setPointType((current) =>
                  current === 'near_miss' ? 'continue' : 'near_miss',
                )
              }
              style={styles.nearMiss}
            >
              <Ionicons
                name="leaf-outline"
                size={16}
                color={activePalette.primary}
              />
              <Text style={styles.nearMissText}>
                J’ai failli rechuter (facultatif)
              </Text>
            </Pressable>

            <Text style={styles.fieldLabel}>Date du point</Text>
            <DateInput
              value={pointDate}
              onChangeText={setPointDate}
              placeholderTextColor={activePalette.textMuted}
              style={styles.input}
            />

            {embedded || !usesStandardPath(task) ? <><Text style={styles.fieldLabel}>Commentaire</Text>
            <TextInput
              value={pointNote}
              onChangeText={setPointNote}
              placeholder="Ajouter une note (facultatif)"
              placeholderTextColor={activePalette.textMuted}
              multiline
              style={[styles.input, styles.noteInput]}
            /></> : null}

            <Text style={styles.reassurance}>
              Chaque point compte. Continuez à avancer.
            </Text>
            <Pressable
              onPress={savePoint}
              disabled={saving}
              style={[styles.saveButton, saving && { opacity: 0.6 }]}
            >
              {saving ? (
                <ActivityIndicator color={activePalette.primaryText}/>
              ) : (
                <Text style={styles.saveText}>Enregistrer le point</Text>
              )}
            </Pressable>
            <Pressable onPress={closePoint} style={styles.cancel}>
              <Text style={styles.cancelText}>Annuler</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: activePalette.background, flex: 1 },
  center: {
    alignItems: 'center',
    backgroundColor: activePalette.background,
    flex: 1,
    justifyContent: 'center',
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    paddingHorizontal: 8,
    paddingBottom: 6,
  },
  headerButton: {
    alignItems: 'center',
    height: 42,
    justifyContent: 'center',
    width: 42,
  },
  headerTitle: {
    color: activePalette.text,
    flex: 1,
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
  },
  content: { paddingHorizontal: 16, paddingTop: 4 },
  periodCard: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
  },
  periodTop: { alignItems: 'center', flexDirection: 'row', gap: 10 },
  eyebrow: { color: activePalette.textSecondary, fontSize: 14 },
  periodValue: {
    color: activePalette.primary,
    fontSize: 46,
    fontWeight: '900',
    letterSpacing: -1.5,
    marginTop: -2,
  },
  periodLabel: {
    color: activePalette.text,
    fontSize: 15,
    fontWeight: '700',
    marginTop: -2,
  },
  periodUnderline: {
    backgroundColor: activePalette.primary,
    height: 3,
    marginTop: 6,
    width: 44,
  },
  periodSince: {
    color: activePalette.textSecondary,
    fontSize: 14,
    marginTop: 8,
  },
  ringWrap: {
    alignItems: 'center',
    height: 104,
    justifyContent: 'center',
    width: 104,
  },
  ringCopy: { alignItems: 'center', position: 'absolute' },
  ringValue: { color: activePalette.text, fontSize: 21, fontWeight: '800' },
  ringLabel: { color: activePalette.textSecondary, fontSize: 12, marginTop: 1 },
  twoCols: { flexDirection: 'row', gap: 10, marginTop: 10 },
  smallCard: {
    alignItems: 'center',
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 16,
    borderWidth: 1,
    flex: 1,
    flexDirection: 'row',
    gap: 8,
    padding: 12,
  },
  iconCircle: {
    alignItems: 'center',
    backgroundColor: activePalette.primaryContainer,
    borderRadius: 999,
    height: 42,
    justifyContent: 'center',
    width: 42,
  },
  relapseIcon: { backgroundColor: activePalette.dangerContainer },
  smallLabel: { color: activePalette.textSecondary, fontSize: 12 },
  smallValue: {
    color: activePalette.primary,
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  smallMeta: {
    color: activePalette.textMuted,
    fontSize: 12,
    lineHeight: 16,
    marginTop: 2,
  },
  startCard: {
    alignItems: 'center',
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 12,
    marginTop: 10,
    padding: 14,
  },
  sectionTitle: {
    color: activePalette.text,
    fontSize: 21,
    fontWeight: '800',
    marginBottom: 8,
    marginTop: 20,
  },
  pointValueCard: {
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 12,
    borderWidth: 1,
    marginTop: 14,
    padding: 12,
  },
  pointValue: {
    color: activePalette.primary,
    fontSize: 30,
    fontWeight: "900",
  },
  pointNote: {
    color: activePalette.text,
    fontSize: 13,
    minHeight: 22,
  },
  chartCard: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 14,
    borderWidth: 1,
    padding: 10,
  },
  chartTabs: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'flex-end',
    marginBottom: 2,
  },
  chartTab: { color: activePalette.textSecondary, fontSize: 12 },
  chartDivider: { color: activePalette.border, fontSize: 12 },
  chartAxis: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 27,
  },
  axisLabel: { color: activePalette.textMuted, fontSize: 12 },
  history: { gap: 8 },
  historyRow: {
    alignItems: 'center',
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 10,
    minHeight: 58,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  historyIcon: {
    alignItems: 'center',
    borderRadius: 999,
    height: 34,
    justifyContent: 'center',
    width: 34,
  },
  historyTitle: { color: activePalette.text, fontSize: 13, fontWeight: '600' },
  historyMeta: { color: activePalette.textSecondary, fontSize: 12, marginTop: 2 },
  emptyText: { color: activePalette.textSecondary, fontSize: 13 },
  footer: {
    backgroundColor: activePalette.background,
    bottom: 0,
    left: 0,
    paddingHorizontal: 16,
    paddingTop: 8,
    position: 'absolute',
    right: 0,
  },
  cta: {
    alignItems: 'center',
    backgroundColor: activePalette.primary,
    borderRadius: 14,
    flexDirection: 'row',
    gap: 8,
    height: 52,
    justifyContent: 'center',
  },
  ctaText: { color: activePalette.primaryText, fontSize: 16, fontWeight: '800' },
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  sheet: {
    backgroundColor: activePalette.surface,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 16,
    paddingBottom: 24,
  },
  sheetHandle: {
    alignSelf: 'center',
    backgroundColor: activePalette.textMuted,
    borderRadius: 99,
    height: 4,
    marginBottom: 10,
    width: 38,
  },
  sheetTitle: {
    color: activePalette.text,
    fontSize: 24,
    fontWeight: '800',
    textAlign: 'center',
  },
  sheetSubtitle: {
    color: activePalette.textSecondary,
    fontSize: 13,
    marginTop: 4,
    textAlign: 'center',
  },
  choiceRow: { flexDirection: 'row', gap: 10, marginTop: 16 },
  choice: {
    alignItems: 'center',
    borderColor: activePalette.border,
    borderRadius: 14,
    borderWidth: 1,
    flex: 1,
    gap: 4,
    padding: 14,
  },
  choiceActive: {
    backgroundColor: activePalette.primaryContainer,
    borderColor: activePalette.primary,
  },
  choiceDanger: {
    backgroundColor: activePalette.dangerContainer,
    borderColor: activePalette.danger,
  },
  choiceTitle: { color: activePalette.text, fontSize: 14, fontWeight: '800' },
  choiceHint: { color: activePalette.textSecondary, fontSize: 12 },
  nearMiss: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
    justifyContent: 'center',
    marginTop: 12,
  },
  nearMissText: { color: activePalette.primary, fontSize: 12 },
  fieldLabel: {
    color: activePalette.textSecondary,
    fontSize: 12,
    marginBottom: 4,
    marginTop: 14,
  },
  input: {
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 12,
    borderWidth: 1,
    color: activePalette.text,
    minHeight: 60,
    paddingHorizontal: 12,
    paddingVertical: 10, fontSize: 20, fontWeight: '700', },
  noteInput: { minHeight: 64, textAlignVertical: 'top', fontSize: 20, fontWeight: '700', },
  reassurance: {
    color: activePalette.textMuted,
    fontSize: 12,
    marginTop: 12,
    textAlign: 'center',
  },
  saveButton: {
    alignItems: 'center',
    backgroundColor: activePalette.primary,
    borderRadius: 12,
    height: 50,
    justifyContent: 'center',
    marginTop: 12,
  },
  saveText: { color: activePalette.primaryText, fontSize: 15, fontWeight: '800' },
  cancel: { alignItems: 'center', paddingVertical: 12 },
  cancelText: { color: activePalette.text, fontSize: 14 },
});
