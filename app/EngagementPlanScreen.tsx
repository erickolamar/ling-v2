import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { getActiveEngagementPlan, saveEngagementPlanVersion } from '@/services/engagementPlanService';
import { createProgramSessions } from '@/services/programSessionsService';
import { getTaskById, saveTask } from '@/services/tasksService';
import { activePalette as p } from '@/utils/activePalette';
import { addDays, formatHumanDate, todayKey } from '@/utils/date';
import type { DisciplineLevel, EngagementNature } from '@/utils/engagementPlan';
import { executionRoute } from '@/utils/executionNavigation';
import { generateProgramSessions } from '@/utils/reformV2';
import {
  adaptObjectiveToTargets,
  allocatePlan,
  createPlanConfigFromTask,
  planCoverage,
  planOccurrences,
  planOccurrenceCount,
  rebuildPlanSlotsForTask,
  togglePlanSlotLock,
  updatePlanSlotTarget,
  type EngagementPlanConfig,
} from '@/utils/engagementPlanModel';
import { parseSmartInput } from '@/utils/smartInput';
import {
  countPlannedOccurrences,
  createEmptyTaskForm,
  createTaskFromForm,
  getTrackingTypeLabel,
  type ReportingFrequencyPreset,
  type Task,
  type TaskFormValues,
  type TrackingType,
} from '@/utils/types';

type Step = 1 | 2 | 3;
type OpenPanel = 'objective' | 'frequency' | 'hours' | 'sessions' | null;

const GUIDED_TYPES: TrackingType[] = ['valeur_simple', 'chronocompta', 'execution', 'counter', 'counting_list', 'program'];

function isGuidedType(type: TrackingType) {
  return GUIDED_TYPES.includes(type);
}

const NATURE_LABELS: Record<EngagementNature, string> = {
  achieve: 'Atteindre',
  cap: 'Plafond',
  maintain: 'Maintenir',
  reduce: 'Réduire',
};

const LEVELS: { id: DisciplineLevel; label: string }[] = [
  { id: 'libre', label: 'Libre' },
  { id: 'vigilant', label: 'Vigilant' },
  { id: 'rigoureux', label: 'Rigoureux' },
];

const CADENCES: { id: 'weekly' | 'monthly' | 'per_occurrence'; label: string }[] = [
  { id: 'per_occurrence', label: 'Par séance' },
  { id: 'weekly', label: 'Hebdomadaire' },
  { id: 'monthly', label: 'Mensuel' },
];

function numberFromInput(value: string) {
  const parsed = Number(value.replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : NaN;
}

function uniqueTimes(plan: EngagementPlanConfig) {
  return Array.from(new Set(plan.slots.map((slot) => slot.time).filter((time): time is string => Boolean(time))));
}

function periodLabel(task: Task) {
  return `${formatHumanDate(task.startDate)} → ${formatHumanDate(task.endDate)}`;
}

function subOccurrenceCount(plan: EngagementPlanConfig) {
  if (!plan.slots.length) return 0;
  return Math.max(...planOccurrences(plan).map((group) => group.slots.length));
}

function Toggle({ value, onChange, label }: { value: boolean; onChange: () => void; label: string }) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      onPress={onChange}
      style={[styles.toggle, value && styles.toggleOn]}
    >
      <View style={[styles.toggleThumb, value && styles.toggleThumbOn]} />
    </Pressable>
  );
}

function Stepper({ value, onChange, label }: { value: number; onChange: (next: number) => void; label: string }) {
  return (
    <View style={styles.stepper}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Diminuer ${label}`}
        onPress={() => onChange(Math.max(1, value - 1))}
        style={styles.stepperButton}
      >
        <Text style={styles.stepperButtonText}>−</Text>
      </Pressable>
      <Text style={styles.stepperValue}>{value}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Augmenter ${label}`}
        onPress={() => onChange(Math.min(5, value + 1))}
        style={styles.stepperButton}
      >
        <Text style={styles.stepperButtonText}>+</Text>
      </Pressable>
    </View>
  );
}

export default function EngagementPlanScreen() {
  const router = useRouter();
  const { taskId } = useLocalSearchParams<{ taskId?: string }>();
  const [task, setTask] = useState<Task | null>(null);
  const [plan, setPlan] = useState<EngagementPlanConfig | null>(null);
  const [newForm, setNewForm] = useState<TaskFormValues | null>(null);
  const [programDraft, setProgramDraft] = useState<Parameters<typeof generateProgramSessions>[0] | null>(null);
  const [needsTarget, setNeedsTarget] = useState(false);
  const [inlineTarget, setInlineTarget] = useState('');
  const [inlineTargetError, setInlineTargetError] = useState('');
  const [declaration, setDeclaration] = useState('');
  const [declarationError, setDeclarationError] = useState('');
  const [declarationMeta, setDeclarationMeta] = useState<{
    valueLabel: string;
    frequencyLabel: string;
    periodLabel: string;
  } | null>(null);
  const [version, setVersion] = useState(0);
  const [step, setStep] = useState<Step>(1);
  const [m1Enriched, setM1Enriched] = useState(false);
  const [openPanel, setOpenPanel] = useState<OpenPanel>(null);
  const [showPriority, setShowPriority] = useState(false);
  const [objectiveText, setObjectiveText] = useState('');
  const [countText, setCountText] = useState('1');
  const [timesText, setTimesText] = useState('');
  const [toleranceText, setToleranceText] = useState('10');
  const [baselineText, setBaselineText] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const isNew = !taskId;

  useFocusEffect(useCallback(() => {
    let live = true;
    if (!taskId) {
      setLoading(false);
      setError('');
      return undefined;
    }
    setLoading(true);
    Promise.all([getTaskById(taskId), getActiveEngagementPlan(taskId)])
      .then(([loadedTask, active]) => {
        if (!live) return;
        if (!loadedTask) {
          setError('Ling introuvable.');
          setLoading(false);
          return;
        }
        const rawPlan = active?.config ?? createPlanConfigFromTask(loadedTask);
        const nextPlan: EngagementPlanConfig = {
          ...rawPlan,
          disciplineLevel: rawPlan.disciplineLevel ?? 'vigilant',
          reportingEnabled: rawPlan.reportingEnabled ?? false,
          reportingCadence: rawPlan.reportingCadence ?? 'weekly',
          reportingRequired: rawPlan.reportingRequired ?? false,
          supervisionEnabled: rawPlan.supervisionEnabled ?? false,
          remindersEnabled: rawPlan.remindersEnabled ?? false,
          priority: rawPlan.priority ?? { importance: 3, urgency: 3 },
        };
        setTask(loadedTask);
        setPlan(nextPlan);
        setVersion(active?.version ?? 0);
        setObjectiveText(nextPlan.objective !== undefined ? String(nextPlan.objective) : '');
        setCountText(String(Math.max(1, planOccurrenceCount(nextPlan))));
        setTimesText(uniqueTimes(nextPlan).join(', '));
        setToleranceText(
          nextPlan.tolerance
            ? String(nextPlan.tolerance.value)
            : '10',
        );
        setBaselineText(nextPlan.baseline !== undefined ? String(nextPlan.baseline) : '');
        setLoading(false);
      })
      .catch((failure) => {
        if (!live) return;
        setError(failure instanceof Error ? failure.message : 'Chargement impossible.');
        setLoading(false);
      });
    return () => { live = false; };
  }, [taskId]));

  const coverage = useMemo(() => (plan ? planCoverage(plan) : null), [plan]);
  const groups = useMemo(() => (plan ? planOccurrences(plan) : []), [plan]);
  const coveragePercent = coverage?.coverage !== null && coverage?.coverage !== undefined
    ? Math.round(coverage.coverage * 100)
    : null;
  const coverageTone = coveragePercent === null
    ? p.textMuted
    : coveragePercent === 100
      ? p.primary
      : coveragePercent > 100
        ? p.danger
        : p.primary;
  const level = plan?.disciplineLevel ?? 'vigilant';
  const levelLabel = LEVELS.find((item) => item.id === level)?.label ?? 'Vigilant';

  function updatePlan(next: EngagementPlanConfig, syncObjective = true) {
    setPlan(next);
    if (syncObjective) setObjectiveText(next.objective !== undefined ? String(next.objective) : '');
  }

  function applyObjective() {
    if (!plan) return;
    const value = numberFromInput(objectiveText);
    if (!Number.isFinite(value) || value < 0) {
      Alert.alert('Objectif invalide', 'Saisissez une valeur positive ou nulle.');
      return;
    }
    updatePlan(allocatePlan(plan, value));
  }

  function adaptObjective() {
    if (!plan) return;
    updatePlan(adaptObjectiveToTargets(plan));
  }

  function regenerate() {
    if (!plan || !task) return;
    const count = numberFromInput(countText);
    if (!Number.isFinite(count) || count < 1) {
      Alert.alert('Occurrences invalides', 'Indiquez au moins une occurrence.');
      return;
    }
    const times = timesText
      .split(/[,;\s]+/)
      .map((time) => time.trim())
      .filter(Boolean);
    try {
      const next = rebuildPlanSlotsForTask(plan, task, count, times);
      updatePlan(next);
      setCountText(String(Math.max(1, planOccurrenceCount(next))));
      setTimesText(uniqueTimes(next).join(', '));
    } catch (failure) {
      Alert.alert('Occurrences invalides', failure instanceof Error ? failure.message : 'Vérifiez les dates et les heures.');
    }
  }

  function changeTarget(slotId: string, value: string) {
    if (!plan) return;
    const target = numberFromInput(value);
    if (!Number.isFinite(target) || target < 0) return;
    updatePlan(updatePlanSlotTarget(plan, slotId, target, true), false);
  }

  function toggleLock(slotId: string) {
    if (!plan) return;
    updatePlan(togglePlanSlotLock(plan, slotId), false);
  }

  function changeNature(nature: EngagementNature) {
    if (!plan) return;
    updatePlan({ ...plan, nature }, false);
  }

  function applyTolerance() {
    if (!plan) return;
    const value = numberFromInput(toleranceText);
    if (!Number.isFinite(value) || value < 0) {
      Alert.alert('Tolérance invalide', 'Saisissez une tolérance positive ou nulle.');
      return;
    }
    updatePlan({ ...plan, tolerance: { mode: 'percent', value } }, false);
  }

  function applyBaseline() {
    if (!plan) return;
    const value = numberFromInput(baselineText);
    if (!Number.isFinite(value) || value < 0) {
      Alert.alert('Référence invalide', 'Saisissez une référence initiale positive ou nulle.');
      return;
    }
    updatePlan({ ...plan, baseline: value }, false);
  }

  function explicitDaysFromText(text: string) {
    const match = text.match(/(\d+)\s*(jours?|semaines?|mois)/i);
    if (!match) return undefined;
    const count = Number(match[1]);
    if (!Number.isFinite(count) || count < 1) return undefined;
    if (/semaine/i.test(match[2])) return count * 7;
    if (/mois/i.test(match[2])) return count * 30;
    return count;
  }

  function analyzeDeclaration(raw: string) {
    const text = raw.trim();
    if (!text) {
      setDeclarationError('Décrivez votre engagement en une phrase.');
      return;
    }
    setDeclarationError('');
    const parsed = parseSmartInput(text, []);
    const normalizedText = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    let type = (parsed.type ?? 'valeur_simple') as TrackingType;
    if (/programme|jeune|seance|parcours/.test(normalizedText)) {
      type = 'program';
    } else if (/liste|prospect|contact|ajouter des lignes|compter des lignes/.test(normalizedText) && !/budget|depense|fcfa|argent/.test(normalizedText)) {
      type = 'counting_list';
    } else if (type === 'valeur_simple' && parsed.value === undefined) {
      type = 'execution';
    }
    if (!isGuidedType(type)) {
      Alert.alert(
        'Type à choisir',
        'Cet assistant guidé prend en charge Valeur simple, Chronocomptage, Fait / non fait, Comptage, Liste comptage et Programme. Pour ce type, utilisez la création classique.',
      );
      return;
    }
    const form = createEmptyTaskForm();
    const startDate = parsed.date || todayKey();
    const frequency = parsed.frequency || 'Chaque jour';
    const preset: ReportingFrequencyPreset = /semaine|hebdo/i.test(frequency)
      ? 'weekly'
      : /mois|mensuel/i.test(frequency)
        ? 'monthly'
        : /jour|matin|soir|quotidien/i.test(frequency)
          ? 'daily'
          : 'daily';
    const explicitDays = explicitDaysFromText(text);
    const durationDays = Math.max(1, parsed.durationDays ?? explicitDays ?? (type === 'program' ? 12 : 30));
    const endDate = addDays(startDate, durationDays - 1);
    const title = parsed.draftTitle?.trim() || text.slice(0, 70);

    form.title = title;
    form.description = text;
    form.trackingType = type;
    form.startDate = startDate;
    form.endDate = endDate;
    form.executionTime = /soir/i.test(frequency) ? '20:00' : '08:00';
    form.reportingFrequency = preset;
    form.reportingFrequencyPreset = preset;

    const finishPreview = (previewForm: TaskFormValues, options?: { needsTarget?: boolean; meta?: { valueLabel: string; frequencyLabel: string; periodLabel: string }; programInput?: Parameters<typeof generateProgramSessions>[0] | null }) => {
      const preview = createTaskFromForm(previewForm);
      const previewPlan = createPlanConfigFromTask(preview);
      setNewForm(previewForm);
      setTask(preview);
      setPlan(previewPlan);
      setObjectiveText(previewPlan.objective !== undefined ? String(previewPlan.objective) : '');
      setCountText(String(Math.max(1, planOccurrenceCount(previewPlan))));
      setTimesText(uniqueTimes(previewPlan).join(', '));
      setVersion(0);
      setError('');
      setNeedsTarget(Boolean(options?.needsTarget));
      setInlineTarget('');
      setInlineTargetError('');
      if (options?.programInput !== undefined) setProgramDraft(options.programInput);
      else setProgramDraft(null);
      setDeclarationMeta(options?.meta ?? null);
      setStep(1);
      setM1Enriched(false);
      setOpenPanel(null);
    };

    if (type === 'program') {
      const programInput: Parameters<typeof generateProgramSessions>[0] = {
        startDate,
        endDate,
        frequency: preset === 'weekly' ? 'weekly' : preset === 'monthly' ? 'monthly' : 'daily',
        startTime: '00:00',
        endTime: '18:00',
        namingPrefix: 'Séance',
        objective: text,
        launchMode: 'manual',
        toleranceMinutes: 15,
        reminders: { beforeStart: 15, atStart: 0, beforeEnd: 15, atEnd: 0, report: false },
      };
      const generated = generateProgramSessions(programInput);
      if (!generated.length) {
        Alert.alert('Période invalide', 'Vérifiez les dates et les horaires du programme.');
        return;
      }
      form.targetValue = String(generated.length);
      form.valueUnit = 'séances';
      finishPreview(form, {
        programInput,
        meta: {
          valueLabel: `${generated.length} séance${generated.length > 1 ? 's' : ''}`,
          frequencyLabel: preset === 'weekly' ? 'Chaque semaine' : preset === 'monthly' ? 'Chaque mois' : 'Chaque jour',
          periodLabel: `${formatHumanDate(startDate)} → ${formatHumanDate(endDate)}`,
        },
      });
      return;
    }

    if (type === 'counter' || type === 'counting_list') {
      const target = typeof parsed.value === 'number' && parsed.value > 0 ? parsed.value : undefined;
      if (type === 'counter') {
        form.valueUnit = parsed.unit || 'répétitions';
        form.counterInitialValue = '0';
        form.counterStep = '10';
        form.counterDirection = 'up';
      } else {
        form.valueUnit = 'lignes';
        form.listType = 'single';
      }
      form.targetValue = String(target ?? 1);
      finishPreview(form, {
        needsTarget: !target,
        meta: {
          valueLabel: target ? `${target} ${form.valueUnit}` : 'Objectif à préciser',
          frequencyLabel: frequency,
          periodLabel: explicitDays || parsed.durationDays ? `${formatHumanDate(startDate)} → ${formatHumanDate(endDate)}` : '',
        },
      });
      return;
    }

    const occurrenceEstimate = Math.max(1, countPlannedOccurrences(startDate, endDate, preset));
    const value = parsed.value ?? 1;
    const unit = parsed.unit || (type === 'execution' ? 'occurrences' : type === 'chronocompta' ? 'heures' : 'unités');
    const perOccurrenceTarget = type === 'execution' ? 1 : value;
    const globalTarget = type === 'execution' ? 1 : perOccurrenceTarget * occurrenceEstimate;

    form.targetValue = String(globalTarget);
    form.valueUnit = unit;
    form.valueEntryMode = 'realized';
    form.chronocomptaMinutes = String(parsed.stepMinutes ?? 12);
    form.chronocomptaTargetMode = 'auto';
    finishPreview(form, {
      meta: {
        valueLabel: type === 'execution' ? 'Fait / non fait' : `${perOccurrenceTarget} ${unit}`,
        frequencyLabel: frequency,
        periodLabel: parsed.durationDays ? `${formatHumanDate(startDate)} → ${formatHumanDate(endDate)}` : '',
      },
    });
  }

  function resetDeclaration() {
    setTask(null);
    setPlan(null);
    setNewForm(null);
    setProgramDraft(null);
    setNeedsTarget(false);
    setInlineTarget('');
    setInlineTargetError('');
    setDeclarationMeta(null);
    setDeclarationError('');
    setVersion(0);
    setStep(1);
    setM1Enriched(false);
    setOpenPanel(null);
  }

  function applyInlineTarget() {
    if (!newForm || !task || !plan) return;
    const value = numberFromInput(inlineTarget);
    if (!Number.isFinite(value) || value <= 0) {
      setInlineTargetError('Saisissez un objectif supérieur à zéro.');
      return;
    }
    const nextForm: TaskFormValues = { ...newForm, targetValue: String(value) };
    setNewForm(nextForm);
    setTask({ ...task, targetValue: value });
    setPlan(allocatePlan(plan, value));
    setObjectiveText(String(value));
    setNeedsTarget(false);
    setInlineTargetError('');
    setDeclarationMeta((current) => current ? { ...current, valueLabel: `${value} ${nextForm.valueUnit}` } : current);
  }

  function startVoice() {
    if (Platform.OS !== 'web') {
      Alert.alert('Dictée vocale', 'La dictée sera activée dans la version mobile native.');
      return;
    }
    const SpeechRecognition =
      (globalThis as { SpeechRecognition?: new () => any; webkitSpeechRecognition?: new () => any }).SpeechRecognition ??
      (globalThis as { webkitSpeechRecognition?: new () => any }).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      Alert.alert('Dictée vocale', 'La reconnaissance vocale n’est pas disponible dans ce navigateur.');
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.lang = 'fr-FR';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event: { results?: { 0?: { 0?: { transcript?: string } } } }) => {
      const transcript = event.results?.[0]?.[0]?.transcript?.trim() ?? '';
      if (!transcript) return;
      setDeclaration(transcript);
      analyzeDeclaration(transcript);
    };
    recognition.onerror = () => Alert.alert('Dictée vocale', 'La dictée n’a pas pu aboutir. Réessayez ou saisissez le texte.');
    recognition.start();
  }

  async function save() {
    if (!task || !plan || saving) return;
    if (needsTarget) {
      Alert.alert('Objectif manquant', 'Précisez l’objectif dans la question affichée avant de créer la Ling.');
      return;
    }
    if (plan.objective === undefined) {
      Alert.alert('Objectif manquant', 'Définissez d’abord la cible globale.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      if (isNew) {
        if (!newForm) {
          Alert.alert('Déclaration manquante', 'Décrivez votre engagement avant de créer la Ling.');
          setSaving(false);
          return;
        }
        const formToSave: TaskFormValues = {
          ...newForm,
          title: task.title,
          startDate: task.startDate,
          endDate: task.endDate,
          targetValue: plan.objective !== undefined ? String(plan.objective) : newForm.targetValue,
          valueUnit: plan.unit === 'minutes'
            ? newForm.valueUnit
            : plan.unit === 'occurrences'
              ? newForm.valueUnit || 'occurrences'
              : plan.unit,
          trackingType: task.trackingType,
        };
        const savedTask = await saveTask(formToSave);
        if (savedTask.trackingType === 'program' && programDraft) {
          await createProgramSessions(savedTask.id, programDraft);
        }
        const saved = await saveEngagementPlanVersion({
          taskId: savedTask.id,
          config: plan,
          reason: m1Enriched ? 'Création guidée avec paramétrage enrichi' : 'Création guidée',
        });
        setTask(savedTask);
        setVersion(saved.version);
        const route = executionRoute(savedTask, { openExecution: true });
        router.replace(route as never);
        return;
      }
      const saved = await saveEngagementPlanVersion({
        taskId: task.id,
        config: plan,
        reason: m1Enriched ? 'Confirmation du plan enrichi' : 'Confirmation du plan',
      });
      setVersion(saved.version);
      setM1Enriched(true);
      setStep(1);
      Alert.alert('Plan enregistré', `La version ${saved.version} est enregistrée. Vous pouvez commencer votre suivi.`);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Enregistrement impossible.');
    } finally {
      setSaving(false);
    }
  }

  function goBack() {
    if (step === 1) {
      router.back();
      return;
    }
    if (step === 2) {
      setStep(1);
      return;
    }
    setStep(2);
  }

  function openStep(next: Step) {
    setOpenPanel(null);
    setShowPriority(false);
    setStep(next);
  }

  function confirmFromConfig() {
    setM1Enriched(true);
    setOpenPanel(null);
    setShowPriority(false);
    setStep(1);
  }

  function openSpecificParameters() {
    if (!task) return;
    if (isNew) {
      Alert.alert(
        'Valeurs par défaut',
        'Les paramètres spécifiques s’appliquent par défaut. Vous pourrez les personnaliser après la création, depuis la fiche de la Ling.',
      );
      return;
    }
    if (task.trackingType === 'program') {
      router.push({ pathname: '/ProgramCreateScreen', params: { taskId: task.id, fromPlan: '1' } } as never);
      return;
    }
    if (task.trackingType === 'counter') {
      router.push({ pathname: '/CounterSettingsScreen', params: { taskId: task.id } } as never);
      return;
    }
    if (task.trackingType === 'counting_list') {
      router.push({ pathname: '/CountingListSettingsScreen', params: { taskId: task.id } } as never);
      return;
    }
    router.push({ pathname: '/Parameters', params: { taskId: task.id, toolMode: 'window' } } as never);
  }

  if (loading) {
    return <View style={styles.center}><ActivityIndicator color={p.primary} /></View>;
  }
  if (isNew && !task) {
    const suggestions = [
      'Boire de l’eau tous les jours',
      'Marcher 1 km chaque matin pendant 30 jours',
      'Lire 20 pages par jour',
      'Faire 30 pompes',
      'Liste de prospects',
      'Jeûne de 12 jours',
    ];
    return (
      <View style={styles.root}>
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <Pressable accessibilityLabel="Fermer" onPress={() => router.back()} style={styles.back}>
              <Ionicons name="close" size={21} color={p.text} />
            </Pressable>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.eyebrow}>NOUVELLE LING</Text>
              <Text style={styles.title}>Mon engagement</Text>
              <Text style={styles.subtitle}>Une phrase peut suffire.</Text>
            </View>
          </View>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <Text style={styles.declarationTitle}>Que souhaitez-vous suivre ?</Text>
            <Text style={styles.helper}>Décrivez simplement votre engagement. Ling prépare le suivi ; vous confirmerez ensuite.</Text>
            <TextInput
              accessibilityLabel="Décrivez votre engagement"
              multiline
              value={declaration}
              onChangeText={(value) => {
                setDeclaration(value);
                if (declarationError) setDeclarationError('');
              }}
              placeholder="Ex. Marcher 1 km chaque matin pendant 30 jours"
              placeholderTextColor={p.textMuted}
              style={[styles.input, styles.declarationInput]}
            />
            <Pressable accessibilityRole="button" accessibilityLabel="Dicter" onPress={startVoice} style={styles.voiceButton}>
              <Ionicons name="mic-outline" size={16} color={p.primary} />
              <Text style={styles.voiceButtonText}>Dicter</Text>
            </Pressable>
            <Text style={styles.label}>Quelques idées</Text>
            <View style={styles.chips}>
              {suggestions.map((suggestion) => (
                <Pressable
                  key={suggestion}
                  onPress={() => {
                    setDeclaration(suggestion);
                    analyzeDeclaration(suggestion);
                  }}
                  style={styles.suggestionChip}
                >
                  <Text style={styles.suggestionChipText}>{suggestion}</Text>
                </Pressable>
              ))}
            </View>
            {declarationError ? <Text style={styles.error}>{declarationError}</Text> : null}
            <Text style={styles.helper}>Aucune autre information n’est demandée ici. Vous pourrez créer tout de suite ou continuer le paramétrage.</Text>
          </ScrollView>
          <View style={styles.footer}>
            <Pressable onPress={() => analyzeDeclaration(declaration)} style={styles.primary}>
              <Text style={styles.primaryText}>✨ Comprendre</Text>
            </Pressable>
            <Text style={styles.footNote}>Aucun type, aucun horaire, aucun reporting à remplir.</Text>
          </View>
        </View>
      </View>
    );
  }
  if (!task || !plan || !isGuidedType(task.trackingType)) {
    return (
      <View style={styles.errorRoot}>
        <View style={styles.errorCard}>
          <Text style={styles.errorTitle}>{error || 'Cette Ling n’est pas dans le pilote V3.'}</Text>
          <Pressable onPress={() => router.back()} style={styles.secondary}><Text style={styles.secondaryText}>Retour</Text></Pressable>
        </View>
      </View>
    );
  }

  const typeLabel = getTrackingTypeLabel(task.trackingType);
  const displayTypeLabel = task.trackingType === 'execution' ? 'Suivi simple' : typeLabel;
  const objectiveLabel = plan.nature === 'cap'
    ? 'Plafond global'
    : plan.nature === 'maintain'
      ? 'Niveau à maintenir'
      : plan.nature === 'reduce'
        ? 'Cible finale après réduction'
        : 'Objectif global';
  const objectiveValue = plan.objective !== undefined ? `${plan.objective} ${plan.unit}` : 'À définir';
  const occurrenceLabel = `${planOccurrenceCount(plan)} occurrence${planOccurrenceCount(plan) > 1 ? 's' : ''}`;
  const timesLabel = uniqueTimes(plan).join(', ') || 'Libres';
  const sessionsLabel = `${Math.max(1, subOccurrenceCount(plan))} séance${subOccurrenceCount(plan) > 1 ? 's' : ''} par occurrence`;
  const stepTitle = step === 1 ? 'Mon engagement' : step === 2 ? 'Mon programme' : 'Aller plus loin';
  const stepSubtitle = step === 1
    ? m1Enriched
      ? 'Vos réglages sont prêts à confirmer.'
      : isNew
        ? 'Ling a préparé votre suivi.'
        : 'Confirmez ou ajustez votre plan.'
    : step === 2
      ? 'Organisez votre engagement à votre rythme.'
      : 'Votre programme est déjà prêt.';

  function renderM1() {
    if (!task || !plan) return null;
    return (
      <>
        <View style={styles.spark}>
          <Text style={styles.sparkEyebrow}>✨ LING A COMPRIS</Text>
          <Text style={styles.sparkTitle}>{task.title}</Text>
          <View style={styles.chips}>
          <View style={styles.valueChip}><Text style={styles.valueChipText}>{isNew && declarationMeta?.valueLabel ? declarationMeta.valueLabel : task.trackingType === 'execution' ? 'Fait / non fait' : `${objectiveValue}`}</Text></View>
          <View style={styles.valueChip}><Text style={styles.valueChipText}>{displayTypeLabel}</Text></View>
          <View style={styles.valueChip}><Text style={styles.valueChipText}>{isNew && declarationMeta?.frequencyLabel ? declarationMeta.frequencyLabel : occurrenceLabel}</Text></View>
        </View>
          {isNew && declarationMeta ? (
            declarationMeta.periodLabel ? <Text style={styles.sparkMeta}>{declarationMeta.periodLabel}</Text> : null
          ) : (
            <Text style={styles.sparkMeta}>{periodLabel(task)}</Text>
          )}
        </View>

        {m1Enriched ? (
          <>
            <Pressable style={styles.row} onPress={() => openStep(2)}>
              <Text style={styles.rowIcon}>📅</Text>
              <View style={styles.rowBody}>
                <Text style={styles.rowTitle}>Mon programme</Text>
                <Text style={styles.rowSub}>{occurrenceLabel} · {timesLabel} · {sessionsLabel}</Text>
              </View>
              <Text style={styles.rowValue}>Modifier ›</Text>
            </Pressable>
            <Pressable style={styles.row} onPress={openSpecificParameters}>
              <Text style={styles.rowIcon}>⚙️</Text>
              <View style={styles.rowBody}>
                <Text style={styles.rowTitle}>Paramètres spécifiques</Text>
                <Text style={styles.rowSub}>{displayTypeLabel} · valeurs par défaut</Text>
              </View>
              <Text style={styles.rowValue}>Ouvrir ›</Text>
            </Pressable>
            <Pressable style={styles.row} onPress={() => openStep(3)}>
              <Text style={styles.rowIcon}>📊</Text>
              <View style={styles.rowBody}>
                <Text style={styles.rowTitle}>Aller plus loin</Text>
                <Text style={styles.rowSub}>
                  {levelLabel} · reporting {plan.reportingEnabled ? 'activé' : 'désactivé'} · supervision {plan.supervisionEnabled ? 'activée' : 'désactivée'}
                </Text>
              </View>
              <Text style={styles.rowValue}>Modifier ›</Text>
            </Pressable>
            <Text style={styles.helper}>Les réglages de M2 et M3 sont repris ici. Rien n’est réécrit : ils sont préparés par Ling et restent modifiables.</Text>
          </>
        ) : (
          <>
            <View style={styles.successBox}>
              <Text style={styles.successText}>🟢 {isNew ? 'Votre suivi est prêt !' : 'Votre plan est prêt à confirmer.'}</Text>
              <Text style={styles.successSub}>
                {isNew ? 'Vous pouvez créer et commencer, ou ajuster votre programme.' : 'Confirmez-le, ou continuez le paramétrage si vous voulez l’ajuster.'}
              </Text>
            </View>
            {needsTarget ? (
              <View style={styles.inlineTarget}>
                <Text style={styles.label}>
                  Combien de {task.trackingType === 'counter' ? 'répétitions' : 'lignes'} visez-vous ?
                </Text>
                <View style={styles.inlineTargetRow}>
                  <TextInput
                    accessibilityLabel="Objectif"
                    value={inlineTarget}
                    onChangeText={(value) => {
                      setInlineTarget(value);
                      if (inlineTargetError) setInlineTargetError('');
                    }}
                    keyboardType="numeric"
                    placeholder={task.trackingType === 'counter' ? '30' : '100'}
                    placeholderTextColor={p.textMuted}
                    style={styles.input}
                  />
                  <Pressable onPress={applyInlineTarget} style={styles.inlineTargetButton}>
                    <Text style={styles.primaryText}>Valider</Text>
                  </Pressable>
                </View>
                {inlineTargetError ? <Text style={styles.error}>{inlineTargetError}</Text> : null}
              </View>
            ) : null}
            <Pressable style={styles.row} onPress={openSpecificParameters}>
              <Text style={styles.rowIcon}>⚙️</Text>
              <View style={styles.rowBody}>
                <Text style={styles.rowTitle}>Paramètres spécifiques</Text>
                <Text style={styles.rowSub}>{displayTypeLabel} · valeurs par défaut</Text>
              </View>
              <Text style={styles.rowValue}>Ouvrir ›</Text>
            </Pressable>
            <Text style={styles.helper}>Aucun horaire, aucun niveau de suivi et aucun reporting ne sont obligatoires pour commencer.</Text>
            {isNew ? (
              <Pressable onPress={resetDeclaration} style={styles.descriptionLink}>
                <Text style={styles.descriptionLinkText}>✏️ Modifier ma description</Text>
              </Pressable>
            ) : null}
          </>
        )}
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </>
    );
  }

  function renderM2() {
    if (!task || !plan) return null;
    const baseRows = [
      ...(task.trackingType === 'execution'
        ? []
        : [{
            id: 'objective' as const,
            icon: '🎯',
            title: 'Objectif',
            summary: plan.nature === 'achieve' ? objectiveValue : `${NATURE_LABELS[plan.nature]} · ${objectiveValue}`,
          }]),
      { id: 'frequency' as const, icon: '📅', title: 'Fréquence', summary: occurrenceLabel },
      { id: 'hours' as const, icon: '🕒', title: 'Horaires', summary: timesLabel },
      { id: 'sessions' as const, icon: '🔁', title: 'Séances', summary: sessionsLabel },
    ];
    const specificLabel = task.trackingType === 'program'
      ? 'Paramètres du programme'
      : task.trackingType === 'counter'
        ? 'Paramètres du comptage'
        : task.trackingType === 'counting_list'
          ? 'Paramètres de la liste'
          : 'Paramètres spécifiques';
    const rows = task.trackingType === 'program'
      ? []
      : task.trackingType === 'counter' || task.trackingType === 'counting_list'
        ? baseRows.filter((row) => row.id === 'objective')
        : baseRows;
    return (
      <>
        <Text style={styles.helper}>Une ligne = un réglage. Ouvrez seulement ce que vous voulez modifier.</Text>
        {task.trackingType === 'program' ? (
          <Text style={styles.helper}>Le programme est prêt : {planOccurrenceCount(plan)} séance(s) planifiée(s).</Text>
        ) : null}
        {['counter', 'counting_list', 'program'].includes(task.trackingType) ? (
          <Pressable style={styles.row} onPress={openSpecificParameters}>
            <Text style={styles.rowIcon}>{task.trackingType === 'program' ? '🗓️' : task.trackingType === 'counter' ? '🔢' : '📋'}</Text>
            <View style={styles.rowBody}>
              <Text style={styles.rowTitle}>{specificLabel}</Text>
              <Text style={styles.rowSub}>Ouvrir la fenêtre dédiée au type</Text>
            </View>
            <Text style={styles.rowValue}>Ouvrir ›</Text>
          </Pressable>
        ) : null}
        {rows.map((row) => (
          <View key={row.id}>
            <Pressable style={styles.row} onPress={() => setOpenPanel(openPanel === row.id ? null : row.id)}>
              <Text style={styles.rowIcon}>{row.icon}</Text>
              <View style={styles.rowBody}>
                <Text style={styles.rowTitle}>{row.title}</Text>
                <Text style={styles.rowSub}>{row.summary}</Text>
              </View>
              <Text style={styles.rowValue}>{openPanel === row.id ? 'Fermer' : 'Modifier ›'}</Text>
            </Pressable>
            {openPanel === row.id ? (
              <View style={styles.inline}>
                {row.id === 'objective' ? (
                  <>
                    <Text style={styles.label}>{objectiveLabel}</Text>
                    <TextInput
                      accessibilityLabel={objectiveLabel}
                      value={objectiveText}
                      onChangeText={setObjectiveText}
                      keyboardType="numeric"
                      placeholder="0"
                      placeholderTextColor={p.textMuted}
                      style={styles.input}
                    />
                    <Text style={styles.label}>Nature</Text>
                    <View style={styles.chips}>
                      {(Object.keys(NATURE_LABELS) as EngagementNature[]).map((nature) => (
                        <Pressable key={nature} onPress={() => changeNature(nature)} style={[styles.chip, plan.nature === nature && styles.chipActive]}>
                          <Text style={[styles.chipText, plan.nature === nature && styles.chipTextActive]}>{NATURE_LABELS[nature]}</Text>
                        </Pressable>
                      ))}
                    </View>
                    {plan.nature === 'maintain' ? (
                      <>
                        <Text style={styles.label}>Tolérance (%)</Text>
                        <TextInput value={toleranceText} onChangeText={setToleranceText} onEndEditing={applyTolerance} keyboardType="numeric" style={styles.input} accessibilityLabel="Tolérance" />
                      </>
                    ) : null}
                    {plan.nature === 'reduce' ? (
                      <>
                        <Text style={styles.label}>Référence initiale</Text>
                        <TextInput value={baselineText} onChangeText={setBaselineText} onEndEditing={applyBaseline} keyboardType="numeric" style={styles.input} accessibilityLabel="Référence initiale" />
                      </>
                    ) : null}
                    <View style={styles.inlineActions}>
                      <Pressable onPress={applyObjective} style={styles.primary}><Text style={styles.primaryText}>Répartir selon l’objectif</Text></Pressable>
                      <Pressable onPress={adaptObjective} style={styles.secondary}><Text style={styles.secondaryText}>Adapter l’objectif aux cibles</Text></Pressable>
                    </View>
                    {coverage ? (
                      <Text style={[styles.helper, { color: coverageTone }]}>
                        {coveragePercent === null
                          ? 'Définissez l’objectif global.'
                          : coveragePercent === 100
                            ? 'Objectif entièrement réparti.'
                            : coveragePercent > 100
                              ? `Dépassement de ${coveragePercent - 100} %.`
                              : `Reste ${100 - coveragePercent} % à répartir.`}
                      </Text>
                    ) : null}
                  </>
                ) : null}
                {row.id === 'frequency' ? (
                  <>
                    <Text style={styles.label}>Nombre d’occurrences</Text>
                    <TextInput value={countText} onChangeText={setCountText} keyboardType="numeric" style={styles.input} accessibilityLabel="Nombre d’occurrences" />
                    <Text style={styles.helper}>Les heures actuelles sont conservées : {timesLabel}.</Text>
                    <Pressable onPress={regenerate} style={styles.secondary}><Text style={styles.secondaryText}>Régénérer les occurrences</Text></Pressable>
                  </>
                ) : null}
                {row.id === 'hours' ? (
                  <>
                    <Text style={styles.label}>Heures d’exécution (virgules)</Text>
                    <TextInput value={timesText} onChangeText={setTimesText} placeholder="12:00, 18:00" placeholderTextColor={p.textMuted} style={styles.input} accessibilityLabel="Heures d’exécution" />
                    <Text style={styles.helper}>Exemple : chaque jour à 12:00 et 18:00. Laissez vide pour un créneau libre.</Text>
                    <Pressable onPress={regenerate} style={styles.secondary}><Text style={styles.secondaryText}>Régénérer les occurrences</Text></Pressable>
                  </>
                ) : null}
                {row.id === 'sessions' ? (
                  <>
                    <Text style={styles.helper}>Cette Ling comporte {Math.max(1, subOccurrenceCount(plan))} séance(s) par occurrence. Modifier une cible la verrouille.</Text>
                    {groups.map((group) => (
                      <View key={group.occurrenceId} style={styles.group}>
                        <Text style={styles.groupTitle}>{formatHumanDate(group.date)} · {group.target} {plan.unit}</Text>
                        {group.slots.map((slot) => (
                          <View key={slot.id} style={styles.slotRow}>
                            <Text style={styles.slotTime}>{slot.time || 'Créneau'}</Text>
                            <TextInput
                              value={String(slot.target)}
                              onChangeText={(value) => changeTarget(slot.id, value)}
                              keyboardType="numeric"
                              style={styles.slotInput}
                              accessibilityLabel={`Cible ${slot.id}`}
                            />
                            <Pressable onPress={() => toggleLock(slot.id)} accessibilityLabel={slot.locked ? 'Déverrouiller' : 'Verrouiller'} style={styles.lock}>
                              <Ionicons name={slot.locked ? 'lock-closed' : 'lock-open-outline'} size={17} color={slot.locked ? p.primary : p.textMuted} />
                            </Pressable>
                          </View>
                        ))}
                      </View>
                    ))}
                  </>
                ) : null}
              </View>
            ) : null}
          </View>
        ))}
        <Text style={styles.helper}>Les adaptations (exceptions, exclusions) ne sont pas encore exposées dans ce pilote ; elles restent disponibles plus tard.</Text>
      </>
    );
  }

  function setLevel(next: DisciplineLevel) {
    if (!plan) return;
    updatePlan({ ...plan, disciplineLevel: next }, false);
  }

  function togglePlanFlag(flag: 'reportingEnabled' | 'supervisionEnabled' | 'remindersEnabled') {
    if (!plan) return;
    updatePlan({ ...plan, [flag]: !plan[flag] }, false);
  }

  function setPriority(key: 'importance' | 'urgency', value: number) {
    if (!plan) return;
    updatePlan({ ...plan, priority: { ...(plan.priority ?? { importance: 3, urgency: 3 }), [key]: value } }, false);
  }

  function renderM3() {
    if (!task || !plan) return null;
    return (
      <>
        <Text style={styles.helper}>Ling peut vous aider à gagner en régularité, en performance et en responsabilité. Rien n’est obligatoire.</Text>
        <View>
          <Text style={styles.label}>📊 Mon niveau de suivi</Text>
          <View style={styles.seg}>
            {LEVELS.map((item) => (
              <Pressable key={item.id} onPress={() => setLevel(item.id)} style={[styles.segItem, level === item.id && styles.segItemActive]}>
                <Text style={[styles.segText, level === item.id && styles.segTextActive]}>{item.label}{level === item.id ? ' ✓' : ''}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={styles.activation}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.activationTitle}>📋 Rendre compte</Text>
            <Text style={styles.activationSub}>Reporting {plan.reportingEnabled ? 'activé' : 'désactivé'}</Text>
          </View>
          <Toggle value={!!plan.reportingEnabled} onChange={() => togglePlanFlag('reportingEnabled')} label="Activer le reporting" />
        </View>
        {plan.reportingEnabled ? (
          <View style={styles.inline}>
            <Text style={styles.label}>Mon reporting</Text>
            <View style={styles.chips}>
              {CADENCES.map((item) => (
                <Pressable key={item.id} onPress={() => updatePlan({ ...plan, reportingCadence: item.id }, false)} style={[styles.chip, plan.reportingCadence === item.id && styles.chipActive]}>
                  <Text style={[styles.chipText, plan.reportingCadence === item.id && styles.chipTextActive]}>{item.label}</Text>
                </Pressable>
              ))}
            </View>
            <View style={styles.inlineSwitchRow}>
              <Text style={styles.helper}>Rendre compte est obligatoire</Text>
              <Toggle value={!!plan.reportingRequired} onChange={() => updatePlan({ ...plan, reportingRequired: !plan.reportingRequired }, false)} label="Rendre compte obligatoire" />
            </View>
          </View>
        ) : null}

        <View style={styles.activation}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.activationTitle}>👥 Être supervisé</Text>
            <Text style={styles.activationSub}>Supervision {plan.supervisionEnabled ? 'activée' : 'désactivée'}</Text>
          </View>
          <Toggle value={!!plan.supervisionEnabled} onChange={() => togglePlanFlag('supervisionEnabled')} label="Activer la supervision" />
        </View>

        <View style={styles.activation}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.activationTitle}>🔔 Mes rappels</Text>
            <Text style={styles.activationSub}>Rappels {plan.remindersEnabled ? 'activés' : 'désactivés'}</Text>
          </View>
          <Toggle value={!!plan.remindersEnabled} onChange={() => togglePlanFlag('remindersEnabled')} label="Activer les rappels" />
        </View>

        <View>
          <Pressable style={styles.row} onPress={() => setShowPriority((current) => !current)}>
            <Text style={styles.rowIcon}>⭐</Text>
            <View style={styles.rowBody}>
              <Text style={styles.rowTitle}>Priorités</Text>
              <Text style={styles.rowSub}>Importance {plan.priority?.importance ?? 3}/5 · Urgence {plan.priority?.urgency ?? 3}/5</Text>
            </View>
            <Text style={styles.rowValue}>{showPriority ? 'Fermer' : 'Modifier ›'}</Text>
          </Pressable>
          {showPriority ? (
            <View style={styles.inline}>
              <View style={styles.priorityRow}>
                <Text style={styles.label}>Importance</Text>
                <Stepper value={plan.priority?.importance ?? 3} onChange={(value) => setPriority('importance', value)} label="l’importance" />
              </View>
              <View style={styles.priorityRow}>
                <Text style={styles.label}>Urgence</Text>
                <Stepper value={plan.priority?.urgency ?? 3} onChange={(value) => setPriority('urgency', value)} label="l’urgence" />
              </View>
            </View>
          ) : null}
        </View>
        <Text style={styles.helper}>Vous pourrez modifier ces options plus tard.</Text>
      </>
    );
  }

  function renderFooter() {
    if (step === 1) {
      return (
        <>
          <Pressable disabled={saving || needsTarget} onPress={() => void save()} style={[styles.primary, (saving || needsTarget) && { opacity: 0.55 }]}>
            {saving
              ? <ActivityIndicator color={p.background} />
              : <Text style={styles.primaryText}>✓ {needsTarget ? 'Objectif à préciser' : isNew ? (m1Enriched ? 'Confirmer et créer' : 'Créer et commencer') : 'Confirmer et enregistrer'}</Text>}
          </Pressable>
          <Pressable onPress={() => openStep(2)} style={styles.secondary}>
            <Text style={styles.secondaryText}>{m1Enriched ? 'Modifier le programme' : '⚙ Continuer le paramétrage →'}</Text>
          </Pressable>
          <Text style={styles.footNote}>Vous pourrez toujours modifier vos paramètres plus tard.</Text>
        </>
      );
    }
    if (step === 2) {
      return (
        <>
          <Pressable onPress={confirmFromConfig} style={styles.primary}><Text style={styles.primaryText}>✓ Vérifier et enregistrer</Text></Pressable>
          <Pressable onPress={() => openStep(3)} style={styles.secondary}><Text style={styles.secondaryText}>✨ Aller plus loin →</Text></Pressable>
          <Text style={styles.footNote}>Retour à la confirmation M1 avec les informations mises à jour.</Text>
        </>
      );
    }
    return (
      <>
        <Pressable onPress={confirmFromConfig} style={styles.primary}><Text style={styles.primaryText}>✓ Vérifier et enregistrer</Text></Pressable>
        <Pressable onPress={() => openStep(2)} style={styles.secondary}><Text style={styles.secondaryText}>↩ Retour au programme</Text></Pressable>
        <Text style={styles.footNote}>Retour à M1 enrichie pour confirmer.</Text>
      </>
    );
  }

  return (
    <View style={styles.root}>
      <View style={styles.sheet}>
        <View style={styles.handle} />
        <View style={styles.header}>
          <Pressable accessibilityLabel={step === 1 ? 'Fermer' : 'Retour'} onPress={goBack} style={styles.back}>
            <Ionicons name={step === 1 ? 'close' : 'chevron-back'} size={21} color={p.text} />
          </Pressable>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.eyebrow}>PLAN D’ENGAGEMENT · PILOTE V3</Text>
            <Text style={styles.title}>{stepTitle}</Text>
            <Text style={styles.subtitle} numberOfLines={1}>{stepSubtitle}</Text>
          </View>
          <Text style={styles.version}>v{version || '—'}</Text>
        </View>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          onScrollBeginDrag={() => undefined}
        >
          {step === 1 ? renderM1() : null}
          {step === 2 ? renderM2() : null}
          {step === 3 ? renderM3() : null}
        </ScrollView>
        <View style={styles.footer}>{renderFooter()}</View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: 'rgba(0,0,0,0.45)', flex: 1, justifyContent: 'flex-end' },
  center: { alignItems: 'center', backgroundColor: p.background, flex: 1, justifyContent: 'center' },
  errorRoot: { alignItems: 'center', backgroundColor: p.background, flex: 1, justifyContent: 'center', padding: 24 },
  errorCard: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 18, borderWidth: 1, gap: 12, maxWidth: 420, padding: 18, width: '100%' },
  errorTitle: { color: p.text, fontSize: 16, fontWeight: '800', textAlign: 'center' },
  sheet: { alignSelf: 'center', backgroundColor: p.background, borderColor: p.border, borderRadius: 24, borderWidth: 1, height: '66%', maxWidth: 640, overflow: 'hidden', width: '100%' },
  handle: { alignSelf: 'center', backgroundColor: p.border, borderRadius: 99, height: 4, marginTop: 8, width: 38 },
  header: { alignItems: 'center', borderBottomColor: p.border, borderBottomWidth: 1, flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingVertical: 9 },
  back: { alignItems: 'center', height: 40, justifyContent: 'center', width: 40 },
  eyebrow: { color: p.primary, fontSize: 8.5, fontWeight: '900', letterSpacing: 1 },
  title: { color: p.text, fontSize: 19, fontWeight: '900', marginTop: 1 },
  subtitle: { color: p.textSecondary, fontSize: 10.5, marginTop: 1 },
  version: { color: p.primary, fontSize: 11, fontWeight: '900' },
  scroll: { flex: 1 },
  content: { gap: 9, padding: 14, paddingBottom: 18 },
  footer: { backgroundColor: p.background, borderTopColor: p.border, borderTopWidth: 1, gap: 7, paddingBottom: 12, paddingHorizontal: 14, paddingTop: 9 },
  footNote: { color: p.textMuted, fontSize: 9.5, textAlign: 'center' },
  spark: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 14, borderWidth: 1, gap: 6, padding: 12 },
  sparkEyebrow: { color: p.primary, fontSize: 8.5, fontWeight: '900', letterSpacing: 0.8 },
  sparkTitle: { color: p.text, fontSize: 17, fontWeight: '900' },
  sparkMeta: { color: p.textSecondary, fontSize: 10.5 },
  declarationTitle: { color: p.text, fontSize: 21, fontWeight: '900', lineHeight: 26, marginTop: 4 },
  declarationInput: { minHeight: 88, paddingTop: 9, textAlignVertical: 'top' },
  voiceButton: { alignItems: 'center', alignSelf: 'flex-start', borderColor: p.border, borderRadius: 99, borderWidth: 1, flexDirection: 'row', gap: 6, minHeight: 38, paddingHorizontal: 12 },
  voiceButtonText: { color: p.primary, fontSize: 11, fontWeight: '800' },
  suggestionChip: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 99, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 7 },
  suggestionChipText: { color: p.textSecondary, fontSize: 10.5, fontWeight: '700' },
  descriptionLink: { alignSelf: 'flex-start', paddingVertical: 2 },
  descriptionLinkText: { color: p.primary, fontSize: 11, fontWeight: '800' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  valueChip: { backgroundColor: p.surfaceSecondary, borderColor: p.border, borderRadius: 99, borderWidth: 1, paddingHorizontal: 8, paddingVertical: 4 },
  valueChipText: { color: p.text, fontSize: 10, fontWeight: '800' },
  row: { alignItems: 'center', backgroundColor: p.surface, borderColor: p.border, borderRadius: 11, borderWidth: 1, flexDirection: 'row', gap: 8, minHeight: 54, paddingHorizontal: 10, paddingVertical: 8 },
  rowIcon: { fontSize: 17, width: 22 },
  rowBody: { flex: 1, minWidth: 0 },
  rowTitle: { color: p.text, fontSize: 12, fontWeight: '900' },
  rowSub: { color: p.textSecondary, fontSize: 10, lineHeight: 14, marginTop: 1 },
  rowValue: { color: p.primary, fontSize: 10.5, fontWeight: '900' },
  helper: { color: p.textSecondary, fontSize: 10.5, lineHeight: 15 },
  successBox: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 12, borderWidth: 1, gap: 3, padding: 10 },
  successText: { color: p.text, fontSize: 13, fontWeight: '900' },
  successSub: { color: p.textSecondary, fontSize: 10.5, lineHeight: 15 },
  inlineTarget: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 12, borderWidth: 1, gap: 6, padding: 10 },
  inlineTargetRow: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  inlineTargetButton: { alignItems: 'center', backgroundColor: p.primary, borderRadius: 10, justifyContent: 'center', minHeight: 42, paddingHorizontal: 14 },
  kpiRow: { flexDirection: 'row', gap: 6 },
  kpi: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 10, borderWidth: 1, flex: 1, gap: 2, padding: 8 },
  kpiLabel: { color: p.textMuted, fontSize: 8.5 },
  kpiValue: { color: p.text, fontSize: 11.5, fontWeight: '900' },
  bar: { backgroundColor: p.surfaceSecondary, borderRadius: 99, height: 7, overflow: 'hidden' },
  barFill: { backgroundColor: p.primary, borderRadius: 99, height: '100%' },
  status: { fontSize: 10.5, fontWeight: '800' },
  label: { color: p.textSecondary, fontSize: 10.5, fontWeight: '800', marginTop: 2 },
  input: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 10, borderWidth: 1, color: p.text, fontSize: 14, minHeight: 42, paddingHorizontal: 10 },
  inline: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 12, borderWidth: 1, gap: 7, marginTop: 4, padding: 10 },
  inlineActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 4 },
  inlineSwitchRow: { alignItems: 'center', flexDirection: 'row', gap: 8, justifyContent: 'space-between' },
  primary: { alignItems: 'center', backgroundColor: p.primary, borderRadius: 11, flex: 1, justifyContent: 'center', minHeight: 44, minWidth: 140, paddingHorizontal: 10 },
  primaryText: { color: p.background, fontSize: 11.5, fontWeight: '900' },
  secondary: { alignItems: 'center', borderColor: p.border, borderRadius: 11, borderWidth: 1, flex: 1, justifyContent: 'center', minHeight: 44, minWidth: 140, paddingHorizontal: 10 },
  secondaryText: { color: p.textSecondary, fontSize: 11, fontWeight: '800' },
  chip: { backgroundColor: p.surfaceSecondary, borderColor: p.border, borderRadius: 99, borderWidth: 1, paddingHorizontal: 9, paddingVertical: 6 },
  chipActive: { backgroundColor: p.primary, borderColor: p.primary },
  chipText: { color: p.textSecondary, fontSize: 10, fontWeight: '800' },
  chipTextActive: { color: p.background },
  seg: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 11, borderWidth: 1, flexDirection: 'row', gap: 3, padding: 3 },
  segItem: { alignItems: 'center', borderRadius: 8, flex: 1, justifyContent: 'center', minHeight: 35, paddingHorizontal: 4 },
  segItemActive: { backgroundColor: p.primary },
  segText: { color: p.textSecondary, fontSize: 10.5, fontWeight: '800' },
  segTextActive: { color: p.background },
  activation: { alignItems: 'center', backgroundColor: p.surface, borderColor: p.border, borderRadius: 11, borderWidth: 1, flexDirection: 'row', gap: 8, minHeight: 54, paddingHorizontal: 10, paddingVertical: 8 },
  activationTitle: { color: p.text, fontSize: 12, fontWeight: '900' },
  activationSub: { color: p.textSecondary, fontSize: 10, marginTop: 1 },
  toggle: { backgroundColor: p.border, borderRadius: 99, height: 22, justifyContent: 'center', padding: 2, width: 38 },
  toggleOn: { backgroundColor: p.primary },
  toggleThumb: { backgroundColor: p.textSecondary, borderRadius: 99, height: 18, width: 18 },
  toggleThumbOn: { alignSelf: 'flex-end', backgroundColor: p.background },
  group: { backgroundColor: p.background, borderColor: p.border, borderRadius: 10, borderWidth: 1, gap: 4, padding: 8 },
  groupTitle: { color: p.text, fontSize: 11, fontWeight: '900' },
  slotRow: { alignItems: 'center', flexDirection: 'row', gap: 7, minHeight: 40 },
  slotTime: { color: p.textSecondary, fontSize: 11, fontWeight: '700', width: 70 },
  slotInput: { backgroundColor: p.surfaceSecondary, borderColor: p.border, borderRadius: 8, borderWidth: 1, color: p.text, flex: 1, fontSize: 13, minHeight: 36, paddingHorizontal: 8 },
  lock: { alignItems: 'center', height: 36, justifyContent: 'center', width: 36 },
  priorityRow: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  stepper: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  stepperButton: { alignItems: 'center', backgroundColor: p.surfaceSecondary, borderColor: p.border, borderRadius: 9, borderWidth: 1, height: 32, justifyContent: 'center', width: 32 },
  stepperButtonText: { color: p.text, fontSize: 18, fontWeight: '800', lineHeight: 20 },
  stepperValue: { color: p.primary, fontSize: 14, fontWeight: '900', minWidth: 26, textAlign: 'center' },
  error: { color: p.danger, fontSize: 10.5, lineHeight: 15 },
});
