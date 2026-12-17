import { useIsFocused } from '@react-navigation/native';
import { isRuleFrequency, ruleLabel, ruleSpec } from "@/utils/frequencyRules";
import { SimpleDay } from "@/components/day/SimpleDay";
import { lingAccent } from "@/utils/lingAccent";
import { useTrackingLevel } from "@/utils/trackingLevel";
import { DayCompactHeader } from "@/components/day/DayCompactHeader";
import { WidgetAction, WidgetCard, WidgetHint, WidgetLabel, WidgetRing, WidgetRow } from "@/components/widgets/Widgets";
import { showsWidgets } from "@/utils/homeLayout";
import { DayActionRow, type DayActionData } from "@/components/day/DayActionRow";
import { PinButton } from "@/components/PinButton";
import { ProfileAvatar } from "@/components/ProfileAvatar";
import { QuickAddFab } from "@/components/QuickAddFab";
import { Enter } from "@/components/kit/Enter";
import { Logo } from "@/components/kit/Logo";
import { OptionLink, OptionsSheet } from "@/components/kit/OptionsSheet";
import { Press } from "@/components/kit/Press";
import type { PillTone } from "@/components/kit/Pill";
import type { RhythmInfo } from "@/components/kit/LingCard";
import { getTrackingIconName } from "@/utils/trackingIcons";
import { calculateDayScore, dayScorePercent, defaultDayScoreSettings } from '@/utils/dayScore';
import { saveClosureExcuse, subscribeDailyReport, subscribeDayScoreSettings } from '@/services/dailyReportService';
import { bumpSnooze, excuseDay, readSnooze, SNOOZE_MAX, SNOOZE_MINUTES } from '@/utils/closure';
import { addDays } from '@/utils/date';
import { FocusButton, FocusDetails } from '@/components/FocusLayout';
import { LingWidget } from '@/components/LingWidget';
import { executionRoute } from '@/utils/executionNavigation';
import { markAppReady } from '@/utils/appReady';
import { dayFocusActions, type DayFocusAction } from '@/utils/dayFocus';
import { subscribeProgramSessions } from '@/services/programSessionsService';
import type { ProgramSessionV2 } from '@/utils/reformV2';
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useMemo, useRef, useState, type ComponentProps } from "react";
import {
  Alert,
  Animated,
  Image,
  LayoutAnimation,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Path } from "react-native-svg";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

import { EmptyState } from "@/components/EmptyState";
import { DayBalanceCard } from "@/components/day/DayBalanceCard";
import { DayHeroBanner } from "@/components/day/DayHeroBanner";
import { SmartInput } from "@/components/intelligence/SmartInput";
import { MetricSheet, type MetricNode, type MetricTarget } from "@/components/MetricSheet";
import { ErrorState } from "@/components/ErrorState";
import { LoadingState } from "@/components/LoadingState";
import { useAuth } from "@/providers/AuthProvider";
import {
  subscribeAllExecutions,
  subscribeTasksForDate,
  updateTaskEngagement,
  updateTaskFields,
} from "@/services/tasksService";
import {
  dateToTimeValue,
  formatDuration,
  formatHumanDate,
  formatTimeLabel,
  todayKey,
} from "@/utils/date";
import {
  classifyDailyTasks,
  getTaskScheduleDate,
  isTaskPlannedOnDate,
  stripAccents,
  type TaskStatusKind,
} from "@/utils/dailyProgress";
import { logAppError } from "@/utils/logger";
import { activePalette } from "@/utils/activePalette";
import { shadow } from "@/utils/theme";
import { cardLook } from '@/components/kit/elevation';
import {
  getExecutionEffectiveValue,
  getTaskWindowFraction,
  type Execution,
  type Task,
} from "@/utils/types";

type TimelineStatusKind = TaskStatusKind;

type TimelineItem = {
  accent: string;
  icon: ComponentProps<typeof Ionicons>["name"];
  iconBackground: string;
  iconColor: string;
  progressPercent: number;
  scheduleDate: Date;
  statusKind: TimelineStatusKind;
  statusLabel: string;
  statusTextColor: string;
  subtitle: string;
  task: Task;
  timeLabel: string;
  metaLabel: string;
  totalDone: number;
  targetValue: number;
  dailyTarget: number;
  dayExpected: number;
  dayFractionNow: number;
  avoid: boolean;
  globalRealized: number;
  globalExpected: number;
  title: string;
};

const palette = {
  background: activePalette.background,
  backgroundSoft: activePalette.surface,
  card: activePalette.surface,
  cardSoft: activePalette.surfaceSecondary,
  cardBorder: activePalette.border,
  cardBorderStrong: activePalette.border,
  text: activePalette.text,
  subtle: activePalette.textSecondary,
  subtle2: activePalette.textMuted,
  green: activePalette.primary,
  greenSoft: activePalette.primaryContainer,
  greenStrong: activePalette.primary,
  teal: activePalette.primary,
  amber: activePalette.gold,
  red: activePalette.danger,
  blue: activePalette.textSecondary,
  white: activePalette.onAccent,
};

function formatCompactCount(value: number) {
  const rounded = Math.round(value * 10) / 10;
  if (Math.abs(rounded) >= 1000) {
    return `${Math.round(rounded / 100) / 10}k`;
  }
  return Number.isInteger(rounded) ? `${rounded}` : `${rounded}`;
}

function buildRhythmPath(
  points: { hour: number; ratio: number }[],
  width: number,
  height: number,
) {
  return points
    .map((point, index) => {
      const x = 4 + ((point.hour - 6) / 17) * (width - 8);
      const y = height - (Math.min(100, point.ratio) / 100) * (height - 14);
      return `${index === 0 ? "M" : "L"}${x},${y}`;
    })
    .join(" ");
}

function formatNextActionCountdown(diffMs: number) {
  const seconds = Math.max(0, Math.round(diffMs / 1000));
  const days = Math.floor(seconds / 86_400);
  if (days >= 1) return `${days} j`;
  return formatDuration(seconds);
}

export default function JourneeScreen() {
  const { level: displayLevel } = useTrackingLevel();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [viewMode, setViewMode] = useState<'list' | 'cards'>('list');
  const [moreTask, setMoreTask] = useState<Task | null>(null);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const { user, loading: authLoading } = useAuth();
  const [now, setNow] = useState(() => new Date());
  const [tasks, setTasks] = useState<Task[]>([]);
  const [daySettings, setDaySettings] = useState(defaultDayScoreSettings);
  const [closingReport,setClosingReport]=useState<{ready:boolean; validated:boolean}>({ready:false,validated:false});
  const [closingOpen,setClosingOpen]=useState(false);
  const [previousReport,setPreviousReport]=useState<{date:string;validated:boolean}>();
  const closureShown=useRef('');
  const isFocused=useIsFocused();
  const [yesterdayDraft, setYesterdayDraft] = useState(false);
  const [programSessions, setProgramSessions] = useState<Record<string, ProgramSessionV2[]>>({});
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bannerUri, setBannerUri] = useState<string | null>(null);
  const [bannerBusy, setBannerBusy] = useState(false);
  const [dynamismOpen, setDynamismOpen] = useState(false);
  const [metricRoot, setMetricRoot] = useState<MetricNode | null>(null);
  const scrollY = useRef(new Animated.Value(0)).current;
  const bannerEnter = useRef(new Animated.Value(0)).current;
  const ringProgress = useRef(new Animated.Value(0)).current;
  const cardsEnter = useRef(new Animated.Value(0)).current;
  const cardsPlayed = useRef(false);
  const [selectedPeriod, setSelectedPeriod] = useState<'all' | 'morning' | 'noon' | 'evening'>('all');

  const today = todayKey();
  const programIds = JSON.stringify(tasks.filter((task) => task.trackingType === 'program').map((task) => task.id).sort());
  const yesterday = addDays(today, -1);
  useEffect(() => {
    if (!user?.uid) return;
    const stopScore = subscribeDayScoreSettings(setDaySettings);
    const stopReport = subscribeDailyReport(yesterday, (report) => {
      setPreviousReport({date:yesterday,validated:report.validated});
      setYesterdayDraft(!report.validated && !!(report.step || report.versions?.length));
    });
    const stopToday=subscribeDailyReport(today,(report)=>setClosingReport({ready:true,validated:report.validated}));
    return () => { stopScore(); stopReport(); stopToday(); };
  }, [user?.uid, yesterday,today]);
  const scoreMinute = Math.floor(now.getTime() / 60000);
  const weightedScore = useMemo(() => calculateDayScore(tasks, executions.filter((row) => row.ownerId === user?.uid), today, daySettings, new Date(scoreMinute * 60000), programSessions),
    [tasks, executions, today, daySettings, scoreMinute, programSessions, user?.uid]);
  const previousScore=useMemo(()=>calculateDayScore(tasks,executions.filter((row)=>row.ownerId===user?.uid),yesterday,
    daySettings,new Date(scoreMinute*60000),programSessions),[tasks,executions,yesterday,daySettings,scoreMinute,programSessions,user?.uid]);
  const closingScore=weightedScore.closed?weightedScore:previousScore;
  const reportReady=weightedScore.closed?closingReport.ready&&!closingReport.validated:
    previousReport?.date===yesterday&&!previousReport.validated;
  // Niveau Complet : le bilan insiste (rappel reporté 3 fois au plus, puis bannière jusqu'à la clôture).
  const strictClosure=displayLevel==='rigoureux';
  const [closureTick,setClosureTick]=useState(0);
  const [excuseMode,setExcuseMode]=useState(false);
  const [excuseNote,setExcuseNote]=useState('');
  const snooze=useMemo(()=>readSnooze(closingScore.date),[closingScore.date,closureTick]);
  const unclosed=reportReady&&closingScore.entries.length>0;
  useEffect(()=>{
    const id=(user?.uid??'')+':'+closingScore.date;
    if(!isFocused||!reportReady||loading||!closingScore.entries.length)return;
    if(strictClosure){
      if(snooze.until<=Date.now()&&!closingOpen)setClosingOpen(true);
      return;
    }
    // Hors niveau Complet : pas de modale bloquante à l'entrée, un bandeau discret propose la clôture.
    closureShown.current=id;
  },[isFocused,reportReady,loading,closingScore,user?.uid,strictClosure,snooze,scoreMinute]);

  useEffect(() => {
    setProgramSessions({});
    const subscriptions = (JSON.parse(programIds) as string[]).map((id) => subscribeProgramSessions(id,
      (sessions) => setProgramSessions((current) => ({ ...current, [id]: sessions })),
      (failure) => logAppError('JourneeScreen.subscribeProgramSessions', failure)));
    return () => subscriptions.forEach((unsubscribe) => unsubscribe());
  }, [programIds, user?.uid]);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(bannerEnter, {
        toValue: 1,
        duration: 250,
        useNativeDriver: true,
      }),
      Animated.timing(ringProgress, {
        toValue: 1,
        duration: 500,
        useNativeDriver: false,
      }),
    ]).start();
  }, [bannerEnter, ringProgress]);

  useEffect(() => {
    if (!tasks.length || cardsPlayed.current) return;
    cardsPlayed.current = true;
    Animated.timing(cardsEnter, {
      toValue: 1,
      duration: 220,
      useNativeDriver: true,
    }).start();
  }, [cardsEnter, tasks.length]);

  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    AsyncStorage.getItem("@ling_day_banner")
      .then((value) => {
        if (value) setBannerUri(value);
      })
      .catch(() => undefined);
  }, []);

  const handlePickBanner = async () => {
    if (bannerBusy) return;
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: false,
        quality: 0.8,
        base64: true,
      });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      const nextUri = asset.base64
        ? `data:${asset.mimeType ?? "image/jpeg"};base64,${asset.base64}`
        : asset.uri;
      setBannerUri(nextUri);
      setBannerBusy(true);
      await AsyncStorage.setItem("@ling_day_banner", nextUri);
    } catch (bannerError) {
      Alert.alert(
        "Bannière",
        bannerError instanceof Error
          ? bannerError.message
          : "Impossible de charger l’image.",
      );
    } finally {
      setBannerBusy(false);
    }
  };

  const handleRemoveBanner = async () => {
    setBannerUri(null);
    await AsyncStorage.removeItem("@ling_day_banner").catch(() => undefined);
  };

  useEffect(() => {
    if (authLoading) return undefined;
    if (!user) {
      setTasks([]);
      setLoading(false);
      setError(null);
      return undefined;
    }

    setLoading(true);
    setError(null);
    const unsubscribe = subscribeTasksForDate(
      today,
      (nextTasks) => {
        setTasks(nextTasks);
        setLoading(false);
        markAppReady();
      },
      (serviceError) => {
        logAppError("JourneeScreen.subscribeTasksForDate", serviceError);
        setError(serviceError.message);
        setLoading(false);
        markAppReady();
      },
    );

    return unsubscribe;
  }, [authLoading, today, user]);

  useEffect(() => {
    if (authLoading) return undefined;
    if (!user) {
      setExecutions([]);
      return undefined;
    }

    const unsubscribe = subscribeAllExecutions(
      (items) => setExecutions(items),
      (serviceError) =>
        logAppError("JourneeScreen.subscribeAllExecutions", serviceError),
    );

    return unsubscribe;
  }, [authLoading, user]);

  const classifiedTasks = useMemo(
    () => classifyDailyTasks(tasks, executions, now),
    [executions, now, tasks],
  );

  const userDisplayName = useMemo(() => {
    const raw =
      user?.displayName?.trim() ||
      user?.email?.split("@")[0]?.trim() ||
      "Clark";
    const firstName = raw.split(/\s+/)[0] ?? raw;
    return firstName.charAt(0).toUpperCase() + firstName.slice(1);
  }, [user?.displayName, user?.email]);

  const timelineItems = useMemo(() => {
    const sorted = classifiedTasks.slice().sort((left, right) => {
      return (
        left.scheduleDate.getTime() - right.scheduleDate.getTime() ||
        left.task.title.localeCompare(right.task.title)
      );
    });

    return sorted.map(({ scheduleDate, statusKind, targetValue, dailyTarget, task, totalDone }) => {
      const avoid = task.valueConfig.objectiveMode === 'avoid';
      const progressPercent = Math.max(
        0,
        Math.min(
          100,
          Math.round(
            (avoid ? 1 - totalDone / Math.max(1, dailyTarget) : totalDone / Math.max(1, dailyTarget)) * 100,
          ),
        ),
      );
      const scheduleDiffMinutes = Math.round(
        (scheduleDate.getTime() - now.getTime()) / 60000,
      );

      const scheduleLabel =
        statusKind === "done"
          ? "Réalisé"
          : statusKind === "progress"
            ? "En cours"
            : statusKind === "late"
              ? "En retard"
              : scheduleDiffMinutes < 60
                ? `Dans ${Math.max(1, scheduleDiffMinutes)} min`
                : `Dans ${Math.max(1, Math.round(scheduleDiffMinutes / 60))} h`;

      const target = Math.max(1, task.valueConfig.pointageTarget ?? task.targetValue ?? 1);
      const durationDays = Math.max(1, task.valueConfig.durationDays ?? 1);
      const metaAvoid = task.valueConfig.objectiveMode === "avoid";
      const startDate = new Date(`${task.startDate}T00:00:00`);
      const elapsedDays = Math.max(
        0,
        Math.min(durationDays, (now.getTime() - startDate.getTime()) / 86_400_000),
      );
      const globalExpected = metaAvoid
        ? target * elapsedDays
        : target * Math.min(1, elapsedDays / durationDays);
      const globalRealized = executions
        .filter((execution) => execution.taskId === task.id)
        .reduce(
          (total, execution) => total + getExecutionEffectiveValue(execution),
          0,
        );
      const frequency = (task.reporting?.frequency ?? "daily").toLowerCase();
      const frequencyLabel =
        frequency === "daily"
          ? "Tous les jours"
          : frequency === "weekly"
            ? "Chaque semaine"
            : frequency === "monthly"
              ? "Chaque mois"
              : frequency === "yearly"
                ? "Chaque année"
                : frequency === "once"
                  ? "Une fois"
                  : frequency === "weekdays"
                    ? "En semaine"
                    : frequency.startsWith("weekdays:")
                      ? "Jours choisis"
                      : isRuleFrequency(frequency)
                        ? ruleLabel(ruleSpec(frequency))
                        : "Personnalisé";
      let rhythmLabel = "";
      if (target > 1 && globalExpected > 0) {
        rhythmLabel = `Rythme ${formatCompactCount(globalRealized)}/${formatCompactCount(globalExpected)}`;
      }
      let gapLabel = "";
      if (target > 1 && globalExpected > 0) {
        if (metaAvoid) {
          gapLabel =
            globalRealized > globalExpected
              ? `Dépassement ${formatCompactCount(globalRealized - globalExpected)}`
              : globalRealized < globalExpected
                ? `Marge ${formatCompactCount(globalExpected - globalRealized)}`
                : "Limite atteinte";
        } else {
          gapLabel =
            globalRealized < globalExpected
              ? `Retard ${formatCompactCount(globalExpected - globalRealized)}`
              : globalRealized > globalExpected
                ? `Avance ${formatCompactCount(globalRealized - globalExpected)}`
                : "À jour";
        }
      }
      const metaLabel = [formatScheduleTime(scheduleDate), frequencyLabel, rhythmLabel, gapLabel]
        .filter(Boolean)
        .join(" · ");

      return {
        accent: getTimelineAccent(task, statusKind),
        icon: getTimelineIcon(task),
        iconBackground: getTimelineIconBackground(statusKind),
        iconColor: getTimelineIconColor(statusKind),
        progressPercent,
        scheduleDate,
        statusKind,
        statusLabel: scheduleLabel,
        statusTextColor: getTimelineStatusColor(statusKind),
        subtitle: buildTimelineSubtitle(task),
        task,
        timeLabel: formatScheduleTime(scheduleDate),
        metaLabel,
        totalDone,
        targetValue,
        dailyTarget,
        dayExpected: (metaAvoid ? target : dailyTarget) * (getTaskWindowFraction(task, now) ?? (now.getHours() + now.getMinutes() / 60) / 24),
        dayFractionNow: getTaskWindowFraction(task, now) ?? (now.getHours() + now.getMinutes() / 60) / 24,
        avoid: metaAvoid,
        globalRealized,
        globalExpected,
        title: task.title,
      } satisfies TimelineItem;
    });
  }, [classifiedTasks, executions, now]);

  const completedCount = timelineItems.filter(
    (item) => item.statusKind === "done",
  ).length;
  const inProgressCount = timelineItems.filter(
    (item) => item.statusKind === "progress",
  ).length;
  const upcomingCount = timelineItems.filter(
    (item) => item.statusKind === "upcoming",
  ).length;
  const overdueCount = timelineItems.filter(
    (item) => item.statusKind === "late",
  ).length;
  const totalActions = timelineItems.length;
  const completionPercent =
    totalActions > 0 ? Math.round((completedCount / totalActions) * 100) : 0;

  const focusActions = useMemo(() => dayFocusActions(timelineItems, executions, programSessions, now), [timelineItems, executions, programSessions, now]);
  const actionsByTask = new Map<string, DayFocusAction>();
  for (const action of focusActions) if (!actionsByTask.has(action.task.id)) actionsByTask.set(action.task.id, action);
  const rowsByTask = useMemo(() => {
    const byTask = new Map<string, Execution[]>();
    for (const row of executions) {
      const existing = byTask.get(row.taskId);
      if (existing) existing.push(row);
      else byTask.set(row.taskId, [row]);
    }
    return byTask;
  }, [executions]);

  const balanceRemainingCount = Math.max(0, totalActions - completedCount);

  const periodSummaries = useMemo(() => {
    const definitions = [
      { key: "morning" as const, label: "Matin", icon: "sunny-outline" as const, from: 0, to: 12 },
      { key: "noon" as const, label: "Midi", icon: "sunny" as const, from: 12, to: 18 },
      { key: "evening" as const, label: "Soir", icon: "moon-outline" as const, from: 18, to: 24 },
    ];
    return definitions.map((definition) => {
      const items = timelineItems.filter((item) => {
        const hour = item.scheduleDate.getHours();
        return hour >= definition.from && hour < definition.to;
      });
      const done = items.filter((item) => item.statusKind === "done").length;
      return {
        ...definition,
        total: items.length,
        done,
        percent: items.length ? Math.round((done / items.length) * 100) : 0,
      };
    });
  }, [timelineItems]);

  const visibleTimelineItems =
    selectedPeriod === "all"
      ? timelineItems
      : timelineItems.filter((item) => {
          const hour = item.scheduleDate.getHours();
          const allDay = item.metaLabel.toLowerCase().includes("toute la journée");
          if (allDay) return true;
          if (selectedPeriod === "morning") return hour < 12;
          if (selectedPeriod === "noon") return hour >= 12 && hour < 18;
          return hour >= 18;
        });

  const topRingSize = Math.round(Math.min(80, Math.max(70, width * 0.19)));
  const topRingStroke = 5;
  const topRingRadius = topRingSize / 2 - topRingStroke / 2 - 2;
  const topRingValueSize = Math.round(topRingSize * 0.26);

  const dynamism = useMemo(() => {
    const dayMs = 86_400_000;
    const nowMs = now.getTime();
    const dayFraction = (now.getHours() + now.getMinutes() / 60) / 24;

    type Entry = {
      task: Task; due: Date; target: number; binary: boolean; realized: number;
      completed: boolean; score: number; onTime: boolean; state: "due" | "upcoming" | "excluded";
      reason?: string; executions: Execution[]; durationDays: number; elapsedDays: number;
      dailyTarget: number; globalExpected: number; dayExpected: number; dayRealized: number;
      globalRatio: number; dayRatio: number; avoid: boolean;
    };

    const entries: Entry[] = tasks.map((task) => {
      const target = Math.max(0, task.valueConfig.pointageTarget ?? task.targetValue ?? 0);
      const scheduled = getTaskScheduleDate(task, now, 0);
      const due = new Date(now);
      due.setHours(scheduled.getHours(), scheduled.getMinutes(), 0, 0);
      const taskExecutions = executions.filter((item) => item.taskId === task.id);
      const realized = taskExecutions.reduce((total, item) => total + getExecutionEffectiveValue(item), 0);
      const todayExecutions = taskExecutions.filter((item) => item.date === today);
      const dayRealized = todayExecutions.reduce((total, item) => total + getExecutionEffectiveValue(item), 0);
      const start = new Date(`${task.startDate}T00:00:00`);
      const durationDays = Math.max(1, task.valueConfig.durationDays ?? 1);
      const elapsedDays = Math.max(0, Math.min(durationDays, (nowMs - start.getTime()) / dayMs));
      const avoid = task.valueConfig.objectiveMode === "avoid";
      const dailyTarget = avoid || target <= 1 ? target : target / durationDays;
      const globalExpected = avoid
        ? target * elapsedDays
        : target * Math.min(1, elapsedDays / durationDays);
      const windowFraction = getTaskWindowFraction(task, now);
      const dayExpected = dailyTarget * (windowFraction ?? dayFraction);
      const globalRatio = avoid
        ? globalExpected > 0 ? Math.max(0, Math.min(1, 1 - realized / globalExpected)) : 1
        : globalExpected > 0 ? Math.min(1, Math.max(0, realized / globalExpected)) : 0;
      const dayRatio = avoid
        ? dayExpected > 0 ? Math.max(0, Math.min(1, 1 - dayRealized / dayExpected)) : 1
        : dayExpected > 0 ? Math.min(1, Math.max(0, dayRealized / dayExpected)) : 0;
      const completed = task.status === "completed" || (target > 0 && realized >= target);
      const binary = target <= 1;
      const completionTimes = taskExecutions.map((item) => item.createdAt ? new Date(item.createdAt).getTime() : null).filter((v): v is number => v !== null);
      const completedOnTime = completed && (completionTimes.length === 0 || completionTimes.some((time) => time <= due.getTime()));
      const score = binary ? (completedOnTime ? 1 : 0) : (completed ? (completedOnTime ? 1 : 0) : Math.min(1, realized / Math.max(1, target)));

      if (task.endDate < today) return { task, due, target, binary, realized, completed, score: 0, onTime: false, state: "excluded", reason: "Date de fin dépassée", executions: taskExecutions, durationDays, elapsedDays, dailyTarget, globalExpected, dayExpected, dayRealized, globalRatio: 0, dayRatio: 0, avoid };
      if (!isTaskPlannedOnDate(task, today)) return { task, due, target, binary, realized, completed, score: 0, onTime: false, state: "excluded", reason: "Non planifiée aujourd'hui", executions: taskExecutions, durationDays, elapsedDays, dailyTarget, globalExpected, dayExpected, dayRealized, globalRatio: 0, dayRatio: 0, avoid };
      if (!Number.isFinite(target) || target <= 0) return { task, due, target, binary, realized, completed, score: 0, onTime: false, state: "excluded", reason: "Aucun objectif numérique", executions: taskExecutions, durationDays, elapsedDays, dailyTarget, globalExpected, dayExpected, dayRealized, globalRatio: 0, dayRatio: 0, avoid };
      return { task, due, target, binary, realized, completed, score, onTime: completedOnTime, state: due.getTime() <= nowMs ? "due" : "upcoming", executions: taskExecutions, durationDays, elapsedDays, dailyTarget, globalExpected, dayExpected, dayRealized, globalRatio, dayRatio, avoid };
    });

    const eligible = entries.filter((entry) => entry.state !== "excluded");
    const dueEntries = entries.filter((entry) => entry.state === "due");
    const upcomingEntries = entries.filter((entry) => entry.state === "upcoming");
    const excludedEntries = entries.filter((entry) => entry.state === "excluded");
    const avg = (values: number[]) => values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
    const globalPercent = Math.round(avg(eligible.map((entry) => entry.globalRatio)) * 100);
    const expectedToday = eligible.filter((entry) => entry.dayExpected > 0);
    const dayPercent = expectedToday.length
      ? Math.round(avg(expectedToday.map((entry) => entry.dayRatio)) * 100)
      : null;
    const globalStatus = !eligible.length ? "Aucun objectif à comparer" :
      globalPercent >= 100
        ? eligible.some((entry) => entry.realized > entry.globalExpected)
          ? "En avance"
          : "À jour"
        : "En retard";

    const curve = Array.from({ length: 18 }, (_, index) => index + 6).map((hour) => {
      const at = new Date(now);
      at.setHours(hour, 0, 0, 0);
      const fraction = hour / 24;
      const values = eligible.flatMap((entry) => {
        const windowFraction = getTaskWindowFraction(entry.task, at);
        const expected = entry.avoid
          ? entry.target * (windowFraction ?? fraction)
          : entry.dailyTarget * (windowFraction ?? fraction);
        const realized = entry.executions.reduce((total, item) => {
          if (item.createdAt && new Date(item.createdAt).getTime() > at.getTime()) return total;
          if (item.date !== today) return total;
          return total + getExecutionEffectiveValue(item);
        }, 0);
        if (expected <= 0) return [];
        return entry.avoid
          ? Math.max(0, Math.min(1, 1 - realized / expected))
          : Math.min(1, Math.max(0, realized / expected));
      });
      return { hour, percent: values.length ? Math.round(avg(values) * 100) : null, count: values.length };
    });

    return {
      entries, eligible, dueEntries, upcomingEntries, excludedEntries, globalPercent, dayPercent,
      globalStatus,
      dueCount: eligible.length, onTimeCount: eligible.filter((entry) => entry.dayRatio >= 1).length,
      curve, curvePoints: curve.filter((point) => point.percent !== null).map((point) => ({ hour: point.hour, ratio: point.percent ?? 0 })),
      currentPoint: curve.find((point) => point.hour === now.getHours()) ?? curve[curve.length - 1],
      percent: globalPercent,
    };
  }, [executions, now, tasks, today]);

  const bannerHeight = scrollY.interpolate({
    inputRange: [0, 150],
    outputRange: [160, 56],
    extrapolate: "clamp",
  });
  const bannerCopyOpacity = scrollY.interpolate({
    inputRange: [0, 80],
    outputRange: [1, 0],
    extrapolate: "clamp",
  });
  const bannerCompactOpacity = scrollY.interpolate({
    inputRange: [55, 130],
    outputRange: [0, 1],
    extrapolate: "clamp",
  });
  const bannerRingScale = scrollY.interpolate({
    inputRange: [0, 150],
    outputRange: [1, 0.58],
    extrapolate: "clamp",
  });
  const bannerScrimOpacity = scrollY.interpolate({
    inputRange: [0, 150],
    outputRange: [0, 0.56],
    extrapolate: "clamp",
  });
  const ringOffset = ringProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [
      2 * Math.PI * topRingRadius,
      2 * Math.PI * topRingRadius -
        (Math.min(completionPercent, 100) / 100) * 2 * Math.PI * topRingRadius,
    ],
  });

  const openTodayReport = () => {
    setClosingOpen(false);
    router.push({
      pathname: "/reportDetail",
      params: { date: today },
    });
  };

  const openDayAction = (item: DayFocusAction) => {
    const { task, sessionId, plannedTime } = item;
    if (sessionId) {
      router.push({ pathname: '/ProgramSessionsScreen', params: { taskId: task.id, sessionId,
        ...((item.rank === 1 || item.rank === 2) ? { panel: 'start' } : {}) } });
      return;
    }
    if (task.trackingType === 'execution') {
      router.push({ pathname: '/TaskDetailParamScreen', params: { taskId: task.id, tab: 'graphs',
        ...(item.rank !== 3 ? { openExecution: '1', smartDate: today, plannedTime } : {}) } });
      return;
    }
    openTaskDetail(task, undefined, true);
  };

  const openTaskDetail = (task: Task, tab?: "graphs" | "history" | "notes" | "settings", openExecution?: boolean) => {
    if (openExecution) {
      router.push(executionRoute(task, { openExecution: true }) as never);
      return;
    }
    if (task.trackingType === "rechute") {
      router.push({ pathname: "/RechuteScreen", params: { taskId: task.id } });
      return;
    }
    if (task.trackingType === "valeur_simple") {
      router.push({ pathname: "/ValeurSimpleScreen", params: { taskId: task.id } });
      return;
    }
    if (task.trackingType === "combination" && task.combinationId) {
      router.push({ pathname: "/CombinationDetailScreen", params: { combinationId: task.combinationId } });
      return;
    }
    router.push({
      pathname: "/TaskDetailParamScreen",
      params: {
        taskId: task.id,
        ...(tab ? { tab } : {}),
        ...(openExecution ? { openExecution: "1" } : {}),
      },
    });
  };

  const buildExecutionNodes = (taskId: string): MetricNode[] =>
    executions
      .filter((execution) => execution.taskId === taskId)
      .slice()
      .sort((left, right) =>
        `${right.date}${right.createdAt ?? ""}`.localeCompare(
          `${left.date}${left.createdAt ?? ""}`,
        ),
      )
      .slice(0, 30)
      .map((execution) => ({
        id: execution.id,
        label: formatHumanDate(execution.date),
        hint: execution.createdAt
          ? formatScheduleTime(new Date(execution.createdAt))
          : execution.note ?? "Exécution",
        value: formatCompactCount(getExecutionEffectiveValue(execution)),
        target: {
          type: "report" as const,
          taskId,
          executionId: execution.id,
        },
      }));

  const buildLingNode = (item: (typeof timelineItems)[number]): MetricNode => ({
    id: item.task.id,
    label: item.title,
    value: `${formatCompactCount(item.totalDone)}/${formatCompactCount(item.dailyTarget)}`,
    hint: item.metaLabel,
    formula: "Valeur du jour = exécutions du jour / cible journalière.",
    source: `${buildExecutionNodes(item.task.id).length} exécution(s) enregistrée(s).`,
    children: buildExecutionNodes(item.task.id),
    target: { type: "ling", taskId: item.task.id },
  });

  const openStatusMetric = (kind: (typeof timelineItems)[number]["statusKind"]) => {
    const labels = {
      done: "Réalisées",
      progress: "En cours",
      upcoming: "À venir",
      late: "En retard",
    } as const;
    const items = timelineItems.filter((item) => item.statusKind === kind);
    setMetricRoot({
      id: `status-${kind}`,
      label: labels[kind],
      value: `${items.length}`,
      hint: "Lings de la journée",
      formula: "Nombre de Lings dans ce statut aujourd’hui.",
      period: formatHumanDate(today),
      children: items.map(buildLingNode),
    });
  };

  const openAllMetric = () => {
    setMetricRoot({
      id: "all-status",
      label: "Bilan du jour",
      value: `${completedCount}/${totalActions}`,
      hint: `${completionPercent}% d’objectifs réalisés`,
      formula: "Réalisées / total des Lings de la journée.",
      period: formatHumanDate(today),
      children: (["done", "progress", "upcoming", "late"] as const).map((kind) => {
        const labels = { done: "Réalisées", progress: "En cours", upcoming: "À venir", late: "En retard" };
        const items = timelineItems.filter((item) => item.statusKind === kind);
        return {
          id: `group-${kind}`,
          label: labels[kind],
          value: `${items.length}`,
          hint: items.length ? `${items.length} Ling(s)` : "Aucune Ling",
          children: items.map(buildLingNode),
        };
      }),
    });
  };

  const globalRhythmLabel = dynamism.eligible.length ? dynamism.globalPercent + "%" : "—";
  const dailyRhythmLabel = dynamism.dayPercent === null ? "—" : dynamism.dayPercent + "%";

  const openRhythmMetric = (scope: "global" | "day") => {
    setMetricRoot({
      id: `rhythm-${scope}`,
      label: scope === "global" ? "Rythme global" : "Rythme du jour",
      value: scope === "global" ? globalRhythmLabel : dailyRhythmLabel,
      hint: scope === "global" ? "Comparaison à l’objectif cumulé" : "Comparaison à l’attendu à cette heure",
      formula:
        scope === "global"
          ? "Moyenne des rythmes globaux des Lings planifiées aujourd’hui."
          : "Moyenne des rythmes du jour des Lings planifiées aujourd’hui.",
      period: formatHumanDate(today),
      children: dynamism.eligible.filter((entry) => scope === "global" || entry.dayExpected > 0).map((entry) => ({
        id: entry.task.id,
        label: entry.task.title,
        value: `${Math.round((scope === "global" ? entry.globalRatio : entry.dayRatio) * 100)}%`,
        hint:
          scope === "global"
            ? `Global ${formatCompactCount(entry.realized)}/${formatCompactCount(entry.globalExpected)}`
            : `Jour ${formatCompactCount(entry.dayRealized)}/${formatCompactCount(entry.dayExpected)}`,
        children: buildExecutionNodes(entry.task.id),
        target: { type: "ling", taskId: entry.task.id },
      })),
    });
  };

  const openLingMetric = (item: (typeof timelineItems)[number]) => {
    setMetricRoot(buildLingNode(item));
  };

  const handleMetricTarget = (target: MetricTarget) => {
    if (target.type === "ling") {
      const task = tasks.find((item) => item.id === target.taskId);
      if (task?.trackingType === "rechute") {
        router.push({ pathname: "/RechuteScreen", params: { taskId: target.taskId } });
        return;
      }
      if (task?.trackingType === "valeur_simple") {
        router.push({ pathname: "/ValeurSimpleScreen", params: { taskId: target.taskId } });
        return;
      }
      if (task?.trackingType === "combination" && task.combinationId) {
        router.push({ pathname: "/CombinationDetailScreen", params: { combinationId: task.combinationId } });
        return;
      }
      router.push({
        pathname: "/TaskDetailParamScreen",
        params: { taskId: target.taskId },
      });
      return;
    }
    router.push({
      pathname: "/reportDetail",
      params: { taskId: target.taskId, executionId: target.executionId },
    });
  };

  const renderDashboard = () => {
    if (!tasks.length) {
      return (
        <View style={styles.emptyStateWrap}>
          <EmptyState title="Rien de prévu aujourd’hui" description="Retrouvez vos suivis ou créez une Ling pour commencer." />
          <FocusButton primary label="Créer une Ling" onPress={() => router.push('/NouvelleLing' as never)} />
          <FocusButton label="Voir mes Ling" onPress={() => router.push('/(tabs)/mesling')} />
          <FocusButton label="Voir les bilans" onPress={openTodayReport} />
        </View>
      );
    }

    if (displayLevel === 'simple') {
      const byId = new Map(timelineItems.map((item) => [item.task.id, item]));
      return (
        <>
          <SimpleDay
            items={timelineItems.map((item) => ({ id: item.task.id, title: item.title, timeLabel: item.timeLabel, kind: item.statusKind as 'done' | 'late' | 'progress' | 'upcoming', accent: lingAccent(item.task) }))}
            onOpen={(id) => { const item = byId.get(id); if (item) openLingMetric(item); }}
            onToggle={(id) => { const item = byId.get(id); if (item) openTaskDetail(item.task, undefined, true); }}
          />
        </>
      );
    }

    const toneOf = (kind: string): PillTone => kind === 'done' ? 'ok' : kind === 'late' ? 'late' : kind === 'progress' ? 'run' : 'up';
        const listItems = visibleTimelineItems;
    const fmt = (value: number) => (Number.isInteger(value) ? String(value) : String(Math.round(value * 10) / 10).replace('.', ','));
    const rhythm = (realized: number, expected: number, avoid: boolean): RhythmInfo => {
      if (!(expected > 0)) return { value: `${fmt(realized)}/–`, gap: 'Pas encore attendu', tone: 'none' };
      const diff = realized - expected;
      const ok = avoid ? diff <= 0.0001 : diff >= -0.0001;
      const gap = avoid ? (diff > 0 ? `Dépassement ${fmt(diff)}` : `Marge ${fmt(-diff)}`) : (diff < 0 ? `Retard ${fmt(-diff)}` : diff > 0 ? `Avance ${fmt(diff)}` : 'À jour');
      return { value: `${fmt(realized)}/${fmt(expected)}`, gap, tone: ok ? 'ok' : 'late' };
    };
    return (
      <>
        {showsWidgets ? (
          <>
            <WidgetRow style={{ alignItems: 'stretch' }}>
              {[{ key: 'all', label: 'Global', percent: completionPercent, color: activePalette.primary },
                ...periodSummaries.filter((period) => period.total > 0).slice(0, 2).map((period) => ({
                  key: period.key, label: period.label, percent: period.percent,
                  color: period.percent >= 80 ? activePalette.success : period.percent >= 40 ? activePalette.warning : activePalette.danger,
                }))].map((item) => (
                <WidgetCard key={item.key} style={{ alignItems: 'center' }} label={`${item.label} : ${item.percent} %`}
                  onPress={() => setSelectedPeriod(item.key === 'all' ? 'all' : (item.key as 'morning' | 'noon' | 'evening'))}>
                  <WidgetRing value={item.percent} size={64} stroke={7} color={item.color} />
                  <WidgetLabel>{item.label}</WidgetLabel>
                </WidgetCard>
              ))}
            </WidgetRow>
            {(() => {
              const current = timelineItems.find((item) => item.statusKind === 'progress')
                ?? timelineItems.find((item) => item.statusKind === 'late')
                ?? timelineItems.find((item) => item.statusKind === 'upcoming');
              if (!current) return null;
              return (
                <WidgetCard style={{ borderColor: activePalette.primary, borderWidth: 1 }} label="Action du moment">
                  <WidgetLabel>{current.statusKind === 'late' ? 'À RATTRAPER' : current.statusKind === 'progress' ? 'EN COURS' : 'PROCHAINE ACTION'}</WidgetLabel>
                  <Text numberOfLines={1} style={{ color: activePalette.text, fontSize: 16, fontWeight: '800', marginTop: 2 }}>{current.title}</Text>
                  <WidgetHint>{`${current.timeLabel} · ${formatCompactCount(current.totalDone)} / ${formatCompactCount(current.dailyTarget)}`}</WidgetHint>
                  <WidgetAction icon="play" label={current.statusKind === 'progress' ? 'Continuer' : 'Lancer'} onPress={() => openTaskDetail(current.task, undefined, true)} />
                </WidgetCard>
              );
            })()}
          </>
        ) : null}
        {showsWidgets ? null : <DayCompactHeader
          dateLabel={formatHumanDate(today)}
          done={completedCount}
          total={totalActions}
          percent={completionPercent}
          counts={{ done: completedCount, progress: inProgressCount, upcoming: upcomingCount, late: overdueCount }}
          periods={periodSummaries}
          selected={selectedPeriod}
          onSelect={(next) => {
            LayoutAnimation.configureNext({ duration: 200, update: { type: LayoutAnimation.Types.easeInEaseOut } });
            setSelectedPeriod(next);
          }}
          onCounter={openStatusMetric}
          onPress={openTodayReport}
        />}
        {yesterdayDraft ? <FocusButton label="Reprendre le bilan d’hier" onPress={() =>
          router.push({ pathname: '/reportDetail', params: { date: yesterday } })} /> : null}

        <View style={styles.listHeader}>
          <Text accessibilityRole="header" style={styles.listTitle}>Actions de la journée ({visibleTimelineItems.length})</Text>
          <View style={styles.viewToggle}>
            {(['list', 'cards'] as const).map((mode) => (
              <Pressable key={mode} accessibilityRole="button" accessibilityLabel={mode === 'list' ? 'Liste' : 'Cartes'} accessibilityState={{ selected: viewMode === mode }}
                onPress={() => setViewMode(mode)} style={[styles.viewBtn, viewMode === mode && styles.viewBtnOn]}>
                <Ionicons name={mode === 'list' ? 'list-outline' : 'grid-outline'} size={16} color={viewMode === mode ? activePalette.primaryText : activePalette.textMuted} />
              </Pressable>
            ))}
          </View>
        </View>
        {listItems.map((item) => {
          const action = actionsByTask.get(item.task.id);
          const r = rhythm(item.totalDone, item.dayExpected, item.avoid);
          const diffMin = Math.round((item.scheduleDate.getTime() - now.getTime()) / 60000);
          const span = (min: number) => (min < 60 ? `${Math.max(1, min)} min` : min < 2880 ? `${Math.round(min / 60)} h` : `${Math.round(min / 1440)} j`);
          const status = item.statusKind === 'done' ? 'Réalisé'
            : item.statusKind === 'progress' ? 'En cours'
            : item.statusKind === 'late' ? `Retard ${span(Math.abs(diffMin))}`
            : diffMin < 60 ? `dans ${span(diffMin)}` : item.timeLabel;
          const data: DayActionData = {
            icon: getTrackingIconName(item.task.trackingType),
            title: item.title,
            timeLabel: item.timeLabel,
            percent: item.progressPercent,
            expectedPercent: item.dayFractionNow * 100,
            progressLabel: `${fmt(item.totalDone)}/${fmt(item.dailyTarget)}`,
            rhythm: `rythme ${r.value}`,
            rhythmTone: r.tone,
            status,
            tone: toneOf(item.statusKind),
            tint: lingAccent(item.task),
            accent: item.statusKind === 'late' ? palette.red : item.statusKind === 'done' ? palette.green : item.statusKind === 'progress' ? palette.greenStrong : activePalette.border,
          };
          return (
            <DayActionRow
              key={item.task.id}
              data={data}
              layout={viewMode === 'list' ? 'row' : 'card'}
              onPress={() => openLingMetric(item)}
              onDone={() => openTaskDetail(item.task, undefined, true)}
              onLaunch={() => (action ? openDayAction(action) : openTaskDetail(item.task, undefined, true))}
              onMore={() => setMoreTask(item.task)}
            />
          );
        })}
        {!listItems.length ? <Text style={styles.focusMeta}>Aucune action dans cette plage.</Text> : null}

        <DayBalanceCard completed={completedCount} total={totalActions} percent={completionPercent} onPress={openTodayReport} />

        <View style={styles.rhythmCard}>
          <Pressable onPress={() => openRhythmMetric("global")} style={styles.rhythmHeader}>
            <View>
              <Text style={styles.rhythmTitle}>Rythme global</Text>
              <Text style={styles.rhythmSubtitle}>
                à {String(now.getHours()).padStart(2, "0")}h
              </Text>
            </View>
            <View style={styles.rhythmHeaderRight}>
              <Text style={styles.rhythmValue}>{globalRhythmLabel}</Text>
              <Text
                style={[
                  styles.rhythmStatus,
                  { color: dynamism.globalStatus === "En retard" ? palette.red : palette.green },
                ]}
              >
                {dynamism.globalStatus}
              </Text>
            </View>
          </Pressable>
          <View style={styles.rhythmDivider} />

          <Pressable onPress={() => openRhythmMetric("day")} style={styles.rhythmDayRow}>
            <View>
              <Text style={styles.rhythmDayLabel}>Rythme du jour</Text>
              <Text style={styles.rhythmDayMeta}>
                {dynamism.dayPercent === null ? "Aucun objectif attendu à cette heure" : "Par rapport à l’attendu à cette heure"}
              </Text>
            </View>
            <Text style={styles.rhythmDayValue}>{dailyRhythmLabel}</Text>
          </Pressable>

          {dynamism.curvePoints.length > 0 ? (
            <Svg width="100%" height={78} viewBox="0 0 300 78">
              <Path
                d={buildRhythmPath(dynamism.curvePoints, 300, 68)}
                fill="none"
                stroke={palette.green}
                strokeWidth={2.5}
                strokeLinecap="round"
              />
              {dynamism.currentPoint?.percent !== null &&
              dynamism.currentPoint?.percent !== undefined ? (
                <Circle
                  cx={Math.max(4, Math.min(296, 4 + ((Math.min(now.getHours(), 22) - 6) / 17) * 292))}
                  cy={68 - (Math.min(dynamism.currentPoint.percent, 100) / 100) * 56}
                  r={4}
                  fill={palette.green}
                />
              ) : null}
            </Svg>
          ) : null}
          <View style={styles.rhythmAxis}>
            {["06h", "09h", "12h", "15h", "18h", "21h"].map((label) => (
              <Text key={label} style={styles.rhythmAxisLabel}>{label}</Text>
            ))}
          </View>
          <View style={styles.rhythmFooter}>
            <Text style={styles.rhythmFooterText}>
              {dynamism.eligible.length} Lings concernées
            </Text>
            <Pressable onPress={() => setDynamismOpen(true)}>
              <Text style={styles.rhythmLink}>Voir le calcul ›</Text>
            </Pressable>
          </View>
        </View>

      </>
    );
  };

  return (
    <SafeAreaView edges={["top", "left", "right", "bottom"]} style={styles.safeArea}>
      <View style={styles.background}>

        <View style={styles.compactHeader}>
          <Logo variant="side" scale={0.36} tagline={false} tone={activePalette.scheme === "light" ? "ink" : "gold"} />
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <PinButton title="Ma journée" />
            <ProfileAvatar />
            <Press accessibilityLabel="Calendrier" onPress={() => router.push('/LingCalendarScreen' as never)} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
              <Ionicons name="calendar-outline" size={22} color={activePalette.text} />
            </Press>
            <Press accessibilityLabel="Options" onPress={() => setOptionsOpen(true)} feedback="select" style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
              <Ionicons name="ellipsis-horizontal" size={22} color={activePalette.text} />
            </Press>
          </View>
        </View>
        <OptionsSheet visible={optionsOpen} onClose={() => setOptionsOpen(false)} title="Ma journée">
          <OptionLink icon="construct-outline" label="Mes outils" hint="Compteurs, chronomètres, listes" onPress={() => { setOptionsOpen(false); router.push('/QuickToolsScreen' as never); }} />
          <OptionLink icon="calendar-outline" label="Calendrier" onPress={() => { setOptionsOpen(false); router.push('/LingCalendarScreen' as never); }} />
          <OptionLink icon="document-text-outline" label="Bilan du jour" hint="Rapport provisoire de la journée" onPress={() => { setOptionsOpen(false); openTodayReport(); }} />
        </OptionsSheet>

        <Animated.ScrollView
          bounces={false}
          overScrollMode="never"
          style={{ flex: 1 }}
          automaticallyAdjustKeyboardInsets
          onScroll={Animated.event(
            [{ nativeEvent: { contentOffset: { y: scrollY } } }],
            { useNativeDriver: false },
          )}
          scrollEventThrottle={16}
          contentContainerStyle={[
            styles.content,
            {
              paddingBottom: insets.bottom + 140,
              paddingTop: width >= 700 ? 18 : 4,
            },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {error ? (
            <ErrorState
              title="Impossible de charger les lings"
              description={error}
            />
          ) : loading ? (
            <LoadingState label="Chargement de la journée..." />
          ) : (
            <>
              {unclosed&&!closingOpen?(
                <View accessibilityRole="alert" style={{flexDirection:'row',alignItems:'center',gap:10,backgroundColor:strictClosure?activePalette.dangerContainer:activePalette.primaryContainer,borderRadius:14,borderWidth:1,borderColor:strictClosure?activePalette.danger:activePalette.border,padding:12,marginBottom:12}}>
                  <View style={{flex:1}}>
                    <Text style={{color:strictClosure?activePalette.danger:activePalette.primary,fontSize:12.5,fontWeight:'800'}}>{closingScore.date<today?'Hier n’est pas clôturé':'Journée à clôturer'}</Text>
                    <Text style={{color:activePalette.text,fontSize:14,fontWeight:'800'}}>{(()=>{const n=closingScore.entries.filter((entry)=>entry.status!=='done').length;return n?`Il reste ${n} engagement${n>1?'s':''} non tenu${n>1?'s':''}`:'Tout est fait : validez la journée';})()}</Text>
                  </View>
                  <Press accessibilityRole="button" accessibilityLabel="Clôturer la journée" onPress={()=>router.push({pathname:'/reportDetail',params:{date:closingScore.date}})}
                    style={{backgroundColor:strictClosure?activePalette.danger:activePalette.primary,borderRadius:999,paddingHorizontal:14,paddingVertical:9}}>
                    <Text style={{color:strictClosure?'#fff':activePalette.primaryText,fontWeight:'800',fontSize:13}}>Clôturer</Text>
                  </Press>
                </View>
              ):null}
              {renderDashboard()}
            </>
          )}
        </Animated.ScrollView>
      </View>

      <QuickAddFab onTools={() => router.push('/QuickToolsScreen' as never)}>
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
      </QuickAddFab>
      <OptionsSheet visible={moreTask !== null} onClose={() => setMoreTask(null)} title={moreTask?.title ?? 'Actions'}>
        <OptionLink icon="checkmark-circle-outline" label="Déclarer une réalisation" onPress={() => { const t = moreTask; setMoreTask(null); if (t) openTaskDetail(t, undefined, true); }} />
        <OptionLink icon="eye-outline" label="Consulter" onPress={() => { const t = moreTask; setMoreTask(null); if (t) openTaskDetail(t); }} />
        <OptionLink icon="document-text-outline" label="Rapports" onPress={() => { const t = moreTask; setMoreTask(null); if (t) router.push({ pathname: '/LingReportsScreen', params: { taskId: t.id } } as never); }} />
        <OptionLink icon="create-outline" label="Modifier" onPress={() => { const t = moreTask; setMoreTask(null); if (t) router.push({ pathname: '/LingWizardScreen', params: { taskId: t.id } } as never); }} />
        <OptionLink icon="pause-circle-outline" label={moreTask?.engagementState === 'suspended' ? 'Reprendre' : 'Suspendre'} onPress={async () => { const t = moreTask; setMoreTask(null); if (t) await updateTaskEngagement(t.id, { engagementState: t.engagementState === 'suspended' ? 'active' : 'suspended' }).catch(() => undefined); }} />
        <OptionLink icon="pricetag-outline" label="Changer de catégorie" onPress={() => { setMoreTask(null); router.push('/(tabs)/mesling' as never); }} />
        <OptionLink icon="archive-outline" label="Archiver" onPress={async () => { const t = moreTask; setMoreTask(null); if (t) await updateTaskFields(t.id, { archived: true }).catch(() => undefined); }} />
        <OptionLink icon="albums-outline" label="Consulter les archives" onPress={() => { setMoreTask(null); router.push({ pathname: '/(tabs)/mesling', params: { filter: 'archived' } } as never); }} />
      </OptionsSheet>

      <MetricSheet
        visible={metricRoot !== null}
        root={metricRoot}
        onClose={() => setMetricRoot(null)}
        onOpenTarget={handleMetricTarget}
      />

      <Modal
        visible={dynamismOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setDynamismOpen(false)}
      >
        <View style={styles.sheetOverlay}>
          <Pressable
            style={styles.sheetBackdrop}
            onPress={() => setDynamismOpen(false)}
          />
          <View style={styles.sheet}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Calcul du dynamisme</Text>
              <Pressable onPress={() => setDynamismOpen(false)}>
                <Ionicons name="close" size={20} color={palette.subtle} />
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 560 }} showsVerticalScrollIndicator={false}>
              <Text style={styles.sheetHero}>
                {globalRhythmLabel}
              </Text>
              <Text style={styles.sheetSub}>
                {dynamism.globalStatus}
              </Text>
              <View style={styles.sheetDayBlock}>
                <View>
                  <Text style={styles.sheetRowLabel}>Rythme du jour</Text>
                  <Text style={styles.sheetRowMeta}>
                    {dynamism.dayPercent === null ? "Aucun objectif attendu à cette heure" : "Par rapport à l’attendu à cette heure"}
                  </Text>
                </View>
                <Text style={styles.sheetDayValue}>{dailyRhythmLabel}</Text>
              </View>

              <Text style={styles.sheetSection}>Détail par Ling</Text>
              {dynamism.eligible.map((entry) => (
                <View key={entry.task.id} style={styles.sheetRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.sheetRowLabel} numberOfLines={1}>
                      {entry.task.title}
                    </Text>
                    <Text style={styles.sheetRowMeta}>
                      Global {Math.round(entry.globalRatio * 100)}% · Jour {Math.round(entry.dayRatio * 100)}%
                    </Text>
                  </View>
                  <Text style={styles.sheetRowValue}>
                    {Math.round(entry.realized)} / {Math.round(entry.globalExpected)}
                  </Text>
                </View>
              ))}

              {dynamism.excludedEntries.length > 0 ? (
                <>
                  <Text style={styles.sheetSection}>Exclues du calcul</Text>
                  {dynamism.excludedEntries.map((entry) => (
                    <View key={entry.task.id} style={styles.sheetRow}>
                      <Text style={styles.sheetRowLabel} numberOfLines={1}>
                        {entry.task.title}
                      </Text>
                      <Text style={styles.sheetRowMeta}>{entry.reason}</Text>
                    </View>
                  ))}
                </>
              ) : null}

              <Text style={styles.sheetNote}>
                Le rythme global compare le cumul depuis le début à la cible totale.
                Le rythme du jour compare le réalisé aujourd’hui à la cible journalière.
                Chaque Ling est plafonnée à 100 %.
              </Text>
            </ScrollView>
          </View>
        </View>
      </Modal>
      <FocusDetails compact closeLabel={!strictClosure?'Plus tard':snooze.count<SNOOZE_MAX?`Me le rappeler dans ${SNOOZE_MINUTES} min · ${SNOOZE_MAX-snooze.count} restant${SNOOZE_MAX-snooze.count>1?'s':''}`:'Fermer'}
        visible={closingOpen&&isFocused} title={strictClosure&&closingScore.date<today?'Hier n’est pas clôturé':'Votre bilan du soir'}
        onClose={()=>{
          if(!strictClosure){setClosingOpen(false);return;}
          if(snooze.count<SNOOZE_MAX){bumpSnooze(closingScore.date,Date.now());setClosureTick((t)=>t+1);setClosingOpen(false);}
        }}>
        <View style={styles.scoreHero}>
          <Text style={{color:palette.subtle,fontSize:14}}>{formatHumanDate(closingScore.date)}</Text>
          <Text style={styles.scoreValue}>{closingScore.entries.filter((entry)=>entry.status==='done').length} / {closingScore.entries.length}</Text>
          <Text style={{color:palette.subtle,fontSize:14}}>Engagements dont l’objectif du jour est atteint</Text>
        </View>
        <FocusButton primary label={strictClosure?'Clôturer maintenant':'Vérifier et clôturer'} onPress={()=>{
          setClosingOpen(false);router.push({pathname:'/reportDetail',params:{date:closingScore.date}});
        }} />
        {strictClosure?(excuseMode?(
          <>
            <TextInput accessibilityLabel="Motif" value={excuseNote} onChangeText={setExcuseNote} placeholder="Pourquoi n’avez-vous pas pu ?" placeholderTextColor={palette.subtle} multiline
              style={{borderWidth:1,borderColor:palette.cardBorder,borderRadius:12,padding:10,minHeight:64,color:palette.text,backgroundColor:palette.card}} />
            <FocusButton label="Enregistrer le motif" onPress={()=>{
              const end=new Date();end.setHours(23,59,59,999);
              excuseDay(closingScore.date,end.getTime());
              saveClosureExcuse(closingScore.date,excuseNote).catch(()=>undefined);
              setExcuseMode(false);setExcuseNote('');setClosureTick((t)=>t+1);setClosingOpen(false);
            }} />
          </>
        ):(
          <Press accessibilityRole="button" onPress={()=>setExcuseMode(true)} style={{alignItems:'center',paddingVertical:4}}>
            <Text style={{color:palette.subtle,fontSize:13,fontWeight:'700'}}>Je n’ai pas pu · ajouter un motif</Text>
          </Press>
        )):null}
      </FocusDetails>
    </SafeAreaView>
  );
}

function StatItem({
  accent,
  icon,
  label,
  value,
  onPress,
}: {
  accent: string;
  icon: ComponentProps<typeof Ionicons>["name"];
  label: string;
  value: number;
  onPress?: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={styles.statItem}>
      <Text style={styles.statValue}>{value}</Text>
      <View style={styles.statLabelRow}>
        <View style={[styles.statDot, { backgroundColor: accent }]} />
        <Text style={styles.statLabel} numberOfLines={1}>
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

function buildTimelineSubtitle(task: Task) {
  const description = task.description?.trim();
  if (description) {
    return description;
  }

  const normalizedTitle = stripAccents(task.title);
  if (normalizedTitle.includes("medit")) return "Habitude quotidienne";
  if (normalizedTitle.includes("email") || normalizedTitle.includes("mail"))
    return "Suivi des messages";
  if (normalizedTitle.includes("rapport")) return "Rapport journalier";
  if (normalizedTitle.includes("sport")) return "Habitude sportive";
  if (normalizedTitle.includes("eau")) return "Rappel d'hydratation";
  if (normalizedTitle.includes("fournisseur") || normalizedTitle.includes("appel"))
    return "Action prioritaire";
  return "Aujourd'hui";
}

function getTimelineIcon(task: Task) {
  const normalized = stripAccents(task.title);
  if (normalized.includes("medit")) return "leaf-outline";
  if (normalized.includes("email") || normalized.includes("mail")) return "mail-outline";
  if (normalized.includes("rapport")) return "document-text-outline";
  if (normalized.includes("sport")) return "fitness-outline";
  if (normalized.includes("eau")) return "water-outline";
  if (normalized.includes("appel") || normalized.includes("fournisseur"))
    return "call-outline";
  if (normalized.includes("lire")) return "book-outline";
  return "ellipse-outline";
}

function getTimelineAccent(task: Task, statusKind: TimelineStatusKind) {
  const normalized = stripAccents(task.title);
  if (statusKind === "done") return palette.green;
  if (statusKind === "progress") return palette.greenStrong;
  if (statusKind === "late") return palette.red;
  if (normalized.includes("rapport")) return palette.teal;
  if (normalized.includes("sport")) return palette.amber;
  return palette.blue;
}

function getTimelineIconBackground(statusKind: TimelineStatusKind) {
  if (statusKind === "done") return "rgba(57, 211, 83, 0.12)";
  if (statusKind === "progress") return "rgba(34, 197, 94, 0.16)";
  if (statusKind === "late") return "rgba(255, 77, 77, 0.14)";
  return "rgba(67, 107, 180, 0.15)";
}

function getTimelineIconColor(statusKind: TimelineStatusKind) {
  if (statusKind === "done") return palette.green;
  if (statusKind === "progress") return palette.greenStrong;
  if (statusKind === "late") return palette.red;
  return palette.text;
}

function getTimelineStatusColor(statusKind: TimelineStatusKind) {
  if (statusKind === "done") return palette.green;
  if (statusKind === "progress") return palette.greenStrong;
  if (statusKind === "late") return palette.red;
  return palette.amber;
}

function getTimelineStatusIcon(statusKind: TimelineStatusKind) {
  if (statusKind === "done") return "checkmark-circle";
  if (statusKind === "progress") return "play-circle";
  if (statusKind === "late") return "alert-circle";
  return "time-outline";
}

function formatScheduleTime(date: Date) {
  return formatTimeLabel(dateToTimeValue(date)).replace(":", "H");
}

const styles = StyleSheet.create({
  latePill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 10, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: 'rgba(194,59,78,0.10)' },
  latePillText: { color: '#C23B4E', fontSize: 12, fontWeight: '700' },
  viewToggle: { flexDirection: 'row', gap: 4 },
  viewBtn: { width: 34, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: activePalette.surfaceSecondary },
  viewBtnOn: { backgroundColor: activePalette.primary },
  listHeader: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 },
  listTitle: { color: palette.text, fontSize: 20, fontWeight: '800', letterSpacing: -0.4 },
  safeArea: {
    backgroundColor: palette.background,
    flex: 1,
  },
  background: {
    flex: 1,
    backgroundColor: palette.background,
  },
  backgroundImage: {
    opacity: 0.22,
  },
  backgroundOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(5, 10, 8, 0.92)",
  },
  backgroundGlow: {
    backgroundColor: "rgba(26, 125, 78, 0.08)",
    borderRadius: 999,
    height: 220,
    position: "absolute",
    right: -40,
    top: 54,
    width: 220,
  },
  content: {
    gap: 8,
    paddingHorizontal: 12,
  },
  emptyStateWrap: {
    paddingTop: 24,
  },
  banner: {
    backgroundColor: activePalette.primaryContainer,
    borderRadius: 22,
    overflow: "hidden",
    position: "relative",
  },
  bannerImage: {
    ...StyleSheet.absoluteFillObject,
  },
  bannerPlaceholder: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 80,
  },
  bannerPlaceholderText: {
    color: "rgba(242,247,244,0.70)",
    fontSize: 12,
    textAlign: "center",
  },
  bannerCompact: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
    left: 14,
    position: "absolute",
    right: 14,
    top: 14,
  },
  bannerCompactDot: {
    backgroundColor: palette.green,
    borderRadius: 999,
    height: 8,
    width: 8,
  },
  bannerCompactText: {
    color: activePalette.onAccent,
    fontSize: 14,
    fontWeight: "800",
  },
  bannerCompactTrack: {
    backgroundColor: activePalette.surfaceSecondary,
    borderRadius: 99,
    flex: 1,
    height: 4,
    overflow: "hidden",
  },
  bannerCompactFill: {
    backgroundColor: palette.green,
    borderRadius: 99,
    height: "100%",
  },
  bannerScrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(3, 10, 7, 0.42)",
  },
  bannerTopRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    left: 10,
    position: "absolute",
    right: 10,
    top: 10,
  },
  bannerTopActions: {
    flexDirection: "row",
    gap: 6,
  },
  bannerIconButton: {
    alignItems: "center",
    backgroundColor: "rgba(3, 10, 7, 0.42)",
    borderRadius: 999,
    height: 36,
    justifyContent: "center",
    width: 36,
  },
  bannerCopy: {
    bottom: 14,
    left: 16,
    position: "absolute",
    right: 100,
  },
  bannerBrand: {
    color: activePalette.primary,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 2,
    marginBottom: 3,
  },
  bannerGreeting: {
    color: activePalette.onAccent,
    fontSize: 26,
    fontWeight: "800",
    letterSpacing: -0.6,
    lineHeight: 30,
  },
  bannerSubtitle: {
    color: activePalette.surfaceSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  bannerButtons: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
    marginTop: 10,
  },
  bannerChange: {
    alignItems: "center",
    backgroundColor: "rgba(3, 10, 7, 0.48)",
    borderColor: activePalette.border,
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  bannerChangeText: {
    color: activePalette.onAccent,
    fontSize: 12,
    fontWeight: "600",
  },
  bannerRemove: {
    alignItems: "center",
    backgroundColor: "rgba(3, 10, 7, 0.48)",
    borderRadius: 999,
    height: 34,
    justifyContent: "center",
    width: 34,
  },
  bannerRing: {
    alignItems: "center",
    justifyContent: "center",
    position: "absolute",
    right: 16,
    top: 46,
  },
  bannerRingCopy: {
    alignItems: "center",
    justifyContent: "center",
    position: "absolute",
  },
  bannerRingValue: {
    color: activePalette.onAccent,
    fontSize: 23,
    fontWeight: "800",
  },
  bannerRingLabel: {
    color: activePalette.surfaceSecondary,
    fontSize: 12,
    marginTop: 1,
  },
  compactHeader: {
    alignItems: "center",
    backgroundColor: palette.background,
    borderBottomColor: activePalette.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    justifyContent: "space-between",
    minHeight: 54,
    paddingHorizontal: 16,
  },
  compactTrack: {
    backgroundColor: activePalette.surfaceSecondary,
    bottom: 0,
    height: 2,
    left: 0,
    position: "absolute",
    right: 0,
  },
  compactFill: {
    backgroundColor: palette.green,
    height: "100%",
  },
  dayHeadingAction: { minHeight: 44, justifyContent: 'center', paddingLeft: 12 },
  dayHeadingTitle: {
    color: palette.text,
    fontSize: 22,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  dayHeadingLink: {
    color: palette.green,
    fontSize: 13,
    fontWeight: "600",
  },
  rhythmEmpty: {
    alignItems: "center",
    height: 92,
    justifyContent: "center",
  },
  rhythmEmptyText: {
    color: palette.subtle,
    fontSize: 12,
    textAlign: "center",
  },
  rhythmLink: {
    color: palette.green,
    fontSize: 12,
    fontWeight: "700",
  },
  sheetOverlay: {
    flex: 1,
    justifyContent: "flex-end",
  },
  sheetBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.6)",
  },
  sheet: {
    backgroundColor: palette.card,
    borderColor: palette.cardBorder,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderTopWidth: 1,
    padding: 16,
    paddingBottom: 28,
  },
  sheetHandle: {
    alignSelf: "center",
    backgroundColor: palette.subtle2,
    borderRadius: 99,
    height: 4,
    marginBottom: 10,
    width: 38,
  },
  sheetHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  sheetTitle: {
    color: palette.text,
    fontSize: 18,
    fontWeight: "800",
  },
  sheetDayBlock: {
    alignItems: "center",
    borderBottomColor: palette.cardBorder,
    borderBottomWidth: 1,
    borderTopColor: palette.cardBorder,
    borderTopWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 10,
    paddingVertical: 10,
  },
  sheetDayValue: {
    color: palette.green,
    fontSize: 22,
    fontWeight: "800",
  },
  sheetHero: {
    color: palette.text,
    fontSize: 46,
    fontWeight: "800",
    letterSpacing: -1.5,
    marginTop: 10,
  },
  sheetSub: {
    color: palette.subtle,
    fontSize: 12,
    marginBottom: 14,
  },
  sheetSection: {
    color: palette.text,
    fontSize: 13,
    fontWeight: "700",
    marginBottom: 2,
    marginTop: 16,
  },
  sheetRow: {
    alignItems: "center",
    borderBottomColor: palette.cardBorder,
    borderBottomWidth: 1,
    flexDirection: "row",
    gap: 8,
    minHeight: 50,
  },
  sheetRowLabel: {
    color: palette.text,
    flex: 1,
    fontSize: 14,
    fontWeight: "500",
  },
  sheetRowMeta: {
    color: palette.subtle,
    fontSize: 12,
    marginTop: 2,
  },
  sheetRowRight: {
    alignItems: "flex-end",
    flexDirection: "row",
    gap: 8,
  },
  sheetRowValue: {
    color: palette.text,
    fontSize: 13,
    fontWeight: "700",
  },
  sheetRowScore: {
    color: palette.green,
    fontSize: 13,
    fontWeight: "700",
  },
  sheetNote: {
    color: palette.subtle,
    fontSize: 12,
    lineHeight: 16,
    marginTop: 16,
  },
  rhythmHeaderRight: {
    alignItems: "flex-end",
  },
  rhythmStatus: {
    fontSize: 12,
    fontWeight: "700",
    marginTop: 2,
  },
  rhythmLine: {
    color: palette.subtle,
    fontSize: 12,
    marginTop: 2,
  },
  rhythmDivider: {
    backgroundColor: palette.cardBorder,
    height: 1,
    marginVertical: 8,
  },
  rhythmDayRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  rhythmDayLabel: {
    color: palette.text,
    fontSize: 12,
    fontWeight: "700",
  },
  rhythmDayMeta: {
    color: palette.subtle,
    fontSize: 12,
    marginTop: 1,
  },
  rhythmDayValue: {
    color: palette.green,
    fontSize: 18,
    fontWeight: "800",
  },
  allActionsLink: {
    alignItems: "flex-end",
    paddingVertical: 4,
  },
  allActionsText: {
    color: palette.green,
    fontSize: 12,
    fontWeight: "700",
  },
  rhythmCard: {
    backgroundColor: palette.card,
    borderColor: palette.cardBorder,
    borderRadius: 16,
    borderWidth: 1,
    marginTop: 6,
    padding: 10,
  },
  rhythmHeader: {
    alignItems: "flex-start",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  rhythmTitle: {
    color: palette.text,
    fontSize: 16,
    fontWeight: "700",
  },
  rhythmSubtitle: {
    color: palette.subtle,
    fontSize: 12,
    marginTop: 2,
  },
  rhythmValue: {
    color: palette.green,
    fontSize: 24,
    fontWeight: "800",
  },
  rhythmAxis: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 2,
  },
  rhythmAxisLabel: {
    color: palette.subtle2,
    fontSize: 12,
  },
  rhythmFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 8,
  },
  rhythmFooterText: {
    color: palette.subtle,
    fontSize: 12,
  },
  topBar: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 2,
  },
  topBarActions: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
  },
  topBarIconButton: {
    alignItems: "center",
    backgroundColor: "rgba(14, 20, 18, 0.92)",
    borderColor: "rgba(48, 62, 55, 0.72)",
    borderRadius: 999,
    borderWidth: 1,
    height: 44,
    justifyContent: "center",
    width: 44,
  },
  topBarTitle: {
    color: palette.text,
    flex: 1,
    fontSize: 17,
    fontWeight: "700",
    textAlign: "center",
  },
  notificationDot: {
    backgroundColor: activePalette.danger,
    borderColor: palette.background,
    borderRadius: 999,
    borderWidth: 1.5,
    height: 8,
    position: "absolute",
    right: 3,
    top: 3,
    width: 8,
  },
  greetingRow: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 12,
    justifyContent: "space-between",
  },
  greetingCopy: {
    flex: 1,
    gap: 3,
    paddingTop: 4,
  },
  greetingTitle: {
    color: palette.text,
    fontSize: 18,
    fontWeight: "800",
    lineHeight: 22,
  },
  greetingSubtitle: {
    color: palette.subtle,
    fontSize: 12,
    lineHeight: 16,
  },
  topRingWrap: {
    alignItems: "center",
    justifyContent: "center",
    width: 88,
  },
  topRingCopy: {
    alignItems: "center",
    justifyContent: "center",
    position: "absolute",
  },
  topRingValue: {
    color: palette.text,
    fontWeight: "900",
    lineHeight: 24,
  },
  topRingLabel: {
    color: palette.text,
    fontSize: 12,
    fontWeight: "600",
    opacity: 0.85,
  },
  periodBar: { flexDirection: "row", gap: 7, marginTop: 10 },
  periodChip: { backgroundColor: palette.card, borderColor: palette.cardBorder, borderRadius: 13, borderWidth: 1, flex: 1, gap: 3, paddingHorizontal: 8, paddingVertical: 8 },
  periodChipSelected: { backgroundColor: "rgba(225,183,43,0.14)", borderColor: palette.amber },
  periodTopRow: { alignItems: "center", flexDirection: "row", gap: 4 },
  periodLabel: { color: palette.subtle, fontSize: 12.5, fontWeight: "700" },
  periodLabelSelected: { color: palette.amber },
  periodPercent: { color: palette.text, fontSize: 15, fontWeight: "800" },
  periodPercentSelected: { color: palette.amber },
  statsCard: {
    alignItems: "stretch",
    backgroundColor: "rgba(14, 21, 17, 0.72)",
    borderColor: palette.cardBorder,
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 10,
    paddingVertical: 8,
    ...shadow.card,
  },
  statItem: {
    alignItems: "center",
    flex: 1,
    gap: 3,
    minWidth: 0,
  },
  statIconWrap: {
    alignItems: "center",
    borderRadius: 999,
    borderWidth: 1,
    height: 24,
    justifyContent: "center",
    width: 24,
  },
  statValue: {
    color: palette.text,
    fontSize: 16,
    fontWeight: "800",
    lineHeight: 20,
  },
  statLabelRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 4,
    marginTop: 4,
  },
  statDot: {
    borderRadius: 99,
    height: 4,
    width: 4,
  },
  statLabel: {
    color: palette.subtle,
    fontSize: 12.5,
    fontWeight: "600",
    lineHeight: 12,
  },
  cardIconWrap: {
    alignItems: "center",
    borderColor: activePalette.border,
    borderRadius: 12,
    borderWidth: 1,
    height: 34,
    justifyContent: "center",
    width: 34,
  },
  focusSection: { marginHorizontal: 16, gap: 10, marginBottom: 16 },
  scoreHero: { borderWidth: 1, borderColor: palette.green, backgroundColor: palette.card, borderRadius: 14, padding: 12,
    flexDirection: 'row', gap: 10, alignItems: 'center' },
  scoreValue: { color: palette.green, fontSize: 24, fontWeight: '900', fontVariant: ['tabular-nums'] },
  focusCard: {
    backgroundColor: activePalette.surface, borderColor: activePalette.border, borderRadius: 18, borderWidth: 1,
    gap: 8, marginHorizontal: 16, marginVertical: 12, padding: 16,
  },
  focusTitle: { color: activePalette.text, fontSize: 22, fontWeight: "700" },
  focusMeta: { color: activePalette.textSecondary, fontSize: 13 },
  focusButton: {
    alignItems: "center", backgroundColor: activePalette.gold, borderRadius: 12,
    justifyContent: "center", marginTop: 5, minHeight: 44, paddingHorizontal: 12,
  },
  focusButtonLabel: { color: activePalette.primaryText, fontWeight: "800" },
  nextActionCard: {
    backgroundColor: palette.card,
    borderColor: palette.cardBorder,
    borderRadius: 16,
    borderWidth: 1,
    gap: 10,
    padding: 12,
    ...shadow.card,
  },
  nextActionTopRow: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 10,
    justifyContent: "space-between",
  },
  nextActionCopy: {
    flex: 1,
    gap: 2,
    minWidth: 0,
    paddingTop: 1,
  },
  nextActionEyebrow: {
    color: palette.green,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.7,
  },
  nextActionTitle: {
    color: palette.text,
    fontSize: 16.5,
    fontWeight: "800",
    lineHeight: 20,
  },
  nextActionMeta: {
    color: palette.subtle,
    fontSize: 13,
    lineHeight: 15,
  },
  nextActionCountdownCard: {
    alignItems: "center",
    backgroundColor: activePalette.background,
    borderColor: palette.cardBorder,
    borderRadius: 14,
    borderWidth: 1,
    minWidth: 100,
    paddingHorizontal: 9,
    paddingVertical: 9,
  },
  nextActionCountdownEyebrow: {
    color: palette.subtle,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.4,
  },
  nextActionCountdownValue: {
    color: palette.text,
    fontSize: 20,
    fontWeight: "900",
    lineHeight: 24,
    marginTop: 2,
  },
  nextActionCountdownHint: {
    color: palette.subtle2,
    fontSize: 12,
    fontWeight: "600",
    marginTop: 2,
  },
  actionButtonsRow: {
    flexDirection: "row",
    gap: 7,
  },
  primaryActionButton: {
    alignItems: "center",
    backgroundColor: palette.green,
    borderRadius: 10,
    flex: 1,
    flexDirection: "row",
    gap: 4,
    justifyContent: "center",
    minHeight: 44,
    paddingHorizontal: 6,
  },
  primaryActionButtonText: {
    color: palette.background,
    fontSize: 13.5,
    fontWeight: "800",
  },
  secondaryActionButton: {
    alignItems: "center",
    backgroundColor: activePalette.surface,
    borderColor: "rgba(48, 60, 54, 0.8)",
    borderRadius: 10,
    borderWidth: 1,
    flex: 1,
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    minHeight: 36,
    paddingHorizontal: 10,
  },
  secondaryActionButtonText: {
    color: palette.text,
    fontSize: 14,
    fontWeight: "700",
  },
  inProgressCard: {
    backgroundColor: activePalette.surface,
    borderColor: "rgba(61, 191, 89, 0.18)",
    borderRadius: 16,
    borderWidth: 1,
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
    ...shadow.card,
  },
  inProgressTopRow: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 9,
    justifyContent: "space-between",
  },
  inProgressTagWrap: {
    flex: 1,
    gap: 1,
    minWidth: 0,
  },
  inProgressTag: {
    color: palette.green,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.6,
  },
  inProgressTitle: {
    color: palette.text,
    fontSize: 15.5,
    fontWeight: "800",
    lineHeight: 19,
  },
  inProgressMeta: {
    color: palette.subtle,
    fontSize: 13,
    lineHeight: 15,
  },
  inProgressPauseButton: {
    alignItems: "center",
    backgroundColor: "rgba(44, 53, 47, 0.46)",
    borderRadius: 999,
    height: 32,
    justifyContent: "center",
    width: 32,
  },
  progressTrack: {
    backgroundColor: activePalette.surface,
    borderRadius: 999,
    height: 4,
    overflow: "hidden",
  },
  progressFill: {
    backgroundColor: palette.green,
    borderRadius: 999,
    height: "100%",
  },
  inProgressBottomRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  inProgressBottomLabel: {
    color: palette.text,
    fontSize: 13,
    fontWeight: "600",
  },
  inProgressBottomHint: {
    color: palette.subtle2,
    fontSize: 12,
    fontWeight: "600",
  },
  sectionHeaderRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 2,
  },
  sectionEyebrow: {
    color: palette.subtle,
    fontSize: 12.5,
    fontWeight: "800",
    letterSpacing: 0.9,
  },
  sectionAction: {
    color: palette.green,
    fontSize: 13,
    fontWeight: "800",
  },
  timelineList: {
    gap: 6,
  },
  timelineRow: {
    alignItems: "center",
    backgroundColor: "transparent",
    borderBottomColor: activePalette.border,
    borderBottomWidth: 1,
    flexDirection: "row",
    gap: 8,
    minHeight: 46,
    paddingHorizontal: 0,
    paddingVertical: 8,
  },
  timelineRail: {
    alignSelf: "stretch",
    justifyContent: "center",
    marginRight: 1,
    position: "relative",
    width: 12,
  },
  timelineRailLine: {
    bottom: -8,
    borderRadius: 999,
    opacity: 0.28,
    position: "absolute",
    top: -8,
    width: 1.5,
    left: 5.25,
  },
  timelineRailLineFirst: {
    top: 18,
  },
  timelineRailLineLast: {
    bottom: 18,
  },
  timelineRailDot: {
    borderColor: palette.background,
    borderRadius: 999,
    borderWidth: 1.5,
    height: 6,
    left: 2.75,
    position: "absolute",
    top: "50%",
    transform: [{ translateY: -3 }],
    width: 6,
  },
  timelineTime: {
    color: palette.subtle,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.2,
    minWidth: 40,
  },
  timelineIconWrap: {
    alignItems: "center",
    borderRadius: 999,
    height: 24,
    justifyContent: "center",
    width: 24,
  },
  timelineCopy: {
    flex: 1,
    gap: 0,
    minWidth: 0,
  },
  timelineTitle: {
    color: palette.text,
    fontSize: 15,
    fontWeight: "700",
    lineHeight: 15,
  },
  timelineSubtitle: {
    color: palette.subtle,
    fontSize: 12.5,
    lineHeight: 13,
  },
  timelineStatusRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 3,
  },
  timelineMeta: {
    color: palette.subtle,
    fontSize: 12.5,
    lineHeight: 14,
    marginTop: 2,
  },
  timelineTimeInline: {
    color: palette.subtle,
    fontSize: 12,
    marginTop: 2,
  },
  timelineValue: {
    color: palette.subtle,
    fontSize: 12.5,
    marginTop: 2,
  },
  timelineStatusWrap: {
    alignItems: "flex-end",
    flexDirection: "column",
    gap: 1,
    marginLeft: "auto",
    minWidth: 76,
  },
  timelineStatusIcon: {
    marginTop: 1,
  },
  timelineStatus: {
    fontSize: 12,
    fontWeight: "700",
    marginLeft: 0,
  },
  balanceCard: {
    alignItems: "center",
    backgroundColor: "rgba(12, 18, 15, 0.92)",
    borderColor: "rgba(40, 60, 45, 0.7)",
    borderRadius: 15,
    borderWidth: 1,
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
    ...shadow.card,
  },
  balanceReportButton: {
    alignItems: "center",
    borderColor: palette.green,
    borderRadius: 11,
    borderWidth: 1,
    height: 36,
    justifyContent: "center",
    paddingHorizontal: 10,
  },
  balanceReportText: {
    color: palette.green,
    fontSize: 12.5,
    fontWeight: "700",
  },
  balanceLeft: {
    alignItems: "flex-start",
    gap: 3,
    width: 118,
  },
  balanceIconWrap: {
    alignItems: "center",
    backgroundColor: "rgba(57, 211, 83, 0.12)",
    borderColor: "rgba(57, 211, 83, 0.3)",
    borderRadius: 999,
    borderWidth: 1,
    height: 30,
    justifyContent: "center",
    width: 30,
  },
  balanceEyebrow: {
    color: palette.green,
    fontSize: 12.5,
    fontWeight: "800",
    letterSpacing: 0.7,
  },
  balanceValue: {
    color: palette.text,
    fontSize: 21,
    fontWeight: "900",
    lineHeight: 24,
  },
  balanceLabel: {
    color: palette.subtle,
    fontSize: 12,
    fontWeight: "600",
  },
  balanceCopy: {
    flex: 1,
    gap: 3,
    minWidth: 0,
  },
  balanceTitle: {
    color: palette.text,
    fontSize: 15.5,
    fontWeight: "800",
    lineHeight: 19,
  },
  balanceSubtitle: {
    color: palette.subtle,
    fontSize: 12.5,
    lineHeight: 15,
  },
  buttonPressed: {
    opacity: 0.88,
    transform: [{ scale: 0.98 }],
  },
});
