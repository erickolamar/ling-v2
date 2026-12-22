import { DaysValidatedCard } from '@/components/day/DaysValidated';
import { openWindowOptions } from '@/utils/windowOptionsBus';
import { LingFocusOverview } from '@/components/reports/LingFocusOverview';
import { hasClosureReport, isLingClosed } from '@/utils/lingOutcome';
import { dashboardRoute, settingsRoute, usesStandardPath } from '@/utils/lingActions';
import { SimpleGate } from '@/components/day/SimpleDashboards';
import { useExecutionParams, useIsEmbeddedExecution } from '@/utils/embeddedExecution';
import { FocusButton } from '@/components/FocusLayout';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { ProgrammedEntry } from '@/components/ProgrammedEntry';
import { PulseButton } from '@/components/PulseButton';
import { OptionsSheet } from '@/components/kit/OptionsSheet';
import { EntryBand, useEntryAmount } from '@/components/standard/EntryBand';
import { quantityUnit, withUnit } from '@/utils/quantityFacts';
import { EntrySwitch } from '@/components/EntrySwitch';
import { useEntryChoice } from '@/utils/entryMemory';
import { amountOf as slotAmountOf, defaultValueOf, doneTimesOn, entryTimesOf, entryToleranceOf, openMinOf } from '@/utils/programmedEntry';
import { useEffect, useMemo, useState, useRef } from 'react';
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
import Svg, { Circle, Path } from 'react-native-svg';

import {
  saveExecution,
  subscribeExecutionsForTask,
  subscribeTaskById,
} from '@/services/tasksService';
import { dateKeyToDate, formatHumanDate, todayKey } from '@/utils/date';
import { activePalette } from '@/utils/activePalette';
import { ExecutionProofPicker } from '@/components/ExecutionProofPicker';
import { uploadExecutionProofImage } from '@/services/taskAssetService';
import { getExecutionEffectiveValue, type Execution, type Task } from '@/utils/types';

const dayMs = 86_400_000;

function compact(value: number) {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${Math.round(value / 100_000) / 10}M`;
  if (abs >= 1_000) return `${Math.round(value / 100) / 10}k`;
  return `${Math.round(value * 100) / 100}`;
}

function signed(value: number) {
  const rounded = Math.round(value * 100) / 100;
  return `${rounded > 0 ? '+' : ''}${rounded}`;
}

function ValeurSimpleScreenOriginal() {
  const [moreDashboard, setMoreDashboard] = useState(false);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { taskId, openExecution, smartDate } = useExecutionParams<{ taskId?: string; openExecution?: string; smartDate?: string }>();
  const embedded = useIsEmbeddedExecution();
  /** Jour déclaré : aujourd'hui, ou la date choisie depuis le tableau de bord (jamais dans le futur). */
  const onDate = smartDate && /^\d{4}-\d{2}-\d{2}$/.test(smartDate) && smartDate <= todayKey() ? smartDate : todayKey();
  const [entryOptions, setEntryOptions] = useState(false);
  const [task, setTask] = useState<Task | null>(null);
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [executeOpen, setExecuteOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const reducedMotion = useReducedMotion();
  const [valueInput, setValueInput] = useState('');
  const [comment, setComment] = useState('');
  const [proofUri, setProofUri] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const { choice: entryChoice, set: setEntryChoice } = useEntryChoice(task);
  const [buffer, setBuffer] = useState<number[]>([]);

  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (openExecution === '1') {
      setExecuteOpen(true);
    }
  }, [openExecution]);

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
        setError(serviceError.message);
        setLoading(false);
      },
    );
    const stopExecutions = subscribeExecutionsForTask(
      taskId,
      setExecutions,
      (serviceError) => setError(serviceError.message),
    );
    return () => {
      stopTask();
      stopExecutions();
    };
  }, [taskId]);

  const data = useMemo(() => {
    if (!task) return null;
    const sorted = executions
      .slice()
      .sort((left, right) =>
        `${left.date}${left.createdAt ?? ''}`.localeCompare(
          `${right.date}${right.createdAt ?? ''}`,
        ),
      );
    const selectedMode = task.trackingType === 'evolution' && task.valueConfig.evolutionMode === 'measurement'
      ? 'cumulative_total' : task.valueConfig.valueEntryMode as string | undefined;
    const mode: 'realized' | 'cumulative_difference' | 'cumulative_total' =
      selectedMode === 'cumulative_difference' || selectedMode === 'cumulative_total'
        ? selectedMode
        : selectedMode === 'cumulative'
          ? 'cumulative_difference'
          : 'realized';
    const startValue = task.valueConfig.simpleStartValue ?? 0;
    const target = Math.max(0, task.targetValue ?? 0);
    const unit = task.valueConfig.valueUnit || 'unités';
    const direction = task.valueConfig.valueDirection ?? 'positive';
    const min = task.valueConfig.valueMin ?? 0;
    const max = task.valueConfig.valueMax ?? 0;
    const totalRealized = sorted.reduce(
      (total, execution) => total + getExecutionEffectiveValue(execution),
      0,
    );
    const latest = sorted[sorted.length - 1];
    const currentValue =
      latest?.cumulativeValue ?? startValue + totalRealized;
    const today = todayKey();
    const todayExecutions = sorted.filter((execution) => execution.date === today);
    const todayValue = todayExecutions.reduce(
      (total, execution) => total + getExecutionEffectiveValue(execution),
      0,
    );
    const yesterday = new Date(now.getTime() - dayMs).toISOString().slice(0, 10);
    const yesterdayValue = sorted
      .filter((execution) => execution.date === yesterday)
      .reduce(
        (total, execution) => total + getExecutionEffectiveValue(execution),
        0,
      );
    const progressBase =
      direction === 'negative' ? startValue - currentValue : currentValue - startValue;
    const progressSpan =
      direction === 'negative' ? startValue - target : target - startValue;
    const percent =
      progressSpan > 0
        ? Math.min(100, Math.max(0, Math.round((progressBase / progressSpan) * 100)))
        : target > 0
          ? Math.min(100, Math.round((currentValue / target) * 100))
          : 0;
    const startAt = dateKeyToDate(task.startDate);
    const [sh, sm] = (task.startTime ?? '00:00').split(':').map(Number);
    startAt.setHours(sh || 0, sm || 0, 0, 0);
    const durationDays = Math.max(
      1,
      task.valueConfig.durationDays ??
        Math.max(1, Math.floor((dateKeyToDate(task.endDate).getTime() - startAt.getTime()) / dayMs) + 1),
    );
    const elapsedDays = Math.max(
      0,
      Math.min(durationDays, (now.getTime() - startAt.getTime()) / dayMs),
    );
    const expected =
      direction === 'negative'
        ? Math.max(0, startValue - ((startValue - target) * elapsedDays) / durationDays)
        : Math.max(0, (target * elapsedDays) / durationDays);
    const rhythm =
      direction === 'negative'
        ? expected > 0
          ? expected / Math.max(currentValue, 1)
          : 1
        : expected > 0
          ? currentValue / expected
          : 0;
    const gap = direction === 'negative' ? expected - currentValue : currentValue - expected;
    const difference =
      direction === 'negative' ? currentValue - target : target - currentValue;

    const history = sorted.slice().reverse().slice(0, 8);
    let carry = startValue;
    const daily = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(now);
      date.setDate(date.getDate() - (6 - index));
      const key = date.toISOString().slice(0, 10);
      const dayExecutions = sorted.filter((execution) => execution.date === key);
      let value = 0;
      if (mode === 'cumulative_total') {
        dayExecutions.forEach((execution) => {
          carry =
            execution.cumulativeValue ??
            carry + getExecutionEffectiveValue(execution);
        });
        value = carry;
      } else {
        value = dayExecutions.reduce(
          (total, execution) =>
            total + getExecutionEffectiveValue(execution),
          0,
        );
      }
      return { key, value };
    });
    const maxDaily = Math.max(1, ...daily.map((item) => item.value));
    const points = daily.map((item, index) => ({
      ...item,
      x: 10 + (index / 6) * 280,
      y: 100 - (item.value / maxDaily) * 76,
    }));
    const path = points
      .map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x},${point.y}`)
      .join(' ');

    return {
      mode,
      startValue,
      target,
      unit,
      direction,
      min,
      max,
      currentValue,
      totalRealized,
      todayValue,
      percent,
      expected,
      rhythm,
      gap,
      difference,
      history,
      daily,
      points,
      path,
      maxDaily,
    };
  }, [executions, now, task]);

  const previousCumulative = data?.currentValue ?? 0;
  const parsedEntry = Number(valueInput.trim().replace(',', '.'));
  const entryValid = !!valueInput.trim() && Number.isFinite(parsedEntry);
  const entered = entryValid ? parsedEntry : 0;
  const computedRealized =
    data && data.mode !== 'realized' ? entered - previousCumulative : entered;

  const bufferSum = buffer.reduce((a, b) => a + b, 0);
  const entryMode = data?.mode === 'realized' ? entryChoice.type : 'libre';
  const switchId = entryMode === 'pulse' ? (entryChoice.shape === 'rect' ? 'rect' : 'round') : entryMode === 'programmee' ? 'prog' : 'free';
  const slotTimes = task ? entryTimesOf(task) : [];
  const doneSlots = useMemo(() => doneTimesOn(executions, todayKey()), [executions]);

  const standard = !!task && !embedded && usesStandardPath(task);
  const adding = entryMode === 'pulse' ? (buffer.length ? bufferSum : null) : entryMode === 'libre' && entryValid ? entered : null;
  const amount = useEntryAmount(task, executions, adding, onDate);
  /** Fermer la saisie ramène au tableau de bord quand elle a été ouverte depuis le parcours. */
  const closeEntry = () => { setExecuteOpen(false); if (standard && openExecution === '1' && task) router.dismissTo(dashboardRoute(task) as never); };

  const save = async (override?: { value: number; plannedTime?: string }) => {
    const entryOk = override ? Number.isFinite(override.value) : entryValid;
    if (!task || !data || saving || !entryOk || !['valeur_simple', 'evolution'].includes(task.trackingType)) return;
    setSaving(true);
    try {
      const realized = override
        ? override.value
        : data.mode !== 'realized' ? entered - previousCumulative : entered;
      const cumulative =
        data.mode !== 'realized'
          ? entered
          : previousCumulative + realized;
      const proofImageUri = proofUri
        ? proofUri.startsWith('http')
          ? proofUri
          : await uploadExecutionProofImage(task.id, proofUri)
        : undefined;
      const saved = await saveExecution(task.id, {
        date: onDate,
        createdAt: new Date().toISOString(),
        value: realized,
        simpleValue: realized,
        cumulativeValue: cumulative,
        status: 'done',
        trackingType: task.trackingType,
        note: comment.trim() || undefined,
        ...(override?.plannedTime ? { plannedTime: override.plannedTime } : {}),
        ...(proofImageUri ? { proofImageUri } : {}),
      });
      setExecuteOpen(false);
      setDetailsOpen(false);
      setValueInput('');
      setBuffer([]);
      setComment('');
      setProofUri(null);
      const report = { pathname: '/reportDetail' as const, params: { taskId: task.id, executionId: saved.id, saved: '1' } };
      if (standard) router.replace(report); else router.push(report);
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
  if (!task || !data) {
    return (
      <View style={styles.center}>
        <Text style={{ color: activePalette.textSecondary }}>
          {error ?? 'Ling introuvable.'}
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.root, { paddingTop: Math.max(insets.top, 8) }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.headerButton}>
          <Ionicons name="chevron-back" size={22} color={activePalette.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {task.title}
          </Text>
          <Text style={styles.headerSubtitle} numberOfLines={1}>
            Valeur simple · {data.mode === 'realized' ? 'Valeur réalisée' : data.mode === 'cumulative_total' ? 'Valeur cumulée / totale' : 'Valeur cumulée / actuelle'}
          </Text>
        </View>
        <Pressable
          onPress={() =>
            router.push(settingsRoute(task) as never)
          }
          style={styles.headerButton}
        >
          <Ionicons name="settings-outline" size={20} color={activePalette.text} />
        </Pressable>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[styles.content, { paddingBottom: 110 }]}
        showsVerticalScrollIndicator={false}
      >
        <DaysValidatedCard task={task} rows={executions} />
        <LingFocusOverview task={task} executions={executions} />
        <FocusButton label="Plus · tableau détaillé" onPress={() => setMoreDashboard(true)} />
        <Modal visible={moreDashboard} transparent animationType={reducedMotion ? 'none' : 'slide'} onRequestClose={() => setMoreDashboard(false)}>
          <View style={{ flex: 1, justifyContent: 'flex-end' }}>
            <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' }} onPress={() => setMoreDashboard(false)} />
            <View style={{ backgroundColor: activePalette.background, borderTopLeftRadius: 22, borderTopRightRadius: 22, maxHeight: '90%', paddingTop: 8 }}>
              <View style={{ alignSelf: 'center', backgroundColor: activePalette.border, borderRadius: 99, height: 4, width: 38 }} />
              <View style={{ alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 10 }}>
                <Text style={{ color: activePalette.text, fontSize: 18, fontWeight: '800' }}>Tableau détaillé</Text>
                <Pressable accessibilityLabel="Fermer" onPress={() => setMoreDashboard(false)} style={{ height: 40, justifyContent: 'center', width: 40 }}><Ionicons name="close" size={22} color={activePalette.textMuted} /></Pressable>
              </View>
              <ScrollView contentContainerStyle={{ gap: 10, paddingBottom: Math.max(insets.bottom, 16) + 16, paddingHorizontal: 16 }} showsVerticalScrollIndicator={false}>

        <View style={styles.hero}>
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>Dernière réalisation</Text>
            <View style={styles.bigRow}>
              <Text style={styles.bigValue}>{compact(data.currentValue)}</Text>
              <Text style={styles.bigUnit}>{data.unit}</Text>
            </View>
            <Text style={styles.heroDate}>
              Aujourd’hui, {formatHumanDate(todayKey())}
            </Text>
            <Text style={styles.heroDelta}>
              {data.todayValue >= 0 ? '↗' : '↘'} {signed(data.todayValue)} {data.unit} vs hier
            </Text>
          </View>
          <View style={styles.ringWrap}>
            <Svg width={110} height={110} viewBox="0 0 110 110">
              <Circle cx={55} cy={55} r={46} fill="none" stroke={activePalette.surfaceSecondary} strokeWidth={11} />
              <Circle
                cx={55}
                cy={55}
                r={46}
                fill="none"
                stroke={activePalette.primary}
                strokeWidth={11}
                strokeLinecap="round"
                strokeDasharray={`${2 * Math.PI * 46} ${2 * Math.PI * 46}`}
                strokeDashoffset={2 * Math.PI * 46 * (1 - data.percent / 100)}
                transform="rotate(-90 55 55)"
              />
            </Svg>
            <View style={styles.ringCopy}>
              <Text style={styles.ringValue}>{data.percent}%</Text>
              <Text style={styles.ringLabel}>de l’objectif</Text>
            </View>
          </View>
        </View>

        <View style={styles.kpiRow}>
          <View style={styles.kpi}>
            <Ionicons name="bar-chart-outline" size={18} color={activePalette.primary} />
            <Text style={styles.kpiLabel}>Valeur du jour</Text>
            <Text style={styles.kpiValue}>{compact(data.todayValue)}</Text>
          </View>
          <View style={styles.kpi}>
            <Ionicons name="swap-vertical-outline" size={18} color={activePalette.textSecondary} />
            <Text style={styles.kpiLabel}>Différence</Text>
            <Text style={styles.kpiValue}>{compact(data.difference)}</Text>
          </View>
          <View style={styles.kpi}>
            <Ionicons name="locate-outline" size={18} color={activePalette.gold} />
            <Text style={styles.kpiLabel}>Objectif</Text>
            <Text style={styles.kpiValue}>{compact(data.target)}</Text>
          </View>
        </View>

        <View style={styles.rhythmRow}>
          <Text style={styles.rhythmText}>◔ Rythme : {compact(data.rhythm)}</Text>
          <Text style={[styles.rhythmText, { color: data.gap >= 0 ? activePalette.primary : activePalette.danger }]}>
            ↗ Écart : {signed(data.gap)}
          </Text>
        </View>

        <Text style={styles.sectionTitle}>Évolution</Text>
        <View style={styles.chartCard}>
          <View style={styles.chartHeader}>
            <Text style={styles.chartTitle}>7 derniers jours</Text>
            <Text style={styles.chartFilter}>7 derniers jours⌄</Text>
          </View>
          <Svg width="100%" height={130} viewBox="0 0 300 130">
            {[0, 1, 2].map((line) => (
              <Path key={line} d={`M22 ${100 - line * 28} H292`} stroke={activePalette.border} strokeWidth={0.6} strokeDasharray="3 4" fill="none" />
            ))}
            <Path d={data.path} fill="none" stroke={activePalette.primary} strokeWidth={2.5} strokeLinejoin="round" />
            {data.points.map((point) => (
              <Circle key={point.key} cx={point.x} cy={point.y} r={3.5} fill={activePalette.primary} />
            ))}
          </Svg>
          <View style={styles.chartAxis}>
            {data.daily.map((item) => (
              <Text key={item.key} style={styles.axisLabel}>
                {new Date(`${item.key}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric' })}
              </Text>
            ))}
          </View>
        </View>

        <View style={styles.listHeader}>
          <Text style={styles.sectionTitle}>Dernières réalisations</Text>
          <Text style={styles.seeAll}>Voir tout ›</Text>
        </View>
        <View style={styles.history}>
          {data.history.length === 0 ? (
            <Text style={styles.emptyText}>Aucune réalisation.</Text>
          ) : (
            data.history.map((execution) => {
              const realized = getExecutionEffectiveValue(execution);
              return (
                <View key={execution.id} style={styles.historyRow}>
                  <Text style={styles.historyDate}>{formatHumanDate(execution.date)}</Text>
                  <Text style={styles.historyValue}>
                    {compact(
                      execution.cumulativeValue ??
                        data.startValue + realized,
                    )}{' '}
                    {data.unit}
                  </Text>
                  <Text
                    style={[
                      styles.historyDelta,
                      { color: realized >= 0 ? activePalette.primary : activePalette.danger },
                    ]}
                  >
                    {signed(realized)}
                  </Text>
                  <Ionicons name="chevron-forward" size={14} color={activePalette.textMuted} />
                </View>
              );
            })
          )}
        </View>
              </ScrollView>
            </View>
          </View>
        </Modal>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={data.mode === 'realized' ? 'Ajouter une valeur' : 'Relever la valeur actuelle'}
          onPress={() => setExecuteOpen(true)} style={({ pressed }) => [styles.cta, pressed && { opacity: 0.76 }]}>
          <Ionicons name="add" size={22} color={activePalette.primaryText}/>
          <Text style={styles.ctaText}>{data.mode === 'realized' ? 'Ajouter une valeur' : 'Relever la valeur actuelle'}</Text>
        </Pressable>
      </View>

      <Modal visible={executeOpen} transparent animationType={reducedMotion ? 'none' : 'slide'} onRequestClose={closeEntry}>
        <View style={styles.overlay}>
          <Pressable style={styles.backdrop} onPress={closeEntry} />
          <View style={styles.sheet}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={2} style={styles.sheetTitle}>{task.title}</Text>
                <Text style={styles.sheetSubtitle}>{data.mode === 'realized' ? 'Ajouter' : 'Relever la valeur'} · {onDate === todayKey() ? 'aujourd’hui' : formatHumanDate(onDate)}</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Façon de saisir" onPress={() => setEntryOptions(true)} style={styles.gear}>
                <Ionicons name="settings-outline" size={21} color={activePalette.primary} />
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Fermer" onPress={closeEntry} style={styles.close}>
                <Ionicons name="close" size={24} color={activePalette.text} />
              </Pressable>
            </View>
            <EntryBand amount={amount} />
            <OptionsSheet visible={entryOptions} onClose={() => setEntryOptions(false)} title="Façon de saisir">
              <View style={{ gap: 9 }}>
                {data.mode === 'realized' ? ENTRY_CHOICES.map((option) => {
                  const on = switchId === option.id;
                  return (
                    <Pressable key={option.id} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={option.label}
                      onPress={() => { setEntryChoice(option.id === 'prog' ? { type: 'programmee' } : option.id === 'free' ? { type: 'libre' } : { type: 'pulse', shape: option.id }); setEntryOptions(false); }}
                      style={[styles.choice, on && styles.choiceOn]}>
                      <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={22} color={on ? activePalette.primary : activePalette.textMuted} />
                      <View style={{ flex: 1 }}><Text style={styles.choiceT}>{option.label}</Text><Text style={styles.choiceS}>{option.hint}</Text></View>
                      {option.id === 'round' ? <Text style={styles.choiceDefault}>Par défaut</Text> : null}
                    </Pressable>
                  );
                }) : <Text style={styles.choiceS}>Cette Ling relève une valeur : elle se tape au clavier.</Text>}
            {entryMode === 'programmee' && slotTimes.length ? (
              <EntrySwitch active={entryChoice.presentation} onChange={(id) => setEntryChoice({ presentation: id })}
                options={[{ id: 'cards', label: 'Cartes' }, { id: 'timeline', label: 'Frise' }, { id: 'button', label: 'Bouton' }]} />
            ) : null}
                {data.mode === 'realized' ? <Text style={styles.choiceS}>Ton choix est gardé pour cette Ling.</Text> : null}
                <FocusButton label="Valeur proposée, heures et limites" onPress={() => { setEntryOptions(false); closeEntry(); openWindowOptions(task.id); }} />
              </View>
            </OptionsSheet>
            <ScrollView style={styles.sheetFields} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
            {entryMode === 'pulse' ? (
              <View style={{ alignItems: 'center', gap: 10, paddingVertical: 6 }}>
                <PulseButton initial={defaultValueOf(task)} shape={entryChoice.shape} entered={bufferSum}
                  signed={task.valueConfig?.pulseSigned !== false}
                  min={0} max={task.valueConfig?.pulseMax ?? 1000000}
                  minStep={task.valueConfig?.pulseMinStep ?? 1} maxStep={task.valueConfig?.pulseMaxStep ?? 100000}
                  onCommit={(v) => setBuffer((b) => [...b, v])} onClear={() => setBuffer([])} />
                <Text style={styles.previewLabel}>
                  {buffer.length ? `${buffer.length} ajout${buffer.length > 1 ? 's' : ''} : ${bufferSum > 0 ? '+' : ''}${withUnit(bufferSum, quantityUnit(task))}` : 'Touche le bouton pour ajouter'}
                </Text>
                {buffer.length ? (
                  <Pressable accessibilityRole="button" onPress={() => setBuffer((b) => b.slice(0, -1))}>
                    <Text style={styles.cancelText}>Annuler le dernier ajout</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : entryMode === 'programmee' ? (
              slotTimes.length ? (
                <ProgrammedEntry times={slotTimes} doneTimes={doneSlots} presentation={entryChoice.presentation}
                  openMin={openMinOf(task)} toleranceMin={entryToleranceOf(task)} unit={data.unit} busy={saving}
                  amountOf={(t) => slotAmountOf(task, t)}
                  onPick={(t) => { void save({ value: slotAmountOf(task, t), plannedTime: t }); }}
                  onEdit={() => openWindowOptions(task.id)} />
              ) : (
                <View style={{ gap: 10 }}>
                  <Text style={styles.previewLabel}>Aucune heure de saisie n’est définie pour cette Ling.</Text>
                  <FocusButton label="Définir les heures" onPress={() => { setExecuteOpen(false); openWindowOptions(task.id); }} />
                </View>
              )
            ) : null}
            {entryMode === 'libre' ? (<>
            <Text style={styles.inputLabel}>
              {data.mode !== 'realized' ? 'Nouvelle valeur actuelle' : 'Valeur réalisée'}
            </Text>
            <View style={styles.inputRow}>
              <TextInput
                accessibilityLabel={data.mode === 'realized' ? 'Valeur réalisée' : 'Valeur actuelle'}
                value={valueInput}
                onChangeText={setValueInput}
                keyboardType="decimal-pad"
                placeholder="0"
                placeholderTextColor={activePalette.textMuted}
                style={styles.input}
                autoFocus
              />
              <Text style={styles.inputUnit}>{data.unit}</Text>
            </View>

            {data.mode !== 'realized' ? (
              <View style={styles.previewBox}>
                <View style={styles.previewRow}>
                  <Text style={styles.previewLabel}>Valeur précédente</Text>
                  <Text style={styles.previewValue}>{withUnit(previousCumulative, quantityUnit(task))}</Text>
                </View>
                {entryValid ? <View style={styles.previewRow}>
                  <Text style={styles.previewLabel}>Changement</Text>
                  <Text style={styles.previewValue}>{`${computedRealized > 0 ? '+' : ''}${withUnit(computedRealized, quantityUnit(task))}`}</Text>
                </View> : null}
              </View>
            ) : null}

            </>) : null}
            {standard ? null : <>
            <FocusButton label={detailsOpen ? 'Masquer l’observation et la preuve' : comment.trim() || proofUri ? 'Voir l’observation et la preuve' : 'Ajouter une observation ou une preuve'}
              onPress={() => setDetailsOpen((open) => !open)} />
            {detailsOpen ? <><ExecutionProofPicker value={proofUri} onChange={setProofUri} disabled={saving} />
            <Text style={styles.fieldLabel}>Observation (facultative)</Text>
            <TextInput accessibilityLabel="Observation"
              value={comment}
              onChangeText={setComment}
              placeholder="Ajouter un commentaire…"
              placeholderTextColor={activePalette.textMuted}
              multiline
              style={[styles.input, styles.commentInput]}
            /></> : null}
            </>}
            </ScrollView>
            <View style={styles.sheetActions}>
              <Pressable accessibilityRole="button" onPress={closeEntry} style={styles.cancelButton}>
                <Text style={styles.cancelText}>Annuler</Text>
              </Pressable>
              {entryMode === 'programmee' ? null : entryMode === 'pulse' ? (
                <Pressable accessibilityRole="button" onPress={() => { void save({ value: bufferSum }); }} disabled={saving || !buffer.length}
                  style={({ pressed }) => [styles.saveButton, { opacity: !buffer.length ? 0.55 : pressed ? 0.76 : 1 }]}>
                  {saving ? <ActivityIndicator color={activePalette.primaryText}/> : <Text style={styles.saveText}>{buffer.length && amount ? `Valider · ${amount.short}` : 'Valider'}</Text>}
                </Pressable>
              ) : (
                            <Pressable accessibilityRole="button" onPress={() => { void save(); }} disabled={saving || !entryValid}
                style={({ pressed }) => [styles.saveButton, { opacity: !entryValid ? 0.55 : pressed ? 0.76 : 1 }]}>
                {saving ? <ActivityIndicator color={activePalette.primaryText}/> : <Text style={styles.saveText}>{entryValid && amount ? `Valider · ${amount.short}` : 'Valider'}</Text>}
              </Pressable>
              )}
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const ENTRY_CHOICES = [
  { id: 'round', label: 'Bouton intelligent', hint: 'Touche pour ajouter, flèches pour changer la valeur' },
  { id: 'rect', label: 'Rectangle', hint: 'Le même bouton, en large' },
  { id: 'prog', label: 'Programmée', hint: 'Une carte par heure prévue' },
  { id: 'free', label: 'Clavier', hint: 'Tape la valeur exacte' },
] as const;

const styles = StyleSheet.create({
  gear: { alignItems: 'center', borderColor: activePalette.border, borderRadius: 14, borderWidth: 1.5, height: 46, justifyContent: 'center', width: 46 },
  close: { alignItems: 'center', height: 46, justifyContent: 'center', width: 42 },
  choice: { alignItems: 'center', borderColor: activePalette.border, borderRadius: 16, borderWidth: 1.5, flexDirection: 'row', gap: 12, minHeight: 58, paddingHorizontal: 14, paddingVertical: 11 },
  choiceOn: { backgroundColor: activePalette.surfaceSecondary, borderColor: activePalette.primary },
  choiceT: { color: activePalette.text, fontSize: 16, fontWeight: '800' },
  choiceS: { color: activePalette.textMuted, fontSize: 13, fontWeight: '600', lineHeight: 18 },
  choiceDefault: { color: activePalette.primary, fontSize: 12, fontWeight: '800' },
  root: { backgroundColor: activePalette.background, flex: 1 },
  center: { alignItems: 'center', backgroundColor: activePalette.background, flex: 1, justifyContent: 'center' },
  header: { alignItems: 'center', flexDirection: 'row', paddingHorizontal: 8 },
  headerButton: { alignItems: 'center', height: 42, justifyContent: 'center', width: 42 },
  headerTitle: { color: activePalette.text, fontSize: 17, fontWeight: '800' },
  headerSubtitle: { color: activePalette.textSecondary, fontSize: 12, marginTop: 1 },
  content: { paddingHorizontal: 16, paddingTop: 6 },
  hero: {
    backgroundColor: activePalette.primaryContainer,
    borderColor: activePalette.border,
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    padding: 16,
  },
  eyebrow: { color: activePalette.textSecondary, fontSize: 13 },
  bigRow: { alignItems: 'baseline', flexDirection: 'row', gap: 6 },
  bigValue: { color: activePalette.text, fontSize: 48, fontWeight: '900', letterSpacing: -1.5 },
  bigUnit: { color: activePalette.textSecondary, fontSize: 14 },
  heroDate: { color: activePalette.textSecondary, fontSize: 12, marginTop: 2 },
  heroDelta: { color: activePalette.primary, fontSize: 12, fontWeight: '700', marginTop: 8 },
  ringWrap: { alignItems: 'center', height: 110, justifyContent: 'center', width: 110 },
  ringCopy: { alignItems: 'center', position: 'absolute' },
  ringValue: { color: activePalette.text, fontSize: 24, fontWeight: '900' },
  ringLabel: { color: activePalette.textSecondary, fontSize: 12 },
  kpiRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  kpi: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 14,
    borderWidth: 1,
    flex: 1,
    gap: 4,
    padding: 10,
  },
  kpiLabel: { color: activePalette.textSecondary, fontSize: 12 },
  kpiValue: { color: activePalette.text, fontSize: 20, fontWeight: '800' },
  rhythmRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8, paddingHorizontal: 2 },
  rhythmText: { color: activePalette.textSecondary, fontSize: 12 },
  sectionTitle: { color: activePalette.text, fontSize: 20, fontWeight: '800', marginBottom: 8, marginTop: 20 },
  chartCard: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
  },
  chartHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  chartTitle: { color: activePalette.text, fontSize: 14, fontWeight: '700' },
  chartFilter: { color: activePalette.textSecondary, fontSize: 12 },
  chartAxis: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 8 },
  axisLabel: { color: activePalette.textMuted, fontSize: 12 },
  listHeader: { alignItems: 'baseline', flexDirection: 'row', justifyContent: 'space-between' },
  seeAll: { color: activePalette.primary, fontSize: 12, fontWeight: '700' },
  history: { gap: 6 },
  historyRow: {
    alignItems: 'center',
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    minHeight: 48,
    paddingHorizontal: 10,
  },
  historyDate: { color: activePalette.text, flex: 1, fontSize: 12 },
  historyValue: { color: activePalette.text, fontSize: 12, fontWeight: '700' },
  historyDelta: { fontSize: 12, fontWeight: '700', minWidth: 42, textAlign: 'right' },
  emptyText: { color: activePalette.textSecondary, fontSize: 12 },
  footer: { backgroundColor: activePalette.background, bottom: 0, left: 0, paddingHorizontal: 16, paddingTop: 8, position: 'absolute', right: 0 },
  cta: { alignItems: 'center', backgroundColor: activePalette.primary, borderRadius: 14, flexDirection: 'row', gap: 6, height: 52, justifyContent: 'center' },
  ctaText: { color: activePalette.primaryText, fontSize: 16, fontWeight: '800' },
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.55)' },
  sheet: { backgroundColor: activePalette.surface, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 16, paddingBottom: 22, maxHeight: '90%' },
  sheetFields: { flexGrow: 0, marginBottom: 8 },
  sheetHandle: { alignSelf: 'center', backgroundColor: activePalette.textMuted, borderRadius: 99, height: 4, marginBottom: 10, width: 38 },
  sheetHeader: { alignItems: 'center', flexDirection: 'row', gap: 10 },
  sheetIcon: { alignItems: 'center', backgroundColor: activePalette.primary, borderRadius: 12, height: 42, justifyContent: 'center', width: 42 },
  sheetTitle: { color: activePalette.text, fontSize: 20, fontWeight: '800' },
  sheetSubtitle: { color: activePalette.textSecondary, fontSize: 12 },
  fieldLabel: { color: activePalette.textSecondary, fontSize: 12, marginTop: 14, marginBottom: 4 },
  inputLabel: { color: activePalette.text, fontSize: 13, fontWeight: '700', marginTop: 12 },
  inputRow: {
    alignItems: 'center',
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    marginTop: 4,
    paddingHorizontal: 12,
  },
  input: { color: activePalette.text, flex: 1, fontSize: 26, fontWeight: '800', minHeight: 60, paddingVertical: 8 },
  inputUnit: { color: activePalette.textSecondary, fontSize: 13 },
  previewBox: { backgroundColor: activePalette.surfaceSecondary, borderRadius: 12, gap: 6, marginTop: 8, padding: 10 },
  previewRow: { flexDirection: 'row', justifyContent: 'space-between' },
  previewLabel: { color: activePalette.textSecondary, fontSize: 12 },
  previewValue: { color: activePalette.text, fontSize: 12, fontWeight: '700' },
  commentInput: { fontSize: 20, fontWeight: '700', minHeight: 60, textAlignVertical: 'top' },
  sheetActions: { flexDirection: 'row', gap: 8, marginTop: 14 },
  cancelButton: { alignItems: 'center', borderColor: activePalette.border, borderRadius: 12, borderWidth: 1, flex: 1, height: 50, justifyContent: 'center' },
  cancelText: { color: activePalette.text, fontSize: 14, fontWeight: '700' },
  saveButton: { alignItems: 'center', backgroundColor: activePalette.primary, borderRadius: 12, flex: 1, height: 50, justifyContent: 'center' },
  saveText: { color: activePalette.primaryText, fontSize: 14, fontWeight: '800' },
});


export default function ValeurSimpleScreen() {
  const { taskId, openExecution, view } = useExecutionParams<{ taskId?: string; openExecution?: string; view?: string }>();
  const embedded = useIsEmbeddedExecution();
  const router = useRouter();
  /* Parcours standard : sans saisie demandée, on arrive au tableau de bord ; « Tableau détaillé » garde l'ancien écran. */
  const mayRedirect = !embedded && openExecution !== '1' && view !== 'detail' && !!taskId;
  const executing = !embedded && openExecution === '1' && !!taskId;
  const settled = useRef(false);
  const [stay, setStay] = useState(!mayRedirect && !executing);
  useEffect(() => {
    if (!taskId || (!mayRedirect && !executing)) { setStay(true); return undefined; }
    // Ling terminée : pas de saisie, le rapport de clôture. L'écran déjà ouvert n'est plus quitté sous les doigts.
    if (executing) return subscribeTaskById(taskId, (found) => { if (settled.current) return; settled.current = true; if (found && hasClosureReport(found) && isLingClosed(found)) router.replace({ pathname: '/LingFinalReportScreen', params: { taskId } } as never); else setStay(true); }, () => setStay(true));
    return subscribeTaskById(taskId, (found) => { if (found && usesStandardPath(found)) router.replace(dashboardRoute(found) as never); else setStay(true); }, () => setStay(true));
  }, [mayRedirect, executing, taskId, router]);
  if (!stay) return null;
  return <SimpleGate kind="dashboard" taskId={taskId} enabled={openExecution !== '1' && view !== 'detail'}><ValeurSimpleScreenOriginal /></SimpleGate>;
}
