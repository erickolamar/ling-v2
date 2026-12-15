import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    Animated,
    KeyboardAvoidingView,
    Modal,
    PanResponder,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    useWindowDimensions,
    View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle } from "react-native-svg";

import { ErrorState } from "@/components/ErrorState";
import { LoadingState } from "@/components/LoadingState";
import { ScreenContainer } from "@/components/ScreenContainer";
import {
    saveExecution,
    subscribeExecutionsForTask,
    subscribeTaskById,
} from "@/services/tasksService";
import {
    createId,
    dateKeyToDate,
    formatChronocomptaNextSessionLabel,
    formatClockTime,
    formatHumanDate,
    getChronocomptaNextSessionShiftHours,
    getChronocomptaProgressVisuals,
    todayKey,
} from "@/utils/date";
import { logAppError } from "@/utils/logger";
import { spacing } from "@/utils/theme";
import {
    computeChronocomptaTargetCount,
    getElapsedRhythmTarget,
    type ExecutionAction,
    type Task,
} from "@/utils/types";

const chronoColors = {
  background: "#1F2430",
  panel: "#1B181C",
  panelRaised: "#2A242B",
  ring: "#FF2F6D",
  ringMuted: "#543342",
  ready: "#F0B922",
  readyMuted: "#6B561D",
  tick: "#5E5961",
  text: "#FFF7FA",
  subtle: "#B4A9B1",
  shadow: "rgba(255,47,109,0.14)",
  readyShadow: "rgba(240,185,34,0.18)",
};

export default function ChronocomptaScreen() {
  const navigation = useNavigation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const { taskId } = useLocalSearchParams<{ taskId: string }>();
  const [task, setTask] = useState<Task | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [completedHits, setCompletedHits] = useState(0);
  const [hasStarted, setHasStarted] = useState(false);
  const [running, setRunning] = useState(false);
  const [actionHistory, setActionHistory] = useState<ExecutionAction[]>([]);
  const [pauseNoteModalVisible, setPauseNoteModalVisible] = useState(false);
  const [pauseNoteDraft, setPauseNoteDraft] = useState("");
  const [reportModalVisible, setReportModalVisible] = useState(false);
  const [reportNote, setReportNote] = useState("");
  const [saving, setSaving] = useState(false);
  // One shared timer state; only the visual presentation toggles.
  const [dialVariant, setDialVariant] = useState<"ring" | "flip">("ring");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [clockTick, setClockTick] = useState(() => Date.now());
  const startRef = useRef<number | null>(null);
  const hydratedRef = useRef(false);
  const lastHitsRef = useRef(0);
  const sessionStartHitsRef = useRef(0);
  const pendingPauseRef = useRef<{
    durationSeconds: number;
    hits: number;
  } | null>(null);
  const toggleDialVariant = () => {
    setDialVariant((variant) => (variant === "ring" ? "flip" : "ring"));
  };
  const dialScaleAnim = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (running) {
      dialScaleAnim.setValue(0.92);
      Animated.spring(dialScaleAnim, {
        toValue: 1,
        friction: 5,
        tension: 120,
        useNativeDriver: true,
      }).start();
    } else if (hasStarted) {
      Animated.sequence([
        Animated.timing(dialScaleAnim, { toValue: 0.97, duration: 100, useNativeDriver: true }),
        Animated.timing(dialScaleAnim, { toValue: 1, duration: 100, useNativeDriver: true }),
      ]).start();
    }
  }, [running]);

  useEffect(() => {
    const interval = setInterval(() => {
      setClockTick(Date.now());
    }, 60_000);

    return () => clearInterval(interval);
  }, []);

  const stepMinutes = Math.max(1, task?.valueConfig.chronocomptaMinutes ?? 12);
  const stepSeconds = stepMinutes * 60;
  const adjustStepMinutes = 1;
  const adjustLabel = "1 min";
  const durationDays = task
    ? Math.max(
        1,
        task.valueConfig.durationDays ??
          getDateRangeDurationDays(task.startDate, task.endDate),
      )
    : 1;
  const configuredTargetIntervals = task
    ? (task.valueConfig.pointageTarget ??
      computeChronocomptaTargetCount(
        task.targetValue ?? 0,
        task.valueConfig.chronocomptaStartHours ?? 0,
        stepMinutes,
      ))
    : 1;
  const targetIntervals = Math.max(
    1,
    Math.ceil((configuredTargetIntervals || 1) / durationDays),
  );
  const hits = completedHits;
  const sessionHits = Math.max(0, hits - sessionStartHitsRef.current);
  const reportTotalHits = Math.max(0, hits);
  const visibleHits = Math.min(hits, targetIntervals);
  const activeDotIndex = Math.min(visibleHits, targetIntervals - 1);
  const intervalElapsed = Math.min(Math.round(elapsed), stepSeconds);
  const remainingSeconds =
    intervalElapsed <= 0
      ? stepSeconds
      : Math.max(0, stepSeconds - intervalElapsed);
  const ringProgress = stepSeconds > 0 ? intervalElapsed / stepSeconds : 0;
  const intervalDots = Array.from(
    { length: targetIntervals },
    (_, index) => index,
  );
  const isReadyState = !hasStarted && !running && hits === 0 && elapsed <= 0;
  const accentColor = isReadyState ? chronoColors.ready : chronoColors.ring;
  const primaryActionLabel = running
    ? "Pause"
    : hasStarted
      ? "Reprendre"
      : "Demarrer";
  const sessionDurationSeconds = hits * stepSeconds + Math.round(elapsed);
  const reportProgressVisuals = getChronocomptaProgressVisuals(
    reportTotalHits,
    targetIntervals,
  );
  const reportTotalLabel = `${formatCompactNumber(reportTotalHits)}/${formatCompactNumber(targetIntervals)}`;
  const elapsedPeriodDay = task
    ? Math.min(
        durationDays,
        getDateRangeDurationDays(task.startDate, todayKey()),
      )
    : 1;
  const uniqueActionHistory = getUniqueActions(actionHistory);
  const reportActions = uniqueActionHistory
    .filter((action) => action.type === "pause" || action.type === "milestone")
    .slice()
    .reverse()
    .slice(0, 4);
  const reportProgressState = reportProgressVisuals.state;
  const reportProgressValue =
    reportProgressState === "late"
      ? Math.max(targetIntervals - reportTotalHits, 0)
      : Math.max(reportTotalHits - targetIntervals, 0);
  const reportProgressLabel =
    reportProgressState === "late"
      ? "En retard"
      : reportProgressState === "over"
        ? "En avance"
        : "A jour";
  const reportRhythmTarget = task
    ? getElapsedRhythmTarget(task, new Date(clockTick))
    : 0;
  const reportRhythmDelta = reportTotalHits - reportRhythmTarget;
  const reportNextSessionShiftHours =
    getChronocomptaNextSessionShiftHours(reportRhythmDelta);
  const nextSessionLabel = formatChronocomptaNextSessionLabel(
    task?.reminders?.[0],
    new Date(clockTick),
    reportNextSessionShiftHours,
    stepMinutes,
  );
  const reportRhythmState =
    reportRhythmDelta < 0 ? "late" : reportRhythmDelta > 0 ? "over" : "on_time";
  const reportRhythmLabel =
    reportRhythmState === "late"
      ? "En retard"
      : reportRhythmState === "over"
        ? "En avance"
        : "A jour";
  const longestAction = uniqueActionHistory.reduce<ExecutionAction | null>(
    (best, action) => {
      if (!best) return action;
      return (action.durationSeconds ?? 0) > (best.durationSeconds ?? 0)
        ? action
        : best;
    },
    null,
  );

  useEffect(() => {
    if (!taskId) return;
    hydratedRef.current = false;
    startRef.current = null;
    lastHitsRef.current = 0;
    sessionStartHitsRef.current = 0;
    setElapsed(0);
    setCompletedHits(0);
    setHasStarted(false);
    setRunning(false);
    setActionHistory([]);
    setPauseNoteModalVisible(false);
    setPauseNoteDraft("");
    setReportModalVisible(false);
    setReportNote("");
    pendingPauseRef.current = null;
  }, [taskId]);

  useEffect(() => {
    if (!taskId) return;
    const unsubscribe = subscribeTaskById(
      taskId,
      (data) => {
        setTask(data ?? null);
        navigation.setOptions({
          headerShown: false,
          title: data?.title ?? "Chronocompta",
        });
        setLoading(false);
      },
      (serviceError) => {
        logAppError("ChronocomptaScreen.subscribeTaskById", serviceError);
        setError(serviceError.message);
        setLoading(false);
      },
    );
    return unsubscribe;
  }, [navigation, taskId]);

  useEffect(() => {
    if (!taskId || !task) return;
    const unsubscribe = subscribeExecutionsForTask(
      taskId,
      (executions) => {
        const chronocomptaExecutions = executions.filter(
          (item) => item.trackingType === "chronocompta",
        );
        const todayExecutions = chronocomptaExecutions.filter(
          (item) => item.date === todayKey(),
        );
        const nextSavedTodayHits = todayExecutions.reduce(
          (total, item) => total + (item.chronocomptaHits ?? item.value ?? 0),
          0,
        );

        if (hydratedRef.current || running) return;
        if (!todayExecutions.length) return;

        const savedHits = nextSavedTodayHits;
        const savedDuration = todayExecutions.reduce(
          (total, item) => total + Math.max(0, item.durationSeconds ?? 0),
          0,
        );
        const carriedSeconds = Math.max(
          0,
          savedDuration - savedHits * stepSeconds,
        );
        const carriedHits = Math.floor(carriedSeconds / stepSeconds);
        const partialElapsed = carriedSeconds % stepSeconds;
        const nextHits = savedHits + carriedHits;
        const savedHistory = getUniqueActions(
          todayExecutions
            .flatMap((item) => item.actionHistory ?? [])
            .sort((left, right) =>
              left.timestamp.localeCompare(right.timestamp),
            ),
        );

        setElapsed(partialElapsed);
        setCompletedHits(nextHits);
        setHasStarted(
          nextHits > 0 ||
            partialElapsed > 0 ||
            savedHistory.some((action) => action.type !== "reset"),
        );
        setActionHistory(savedHistory);
        lastHitsRef.current = nextHits;
        sessionStartHitsRef.current = nextHits;
        hydratedRef.current = true;
      },
      (serviceError) => {
        logAppError(
          "ChronocomptaScreen.subscribeExecutionsForTask",
          serviceError,
        );
      },
    );

    return unsubscribe;
  }, [running, stepSeconds, task, taskId]);

  const pauseActions = uniqueActionHistory
    .filter((action) => action.type === "pause")
    .slice()
    .reverse()
    .slice(0, 6);

  useEffect(() => {
    lastHitsRef.current = hits;
  }, [hits]);

  useEffect(() => {
    if (!running) return;

    const interval = setInterval(() => {
      if (!startRef.current) return;

      const nextElapsed = (Date.now() - startRef.current) / 1000;
      if (nextElapsed < stepSeconds) {
        setElapsed(nextElapsed);
        return;
      }

      const completedCycles = Math.max(
        1,
        Math.floor(nextElapsed / stepSeconds),
      );
      const nextHits = lastHitsRef.current + completedCycles;
      const newActions: ExecutionAction[] = [];

      for (
        let milestone = lastHitsRef.current + 1;
        milestone <= nextHits;
        milestone += 1
      ) {
        newActions.push(
          createAction(
            "milestone",
            `Palier atteint: compteur = ${milestone}`,
            milestone,
            milestone * stepSeconds,
          ),
        );
      }

      const crossedTarget =
        lastHitsRef.current < targetIntervals && nextHits >= targetIntervals;
      setCompletedHits(nextHits);
      setHasStarted(true);
      setActionHistory((current) => [
        ...current,
        ...newActions,
        ...(crossedTarget
          ? [
              createAction(
                "milestone",
                "Cible journaliere atteinte",
                nextHits,
                nextHits * stepSeconds,
              ),
            ]
          : []),
      ]);
      lastHitsRef.current = nextHits;

      const nextIntervalElapsed = nextElapsed % stepSeconds;
      startRef.current = Date.now() - nextIntervalElapsed * 1000;
      setElapsed(nextIntervalElapsed);
    }, 250);

    return () => clearInterval(interval);
  }, [running, stepSeconds, targetIntervals]);

  const applyElapsed = (nextElapsed: number) => {
    const safeElapsed = Math.max(0, nextElapsed);
    setElapsed(safeElapsed);
    if (running) {
      startRef.current = Date.now() - safeElapsed * 1000;
    } else {
      startRef.current = null;
    }
  };

  const handleStartPause = () => {
    if (running) {
      const pauseElapsed = startRef.current
        ? (Date.now() - startRef.current) / 1000
        : elapsed;
      const safePauseElapsed = Math.min(Math.max(0, pauseElapsed), stepSeconds);
      const totalDurationSeconds =
        hits * stepSeconds + Math.round(safePauseElapsed);

      startRef.current = null;
      pendingPauseRef.current = {
        durationSeconds: totalDurationSeconds,
        hits,
      };
      setElapsed(safePauseElapsed);
      setRunning(false);
      setPauseNoteDraft("");
      setPauseNoteModalVisible(true);
      return;
    }

    startRef.current = Date.now() - elapsed * 1000;
    setHasStarted(true);
    setRunning(true);
    setActionHistory((current) => [
      ...current,
      createAction(
        "start",
        "Chronocompta demarree",
        hits,
        hits * stepSeconds + Math.round(elapsed),
      ),
    ]);
  };

  const closePauseNoteModal = () => {
    pendingPauseRef.current = null;
    setPauseNoteDraft("");
    setPauseNoteModalVisible(false);
  };

  const confirmPauseNote = () => {
    const pendingPause = pendingPauseRef.current;
    const pauseHits = pendingPause?.hits ?? hits;
    const durationSeconds =
      pendingPause?.durationSeconds ??
      pauseHits * stepSeconds + Math.round(elapsed);
    const pauseLabel = pauseNoteDraft.trim() || "Chronocompta mise en pause";

    setActionHistory((current) => [
      ...current,
      createAction("pause", pauseLabel, pauseHits, durationSeconds),
    ]);
    pendingPauseRef.current = null;
    setPauseNoteDraft("");
    setPauseNoteModalVisible(false);
  };

  const handleReset = () => {
    setRunning(false);
    applyElapsed(0);
    lastHitsRef.current = 0;
    setCompletedHits(0);
    setHasStarted(false);
    setPauseNoteModalVisible(false);
    setPauseNoteDraft("");
    pendingPauseRef.current = null;
    setActionHistory((current) => [
      ...current,
      createAction("reset", "Chronocompta reinitialisee", 0, 0),
    ]);
  };

  const handleAdjustInterval = (delta: number) => {
    const currentElapsed = Math.round(elapsed);
    const nextElapsed = Math.min(
      stepSeconds,
      Math.max(0, currentElapsed - delta * 60),
    );

    setHasStarted(hits > 0 || nextElapsed > 0 || running);
    applyElapsed(nextElapsed);
    setActionHistory((current) => [
      ...current,
      createAction(
        "adjust",
        delta > 0 ? "Minute ajoutee au minuteur" : "Minute retiree du minuteur",
        hits,
        hits * stepSeconds + nextElapsed,
      ),
    ]);
  };

  const handleSave = () => {
    setReportNote("");
    setReportModalVisible(true);
  };

  const confirmReportSave = async () => {
    if (!task || saving) return;

    const nextHistory = [
      ...actionHistory,
      createAction(
        "save",
        "Execution sauvegardee",
        hits,
        sessionDurationSeconds,
      ),
    ];
    setActionHistory(nextHistory);

    setSaving(true);
    try {
      const sessionOnlyHits = Math.max(0, hits - sessionStartHitsRef.current);
      const sessionOnlyDuration =
        sessionOnlyHits * stepSeconds + Math.round(elapsed);
      await saveExecution(task.id, {
        date: todayKey(),
        note: reportNote.trim(),
        durationSeconds: sessionOnlyDuration,
        value: sessionOnlyHits,
        chronocomptaHits: sessionOnlyHits,
        status: sessionOnlyHits > 0 ? "done" : "not_done",
        trackingType: "chronocompta",
        actionHistory: nextHistory,
      });
      sessionStartHitsRef.current = hits;
      setReportModalVisible(false);
      setReportNote("");
      Alert.alert(
        "Sauvegarde",
        "Le chronocomptage du jour a bien ete enregistre.",
        [
          {
            text: "OK",
            onPress: () =>
              router.replace({
                pathname: "/TaskDetailParamScreen",
                params: { taskId: task.id, tab: "graphs" },
              }),
          },
        ],
      );
    } catch (serviceError) {
      logAppError("ChronocomptaScreen.handleSave", serviceError);
      Alert.alert(
        "Erreur",
        serviceError instanceof Error
          ? serviceError.message
          : "Enregistrement impossible.",
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <ScreenContainer>
        <LoadingState label="Chargement de la tache..." />
      </ScreenContainer>
    );
  }

  if (error) {
    return (
      <ScreenContainer>
        <ErrorState
          title="Impossible de charger la tache"
          description={error}
        />
      </ScreenContainer>
    );
  }

  if (!task) {
    return (
      <ScreenContainer>
        <ErrorState
          title="Tache introuvable"
          description="Cette Ling n a pas pu etre chargee."
        />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer scrollable={false}>
      <View style={styles.screen}>
        <View style={[styles.screenHeader, { paddingTop: insets.top + 8 }]}>
          <Text style={styles.screenHeaderSummary} numberOfLines={1}>
            Aujourd&apos;hui • {Math.round((hits * stepSeconds) / 60)} min •{" "}
            {hits} palier{hits !== 1 ? "s" : ""}
          </Text>
          <Pressable
            style={styles.closeButton}
            onPress={() =>
              router.replace({
                pathname: "/TaskDetailParamScreen",
                params: { taskId: task.id, tab: "graphs" },
              })
            }
          >
            <Ionicons name="close" size={24} color={chronoColors.text} />
          </Pressable>
        </View>
        <ScrollView
          automaticallyAdjustKeyboardInsets
          scrollEnabled={!running}
          contentContainerStyle={[
            styles.content,
            styles.contentCentered,
            {
              paddingTop: 16,
              paddingBottom: Math.max(insets.bottom, 20) + 12,
            },
          ]}
          showsVerticalScrollIndicator={false}
        >
          <View
            style={{
              minHeight: windowHeight - insets.top - 56,
              justifyContent: "center",
              alignItems: "center",
              gap: 14,
              alignSelf: "stretch",
            }}
          >
            {/* Résumé journalier */}
            <Text style={styles.dailySummary}>
              Aujourd&apos;hui : {Math.round((hits * stepSeconds) / 60)} min •{" "}
              {hits} palier{hits !== 1 ? "s" : ""}
            </Text>

            {/* Boutons ajustement */}
            <View
              style={[
                styles.adjustRow,
                dialVariant === "flip" && styles.adjustRowFlip,
              ]}
            >
              <Pressable
                style={[
                  styles.adjustButton,
                  dialVariant === "ring" && styles.adjustButtonLeft,
                ]}
                onPress={() => handleAdjustInterval(-adjustStepMinutes)}
              >
                <Text style={styles.adjustButtonText}>-{adjustLabel}</Text>
              </Pressable>
              <Pressable
                style={[
                  styles.adjustButton,
                  dialVariant === "ring" && styles.adjustButtonRight,
                ]}
                onPress={() => handleAdjustInterval(adjustStepMinutes)}
              >
                <Text style={styles.adjustButtonText}>+{adjustLabel}</Text>
              </Pressable>
            </View>

            {/* Dial SVG */}
            <Animated.View style={{ transform: [{ scale: dialScaleAnim }] }}>
              <ChronocomptaDial
                displaySeconds={remainingSeconds}
                running={running}
                ringProgress={ringProgress}
                accentColor={accentColor}
                size={hasStarted ? 320 : 280}
                variant={dialVariant}
                onVariantChange={toggleDialVariant}
              />
            </Animated.View>
            <View style={styles.dialVariantDots}>
              <View
                style={[
                  styles.dialVariantDot,
                  dialVariant === "ring" && styles.dialVariantDotActive,
                ]}
              />
              <View
                style={[
                  styles.dialVariantDot,
                  dialVariant === "flip" && styles.dialVariantDotActive,
                ]}
              />
            </View>

            {/* Progression */}
            <Text style={styles.progressLabel}>
              Progression - {visibleHits}
            </Text>
            <View style={styles.intervalDotsRow}>
              {intervalDots.map((dot) => {
                const done = dot < visibleHits;
                const current = dot === activeDotIndex && hasStarted;
                return (
                  <View
                    key={dot}
                    style={[
                      styles.intervalDot,
                      done && { backgroundColor: accentColor },
                      current && styles.intervalDotCurrent,
                    ]}
                  />
                );
              })}
            </View>

            {hasStarted ? (
              <View style={styles.primaryActionsRow}>
                <Pressable
                  style={({ pressed }) => [
                    styles.primaryControl,
                    styles.primaryControlFlexible,
                    running
                      ? { backgroundColor: pressed ? "#18CC7B" : "transparent", borderWidth: 2, borderColor: "#18CC7B" }
                      : pressed
                        ? { backgroundColor: "transparent", borderWidth: 2, borderColor: "#18CC7B" }
                        : { backgroundColor: "#18CC7B" },
                  ]}
                  onPress={handleStartPause}
                >
                  <Text style={styles.primaryControlText}>
                    {primaryActionLabel}
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityLabel="Réinitialiser"
                  style={[
                    styles.iconActionButton,
                    styles.iconActionButtonMuted,
                  ]}
                  onPress={handleReset}
                >
                  <Ionicons
                    name="refresh"
                    size={20}
                    color={chronoColors.subtle}
                  />
                </Pressable>

                {!running ? (
                  <Pressable
                    accessibilityLabel="Enregistrer"
                    style={[
                      styles.iconActionButton,
                      styles.iconActionButtonSave,
                    ]}
                    onPress={handleSave}
                    disabled={saving}
                  >
                    <Ionicons name="save-outline" size={20} color="#FFFFFF" />
                  </Pressable>
                ) : null}
              </View>
            ) : (
              <Pressable
                style={({ pressed }) => [
                  styles.primaryControl,
                  styles.primaryControlStandalone,
                  pressed
                    ? { backgroundColor: "transparent", borderWidth: 2, borderColor: "#18CC7B" }
                    : { backgroundColor: "#18CC7B" },
                ]}
                onPress={handleStartPause}
              >
                <Text style={styles.primaryControlText}>
                  {primaryActionLabel}
                </Text>
              </Pressable>
            )}
          </View>
          {/* Historique — visible quand le chrono est en pause */}
          {!running && pauseActions.length > 0 ? (
            <View style={styles.historyCard}>
              <Text style={styles.historyTitle}>Historique</Text>
              {pauseActions.map((action, index) => {
                const endMs = new Date(action.timestamp).getTime();
                const startMs = endMs - (action.durationSeconds ?? 0) * 1000;
                const fmt = (ms: number) => {
                  const d = new Date(ms);
                  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
                };
                const userComment =
                  action.label && action.label !== "Chronocompta mise en pause"
                    ? action.label.trim()
                    : null;
                return (
                  <View
                    key={getActionRenderKey(action, index)}
                    style={styles.historyItemWrap}
                  >
                    <Text style={styles.historyItem}>
                      • {fmt(startMs)} – {fmt(endMs)}
                    </Text>
                    {userComment ? (
                      <Text style={styles.historyItemComment}>
                        &ldquo;{userComment}&rdquo;
                      </Text>
                    ) : null}
                  </View>
                );
              })}
            </View>
          ) : null}
        </ScrollView>
        <Modal
          animationType="fade"
          transparent
          visible={pauseNoteModalVisible}
          onRequestClose={closePauseNoteModal}
        >
          <View style={styles.pauseNoteOverlay}>
            <Pressable
              style={styles.pauseNoteBackdrop}
              onPress={closePauseNoteModal}
            />
            <KeyboardAvoidingView
              behavior="padding"
              style={styles.pauseNoteKAV}
            >
              <View style={styles.pauseNoteCard}>
                <Text style={styles.pauseNoteTitle}>Ajouter une note</Text>
                <Text style={styles.pauseNoteHint}>
                  Indiquez le message à afficher sur la pause enregistrée.
                </Text>
                <TextInput
                  value={pauseNoteDraft}
                  onChangeText={setPauseNoteDraft}
                  multiline
                  placeholder="Ex: Pause terminée avec concentration"
                  placeholderTextColor={chronoColors.subtle}
                  style={styles.pauseNoteInput}
                />
                <View style={styles.pauseNoteActions}>
                  <Pressable
                    style={[
                      styles.pauseNoteButton,
                      styles.pauseNoteButtonMuted,
                    ]}
                    onPress={closePauseNoteModal}
                  >
                    <Text style={styles.pauseNoteButtonText}>Annuler</Text>
                  </Pressable>
                  <Pressable
                    style={[
                      styles.pauseNoteButton,
                      styles.pauseNoteButtonAccent,
                    ]}
                    onPress={confirmPauseNote}
                  >
                    <Text
                      style={[
                        styles.pauseNoteButtonText,
                        styles.pauseNoteButtonTextDark,
                      ]}
                    >
                      Enregistrer
                    </Text>
                  </Pressable>
                </View>
              </View>
            </KeyboardAvoidingView>
          </View>
        </Modal>
        <Modal
          animationType="fade"
          transparent
          visible={reportModalVisible}
          onRequestClose={() => setReportModalVisible(false)}
        >
          <View style={styles.reportOverlay}>
            <Pressable
              style={styles.reportBackdrop}
              onPress={() => setReportModalVisible(false)}
            />
            <KeyboardAvoidingView behavior="padding" style={styles.reportKAV}>
              <View style={styles.reportCard}>
                <ScrollView
                  automaticallyAdjustKeyboardInsets
                  contentContainerStyle={styles.reportScrollContent}
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
                >
                  <View style={styles.reportHeaderCard}>
                    <View style={styles.reportHeaderTopRow}>
                      <Text style={styles.reportEyebrow}>
                        Formulaire de rapport
                      </Text>
                      <View style={styles.reportDateRow}>
                        <Ionicons
                          name="calendar-outline"
                          size={16}
                          color="#B9C4D7"
                        />
                        <Text style={styles.reportDateText}>
                          Date : {formatHumanDate(todayKey())}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.reportTitle}>
                      Rapport execution - {formatHumanDate(todayKey())}
                    </Text>
                    <Text style={styles.reportSubtitle}>
                      {formatFrenchOrdinal(elapsedPeriodDay)} jour /
                      {durationDays}
                    </Text>
                  </View>

                  <View style={styles.reportPrimaryCard}>
                    <Text style={styles.reportPrimaryValue}>
                      +{formatCompactNumber(sessionHits)}
                    </Text>
                    <Text style={styles.reportPrimaryMeta}>
                      Valeur occurrence (
                      {formatCompactDuration(
                        sessionHits * stepSeconds + Math.round(elapsed),
                      )}
                      )
                    </Text>
                  </View>

                  <View style={styles.reportTotalCard}>
                    <View style={styles.reportTotalRow}>
                      <Text
                        style={[
                          styles.reportTotalCurrent,
                          reportProgressState === "late"
                            ? styles.reportTotalCurrentLate
                            : styles.reportTotalCurrentGood,
                        ]}
                      >
                        {reportTotalLabel}
                      </Text>
                      <Text style={styles.reportTotalTarget}>
                        {formatCompactNumber(targetIntervals)}
                      </Text>
                    </View>
                    <View style={styles.reportProgressTrack}>
                      {reportProgressState === "over" ? (
                        <>
                          <View
                            style={[
                              styles.reportProgressSegment,
                              styles.reportProgressSegmentGood,
                              {
                                width: `${reportProgressVisuals.plannedSharePercent}%`,
                              },
                            ]}
                          />
                          <View
                            style={[
                              styles.reportProgressSegment,
                              styles.reportProgressSegmentOverflow,
                              {
                                left: `${reportProgressVisuals.plannedSharePercent}%`,
                                width: `${reportProgressVisuals.overflowSharePercent}%`,
                              },
                            ]}
                          />
                          <View
                            style={[
                              styles.reportProgressBoundary,
                              {
                                left: `${reportProgressVisuals.plannedSharePercent}%`,
                              },
                            ]}
                          />
                        </>
                      ) : (
                        <View
                          style={[
                            styles.reportProgressSegment,
                            reportProgressState === "late"
                              ? styles.reportProgressSegmentLate
                              : styles.reportProgressSegmentGood,
                            { width: `${reportProgressVisuals.fillPercent}%` },
                          ]}
                        />
                      )}
                    </View>
                  </View>

                  <View
                    style={[
                      styles.reportRhythmCard,
                      reportRhythmState === "late"
                        ? styles.reportRhythmCardAlert
                        : styles.reportRhythmCardAccent,
                    ]}
                  >
                    <View style={styles.reportMetricIconRow}>
                      <Ionicons
                        name="speedometer-outline"
                        size={22}
                        color={
                          reportRhythmState === "late" ? "#FF5E57" : "#20C06F"
                        }
                      />
                      <View style={styles.reportMetricCopy}>
                        <Text style={styles.reportRhythmValue}>
                          Rythme : {formatCompactNumber(reportRhythmTarget)}
                        </Text>
                        <Text style={styles.reportMetricLabel}>
                          Attendu maintenant
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.reportRhythmBadge,
                          reportRhythmState === "late"
                            ? styles.reportRhythmBadgeAlert
                            : styles.reportRhythmBadgeGood,
                        ]}
                      >
                        <Text
                          style={[
                            styles.reportRhythmBadgeText,
                            reportRhythmState === "late"
                              ? styles.reportRhythmBadgeTextAlert
                              : styles.reportRhythmBadgeTextGood,
                          ]}
                        >
                          {reportRhythmLabel}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.reportRhythmDetail}>
                      {reportRhythmState === "late"
                        ? `Realise ${formatCompactNumber(reportTotalHits)} - Retard ${formatCompactNumber(Math.abs(reportRhythmDelta))}`
                        : reportRhythmState === "over"
                          ? `Realise ${formatCompactNumber(reportTotalHits)} - Avance ${formatCompactNumber(reportRhythmDelta)}`
                          : `Realise ${formatCompactNumber(reportTotalHits)} - Pile au rythme`}
                    </Text>
                  </View>

                  <View style={styles.reportMetricGrid}>
                    <View
                      style={[
                        styles.reportMetricCard,
                        reportProgressState === "late"
                          ? styles.reportMetricCardAlert
                          : styles.reportMetricCardAccent,
                      ]}
                    >
                      <Text style={styles.reportMetricValue}>
                        {formatCompactNumber(reportProgressValue)}
                      </Text>
                      <Text style={styles.reportMetricLabel}>
                        {reportProgressLabel}
                      </Text>
                    </View>
                    <View style={styles.reportMetricCard}>
                      <View style={styles.reportMetricIconRow}>
                        <Ionicons
                          name="time-outline"
                          size={22}
                          color="#4D7CFE"
                        />
                        <View style={styles.reportMetricCopy}>
                          <Text style={styles.reportMetricHeadline}>
                            {nextSessionLabel}
                          </Text>
                          <Text style={styles.reportMetricLabel}>
                            Prochaine seance
                          </Text>
                        </View>
                      </View>
                    </View>
                    <View style={styles.reportMetricCard}>
                      <View style={styles.reportMetricIconRow}>
                        <Ionicons
                          name="sync-outline"
                          size={22}
                          color="#4D7CFE"
                        />
                        <View style={styles.reportMetricCopy}>
                          <Text style={styles.reportMetricValueSmall}>
                            {formatCompactNumber(
                              Math.max(targetIntervals - reportTotalHits, 0),
                            )}
                          </Text>
                          <Text style={styles.reportMetricLabel}>
                            Nbre rattrapage
                          </Text>
                        </View>
                      </View>
                    </View>
                    <View style={styles.reportMetricCard}>
                      <View style={styles.reportMetricIconRow}>
                        <Ionicons
                          name="hourglass-outline"
                          size={22}
                          color="#FF9E2C"
                        />
                        <View style={styles.reportMetricCopy}>
                          <Text style={styles.reportMetricHeadline}>
                            {longestAction
                              ? `${formatCompactNumber(longestAction.valueSnapshot ?? 0)} (${formatCompactDuration(longestAction.durationSeconds ?? 0)})`
                              : `0 (${formatCompactDuration(0)})`}
                          </Text>
                          <Text style={styles.reportMetricLabel}>
                            Plus longue session
                          </Text>
                        </View>
                      </View>
                    </View>
                  </View>

                  <View style={styles.reportSessionsCard}>
                    <View style={styles.reportSectionHeader}>
                      <Ionicons name="time-outline" size={16} color="#FF4D7D" />
                      <Text style={styles.reportSectionTitle}>
                        Historique des pauses
                      </Text>
                      <View style={styles.reportBadge}>
                        <Text style={styles.reportBadgeText}>
                          {reportActions.length}
                        </Text>
                      </View>
                    </View>

                    {reportActions.length ? (
                      reportActions.map((action, index) => (
                        <View
                          key={getActionRenderKey(action, index)}
                          style={styles.reportPauseRow}
                        >
                          <View style={styles.reportPauseStatusWrap}>
                            <View
                              style={[
                                styles.reportPauseStatusIcon,
                                action.type === "pause" &&
                                  styles.reportPauseStatusIconActive,
                              ]}
                            >
                              <Ionicons
                                name={
                                  action.type === "pause"
                                    ? "checkmark"
                                    : "ellipsis-horizontal"
                                }
                                size={18}
                                color={
                                  action.type === "pause"
                                    ? "#FF4D7D"
                                    : "#D7DCEA"
                                }
                              />
                            </View>
                            {index < reportActions.length - 1 ? (
                              <View style={styles.reportPauseDivider} />
                            ) : null}
                          </View>

                          <View style={styles.reportPauseContent}>
                            <View style={styles.reportPauseTopRow}>
                              <Text style={styles.reportPauseRange}>
                                {formatClockTime(action.timestamp)}
                              </Text>
                              <Text style={styles.reportPauseValue}>
                                {formatCompactNumber(action.valueSnapshot ?? 0)}
                              </Text>
                            </View>
                            <Text style={styles.reportPauseMeta}>
                              Duree :{" "}
                              {formatCompactDuration(
                                action.durationSeconds ?? 0,
                              )}
                            </Text>
                            <Text style={styles.reportPauseMessage}>
                              Message : {action.label || "Pause"}
                            </Text>
                          </View>
                        </View>
                      ))
                    ) : (
                      <Text style={styles.reportEmpty}>
                        Aucune pause enregistree pour le moment.
                      </Text>
                    )}
                  </View>

                  <View style={styles.reportObservationCard}>
                    <View style={styles.reportObservationHeader}>
                      <Ionicons
                        name="chatbubble-outline"
                        size={14}
                        color="#DCE3EE"
                      />
                      <Text style={styles.reportObservationTitle}>
                        Observation :
                      </Text>
                    </View>
                    <TextInput
                      value={reportNote}
                      onChangeText={setReportNote}
                      multiline
                      placeholder="Rien à signaler"
                      placeholderTextColor={chronoColors.subtle}
                      style={styles.reportObservationInput}
                    />
                  </View>

                  <Pressable
                    accessibilityLabel="Enregistrer le reporting"
                    onPress={() => {
                      void confirmReportSave();
                    }}
                    disabled={saving}
                    style={[
                      styles.reportFooterButton,
                      saving && styles.saveActionDisabled,
                    ]}
                  >
                    {saving ? (
                      <ActivityIndicator size="small" color="#0E1713" />
                    ) : (
                      <>
                        <Ionicons
                          name="save-outline"
                          size={18}
                          color="#0E1713"
                        />
                        <Text style={styles.reportFooterButtonText}>
                          Enregistrer
                        </Text>
                      </>
                    )}
                  </Pressable>
                </ScrollView>
              </View>
            </KeyboardAvoidingView>
          </View>
        </Modal>
      </View>
    </ScreenContainer>
  );
}

function ChronocomptaDial({
  displaySeconds,
  running,
  ringProgress,
  accentColor,
  size = 280,
  variant = "ring",
  onVariantChange,
}: {
  displaySeconds: number;
  running: boolean;
  ringProgress: number;
  accentColor: string;
  size?: number;
  variant?: "ring" | "flip";
  onVariantChange?: () => void;
}) {
  const doubleTapTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const lastTapAtRef = useRef(0);

  useEffect(() => {
    return () => {
      if (doubleTapTimeoutRef.current) {
        clearTimeout(doubleTapTimeoutRef.current);
      }
    };
  }, []);

  const handleDialPress = () => {
    if (!onVariantChange) return;

    const now = Date.now();
    if (now - lastTapAtRef.current <= 280) {
      if (doubleTapTimeoutRef.current) {
        clearTimeout(doubleTapTimeoutRef.current);
        doubleTapTimeoutRef.current = null;
      }
      lastTapAtRef.current = 0;
      onVariantChange();
      return;
    }

    lastTapAtRef.current = now;
    if (doubleTapTimeoutRef.current) {
      clearTimeout(doubleTapTimeoutRef.current);
    }
    doubleTapTimeoutRef.current = setTimeout(() => {
      lastTapAtRef.current = 0;
      doubleTapTimeoutRef.current = null;
    }, 280);
  };

  const panResponder = PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) =>
      Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy),
    onPanResponderRelease: (_, g) => {
      if (Math.abs(g.dx) > 40) {
        if (doubleTapTimeoutRef.current) {
          clearTimeout(doubleTapTimeoutRef.current);
          doubleTapTimeoutRef.current = null;
        }
        lastTapAtRef.current = 0;
        onVariantChange?.();
      }
    },
  });

  const stateLabel = running ? "Palier en cours" : "En pause";

  if (variant === "flip") {
    const mins = Math.floor(displaySeconds / 60);
    const secs = displaySeconds % 60;
    const cardHeight = size * 0.42;
    return (
      <Pressable
        accessibilityRole="button"
        onPress={handleDialPress}
        style={styles.dialPressable}
      >
        <View style={styles.dialWrap} {...panResponder.panHandlers}>
          <View
            style={[
              styles.flipWrap,
              styles.flipWrapRaised,
              { height: size * 0.55 },
            ]}
          >
            <FlipCard
              value={String(mins).padStart(2, "0")}
              accentColor={accentColor}
              height={cardHeight}
            />
            <Text style={[styles.flipSeparator, { color: accentColor }]}>
              :
            </Text>
            <FlipCard
              value={String(secs).padStart(2, "0")}
              accentColor={accentColor}
              height={cardHeight}
            />
          </View>
        </View>
      </Pressable>
    );
  }

  const strokeWidth = 16;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset =
    circumference * (1 - Math.min(1, Math.max(0, ringProgress)));
  const timerFontSize = Math.min(64, size * 0.22);

  return (
    <Pressable
      accessibilityRole="button"
      onPress={handleDialPress}
      style={styles.dialPressable}
    >
      <View style={styles.dialWrap} {...panResponder.panHandlers}>
        <Svg width={size} height={size} style={styles.dialSvg}>
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#232B39"
            strokeWidth={strokeWidth}
          />
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={accentColor}
            strokeWidth={strokeWidth}
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        </Svg>
        <View style={styles.dialCenter}>
          <Text
            style={[
              styles.timerText,
              {
                fontSize: timerFontSize,
                lineHeight: timerFontSize * 1.02,
                textAlign: "center",
              },
            ]}
          >
            {formatCompactDuration(displaySeconds)}
          </Text>
          <Text style={styles.dialState}>{stateLabel}</Text>
        </View>
      </View>
    </Pressable>
  );
}

function FlipCard({
  value,
  accentColor,
  height,
}: {
  value: string;
  accentColor: string;
  height: number;
}) {
  const fontSize = height * 0.55;
  const halfH = height / 2;
  return (
    <View style={[styles.flipCard, { height, width: height * 0.9 }]}>
      <View style={[styles.flipCardTop, { height: halfH }]}>
        <Text
          style={[
            styles.flipNumber,
            {
              fontSize,
              lineHeight: height,
              color: accentColor,
              letterSpacing: -1,
            },
          ]}
        >
          {value}
        </Text>
      </View>
      <View style={styles.flipDivider} />
      <View style={[styles.flipCardBottom, { height: halfH }]}>
        <Text
          style={[
            styles.flipNumber,
            {
              fontSize,
              lineHeight: height,
              color: accentColor,
              letterSpacing: -1,
              marginTop: -halfH,
            },
          ]}
        >
          {value}
        </Text>
      </View>
    </View>
  );
}

function createAction(
  type: ExecutionAction["type"],
  label: string,
  valueSnapshot: number,
  durationSeconds: number,
): ExecutionAction {
  return {
    id: createId("action"),
    type,
    timestamp: new Date().toISOString(),
    label,
    valueSnapshot,
    durationSeconds,
  };
}

function getActionIdentity(action: ExecutionAction) {
  return [
    action.id,
    action.type,
    action.timestamp,
    action.label,
    action.valueSnapshot ?? "",
    action.durationSeconds ?? "",
  ].join("|");
}

function getActionRenderKey(action: ExecutionAction, index: number) {
  return `${getActionIdentity(action)}-${index}`;
}

function getUniqueActions(actions: ExecutionAction[]) {
  const seen = new Set<string>();
  return actions.filter((action) => {
    const identity = getActionIdentity(action);
    if (seen.has(identity)) return false;
    seen.add(identity);
    return true;
  });
}

function formatCompactDuration(totalSeconds: number) {
  const safeSeconds = Math.max(0, totalSeconds);
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;

  if (hours > 0) {
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }

  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function getDateRangeDurationDays(startDate: string, endDate: string) {
  const start = dateKeyToDate(startDate);
  const end = dateKeyToDate(endDate);
  const dayMs = 24 * 60 * 60 * 1000;
  return Math.max(1, Math.floor((end.getTime() - start.getTime()) / dayMs) + 1);
}

function formatCompactNumber(value: number) {
  if (!Number.isFinite(value)) return "0";
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toFixed(2).replace(/\.?0+$/, "");
}

function formatFrenchOrdinal(value: number) {
  return value === 1 ? "1er" : `${value}e`;
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: chronoColors.background,
    flex: 1,
    marginHorizontal: -spacing.lg,
    paddingHorizontal: 14,
  },
  closeButton: {
    alignItems: "center",
    backgroundColor: "#121822",
    borderColor: "#303847",
    borderRadius: 999,
    borderWidth: 1,
    height: 48,
    justifyContent: "center",
    width: 48,
  },
  screenHeader: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
    justifyContent: "space-between",
    paddingBottom: 8,
  },
  content: {
    gap: 14,
    paddingBottom: 24,
  },
  contentCentered: {
    flexGrow: 1,
    justifyContent: "flex-end",
  },
  hero: {
    alignItems: "center",
    backgroundColor: "transparent",
    borderRadius: 0,
    borderWidth: 0,
    gap: 10,
    paddingHorizontal: 0,
    paddingVertical: 0,
  },
  dailySummary: {
    display: "none",
  },
  screenHeaderSummary: {
    color: chronoColors.subtle,
    fontSize: 14,
    fontWeight: "600",
    flex: 1,
    textAlign: "left",
  },
  dialPressable: {
    width: "100%",
  },
  dialWrap: {
    alignItems: "center",
    justifyContent: "center",
    transform: [{ translateY: -60 }],
    width: "100%",
  },
  dialSvg: {},
  dialCenter: {
    alignItems: "center",
    justifyContent: "center",
    position: "absolute",
  },
  timerText: {
    color: chronoColors.text,
    fontWeight: "800",
    letterSpacing: -1.5,
  },
  dialState: {
    color: chronoColors.subtle,
    fontSize: 14,
    marginTop: 6,
  },
  adjustRow: {
    flexDirection: "row",
    gap: 12,
    justifyContent: "center",
    transform: [{ translateY: -50 }],
  },
  adjustRowFlip: {
    justifyContent: "space-between",
    transform: [{ translateY: 0 }],
  },
  adjustButton: {
    backgroundColor: "#1E2530",
    borderColor: "#B4A9B1",
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 22,
    paddingVertical: 12,
  },
  adjustButtonLeft: {
    transform: [{ translateX: -60 }],
  },
  adjustButtonRight: {
    transform: [{ translateX: 60 }],
  },
  adjustButtonText: {
    color: chronoColors.subtle,
    fontSize: 15,
    fontWeight: "600",
  },
  progressLabel: {
    color: chronoColors.subtle,
    fontSize: 14,
    fontWeight: "600",
    textAlign: "center",
  },
  intervalDotsRow: {
    alignItems: "center",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    justifyContent: "center",
  },
  intervalDot: {
    backgroundColor: "#353D4A",
    borderRadius: 999,
    height: 10,
    width: 10,
  },
  intervalDotCurrent: {
    width: 22,
  },
  primaryControl: {
    alignItems: "center",
    borderRadius: 999,
    justifyContent: "center",
    minHeight: 58,
    paddingHorizontal: 18,
  },
  primaryControlFlexible: {
    flex: 1,
  },
  primaryControlStandalone: {
    width: "100%",
  },
  primaryControlText: {
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "800",
  },
  primaryActionsRow: {
    flexDirection: "row",
    gap: 10,
    width: "100%",
  },
  iconActionButton: {
    alignItems: "center",
    borderRadius: 999,
    height: 58,
    justifyContent: "center",
    width: 58,
  },
  iconActionButtonMuted: {
    backgroundColor: "#1A2030",
    borderColor: "#2D3848",
    borderWidth: 1,
  },
  iconActionButtonSave: {
    backgroundColor: "#18CC7B",
  },
  pauseNoteOverlay: {
    backgroundColor: "rgba(7, 10, 14, 0.48)",
    flex: 1,
  },
  pauseNoteBackdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  pauseNoteKAV: {
    bottom: 0,
    left: 0,
    position: "absolute",
    right: 0,
  },
  pauseNoteCard: {
    backgroundColor: "#202530",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    gap: 14,
    paddingBottom: 32,
    paddingHorizontal: 12,
    paddingTop: 18,
  },
  pauseNoteTitle: {
    color: "#F3F5F8",
    fontSize: 22,
    fontWeight: "800",
  },
  pauseNoteHint: {
    color: "#AEB7C7",
    fontSize: 16,
    lineHeight: 22,
  },
  pauseNoteInput: {
    backgroundColor: "#111821",
    borderColor: "#2D3441",
    borderRadius: 14,
    borderWidth: 1,
    color: "#F3F5F8",
    fontSize: 15,
    minHeight: 200,
    paddingHorizontal: 14,
    paddingTop: 14,
    textAlignVertical: "top",
  },
  pauseNoteActions: {
    flexDirection: "row",
    gap: 10,
  },
  pauseNoteButton: {
    alignItems: "center",
    borderRadius: 14,
    flex: 1,
    justifyContent: "center",
    minHeight: 50,
  },
  pauseNoteButtonMuted: {
    backgroundColor: "#111821",
    borderColor: "#2D3441",
    borderWidth: 1,
  },
  pauseNoteButtonAccent: {
    backgroundColor: "#18B979",
  },
  pauseNoteButtonText: {
    color: "#F3F5F8",
    fontSize: 16,
    fontWeight: "800",
  },
  pauseNoteButtonTextDark: {
    color: "#061811",
  },
  reportOverlay: {
    backgroundColor: "rgba(7, 10, 14, 0.48)",
    flex: 1,
  },
  reportBackdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  reportKAV: {
    bottom: 0,
    left: 0,
    maxHeight: "96%",
    position: "absolute",
    right: 0,
  },
  reportCard: {
    backgroundColor: "#202530",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 12,
    paddingTop: 12,
  },
  reportScrollContent: {
    gap: 12,
    paddingBottom: 18,
  },
  reportHeaderCard: {
    backgroundColor: "#151A22",
    borderColor: "#2D3441",
    borderRadius: 18,
    borderWidth: 1,
    gap: 10,
    padding: 14,
  },
  reportHeaderTopRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  reportEyebrow: {
    color: "#8E98A9",
    fontSize: 12,
    fontWeight: "800",
    textTransform: "uppercase",
  },
  reportDateRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 6,
  },
  reportDateText: {
    color: "#B9C4D7",
    fontSize: 12,
    fontWeight: "700",
  },
  reportTitle: {
    color: "#F3F5F8",
    fontSize: 20,
    fontWeight: "800",
  },
  reportSubtitle: {
    color: "#AEB7C7",
    fontSize: 14,
    fontWeight: "700",
  },
  reportPrimaryCard: {
    alignItems: "center",
    backgroundColor: "#151A22",
    borderColor: "#2D3441",
    borderRadius: 18,
    borderWidth: 1,
    gap: 6,
    padding: 16,
  },
  reportPrimaryValue: {
    color: "#F3F5F8",
    fontSize: 38,
    fontWeight: "900",
  },
  reportPrimaryMeta: {
    color: "#AEB7C7",
    fontSize: 13,
    fontWeight: "700",
  },
  reportTotalCard: {
    backgroundColor: "#151A22",
    borderColor: "#2D3441",
    borderRadius: 16,
    borderWidth: 1,
    gap: 10,
    padding: 14,
  },
  reportTotalRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  reportTotalCurrent: {
    color: "#F3F5F8",
    fontSize: 22,
    fontWeight: "900",
  },
  reportTotalCurrentGood: {
    color: "#4CE08B",
  },
  reportTotalCurrentLate: {
    color: "#FF5E57",
  },
  reportTotalTarget: {
    color: "#8E98A9",
    fontSize: 14,
    fontWeight: "800",
  },
  reportProgressTrack: {
    backgroundColor: "#101722",
    borderRadius: 999,
    height: 8,
    overflow: "hidden",
  },
  reportProgressSegment: {
    borderRadius: 999,
    bottom: 0,
    position: "absolute",
    top: 0,
  },
  reportProgressSegmentGood: {
    backgroundColor: "#20C06F",
    left: 0,
  },
  reportProgressSegmentLate: {
    backgroundColor: "#FF5E57",
    left: 0,
  },
  reportProgressSegmentOverflow: {
    backgroundColor: "#F59E0B",
  },
  reportProgressBoundary: {
    backgroundColor: "#F3F5F8",
    borderRadius: 999,
    bottom: -2,
    marginLeft: -1,
    opacity: 0.95,
    position: "absolute",
    top: -2,
    width: 2,
  },
  reportMetricGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  reportMetricCard: {
    backgroundColor: "#151A22",
    borderColor: "#2D3441",
    borderRadius: 16,
    borderWidth: 1,
    justifyContent: "center",
    minHeight: 88,
    padding: 12,
    width: "48%",
  },
  reportMetricCardAccent: {
    backgroundColor: "#1E3A2D",
    borderColor: "#20C06F",
  },
  reportMetricCardAlert: {
    backgroundColor: "#3A1D22",
    borderColor: "#FF5E57",
  },
  reportMetricValue: {
    color: "#F3F5F8",
    fontSize: 28,
    fontWeight: "900",
  },
  reportMetricValueSmall: {
    color: "#F3F5F8",
    fontSize: 22,
    fontWeight: "900",
  },
  reportMetricLabel: {
    color: "#AEB7C7",
    fontSize: 12,
    fontWeight: "800",
  },
  reportMetricHeadline: {
    color: "#F3F5F8",
    fontSize: 14,
    fontWeight: "800",
  },
  reportMetricIconRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
  },
  reportMetricCopy: {
    flex: 1,
    gap: 3,
  },
  reportRhythmCard: {
    backgroundColor: "#151A22",
    borderRadius: 18,
    borderWidth: 1,
    gap: 10,
    padding: 14,
  },
  reportRhythmCardAccent: {
    backgroundColor: "#1E3A2D",
    borderColor: "#20C06F",
  },
  reportRhythmCardAlert: {
    backgroundColor: "#3A1D22",
    borderColor: "#FF5E57",
  },
  reportRhythmValue: {
    color: "#F3F5F8",
    fontSize: 20,
    fontWeight: "900",
  },
  reportRhythmBadge: {
    alignItems: "center",
    borderRadius: 999,
    justifyContent: "center",
    minWidth: 84,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  reportRhythmBadgeGood: {
    backgroundColor: "rgba(32, 192, 111, 0.14)",
  },
  reportRhythmBadgeAlert: {
    backgroundColor: "rgba(255, 94, 87, 0.14)",
  },
  reportRhythmBadgeText: {
    fontSize: 12,
    fontWeight: "900",
  },
  reportRhythmBadgeTextGood: {
    color: "#20C06F",
  },
  reportRhythmBadgeTextAlert: {
    color: "#FF5E57",
  },
  reportRhythmDetail: {
    color: "#B9C4D7",
    fontSize: 12,
    fontWeight: "700",
  },
  reportSessionsCard: {
    backgroundColor: "#151A22",
    borderColor: "#2D3441",
    borderRadius: 18,
    borderWidth: 1,
    gap: 12,
    padding: 14,
  },
  reportSectionHeader: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
  },
  reportSectionTitle: {
    color: "#F3F5F8",
    flex: 1,
    fontSize: 16,
    fontWeight: "800",
  },
  reportBadge: {
    alignItems: "center",
    backgroundColor: "rgba(255, 77, 125, 0.14)",
    borderRadius: 999,
    justifyContent: "center",
    minWidth: 30,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  reportBadgeText: {
    color: "#FF4D7D",
    fontSize: 12,
    fontWeight: "900",
  },
  reportPauseRow: {
    flexDirection: "row",
    gap: 10,
  },
  reportPauseStatusWrap: {
    alignItems: "center",
    width: 34,
  },
  reportPauseStatusIcon: {
    alignItems: "center",
    backgroundColor: "#202530",
    borderColor: "#2D3441",
    borderRadius: 999,
    borderWidth: 1,
    height: 32,
    justifyContent: "center",
    width: 32,
  },
  reportPauseStatusIconActive: {
    borderColor: "#FF4D7D",
  },
  reportPauseDivider: {
    backgroundColor: "#2D3441",
    flex: 1,
    marginVertical: 4,
    width: 1,
  },
  reportPauseContent: {
    flex: 1,
    gap: 5,
    paddingBottom: 10,
  },
  reportPauseTopRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  reportPauseRange: {
    color: "#F3F5F8",
    fontSize: 14,
    fontWeight: "800",
  },
  reportPauseValue: {
    color: "#FF4D7D",
    fontSize: 14,
    fontWeight: "900",
  },
  reportPauseMeta: {
    color: "#AEB7C7",
    fontSize: 12,
    fontWeight: "700",
  },
  reportPauseMessage: {
    color: "#DCE3EE",
    fontSize: 13,
    lineHeight: 18,
  },
  reportEmpty: {
    color: "#AEB7C7",
    fontSize: 14,
  },
  reportObservationCard: {
    backgroundColor: "#151A22",
    borderColor: "#2D3441",
    borderRadius: 18,
    borderWidth: 1,
    gap: 10,
    padding: 14,
  },
  reportObservationHeader: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
  },
  reportObservationTitle: {
    color: "#F3F5F8",
    fontSize: 15,
    fontWeight: "800",
  },
  reportObservationInput: {
    backgroundColor: "#101722",
    borderColor: "#2D3441",
    borderRadius: 14,
    borderWidth: 1,
    color: "#F3F5F8",
    minHeight: 110,
    paddingHorizontal: 14,
    paddingTop: 12,
    textAlignVertical: "top",
  },
  reportFooterButton: {
    alignItems: "center",
    backgroundColor: "#20C06F",
    borderRadius: 14,
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    minHeight: 52,
  },
  reportFooterButtonText: {
    color: "#0E1713",
    fontSize: 16,
    fontWeight: "900",
  },
  saveActionDisabled: {
    opacity: 0.6,
  },
  historyCard: {
    //backgroundColor: "#1C1820",
    borderColor: "#3A3238",
    borderRadius: 24,
    borderWidth: 1,
    gap: 14,
    marginTop: 4,
    padding: 16,
  },
  historyTitle: {
    color: chronoColors.text,
    fontSize: 18,
    fontWeight: "800",
  },
  pauseItemCard: {
    alignItems: "center",
    backgroundColor: "#2A242B",
    borderColor: "#423642",
    borderRadius: 20,
    borderWidth: 1,
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  pauseIconWrap: {
    alignItems: "center",
    borderColor: "#FF4D7D",
    borderRadius: 999,
    borderWidth: 1.5,
    height: 44,
    justifyContent: "center",
    width: 44,
  },
  pauseDivider: {
    backgroundColor: "#FF4D7D",
    height: 42,
    width: 1.5,
  },
  pauseCopy: {
    flex: 1,
    gap: 2,
  },
  pauseValue: {
    color: chronoColors.text,
    fontSize: 18,
    fontWeight: "800",
  },
  pauseLabel: {
    color: chronoColors.text,
    fontSize: 13,
    fontWeight: "700",
  },
  pauseMeta: {
    color: chronoColors.subtle,
    fontSize: 12,
  },
  emptyHistory: {
    color: chronoColors.subtle,
    fontSize: 14,
  },
  historyItemWrap: {
    marginTop: 6,
    gap: 2,
  },
  historyItem: {
    color: chronoColors.text,
    fontSize: 14,
    lineHeight: 22,
  },
  historyItemComment: {
    color: chronoColors.subtle,
    fontSize: 12,
    fontStyle: "italic",
    lineHeight: 18,
    paddingLeft: 12,
  },
  dialVariantDots: {
    alignItems: "center",
    flexDirection: "row",
    gap: 6,
    justifyContent: "center",
    marginTop: -4,
  },
  dialVariantDot: {
    backgroundColor: "#353D4A",
    borderRadius: 999,
    height: 6,
    width: 6,
  },
  dialVariantDotActive: {
    backgroundColor: chronoColors.subtle,
    width: 14,
  },
  flipWrap: {
    alignItems: "center",
    flexDirection: "row",
    gap: 14,
    justifyContent: "center",
    marginTop: 60,
  },
  flipWrapRaised: {
    transform: [{ translateY: 20 }],
  },
  flipCard: {
    backgroundColor: "#151B26",
    borderColor: "#252E3E",
    borderRadius: 16,
    borderWidth: 1,
    overflow: "hidden",
  },
  flipCardTop: {
    alignItems: "center",
    overflow: "hidden",
    width: "100%",
  },
  flipCardBottom: {
    alignItems: "center",
    overflow: "hidden",
    width: "100%",
  },
  flipNumber: {
    fontWeight: "800",
    letterSpacing: -2,
    textAlign: "center",
    width: "100%",
  },
  flipDivider: {
    backgroundColor: "#0A0E16",
    height: 2,
    width: "100%",
  },
  flipSeparator: {
    fontSize: 48,
    fontWeight: "800",
    lineHeight: 56,
    marginBottom: 8,
  },
});
