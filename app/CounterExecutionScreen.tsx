import { Ionicons } from '@expo/vector-icons';
import { useExecutionParams, useIsEmbeddedExecution } from '@/utils/embeddedExecution';
import { hasClosureReport, isLingClosed } from '@/utils/lingOutcome';
import { dashboardRoute, usesStandardPath } from '@/utils/lingActions';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ComponentProps } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { EntryBand, useEntryAmount } from '@/components/standard/EntryBand';
import { ExecutionProofPicker } from '@/components/ExecutionProofPicker';
import {
  getExecutionsForTask,
  saveExecution,
  subscribeExecutionsForTask,
  subscribeTaskById,
} from '@/services/tasksService';
import { uploadExecutionProofImage } from '@/services/taskAssetService';
import { activePalette as p } from '@/utils/activePalette';
import { formatHumanDate, todayKey } from '@/utils/date';
import { getExecutionEffectiveValue, type Execution, type Task } from '@/utils/types';

/** Plafond de référence de la maquette (au-delà, on laisse le total existant intact). */
const REFERENCE_MAX_TOTAL = 9999;
const DEFAULT_STEP = 10;
const DEFAULT_UNIT = 'répétitions';

type SheetKind = 'more' | 'total' | 'proof' | null;

function round2(value: number) {
  return Math.round(value * 100) / 100;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function parseNumberInput(raw: string): number | null {
  const cleaned = raw.replace(/\s/g, '').replace(',', '.');
  if (!cleaned) return null;
  const numeric = Number(cleaned);
  return Number.isFinite(numeric) ? numeric : null;
}

function formatDecimalInput(value: number) {
  const rounded = round2(value);
  return Number.isInteger(rounded) ? String(rounded) : String(rounded).replace('.', ',');
}

function formatCount(value: number) {
  const rounded = round2(value);
  const [integerPart, decimalPart] = String(Math.abs(rounded)).split('.');
  const grouped = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, '\u202F');
  const sign = rounded < 0 ? '−' : '';
  return decimalPart ? `${sign}${grouped},${decimalPart}` : `${sign}${grouped}`;
}

function resolveStep(raw: unknown) {
  const numeric =
    typeof raw === 'number' ? raw : parseNumberInput(String(raw ?? ''));
  if (numeric === null || numeric <= 0) return DEFAULT_STEP;
  return Math.max(1, Math.round(numeric));
}

function withAlpha(hex: string, alpha: number) {
  const match = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return hex;
  const int = parseInt(match[1], 16);
  const red = (int >> 16) & 255;
  const green = (int >> 8) & 255;
  const blue = int & 255;
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

function mixHex(hex: string, toward: 'light' | 'dark', amount: number) {
  const match = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return hex;
  const int = parseInt(match[1], 16);
  const channels = [(int >> 16) & 255, (int >> 8) & 255, int & 255].map(
    (channel) => {
      const target = toward === 'light' ? 255 : 0;
      return Math.round(channel + (target - channel) * amount);
    },
  );
  return `#${channels
    .map((channel) => channel.toString(16).padStart(2, '0'))
    .join('')}`;
}

const gold = p.primary;
const onGold = p.primaryText;
const goldSoft = withAlpha(gold, 0.1);
const goldLine = withAlpha(gold, 0.45);

export default function CounterExecutionScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { taskId, smartDate } = useExecutionParams<{ taskId?: string; smartDate?: string }>();
  const embedded = useIsEmbeddedExecution();
  /** Jour déclaré : aujourd'hui, ou la date choisie depuis le tableau de bord (jamais dans le futur). */
  const onDate = smartDate && /^\d{4}-\d{2}-\d{2}$/.test(smartDate) && smartDate <= todayKey() ? smartDate : todayKey();

  const [task, setTask] = useState<Task | null>(null);
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  /** Variation du total non encore enregistrée (la séance en cours). */
  const [sessionDelta, setSessionDelta] = useState(0);
  const [comment, setComment] = useState('');
  const [proofUri, setProofUri] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [sheet, setSheet] = useState<SheetKind>(null);
  const [totalDraft, setTotalDraft] = useState('');
  const [totalError, setTotalError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!taskId) {
      setLoading(false);
      setError('Ling introuvable.');
      return undefined;
    }

    let active = true;
    setLoading(true);
    setError(null);

    const stopTask = subscribeTaskById(
      taskId,
      (nextTask) => {
        if (!active) return;
        setTask(nextTask ?? null);
        if (!nextTask) setError('Ling introuvable.');
        setLoading(false);
      },
      (failure) => {
        if (!active) return;
        setError(failure.message || 'Chargement de la Ling impossible.');
        setLoading(false);
      },
    );

    const stopExecutions = subscribeExecutionsForTask(
      taskId,
      (rows) => {
        if (active) setExecutions(rows);
      },
      (failure) => {
        if (!active) return;
        setError(failure.message || 'Chargement des exécutions impossible.');
      },
    );

    return () => {
      active = false;
      stopTask();
      stopExecutions();
    };
  }, [taskId]);

  useEffect(
    () => () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    },
    [],
  );

  // Ling terminée à l'ouverture : le rapport de clôture remplace la saisie.
  const openedRef = useRef(false);
  useEffect(() => {
    if (!task || embedded || openedRef.current) return;
    openedRef.current = true;
    if (hasClosureReport(task) && isLingClosed(task)) router.replace({ pathname: '/LingFinalReportScreen', params: { taskId: task.id } } as never);
  }, [task, embedded, router]);

  const showToast = (message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => {
      setToast(null);
      toastTimer.current = null;
    }, 2800);
  };

  const goBackOr = (fallback: () => void) => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    fallback();
  };

  const entryAmount = useEntryAmount(task?.trackingType === 'counter' ? task : null, executions, sessionDelta || null, onDate);
  const standard = !!task && !embedded && usesStandardPath(task);

  if (loading) {
    return (
      <View
        style={[
          styles.root,
          styles.center,
          { paddingTop: Math.max(insets.top, 8) },
        ]}
      >
        <ActivityIndicator color={gold} />
      </View>
    );
  }

  if (error || !task) {
    return (
      <View
        style={[
          styles.root,
          styles.center,
          {
            paddingTop: Math.max(insets.top, 8),
            paddingBottom: Math.max(insets.bottom, 16),
          },
        ]}
      >
        <Ionicons name="alert-circle-outline" size={34} color={p.textMuted} />
        <Text style={styles.stateTitle}>{error ?? 'Ling introuvable.'}</Text>
        <Pressable
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.stateButton,
            pressed && styles.pressed,
          ]}
          onPress={() =>
            goBackOr(() => router.replace('/(tabs)/mesling'))
          }
        >
          <Text style={styles.stateButtonText}>Retour</Text>
        </Pressable>
      </View>
    );
  }

  if (task.trackingType !== 'counter') {
    return (
      <View
        style={[
          styles.root,
          styles.center,
          {
            paddingTop: Math.max(insets.top, 8),
            paddingBottom: Math.max(insets.bottom, 16),
          },
        ]}
      >
        <Ionicons name="calculator-outline" size={34} color={p.textMuted} />
        <Text style={styles.stateTitle}>
          Cette Ling n’utilise pas le comptage.
        </Text>
        <Text style={styles.stateText}>
          Ouvrez sa vue détaillée pour retrouver sa fenêtre d’exécution.
        </Text>
        <View style={styles.stateRow}>
          <Pressable
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.stateButton,
              pressed && styles.pressed,
            ]}
            onPress={() =>
              goBackOr(() => router.replace('/(tabs)/mesling'))
            }
          >
            <Text style={styles.stateButtonText}>Retour</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.stateButton,
              styles.statePrimaryButton,
              pressed && styles.pressed,
            ]}
            onPress={() =>
              router.push(dashboardRoute(task) as never)
            }
          >
            <Text style={[styles.stateButtonText, styles.statePrimaryText]}>
              Vue détaillée
            </Text>
          </Pressable>
        </View>
      </View>
    );
  }

  /* ===== Données du compteur (mêmes conventions que CounterDashboardSummary) ===== */
  const config = task.valueConfig ?? {};
  const step = resolveStep(config.counterStep);
  const direction = config.counterDirection === 'down' ? 'down' : 'up';
  const unit = config.valueUnit?.trim() || DEFAULT_UNIT;
  const initialValue = parseNumberInput(String(config.counterInitialValue ?? 0)) ?? 0;
  const executedTotal = executions.reduce(
    (sum, item) => sum + getExecutionEffectiveValue(item),
    0,
  );
  const savedTotal = round2(initialValue + executedTotal);
  const target = Math.max(0, parseNumberInput(String(task.targetValue ?? 0)) ?? 0);
  // En mode décroissant, la séance ne peut pas dépasser le total déjà enregistré.
  const upperBound =
    direction === 'down'
      ? Math.max(0, savedTotal)
      : Math.max(REFERENCE_MAX_TOTAL, Math.ceil(Math.max(0, savedTotal)));
  const displayedTotal = clamp(round2(savedTotal + sessionDelta), 0, upperBound);
  const delta = round2(displayedTotal - savedTotal);
  const sets =
    direction === 'down'
      ? Math.ceil(Math.max(0, round2(savedTotal - displayedTotal)) / step)
      : Math.ceil(Math.max(0, displayedTotal) / step);
  const percent =
    target > 0
      ? Math.min(100, Math.round((Math.max(0, displayedTotal) / target) * 100))
      : 0;
  const remaining = Math.max(0, round2(target - displayedTotal));

  const canDecrease = round2(displayedTotal - step) >= 0;
  const canIncrease = round2(displayedTotal + step) <= upperBound;
  const canCount = direction === 'down' ? canDecrease : canIncrease;

  const unitIsLong = unit.length > 14;
  const repText = formatCount(displayedTotal);
  const repFontSize =
    repText.length > 8 ? 36 : repText.length > 6 ? 46 : repText.length > 4 ? 54 : 64;
  const addLabel = `${direction === 'down' ? '−' : '+'}${step} ${unit}`;
  const addActionLabel =
    direction === 'down'
      ? `Retirer ${step} ${unit}`
      : `Ajouter ${step} ${unit}`;

  const applyDelta = (rawDelta: number) => {
    setSessionDelta((current) => {
      const currentTotal = clamp(round2(savedTotal + current), 0, upperBound);
      const nextTotal = clamp(round2(currentTotal + rawDelta), 0, upperBound);
      return round2(nextTotal - savedTotal);
    });
  };

  /** Le grand « + » compte un pas : il ajoute au total (croissant) ou le retire (décroissant). */
  const handleCount = () => {
    if (saving || !canCount) return;
    applyDelta(direction === 'down' ? -step : step);
  };

  const openTotalSheet = () => {
    setTotalDraft(formatDecimalInput(displayedTotal));
    setTotalError(null);
    setSheet('total');
  };

  const applyTotalSheet = () => {
    const parsed = parseNumberInput(totalDraft);
    if (parsed === null) {
      setTotalError('Entrez un nombre valide.');
      return;
    }
    const nextTotal = round2(parsed);
    if (nextTotal < 0 || nextTotal > upperBound) {
      setTotalError(
        `Le total doit être compris entre 0 et ${formatCount(upperBound)}.`,
      );
      return;
    }
    setSessionDelta(round2(nextTotal - savedTotal));
    setTotalError(null);
    setSheet(null);
    showToast('Total mis à jour · Enregistrez pour confirmer.');
  };

  const goToDetails = () => {
    setSheet(null);
    if (!embedded) router.dismissTo(dashboardRoute(task) as never);
    else router.push(dashboardRoute(task) as never);
  };

  const goToHistory = () => {
    setSheet(null);
    router.push({
      pathname: '/TaskDetailParamScreen',
      params: { taskId: task.id, tab: 'history' },
    });
  };

  const goToCalendar = () => {
    setSheet(null);
    router.push({
      pathname: '/LingCalendarScreen',
      params: { taskId: task.id },
    });
  };

  const goToReport = () => {
    setSheet(null);
    router.push({
      pathname: '/LingReportsScreen',
      params: { taskId: task.id },
    });
  };

  const openSettings = () => {
    // Route Counter* ajoutée à _layout ; les types Expo Router seront régénérés au build.
    router.push({
      pathname: '/LingWizardScreen',
      params: { taskId: task.id, mode: 'settings' },
    } as never);
  };

  const handleClose = () => {
    goBackOr(() =>
      router.replace(dashboardRoute(task) as never),
    );
  };

  const handleCancel = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    setSessionDelta(0);
    setComment('');
    setProofUri(null);
    setSheet(null);
    showToast('Comptage réinitialisé.');
  };

  const handleSave = async () => {
    if (saving) return;
    if (delta === 0) {
      showToast('Ajoutez au moins une répétition avant d’enregistrer.');
      return;
    }

    setSaving(true);
    try {
      let proofImageUri: string | undefined;
      if (proofUri) {
        proofImageUri = proofUri.startsWith('http')
          ? proofUri
          : await uploadExecutionProofImage(task.id, proofUri);
      }
      const trimmedNote = comment.trim();
      const savedDelta = delta;
      const savedTotalShown = displayedTotal;
      const savedSets = sets;

      const saved = await saveExecution(task.id, {
        date: onDate,
        value: savedDelta,
        counterValue: savedDelta,
        counterSets: savedSets,
        status: 'done',
        trackingType: 'counter',
        ...(trimmedNote ? { note: trimmedNote } : {}),
        ...(proofImageUri ? { proofImageUri } : {}),
      });

      // Parcours standard : le rapport d'exécution remplace cette fenêtre, puis on revient au tableau de bord.
      if (!embedded && usesStandardPath(task)) {
        router.replace({ pathname: '/reportDetail', params: { taskId: task.id, executionId: saved.id, saved: '1' } });
        return;
      }

      // Recharge les exécutions avant de remettre la séance à zéro :
      // le total affiché reste ainsi le même, sans double comptage visuel.
      try {
        const refreshed = await getExecutionsForTask(task.id);
        setExecutions(refreshed);
      } catch {
        // L’abonnement temps réel corrigera la liste ; on ne bloque pas l’enregistrement.
      }
      setSessionDelta(0);
      setComment('');
      setProofUri(null);
      setSheet(null);
      showToast(
        `Comptage enregistré · ${formatCount(savedTotalShown)} ${unit}${
          trimmedNote ? ' · commentaire ajouté' : ''
        }.`,
      );
    } catch (saveError) {
      Alert.alert(
        'Enregistrement impossible',
        saveError instanceof Error ? saveError.message : 'Réessayez.',
      );
    } finally {
      setSaving(false);
    }
  };

  const allItems: {
    key: string;
    label: string;
    description: string;
    icon: ComponentProps<typeof Ionicons>['name'];
    onPress: () => void;
  }[] = [
    {
      key: 'total',
      label: 'Saisir le total',
      description: 'Définir directement le total du compteur',
      icon: 'calculator-outline',
      onPress: openTotalSheet,
    },
    {
      key: 'history',
      label: 'Historique',
      description: 'Toutes les exécutions de cette Ling',
      icon: 'time-outline',
      onPress: goToHistory,
    },
    {
      key: 'calendar',
      label: 'Calendrier',
      description: 'Voir les jours et les réalisations',
      icon: 'calendar-outline',
      onPress: goToCalendar,
    },
    {
      key: 'report',
      label: 'Rapport',
      description: 'Ouvrir le rapport d’exécution',
      icon: 'document-text-outline',
      onPress: goToReport,
    },
    {
      key: 'proof',
      label: 'Photo preuve / Note',
      description: 'Joindre une photo et compléter le commentaire',
      icon: 'camera-outline',
      onPress: () => setSheet('proof'),
    },
  ];

  /* Parcours standard : la photo et l'observation se mettent dans le rapport d'exécution. */
  const moreItems = allItems.filter((item) => !(standard && item.key === 'proof'));

  const stats: {
    key: string;
    label: string;
    icon: ComponentProps<typeof Ionicons>['name'];
    value: string;
    sub: string;
  }[] = [
    {
      key: 'goal',
      label: 'Objectif',
      icon: 'locate-outline',
      value: formatCount(target),
      sub: unit,
    },
    {
      key: 'progress',
      label: 'Progression',
      icon: 'pie-chart-outline',
      value: `${percent}%`,
      sub: 'atteint',
    },
    {
      key: 'remaining',
      label: 'Restant',
      icon: 'time-outline',
      value: formatCount(remaining),
      sub: unit,
    },
  ];

  return (
    <View style={styles.root}>
      <View pointerEvents="none" style={styles.topGlow}>
        <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
          <Defs>
            <RadialGradient id="cxTopGlow" cx="50%" cy="0%" r="85%">
              <Stop offset="0" stopColor={gold} stopOpacity={0.16} />
              <Stop offset="0.55" stopColor={gold} stopOpacity={0.04} />
              <Stop offset="1" stopColor={gold} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#cxTopGlow)" />
        </Svg>
      </View>

      <View
        style={[styles.header, { paddingTop: Math.max(insets.top, 8) + 4 }]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Fermer le comptage"
          onPress={handleClose}
          style={({ pressed }) => [
            styles.headerButton,
            pressed && styles.pressed,
          ]}
        >
          <Ionicons name="close" size={21} color={p.text} />
        </Pressable>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {task.title}
          </Text>
          <Text style={styles.headerSubtitle} numberOfLines={1}>
            {onDate === todayKey() ? 'Aujourd’hui' : formatHumanDate(onDate)}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Paramètres du comptage"
          onPress={openSettings}
          style={({ pressed }) => [
            styles.headerButton,
            pressed && styles.pressed,
          ]}
        >
          <Ionicons name="settings-outline" size={20} color={p.text} />
        </Pressable>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 16) + 16 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <EntryBand amount={entryAmount} />
        <View style={styles.counterCard}>
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
              <Defs>
                <RadialGradient id="cxCardGlow" cx="50%" cy="0%" r="85%">
                  <Stop offset="0" stopColor={gold} stopOpacity={0.13} />
                  <Stop offset="0.6" stopColor={gold} stopOpacity={0.035} />
                  <Stop offset="1" stopColor={gold} stopOpacity={0} />
                </RadialGradient>
              </Defs>
              <Rect
                x="0"
                y="0"
                width="100%"
                height="100%"
                fill="url(#cxCardGlow)"
              />
            </Svg>
          </View>
          <View style={styles.counterMain}>
            <View style={styles.repBlock}>
              <Text
                accessibilityLiveRegion="polite"
                accessibilityLabel={`${repText} ${unit}`}
                numberOfLines={1}
                style={[
                  styles.repValue,
                  {
                    fontSize: repFontSize,
                    lineHeight: Math.round(repFontSize * 1.05),
                  },
                ]}
              >
                {repText}
              </Text>
              <Text
                style={[styles.repUnit, unitIsLong && styles.repUnitSmall]}
                numberOfLines={1}
              >
                {unit}
              </Text>
            </View>
            <View style={styles.counterDivider} pointerEvents="none" />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Vue détaillée"
              onPress={goToDetails}
              hitSlop={10}
              style={({ pressed }) => [
                styles.chartButton,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons name="stats-chart" size={14} color={gold} />
            </Pressable>
          </View>
        </View>

        <View style={styles.addWrap}>
          <View pointerEvents="none" style={styles.addRing} />
          <View style={styles.bigAddShadow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={addActionLabel}
              accessibilityState={{ disabled: !canCount || saving }}
              disabled={!canCount || saving}
              onPress={handleCount}
              style={({ pressed }) => [
                styles.bigAdd,
                pressed && styles.bigAddPressed,
                (!canCount || saving) && styles.disabled,
              ]}
            >
              <View
                pointerEvents="none"
                style={StyleSheet.absoluteFill}
              >
                <Svg width={190} height={190}>
                  <Defs>
                    <RadialGradient
                      id="cxBigAdd"
                      cx="35%"
                      cy="28%"
                      r="78%"
                    >
                      <Stop
                        offset="0"
                        stopColor={mixHex(gold, 'light', 0.55)}
                      />
                      <Stop
                        offset="0.35"
                        stopColor={mixHex(gold, 'light', 0.28)}
                      />
                      <Stop offset="0.68" stopColor={gold} />
                      <Stop
                        offset="1"
                        stopColor={mixHex(gold, 'dark', 0.16)}
                      />
                    </RadialGradient>
                  </Defs>
                  <Circle cx={95} cy={95} r={95} fill="url(#cxBigAdd)" />
                  <Circle
                    cx={95}
                    cy={95}
                    r={94}
                    fill="none"
                    stroke={withAlpha('#ffffff', 0.3)}
                    strokeWidth={1.5}
                  />
                </Svg>
              </View>
              <View pointerEvents="none" style={styles.plusIcon}>
                <View style={styles.plusBarH} />
                <View style={styles.plusBarV} />
              </View>
            </Pressable>
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={addActionLabel}
          accessibilityState={{ disabled: !canCount || saving }}
          disabled={!canCount || saving}
          onPress={handleCount}
          style={({ pressed }) => [
            styles.addChip,
            pressed && styles.pressed,
            (!canCount || saving) && styles.disabled,
          ]}
        >
          <Text style={styles.addChipText} numberOfLines={1}>
            {addLabel}
          </Text>
        </Pressable>

        <View style={styles.setsRow}>
          <View style={styles.setsSide}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                direction === 'down'
                  ? `Rétablir ${step} ${unit}`
                  : `Retirer ${step} ${unit}`
              }
              accessibilityState={{ disabled: !canDecrease || saving }}
              disabled={!canDecrease || saving}
              onPress={() => applyDelta(-step)}
              style={({ pressed }) => [
                styles.stepButton,
                pressed && styles.pressed,
                (!canDecrease || saving) && styles.disabled,
              ]}
            >
              <Text style={styles.stepButtonText}>− {step}</Text>
            </Pressable>
          </View>
          <View
            style={styles.setsBlock}
            accessibilityLiveRegion="polite"
            accessibilityLabel={`${sets} séries`}
          >
            <Text style={styles.setsValue}>
              {String(sets).padStart(2, '0')}
            </Text>
            <Text style={styles.setsLabel}>séries</Text>
          </View>
          <View style={styles.setsSide}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Ajouter ${step} ${unit}`}
              accessibilityState={{ disabled: !canIncrease || saving }}
              disabled={!canIncrease || saving}
              onPress={() => applyDelta(step)}
              style={({ pressed }) => [
                styles.stepButton,
                styles.stepButtonPlus,
                pressed && styles.pressed,
                (!canIncrease || saving) && styles.disabled,
              ]}
            >
              <Text style={[styles.stepButtonText, styles.stepButtonTextPlus]}>
                + {step}
              </Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.statsCard} accessibilityLabel="Objectif, progression et restant">
          {stats.map((item, index) => (
            <View
              key={item.key}
              style={[styles.stat, index > 0 && styles.statBordered]}
            >
              <View style={styles.statHead}>
                <Ionicons name={item.icon} size={12} color={gold} />
                <Text style={styles.statKey} numberOfLines={1}>
                  {item.label}
                </Text>
              </View>
              <Text
                style={[
                  styles.statValue,
                  item.value.length > 7 && styles.statValueSmall,
                ]}
                numberOfLines={1}
                accessibilityLabel={`${item.label} : ${item.value} ${item.sub}`}
              >
                {item.value}
              </Text>
              <Text style={styles.statSub} numberOfLines={1}>
                {item.sub}
              </Text>
            </View>
          ))}
        </View>

        {standard ? null : <View style={styles.commentCard}>
          <View style={styles.commentLabelRow}>
            <Ionicons name="chatbubble-outline" size={14} color={p.textMuted} />
            <Text style={styles.commentLabel}>Commentaire</Text>
          </View>
          <TextInput
            value={comment}
            onChangeText={setComment}
            placeholder="Ajouter un commentaire (optionnel)"
            placeholderTextColor={p.textMuted}
            style={styles.commentInput}
            returnKeyType="done"
            onSubmitEditing={() => {
              void handleSave();
            }}
            accessibilityLabel="Commentaire"
            maxLength={500}
          />
        </View>}

        <View style={styles.actionsRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Annuler"
            onPress={handleCancel}
            style={({ pressed }) => [
              styles.actionButton,
              styles.cancelButton,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.cancelText}>Annuler</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Enregistrer le comptage"
            accessibilityState={{ disabled: saving, busy: saving }}
            disabled={saving}
            onPress={() => {
              void handleSave();
            }}
            style={({ pressed }) => [
              styles.actionButton,
              styles.saveButton,
              pressed && styles.pressed,
              saving && styles.disabled,
            ]}
          >
            <Text style={styles.saveText}>
              {saving ? 'Enregistrement…' : 'Enregistrer'}
            </Text>
          </Pressable>
        </View>

        <View style={styles.secondaryRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Vue détaillée"
            onPress={goToDetails}
            style={({ pressed }) => [
              styles.secondaryButton,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons
              name="stats-chart-outline"
              size={15}
              color={p.textSecondary}
            />
            <Text style={styles.secondaryText}>Vue détaillée</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Plus d’options"
            onPress={() => setSheet('more')}
            style={({ pressed }) => [
              styles.secondaryButton,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons
              name="ellipsis-horizontal"
              size={16}
              color={p.textSecondary}
            />
            <Text style={styles.secondaryText}>Plus</Text>
          </Pressable>
        </View>
      </ScrollView>

      {toast ? (
        <View
          pointerEvents="none"
          style={[styles.toastWrap, { top: Math.max(insets.top, 8) + 10 }]}
        >
          <View
            style={styles.toast}
            accessibilityLiveRegion="polite"
            accessibilityRole="alert"
          >
            <Text style={styles.toastText}>{toast}</Text>
          </View>
        </View>
      ) : null}

      <Modal
        visible={sheet !== null}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setSheet(null)}
      >
        <KeyboardAvoidingView
          style={styles.modalRoot}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            accessibilityRole="button"
            accessibilityLabel="Fermer"
            onPress={() => setSheet(null)}
          />
          <View style={styles.sheet}>
            <ScrollView
              style={styles.sheetScroll}
              contentContainerStyle={styles.sheetContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {sheet === 'more' ? (
                <>
                  <View style={styles.sheetHead}>
                    <View style={styles.sheetHeadCopy}>
                      <Text style={styles.sheetTitle}>Plus</Text>
                      <Text style={styles.sheetSubtitle} numberOfLines={1}>
                        {task.title}
                      </Text>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Fermer"
                      onPress={() => setSheet(null)}
                      hitSlop={10}
                      style={({ pressed }) => [
                        styles.sheetClose,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Ionicons name="close" size={20} color={p.text} />
                    </Pressable>
                  </View>
                  {moreItems.map((item) => (
                    <Pressable
                      key={item.key}
                      accessibilityRole="button"
                      accessibilityLabel={item.label}
                      onPress={item.onPress}
                      style={({ pressed }) => [
                        styles.moreItem,
                        pressed && styles.pressed,
                      ]}
                    >
                      <View style={styles.moreIcon}>
                        <Ionicons name={item.icon} size={17} color={gold} />
                      </View>
                      <View style={styles.moreCopy}>
                        <Text style={styles.moreLabel}>{item.label}</Text>
                        <Text style={styles.moreDescription} numberOfLines={1}>
                          {item.description}
                        </Text>
                      </View>
                      <Ionicons
                        name="chevron-forward"
                        size={16}
                        color={p.textMuted}
                      />
                    </Pressable>
                  ))}
                </>
              ) : null}

              {sheet === 'total' ? (
                <>
                  <View style={styles.sheetHead}>
                    <View style={styles.sheetHeadCopy}>
                      <Text style={styles.sheetTitle}>Saisir le total</Text>
                      <Text style={styles.sheetSubtitle}>
                        Total actuel : {formatCount(savedTotal)} {unit} · Objectif :{' '}
                        {formatCount(target)} {unit}
                      </Text>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Fermer"
                      onPress={() => setSheet(null)}
                      hitSlop={10}
                      style={({ pressed }) => [
                        styles.sheetClose,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Ionicons name="close" size={20} color={p.text} />
                    </Pressable>
                  </View>
                  <Text style={styles.fieldLabel}>Nouveau total</Text>
                  <TextInput
                    value={totalDraft}
                    onChangeText={(value) => {
                      setTotalDraft(value);
                      setTotalError(null);
                    }}
                    keyboardType="numeric"
                    placeholder={formatCount(displayedTotal)}
                    placeholderTextColor={p.textMuted}
                    style={[styles.sheetInput, totalError ? styles.inputError : null]}
                    accessibilityLabel="Nouveau total"
                    autoFocus
                    returnKeyType="done"
                    onSubmitEditing={applyTotalSheet}
                  />
                  {totalError ? (
                    <Text accessibilityRole="alert" style={styles.errorText}>
                      {totalError}
                    </Text>
                  ) : null}
                  <Text style={styles.hint}>
                    Le total saisi remplace la valeur affichée. Seule la variation
                    de cette séance sera enregistrée ; le total cumulé reste
                    calculé à partir de la valeur initiale et des exécutions.
                  </Text>
                  <View style={styles.sheetActions}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Annuler la saisie du total"
                      onPress={() => setSheet(null)}
                      style={({ pressed }) => [
                        styles.sheetCancel,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Text style={styles.sheetCancelText}>Annuler</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Appliquer le total"
                      onPress={applyTotalSheet}
                      style={({ pressed }) => [
                        styles.sheetPrimary,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Text style={styles.sheetPrimaryText}>Appliquer</Text>
                    </Pressable>
                  </View>
                </>
              ) : null}

              {sheet === 'proof' ? (
                <>
                  <View style={styles.sheetHead}>
                    <View style={styles.sheetHeadCopy}>
                      <Text style={styles.sheetTitle}>Photo preuve / Note</Text>
                      <Text style={styles.sheetSubtitle}>
                        La photo et le commentaire seront joints à cette exécution.
                      </Text>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Fermer"
                      onPress={() => setSheet(null)}
                      hitSlop={10}
                      style={({ pressed }) => [
                        styles.sheetClose,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Ionicons name="close" size={20} color={p.text} />
                    </Pressable>
                  </View>
                  <ExecutionProofPicker
                    value={proofUri}
                    onChange={setProofUri}
                    disabled={saving}
                  />
                  <Text style={styles.fieldLabel}>Note</Text>
                  <TextInput
                    value={comment}
                    onChangeText={setComment}
                    placeholder="Ajouter un commentaire (optionnel)"
                    placeholderTextColor={p.textMuted}
                    style={styles.sheetInput}
                    accessibilityLabel="Note du comptage"
                    maxLength={500}
                  />
                  <View style={styles.sheetActions}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Terminer"
                      onPress={() => setSheet(null)}
                      style={({ pressed }) => [
                        styles.sheetPrimary,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Text style={styles.sheetPrimaryText}>Terminé</Text>
                    </Pressable>
                  </View>
                </>
              ) : null}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: p.background },
  scroll: { flex: 1 },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 24,
  },
  stateTitle: {
    color: p.text,
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
  stateText: {
    color: p.textSecondary,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  stateRow: { flexDirection: 'row', gap: 8, marginTop: 6 },
  stateButton: {
    minHeight: 42,
    paddingHorizontal: 22,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: p.border,
    backgroundColor: p.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statePrimaryButton: { backgroundColor: gold, borderColor: gold },
  stateButtonText: { color: p.text, fontSize: 13, fontWeight: '600' },
  statePrimaryText: { color: onGold, fontWeight: '700' },

  topGlow: { position: 'absolute', top: 0, left: 0, right: 0, height: 460 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingBottom: 10,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  headerButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: p.border,
    backgroundColor: p.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleWrap: { flex: 1, alignItems: 'center', minWidth: 0 },
  headerTitle: {
    color: p.text,
    fontSize: 17,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  headerSubtitle: { color: p.textMuted, fontSize: 12, marginTop: 2 },
  content: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    paddingHorizontal: 14,
  },

  counterCard: {
    minHeight: 114,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: p.border,
    backgroundColor: p.surface,
    overflow: 'hidden',
    justifyContent: 'center',
    marginBottom: 12,
  },
  counterMain: {
    minHeight: 114,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
  },
  repBlock: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 42,
  },
  repValue: {
    color: p.text,
    fontWeight: '600',
    letterSpacing: -2,
    textAlign: 'center',
    includeFontPadding: false,
    fontVariant: ['tabular-nums'],
  },
  repUnit: {
    color: p.textMuted,
    fontSize: 14.5,
    lineHeight: 18,
    marginTop: 4,
    textAlign: 'center',
  },
  repUnitSmall: { fontSize: 12.5 },
  counterDivider: {
    position: 'absolute',
    right: 29,
    top: 19,
    width: 1,
    height: 76,
    backgroundColor: p.border,
  },
  chartButton: {
    position: 'absolute',
    right: 7,
    bottom: 7,
    width: 27,
    height: 27,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: goldSoft,
    borderWidth: 1,
    borderColor: withAlpha(gold, 0.25),
  },

  addWrap: {
    height: 204,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addRing: {
    position: 'absolute',
    width: 208,
    height: 208,
    borderRadius: 104,
    borderWidth: 1,
    borderColor: withAlpha(gold, 0.11),
  },
  bigAddShadow: {
    width: 190,
    height: 190,
    borderRadius: 95,
    backgroundColor: gold,
    shadowColor: gold,
    shadowOpacity: 0.45,
    shadowRadius: 26,
    shadowOffset: { width: 0, height: 10 },
    elevation: 12,
  },
  bigAdd: {
    width: 190,
    height: 190,
    borderRadius: 95,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: withAlpha(mixHex(gold, 'light', 0.55), 0.5),
  },
  bigAddPressed: { transform: [{ scale: 0.965 }] },
  plusIcon: {
    width: 62,
    height: 62,
    position: 'relative',
  },
  plusBarH: {
    position: 'absolute',
    left: 0,
    top: 26.5,
    width: 62,
    height: 9,
    borderRadius: 5,
    backgroundColor: onGold,
  },
  plusBarV: {
    position: 'absolute',
    left: 26.5,
    top: 0,
    width: 9,
    height: 62,
    borderRadius: 5,
    backgroundColor: onGold,
  },

  addChip: {
    alignSelf: 'center',
    height: 30,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: goldLine,
    backgroundColor: goldSoft,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  addChipText: { color: gold, fontSize: 12, fontWeight: '600' },

  setsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 8,
    paddingBottom: 4,
    marginTop: 2,
  },
  setsSide: { flex: 1, alignItems: 'center' },
  setsBlock: { minWidth: 50, alignItems: 'center' },
  stepButton: {
    minWidth: 92,
    height: 38,
    paddingHorizontal: 12,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: p.border,
    backgroundColor: p.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepButtonPlus: { borderColor: withAlpha(gold, 0.25) },
  stepButtonText: { color: p.text, fontSize: 13, fontWeight: '600' },
  stepButtonTextPlus: { color: gold },
  setsValue: {
    color: p.text,
    fontSize: 31,
    lineHeight: 33,
    fontWeight: '600',
    letterSpacing: -0.8,
    includeFontPadding: false,
    fontVariant: ['tabular-nums'],
  },
  setsLabel: { color: p.textMuted, fontSize: 12, marginTop: 4 },

  statsCard: {
    flexDirection: 'row',
    backgroundColor: p.surface,
    borderWidth: 1,
    borderColor: p.border,
    borderRadius: 16,
    paddingVertical: 10,
    marginTop: 2,
    marginBottom: 10,
  },
  stat: { flex: 1, paddingHorizontal: 8, minWidth: 0 },
  statBordered: { borderLeftWidth: 1, borderLeftColor: p.border },
  statHead: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  statKey: { color: p.textMuted, fontSize: 12, lineHeight: 16 },
  statValue: {
    color: p.text,
    fontSize: 22,
    fontWeight: '600',
    letterSpacing: -0.3,
    lineHeight: 26,
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  statValueSmall: { fontSize: 17 },
  statSub: { color: p.textMuted, fontSize: 12, marginTop: 1 },

  commentCard: {
    backgroundColor: p.surface,
    borderWidth: 1,
    borderColor: p.border,
    borderRadius: 16,
    paddingTop: 10,
    paddingBottom: 10,
    paddingLeft: 12,
    paddingRight: 10,
    marginBottom: 10,
  },
  commentLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  commentLabel: { color: p.textMuted, fontSize: 12, lineHeight: 15 },
  commentInput: {
    height: 60,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: p.border,
    backgroundColor: p.surfaceSecondary,
    color: p.text,
    paddingHorizontal: 12,
    paddingVertical: 0,
    fontSize: 20, fontWeight: '700', },

  actionsRow: { flexDirection: 'row', gap: 8 },
  actionButton: {
    flex: 1,
    minHeight: 45,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  cancelButton: {
    backgroundColor: p.surface,
    borderWidth: 1,
    borderColor: p.border,
  },
  saveButton: {
    backgroundColor: gold,
    borderWidth: 1,
    borderColor: gold,
    shadowColor: gold,
    shadowOpacity: 0.3,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  cancelText: { color: p.text, fontSize: 14, fontWeight: '600' },
  saveText: { color: onGold, fontSize: 14, fontWeight: '700' },

  secondaryRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  secondaryButton: {
    flex: 1,
    minHeight: 38,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: p.border,
    backgroundColor: p.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
  },
  secondaryText: { color: p.textSecondary, fontSize: 12.5, fontWeight: '600' },

  pressed: { opacity: 0.78 },
  disabled: { opacity: 0.4 },

  toastWrap: {
    position: 'absolute',
    left: 14,
    right: 14,
    alignItems: 'center',
    zIndex: 60,
  },
  toast: {
    width: '100%',
    maxWidth: 492,
    backgroundColor: gold,
    borderRadius: 14,
    paddingVertical: 11,
    paddingHorizontal: 14,
    shadowColor: '#000000',
    shadowOpacity: 0.35,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  toastText: {
    color: onGold,
    fontSize: 12.5,
    fontWeight: '600',
    lineHeight: 17,
    textAlign: 'center',
  },

  modalRoot: {
    flex: 1,
    justifyContent: 'flex-end',
    paddingHorizontal: 12,
    paddingBottom: 12,
    backgroundColor: p.overlay,
  },
  sheet: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    maxHeight: '88%',
    backgroundColor: p.surfaceElevated,
    borderWidth: 1,
    borderColor: p.border,
    borderRadius: 26,
    padding: 16,
    shadowColor: '#000000',
    shadowOpacity: 0.4,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: -10 },
    elevation: 16,
  },
  sheetScroll: { flexShrink: 1 },
  sheetContent: { gap: 10, paddingBottom: 2 },
  sheetHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 2,
  },
  sheetHeadCopy: { flex: 1, minWidth: 0 },
  sheetTitle: {
    color: p.text,
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  sheetSubtitle: {
    color: p.textMuted,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 3,
  },
  sheetClose: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: p.border,
    backgroundColor: p.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: p.border,
    backgroundColor: p.surface,
  },
  moreIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: goldSoft,
    borderWidth: 1,
    borderColor: withAlpha(gold, 0.3),
  },
  moreCopy: { flex: 1, minWidth: 0 },
  moreLabel: { color: p.text, fontSize: 14, fontWeight: '600' },
  moreDescription: { color: p.textMuted, fontSize: 12, lineHeight: 16, marginTop: 1 },
  fieldLabel: { color: p.text, fontSize: 12, fontWeight: '600', marginBottom: 4 },
  sheetInput: {
    minHeight: 60,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: p.border,
    backgroundColor: p.surface,
    color: p.text,
    paddingHorizontal: 12,
    paddingVertical: 0,
    fontSize: 20, fontWeight: '700', },
  inputError: { borderColor: p.danger, fontSize: 20, fontWeight: '700', minHeight: 60, },
  errorText: { color: p.danger, fontSize: 12, lineHeight: 16 },
  hint: { color: p.textMuted, fontSize: 12, lineHeight: 16 },
  sheetActions: { flexDirection: 'row', gap: 8, marginTop: 4 },
  sheetCancel: {
    flex: 1,
    minHeight: 44,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: p.border,
    backgroundColor: p.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetCancelText: { color: p.text, fontSize: 13, fontWeight: '600' },
  sheetPrimary: {
    flex: 1,
    minHeight: 44,
    borderRadius: 14,
    backgroundColor: gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetPrimaryText: { color: onGold, fontSize: 13, fontWeight: '700' },
});
