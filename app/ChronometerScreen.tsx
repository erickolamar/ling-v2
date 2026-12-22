import { Ionicons } from '@expo/vector-icons';
import { dashboardRoute, usesStandardPath } from '@/utils/lingActions';
import { useExecutionParams, useIsEmbeddedExecution } from '@/utils/embeddedExecution';
import { subscribeFusion } from '@/utils/fusionClock';
import { useNavigation, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert, Animated, Modal, ScrollView, StyleSheet, Text, Vibration, View, useWindowDimensions } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
import { DEFAULT_HOUR_TRACKING, DelaySheet, HourTrackingSheet } from '@/components/HourTrackingSheet';
import { delayMinutes, firstOfDay, hourLabel, hourStatus, hourTrackedOn, hourTrackingOf, isDurationTask, proposedHour } from '@/utils/hourTracking';
import { MusicButton, useConcentrationMusic } from '@/components/ConcentrationMusic';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import Svg, { Circle } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ErrorState } from '@/components/ErrorState';
import { OptionGroup, OptionsSheet } from '@/components/kit/OptionsSheet';
import { LoadingState } from '@/components/LoadingState';
import { ScreenContainer } from '@/components/ScreenContainer';
import { useLingClock } from '@/hooks/useLingClock';
import { useAuth } from '@/providers/AuthProvider';
import { saveExecution, subscribeExecutionsForTask, subscribeTaskById, updateExecution, updateExecutionJustification, updateTaskFields } from '@/services/tasksService';
import { activePalette, activePalette as p } from '@/utils/activePalette';
import { chronoDayStat, signedMinutes } from '@/utils/chronoDay';
import { COUNTDOWN_PRESETS_MIN, countdownView, parseMinutes } from '@/utils/countdown';
import { dateToKey, formatClockTime, formatDuration, formatHumanDate, todayKey } from '@/utils/date';
import { logAppError } from '@/utils/logger';
import { getExecutionEffectiveValue, type Execution, type Task } from '@/utils/types';

import { cardLook } from '@/components/kit/elevation';
/**
 * Ling Chronomètre : fenêtre d'exécution + fenêtre « Rapport d'exécution » de la maquette.
 * Elles remplacent l'ancien cadran. Les anciens boutons utiles (observation, historique,
 * réinitialiser) sont repris en dessous, dans « Plus ».
 */
export default function ChronometerScreen() {
  const navigation = useNavigation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { taskId } = useExecutionParams<{ taskId: string }>();
  const { user } = useAuth();
  const clock = useLingClock(user && taskId ? `ling-clock-${user.uid}-${taskId}` : undefined);
  const { running, seconds: elapsed } = clock;
  // Compte à rebours : affichage seulement. Ce qui est enregistré reste le temps réellement écoulé.
  const [countdown, setCountdown] = useState<number | null>(null);
  const [countdownOpen, setCountdownOpen] = useState(false);
  const [countdownText, setCountdownText] = useState('');
  const countdownKey = user && taskId ? `ling-countdown-${user.uid}-${taskId}` : undefined;
  useEffect(() => {
    if (!countdownKey) return;
    AsyncStorage.getItem(countdownKey).then((v) => { const n = Number(v); if (n > 0) setCountdown(n); }).catch(() => undefined);
  }, [countdownKey]);
  const chooseCountdown = (seconds: number | null, close = true) => {
    setCountdown(seconds); if (close) setCountdownOpen(false);
    if (countdownKey) (seconds ? AsyncStorage.setItem(countdownKey, String(seconds)) : AsyncStorage.removeItem(countdownKey)).catch(() => undefined);
  };
  const cd = countdown ? countdownView(elapsed, countdown) : null;
  const crossed = useRef(false);
  useEffect(() => {
    if (!countdown) { crossed.current = false; return; }
    if (running && elapsed >= countdown && !crossed.current) { crossed.current = true; Vibration.vibrate(600); }
    if (elapsed < countdown) crossed.current = false;
  }, [countdown, elapsed, running]);
  const [task, setTask] = useState<Task | null>(null);
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [comment, setComment] = useState('');
  const [reportOpen, setReportOpen] = useState(false);
  const [sentAt, setSentAt] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [hourOpen, setHourOpen] = useState(false);
  const [delayFor, setDelayFor] = useState<{ id: string; delay: number; planned: string; started: string; tolerance: number } | null>(null);
  const reportAfterDelay = useRef(false);
  const savingRef = useRef(false);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (!taskId) return undefined;
    return subscribeTaskById(
      taskId,
      (data) => {
        setTask(data ?? null);
        navigation.setOptions({ title: data?.title ?? 'Chronomètre' });
        setLoading(false);
      },
      (e) => {
        logAppError('ChronometerScreen.task', e);
        setError(e.message);
        setLoading(false);
      },
    );
  }, [navigation, taskId]);
  useEffect(() => {
    if (!taskId) return undefined;
    return subscribeExecutionsForTask(taskId, setExecutions, (e) => logAppError('ChronometerScreen.executions', e));
  }, [taskId]);

  const today = todayKey();
  const todays = useMemo(
    () =>
      executions
        .filter((e) => e.date === today && e.trackingType === 'chronometer')
        .sort((a, b) => (a.actualStartAt ?? a.createdAt ?? '').localeCompare(b.actualStartAt ?? b.createdAt ?? '')),
    [executions, today],
  );
  const savedToday = todays.reduce((n, e) => n + getExecutionEffectiveValue(e), 0);
  const objective = task?.targetValue ?? 0;
  const secondsOfDay = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  const stat = chronoDayStat(savedToday + Math.round(elapsed), objective, secondsOfDay);
  const hasSession = elapsed > 0 || running || (clock.session != null && clock.session.finishedAt == null);
  // Mode concentration : dès que le chrono tourne, le temps est agrandi et le superflu disparaît.
  const [showAll, setShowAll] = useState(false);
  const focus = running && !showAll;
  useEffect(() => { if (!running) setShowAll(false); }, [running]);
  useEffect(() => {
    if (!running) return undefined;
    activateKeepAwakeAsync('ling-chrono').catch(() => undefined);
    return () => { deactivateKeepAwake('ling-chrono').catch(() => undefined); };
  }, [running]);
  const music = useConcentrationMusic(running);
  const { width: winW, height: winH } = useWindowDimensions();
  const ringSize = focus ? Math.round(Math.max(260, Math.min(winW - 32, winH * 0.5, 420))) : 268;
  const goalReached = running && (cd ? cd.over : stat.reached);
  const halo = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!goalReached) { halo.setValue(0); return undefined; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(halo, { toValue: 1, duration: 1400, useNativeDriver: true }),
      Animated.timing(halo, { toValue: 0, duration: 1400, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [goalReached, halo]);
  // Ling avec heure : bandeau « prévue / lancée / écart ».
  const ht = task ? hourTrackingOf(task) : undefined;
  const hourTracked = !!(task && ht && hourTrackedOn(task, today));
  const startIso = firstOfDay(executions, today)?.actualStartAt ?? (clock.session ? new Date(clock.session.startedAt).toISOString() : undefined);
  const hourBand = (() => {
    if (!ht || !hourTracked) return null;
    const planned = hourLabel(ht.time);
    if (startIso) {
      const delay = delayMinutes(today, ht.time, startIso);
      const st = hourStatus(delay, ht.tolerance);
      const at = formatClockTime(startIso).slice(0, 5).replace(':', ' h ');
      return { tone: st === 'late' ? 'warn' : 'ok', left: `Lancée ${at}`, right: delay <= 0 ? 'à l’heure' : st === 'late' ? `+${delay} min · hors tolérance (${ht.tolerance})` : `+${delay} min · dans la tolérance` } as const;
    }
    const diff = Math.round((Date.parse(`${today}T${ht.time}:00`) - now.getTime()) / 60000);
    return { tone: diff < 0 ? 'warn' : 'plain', left: `Prévue ${planned}`, right: diff >= 0 ? `dans ${diff} min` : `depuis ${-diff} min` } as const;
  })();
  const proposal = !!(task && isDurationTask(task) && !task.hourTracking && proposedHour(task));
  const stateLabel = running ? 'En cours' : hasSession ? 'En pause' : stat.reached ? 'Objectif atteint' : 'Prêt';

  /** Enregistre la session en cours (sans quitter l'écran). Retourne l'exécution enregistrée. */
  async function saveCurrent(): Promise<Execution | null> {
    if (!task || !clock.ready || savingRef.current || elapsed <= 0) return null;
    savingRef.current = true;
    setSaving(true);
    try {
      const session = clock.finish();
      if (!session || session.finishedAt == null) return null;
      const active = Math.round(session.accumulatedMs / 1000);
      const pause = Math.max(0, Math.round((session.finishedAt - session.startedAt) / 1000) - active);
      const startedIso = new Date(session.startedAt).toISOString();
      const firstToday = !todays.some((e) => e.actualStartAt);
      const trackedNow = ht && hourTracked && firstToday;
      const delay = trackedNow ? delayMinutes(dateToKey(new Date(session.startedAt)), ht.time, startedIso) : undefined;
      const saved = await saveExecution(
        task.id,
        {
          ...(trackedNow && ht ? { plannedTime: ht.time, executionDelayMinutes: delay } : {}),
          date: dateToKey(new Date(session.finishedAt)),
          durationSeconds: active,
          value: active,
          actualStartAt: new Date(session.startedAt).toISOString(),
          actualEndAt: new Date(session.finishedAt).toISOString(),
          pauseSeconds: pause,
          status: 'done',
          trackingType: 'chronometer',
          note: comment.trim() || undefined,
        },
        { executionId: session.id },
      );
      await clock.clear().catch(() => undefined);
      if (ht && delay != null && delay > ht.tolerance && ht.askJustification) {
        setDelayFor({ id: saved.id, delay, planned: hourLabel(ht.time), started: formatClockTime(startedIso).slice(0, 5).replace(':', ' h '), tolerance: ht.tolerance });
        reportAfterDelay.current = false;
      }
      return saved;
    } catch (e) {
      logAppError('ChronometerScreen.save', e);
      Alert.alert('Erreur', e instanceof Error ? e.message : 'Enregistrement impossible.');
      return null;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  const onToggle = () => {
    if (clock.ready && !savingRef.current) clock.toggle();
  };
  const embedded = useIsEmbeddedExecution();
  /* Parcours standard : on arrête, le rapport d'exécution s'ouvre, puis le tableau de bord. */
  const standard = !!task && !embedded && usesStandardPath(task);
  const goReport = (executionId: string) => router.replace({ pathname: '/reportDetail', params: { taskId: task?.id ?? '', executionId, saved: '1' } } as never);
  const waitsReason = (saved: Execution) => saved.executionDelayMinutes != null && !!ht && saved.executionDelayMinutes > ht.tolerance && !!ht.askJustification;
  const finishStandard = async () => {
    if (savingRef.current) return;
    const saved = elapsed > 0 ? await saveCurrent() : null;
    if (elapsed > 0 && !saved) return;
    const last = saved ?? todays[todays.length - 1];
    if (!last) { Alert.alert('Rien à enregistrer', 'Démarre d’abord le chrono.'); return; }
    if (saved && waitsReason(saved)) { reportAfterDelay.current = true; return; }
    goReport(last.id);
  };
  const afterReason = (executionId?: string) => {
    if (!reportAfterDelay.current) return;
    reportAfterDelay.current = false;
    if (standard && executionId) goReport(executionId); else setReportOpen(true);
  };
  const onStop = () => {
    if (!hasSession) return;
    if (standard) { void finishStandard(); return; }
    Alert.alert('Arrêter la session ?', 'Elle sera enregistrée dans « Réalisé aujourd’hui ».', [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Arrêter', style: 'destructive', onPress: async () => { const saved = await saveCurrent(); if (saved) { if (saved.executionDelayMinutes != null && ht && saved.executionDelayMinutes > ht.tolerance && ht.askJustification) reportAfterDelay.current = true; else setReportOpen(true); } } },
    ]);
  };
  const fusion = useRef({ ready: false, running: false, hasSession: false, toggle: () => undefined as void, save: saveCurrent });
  fusion.current = { ready: clock.ready, running, hasSession, toggle: clock.toggle, save: saveCurrent };
  useEffect(() => {
    if (!embedded) return undefined;
    return subscribeFusion((command) => {
      const f = fusion.current;
      if (command === 'start' && f.ready && !f.running) f.toggle();
      if (command === 'stop' && f.hasSession) void f.save();
    });
  }, [embedded]);
  const onNew = async () => {
    if (hasSession && elapsed > 0) {
      if (!(await saveCurrent())) return;
    }
    setTimeout(() => clock.toggle(), 150);
  };
  const onSend = async () => {
    if (savingRef.current) return;
    let last = todays[todays.length - 1] ?? null;
    if (elapsed > 0) last = (await saveCurrent()) ?? last;
    if (!last || !task) {
      Alert.alert('Rien à envoyer', 'Enregistrez d’abord une session.');
      return;
    }
    try {
      await updateExecution(task.id, last.id, { note: comment.trim() || last.note, reportStatus: 'saved' });
      setSentAt(formatClockTime(new Date().toISOString()).slice(0, 5));
      setReportOpen(false);
    } catch (e) {
      logAppError('ChronometerScreen.send', e);
      Alert.alert('Erreur', e instanceof Error ? e.message : 'Envoi impossible.');
    }
  };

  if (loading) return <ScreenContainer><LoadingState label="Chargement…" /></ScreenContainer>;
  if (error) return <ScreenContainer><ErrorState title="Impossible de charger la Ling" description={error} /></ScreenContainer>;
  if (!task) return <ScreenContainer><ErrorState title="Ling introuvable" description="Cette Ling n’a pas pu être chargée." /></ScreenContainer>;

  const sessions = [
    ...todays.map((e) => ({ id: e.id, d: getExecutionEffectiveValue(e), range: rangeOf(e), live: false })),
    ...(elapsed > 0 ? [{ id: 'live', d: Math.round(elapsed), range: running ? 'en cours' : 'en pause', live: true }] : []),
  ];
  const ring = 124;
  const circ = 2 * Math.PI * ring;

  return (
    <View style={[styles.root, { paddingTop: Math.max(insets.top, 8) }]}>
      <View style={styles.header}>
        <Pressable accessibilityLabel="Retour" onPress={() => router.back()} style={styles.iconBtn}><Ionicons name="arrow-back" size={22} color={p.text} /></Pressable>
        <View style={styles.flex}>
          <Text numberOfLines={1} style={styles.title}>{task.title}</Text>
          <Text numberOfLines={1} style={styles.muted}>{formatHumanDate(today)}</Text>
        </View>
        <MusicButton music={music} />
        <Pressable accessibilityLabel="Calendrier et historique" onPress={() => router.push({ pathname: '/LingCalendarScreen', params: { taskId: task.id } })} style={styles.iconBtn}><Ionicons name="calendar-outline" size={22} color={p.gold} /></Pressable>
      </View>

      <ScrollView contentContainerStyle={[styles.content, focus && { flexGrow: 1, justifyContent: 'center' }]} keyboardShouldPersistTaps="handled" scrollEnabled={!focus} bounces={!focus}>
        <View style={styles.center}><Text style={[styles.pill, stat.reached && styles.pillOk]}>{stateLabel}</Text></View>
        {hourBand ? (
          <View style={[styles.hourBand, hourBand.tone === 'ok' && { backgroundColor: p.successContainer ?? '#E4F4EC', borderColor: p.success }, hourBand.tone === 'warn' && { backgroundColor: '#FFF1E4', borderColor: '#F4C99C' }]}>
            <Text style={[styles.strong, hourBand.tone === 'ok' && { color: p.success }, hourBand.tone === 'warn' && { color: '#B45B10' }]}>{hourBand.left}</Text>
            <Text style={[styles.muted, hourBand.tone === 'ok' && { color: p.success }, hourBand.tone === 'warn' && { color: '#B45B10' }]}>{hourBand.right}</Text>
          </View>
        ) : null}
        {proposal && !focus && task ? (
          <View style={styles.proposal}>
            <Text style={styles.strong}>Suivre aussi l’exécution à l’heure ?</Text>
            <Text style={styles.muted}>Cette Ling a une durée et une heure ({hourLabel(proposedHour(task)!)}). Ling note aussi si elle est faite à l’heure prévue, sans créer de combinaison.</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
              <Pressable accessibilityRole="button" onPress={() => void updateTaskFields(task.id, { hourTracking: DEFAULT_HOUR_TRACKING(task) }).catch((e) => Alert.alert('Erreur', e instanceof Error ? e.message : 'Réessayez.'))} style={[styles.proposalBtn, { backgroundColor: p.primary, borderColor: p.primary }]}><Text style={{ color: p.primaryText, fontWeight: '800' }}>Oui, suivre</Text></Pressable>
              <Pressable accessibilityRole="button" onPress={() => void updateTaskFields(task.id, { hourTracking: { ...DEFAULT_HOUR_TRACKING(task), enabled: false, declined: true } }).catch(() => undefined)} style={styles.proposalBtn}><Text style={{ color: p.text, fontWeight: '800' }}>Non merci</Text></Pressable>
            </View>
          </View>
        ) : null}

        <View style={[styles.ringWrap, focus && { height: ringSize, width: ringSize }]}>
          {goalReached ? (
            <Animated.View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: ringSize / 2, borderWidth: 3, borderColor: p.success,
              opacity: halo.interpolate({ inputRange: [0, 1], outputRange: [0.15, 0.7] }), transform: [{ scale: halo.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] }) }] }} />
          ) : null}
          {goalReached ? <Text pointerEvents="none" style={{ position: 'absolute', top: ringSize * 0.1, right: ringSize * 0.14, fontSize: 18 }}>✨</Text> : null}
          <Svg width={focus ? ringSize : 268} height={focus ? ringSize : 268} viewBox="0 0 268 268" style={StyleSheet.absoluteFill}>
            <Circle cx={134} cy={134} r={ring} stroke={p.surfaceSecondary} strokeWidth={12} fill="none" />
            <Circle cx={134} cy={134} r={ring} stroke={stat.late ? '#FFA45B' : p.gold} strokeWidth={12} fill="none" strokeLinecap="round"
              strokeDasharray={`${circ * (stat.pct / 100)} ${circ}`} transform="rotate(-90 134 134)" />
          </Svg>
          <Pressable accessibilityRole="button" accessibilityLabel={cd ? 'Compte à rebours, toucher pour changer' : 'Régler un compte à rebours'} onPress={() => { setCountdownText(''); setCountdownOpen(true); }}>
            <Text style={[styles.big, focus && { fontSize: Math.round(ringSize * 0.16) }, cd?.over && { color: p.gold }]}>{cd ? `${cd.over ? '+ ' : ''}${formatDuration(cd.seconds)}` : formatDuration(Math.round(elapsed))}</Text>
          </Pressable>
          <Text style={styles.muted}>{cd ? (cd.over ? (cd.seconds === 0 ? 'Temps atteint ✓' : 'Temps dépassé · le chrono continue') : `Reste · fait ${formatDuration(Math.round(elapsed))}`) : (hasSession ? 'Session en cours' : 'Aucune session')}</Text>
          <Pressable accessibilityRole="button" onPress={() => { setCountdownText(''); setCountdownOpen(true); }}><Text style={[styles.muted, { color: p.primary, fontWeight: '800' }]}>{cd ? 'Affichage : reste ▾' : 'Affichage : écoulé ▾'}</Text></Pressable>
          {focus ? null : <Text style={styles.muted}>Objectif du jour : <Text style={styles.strong}>{formatDuration(objective)}</Text></Text>}
        </View>

        {focus ? (
          <View style={{ gap: 14 }}>
            <Text style={[styles.muted, { textAlign: 'center' }]}>Objectif du jour <Text style={styles.strong}>{formatDuration(objective)}</Text> · fait aujourd’hui <Text style={styles.strong}>{formatDuration(stat.realised)}</Text></Text>
            {objective > 0 ? (
              <Text style={[styles.muted, { textAlign: 'center', marginTop: -6 }]}>
                {stat.reached
                  ? 'Objectif atteint ✓'
                  : <>Objectif atteint à <Text style={[styles.strong, { color: p.success }]}>{formatClockTime(new Date(now.getTime() + stat.rest * 1000).toISOString()).slice(0, 5)}</Text> si vous continuez</>}
              </Text>
            ) : null}
            <View style={styles.tri}>
              <Pressable accessibilityRole="button" accessibilityLabel="Suspendre" disabled={!clock.ready || saving} onPress={onToggle} style={[styles.focusBtn, { backgroundColor: p.primary, borderColor: p.primary }]}>
                <Ionicons name="pause" size={22} color={p.primaryText} /><Text style={[styles.focusText, { color: p.primaryText }]}>Suspendre</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Arrêter" disabled={!hasSession || saving} onPress={onStop} style={[styles.focusBtn, { borderColor: p.border }]}>
                <Text style={[styles.focusText, { color: p.danger }]}>Arrêter</Text>
              </Pressable>
            </View>
            <Pressable accessibilityRole="button" onPress={() => setShowAll(true)} style={{ alignSelf: 'center', padding: 8 }}><Text style={[styles.muted, { color: p.primary, fontWeight: '800' }]}>Afficher tout ▾</Text></Pressable>
          </View>
        ) : null}

        {focus ? null : <View style={styles.grid}>
          <Kpi icon="timer-outline" label="Réalisé aujourd’hui" value={formatDuration(stat.realised)} />
          <Kpi icon="hourglass-outline" label="Restant" value={formatDuration(stat.rest)} />
          <Kpi icon="layers-outline" label="Sessions" value={String(sessions.length)} sub={todays.length && todays[todays.length - 1].actualStartAt ? rangeOf(todays[todays.length - 1]) : undefined} />
          <Kpi hl icon="pulse-outline" label="Écart au rythme" value={signedMinutes(stat.gap)} warn={stat.late} sub={`${Math.round(stat.expected / 60)} min attendues à cette heure`} />
        </View>}

        {focus ? null : <View style={styles.tri}>
          <Btn disabled={!clock.ready || saving} icon={running ? 'pause' : 'play'} label={hasSession ? (running ? 'Suspendre' : 'Continuer') : 'Démarrer'} onPress={onToggle} primary />
          {hasSession ? <Btn disabled={!clock.ready || saving} label="Nouveau chrono" onPress={onNew} /> : null}
          {hasSession ? <Btn danger disabled={saving} label="Arrêter" onPress={onStop} /> : null}
        </View>}

        {focus ? null : (
        <>
        {standard ? null : <View style={styles.card}>
          <Text style={styles.h3}>Faire le point</Text>
          <TextInput accessibilityLabel="Commentaire" multiline onChangeText={setComment} placeholder="Ajouter un commentaire…" placeholderTextColor={p.textMuted} style={styles.input} value={comment} />
        </View>}

        <View style={styles.card}>
          <Text style={styles.h3}>Réalisé aujourd’hui</Text>
          {sessions.length ? sessions.map((s, i) => (
            <View key={s.id} style={styles.row}>
              <View style={styles.flex}><Text style={styles.text}>{i + 1}) Session {i + 1}</Text><Text style={styles.muted}>{s.range}</Text></View>
              <Text style={[styles.strong, s.live && { color: p.gold }]}>{formatDuration(s.d)}</Text>
            </View>
          )) : <Text style={styles.muted}>Aucune session aujourd’hui.</Text>}
        </View>

        <OptionsSheet visible={countdownOpen} onClose={() => setCountdownOpen(false)} title="Affichage du temps">
          <OptionGroup label="Mode d’affichage" value={countdown ? 'down' : 'up'} options={[{ id: 'up', label: 'Temps écoulé' }, { id: 'down', label: 'Compte à rebours' }] as const}
            onChange={(id) => { if (id === 'up') chooseCountdown(null, false); else if (!countdown) chooseCountdown(30 * 60, false); }} />
          {countdown ? (
            <View style={{ gap: 8 }}>
              <Text style={styles.muted}>Durée à faire. Si vous arrêtez avant, le temps réellement fait est compté.</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {COUNTDOWN_PRESETS_MIN.map((m) => (
                  <Pressable key={m} accessibilityRole="button" accessibilityState={{ selected: countdown === m * 60 }} onPress={() => chooseCountdown(m * 60, false)}
                    style={{ backgroundColor: countdown === m * 60 ? p.primaryContainer : 'transparent', borderColor: countdown === m * 60 ? p.primary : p.border, borderRadius: 16, borderWidth: 1.5, paddingHorizontal: 14, paddingVertical: 8 }}>
                    <Text style={styles.strong}>{m} min</Text>
                  </Pressable>
                ))}
              </View>
              <TextInput accessibilityLabel="Minutes" keyboardType="decimal-pad" value={countdownText} onChangeText={setCountdownText} placeholder="Autre durée en minutes" placeholderTextColor={p.textMuted} style={styles.input}
                onSubmitEditing={() => { const sec = parseMinutes(countdownText); if (sec) chooseCountdown(sec, false); }} onEndEditing={() => { const sec = parseMinutes(countdownText); if (sec) chooseCountdown(sec, false); }} />
            </View>
          ) : null}
        </OptionsSheet>

        {task ? <HourTrackingSheet task={task} visible={hourOpen} onClose={() => setHourOpen(false)} today={today} /> : null}
        <DelaySheet visible={!!delayFor} delay={delayFor?.delay ?? 0} planned={delayFor?.planned ?? ''} started={delayFor?.started ?? ''} tolerance={delayFor?.tolerance ?? 0}
          onSave={(text) => { const d = delayFor; setDelayFor(null); if (d && task) void updateExecutionJustification(task.id, d.id, text).catch(() => undefined); afterReason(d?.id); }}
          onClose={() => { const d = delayFor; setDelayFor(null); afterReason(d?.id); }} />
        {/* Anciens boutons utiles, repris sous la fenêtre */}
        <View style={styles.card}>
          <Text style={styles.h3}>Plus</Text>
          <MoreRow icon="refresh-outline" label="Réinitialiser la session en cours" disabled={!clock.ready || saving || !hasSession} onPress={() => Alert.alert('Réinitialiser ?', 'Le temps de la session en cours sera perdu.', [{ text: 'Annuler', style: 'cancel' }, { text: 'Réinitialiser', style: 'destructive', onPress: () => void clock.clear().catch(() => undefined) }])} />
          <MoreRow icon="alarm-outline" label="Exécution à l’heure" onPress={() => setHourOpen(true)} />
          <MoreRow icon="time-outline" label="Historique des exécutions" onPress={() => router.push({ pathname: '/LingReportsScreen', params: { taskId: task.id } })} />
          <MoreRow icon="stats-chart-outline" label="Tableau de bord détaillé" onPress={() => (standard ? router.dismissTo(dashboardRoute(task) as never) : router.push({ pathname: '/TaskDetailParamScreen', params: { taskId: task.id, tab: 'graphs' } }))} />
        </View>
        </>
        )}
      </ScrollView>

      {focus ? null : <View style={[styles.sticky, { paddingBottom: Math.max(insets.bottom, 10) }]}>
        <Pressable accessibilityRole="button" onPress={() => (standard ? void finishStandard() : setReportOpen(true))} style={[styles.send, !sessions.length && styles.sendQuiet]}>
          <Ionicons name="paper-plane-outline" size={18} color={sessions.length ? p.primaryText : p.textSecondary} />
          <Text style={[styles.sendText, !sessions.length && { color: p.textSecondary }]}>{standard ? (hasSession ? 'Arrêter et enregistrer' : 'Voir le rapport d’exécution') : sentAt ? `Renvoyer le rapport · envoyé à ${sentAt}` : 'Envoyer le rapport'}</Text>
        </Pressable>
      </View>}

      <Modal animationType="slide" onRequestClose={() => setReportOpen(false)} transparent visible={reportOpen}>
        <View style={styles.overlay}>
          <View style={styles.modal}>
            <View style={styles.row}>
              <View style={styles.flex}><Text style={styles.title}>Rapport d’exécution</Text><Text style={styles.muted}>{task.title} · {formatHumanDate(today)}</Text></View>
              <Pressable accessibilityLabel="Fermer" onPress={() => setReportOpen(false)} style={styles.iconBtn}><Ionicons name="close" size={22} color={p.text} /></Pressable>
            </View>
            <ScrollView>
              <View style={[styles.hero, stat.late && { borderColor: '#FFA45B' }]}>
                <Text style={styles.muted}>Temps réalisé</Text>
                <Text style={styles.big}>{formatDuration(stat.realised)}</Text>
                <Text style={[styles.pill, stat.reached && styles.pillOk]}>{stat.label}</Text>
              </View>
              <View style={styles.grid}>
                <Kpi label="Objectif" value={formatDuration(stat.objective)} />
                <Kpi label="Atteint" value={`${String(stat.pct).replace('.', ',')} %`} />
                <Kpi label="Restant" value={formatDuration(stat.rest)} />
                <Kpi label="Rythme" value={`${Math.round(stat.realised / 60)}/${Math.round(stat.expected / 60)} min`} />
                <Kpi label="Écart" value={signedMinutes(stat.gap)} warn={stat.gap < 0} />
                <Kpi label="Sessions" value={String(sessions.length)} />
              </View>
              <View style={styles.card}>
                {sessions.map((s, i) => (
                  <View key={s.id} style={styles.row}><View style={styles.flex}><Text style={styles.text}>{i + 1}) Session {i + 1}</Text><Text style={styles.muted}>{s.range}</Text></View><Text style={styles.strong}>{formatDuration(s.d)}</Text></View>
                ))}
              </View>
              <Text style={styles.muted}>Durée effective : les pauses ne sont pas comptées.</Text>
              <Text style={[styles.h3, { marginTop: 10 }]}>Commentaire</Text>
              <TextInput multiline onChangeText={setComment} placeholder="Ajouter un commentaire…" placeholderTextColor={p.textMuted} style={styles.input} value={comment} />
            </ScrollView>
            <Pressable accessibilityRole="button" onPress={onSend} style={styles.send}>
              <Text style={styles.sendText}>{sentAt ? 'Renvoyer le rapport' : 'Envoyer le rapport'}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function rangeOf(e: Execution) {
  const hm = (iso?: string) => (iso ? formatClockTime(iso).slice(0, 5) : '—');
  return `${hm(e.actualStartAt)} → ${hm(e.actualEndAt)}`;
}

function Kpi({ label, value, icon, hl, warn, sub }: { label: string; value: string; icon?: keyof typeof Ionicons.glyphMap; hl?: boolean; warn?: boolean; sub?: string }) {
  return (
    <View style={[styles.kpi, hl && { borderColor: p.gold }]}>
      {icon ? <Ionicons name={icon} size={16} color={p.gold} /> : null}
      <Text style={styles.muted}>{label}</Text>
      <Text style={[styles.kpiValue, warn && { color: activePalette.warning}]}>{value}</Text>
      {sub ? <Text style={[styles.muted, { fontSize: 12 }, warn && { color: activePalette.warning }]}>{sub}</Text> : null}
    </View>
  );
}
function Btn({ label, icon, onPress, primary, danger, disabled }: { label: string; icon?: keyof typeof Ionicons.glyphMap; onPress: () => void; primary?: boolean; danger?: boolean; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.btn, primary && styles.btnPrimary, danger && styles.btnDanger, disabled && { opacity: 0.45 }]}>
      {icon ? <Ionicons name={icon} size={16} color={primary ? p.primaryText : p.text} /> : null}
      <Text style={[styles.btnText, primary && { color: p.primaryText }, danger && { color: activePalette.danger}]}>{label}</Text>
    </Pressable>
  );
}
function MoreRow({ icon, label, onPress, disabled }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable disabled={disabled} onPress={onPress} style={[styles.more, disabled && { opacity: 0.45 }]}>
      <Ionicons name={icon} size={18} color={p.gold} />
      <Text style={[styles.text, styles.flex]}>{label}</Text>
      <Ionicons name="chevron-forward" size={16} color={p.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: p.background, flex: 1 },
  flex: { flex: 1, minWidth: 0 },
  header: { alignItems: 'center', flexDirection: 'row', gap: 6, paddingHorizontal: 8 },
  iconBtn: { alignItems: 'center', height: 44, justifyContent: 'center', width: 44 },
  title: { color: p.text, fontSize: 19, fontWeight: '800' },
  muted: { color: p.textMuted, fontSize: 13 },
  text: { color: p.text, fontSize: 15 },
  strong: { color: p.text, fontSize: 15, fontWeight: '800' },
  h3: { color: p.text, fontSize: 16, fontWeight: '800' },
  content: { gap: 12, padding: 12, paddingBottom: 110 },
  center: { alignItems: 'center' },
  pill: { backgroundColor: p.primaryContainer, borderRadius: 99, color: p.gold, fontSize: 13, fontWeight: '800', overflow: 'hidden', paddingHorizontal: 14, paddingVertical: 5 },
  pillOk: { backgroundColor: activePalette.success, color: activePalette.success},
  hourBand: { alignItems: 'center', alignSelf: 'stretch', backgroundColor: p.surface, borderColor: p.border, borderRadius: 12, borderWidth: 1, flexDirection: 'row', gap: 8, justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 8 },
  proposal: { backgroundColor: p.primaryContainer, borderColor: p.primary, borderRadius: 16, borderWidth: 1.5, gap: 4, padding: 14 },
  proposalBtn: { alignItems: 'center', backgroundColor: p.surface, borderColor: p.border, borderRadius: 14, borderWidth: 1.5, flex: 1, paddingVertical: 12 },
  ringWrap: { alignItems: 'center', alignSelf: 'center', gap: 4, height: 268, justifyContent: 'center', width: 268 },
  big: { color: p.text, fontSize: 38, fontWeight: '800', fontVariant: ['tabular-nums'] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpi: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 16, borderWidth: 1, flexBasis: '47%', flexGrow: 1, gap: 2, padding: 12, ...cardLook(1) },
  kpiValue: { color: p.text, fontSize: 20, fontWeight: '800', fontVariant: ['tabular-nums'] },
  tri: { flexDirection: 'row', gap: 8 },
  btn: { alignItems: 'center', borderColor: p.border, borderRadius: 14, borderWidth: 1, flex: 1, flexDirection: 'row', gap: 6, justifyContent: 'center', minHeight: 48, paddingHorizontal: 6 },
  btnPrimary: { backgroundColor: p.gold, borderColor: p.gold },
  btnDanger: { borderColor: '#FF7A7A' },
  btnText: { color: p.text, fontSize: 14, fontWeight: '800' },
  card: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 18, borderWidth: 1, gap: 8, padding: 14, ...cardLook(1) },
  input: { backgroundColor: p.surfaceSecondary, borderRadius: 12, color: p.text, fontSize: 20, minHeight: 60, padding: 10, textAlignVertical: 'top', fontWeight: '700', },
  row: { alignItems: 'center', flexDirection: 'row', gap: 8, minHeight: 44 },
  more: { alignItems: 'center', borderTopColor: p.border, borderTopWidth: 1, flexDirection: 'row', gap: 10, minHeight: 48 },
  focusBtn: { alignItems: 'center', backgroundColor: p.surface, borderRadius: 16, borderWidth: 1.5, flex: 1, flexDirection: 'row', gap: 8, justifyContent: 'center', minHeight: 64 },
  focusText: { fontSize: 17, fontWeight: '800' },
  sticky: { backgroundColor: p.background, borderTopColor: p.border, borderTopWidth: 1, bottom: 0, left: 0, padding: 12, position: 'absolute', right: 0 },
  send: { alignItems: 'center', backgroundColor: p.gold, borderRadius: 16, flexDirection: 'row', gap: 8, justifyContent: 'center', minHeight: 52 },
  // Tant qu'aucune séance n'est faite, « Démarrer » reste le seul bouton primaire.
  sendQuiet: { backgroundColor: 'transparent', borderColor: p.border, borderWidth: 1 },
  sendText: { color: p.primaryText, fontSize: 16, fontWeight: '800' },
  overlay: { backgroundColor: 'rgba(0,0,0,0.6)', flex: 1, justifyContent: 'flex-end' },
  modal: { backgroundColor: p.background, borderTopLeftRadius: 24, borderTopRightRadius: 24, gap: 10, maxHeight: '90%', padding: 14 },
  hero: { alignItems: 'center', backgroundColor: p.surface, borderColor: p.gold, borderRadius: 18, borderWidth: 1, gap: 4, marginBottom: 10, padding: 14 },
});
