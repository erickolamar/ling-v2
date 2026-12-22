import { Ionicons } from '@expo/vector-icons';
import { usesStandardPath } from '@/utils/lingActions';
import { useExecutionParams, useIsEmbeddedExecution } from '@/utils/embeddedExecution';
import { subscribeFusion } from '@/utils/fusionClock';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MusicButton, useConcentrationMusic } from '@/components/ConcentrationMusic';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import Svg, { Circle, Line } from 'react-native-svg';

import {
  saveExecution,
  subscribeExecutionsForTask,
  subscribeTaskById,
} from '@/services/tasksService';
import {
  computeChronocomptaTargetCount,
  getElapsedRhythmTarget,
  type Execution,
  type ExecutionAction,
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

const ADJUST_MINUTES = 5;

function pad(value: number) {
  return String(value).padStart(2, '0');
}

function formatTimer(seconds: number) {
  const safe = Math.max(0, Math.ceil(seconds));
  return `${pad(Math.floor(safe / 60))}:${pad(safe % 60)}`;
}

function formatMinutesLabel(seconds: number) {
  const minutes = Math.max(0, Math.round(seconds / 60));
  return `${minutes} min`;
}

function formatClock(date: Date) {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatDurationLabel(seconds: number) {
  const safe = Math.max(0, Math.round(seconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  if (hours > 0) return `${hours} h ${pad(minutes)}`;
  return `${minutes} min`;
}

function createAction(
  type: ExecutionAction['type'],
  label: string,
  valueSnapshot: number,
  durationSeconds: number,
): ExecutionAction {
  return {
    id: `action-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    type,
    timestamp: new Date().toISOString(),
    label,
    valueSnapshot,
    durationSeconds,
  };
}

export default function ChronocomptaScreenV2() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { taskId } = useExecutionParams<{ taskId: string }>();
  const embeddedRun = useIsEmbeddedExecution();

  const [task, setTask] = useState<Task | null>(null);
  const [todayExecutions, setTodayExecutions] = useState<Execution[]>([]);
  const [elapsed, setElapsed] = useState(0);
  const [completedHits, setCompletedHits] = useState(0);
  const [hasStarted, setHasStarted] = useState(false);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    const activation = activateKeepAwakeAsync('ling-chronocompta').catch(() => {});
    return () => {
      void activation.then(() => deactivateKeepAwake('ling-chronocompta')).catch(() => {});
    };
  }, [running]);
  const music = useConcentrationMusic(running);
  const [actionHistory, setActionHistory] = useState<ExecutionAction[]>([]);
  const [pauseNoteVisible, setPauseNoteVisible] = useState(false);
  const [pauseNoteDraft, setPauseNoteDraft] = useState('');
  const [reportVisible, setReportVisible] = useState(false);
  const [reportNote, setReportNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const startRef = useRef<number | null>(null);
  const lastHitsRef = useRef(0);
  const sessionStartHitsRef = useRef(0);
  const savedDurationRef = useRef(0);
  const hydratedRef = useRef(false);
  const pendingPauseRef = useRef<{ durationSeconds: number; hits: number } | null>(null);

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
  const configuredTargetIntervals = task
    ? task.valueConfig.pointageTarget ??
      computeChronocomptaTargetCount(
        task.targetValue ?? 0,
        task.valueConfig.chronocomptaStartHours ?? 0,
        stepMinutes,
      )
    : 0;
  const dailyTarget = Math.max(1, Math.ceil((configuredTargetIntervals || 1) / durationDays));

  const hits = completedHits;
  const sessionHits = Math.max(0, hits - sessionStartHitsRef.current);
  const totalDurationSeconds = hits * stepSeconds + Math.round(elapsed);
  const sessionDurationSeconds = Math.max(
    0,
    totalDurationSeconds - savedDurationRef.current,
  );
  const intervalElapsed = Math.min(Math.round(elapsed), stepSeconds);
  const remainingSeconds =
    intervalElapsed <= 0 ? stepSeconds : Math.max(0, stepSeconds - intervalElapsed);
  const remainingRatio = stepSeconds > 0 ? remainingSeconds / stepSeconds : 0;
  const todayMinutes = Math.round(totalDurationSeconds / 60);
  const isReady = !hasStarted && !running && hits === 0 && Math.round(elapsed) === 0;
  const statusLabel = running
    ? 'Palier en cours'
    : hasStarted
      ? elapsed > 0
        ? 'En pause'
        : 'Prêt à reprendre'
      : 'Prêt à démarrer';
  const primaryLabel = running ? 'Pause' : hasStarted ? 'Reprendre' : 'Démarrer';
  const progressPercent =
    dailyTarget > 0 ? Math.min(100, Math.round((hits / dailyTarget) * 100)) : 0;

  const rhythmTarget = task ? getElapsedRhythmTarget(task, new Date()) : 0;
  const rhythmDelta = hits - rhythmTarget;
  const rhythmLabel =
    rhythmDelta < 0 ? 'En retard' : rhythmDelta > 0 ? 'En avance' : 'À jour';
  const nextSessionShift = getChronocomptaNextSessionShiftHours(rhythmDelta);
  const nextSession = task
    ? formatChronocomptaNextSessionLabel(
        task.reminders?.[0],
        new Date(),
        nextSessionShift,
        stepMinutes,
      )
    : '';

  useEffect(() => {
    if (!taskId) return undefined;
    const unsubscribe = subscribeTaskById(
      taskId,
      (data) => {
        setTask(data ?? null);
        setLoading(false);
      },
      (serviceError) => {
        logAppError('ChronocomptaScreenV2.task', serviceError);
        setError(serviceError.message);
        setLoading(false);
      },
    );
    return unsubscribe;
  }, [taskId]);

  useEffect(() => {
    if (!taskId || !task) return undefined;
    const unsubscribe = subscribeExecutionsForTask(
      taskId,
      (executions) => {
        const today = executions.filter(
          (item) => item.trackingType === 'chronocompta' && item.date === todayKey(),
        );
        setTodayExecutions(today);
        if (hydratedRef.current || running) return;
        if (!today.length) {
          hydratedRef.current = true;
          return;
        }

        const savedHits = today.reduce(
          (total, item) => total + (item.chronocomptaHits ?? item.value ?? 0),
          0,
        );
        const savedDuration = today.reduce(
          (total, item) => total + Math.max(0, item.durationSeconds ?? 0),
          0,
        );
        const carriedSeconds = Math.max(0, savedDuration - savedHits * stepSeconds);
        const carriedHits = Math.floor(carriedSeconds / stepSeconds);
        const partialElapsed = carriedSeconds % stepSeconds;
        const nextHits = savedHits + carriedHits;
        const history = today
          .flatMap((item) => item.actionHistory ?? [])
          .sort((left, right) => left.timestamp.localeCompare(right.timestamp));

        setCompletedHits(nextHits);
        setElapsed(partialElapsed);
        setHasStarted(nextHits > 0 || partialElapsed > 0 || history.length > 0);
        setActionHistory(history);
        lastHitsRef.current = nextHits;
        sessionStartHitsRef.current = savedHits;
        savedDurationRef.current = savedDuration;
        hydratedRef.current = true;
      },
      (serviceError) => logAppError('ChronocomptaScreenV2.executions', serviceError),
    );
    return unsubscribe;
  }, [running, stepSeconds, task, taskId]);

  useEffect(() => {
    if (!running) return undefined;
    const interval = setInterval(() => {
      if (!startRef.current) return;
      const nextElapsed = (Date.now() - startRef.current) / 1000;

      if (nextElapsed < stepSeconds) {
        setElapsed(nextElapsed);
        return;
      }

      const completedCycles = Math.max(1, Math.floor(nextElapsed / stepSeconds));
      const nextHits = lastHitsRef.current + completedCycles;
      const actions: ExecutionAction[] = [];
      for (
        let milestone = lastHitsRef.current + 1;
        milestone <= nextHits;
        milestone += 1
      ) {
        actions.push(
          createAction(
            'milestone',
            `Palier atteint : compteur = ${milestone}`,
            milestone,
            milestone * stepSeconds,
          ),
        );
      }
      if (lastHitsRef.current < dailyTarget && nextHits >= dailyTarget) {
        actions.push(
          createAction(
            'milestone',
            'Cible journalière atteinte',
            nextHits,
            nextHits * stepSeconds,
          ),
        );
      }

      setCompletedHits(nextHits);
      setHasStarted(true);
      setActionHistory((current) => [...current, ...actions]);
      lastHitsRef.current = nextHits;

      const nextIntervalElapsed = nextElapsed % stepSeconds;
      startRef.current = Date.now() - nextIntervalElapsed * 1000;
      setElapsed(nextIntervalElapsed);
    }, 250);
    return () => clearInterval(interval);
  }, [running, stepSeconds, dailyTarget]);

  const applyElapsed = (nextElapsed: number) => {
    const safeElapsed = Math.max(0, nextElapsed);
    setElapsed(safeElapsed);
    if (running) startRef.current = Date.now() - safeElapsed * 1000;
    else startRef.current = null;
  };

  const handleStartPause = () => {
    if (running) {
      const pauseElapsed = startRef.current
        ? (Date.now() - startRef.current) / 1000
        : elapsed;
      const safePauseElapsed = Math.min(Math.max(0, pauseElapsed), stepSeconds);
      const durationSeconds = hits * stepSeconds + Math.round(safePauseElapsed);
      startRef.current = null;
      pendingPauseRef.current = { durationSeconds, hits };
      setElapsed(safePauseElapsed);
      setRunning(false);
      setPauseNoteDraft('');
      if (task && !embeddedRun && usesStandardPath(task)) confirmPause(); else setPauseNoteVisible(true);
      return;
    }

    startRef.current = Date.now() - elapsed * 1000;
    setHasStarted(true);
    setRunning(true);
    setActionHistory((current) => [
      ...current,
      createAction(
        'start',
        'Chronocompta démarrée',
        hits,
        hits * stepSeconds + Math.round(elapsed),
      ),
    ]);
  };

  // Chronos liés : en exécution commune, un seul ordre démarre / met en pause ce chrono comptage.
  const fusionRef = useRef({ running: false, toggle: handleStartPause });
  fusionRef.current = { running, toggle: handleStartPause };
  useEffect(() => {
    if (!embeddedRun) return undefined;
    return subscribeFusion((command) => {
      const f = fusionRef.current;
      if (command === 'start' && !f.running) f.toggle();
      if (command === 'stop' && f.running) f.toggle();
    });
  }, [embeddedRun]);

  const confirmPause = () => {
    const pending = pendingPauseRef.current;
    const pauseHits = pending?.hits ?? hits;
    const durationSeconds =
      pending?.durationSeconds ?? pauseHits * stepSeconds + Math.round(elapsed);
    const label = pauseNoteDraft.trim() || 'Chronocompta mise en pause';
    setActionHistory((current) => [
      ...current,
      createAction('pause', label, pauseHits, durationSeconds),
    ]);
    pendingPauseRef.current = null;
    setPauseNoteDraft('');
    setPauseNoteVisible(false);
  };

  const handleReset = () => {
    Alert.alert(
      'Réinitialiser la séance',
      'Le compteur et le palier en cours seront remis à zéro. Les rapports déjà enregistrés sont conservés.',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Réinitialiser',
          style: 'destructive',
          onPress: () => {
            setRunning(false);
            applyElapsed(0);
            lastHitsRef.current = 0;
            setCompletedHits(0);
            setHasStarted(false);
            sessionStartHitsRef.current = 0;
            savedDurationRef.current = 0;
            setActionHistory((current) => [
              ...current,
              createAction('reset', 'Chronocompta réinitialisée', 0, 0),
            ]);
          },
        },
      ],
    );
  };

  const handleAdjustInterval = (deltaMinutes: number) => {
    const currentElapsed = Math.round(elapsed);
    const nextElapsed = Math.min(
      stepSeconds,
      Math.max(0, currentElapsed - deltaMinutes * 60),
    );
    setHasStarted(hits > 0 || nextElapsed > 0 || running);
    applyElapsed(nextElapsed);
    setActionHistory((current) => [
      ...current,
      createAction(
        'adjust',
        deltaMinutes > 0
          ? `${deltaMinutes} min ajoutées au minuteur`
          : `${Math.abs(deltaMinutes)} min retirées du minuteur`,
        hits,
        hits * stepSeconds + nextElapsed,
      ),
    ]);
  };

  const openReport = () => {
    // Parcours standard : la séance s'enregistre, l'observation se note dans le rapport d'exécution.
    if (task && !embeddedRun && usesStandardPath(task)) {
      if (!sessionHits && !sessionDurationSeconds) { Alert.alert('Rien à enregistrer', 'Démarre d’abord une séance.'); return; }
      void confirmReport();
      return;
    }
    setReportNote('');
    setReportVisible(true);
  };

  const confirmReport = async () => {
    if (!task || saving) return;
    const nextHistory = [
      ...actionHistory,
      createAction(
        'save',
        'Exécution sauvegardée',
        hits,
        totalDurationSeconds,
      ),
    ];
    setSaving(true);
    try {
      const saved = await saveExecution(task.id, {
        date: todayKey(),
        note: reportNote.trim(),
        durationSeconds: sessionDurationSeconds,
        value: sessionHits,
        chronocomptaHits: sessionHits,
        status: sessionHits > 0 ? 'done' : 'not_done',
        trackingType: 'chronocompta',
        actionHistory: nextHistory,
      });
      savedDurationRef.current += sessionDurationSeconds;
      sessionStartHitsRef.current = hits;
      setActionHistory(nextHistory);
      setReportVisible(false);
      router.replace((!embeddedRun && usesStandardPath(task)
        ? { pathname: '/reportDetail', params: { taskId: task.id, executionId: saved.id, saved: '1' } }
        : { pathname: '/ChronocomptaReportScreen', params: { taskId: task.id, executionId: saved.id } }) as never);
    } catch (serviceError) {
      logAppError('ChronocomptaScreenV2.save', serviceError);
      Alert.alert(
        'Erreur',
        serviceError instanceof Error
          ? serviceError.message
          : 'Enregistrement impossible.',
      );
    } finally {
      setSaving(false);
    }
  };

  const dialSize = running
    ? Math.max(240, Math.min((width || 390) - 32, (height || 760) * 0.5, 420))
    : Math.max(220, Math.min((width || 390) - 72, 320));
  const center = dialSize / 2;
  const radius = center - 18;
  const circumference = 2 * Math.PI * radius;
  const ticks = Array.from({ length: 40 }, (_, index) => index * 9);

  if (loading) {
    return (
      <View style={[styles.root, styles.center]}>
        <Text style={styles.loadingText}>Chargement de la Ling…</Text>
      </View>
    );
  }

  if (error || !task) {
    return (
      <View style={[styles.root, styles.center, { padding: 24 }]}>
        <Text style={styles.errorTitle}>Impossible de charger la Ling</Text>
        <Text style={styles.errorText}>{error ?? 'Ling introuvable.'}</Text>
        <Pressable style={styles.primaryButton} onPress={() => router.back()}>
          <Text style={styles.primaryLabel}>Retour</Text>
        </Pressable>
      </View>
    );
  }

  const historyRows: { label: string; meta: string }[] = [];
  todayExecutions.forEach((execution) => {
    const duration = Math.max(0, execution.durationSeconds ?? 0);
    const end = execution.createdAt ? new Date(execution.createdAt) : new Date();
    const start = new Date(end.getTime() - duration * 1000);
    historyRows.push({
      label: `${formatClock(start)} – ${formatClock(end)}`,
      meta: `${execution.chronocomptaHits ?? execution.value ?? 0} palier${(execution.chronocomptaHits ?? execution.value ?? 0) > 1 ? 's' : ''} · ${formatDurationLabel(duration)}`,
    });
  });
  if (sessionHits > 0 || sessionDurationSeconds >= 60) {
    const end = new Date();
    const start = new Date(end.getTime() - sessionDurationSeconds * 1000);
    historyRows.push({
      label: `${formatClock(start)} – ${formatClock(end)}`,
      meta: `Séance en cours · ${sessionHits} palier${sessionHits > 1 ? 's' : ''} · ${formatDurationLabel(sessionDurationSeconds)}`,
    });
  }

  return (
    <View style={styles.root}>
      <View style={[styles.topBar, { paddingTop: Math.max(insets.top, 10) }]}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={styles.iconButton}>
          <Ionicons name="chevron-back" size={24} color={palette.text} />
        </Pressable>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={styles.topTitle} numberOfLines={1}>
            {task.title}
          </Text>
          <Text style={styles.topSubtitle}>
            Objectif {task.valueConfig.chronocomptaStartHours ?? 0} h → {task.targetValue} h
          </Text>
        </View>
        <MusicButton music={music} />
        <Pressable onPress={openReport} hitSlop={12} style={styles.iconButton}>
          <Ionicons name="document-text-outline" size={22} color={palette.text} />
        </Pressable>
      </View>

      <ScrollView
        scrollEnabled={!running}
        bounces={false}
        overScrollMode="never"
        contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 24) + 24 }, running && { flexGrow: 1, justifyContent: 'center' }]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.todayLine}>
          Aujourd’hui : {todayMinutes} min • {hits} palier{hits > 1 ? 's' : ''}
        </Text>

        <View style={{ width: dialSize, height: dialSize, alignSelf: 'center', marginTop: 8 }}>
          <Svg width={dialSize} height={dialSize}>
            {ticks.map((angle) => {
              const radians = ((angle - 90) * Math.PI) / 180;
              const outer = radius + 16;
              const inner = radius + 9;
              return (
                <Line
                  key={angle}
                  x1={center + Math.cos(radians) * inner}
                  y1={center + Math.sin(radians) * inner}
                  x2={center + Math.cos(radians) * outer}
                  y2={center + Math.sin(radians) * outer}
                  stroke={palette.tick}
                  strokeWidth={2.5}
                  strokeLinecap="round"
                />
              );
            })}
            <Circle cx={center} cy={center} r={radius} stroke={palette.goldSoft} strokeWidth={5} fill="none" />
            <Circle
              cx={center}
              cy={center}
              r={radius}
              stroke={palette.gold}
              strokeWidth={5}
              fill="none"
              strokeLinecap="round"
              strokeDasharray={`${circumference} ${circumference}`}
              strokeDashoffset={circumference * (1 - remainingRatio)}
              rotation={-90}
              origin={`${center}, ${center}`}
            />
          </Svg>
          <View style={styles.dialCenter}>
            <Text style={styles.dialTime}>{formatTimer(remainingSeconds)}</Text>
            <Text style={styles.dialSubtitle}>{statusLabel}</Text>
          </View>
        </View>

        {running ? null : <>
        <View style={styles.adjustRow}>
          <Pressable
            style={styles.adjustButton}
            onPress={() => handleAdjustInterval(-ADJUST_MINUTES)}
            accessibilityLabel={`Retirer ${ADJUST_MINUTES} minutes`}
          >
            <Text style={styles.adjustLabel}>− {ADJUST_MINUTES} min</Text>
          </Pressable>
          <Pressable
            style={styles.adjustButton}
            onPress={() => handleAdjustInterval(ADJUST_MINUTES)}
            accessibilityLabel={`Ajouter ${ADJUST_MINUTES} minutes`}
          >
            <Text style={styles.adjustLabel}>+ {ADJUST_MINUTES} min</Text>
          </Pressable>
        </View>

        <Text style={styles.progressLabel}>Progression</Text>
        <View style={styles.progressRow}>
          <View style={styles.dots}>
            {Array.from({ length: Math.min(dailyTarget, 12) }, (_, index) => (
              <View
                key={index}
                style={[styles.dot, index < hits ? styles.dotDone : null]}
              />
            ))}
          </View>
          <Text style={styles.progressCount}>
            {hits} / {dailyTarget} paliers
          </Text>
        </View>
        <Text style={styles.progressMeta}>
          {progressPercent}% de la cible journalière · {formatDurationLabel(totalDurationSeconds)} converties
        </Text>

        </>}

        <Pressable
          style={[styles.primaryButton, running ? styles.primaryPause : null]}
          onPress={handleStartPause}
        >
          <Text style={styles.primaryLabel}>{primaryLabel}</Text>
        </Pressable>

        {running ? null : <>
        <View style={styles.secondaryRow}>
          <Pressable style={styles.secondaryButton} onPress={handleReset}>
            <Ionicons name="refresh-outline" size={18} color={palette.textSecondary} />
            <Text style={styles.secondaryLabel}>Réinitialiser</Text>
          </Pressable>
          <Pressable style={styles.secondaryButton} onPress={openReport}>
            <Ionicons name="checkmark-circle-outline" size={18} color={palette.green} />
            <Text style={[styles.secondaryLabel, { color: palette.green }]}>
              Enregistrer
            </Text>
          </Pressable>
        </View>

        <Text style={styles.historyTitle}>Historique</Text>
        {historyRows.length === 0 ? (
          <Text style={styles.historyEmpty}>Aucune séance enregistrée aujourd’hui.</Text>
        ) : (
          historyRows.map((row, index) => (
            <View key={`${row.label}-${index}`} style={styles.historyRow}>
              <View style={styles.historyBullet} />
              <View style={{ flex: 1 }}>
                <Text style={styles.historyLabel}>{row.label}</Text>
                <Text style={styles.historyMeta}>{row.meta}</Text>
              </View>
            </View>
          ))
        )}
        </>}
      </ScrollView>

      <Modal visible={pauseNoteVisible} transparent animationType="slide" onRequestClose={() => setPauseNoteVisible(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalOverlay}
        >
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>Ajouter une note</Text>
            <Text style={styles.sheetText}>
              Note de pause : {formatDurationLabel(hits * stepSeconds + Math.round(elapsed))} · {hits} palier(s)
            </Text>
            <TextInput
              value={pauseNoteDraft}
              onChangeText={setPauseNoteDraft}
              placeholder="Ex. pause, appel, fatigue…"
              placeholderTextColor={palette.textSecondary}
              style={styles.input}
              multiline
            />
            <View style={styles.sheetActions}>
              <Pressable style={styles.ghostButton} onPress={() => setPauseNoteVisible(false)}>
                <Text style={styles.ghostLabel}>Annuler</Text>
              </Pressable>
              <Pressable style={styles.sheetPrimary} onPress={confirmPause}>
                <Text style={styles.sheetPrimaryLabel}>Valider</Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal visible={reportVisible} transparent animationType="slide" onRequestClose={() => setReportVisible(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalOverlay}
        >
          <View style={styles.sheet}>
            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 520 }}>
              <Text style={styles.sheetTitle}>Rapport d’exécution</Text>
              <Text style={styles.sheetText}>
                {task.title} — {todayKey()}
              </Text>
              <View style={styles.reportGrid}>
                <View style={styles.reportCell}>
                  <Text style={styles.reportLabel}>Valeur de cette exécution</Text>
                  <Text style={styles.reportValue}>{sessionHits} palier{sessionHits > 1 ? 's' : ''}</Text>
                </View>
                <View style={styles.reportCell}>
                  <Text style={styles.reportLabel}>Durée constatée</Text>
                  <Text style={styles.reportValue}>{formatDurationLabel(sessionDurationSeconds)}</Text>
                </View>
                <View style={styles.reportCell}>
                  <Text style={styles.reportLabel}>Cumul journalier</Text>
                  <Text style={styles.reportValue}>{hits} / {dailyTarget} paliers</Text>
                </View>
                <View style={styles.reportCell}>
                  <Text style={styles.reportLabel}>Progression</Text>
                  <Text style={styles.reportValue}>{progressPercent} %</Text>
                </View>
              </View>
              <View style={styles.reportRow}>
                <Text style={styles.reportLabel}>Rythme</Text>
                <Text style={[styles.reportValue, rhythmDelta < 0 ? { color: palette.danger } : null]}>
                  {rhythmLabel} ({rhythmDelta >= 0 ? '+' : ''}{Math.round(rhythmDelta)})
                </Text>
              </View>
              <View style={styles.reportRow}>
                <Text style={styles.reportLabel}>Prochaine séance</Text>
                <Text style={styles.reportValue}>{nextSession}</Text>
              </View>
              <Text style={styles.reportSection}>Historique de la séance</Text>
              {(actionHistory.length ? actionHistory : []).slice(-8).map((action) => (
                <Text key={action.id} style={styles.reportHistory}>
                  {formatClock(new Date(action.timestamp))} · {action.label}
                </Text>
              ))}
              <Text style={styles.reportSection}>Commentaire</Text>
              <TextInput
                value={reportNote}
                onChangeText={setReportNote}
                placeholder="Votre note pour ce rapport…"
                placeholderTextColor={palette.textSecondary}
                style={styles.input}
                multiline
              />
            </ScrollView>
            <View style={styles.sheetActions}>
              <Pressable style={styles.ghostButton} onPress={() => setReportVisible(false)}>
                <Text style={styles.ghostLabel}>Annuler</Text>
              </Pressable>
              <Pressable style={styles.sheetPrimary} onPress={confirmReport} disabled={saving}>
                <Text style={styles.sheetPrimaryLabel}>
                  {saving ? 'Enregistrement…' : 'Envoyer le rapport'}
                </Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.background },
  center: { alignItems: 'center', justifyContent: 'center', gap: 12 },
  loadingText: { color: palette.textSecondary, fontSize: 16 },
  errorTitle: { color: palette.text, fontSize: 20, fontWeight: '700', textAlign: 'center' },
  errorText: { color: palette.textSecondary, fontSize: 15, textAlign: 'center', marginBottom: 12 },
  topBar: {
    alignItems: 'center',
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingBottom: 6,
    gap: 8,
  },
  iconButton: {
    alignItems: 'center',
    justifyContent: 'center',
    height: 40,
    width: 40,
  },
  topTitle: { color: palette.text, fontSize: 17, fontWeight: '700' },
  topSubtitle: { color: palette.textSecondary, fontSize: 12, marginTop: 2 },
  content: { paddingHorizontal: 24, paddingTop: 8 },
  todayLine: {
    color: palette.textSecondary,
    fontSize: 18,
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 4,
  },
  dialCenter: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dialTime: {
    color: palette.text,
    fontSize: 62,
    fontWeight: '800',
    letterSpacing: 1,
    fontVariant: ['tabular-nums'],
  },
  dialSubtitle: { color: palette.textSecondary, fontSize: 17, marginTop: 4 },
  adjustRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 14,
    marginTop: 18,
  },
  adjustButton: {
    alignItems: 'center',
    backgroundColor: palette.surfaceSoft,
    borderColor: palette.border,
    borderRadius: 24,
    borderWidth: 1,
    minWidth: 124,
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  adjustLabel: { color: palette.text, fontSize: 18, fontWeight: '600' },
  progressLabel: {
    color: palette.textSecondary,
    fontSize: 18,
    textAlign: 'center',
    marginTop: 26,
  },
  progressRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
    marginTop: 8,
    flexWrap: 'wrap',
  },
  dots: { flexDirection: 'row', gap: 6 },
  dot: {
    backgroundColor: activePalette.surface,
    borderRadius: 999,
    height: 10,
    width: 10,
  },
  dotDone: { backgroundColor: palette.gold },
  progressCount: { color: palette.text, fontSize: 20, fontWeight: '700' },
  progressMeta: {
    color: palette.textSecondary,
    fontSize: 13,
    textAlign: 'center',
    marginTop: 6,
  },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: palette.green,
    borderRadius: 32,
    justifyContent: 'center',
    marginTop: 26,
    minHeight: 64,
    shadowColor: palette.green,
    shadowOpacity: 0.25,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
  },
  primaryPause: { backgroundColor: activePalette.gold},
  primaryLabel: { color: activePalette.primaryText, fontSize: 21, fontWeight: '800' },
  secondaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 14,
    // Le bouton flottant « … » passe à droite : « Enregistrer » reste entier.
    paddingRight: 64,
    gap: 12,
  },
  secondaryButton: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 10,
  },
  secondaryLabel: { color: palette.textSecondary, fontSize: 14, fontWeight: '600' },
  historyTitle: {
    color: palette.text,
    fontSize: 20,
    fontWeight: '700',
    marginTop: 26,
    marginBottom: 10,
  },
  historyEmpty: { color: palette.textSecondary, fontSize: 14 },
  historyRow: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: 10,
    paddingVertical: 7,
    borderTopColor: palette.border,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  historyBullet: {
    backgroundColor: palette.gold,
    borderRadius: 999,
    height: 8,
    marginTop: 6,
    width: 8,
  },
  historyLabel: { color: palette.text, fontSize: 16, fontWeight: '600' },
  historyMeta: { color: palette.textSecondary, fontSize: 13, marginTop: 2 },
  modalOverlay: {
    backgroundColor: 'rgba(3, 7, 18, 0.72)',
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: palette.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 28,
    gap: 10,
  },
  sheetTitle: { color: palette.text, fontSize: 22, fontWeight: '800' },
  sheetText: { color: palette.textSecondary, fontSize: 14 },
  input: {
    backgroundColor: palette.surfaceSoft,
    borderColor: palette.border,
    borderRadius: 12,
    borderWidth: 1,
    color: palette.text,
    fontSize: 20,
    marginTop: 8,
    minHeight: 80,
    padding: 12,
    textAlignVertical: 'top', fontWeight: '700', },
  sheetActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  ghostButton: {
    alignItems: 'center',
    backgroundColor: palette.surfaceSoft,
    borderRadius: 14,
    flex: 1,
    justifyContent: 'center',
    minHeight: 50,
  },
  ghostLabel: { color: palette.textSecondary, fontSize: 16, fontWeight: '700' },
  sheetPrimary: {
    alignItems: 'center',
    backgroundColor: palette.green,
    borderRadius: 14,
    flex: 1,
    justifyContent: 'center',
    minHeight: 50,
  },
  sheetPrimaryLabel: { color: activePalette.primaryText, fontSize: 16, fontWeight: '800' },
  reportGrid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 },
  reportCell: { width: '50%', paddingVertical: 8 },
  reportLabel: { color: palette.textSecondary, fontSize: 13 },
  reportValue: { color: palette.text, fontSize: 18, fontWeight: '700', marginTop: 2 },
  reportRow: {
    borderTopColor: palette.border,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  reportSection: {
    color: palette.text,
    fontSize: 16,
    fontWeight: '700',
    marginTop: 12,
  },
  reportHistory: { color: palette.textSecondary, fontSize: 13, marginTop: 4 },
});
