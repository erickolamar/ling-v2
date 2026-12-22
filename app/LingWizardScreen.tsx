import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { writePointageItems } from '@/utils/pointageChecklist';
import { PointageItemsEditor } from '@/components/PointageItemsEditor';
import { FormField } from '@/components/FormField';
import { CalendarSheet, TimeSheet } from '@/components/parameters/CalendarSheet';
import { ChoiceSheet } from '@/components/parameters/ChoiceSheet';
import { IconSheet } from '@/components/parameters/IconSheet';
import { getTrackingIconName } from '@/utils/trackingIcons';
import { lingIconKeys, lingIcons, type LingIconKey } from '@/utils/lingIcons';
import { getLingParameterSchema, getMissingRequiredParameters, type LingParameterDefinition } from '@/utils/lingParameterSchemas';
import { addDays, createId, formatHumanDate, todayKey } from '@/utils/date';
import { deleteTask, getTaskById, saveTask, updateTaskEngagement, updateTaskFields } from '@/services/tasksService';
import { logTaskChanges } from '@/services/taskChangeLogService';
import { subscribeGroups } from '@/services/groupsService';
import { dashboardRoute } from '@/utils/lingActions';
import { useAuth } from '@/providers/AuthProvider';
import { getLingDrafts, removeLingDraft, saveLingDraft } from '@/services/lingDrafts';
import { activePalette } from '@/utils/activePalette';
import { CountingColumnsEditor } from '@/components/CountingColumnsEditor';
import {
  createEmptyTaskForm,
  getTrackingTypeDescription,
  getTrackingTypeLabel,
  parseReportExtraFields,
  type ReportExtraField,
  trackingTypes,
  type Task,
  type TaskFormValues,
  type TrackingType,
  type Group,
  type EngagementState,
} from '@/utils/types';
import { taskToEditForm } from '@/utils/taskForm';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { RangeBubbles, TimeBubbles } from '@/components/kit/BubbleField';
import { ToleranceChips } from '@/components/ToleranceChips';
import { entryMemoryKey } from '@/utils/entryMemory';
import { FOLLOW_LEVELS, followLevelOf, timeToleranceOf } from '@/utils/followLevel';
import { hoursPatch } from '@/utils/programmedEntry';
import { suspensionsFor } from '@/utils/suspensions';

type Step = 1 | 2 | 3 | 4 | 5 | 6;

const TYPE_OPTIONS = trackingTypes.filter((type) => type !== 'combination' && type !== 'program' && type !== 'evolution');

function stepLabel(step: Step) {
  if (step === 1) return 'Type';
  if (step === 2) return 'Identité';
  if (step === 3) return 'Objectif';
  if (step === 4) return 'Planning';
  if (step === 5) return 'Reporting et accès';
  return 'Résumé';
}

const FREQUENCY_LABELS: Record<string, string> = {
  once: 'Une seule fois',
  daily: 'Tous les jours',
  weekly: 'Chaque semaine',
  monthly: 'Chaque mois',
  custom: 'Personnalisé',
};

const clocksOf = (csv: string) => csv.split(',').map((time) => time.trim()).filter(Boolean);

function formFromTask(task: Task): TaskFormValues {
  // Tous les réglages de la Ling d'abord ; l'assistant n'adapte que les champs qu'il présente autrement.
  const form = taskToEditForm(task);
  const valueConfig = task.valueConfig ?? {};
  return {
    ...form,
    id: task.id,
    coverImageUri: task.coverImageUri ?? '',
    title: task.title,
    description: task.description,
    startDate: task.startDate,
    startTime: task.startTime ?? '00:00',
    endDate: task.endDate,
    executionTime: task.executionTime ?? '08:00',
    executionPreciseTimeEnabled: Boolean(valueConfig.executionPreciseTimeEnabled),
    executionTimes: (valueConfig.executionTimes ?? []).join(', '),
    targetValue: String(task.targetValue ?? 0),
    reminders: task.reminders?.[0] ?? '',
    subGoals: (task.subGoals ?? []).join(', '),
    reportingFrequency: task.reporting?.frequency ?? 'daily',
    reportingFrequencyPreset:
      task.reporting?.frequency === 'daily' ||
      task.reporting?.frequency === 'weekly' ||
      task.reporting?.frequency === 'monthly'
        ? (task.reporting.frequency as TaskFormValues['reportingFrequencyPreset'])
        : 'custom',
    reportingNotes: task.reporting?.notes ?? '',
    reportExtraFieldsData: JSON.stringify(task.reporting?.extraFields ?? []),
    requireJustificationOnLate: Boolean(task.requireJustificationOnLate),
    trackingType: task.trackingType,
    simpleStartValue: String(valueConfig.simpleStartValue ?? 0),
    durationDays: String(valueConfig.durationDays ?? 1),
    chronocomptaMinutes: String(valueConfig.chronocomptaMinutes ?? 12),
    chronocomptaStartHours: String(valueConfig.chronocomptaStartHours ?? 0),
    chronocomptaTargetMode: valueConfig.chronocomptaTargetMode ?? 'auto',
    pointageMode: valueConfig.pointageMode ?? 'count',
    pointageTarget: String(valueConfig.pointageTarget ?? 1),
    pointageItems: writePointageItems(valueConfig.pointageItems ?? []),
    pointageResponseMode: valueConfig.pointageResponseMode,
    pointageOptions: valueConfig.pointageOptions,
    pointageFollowMode: valueConfig.pointageFollowMode,
    pointageRhythmTarget: String(valueConfig.pointageRhythmTarget ?? ''),
    pointageRhythmPeriod: valueConfig.pointageRhythmPeriod,
    listType: valueConfig.listType ?? 'single',
    listItems: (valueConfig.listItems ?? []).join(', '),
    evolutionSteps: (valueConfig.evolutionSteps ?? form.evolutionSteps.split(', ')).join(', '),
    evolutionStepperName: valueConfig.evolutionStepperName ?? 'defaut',
    evolutionStepperNames: (valueConfig.evolutionStepperNames ?? ['defaut']).join(', '),
    evolutionSteppersData: JSON.stringify(valueConfig.evolutionSteppers ?? {}),
    simpleValueMode: valueConfig.simpleValueMode ?? 'number',
    valueEntryMode: valueConfig.valueEntryMode ?? 'realized',
    valueUnit: valueConfig.valueUnit ?? 'unités',
    valueDirection: valueConfig.valueDirection ?? 'positive',
    valueMin: String(valueConfig.valueMin ?? ''),
    valueMax: String(valueConfig.valueMax ?? ''),
    objectiveMode: valueConfig.objectiveMode ?? 'achieve',
    scheduleWindows: task.scheduleWindows ?? [],
    appearance: task.appearance ?? { mode: 'auto' },
    category: task.category ?? '',
    archived: Boolean(task.archived),
    status: task.status,
    groupId: task.groupId ?? '',
    parentTaskId: task.parentTaskId ?? '',
    sharedWithEmails: (task.sharedWithEmails ?? []).join(', '),
    sharedWithAccessModesData: JSON.stringify(task.sharedWithAccessModes ?? []),
  };
}

export default function LingWizardScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const {
    taskId,
    smartTitle,
    smartTarget,
    smartUnit,
    smartFrequency,
    smartDurationDays,
    smartType,
    smartStepMinutes,
    smartTargetMinutes,
    smartStartDate,
    smartReference,
    resumeDraft,
    mode: entryMode,
  } = useLocalSearchParams<{
    mode?: string;
    taskId?: string;
    smartTitle?: string;
    smartTarget?: string;
    smartUnit?: string;
    smartFrequency?: string;
    smartDurationDays?: string;
    smartType?: string;
    smartStepMinutes?: string;
    smartTargetMinutes?: string;
    smartStartDate?: string;
    smartReference?: string;
    resumeDraft?: string;
  }>();
  const { user } = useAuth();
  const [draftId] = useState(() => resumeDraft ?? createId('draft'));
  const [draftReady, setDraftReady] = useState(!resumeDraft);
  const smartDraft = !taskId && Boolean(smartTitle || smartTarget || smartUnit);
  const [form, setForm] = useState<TaskFormValues>(() => {
    const empty = createEmptyTaskForm();
    if (!smartDraft) {
      // Valeurs par défaut d'une nouvelle Ling : 30 jours, un point par jour.
      return {
        ...empty,
        endDate: addDays(empty.startDate, 29),
        durationDays: '30',
        reportingFrequency: 'daily',
        reportingFrequencyPreset: 'daily',
      };
    }
    const duration = Math.max(1, Number(smartDurationDays) || 1);
    const startDate = smartStartDate || todayKey();
    return {
      ...empty,
      title: smartTitle || '',
      description: smartTitle || '',
      targetValue: smartTarget || '1',
      trackingType: (smartType as TaskFormValues['trackingType']) || 'valeur_simple',
      simpleValueMode: 'number',
      valueUnit: smartUnit || 'unités',
      chronocomptaMinutes: smartStepMinutes || '12',
      listeReference: smartReference === 'budget' ? 'budget' : 'aucune',
      startDate,
      endDate: addDays(startDate, duration - 1),
      reportingFrequencyPreset: 'custom',
      reportingFrequency: smartFrequency || 'custom',
    };
  });
  const [original, setOriginal] = useState<Task | null>(null);
  const [step, setStep] = useState<Step>(smartDraft ? 2 : 1);
  const [typeLocked, setTypeLocked] = useState(Boolean(taskId));
  const [hasChosenType, setHasChosenType] = useState(Boolean(taskId) || smartDraft);
  const [loading, setLoading] = useState(Boolean(taskId || resumeDraft));
  const [saving, setSaving] = useState(false);
  const [createCombinationAfter, setCreateCombinationAfter] = useState(false);
  const [groups, setGroups] = useState<Group[]>([]);
  const [datePicker, setDatePicker] = useState<{ key: keyof TaskFormValues; title: string } | null>(null);
  const [timePicker, setTimePicker] = useState<{ key: keyof TaskFormValues; title: string } | null>(null);
  const [groupPickerVisible, setGroupPickerVisible] = useState(false);
  const [schemaChoice, setSchemaChoice] = useState<LingParameterDefinition | null>(null);
  const [typePickerVisible, setTypePickerVisible] = useState(false);
  const [iconPickerVisible, setIconPickerVisible] = useState(false);
  const [engagement, setEngagement] = useState<EngagementState>('active');

  useEffect(() => {
    if (!taskId) return;
    setLoading(true);
    getTaskById(taskId)
      .then((task) => {
        if (!task) throw new Error('Ling introuvable.');
        setOriginal(task);
        setForm({
          ...formFromTask(task),
          ...(smartTarget ? { targetValue: String(smartTarget) } : {}),
        });
        setEngagement(task.engagementState ?? 'active');
        setTypeLocked(true);
        // Réglages d'une Ling existante : on arrive sur le résumé (tout est visible, chaque ligne mène à son étape).
        setStep(entryMode === 'settings' ? 6 : 1);
      })
      .catch((error) =>
        Alert.alert('Chargement impossible', error instanceof Error ? error.message : 'Réessayez.'),
      )
      .finally(() => setLoading(false));
  }, [entryMode, smartTarget, taskId]);

  useEffect(() => {
    if (!resumeDraft || !user?.uid) return;
    let live = true;
    void getLingDrafts(user.uid).then((drafts) => {
      if (!live) return;
      const draft = drafts.find((item) => item.id === resumeDraft);
      if (draft) {
        setForm(draft.form);
        setStep(draft.step as Step);
        setHasChosenType(draft.hasChosenType);
      }
    }).catch(() => {}).finally(() => {
      if (!live) return;
      setDraftReady(true);
      setLoading(false);
    });
    return () => { live = false; };
  }, [resumeDraft, user?.uid]);

  useEffect(() => {
    if (taskId || !draftReady || !user?.uid || (!form.title.trim() && !hasChosenType)) return;
    void saveLingDraft(user.uid, { id: draftId, form, step, hasChosenType }).catch(() => {});
  }, [draftId, draftReady, form, hasChosenType, step, taskId, user?.uid]);

  useEffect(() => subscribeGroups(setGroups), []);

  const update = <K extends keyof TaskFormValues>(key: K, value: TaskFormValues[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const schemaOptions = (parameter: LingParameterDefinition) => parameter.options ?? [];

  const renderSchemaFields = (step: 1 | 2 | 3 | 4 | 5 | 6, handled: string[]) => {
    const fields = getLingParameterSchema(form.trackingType).filter(
      (parameter) => parameter.step === step && !handled.includes(parameter.key),
    );
    return fields.map((parameter) => {
      const value = String(form[parameter.key as keyof TaskFormValues] ?? '');
      if (parameter.kind === 'choice') {
        const label = schemaOptions(parameter).find((option) => option.value === value)?.label ?? value;
        return (
          <Pressable key={parameter.key} onPress={() => setSchemaChoice(parameter)} style={styles.pickerRow}>
            <Text style={styles.pickerLabel}>{parameter.label}</Text>
            <Text style={styles.pickerValue}>{label || 'Choisir'}</Text>
            <Ionicons name="chevron-forward" size={16} color={activePalette.textMuted} />
          </Pressable>
        );
      }
      if (parameter.kind === 'date') {
        return (
          <Pressable key={parameter.key} onPress={() => setDatePicker({ key: parameter.key as keyof TaskFormValues, title: parameter.label })} style={styles.pickerRow}>
            <Text style={styles.pickerLabel}>{parameter.label}</Text>
            <Text style={styles.pickerValue}>{value || 'Choisir'}</Text>
            <Ionicons name="calendar-outline" size={17} color={activePalette.primary} />
          </Pressable>
        );
      }
      if (parameter.kind === 'time') {
        return (
          <Pressable key={parameter.key} onPress={() => setTimePicker({ key: parameter.key as keyof TaskFormValues, title: parameter.label })} style={styles.pickerRow}>
            <Text style={styles.pickerLabel}>{parameter.label}</Text>
            <Text style={styles.pickerValue}>{value || 'Choisir'}</Text>
            <Ionicons name="time-outline" size={17} color={activePalette.primary} />
          </Pressable>
        );
      }
      return (
        <FormField
          key={parameter.key}
          label={parameter.label}
          value={value}
          onChangeText={(next) => update(parameter.key as keyof TaskFormValues, next as never)}
          keyboardType={parameter.kind === 'number' ? 'numeric' : 'default'}
          placeholder={parameter.help ?? ''}
        />
      );
    });
  };

  const isEditing = Boolean(taskId);
  const totalSteps = 6;
  const progress = Math.round((step / totalSteps) * 100);

  const canContinue = useMemo(() => {
    if (step === 1) return hasChosenType;
    if (step === 2) return form.title.trim().length > 0;
    if (step === 3) {
      return !getMissingRequiredParameters(
        form.trackingType,
        form as unknown as Record<string, unknown>,
      ).some((parameter) => parameter.step === 3);
    }
    if (step === 4) return Boolean(form.startDate && form.endDate);
    return true;
  }, [form, hasChosenType, step]);

  const chooseType = (type: TrackingType) => {
    if (typeLocked) return;
    // Pour une quantité ou une valeur, l'objectif est à saisir (pas de « 1 » imposé).
    setForm((current) => ({
      ...current,
      trackingType: type,
      targetValue: ['valeur_simple', 'counter'].includes(type)
        ? (current.targetValue === '1' ? '' : current.targetValue)
        : (current.targetValue === '' ? '1' : current.targetValue),
    }));
    setHasChosenType(true);
  };

  /** Les heures décident de la saisie programmée et du nombre de réalisations par jour. */
  const setHours = (times: string[]) => setForm((current) => {
    const draft = { trackingType: current.trackingType, startDate: current.startDate, endDate: current.endDate, reporting: { frequency: current.reportingFrequency, notes: '' },
      valueConfig: { executionTimes: clocksOf(current.executionTimes), executionPreciseTimeEnabled: current.executionPreciseTimeEnabled, pointageTarget: Number(current.pointageTarget) || 1, objectiveMode: current.objectiveMode } as Task['valueConfig'] };
    const next = hoursPatch(draft, times);
    return { ...current, executionTimes: times.join(', '), executionPreciseTimeEnabled: times.length > 0, entryType: next.valueConfig.entryType,
      ...(next.valueConfig.pointageTarget ? { pointageTarget: String(next.valueConfig.pointageTarget) } : {}), ...(next.targetValue ? { targetValue: String(next.targetValue) } : {}) };
  });

  const save = async (openCombination = false) => {
    if (saving) return;
    if (!form.title.trim()) {
      Alert.alert('Titre requis', 'Donnez un nom à cette Ling.');
      setStep(2);
      return;
    }
    const missingParameters = getMissingRequiredParameters(
      form.trackingType,
      form as unknown as Record<string, unknown>,
    );
    if (missingParameters.length) {
      Alert.alert(
        'Paramètres manquants',
        missingParameters.map((parameter) => parameter.label).join(', '),
      );
      setStep(missingParameters[0].step);
      return;
    }
    setSaving(true);
    try {
      const saved = await saveTask({ ...form, id: taskId || undefined });
      // Le dernier mode de saisie mémorisé sur l'appareil ne doit pas masquer les heures qu'on vient de choisir.
      if (form.entryType) await AsyncStorage.removeItem(entryMemoryKey(saved.id)).catch(() => undefined);
      // Un outil gardé « comme Ling » cesse d'être un simple outil.
      if (taskId && entryMode === 'follow') await updateTaskFields(saved.id, { toolOnly: false } as never);
      if (!taskId && user?.uid) await removeLingDraft(user.uid, draftId).catch(() => {});
      if (taskId) {
        await updateTaskEngagement(saved.id, {
          engagementState: engagement,
          ...(original && engagement !== (original.engagementState ?? 'active') ? { suspensions: suspensionsFor(original, engagement, todayKey()) } : {}),
          status: engagement === 'ended' ? 'completed' : 'in_progress',
        });
      }
      if (original) {
        await logTaskChanges(original.id, original, saved, 'assistant guidé').catch(() => {});
      }
      if (openCombination || createCombinationAfter) {
        router.replace({
          pathname: '/CombinationsScreen',
          params: { primaryTaskId: saved.id },
        });
      } else if (!taskId) {
        // Une Ling créée s'ouvre aussitôt (son tableau de bord).
        router.replace(dashboardRoute(saved) as never);
      } else if ((entryMode === 'settings' || entryMode === 'follow') && router.canGoBack()) {
        router.back();
      } else {
        router.replace('/(tabs)/mesling' as never);
      }
    } catch (error) {
      Alert.alert('Enregistrement impossible', error instanceof Error ? error.message : 'Réessayez.');
    } finally {
      setSaving(false);
    }
  };

  const summaryRows = [
    { label: 'Type', value: getTrackingTypeLabel(form.trackingType), step: 1 as Step },
    { label: 'Nom', value: form.title || 'Sans titre', step: 2 as Step },
    { label: form.trackingType === 'rechute' ? 'Départ' : 'Objectif', value: form.trackingType === 'rechute' ? `Temps sans rechute depuis le ${form.startDate}` : form.targetValue || 'Non défini', step: 3 as Step },
    { label: 'Planning', value: form.startDate === form.endDate ? formatHumanDate(form.startDate) : `${formatHumanDate(form.startDate)} → ${formatHumanDate(form.endDate)}`, step: 4 as Step },
    ...(form.trackingType === 'execution' && (form.executionTimes || form.scheduleWindows?.length) ? [{
      label: 'Horaires',
      value: [form.executionTimes ? clocksOf(form.executionTimes).join(' · ') : '', ...(form.scheduleWindows ?? []).map((w) => `${w.startTime} – ${w.endTime}`), (() => { const min = form.timeToleranceMin ?? timeToleranceOf(original); return min ? `retard permis ${min} min` : 'sans retard'; })()].filter(Boolean).join(' · '),
      step: 3 as Step,
    }] : []),
    { label: 'Suivi', value: [FOLLOW_LEVELS.find((level) => level.id === followLevelOf({ followLevel: form.followLevel }))?.label, form.dueTime ? `rapport à envoyer à ${form.dueTime}` : ''].filter(Boolean).join(' · '), step: 5 as Step },
    {
      label: 'Reporting',
      value: `${FREQUENCY_LABELS[form.reportingFrequency] ?? form.reportingFrequency} · ${form.executionTime}`,
      step: 5 as Step,
    },
  ];

  const reportExtraFields = useMemo(
    () => parseReportExtraFields(form.reportExtraFieldsData),
    [form.reportExtraFieldsData],
  );

  const updateReportExtraFields = (fields: ReportExtraField[]) => {
    update('reportExtraFieldsData', JSON.stringify(fields));
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={activePalette.primary} />
      </View>
    );
  }

  return (
    <View style={styles.modalRoot}>
      <Pressable style={styles.modalBackdrop} onPress={() => router.back()} />
      <View style={[styles.sheet, { height: step === 1 ? '60%' : step === 2 ? '78%' : '92%', paddingTop: Math.max(insets.top, 8) }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.headerButton}>
          <Ionicons name="chevron-back" size={22} color={activePalette.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>{isEditing ? 'Modifier la Ling' : 'Nouvelle Ling'}</Text>
          <Text style={styles.headerMeta}>
            {stepLabel(step)} · {step}/{totalSteps}
          </Text>
        </View>
      </View>

      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${progress}%` }]} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 16) + 100 }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {taskId && smartTarget ? (
          <View style={styles.smartImpact}>
            <Ionicons name="git-compare-outline" size={15} color={activePalette.primary} />
            <Text style={styles.smartImpactText}>
              Modification proposée : objectif {original?.targetValue ?? '—'} → {smartTarget}. Rien n’est enregistré avant validation.
            </Text>
          </View>
        ) : null}
        {step === 1 ? (
          <View style={styles.card}>
            <Text style={styles.eyebrow}>ÉTAPE 1 · TYPE</Text>
            <Text style={styles.title}>{typeLocked ? 'Type de suivi' : 'Qu’aimeriez-vous suivre ?'}</Text>
            <Text style={styles.subtitle}>
              {typeLocked ? 'Votre historique reste lié à ce type de suivi.' : 'Choisissez ce que vous souhaitez retrouver dans vos résultats.'}
            </Text>
            {!typeLocked ? <View style={styles.intentChoices}>
              {([
                ['valeur_simple', 'Ajouter une quantité', 'Ex. 12 pages lues'],
                ['execution', 'Marquer fait ou non fait', 'Ex. une séance de sport'],
                ['chronometer', 'Mesurer un temps', 'Ex. 20 min de lecture'],
                ['pointage', 'Cocher des éléments', 'Ex. 3 points sur 4'],
              ] as const).map(([type, label, example]) => (
                <Pressable key={type} accessibilityRole="button" accessibilityState={{ selected: hasChosenType && form.trackingType === type }}
                  onPress={() => chooseType(type)} style={({ pressed }) => [styles.intentOption,
                    hasChosenType && form.trackingType === type && styles.intentSelected, pressed && { opacity: 0.76 }]}>
                  <Text style={styles.selectorValue}>{label}</Text><Text style={styles.subtitle}>{example}</Text>
                </Pressable>
              ))}
            </View> : null}
            <Pressable
              onPress={() => { if (!typeLocked) setTypePickerVisible(true); }}
              style={[styles.selectorRow, typeLocked && { opacity: 0.72 }]}
            >
              <View style={styles.selectorIcon}>
                <Ionicons name={getTrackingIconName(form.trackingType)} size={18} color={activePalette.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.selectorLabel}>Type de Ling</Text>
                <Text style={styles.selectorValue}>
                  {hasChosenType ? getTrackingTypeLabel(form.trackingType) : 'Voir tous les types'}
                </Text>
              </View>
              {typeLocked ? (
                <Ionicons name="lock-closed-outline" size={16} color={activePalette.textMuted} />
              ) : (
                <Ionicons name="chevron-forward" size={16} color={activePalette.textMuted} />
              )}
            </Pressable>
            {typeLocked ? (
              <Text style={styles.lockNote}>Type verrouillé. Créez une nouvelle Ling pour en changer.</Text>
            ) : null}
          </View>
        ) : null}

        {step === 2 ? (
          <View style={styles.card}>
            <Text style={styles.eyebrow}>ÉTAPE 2 · IDENTITÉ</Text>
            <Text style={styles.title}>Comment s’appelle-t-elle ?</Text>
            <FormField
              label="Titre"
              placeholder="Ex: Lire la Bible"
              value={form.title}
              onChangeText={(value) => update('title', value)}
            />
            <FormField
              label="Description"
              placeholder="Contexte, attendu, sens…"
              value={form.description}
              onChangeText={(value) => update('description', value)}
              multiline
            />
            <Pressable onPress={() => setIconPickerVisible(true)} style={styles.selectorRow}>
              <View style={[styles.selectorIcon, { backgroundColor: lingIcons[(form.appearance?.icon as LingIconKey | undefined) ?? 'goal'].background }]}>
                <Ionicons
                  name={lingIcons[(form.appearance?.icon as LingIconKey | undefined) ?? 'goal'].icon}
                  size={18}
                  color={lingIcons[(form.appearance?.icon as LingIconKey | undefined) ?? 'goal'].color}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.selectorLabel}>Icône</Text>
                <Text style={styles.selectorValue}>
                  {lingIcons[(form.appearance?.icon as LingIconKey | undefined) ?? 'goal'].label}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={activePalette.textMuted} />
            </Pressable>
            <Text style={styles.readonlyType}>Type : {getTrackingTypeLabel(form.trackingType)}</Text>
          </View>
        ) : null}

        {step === 3 ? (
          <View style={styles.card}>
            <Text style={styles.eyebrow}>ÉTAPE 3 · OBJECTIF</Text>
            <Text style={styles.title}>Que voulez-vous atteindre ?</Text>
            {form.trackingType === 'rechute' ? (
              <>
                <Text style={styles.subtitle}>
                  Une rechute n’a pas de cible numérique. Elle mesure le temps sans rechute.
                </Text>
                <FormField label="Date de départ" value={form.startDate} onChangeText={(value) => update('startDate', value)} placeholder="AAAA-MM-JJ" />
              </>
            ) : null}

            {['simple', 'execution', 'counter'].includes(form.trackingType) ? (
              <>
                <FormField label={form.objectiveMode === 'avoid' ? 'Maximum autorisé' : 'Objectif'} value={form.targetValue} onChangeText={(value) => update('targetValue', value)} keyboardType="numeric" placeholder="10" />
                {form.trackingType === 'counter' ? (
                  <>
                    <FormField label="Valeur initiale" value={form.counterInitialValue} onChangeText={(value) => update('counterInitialValue', value)} keyboardType="numeric" placeholder="0" />
                    <FormField label="Pas du compteur" value={form.counterStep} onChangeText={(value) => update('counterStep', value)} keyboardType="numeric" placeholder="1" />
                    <Text style={styles.sectionMini}>SENS DU COMPTAGE</Text>
                    <View style={styles.chips}>
                      {([['up', 'Croissant'], ['down', 'Décroissant']] as const).map(([value, label]) => (
                        <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: form.counterDirection === value }} onPress={() => update('counterDirection', value)}
                          style={[styles.chip, form.counterDirection === value && styles.chipActive]}>
                          <Text style={[styles.chipText, form.counterDirection === value && styles.chipTextActive]}>{label}</Text>
                        </Pressable>
                      ))}
                    </View>
                  </>
                ) : (
                <FormField label="Valeur de départ" value={form.simpleStartValue} onChangeText={(value) => update('simpleStartValue', value)} keyboardType="numeric" placeholder="0" />
                )}
                <FormField label="Unité" value={form.valueUnit} onChangeText={(value) => update('valueUnit', value)} placeholder="unités, km, kg…" />
              </>
            ) : null}

            {form.trackingType === 'execution' ? (
              <>
                <TimeBubbles value={clocksOf(form.executionTimes)} onChange={setHours} />
                <RangeBubbles value={form.scheduleWindows ?? []} onChange={(windows) => update('scheduleWindows', windows)} />
                {form.executionTimes || form.scheduleWindows?.length ? <ToleranceChips value={form.timeToleranceMin ?? timeToleranceOf(original)} onChange={(minutes) => update('timeToleranceMin', minutes)} /> : null}
              </>
            ) : null}

            {form.trackingType === 'valeur_simple' ? (
              <>
                <FormField label="Objectif" value={form.targetValue} onChangeText={(value) => update('targetValue', value)} keyboardType="numeric" placeholder="300" />
                <FormField label="Unité" value={form.valueUnit} onChangeText={(value) => update('valueUnit', value)} placeholder="km, kg, unités…" />
                <Text style={styles.sectionMini}>MODE DE SAISIE</Text>
                <View style={styles.chips}>
                  {([
                    ['realized', 'Réalisée'],
                    ['cumulative_difference', 'Valeur cumulée / actuelle'],
                    ['cumulative_total', 'Valeur cumulée / totale'],
                  ] as const).map(([mode, label]) => (
                    <Pressable
                      key={mode}
                      onPress={() => update('valueEntryMode', mode)}
                      style={[styles.chip, form.valueEntryMode === mode && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, form.valueEntryMode === mode && styles.chipTextActive]}>{label}</Text>
                    </Pressable>
                  ))}
                </View>
              </>
            ) : null}

            {form.trackingType === 'chronometer' ? (
              <FormField label="Durée cible (secondes)" value={form.targetValue} onChangeText={(value) => update('targetValue', value)} keyboardType="numeric" placeholder="3600" />
            ) : null}

            {form.trackingType === 'chronocompta' ? (
              <>
                <FormField label="Objectif (heures)" value={form.targetValue} onChangeText={(value) => update('targetValue', value)} keyboardType="numeric" placeholder="12" />
                <FormField label="Minutes par palier" value={form.chronocomptaMinutes} onChangeText={(value) => update('chronocomptaMinutes', value)} keyboardType="numeric" placeholder="12" />
                <FormField label="Décalage de départ (heures)" value={form.chronocomptaStartHours} onChangeText={(value) => update('chronocomptaStartHours', value)} keyboardType="numeric" placeholder="0" />
                <Text style={styles.helperText}>Paliers calculés : {Math.max(0, Math.ceil(((Number(form.targetValue) || 0) - (Number(form.chronocomptaStartHours) || 0)) * 60 / Math.max(1, Number(form.chronocomptaMinutes) || 12)))}</Text>
              </>
            ) : null}

            {form.trackingType === 'pointage' ? (
              <>
                <FormField label="Nombre de points" value={form.targetValue} onChangeText={(value) => update('targetValue', value)} keyboardType="numeric" placeholder="7" />
                <PointageItemsEditor
                  value={form.pointageItems}
                  onChange={(value) => update('pointageItems', value)}
                  onCountChange={(count) => {
                    if (count > 0) {
                      update('targetValue', String(count));
                      update('pointageTarget', String(count));
                    }
                  }}
                />
                <Text style={styles.sectionMini}>MODE</Text>
                <View style={styles.chips}>
                  {(['count', 'percent'] as const).map((mode) => (
                    <Pressable key={mode} onPress={() => update('pointageMode', mode)} style={[styles.chip, form.pointageMode === mode && styles.chipActive]}>
                      <Text style={[styles.chipText, form.pointageMode === mode && styles.chipTextActive]}>{mode === 'count' ? 'Nombre' : 'Pourcentage'}</Text>
                    </Pressable>
                  ))}
                </View>
              </>
            ) : null}

            {form.trackingType === 'list_calculated' ? (
              <>
                <Text style={styles.sectionMini}>TYPE DE LISTE</Text>
                <View style={styles.chips}>
                  {(['single', 'multiple'] as const).map((mode) => (
                    <Pressable key={mode} onPress={() => update('listType', mode)} style={[styles.chip, form.listType === mode && styles.chipActive]}>
                      <Text style={[styles.chipText, form.listType === mode && styles.chipTextActive]}>{mode === 'single' ? 'Une liste' : 'Plusieurs listes'}</Text>
                    </Pressable>
                  ))}
                </View>
                <Text style={styles.sectionMini}>RÉFÉRENCE</Text>
                <View style={styles.chips}>
                  {([
                    ['aucune', 'Aucune'],
                    ['objectif', 'Objectif'],
                    ['budget', 'Budget'],
                  ] as const).map(([value, label]) => (
                    <Pressable
                      key={value}
                      onPress={() => update('listeReference', value)}
                      style={[styles.chip, (form.listeReference ?? 'aucune') === value && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, (form.listeReference ?? 'aucune') === value && styles.chipTextActive]}>{label}</Text>
                    </Pressable>
                  ))}
                </View>
                <FormField label="Éléments (séparés par virgule)" value={form.listItems} onChangeText={(value) => update('listItems', value)} placeholder="Ciment, Sable, Fer" />
              </>
            ) : null}

            {form.trackingType === 'pointage_calculation' ? (
              <>
                <FormField label="Objectif" value={form.targetValue} onChangeText={(value) => update('targetValue', value)} keyboardType="numeric" placeholder="10000" />
                <FormField label="Points valorisés (virgules)" value={form.pointageItems} onChangeText={(value) => update('pointageItems', value)} placeholder="Tomate, Riz, Pain" />
              </>
            ) : null}

            {form.trackingType === 'evolution' ? (
              <FormField label="Étapes (virgules)" value={form.evolutionSteps} onChangeText={(value) => update('evolutionSteps', value)} placeholder="Début, Encours, Finalisation, Terminé" />
            ) : null}
            {form.trackingType === 'counting_list' ? (
              <CountingColumnsEditor
                columnsData={form.countingColumnsData}
                primary={form.countingPrimary}
                secondary={form.countingSecondary}
                onChange={({ columnsData, primary, secondary }) => {
                  update('countingColumnsData', columnsData);
                  update('countingPrimary', primary);
                  update('countingSecondary', secondary);
                }}
              />
            ) : null}
            {renderSchemaFields(3, ['targetValue','simpleStartValue','valueUnit','valueEntryMode','chronocomptaMinutes','chronocomptaStartHours','pointageMode','listType','listItems','pointageItems','evolutionSteps','startDate'])}
          </View>
        ) : null}

        {step === 4 ? (
          <View style={styles.card}>
            <Text style={styles.eyebrow}>ÉTAPE 4 · PLANNING</Text>
            <Text style={styles.title}>Sur quelle période ?</Text>
            <Pressable onPress={() => setDatePicker({ key: 'startDate', title: 'Date de début' })} style={styles.pickerRow}>
              <Text style={styles.pickerLabel}>Début</Text>
              <Text style={styles.pickerValue}>{form.startDate}</Text>
              <Ionicons name="calendar-outline" size={17} color={activePalette.primary} />
            </Pressable>
            <Pressable onPress={() => setDatePicker({ key: 'endDate', title: 'Date de fin' })} style={styles.pickerRow}>
              <Text style={styles.pickerLabel}>Fin</Text>
              <Text style={styles.pickerValue}>{form.endDate}</Text>
              <Ionicons name="calendar-outline" size={17} color={activePalette.primary} />
            </Pressable>
            <Pressable onPress={() => setTimePicker({ key: 'startTime', title: 'Heure de début' })} style={styles.pickerRow}>
              <Text style={styles.pickerLabel}>Heure de début</Text>
              <Text style={styles.pickerValue}>{form.startTime}</Text>
              <Ionicons name="time-outline" size={17} color={activePalette.primary} />
            </Pressable>
            <FormField label="Durée (jours)" value={form.durationDays} onChangeText={(value) => update('durationDays', value)} keyboardType="numeric" placeholder="30" />
            <Pressable onPress={() => setTimePicker({ key: 'executionTime', title: 'Heure d’exécution' })} style={styles.pickerRow}>
              <Text style={styles.pickerLabel}>Heure d’exécution</Text>
              <Text style={styles.pickerValue}>{form.executionTime}</Text>
              <Ionicons name="time-outline" size={17} color={activePalette.primary} />
            </Pressable>
          </View>
        ) : null}

        {step === 5 ? (
          <View style={styles.card}>
            <Text style={styles.eyebrow}>ÉTAPE 5 · REPORTING</Text>
            <Text style={styles.title}>Quand envoyer les rapports ?</Text>
            <View style={styles.chips}>
              {(['daily', 'weekly', 'monthly'] as const).map((frequency) => (
                <Pressable
                  key={frequency}
                  onPress={() => {
                    update('reportingFrequencyPreset', frequency);
                    update('reportingFrequency', frequency);
                  }}
                  style={[styles.chip, form.reportingFrequencyPreset === frequency && styles.chipActive]}
                >
                  <Text style={[styles.chipText, form.reportingFrequencyPreset === frequency && styles.chipTextActive]}>
                    {frequency === 'daily' ? 'Tous les jours' : frequency === 'weekly' ? 'Chaque semaine' : 'Chaque mois'}
                  </Text>
                </Pressable>
              ))}
            </View>
            <FormField label="Heure d’exécution" value={form.executionTime} onChangeText={(value) => update('executionTime', value)} placeholder="08:00" />
            <Pressable onPress={() => setTimePicker({ key: 'reminders', title: 'Heure du rappel' })} style={styles.pickerRow}>
              <Text style={styles.pickerLabel}>Rappel</Text>
              <Text style={styles.pickerValue}>{form.reminders || 'Aucun'}</Text>
              <Ionicons name="time-outline" size={17} color={activePalette.primary} />
            </Pressable>
            <Text style={styles.sectionMini}>NIVEAU DE SUIVI</Text>
            <View style={styles.chips}>
              {FOLLOW_LEVELS.map((level) => (
                <Pressable key={level.id} accessibilityRole="button" accessibilityState={{ selected: followLevelOf({ followLevel: form.followLevel }) === level.id }} onPress={() => update('followLevel', level.id)}
                  style={[styles.chip, followLevelOf({ followLevel: form.followLevel }) === level.id && styles.chipActive]}>
                  <Text style={[styles.chipText, followLevelOf({ followLevel: form.followLevel }) === level.id && styles.chipTextActive]}>{level.label}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.hint}>{FOLLOW_LEVELS.find((level) => level.id === followLevelOf({ followLevel: form.followLevel }))?.effect}</Text>
            <Pressable onPress={() => setTimePicker({ key: 'dueTime', title: 'Rapport de suivi à envoyer à' })} style={styles.pickerRow}>
              <Text style={styles.pickerLabel}>Rapport de suivi à envoyer à</Text>
              <Text style={styles.pickerValue}>{form.dueTime || 'Aucune heure'}</Text>
              <Ionicons name="time-outline" size={17} color={activePalette.primary} />
            </Pressable>
            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.switchTitle}>Exiger une justification</Text>
                <Text style={styles.hint}>Si le rythme est mauvais, une observation sera obligatoire.</Text>
              </View>
              <Switch
                value={form.requireJustificationOnLate}
                onValueChange={(value) => update('requireJustificationOnLate', value)}
                trackColor={{ false: activePalette.surfaceSecondary, true: activePalette.primaryContainer }}
                thumbColor={activePalette.primary}
              />
            </View>

            <Text style={styles.sectionMini}>ACCÈS</Text>
            <FormField
              label="Partager avec"
              value={form.sharedWithEmails}
              onChangeText={(value) => update('sharedWithEmails', value)}
              placeholder="ami@mail.com"
            />
            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.switchTitle}>Autoriser l’écriture</Text>
                <Text style={styles.hint}>Les invités peuvent exécuter et envoyer des rapports.</Text>
              </View>
              <Switch
                value={(() => {
                  try {
                    return JSON.parse(form.sharedWithAccessModesData || '[]').some(
                      (mode: string) => mode === 'write',
                    );
                  } catch {
                    return false;
                  }
                })()}
                onValueChange={(value) => {
                  const count = form.sharedWithEmails.split(',').filter((email) => email.trim()).length;
                  update(
                    'sharedWithAccessModesData',
                    JSON.stringify(Array.from({ length: count }, () => (value ? 'write' : 'read'))),
                  );
                }}
                trackColor={{ false: activePalette.surfaceSecondary, true: activePalette.primaryContainer }}
                thumbColor={activePalette.primary}
              />
            </View>

            <FormField
              label="Notes de reporting"
              value={form.reportingNotes}
              onChangeText={(value) => update('reportingNotes', value)}
              placeholder="Consolider le vendredi"
            />

            <Text style={styles.sectionMini}>GROUPE LIÉ</Text>
            <Pressable onPress={() => setGroupPickerVisible(true)} style={styles.pickerRow}>
              <Text style={styles.pickerLabel}>Groupe</Text>
              <Text style={styles.pickerValue}>
                {groups.find((group) => group.id === form.groupId)?.name ?? 'Aucun'}
              </Text>
              <Ionicons name="chevron-forward" size={16} color={activePalette.textMuted} />
            </Pressable>
            {renderSchemaFields(5, ['reportingFrequency','executionTime','reminders','reportingNotes','sharedWithEmails','groupId'])}
          </View>
        ) : null}

        {step === 5 ? null : null}

        {step === 5 ? (
          <View style={styles.card}>
            <Text style={styles.sectionMini}>AJOUT COMPLÉMENT RAPPORT</Text>
            <Text style={styles.hint}>
              Ajoutez des informations demandées dans le rapport, en plus des champs classiques.
            </Text>
            {reportExtraFields.map((field, index) => (
              <View key={field.id} style={styles.extraCard}>
                <TextInput
                  value={field.title}
                  onChangeText={(value) => {
                    const next = reportExtraFields.slice();
                    next[index] = { ...field, title: value };
                    updateReportExtraFields(next);
                  }}
                  placeholder="Titre du champ"
                  placeholderTextColor={activePalette.textMuted}
                  style={styles.extraInput}
                />
                <View style={styles.chips}>
                  {(['list', 'text'] as const).map((type) => (
                    <Pressable
                      key={type}
                      onPress={() => {
                        const next = reportExtraFields.slice();
                        next[index] = { ...field, type };
                        updateReportExtraFields(next);
                      }}
                      style={[styles.chip, field.type === type && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, field.type === type && styles.chipTextActive]}>
                        {type === 'list' ? 'Liste simple' : 'Zone de texte'}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                {field.type === 'list' ? (
                  <TextInput
                    value={(field.options ?? []).join(', ')}
                    onChangeText={(value) => {
                      const next = reportExtraFields.slice();
                      next[index] = { ...field, options: value.split(',').map((item) => item.trim()).filter(Boolean) };
                      updateReportExtraFields(next);
                    }}
                    placeholder="Options séparées par des virgules"
                    placeholderTextColor={activePalette.textMuted}
                    style={styles.extraInput}
                  />
                ) : null}
                <View style={styles.extraActions}>
                  <Pressable
                    onPress={() => {
                      const next = reportExtraFields.slice();
                      next[index] = { ...field, required: !field.required };
                      updateReportExtraFields(next);
                    }}
                    style={styles.extraButton}
                  >
                    <Ionicons name={field.required ? 'checkbox' : 'square-outline'} size={14} color={activePalette.primary} />
                    <Text style={styles.extraButtonText}>{field.required ? 'Obligatoire' : 'Facultatif'}</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => updateReportExtraFields(reportExtraFields.filter((item) => item.id !== field.id))}
                    style={styles.extraButton}
                  >
                    <Ionicons name="trash-outline" size={14} color={activePalette.danger} />
                    <Text style={styles.extraButtonText}>Retirer</Text>
                  </Pressable>
                </View>
              </View>
            ))}
            <Pressable
              onPress={() =>
                updateReportExtraFields([
                  ...reportExtraFields,
                  { id: createId('report-field'), title: '', type: 'text', required: false },
                ])
              }
              style={styles.addExtraButton}
            >
              <Ionicons name="add" size={16} color={activePalette.primaryText} />
              <Text style={styles.addExtraText}>Ajouter un champ</Text>
            </Pressable>
          </View>
        ) : null}

        {step === 6 ? (
          <View style={styles.card}>
            <Text style={styles.eyebrow}>ÉTAPE 6 · RÉSUMÉ</Text>
            <Text style={styles.title}>Vérifiez avant d’enregistrer</Text>
            <View style={styles.summaryList}>
              {summaryRows.map((row) => (
                <Pressable key={row.label} onPress={() => setStep(row.step)} style={styles.summaryRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.summaryLabel}>{row.label}</Text>
                    <Text style={styles.summaryValue} numberOfLines={2}>{row.value}</Text>
                  </View>
                  <Ionicons name="create-outline" size={16} color={activePalette.textMuted} />
                </Pressable>
              ))}
              {taskId ? (
                <Pressable
                  onPress={() => router.push({ pathname: '/LingReportsScreen', params: { taskId } })}
                  style={styles.summaryRow}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.summaryLabel}>Rapports</Text>
                    <Text style={styles.summaryValue}>Voir tous les rapports de cette Ling</Text>
                  </View>
                  <Ionicons name="document-text-outline" size={17} color={activePalette.primary} />
                </Pressable>
              ) : null}

            </View>
            <Text style={styles.sectionMini}>CONTRÔLE DU PARAMÉTRAGE</Text>
            {(() => {
              const missing = getMissingRequiredParameters(
                form.trackingType,
                form as unknown as Record<string, unknown>,
              );
              return (
                <View style={[styles.controlCard, !missing.length && styles.controlCardOk]}>
                  <Ionicons
                    name={missing.length ? 'alert-circle-outline' : 'checkmark-circle-outline'}
                    size={18}
                    color={missing.length ? activePalette.gold : activePalette.primary}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.controlTitle}>
                      {missing.length ? `${missing.length} paramètre(s) à compléter` : 'Paramétrage complet'}
                    </Text>
                    <Text style={styles.controlText}>
                      {missing.length ? missing.map((item) => item.label).join(', ') : 'Tous les paramètres requis sont renseignés.'}
                    </Text>
                  </View>
                </View>
              );
            })()}
            <Text style={styles.sectionMini}>ÉTAT D’ENGAGEMENT</Text>
            <View style={styles.chips}>
              {([
                ['active', 'Actif'],
                ['suspended', 'Suspendu'],
                ['ended', 'Arrêté'],
              ] as const).map(([value, label]) => (
                <Pressable
                  key={value}
                  onPress={() => setEngagement(value)}
                  style={[styles.chip, engagement === value && styles.chipActive]}
                >
                  <Text style={[styles.chipText, engagement === value && styles.chipTextActive]}>{label}</Text>
                </Pressable>
              ))}
            </View>
            {taskId ? (
              <Pressable
                onPress={() => {
                  Alert.alert('Supprimer cette Ling ?', 'Cette action est définitive.', [
                    { text: 'Annuler', style: 'cancel' },
                    {
                      text: 'Supprimer',
                      style: 'destructive',
                      onPress: async () => {
                        try {
                          await deleteTask(taskId);
                          router.replace('/(tabs)/mesling' as never);
                        } catch (error) {
                          Alert.alert('Suppression impossible', error instanceof Error ? error.message : 'Réessayez.');
                        }
                      },
                    },
                  ]);
                }}
                style={styles.deleteWizardButton}
              >
                <Ionicons name="trash-outline" size={16} color={activePalette.danger} />
                <Text style={styles.deleteWizardText}>Supprimer la Ling</Text>
              </Pressable>
            ) : null}

            <Pressable
              onPress={() => setCreateCombinationAfter((current) => !current)}
              style={[styles.combinationRow, createCombinationAfter && styles.combinationRowActive]}
            >
              <Ionicons name="layers-outline" size={19} color={activePalette.primary} />
              <View style={{ flex: 1 }}>
                <Text style={styles.combinationTitle}>Créer une combinaison</Text>
                <Text style={styles.hint}>Cette Ling sera la Ling mère du regroupement.</Text>
              </View>
              <Ionicons
                name={createCombinationAfter ? 'checkmark-circle' : 'ellipse-outline'}
                size={20}
                color={createCombinationAfter ? activePalette.primary : activePalette.textMuted}
              />
            </Pressable>
          </View>
        ) : null}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 10) }]}>
        {step > 1 ? (
          <Pressable
            onPress={() => setStep((current) => (current > 1 ? ((current - 1) as Step) : current))}
            style={styles.secondaryButton}
          >
            <Text style={styles.secondaryText}>Retour</Text>
          </Pressable>
        ) : null}
        {step < 6 && hasChosenType && (taskId || step > 1) ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Enregistrer maintenant" disabled={saving} onPress={() => void save(false)} style={styles.secondaryButton}>
            {saving ? <ActivityIndicator color={activePalette.text} /> : <Text style={styles.secondaryText}>Enregistrer</Text>}
          </Pressable>
        ) : null}
        {step < 6 ? (
          <Pressable
            onPress={() => {
              if (!canContinue) {
                Alert.alert(
                  'Champ requis',
                  step === 1
                    ? 'Choisissez d’abord le type de Ling.'
                    : step === 3
                      ? 'Renseignez l’objectif de cette Ling.'
                      : 'Complétez les informations principales.',
                );
                return;
              }
              setStep((current) => ((current + 1) as Step));
            }}
            style={[styles.primaryButton, !canContinue && { opacity: 0.45 }]}
          >
            <Text style={styles.primaryText}>Continuer</Text>
          </Pressable>
        ) : (
          <Pressable onPress={() => void save(createCombinationAfter)} disabled={saving} style={styles.primaryButton}>
            {saving ? <ActivityIndicator color={activePalette.primaryText} /> : <Text style={styles.primaryText}>{createCombinationAfter ? 'Enregistrer et créer la combinaison' : 'Enregistrer'}</Text>}
          </Pressable>
        )}
      </View>
      <ChoiceSheet
        visible={typePickerVisible}
        title="Choisir le type de Ling"
        value={form.trackingType}
        options={TYPE_OPTIONS.map((type) => ({ label: getTrackingTypeLabel(type), value: type }))}
        onSelect={(value) => chooseType(value as TrackingType)}
        onClose={() => setTypePickerVisible(false)}
      />
      <IconSheet
        visible={iconPickerVisible}
        value={form.appearance?.icon}
        onSelect={(key) => update('appearance', { ...(form.appearance ?? { mode: 'auto' }), icon: key })}
        onClose={() => setIconPickerVisible(false)}
      />
      <ChoiceSheet
        visible={Boolean(schemaChoice)}
        title={schemaChoice?.label ?? 'Choisir'}
        value={schemaChoice ? String(form[schemaChoice.key as keyof TaskFormValues] ?? '') : ''}
        options={schemaChoice ? schemaOptions(schemaChoice) : []}
        onSelect={(value) => schemaChoice && update(schemaChoice.key as keyof TaskFormValues, value as never)}
        onClose={() => setSchemaChoice(null)}
      />
      <ChoiceSheet
        visible={groupPickerVisible}
        title="Choisir un groupe"
        value={form.groupId}
        options={[{ label: 'Aucun', value: '' }, ...groups.map((group) => ({ label: group.name, value: group.id }))]}
        onSelect={(value) => update('groupId', value)}
        onClose={() => setGroupPickerVisible(false)}
      />
      <CalendarSheet
        visible={Boolean(datePicker)}
        title={datePicker?.title ?? 'Choisir une date'}
        value={datePicker ? String(form[datePicker.key] ?? '') : ''}
        onSelect={(value) => datePicker && update(datePicker.key, value as never)}
        onClose={() => setDatePicker(null)}
      />
      <TimeSheet
        visible={Boolean(timePicker)}
        title={timePicker?.title ?? 'Choisir une heure'}
        value={timePicker ? String(form[timePicker.key] ?? '') : ''}
        onSelect={(value) => timePicker && update(timePicker.key, value as never)}
        onClose={() => setTimePicker(null)}
      />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: activePalette.background, flex: 1 },
  modalRoot: { backgroundColor: "rgba(0,0,0,0.62)", flex: 1, justifyContent: "flex-end" },
  modalBackdrop: { ...StyleSheet.absoluteFillObject },
  sheet: { alignSelf: "center", backgroundColor: activePalette.background, borderTopLeftRadius: 24, borderTopRightRadius: 24, height: "94%", maxWidth: 520, overflow: "hidden", width: "100%" },
  center: { alignItems: 'center', backgroundColor: activePalette.background, flex: 1, justifyContent: 'center' },
  header: { alignItems: 'center', flexDirection: 'row', gap: 6, paddingHorizontal: 10 },
  headerButton: { alignItems: 'center', height: 42, justifyContent: 'center', width: 42 },
  headerTitle: { color: activePalette.text, fontSize: 18, fontWeight: '800' },
  headerMeta: { color: activePalette.textSecondary, fontSize: 12, marginTop: 1 },
  progressTrack: { backgroundColor: activePalette.surfaceSecondary, height: 3, marginHorizontal: 16, marginTop: 6, overflow: 'hidden' },
  progressFill: { backgroundColor: activePalette.primary, height: 3 },
  smartImpact: { alignItems: 'flex-start', backgroundColor: activePalette.primaryContainer, borderColor: activePalette.primary, borderRadius: 12, borderWidth: 1, flexDirection: 'row', gap: 7, marginBottom: 10, padding: 10 },
  smartImpactText: { color: activePalette.textSecondary, flex: 1, fontSize: 12, lineHeight: 16 },
  content: { paddingHorizontal: 16, paddingTop: 14 },
  extraInput: { backgroundColor: activePalette.surface, borderColor: activePalette.border, borderRadius: 8, borderWidth: 1, color: activePalette.text, minHeight: 60, paddingHorizontal: 8, paddingVertical: 6, fontSize: 20, fontWeight: '700', },
  addExtraButton: { alignItems: "center", backgroundColor: activePalette.primary, borderRadius: 9, flexDirection: "row", gap: 5, height: 40, justifyContent: "center", marginTop: 9 },
  addExtraText: { color: activePalette.primaryText, fontSize: 12, fontWeight: "800" },
  deleteWizardButton: { alignItems: "center", borderColor: activePalette.danger, borderRadius: 10, borderWidth: 1, flexDirection: "row", gap: 6, height: 42, justifyContent: "center", marginTop: 10 },
  deleteWizardText: { color: activePalette.danger, fontSize: 12, fontWeight: "800" },
  pickerRow: { alignItems: "center", backgroundColor: activePalette.surfaceSecondary, borderColor: activePalette.border, borderRadius: 10, borderWidth: 1, flexDirection: "row", gap: 8, minHeight: 52, paddingHorizontal: 12 },
  pickerLabel: { color: activePalette.textSecondary, flex: 1, fontSize: 12 },
  pickerValue: { color: activePalette.text, fontSize: 12.5, fontWeight: "800" },
  controlCard: { alignItems: "center", backgroundColor: "rgba(244,197,66,0.10)", borderColor: activePalette.gold, borderRadius: 11, borderWidth: 1, flexDirection: "row", gap: 8, padding: 10 },
  controlCardOk: { backgroundColor: activePalette.primaryContainer, borderColor: activePalette.primary },
  controlTitle: { color: activePalette.text, fontSize: 12, fontWeight: "800" },
  controlText: { color: activePalette.textMuted, fontSize: 12, marginTop: 1 },
  iconGrid: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 },
  iconChoice: { alignItems: "center", backgroundColor: activePalette.surfaceSecondary, borderColor: activePalette.border, borderRadius: 10, borderWidth: 1, gap: 2, paddingVertical: 6, width: "31%" },
  iconChoiceActive: { backgroundColor: activePalette.primaryContainer, borderColor: activePalette.primary },
  iconChoiceLabel: { color: activePalette.textSecondary, fontSize: 12 },
  extraCard: { backgroundColor: activePalette.surfaceSecondary, borderColor: activePalette.border, borderRadius: 10, borderWidth: 1, gap: 6, marginTop: 8, padding: 9 },
  extraActions: { flexDirection: "row", gap: 6, marginTop: 6 },
  extraButton: { alignItems: "center", borderColor: activePalette.border, borderRadius: 8, borderWidth: 1, flexDirection: "row", gap: 4, minHeight: 34, paddingHorizontal: 8 },
  extraButtonText: { color: activePalette.textSecondary, fontSize: 12, fontWeight: "700" },
  card: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 18,
    borderWidth: 1,
    gap: 12,
    padding: 16,
  },
  eyebrow: { color: activePalette.primary, fontSize: 12, fontWeight: '800', letterSpacing: 1.6 },
  title: { color: activePalette.text, fontSize: 24, fontWeight: '800', lineHeight: 29 },
  intentChoices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 8 },
  intentOption: { flexGrow: 1, flexBasis: '43%', minHeight: 66, justifyContent: 'center', padding: 9, borderWidth: 1,
    borderColor: activePalette.border, borderRadius: 11, backgroundColor: activePalette.surfaceSecondary },
  intentSelected: { borderColor: activePalette.primary },
  subtitle: { color: activePalette.textSecondary, fontSize: 12.5, lineHeight: 18 },
  hint: { color: activePalette.textMuted, fontSize: 12, lineHeight: 16 },
  selectorRow: { alignItems: "center", backgroundColor: activePalette.surfaceSecondary, borderColor: activePalette.border, borderRadius: 12, borderWidth: 1, flexDirection: "row", gap: 9, minHeight: 58, paddingHorizontal: 10 },
  selectorIcon: { alignItems: "center", backgroundColor: activePalette.primaryContainer, borderRadius: 999, height: 34, justifyContent: "center", width: 34 },
  selectorLabel: { color: activePalette.textMuted, fontSize: 12 },
  selectorValue: { color: activePalette.text, fontSize: 13, fontWeight: "800", marginTop: 1 },
  typeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  typeCard: {
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 14,
    borderWidth: 1,
    gap: 5,
    minHeight: 82,
    padding: 7,
    width: '31.8%',
  },
  typeCardSelected: { backgroundColor: activePalette.primaryContainer, borderColor: activePalette.primary },
  typeLabel: { color: activePalette.text, fontSize: 12, fontWeight: '700', lineHeight: 16, textAlign: 'center' },
  lockNote: { color: activePalette.textMuted, fontSize: 12, lineHeight: 16 },
  readonlyType: { color: activePalette.textSecondary, fontSize: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderColor: activePalette.border, borderRadius: 99, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 6 },
  chipActive: { backgroundColor: activePalette.primaryContainer, borderColor: activePalette.primary },
  chipText: { color: activePalette.textSecondary, fontSize: 12 },
  chipTextActive: { color: activePalette.primary, fontWeight: '800' },
  sectionMini: { color: activePalette.primary, fontSize: 12, fontWeight: '800', letterSpacing: 1.4, marginTop: 4 },
  switchRow: { alignItems: 'center', flexDirection: 'row', gap: 10 },
  switchTitle: { color: activePalette.text, fontSize: 12, fontWeight: '800' },
  summaryList: { gap: 7 },
  summaryRow: {
    alignItems: 'center',
    backgroundColor: activePalette.surfaceSecondary,
    borderRadius: 12,
    flexDirection: 'row',
    gap: 8,
    minHeight: 52,
    padding: 10,
  },
  summaryLabel: { color: activePalette.textMuted, fontSize: 12 },
  summaryValue: { color: activePalette.text, fontSize: 12, fontWeight: '700', marginTop: 2 },
  combinationRow: {
    alignItems: 'center',
    borderColor: activePalette.border,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    padding: 12,
  },
  combinationRowActive: { backgroundColor: activePalette.primaryContainer, borderColor: activePalette.primary },
  combinationTitle: { color: activePalette.text, fontSize: 12, fontWeight: '800' },
  footer: {
    backgroundColor: activePalette.background,
    bottom: 0,
    flexDirection: 'row',
    gap: 8,
    left: 0,
    paddingHorizontal: 16,
    paddingTop: 8,
    position: 'absolute',
    right: 0,
  },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: activePalette.primary,
    borderRadius: 12,
    flex: 1,
    height: 52,
    justifyContent: 'center',
  },
  primaryText: { color: activePalette.primaryText, fontSize: 13, fontWeight: '800' },
  secondaryButton: {
    alignItems: 'center',
    borderColor: activePalette.border,
    borderRadius: 12,
    borderWidth: 1,
    flex: 1,
    height: 52,
    justifyContent: 'center',
  },
  secondaryText: { color: activePalette.text, fontSize: 13, fontWeight: '700' },
  helperText: { color: activePalette.textMuted, fontSize: 12, lineHeight: 16, marginTop: -2 },
});
