import { LingFocusExecutionReport } from '@/components/reports/LingFocusOverview';
import { SimpleGate } from '@/components/day/SimpleDashboards';
import { StandardExecutionReport } from '@/components/standard/StandardExecutionReport';
import { usesStandardPath } from '@/utils/lingActions';
import { hasFocusTracking } from '@/utils/trackingFocus';
import { ListCalcReport } from '@/components/reports/ListCalcReport';
import { StagedExecutionReport } from '@/components/reports/StagedExecutionReport';
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState, type ComponentProps } from "react";
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";

import { AliveCheck, AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, {
  Circle,
  Defs,
  Line,
  LinearGradient,
  Polyline,
  Stop,
} from "react-native-svg";

import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { LoadingState } from "@/components/LoadingState";
import { useAuth } from "@/providers/AuthProvider";
import { DayReportFlow } from '@/components/day/DayReportFlow';
import { subscribeDailyReport, validateDailyReport } from "@/services/dailyReportService";
import { markReportOpened } from "@/services/reportsInboxService";
import {
  subscribeAllExecutions,
  subscribeExecutionsForTask,
  subscribeTaskById,
  subscribeTasks,
} from "@/services/tasksService";
import {
  addDays,
  dateKeyToDate,
  dateToKey,
  formatDayLabel,
  todayKey,
} from "@/utils/date";
import { classifyDailyTasks, summarizeDailyTasks } from "@/utils/dailyProgress";
import { logAppError } from "@/utils/logger";
import { activePalette } from "@/utils/activePalette";
import { shadow } from "@/utils/theme";
import {
  getListCalculatedExecutionComment,
  getListCalculatedExecutionReportLines,
} from "@/utils/cashier";
import {
  getExecutionEffectiveValue,
  type Execution,
  type Task,
} from "@/utils/types";

type SummaryTone = {
  accent: string;
  background: string;
  icon: ComponentProps<typeof Ionicons>["name"];
  iconColor: string;
};

const palette = {
  background: activePalette.background,
  page: activePalette.background,
  card: activePalette.surface,
  cardBorder: activePalette.border,
  cardStrongBorder: activePalette.border,
  text: activePalette.text,
  muted: activePalette.textSecondary,
  muted2: activePalette.textMuted,
  green: activePalette.primary,
  greenDeep: activePalette.primary,
  blue: "#4E91F1",
  blueDeep: "#1A57A8",
  amber: "#E8B94A",
  amberDeep: "#A96A11",
  red: activePalette.danger,
  redDeep: "#8B2A2A",
  purple: "#9B7BFF",
  purpleDeep: "#4C357D",
  cyan: "#4DD7D0",
  cyanDeep: "#156E6A",
  white: activePalette.onAccent,
};

function ReportDetailScreenOriginal() {
  const router = useRouter();
  const [fullReport, setFullReport] = useState(false);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { user, loading: authLoading } = useAuth();
  const { taskId, executionId, date: dateParam, saved } = useLocalSearchParams<{
    taskId?: string;
    executionId?: string;
    date?: string;
    saved?: string;
  }>();

  const dayMode = !taskId;

  const [task, setTask] = useState<Task | null>(null);
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [taskLoaded, setTaskLoaded] = useState(false);
  const [executionsLoaded, setExecutionsLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedDateIndex, setSelectedDateIndex] = useState(-1);

  const [dayDate, setDayDate] = useState(() => dateParam || todayKey());
  const [dayTasks, setDayTasks] = useState<Task[]>([]);
  const [allExecutions, setAllExecutions] = useState<Execution[]>([]);
  const [dayTasksLoaded, setDayTasksLoaded] = useState(false);
  const [dayExecutionsLoaded, setDayExecutionsLoaded] = useState(false);

  const [commentDraft, setCommentDraft] = useState("");
  const [reportValidated, setReportValidated] = useState(false);
  const [validating, setValidating] = useState(false);
  const hydratedCommentDateRef = useRef<string | null>(null);

  const loading = dayMode
    ? !(dayTasksLoaded && dayExecutionsLoaded)
    : !(taskLoaded && executionsLoaded);

  useEffect(() => {
    if (!executionId) return;
    markReportOpened(executionId);
  }, [executionId]);

  useEffect(() => {
    if (authLoading || dayMode) return undefined;

    setError(null);
    setTaskLoaded(false);
    setExecutionsLoaded(false);

    const stopTask = subscribeTaskById(
      taskId,
      (nextTask) => {
        setTask(nextTask ?? null);
        setTaskLoaded(true);
      },
      (serviceError) => {
        logAppError("ReportDetailScreen.subscribeTaskById", serviceError);
        setError(serviceError.message);
        setTaskLoaded(true);
      },
    );

    const stopExecutions = subscribeExecutionsForTask(
      taskId,
      (nextExecutions) => {
        setExecutions(nextExecutions);
        setExecutionsLoaded(true);
      },
      (serviceError) => {
        logAppError(
          "ReportDetailScreen.subscribeExecutionsForTask",
          serviceError,
        );
        setError(serviceError.message);
        setExecutionsLoaded(true);
      },
    );

    return () => {
      stopTask();
      stopExecutions();
    };
  }, [authLoading, dayMode, taskId]);

  useEffect(() => {
    if (authLoading || !dayMode) return undefined;

    setError(null);
    setDayTasksLoaded(false);

    const stop = subscribeTasks(
      (nextTasks) => {
        setDayTasks(nextTasks);
        setDayTasksLoaded(true);
      },
      (serviceError) => {
        logAppError("ReportDetailScreen.subscribeTasksForDate", serviceError);
        setError(serviceError.message);
        setDayTasksLoaded(true);
      },
    );

    return stop;
  }, [authLoading, dayMode]);

  useEffect(() => {
    if (authLoading || !dayMode) return undefined;

    const stop = subscribeAllExecutions(
      (nextExecutions) => {
        setAllExecutions(nextExecutions);
        setDayExecutionsLoaded(true);
      },
      (serviceError) => {
        logAppError(
          "ReportDetailScreen.subscribeAllExecutions",
          serviceError,
        );
        setError(serviceError.message);
        setDayExecutionsLoaded(true);
      },
    );

    return stop;
  }, [authLoading, dayMode]);

  useEffect(() => {
    if (authLoading || !dayMode) return undefined;

    const stop = subscribeDailyReport(
      dayDate,
      (report) => {
        setReportValidated(report.validated);
        if (hydratedCommentDateRef.current !== dayDate) {
          hydratedCommentDateRef.current = dayDate;
          setCommentDraft(report.comment);
        }
      },
      (serviceError) =>
        logAppError("ReportDetailScreen.subscribeDailyReport", serviceError),
    );

    return stop;
  }, [authLoading, dayDate, dayMode]);

  const taskReportDates = useMemo(
    () =>
      Array.from(new Set(executions.map((item) => item.date))).sort(
        (left, right) => dateKeyToDate(left).getTime() - dateKeyToDate(right).getTime(),
      ),
    [executions],
  );

  useEffect(() => {
    if (dayMode || !taskReportDates.length) return;
    const anchorDate =
      executions.find((item) => item.id === executionId)?.date ??
      task?.startDate ??
      task?.endDate ??
      taskReportDates[taskReportDates.length - 1];
    const anchorIndex = taskReportDates.indexOf(anchorDate);
    const nextIndex = anchorIndex >= 0 ? anchorIndex : taskReportDates.length - 1;
    setSelectedDateIndex((current) =>
      current >= 0 && current < taskReportDates.length ? current : nextIndex,
    );
  }, [dayMode, executionId, executions, taskReportDates, task?.endDate, task?.startDate]);

  const taskSelectedDate =
    taskReportDates[selectedDateIndex] ?? task?.startDate ?? task?.endDate ?? "";

  const taskSelectedDayExecutions = useMemo(
    () =>
      executions
        .filter((item) => item.date === taskSelectedDate)
        .slice()
        .sort((left, right) => {
          const leftValue = left.createdAt ?? left.id;
          const rightValue = right.createdAt ?? right.id;
          return rightValue.localeCompare(leftValue);
        }),
    [executions, taskSelectedDate],
  );

  const taskSelectedExecution = executionId
    ? executions.find((item) => item.id === executionId) ?? null
    : taskSelectedDayExecutions[0] ?? executions[0] ?? null;

  const taskDailyTotal = useMemo(
    () =>
      taskSelectedDayExecutions.reduce(
        (sum, item) => sum + getExecutionEffectiveValue(item),
        0,
      ),
    [taskSelectedDayExecutions],
  );

  const taskTargetValue = useMemo(
    () => getDailyTarget(task, taskSelectedExecution),
    [taskSelectedExecution, task],
  );

  const taskCompletionPercent = Math.max(
    0,
    Math.min(
      100,
      Math.round((taskDailyTotal / Math.max(taskTargetValue, 1)) * 100),
    ),
  );

  const taskChartSeries = useMemo(
    () =>
      buildSevenDaySeries(
        taskSelectedDate ||
          taskReportDates[taskReportDates.length - 1] ||
          task?.startDate ||
          task?.endDate ||
          dateToKey(new Date()),
        executions,
      ),
    [executions, taskReportDates, taskSelectedDate, task?.endDate, task?.startDate],
  );

  const taskDoneCount = taskSelectedDayExecutions.filter(
    (item) => item.status === "done",
  ).length;
  const taskInProgressCount = taskSelectedDayExecutions.filter(
    (item) => item.status === "pending",
  ).length;
  const taskNotStartedCount = taskSelectedDayExecutions.filter(
    (item) => item.status === "not_done",
  ).length;
  const taskOverdueCount = Math.max(
    0,
    taskSelectedDayExecutions.filter((item) => item.status === "not_done")
      .length || (taskCompletionPercent < 100 ? 1 : 0),
  );

  const taskDetailRows = useMemo(
    () => [
      {
        accent: palette.purple,
        background: "rgba(155, 123, 255, 0.12)",
        icon: "calendar-outline" as const,
        label: "Tâches reportées",
        value: Math.max(
          0,
          taskSelectedDayExecutions.filter((item) => item.status !== "done")
            .length,
        ),
      },
      {
        accent: palette.red,
        background: "rgba(255, 91, 91, 0.12)",
        icon: "trash-outline" as const,
        label: "Tâches supprimées",
        value: Math.max(
          0,
          taskSelectedDayExecutions.filter(
            (item) => item.status === "not_done",
          ).length,
        ),
      },
      {
        accent: palette.amber,
        background: "rgba(255, 179, 71, 0.12)",
        icon: "folder-open-outline" as const,
        label: "Tâches ajoutées",
        value: Math.max(taskSelectedDayExecutions.length, taskDoneCount),
      },
      {
        accent: palette.blue,
        background: "rgba(78, 145, 241, 0.12)",
        icon: "alert-circle-outline" as const,
        label: "Difficultés enregistrées",
        value: taskSelectedDayExecutions.filter(
          (item) => Boolean(item.note?.trim()) || item.listIncomplete === true,
        ).length,
      },
    ],
    [taskDoneCount, taskSelectedDayExecutions],
  );

  const taskSummaryCards = useMemo(
    () => [
      {
        accent: palette.green,
        background: "rgba(99, 212, 91, 0.12)",
        icon: "checkmark-circle" as const,
        label: "Tâches terminées",
        value: `${formatCompactNumber(taskDailyTotal)}/${formatCompactNumber(taskTargetValue)}`,
      },
      {
        accent: palette.blue,
        background: "rgba(78, 145, 241, 0.12)",
        icon: "play-circle" as const,
        label: "En cours",
        value: formatCompactNumber(taskInProgressCount),
      },
      {
        accent: palette.amber,
        background: "rgba(255, 179, 71, 0.12)",
        icon: "time" as const,
        label: "Non commencées",
        value: formatCompactNumber(taskNotStartedCount),
      },
      {
        accent: palette.red,
        background: "rgba(255, 91, 91, 0.12)",
        icon: "alert-circle" as const,
        label: "En retard",
        value: formatCompactNumber(taskOverdueCount),
      },
    ],
    [taskDailyTotal, taskInProgressCount, taskNotStartedCount, taskOverdueCount, taskTargetValue],
  );

  const dayExecutionsForSelectedDate = useMemo(
    () => allExecutions.filter((item) => item.date === dayDate),
    [allExecutions, dayDate],
  );

  const dayClassified = useMemo(
    () => classifyDailyTasks(dayTasks, allExecutions, new Date(), dayDate),
    [allExecutions, dayTasks],
  );

  const daySummary = useMemo(
    () => summarizeDailyTasks(dayClassified),
    [dayClassified],
  );

  const dayChartSeries = useMemo(
    () => buildDailyCompletionSeries(dayDate, allExecutions),
    [allExecutions, dayDate],
  );

  const dayDoneExecutionsCount = dayExecutionsForSelectedDate.filter(
    (item) => item.status === "done",
  ).length;

  const dayDetailRows = useMemo(
    () => [
      {
        accent: palette.purple,
        background: "rgba(155, 123, 255, 0.12)",
        icon: "calendar-outline" as const,
        label: "Tâches reportées",
        value: Math.max(
          0,
          dayExecutionsForSelectedDate.filter((item) => item.status !== "done")
            .length,
        ),
      },
      {
        accent: palette.red,
        background: "rgba(255, 91, 91, 0.12)",
        icon: "trash-outline" as const,
        label: "Tâches supprimées",
        value: Math.max(
          0,
          dayExecutionsForSelectedDate.filter(
            (item) => item.status === "not_done",
          ).length,
        ),
      },
      {
        accent: palette.amber,
        background: "rgba(255, 179, 71, 0.12)",
        icon: "folder-open-outline" as const,
        label: "Tâches ajoutées",
        value: Math.max(
          dayExecutionsForSelectedDate.length,
          dayDoneExecutionsCount,
        ),
      },
      {
        accent: palette.blue,
        background: "rgba(78, 145, 241, 0.12)",
        icon: "alert-circle-outline" as const,
        label: "Difficultés enregistrées",
        value: dayExecutionsForSelectedDate.filter(
          (item) => Boolean(item.note?.trim()) || item.listIncomplete === true,
        ).length,
      },
    ],
    [dayDoneExecutionsCount, dayExecutionsForSelectedDate],
  );

  const daySummaryCards = useMemo(
    () => [
      {
        accent: palette.green,
        background: "rgba(99, 212, 91, 0.12)",
        icon: "checkmark-circle" as const,
        label: "Tâches terminées",
        value: `${formatCompactNumber(daySummary.completedCount)}/${formatCompactNumber(daySummary.totalActions)}`,
      },
      {
        accent: palette.blue,
        background: "rgba(78, 145, 241, 0.12)",
        icon: "play-circle" as const,
        label: "En cours",
        value: formatCompactNumber(daySummary.inProgressCount),
      },
      {
        accent: palette.amber,
        background: "rgba(255, 179, 71, 0.12)",
        icon: "time" as const,
        label: "Non commencées",
        value: formatCompactNumber(daySummary.upcomingCount),
      },
      {
        accent: palette.red,
        background: "rgba(255, 91, 91, 0.12)",
        icon: "alert-circle" as const,
        label: "En retard",
        value: formatCompactNumber(daySummary.overdueCount),
      },
    ],
    [daySummary],
  );

  const selectedDate = dayMode ? dayDate : taskSelectedDate;
  const completionPercent = dayMode
    ? daySummary.completionPercent
    : taskCompletionPercent;
  const chartSeries = dayMode ? dayChartSeries : taskChartSeries;
  const detailRows = dayMode ? dayDetailRows : taskDetailRows;
  const summaryCards = dayMode ? daySummaryCards : taskSummaryCards;

  const heroTone = getHeroTone(completionPercent);
  const heroTitle = completionPercent >= 75 ? "Belle journée !" : completionPercent >= 50 ? "Ça avance bien !" : "Continuez à pousser !";
  const heroSubtitle =
    completionPercent >= 75
      ? "Vous avez bien avancé. Continuez comme ça !"
      : completionPercent >= 50
        ? "Vous êtes dans le bon rythme. Gardez la cadence !"
        : "Il reste encore de la marge pour remonter le score.";
  const selectedDateLabel = selectedDate
    ? formatReportDayLabel(selectedDate)
    : "Jour inconnu";
  const selectedExecutionComment =
    taskSelectedExecution?.trackingType === "list_calculated"
      ? getListCalculatedExecutionComment(taskSelectedExecution)
      : taskSelectedExecution?.note?.trim() ?? "";
  const selectedExecutionReportLines = dayMode
    ? []
    : taskSelectedExecution?.trackingType === "list_calculated"
      ? getListCalculatedExecutionReportLines(taskSelectedExecution)
      : [];
  const canGoPrevious = dayMode ? true : selectedDateIndex > 0;
  const canGoNext = dayMode
    ? true
    : selectedDateIndex >= 0 && selectedDateIndex < taskReportDates.length - 1;

  if (error) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.page}>
          <ErrorState
            title="Impossible d ouvrir le rapport"
            description={error}
          />
        </View>
      </SafeAreaView>
    );
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.page}>
          <LoadingState label="Chargement du rapport..." />
        </View>
      </SafeAreaView>
    );
  }

  if (dayMode) return <DayReportFlow key={dayDate} tasks={dayTasks} executions={allExecutions.filter((row) => row.ownerId === user?.uid)} date={dayDate} onDate={setDayDate} />;

  if (!task || !taskSelectedExecution) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.page}>
          <EmptyState
            title="Rapport introuvable"
            description={
              dayMode
                ? "Aucune tâche trouvée pour ce jour."
                : "Cette execution n est plus disponible."
            }
          />
        </View>
      </SafeAreaView>
    );
  }

  if (!dayMode && executionId && task && taskSelectedExecution) {
    if (saved === '1' && !fullReport && usesStandardPath(task)) {
      return <StandardExecutionReport key={taskSelectedExecution.id} task={task} execution={taskSelectedExecution} executions={executions} onDetails={() => (task.trackingType === 'chronocompta' ? router.push({ pathname: '/ChronocomptaReportScreen', params: { taskId: task.id, executionId: taskSelectedExecution.id } } as never) : task.trackingType === 'list_calculated' ? router.push({ pathname: '/reportDetail', params: { taskId: task.id, executionId: taskSelectedExecution.id } } as never) : setFullReport(true))} />;
    }
    if (hasFocusTracking(task.trackingType)) {
      return <LingFocusExecutionReport key={taskSelectedExecution.id} task={task} report={taskSelectedExecution} executions={executions}
        justSaved={saved === '1'} onBack={() => (fullReport ? setFullReport(false) : router.back())} />;
    }
    return (
      <StagedExecutionReport
        task={task}
        execution={taskSelectedExecution}
        executions={executions}
        onBack={() => (fullReport ? setFullReport(false) : router.back())}
      />
    );
  }

  return (
    <SafeAreaView edges={["top", "left", "right"]} style={styles.safeArea}>
      <ScrollView
        style={{ flex: 1 }}
        nestedScrollEnabled
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + 24 },
        ]}
        showsVerticalScrollIndicator={false}
        >
        <View style={styles.topBar}>
          <Pressable
            accessibilityLabel="Retour"
            onPress={() => router.back()}
            style={({ pressed }) => [
              styles.topBarButton,
              pressed && styles.topBarButtonPressed,
            ]}
          >
            <Ionicons name="chevron-back" size={18} color={palette.text} />
          </Pressable>

          <Text style={styles.topTitle}>Rapport de la journée</Text>

          <Pressable
            accessibilityLabel="Options"
            onPress={() => router.push("/(tabs)/executions")}
            style={({ pressed }) => [
              styles.topBarButton,
              pressed && styles.topBarButtonPressed,
            ]}
          >
            <Ionicons
              name="ellipsis-horizontal"
              size={17}
              color={palette.text}
            />
          </Pressable>
        </View>

        <View style={styles.dateNavigator}>
          <Pressable
            accessibilityLabel="Date précédente"
            disabled={!canGoPrevious}
            onPress={() =>
              dayMode
                ? setDayDate((current) => addDays(current, -1))
                : setSelectedDateIndex((current) => Math.max(0, current - 1))
            }
            style={({ pressed }) => [
              styles.dateNavArrow,
              !canGoPrevious && styles.dateNavArrowDisabled,
              pressed && canGoPrevious && styles.dateNavArrowPressed,
            ]}
          >
            <Ionicons
              name="chevron-back"
              size={14}
              color={canGoPrevious ? palette.green : "rgba(151, 163, 180, 0.38)"}
            />
          </Pressable>

          <View style={styles.dateNavigatorPill}>
            <Text style={styles.dateNavigatorText}>{selectedDateLabel}</Text>
            <Ionicons name="calendar-outline" size={12} color={palette.green} />
          </View>

          <Pressable
            accessibilityLabel="Date suivante"
            disabled={!canGoNext}
            onPress={() =>
              dayMode
                ? setDayDate((current) => addDays(current, 1))
                : setSelectedDateIndex((current) =>
                    Math.min(taskReportDates.length - 1, current + 1),
                  )
            }
            style={({ pressed }) => [
              styles.dateNavArrow,
              !canGoNext && styles.dateNavArrowDisabled,
              pressed && canGoNext && styles.dateNavArrowPressed,
            ]}
          >
            <Ionicons
              name="chevron-forward"
              size={14}
              color={canGoNext ? palette.green : "rgba(151, 163, 180, 0.38)"}
            />
          </Pressable>
        </View>

        <View style={styles.heroCard}>
          <View pointerEvents="none" style={styles.heroGlowOne} />
          <View pointerEvents="none" style={styles.heroGlowTwo} />

          <View style={styles.heroInnerCard}>
            <View style={styles.scoreRingWrap}>
              <ScoreRing percent={completionPercent} />
            </View>

            <View style={styles.heroCopy}>
              <Text style={[styles.heroMessageTitle, { color: heroTone.iconColor }]}>
                {heroTitle}
              </Text>
              <Text style={styles.heroMessageText}>{heroSubtitle}</Text>
            </View>
          </View>

          <View style={styles.summaryGrid}>
            {summaryCards.map((card) => (
              <SummaryStatCard
                key={card.label}
                accent={card.accent}
                background={card.background}
                icon={card.icon}
                label={card.label}
                value={card.value}
              />
            ))}
          </View>
        </View>

        <View style={styles.chartCard}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Progression des 7 derniers jours</Text>
            <Pressable
              accessibilityLabel="Voir plus"
              onPress={() => router.push("/(tabs)/reporting")}
            >
              <Text style={styles.sectionAction}>Voir plus</Text>
            </Pressable>
          </View>

          <ProgressChart
            height={100}
            series={chartSeries}
            width={Math.max(238, width - 48)}
            badgeValue={completionPercent}
          />
        </View>

        <View style={styles.detailCard}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Détail des tâches</Text>
          </View>

          <View style={styles.detailList}>
            {detailRows.map((row) => (
              <View key={row.label} style={styles.detailRow}>
                <View
                  style={[
                    styles.detailIconWrap,
                    { backgroundColor: row.background },
                  ]}
                >
                  <Ionicons name={row.icon} size={16} color={row.accent} />
                </View>

                <Text style={styles.detailLabel}>{row.label}</Text>

                <View style={styles.detailValueWrap}>
                  <Text style={[styles.detailValue, { color: row.accent }]}>
                    {formatCompactNumber(row.value)}
                  </Text>
                  <Ionicons
                    name="chevron-forward"
                    size={14}
                    color={row.accent}
                  />
                </View>
              </View>
            ))}
          </View>

          {selectedExecutionReportLines.length ? (
            <View style={styles.detailCommentBlock}>
              <Text style={styles.commentTitle}>Lignes exécutées:</Text>
              {selectedExecutionReportLines.map((line, index) => {
                const [label, amount] = line.split(" | ");
                return (
                  <Text key={`${taskSelectedExecution?.id}-report-${index}`} style={styles.commentText}>
                    {amount ? `${label} • ${amount}` : label}
                  </Text>
                );
              })}
            </View>
          ) : null}

          <View style={styles.detailCommentBlock}>
            <Text style={styles.commentTitle}>Commentaire:</Text>
            {dayMode ? (
              <TextInput
                editable={!validating}
                multiline
                onChangeText={setCommentDraft}
                placeholder="Ajoutez un commentaire sur votre journée..."
                placeholderTextColor={palette.muted2}
                style={styles.commentInput}
                value={commentDraft}
              />
            ) : (
              <Text style={styles.commentText}>
                {selectedExecutionComment || "RAS"}
              </Text>
            )}
          </View>
        </View>

        <Pressable
          accessibilityLabel="Valider la journée"
          disabled={validating}
          onPress={async () => {
            if (!dayMode) {
              router.back();
              return;
            }

            setValidating(true);
            try {
              await validateDailyReport(dayDate, commentDraft);
              router.back();
            } catch (submitError) {
              logAppError("ReportDetailScreen.validateDailyReport", submitError);
              Alert.alert(
                "Erreur",
                "Impossible d'enregistrer le rapport. Réessayez.",
              );
            } finally {
              setValidating(false);
            }
          }}
          style={({ pressed }) => [
            styles.primaryButton,
            pressed && styles.primaryButtonPressed,
            validating && styles.primaryButtonPressed,
          ]}
        >
          <AliveCheck size={20} color={palette.white} />
          <Text style={styles.primaryButtonText}>
            {reportValidated ? "Journée validée" : "Valider la journée"}
          </Text>
        </Pressable>

        <View style={styles.secondaryButtonsRow}>
          <Pressable
            accessibilityLabel="Corriger Terminer"
            onPress={() =>
              dayMode || !task
                ? router.push("/(tabs)/mesling")
                : router.push({
                    pathname: "/TaskDetailParamScreen",
                    params: { taskId: task.id, tab: "settings" },
                  })
            }
            style={({ pressed }) => [
              styles.secondaryButton,
              styles.secondaryButtonGreen,
              pressed && styles.secondaryButtonPressed,
            ]}
          >
            <Ionicons name="pencil-outline" size={16} color={palette.green} />
            <Text style={[styles.secondaryButtonText, styles.secondaryButtonTextGreen]}>
              Corriger / Terminer
            </Text>
          </Pressable>

          <Pressable
            accessibilityLabel="Reporter des tâches"
            onPress={() =>
              dayMode || !task
                ? router.push("/(tabs)/mesling")
                : router.push({
                    pathname: "/TaskDetailParamScreen",
                    params: { taskId: task.id, tab: "history" },
                  })
            }
            style={({ pressed }) => [
              styles.secondaryButton,
              styles.secondaryButtonAmber,
              pressed && styles.secondaryButtonPressed,
            ]}
          >
            <Ionicons name="time-outline" size={16} color={palette.amber} />
            <Text style={[styles.secondaryButtonText, styles.secondaryButtonTextAmber]}>
              Reporter des tâches
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function SummaryStatCard({
  accent,
  background,
  icon,
  label,
  value,
}: {
  accent: string;
  background: string;
  icon: ComponentProps<typeof Ionicons>["name"];
  label: string;
  value: string;
}) {
  return (
    <View style={styles.summaryCard}>
      <View style={[styles.summaryIconWrap, { backgroundColor: background }]}>
        <Ionicons name={icon} size={14} color={accent} />
      </View>
      <View style={styles.summaryTextColumn}>
        <Text style={[styles.summaryValue, { color: accent }]} numberOfLines={1}>
          {value}
        </Text>
        <Text style={styles.summaryLabel} numberOfLines={2}>
          {label}
        </Text>
      </View>
    </View>
  );
}

function ScoreRing({ percent }: { percent: number }) {
  const size = 88;
  const stroke = 7;
  const radius = size / 2 - stroke / 2 - 2;
  const circumference = 2 * Math.PI * radius;
  const strokeOffset =
    circumference - (Math.min(Math.max(percent, 0), 100) / 100) * circumference;
  const labelSize = Math.round(size * 0.3);

  return (
    <View style={styles.scoreRingBox}>
      <Svg height={size} width={size} viewBox={`0 0 ${size} ${size}`}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(109, 255, 115, 0.14)"
          strokeWidth={stroke}
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={palette.green}
          strokeLinecap="round"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={strokeOffset}
          strokeWidth={stroke}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <View style={styles.scoreRingCopy}>
        <Text style={[styles.scoreRingValue, { fontSize: labelSize }]}>
          {Math.round(percent)}%
        </Text>
        <Text style={styles.scoreRingLabel}>Score du jour</Text>
      </View>
    </View>
  );
}

function ProgressChart({
  height,
  badgeValue,
  series,
  width,
}: {
  height: number;
  badgeValue: number;
  series: { dayLabel: string; value: number }[];
  width: number;
}) {
  const axisWidth = 34;
  const chartWidth = Math.max(180, width - axisWidth - 8);
  const chartHeight = height - 28;
  const left = axisWidth;
  const top = 12;
  const maxValue = Math.max(...series.map((item) => item.value), 1);

  const points = series.map((item, index) => {
    const step = series.length > 1 ? chartWidth / (series.length - 1) : chartWidth;
    const x = left + index * step;
    const y = top + chartHeight - (item.value / maxValue) * chartHeight;
    return { ...item, x, y };
  });

  const polyline = points.map((point) => `${point.x},${point.y}`).join(" ");

  return (
    <View style={[styles.chartWrap, { height }]}>
      <View style={styles.chartBadge}>
        <Text style={styles.chartBadgeText}>{Math.round(badgeValue)}%</Text>
      </View>

      <View style={styles.chartAxis}>
        {["100%", "75%", "50%", "25%", "0%"].map((label) => (
          <Text key={label} style={styles.chartAxisLabel}>
            {label}
          </Text>
        ))}
      </View>

      <Svg height={height} width={width} style={styles.chartSvg}>
        <Defs>
          <LinearGradient id="chartGradient" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor={palette.green} stopOpacity={0.26} />
            <Stop offset="100%" stopColor={palette.green} stopOpacity={0.02} />
          </LinearGradient>
        </Defs>

        {[0, 0.25, 0.5, 0.75, 1].map((ratio) => (
          <Line
            key={`grid-${ratio}`}
            x1={left}
            x2={width - 4}
            y1={top + chartHeight - ratio * chartHeight}
            y2={top + chartHeight - ratio * chartHeight}
            stroke="rgba(180, 196, 220, 0.09)"
            strokeWidth={1}
          />
        ))}

        <Polyline
          fill="none"
          points={polyline}
          stroke={palette.green}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2.4}
        />

        {points.map((point) => (
          <Circle
            key={`${point.dayLabel}-${point.x}-${point.y}`}
            cx={point.x}
            cy={point.y}
            r={3.6}
            fill={palette.white}
            stroke={palette.green}
            strokeWidth={1.8}
          />
        ))}
      </Svg>

      <View style={[styles.chartLabelsRow, { paddingLeft: axisWidth - 8 }]}>
        {points.map((point, index) => (
          <Text
            key={`${point.dayLabel}-label`}
            style={[
              styles.chartLabel,
              index === points.length - 1 && styles.chartLabelActive,
            ]}
          >
            {point.dayLabel}
          </Text>
        ))}
      </View>
    </View>
  );
}

function getDailyTarget(task: Task | null, execution: Execution | null) {
  if (task?.valueConfig.pointageTarget && task.valueConfig.pointageTarget > 0) {
    return task.valueConfig.pointageTarget;
  }

  if (task?.targetValue && task.targetValue > 0) {
    return task.targetValue;
  }

  if (execution?.value && execution.value > 0) {
    return execution.value;
  }

  return 1;
}

function buildSevenDaySeries(
  anchorDate: string,
  executions: Execution[],
) {
  const dates = Array.from({ length: 7 }, (_, index) => addDays(anchorDate, index - 6));
  return dates.map((dateKey) => {
    const dayTotal = executions
      .filter((item) => item.date === dateKey)
      .reduce((sum, item) => sum + getExecutionEffectiveValue(item), 0);

    return {
      dayLabel: formatShortDateLabel(dateKey),
      dateKey,
      value: dayTotal,
    };
  });
}

function buildDailyCompletionSeries(anchorDate: string, executions: Execution[]) {
  const dates = Array.from({ length: 7 }, (_, index) => addDays(anchorDate, index - 6));
  return dates.map((dateKey) => {
    const dayExecutions = executions.filter((item) => item.date === dateKey);
    const doneCount = dayExecutions.filter((item) => item.status === "done").length;
    const percent = dayExecutions.length
      ? Math.round((doneCount / dayExecutions.length) * 100)
      : 0;

    return {
      dayLabel: formatShortDateLabel(dateKey),
      dateKey,
      value: percent,
    };
  });
}

function formatReportDayLabel(dateKey: string) {
  const date = dateKeyToDate(dateKey);
  const weekday = capitalize(date.toLocaleDateString("fr-FR", { weekday: "long" }));
  const month = capitalize(date.toLocaleDateString("fr-FR", { month: "long" }));
  return `${weekday} ${date.getDate()} ${month} ${date.getFullYear()}`;
}

function formatShortDateLabel(dateKey: string) {
  return capitalize(formatDayLabel(dateKey).replace(".", ""));
}

function formatCompactNumber(value: number) {
  const safeValue = Number.isFinite(value) ? value : 0;
  const rounded = Math.round(safeValue * 10) / 10;
  return Number.isInteger(rounded) ? `${rounded}` : rounded.toFixed(1);
}

function capitalize(value: string) {
  if (!value) return value;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function getHeroTone(percent: number): SummaryTone {
  if (percent >= 75) {
    return {
      accent: palette.green,
      background: "rgba(99, 212, 91, 0.12)",
      icon: "trending-up-outline",
      iconColor: palette.green,
    };
  }

  if (percent >= 50) {
    return {
      accent: palette.blue,
      background: "rgba(78, 145, 241, 0.12)",
      icon: "analytics-outline",
      iconColor: palette.blue,
    };
  }

  return {
    accent: palette.amber,
    background: "rgba(255, 179, 71, 0.12)",
    icon: "warning-outline",
    iconColor: palette.amber,
  };
}

const styles = StyleSheet.create({
  safeArea: {
    backgroundColor: palette.page,
    flex: 1,
  },
  page: {
    flex: 1,
    paddingHorizontal: 12,
    paddingTop: 8,
  },
  content: {
    gap: 6,
    paddingHorizontal: 12,
  },
  topBar: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  topBarButton: {
    alignItems: "center",
    height: 24,
    justifyContent: "center",
    width: 24,
  },
  topBarButtonPressed: {
    opacity: 0.72,
    transform: [{ scale: 0.95 }],
  },
  topTitle: {
    color: palette.text,
    flex: 1,
    fontSize: 17,
    fontWeight: "700",
    textAlign: "center",
  },
  heroCard: {
    backgroundColor: activePalette.surface,
    borderRadius: 16,
    borderWidth: 0,
    gap: 10,
    overflow: "hidden",
    paddingHorizontal: 12,
    paddingVertical: 12,
    ...shadow.card,
  },
  heroGlowOne: {
    backgroundColor: activePalette.surfaceSecondary,
    borderRadius: 999,
    height: 148,
    position: "absolute",
    right: -30,
    top: -38,
    width: 148,
  },
  heroGlowTwo: {
    backgroundColor: "rgba(56, 145, 255, 0.08)",
    borderRadius: 999,
    height: 116,
    left: -24,
    position: "absolute",
    top: 118,
    width: 116,
  },
  dateNavigator: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
    justifyContent: "space-between",
  },
  dateNavArrow: {
    alignItems: "center",
    height: 18,
    justifyContent: "center",
    width: 18,
  },
  dateNavArrowDisabled: {
    opacity: 0.4,
  },
  dateNavArrowPressed: {
    opacity: 0.78,
    transform: [{ scale: 0.96 }],
  },
  dateNavigatorPill: {
    alignItems: "center",
    flex: 1,
    flexDirection: "row",
    gap: 5,
    justifyContent: "center",
    minHeight: 20,
    paddingHorizontal: 4,
  },
  dateNavigatorText: {
    color: palette.green,
    fontSize: 12.5,
    fontWeight: "700",
  },
  heroInnerCard: {
    alignItems: "center",
    backgroundColor: activePalette.background,
    borderColor: activePalette.border,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  scoreRingWrap: {
    width: 96,
  },
  scoreRingBox: {
    alignItems: "center",
    justifyContent: "center",
  },
  scoreRingCopy: {
    alignItems: "center",
    justifyContent: "center",
    position: "absolute",
  },
  scoreRingValue: {
    color: palette.white,
    fontWeight: "900",
    lineHeight: 26,
  },
  scoreRingLabel: {
    color: palette.white,
    fontSize: 12,
    fontWeight: "600",
    opacity: 0.84,
  },
  heroCopy: {
    flex: 1,
    gap: 4,
    minWidth: 0,
  },
  heroMessageTitle: {
    fontSize: 15.5,
    fontWeight: "800",
    letterSpacing: 0.1,
  },
  heroMessageText: {
    color: "rgba(245, 247, 251, 0.92)",
    fontSize: 13.5,
    fontWeight: "500",
    lineHeight: 15.5,
  },
  summaryGrid: {
    flexDirection: "row",
    gap: 6,
  },
  summaryCard: {
    alignItems: "center",
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 10,
    borderWidth: 1,
    flex: 1,
    flexDirection: "row",
    gap: 6,
    minHeight: 42,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  summaryIconWrap: {
    alignItems: "center",
    borderRadius: 999,
    height: 20,
    justifyContent: "center",
    width: 20,
  },
  summaryTextColumn: {
    alignItems: "flex-start",
    flex: 1,
    gap: 1,
    minWidth: 0,
  },
  summaryValue: {
    fontSize: 14,
    fontWeight: "900",
    lineHeight: 13,
    textAlign: "left",
  },
  summaryLabel: {
    color: palette.muted,
    fontSize: 12,
    fontWeight: "600",
    lineHeight: 16,
    textAlign: "left",
  },
  chartCard: {
    backgroundColor: palette.card,
    borderColor: palette.cardBorder,
    borderRadius: 14,
    borderWidth: 1,
    gap: 10,
    paddingHorizontal: 11,
    paddingVertical: 11,
    ...shadow.card,
  },
  sectionHeaderRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  sectionTitle: {
    color: palette.white,
    fontSize: 14,
    fontWeight: "700",
  },
  sectionAction: {
    color: palette.green,
    fontSize: 12,
    fontWeight: "700",
  },
  chartWrap: {
    position: "relative",
    paddingTop: 4,
  },
  chartBadge: {
    alignItems: "center",
    backgroundColor: palette.green,
    borderRadius: 4,
    position: "absolute",
    right: 0,
    top: 0,
    paddingHorizontal: 6,
    paddingVertical: 2,
    zIndex: 3,
  },
  chartBadgeText: {
    color: palette.white,
    fontSize: 12,
    fontWeight: "900",
    lineHeight: 16,
  },
  chartAxis: {
    height: 120,
    justifyContent: "space-between",
    left: 0,
    paddingBottom: 18,
    paddingTop: 8,
    position: "absolute",
    top: 0,
    width: 32,
    zIndex: 2,
  },
  chartAxisLabel: {
    color: "rgba(219, 227, 239, 0.52)",
    fontSize: 12,
    fontWeight: "600",
    textAlign: "left",
  },
  chartSvg: {
    marginLeft: 0,
  },
  chartLabelsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 2,
  },
  chartLabel: {
    color: palette.muted2,
    fontSize: 12,
    fontWeight: "600",
    minWidth: 20,
    textAlign: "center",
  },
  chartLabelActive: {
    color: palette.green,
  },
  detailCard: {
    backgroundColor: palette.card,
    borderColor: palette.cardBorder,
    borderRadius: 14,
    borderWidth: 1,
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
    ...shadow.card,
  },
  detailList: {
    gap: 0,
  },
  detailRow: {
    alignItems: "center",
    flexDirection: "row",
    minHeight: 30,
    paddingHorizontal: 0,
    paddingVertical: 6,
  },
  detailIconWrap: {
    alignItems: "center",
    borderRadius: 999,
    height: 20,
    justifyContent: "center",
    marginRight: 8,
    width: 20,
  },
  detailLabel: {
    color: palette.white,
    flex: 1,
    fontSize: 13,
    fontWeight: "600",
    minWidth: 0,
  },
  detailValueWrap: {
    alignItems: "center",
    flexDirection: "row",
    gap: 4,
    marginLeft: 6,
  },
  detailValue: {
    fontSize: 14,
    fontWeight: "800",
    minWidth: 14,
    textAlign: "right",
  },
  detailCommentBlock: {
    gap: 4,
    marginTop: 6,
    minHeight: 42,
  },
  commentTitle: {
    color: "rgba(245, 247, 251, 0.9)",
    fontSize: 13,
    fontWeight: "700",
  },
  commentText: {
    color: palette.muted,
    fontSize: 13,
    lineHeight: 15,
  },
  commentInput: {
    backgroundColor: activePalette.surface,
    borderColor: palette.cardBorder,
    borderRadius: 10,
    borderWidth: 1,
    color: palette.text,
    fontSize: 20,
    lineHeight: 26,
    minHeight: 64,
    paddingHorizontal: 10,
    paddingVertical: 8,
    textAlignVertical: "top", fontWeight: '700', },
  primaryButton: {
    alignItems: "center",
    backgroundColor: activePalette.success,
    borderRadius: 7,
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    minHeight: 34,
    paddingHorizontal: 12,
    ...shadow.card,
  },
  primaryButtonPressed: {
    opacity: 0.92,
    transform: [{ scale: 0.99 }],
  },
  primaryButtonText: {
    color: palette.white,
    fontSize: 14,
    fontWeight: "700",
  },
  secondaryButtonsRow: {
    flexDirection: "row",
    gap: 6,
  },
  secondaryButton: {
    alignItems: "center",
    backgroundColor: "rgba(15, 22, 31, 0.95)",
    borderRadius: 7,
    borderWidth: 1,
    flex: 1,
    flexDirection: "row",
    gap: 6,
    justifyContent: "center",
    minHeight: 32,
    paddingHorizontal: 8,
  },
  secondaryButtonGreen: {
    borderColor: "rgba(99, 212, 91, 0.55)",
  },
  secondaryButtonAmber: {
    borderColor: "rgba(255, 179, 71, 0.55)",
  },
  secondaryButtonPressed: {
    opacity: 0.92,
    transform: [{ scale: 0.99 }],
  },
  secondaryButtonText: {
    fontSize: 12,
    fontWeight: "700",
  },
  secondaryButtonTextGreen: {
    color: palette.green,
  },
  secondaryButtonTextAmber: {
    color: palette.amber,
  },
});


export default function ReportDetailScreen() {
  const { taskId, executionId, scope, saved } = useLocalSearchParams<{ taskId?: string; executionId?: string; scope?: string; saved?: string }>();
  const [kind, setKind] = useState<string | undefined>(undefined);
  const [standard, setStandard] = useState(false);
  useEffect(() => {
    if (!taskId) return undefined;
    return subscribeTaskById(taskId, (t) => { setKind(t?.trackingType ?? 'none'); setStandard(!!t && usesStandardPath(t)); }, () => setKind('none'));
  }, [taskId]);
  if (taskId && executionId && kind === 'list_calculated' && !(saved === '1' && standard)) return <ListCalcReport taskId={taskId} executionId={executionId} scope={scope === 'reporting' ? 'reporting' : 'execution'} />;
  // Juste après une exécution, le parcours standard montre son propre rapport à tous les niveaux.
  if (saved === '1' && kind === undefined && taskId) return null;
  return <SimpleGate kind="report" taskId={taskId} enabled={!!taskId && !!executionId && !(saved === '1' && standard)} executionId={executionId}><ReportDetailScreenOriginal /></SimpleGate>;
}
