import { Ionicons } from '@expo/vector-icons';
import { dashboardRoute } from '@/utils/lingActions';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { AliveCheck, AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import {
  getTaskById,
  updateTaskFields,
  updateTaskValueConfig,
} from '@/services/tasksService';
import { activePalette as p } from '@/utils/activePalette';
import type { Task } from '@/utils/types';

const DEFAULT_STEP = 10;
const DEFAULT_UNIT = 'répétitions';
const MAX_GOAL = 999999;
const MAX_INITIAL = 999999;
const MAX_STEP = 9999;

function round2(value: number) {
  return Math.round(value * 100) / 100;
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

const gold = p.primary;
const onGold = p.primaryText;
const goldSoft = withAlpha(gold, 0.1);
const goldLine = withAlpha(gold, 0.45);

export default function CounterSettingsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { taskId } = useLocalSearchParams<{ taskId?: string }>();

  const [task, setTask] = useState<Task | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [goalInput, setGoalInput] = useState('');
  const [initialInput, setInitialInput] = useState('0');
  const [stepInput, setStepInput] = useState(String(DEFAULT_STEP));
  const [unitInput, setUnitInput] = useState(DEFAULT_UNIT);
  const [direction, setDirection] = useState<'up' | 'down'>('up');

  const loadFromTask = useCallback((next: Task) => {
    const config = next.valueConfig ?? {};
    setGoalInput(
      next.targetValue > 0 ? formatDecimalInput(next.targetValue) : '',
    );
    setInitialInput(
      formatDecimalInput(
        parseNumberInput(String(config.counterInitialValue ?? 0)) ?? 0,
      ),
    );
    setStepInput(String(resolveStep(config.counterStep)));
    setUnitInput(config.valueUnit?.trim() || DEFAULT_UNIT);
    setDirection(config.counterDirection === 'down' ? 'down' : 'up');
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (!taskId) {
        setLoading(false);
        setLoadError('Ling introuvable.');
        return undefined;
      }

      let active = true;
      setLoading(true);
      setLoadError(null);
      setFormError(null);

      getTaskById(taskId)
        .then((next) => {
          if (!active) return;
          if (!next) {
            setTask(null);
            setLoadError('Ling introuvable.');
            return;
          }
          if (next.trackingType !== 'counter') {
            setTask(next);
            setLoadError('Cette Ling n’utilise pas le comptage.');
            return;
          }
          setTask(next);
          loadFromTask(next);
        })
        .catch((failure: unknown) => {
          if (!active) return;
          setLoadError(
            failure instanceof Error
              ? failure.message
              : 'Chargement de la Ling impossible.',
          );
        })
        .finally(() => {
          if (active) setLoading(false);
        });

      return () => {
        active = false;
      };
    }, [loadFromTask, taskId]),
  );

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace('/(tabs)/mesling');
  };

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

  if (loadError || !task) {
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
        <Text style={styles.stateTitle}>{loadError ?? 'Ling introuvable.'}</Text>
        <View style={styles.stateRow}>
          <Pressable
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.stateButton,
              pressed && styles.pressed,
            ]}
            onPress={handleBack}
          >
            <Text style={styles.stateButtonText}>Retour</Text>
          </Pressable>
          {task && task.trackingType !== 'counter' ? (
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
          ) : null}
        </View>
      </View>
    );
  }

  /* ===== Aperçu vivant des valeurs saisies ===== */
  const previewGoalRaw = parseNumberInput(goalInput);
  const previewGoal =
    previewGoalRaw !== null && previewGoalRaw > 0 ? round2(previewGoalRaw) : 0;
  const previewInitial = Math.max(0, parseNumberInput(initialInput) ?? 0);
  const previewStep = resolveStep(stepInput);
  const previewUnit = unitInput.trim() || DEFAULT_UNIT;
  const directionIsDown = direction === 'down';

  const openOptions = () => {
    if (saving) return;
    router.push({
      pathname: '/Parameters',
      params: { taskId: task.id, toolMode: 'window' },
    });
  };

  const handleApply = async () => {
    if (saving) return;
    setFormError(null);

    const parsedGoal = parseNumberInput(goalInput);
    if (parsedGoal === null || round2(parsedGoal) <= 0) {
      setFormError('Indiquez un objectif supérieur à zéro.');
      return;
    }
    const nextGoal = round2(parsedGoal);
    if (nextGoal > MAX_GOAL) {
      setFormError(`L’objectif ne peut pas dépasser ${formatCount(MAX_GOAL)}.`);
      return;
    }

    const parsedInitial = parseNumberInput(initialInput);
    if (parsedInitial === null || round2(parsedInitial) < 0) {
      setFormError('La valeur initiale doit être zéro ou positive.');
      return;
    }
    const nextInitial = round2(parsedInitial);
    if (nextInitial > MAX_INITIAL) {
      setFormError(
        `La valeur initiale ne peut pas dépasser ${formatCount(MAX_INITIAL)}.`,
      );
      return;
    }

    const parsedStep = parseNumberInput(stepInput);
    if (
      parsedStep === null ||
      parsedStep < 1 ||
      Math.abs(parsedStep - Math.round(parsedStep)) > 1e-9
    ) {
      setFormError(
        'Le pas du compteur doit être un nombre entier supérieur ou égal à 1.',
      );
      return;
    }
    const nextStep = Math.round(parsedStep);
    if (nextStep > MAX_STEP) {
      setFormError(
        `Le pas du compteur ne peut pas dépasser ${formatCount(MAX_STEP)}.`,
      );
      return;
    }

    const nextUnit = unitInput.trim() || DEFAULT_UNIT;

    setSaving(true);
    try {
      // Relecture fraîche pour ne patcher que les champs du comptage.
      const fresh = await getTaskById(task.id);
      if (!fresh) throw new Error('Ling introuvable.');
      if (fresh.trackingType !== 'counter') {
        throw new Error('Cette Ling n’utilise pas le comptage.');
      }

      // updateTaskFields vérifie les droits d’écriture et ne touche qu’à l’objectif.
      // updateTaskValueConfig fusionne le valueConfig existant (plans, colonnes, etc.).
      await updateTaskFields(fresh.id, { targetValue: nextGoal });
      await updateTaskValueConfig(fresh.id, fresh.valueConfig ?? {}, {
        counterInitialValue: nextInitial,
        counterStep: nextStep,
        counterDirection: direction,
        valueUnit: nextUnit,
      });

      if (router.canGoBack()) {
        router.back();
      } else {
        // Route Counter* ajoutée à _layout ; les types Expo Router seront régénérés au build.
        router.replace({
          pathname: '/CounterExecutionScreen',
          params: { taskId: fresh.id },
        } as never);
      }
    } catch (failure: unknown) {
      Alert.alert(
        'Enregistrement impossible',
        failure instanceof Error ? failure.message : 'Réessayez.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.root}>
      <View pointerEvents="none" style={styles.topGlow}>
        <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
          <Defs>
            <RadialGradient id="csTopGlow" cx="50%" cy="0%" r="85%">
              <Stop offset="0" stopColor={gold} stopOpacity={0.14} />
              <Stop offset="0.55" stopColor={gold} stopOpacity={0.035} />
              <Stop offset="1" stopColor={gold} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#csTopGlow)" />
        </Svg>
      </View>

      <View
        style={[
          styles.header,
          { paddingTop: Math.max(insets.top, 8) + 4 },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Retour"
          onPress={handleBack}
          hitSlop={8}
          style={({ pressed }) => [
            styles.backButton,
            pressed && styles.pressed,
          ]}
        >
          <Ionicons name="arrow-back" size={22} color={p.text} />
        </Pressable>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            Paramètres du comptage
          </Text>
          <View style={styles.headerSubtitleRow}>
            <Text style={styles.headerSubtitle}>Comptage</Text>
            <View style={styles.headerDot} />
            <Text
              style={[styles.headerSubtitle, styles.headerTaskTitle]}
              numberOfLines={1}
            >
              {task.title}
            </Text>
          </View>
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 16) + 24 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.introHint}>
          Ces réglages pilotent l’écran « Exécuter le comptage » : le compteur,
          les séries et la progression.
        </Text>

        <View style={styles.fieldBlock}>
          <Text style={styles.fieldLabel}>Objectif</Text>
          <View style={styles.goalRow}>
            <TextInput
              value={goalInput}
              onChangeText={(value) => {
                setGoalInput(value);
                setFormError(null);
              }}
              keyboardType="numeric"
              placeholder="100"
              placeholderTextColor={p.textMuted}
              style={[styles.input, styles.goalInput]}
              accessibilityLabel="Objectif"
              maxLength={9}
              returnKeyType="next"
            />
            <Text style={styles.goalSuffix} numberOfLines={2}>
              {previewUnit} à atteindre
            </Text>
          </View>
          <Text style={styles.hint}>
            La progression et le restant se calculent par rapport à cet objectif.
          </Text>
        </View>

        <View style={styles.fieldBlock}>
          <Text style={styles.fieldLabel}>Valeur initiale</Text>
          <TextInput
            value={initialInput}
            onChangeText={(value) => {
              setInitialInput(value);
              setFormError(null);
            }}
            keyboardType="numeric"
            placeholder="0"
            placeholderTextColor={p.textMuted}
            style={styles.input}
            accessibilityLabel="Valeur initiale"
            maxLength={9}
            returnKeyType="next"
          />
          <Text style={styles.hint}>
            Point de départ du compteur. Le total actuel = valeur initiale +
            exécutions enregistrées.
          </Text>
        </View>

        <View style={styles.fieldRow}>
          <View style={styles.fieldHalf}>
            <Text style={styles.fieldLabel}>Pas du compteur</Text>
            <TextInput
              value={stepInput}
              onChangeText={(value) => {
                setStepInput(value);
                setFormError(null);
              }}
              keyboardType="numeric"
              placeholder="10"
              placeholderTextColor={p.textMuted}
              style={styles.input}
              accessibilityLabel="Pas du compteur"
              maxLength={5}
              returnKeyType="next"
            />
          </View>
          <View style={styles.fieldHalf}>
            <Text style={styles.fieldLabel}>Unité</Text>
            <TextInput
              value={unitInput}
              onChangeText={(value) => {
                setUnitInput(value);
                setFormError(null);
              }}
              placeholder="répétitions"
              placeholderTextColor={p.textMuted}
              style={styles.input}
              accessibilityLabel="Unité du compteur"
              maxLength={24}
              returnKeyType="done"
            />
          </View>
        </View>
        <Text style={[styles.hint, styles.hintBelowRow]}>
          {directionIsDown
            ? `Chaque appui sur + retire ${previewStep} ${previewUnit} du total ; − le rétablit.`
            : `Chaque appui sur + ajoute ${previewStep} ${previewUnit} au total ; − le retire.`}
        </Text>

        <View style={styles.fieldBlock}>
          <Text style={styles.fieldLabel}>Sens du comptage</Text>
          <View style={styles.segmentRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Sens croissant"
              accessibilityState={{ selected: direction === 'up' }}
              onPress={() => {
                setDirection('up');
                setFormError(null);
              }}
              style={({ pressed }) => [
                styles.segment,
                direction === 'up' && styles.segmentActive,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons
                name="trending-up-outline"
                size={17}
                color={direction === 'up' ? gold : p.textSecondary}
              />
              <View style={styles.segmentCopy}>
                <Text
                  style={[
                    styles.segmentTitle,
                    direction === 'up' && styles.segmentTitleActive,
                  ]}
                >
                  Croissant
                </Text>
                <Text style={styles.segmentSub}>Chaque appui ajoute</Text>
              </View>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Sens décroissant"
              accessibilityState={{ selected: direction === 'down' }}
              onPress={() => {
                setDirection('down');
                setFormError(null);
              }}
              style={({ pressed }) => [
                styles.segment,
                direction === 'down' && styles.segmentActive,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons
                name="trending-down-outline"
                size={17}
                color={direction === 'down' ? gold : p.textSecondary}
              />
              <View style={styles.segmentCopy}>
                <Text
                  style={[
                    styles.segmentTitle,
                    direction === 'down' && styles.segmentTitleActive,
                  ]}
                >
                  Décroissant
                </Text>
                <Text style={styles.segmentSub}>Chaque appui retire</Text>
              </View>
            </Pressable>
          </View>
          <Text style={styles.hint}>
            Le grand + de l’écran d’exécution suit ce sens ; le total reste la
            valeur initiale + les exécutions, dans les deux cas.
          </Text>
        </View>

        <View style={styles.seriesCard}>
          <View style={styles.seriesIcon}>
            <Ionicons name="layers-outline" size={17} color={gold} />
          </View>
          <View style={styles.seriesCopy}>
            <Text style={styles.seriesTitle}>Séries</Text>
            <Text style={styles.seriesHint}>
              Une série correspond à un pas du compteur (10 par défaut) ; le
              nombre de séries est enregistré avec chaque exécution.
            </Text>
          </View>
          <View style={styles.seriesBadge}>
            <Text style={styles.seriesBadgeText}>Pas de {previewStep}</Text>
          </View>
        </View>

        <View style={styles.previewCard}>
          <Text style={styles.previewLabel}>APERÇU DU COMPTEUR</Text>
          <View style={styles.previewInner}>
            <View style={styles.previewHero}>
              <Text style={styles.previewValue} numberOfLines={1}>
                {formatCount(previewInitial)}
              </Text>
              <Text style={styles.previewUnit} numberOfLines={1}>
                {previewUnit}
              </Text>
            </View>
            <View style={styles.previewMeta}>
              <Text style={styles.previewMetaLine} numberOfLines={1}>
                Objectif : {previewGoal > 0 ? formatCount(previewGoal) : '—'}
              </Text>
              <Text style={styles.previewMetaLine} numberOfLines={1}>
                Pas : {previewStep} · Sens :{' '}
                {directionIsDown ? 'décroissant' : 'croissant'}
              </Text>
            </View>
          </View>
        </View>

        {formError ? (
          <View style={styles.errorBox} accessibilityRole="alert">
            <Ionicons
              name="alert-circle-outline"
              size={15}
              color={p.danger}
            />
            <Text style={styles.errorBoxText}>{formError}</Text>
          </View>
        ) : null}

        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Appliquer les paramètres du comptage"
            accessibilityState={{ disabled: saving, busy: saving }}
            disabled={saving}
            onPress={() => {
              void handleApply();
            }}
            style={({ pressed }) => [
              styles.primaryButton,
              pressed && styles.pressed,
              saving && styles.disabled,
            ]}
          >
            <AliveCheck size={17} color={onGold} />
            <Text style={styles.primaryButtonText}>
              {saving ? 'Application…' : 'Appliquer'}
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Options de la fenêtre"
            accessibilityState={{ disabled: saving }}
            disabled={saving}
            onPress={openOptions}
            style={({ pressed }) => [
              styles.optionsButton,
              pressed && styles.pressed,
              saving && styles.disabled,
            ]}
          >
            <Ionicons name="options-outline" size={17} color={p.text} />
            <Text style={styles.optionsButtonText}>Options de la fenêtre</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Annuler"
            onPress={handleBack}
            style={({ pressed }) => [
              styles.cancelLink,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.cancelLinkText}>Annuler</Text>
          </Pressable>
        </View>
      </ScrollView>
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
    gap: 6,
    paddingHorizontal: 14,
    paddingBottom: 10,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  backButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -6,
  },
  headerTitleWrap: { flex: 1, minWidth: 0 },
  headerTitle: {
    color: p.text,
    fontSize: 20,
    fontWeight: '600',
    letterSpacing: -0.3,
  },
  headerSubtitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
    minWidth: 0,
  },
  headerSubtitle: { color: p.textMuted, fontSize: 12.5, lineHeight: 17 },
  headerDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: gold,
  },
  headerTaskTitle: { flexShrink: 1 },

  content: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    paddingHorizontal: 14,
  },
  introHint: {
    color: p.textMuted,
    fontSize: 12,
    lineHeight: 17,
    marginBottom: 12,
  },

  fieldBlock: { marginBottom: 12 },
  fieldRow: { flexDirection: 'row', gap: 10, marginBottom: 6 },
  fieldHalf: { flex: 1, minWidth: 0 },
  fieldLabel: {
    color: p.text,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
    marginBottom: 4,
  },
  input: {
    minHeight: 60,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: p.border,
    backgroundColor: p.surfaceSecondary,
    color: p.text,
    paddingHorizontal: 12,
    paddingVertical: 0,
    fontSize: 20,
    fontWeight: '700',
  },
  goalRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  goalInput: { width: 112, flexGrow: 0, flexShrink: 0, fontSize: 20, fontWeight: '700', minHeight: 60, },
  goalSuffix: {
    flex: 1,
    color: p.textMuted,
    fontSize: 12,
    lineHeight: 16,
  },
  hint: { color: p.textMuted, fontSize: 12, lineHeight: 16, marginTop: 5 },
  hintBelowRow: { marginTop: 0, marginBottom: 12 },

  segmentRow: { flexDirection: 'row', gap: 8 },
  segment: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: p.border,
    backgroundColor: p.surface,
    paddingVertical: 10,
    paddingHorizontal: 10,
  },
  segmentActive: { borderColor: goldLine, backgroundColor: goldSoft },
  segmentCopy: { flex: 1, minWidth: 0 },
  segmentTitle: { color: p.text, fontSize: 13, fontWeight: '600' },
  segmentTitleActive: { color: gold },
  segmentSub: {
    color: p.textMuted,
    fontSize: 12,
    lineHeight: 16,
    marginTop: 1,
  },

  seriesCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: p.border,
    backgroundColor: p.surface,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 10,
  },
  seriesIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: goldSoft,
    borderWidth: 1,
    borderColor: withAlpha(gold, 0.3),
  },
  seriesCopy: { flex: 1, minWidth: 0 },
  seriesTitle: { color: p.text, fontSize: 13, fontWeight: '600' },
  seriesHint: {
    color: p.textMuted,
    fontSize: 12,
    lineHeight: 16,
    marginTop: 1,
  },
  seriesBadge: {
    borderRadius: 99,
    borderWidth: 1,
    borderColor: goldLine,
    backgroundColor: goldSoft,
    paddingVertical: 4,
    paddingHorizontal: 9,
  },
  seriesBadgeText: { color: gold, fontSize: 12, fontWeight: '600' },

  previewCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: p.border,
    backgroundColor: p.surface,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 10,
  },
  previewLabel: {
    color: gold,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.3,
    marginBottom: 6,
  },
  previewInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: p.border,
    backgroundColor: p.background,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  previewHero: { alignItems: 'center', minWidth: 72 },
  previewValue: {
    color: p.text,
    fontSize: 28,
    lineHeight: 31,
    fontWeight: '600',
    letterSpacing: -0.6,
    includeFontPadding: false,
    fontVariant: ['tabular-nums'],
  },
  previewUnit: { color: p.textMuted, fontSize: 12, marginTop: 2 },
  previewMeta: { flex: 1, minWidth: 0, alignItems: 'flex-end', gap: 3 },
  previewMetaLine: {
    color: p.textSecondary,
    fontSize: 12,
    lineHeight: 16,
    textAlign: 'right',
  },

  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: withAlpha(p.danger, 0.35),
    backgroundColor: withAlpha(p.danger, 0.1),
    paddingVertical: 9,
    paddingHorizontal: 12,
    marginBottom: 10,
  },
  errorBoxText: { flex: 1, color: p.danger, fontSize: 12, lineHeight: 17 },

  actions: { gap: 8, marginTop: 2 },
  primaryButton: {
    minHeight: 46,
    borderRadius: 14,
    backgroundColor: gold,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
    shadowColor: gold,
    shadowOpacity: 0.3,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  primaryButtonText: {
    color: onGold,
    fontSize: 12.5,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  optionsButton: {
    minHeight: 44,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: p.border,
    backgroundColor: p.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  optionsButtonText: {
    color: p.text,
    fontSize: 12.5,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  cancelLink: {
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
  },
  cancelLinkText: { color: p.textMuted, fontSize: 12, fontWeight: '500' },

  pressed: { opacity: 0.78 },
  disabled: { opacity: 0.5 },
});
