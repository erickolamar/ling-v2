import { FocusButton, FocusGrid } from '@/components/FocusLayout';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import { ActivityIndicator, Alert, Image, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';

import { ErrorState } from '@/components/ErrorState';
import { writePointageItems } from '@/utils/pointageChecklist';
import { PointageItemsEditor } from '@/components/PointageItemsEditor';
import { FormField } from '@/components/FormField';
import { LoadingState } from '@/components/LoadingState';
import { ScreenContainer } from '@/components/ScreenContainer';
import { SectionHeader } from '@/components/SectionHeader';
import { PrimaryButton, SecondaryButton } from '@/components/TaskActionButton';
import { createGroupInviteLink, saveGroup, subscribeGroups, updateGroup } from '@/services/groupsService';
import { executionRoute } from '@/utils/executionNavigation';
import { parseCashierPurchase } from '@/utils/cashier';
import { deleteTask, getTaskById, saveTask, subscribeTasks, updateTaskEngagement, updateTaskFields } from '@/services/tasksService';
import { uploadTaskAppearanceImage } from '@/services/taskAssetService';
import {
  createId,
  dateKeyToDate,
  dateToKey,
  dateToTimeValue,
  formatPickerDate,
  formatTimeLabel,
  timeValueToDate,
  todayKey,
} from '@/utils/date';
import { radii, shadow, spacing } from '@/utils/theme';
import { activePalette } from '@/utils/activePalette';
import { CountingColumnsEditor } from '@/components/CountingColumnsEditor';

const colors = {
  background: activePalette.background,
  surface: activePalette.surface,
  surfaceSecondary: activePalette.surfaceSecondary,
  text: activePalette.text,
  subtleText: activePalette.textSecondary,
  primary: activePalette.primary,
  border: activePalette.border,
  muted: activePalette.surfaceSecondary,
};
import { logAppError } from '@/utils/logger';
import { lingIconKeys, lingIcons, type LingIconKey } from '@/utils/lingIcons';
import {
  chronocomptaTargetModes,
  computeChronocomptaTargetCount,
  countPlannedOccurrences,
  createEmptyTaskForm,
  defaultEvolutionSteps,
  getPointageModeLabel,
  getReportingFrequencyLabel,
  getTrackingTypeDescription,
  getTrackingTypeLabel,
  getListTypeLabel,
  listTypes,
  parseEvolutionStepOptions,
  pointageModes,
  reportingFrequencies,
  splitCsv,
  syncSimpleValues,
  trackingTypes,
  type Group,
  type ListType,
  type PointageMode,
  type ReportingFrequencyPreset,
  type Task,
  type TaskFormValues,
  type TrackingType,
  type ChronocomptaTargetMode,
} from '@/utils/types';

type PickerMode = 'startDate' | 'endDate' | 'reminderTime' | null;
type PointageCalculationItemDraft = {
  id: string;
  label: string;
  value: string;
  raw?: string;
};

export default function ParametersScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const { taskId, toolMode } = useLocalSearchParams<{ taskId?: string;toolMode?:string }>();
  const windowOptions=toolMode==='window';
  const [form, setForm] = useState<TaskFormValues>(createEmptyTaskForm());
  const [loading, setLoading] = useState(false);

  const [groups, setGroups] = useState<Group[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [taskRecord, setTaskRecord] = useState<Task | null>(null);
  const [engagementBusy, setEngagementBusy] = useState(false);
  const [pointageMore, setPointageMore] = useState(windowOptions);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [managementOpen, setManagementOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [appearanceUploading, setAppearanceUploading] = useState(false);
  const [groupsLoading, setGroupsLoading] = useState(true);
  const [groupsError, setGroupsError] = useState<string | null>(null);
  const [workMode, setWorkMode] = useState<'self' | 'group'>('self');
  const [groupLink, setGroupLink] = useState('');
  const [groupBusy, setGroupBusy] = useState(false);
  const [pickerMode, setPickerMode] = useState<PickerMode>(null);
  const [webReminderTime, setWebReminderTime] = useState(form.reminders || '08:00');
  const [simpleDriver, setSimpleDriver] = useState<'target' | 'occurrence'>('target');
  const [newEvolutionStepName, setNewEvolutionStepName] = useState('');
  const [newEvolutionStepperName, setNewEvolutionStepperName] = useState('');
  const [selectedEvolutionStepperDraftName, setSelectedEvolutionStepperDraftName] = useState('defaut');
  const [pointageCalculationItemsDraft, setPointageCalculationItemsDraft] = useState<PointageCalculationItemDraft[]>([]);
  const pointageCalculationSyncRef = useRef(false);

  useEffect(() => {
    navigation.setOptions({
      title: taskId ? 'Réglages de la Ling' : 'Nouvelle Ling',
    });
  }, [navigation, taskId]);

  useEffect(() => {
    if (!taskId) {
      return;
    }

    let mounted = true;
    setLoading(true);
    getTaskById(taskId)
      .then((task) => {
        if (!task || !mounted) {
          return;
        }

        setTaskRecord(task);
        // Les boutons de paramètres des fenêtres d’origine passent aussi par ce mode.
        if (task.toolOnly && !toolMode) {
          setPointageMore(true);
          router.setParams({ toolMode: 'window' });
        }
        const reminderValue = task.reminders[0] ?? '08:00';
        const preset = reportingFrequencies.includes(task.reporting.frequency as ReportingFrequencyPreset)
          ? (task.reporting.frequency as ReportingFrequencyPreset)
          : 'custom';

        setForm({
          id: task.id,
          intervalMode: task.valueConfig.intervalMode,
          evolutionMode: task.valueConfig.evolutionMode,
          coverImageUri: task.coverImageUri ?? '',
          title: task.title,
          description: task.description,
          startDate: task.startDate,
          startTime: task.startTime ?? '00:00',
          endDate: task.endDate,
          executionTime: task.executionTime ?? reminderValue ?? '08:00',
          executionPreciseTimeEnabled: Boolean(task.valueConfig.executionPreciseTimeEnabled),
          executionTimes: (task.valueConfig.executionTimes ?? []).join(', '),
          targetValue: String(task.targetValue),
          reminders: reminderValue,
          subGoals: task.subGoals.join(', '),
          reportingFrequency: preset === 'custom' ? task.reporting.frequency : preset,
          reportingFrequencyPreset: preset,
          reportingNotes: task.reporting.notes,
          reportExtraFieldsData: JSON.stringify(task.reporting.extraFields ?? []),
          requireJustificationOnLate: Boolean(task.requireJustificationOnLate),
          category: task.category ?? '',
          archived: Boolean(task.archived),
          trackingType: task.trackingType,
          simpleStartValue: String(task.valueConfig.simpleStartValue ?? 0),
          counterInitialValue: String(task.valueConfig.counterInitialValue ?? 0),
          counterStep: String(task.valueConfig.counterStep ?? 1),
          counterDirection: task.valueConfig.counterDirection ?? 'up',
          countingColumnsData: JSON.stringify(task.valueConfig.countingColumns ?? []),
          countingPrimary: (task.valueConfig.countingPrimary ?? []).join(', '),
          countingSecondary: (task.valueConfig.countingSecondary ?? []).join(', '),
          durationDays: String(task.valueConfig.durationDays ?? 1),
          chronocomptaMinutes: String(task.valueConfig.chronocomptaMinutes ?? 12),
          chronocomptaStartHours: String(task.valueConfig.chronocomptaStartHours ?? 0),
          chronocomptaTargetMode: task.valueConfig.chronocomptaTargetMode ?? 'auto',
          pointageMode: task.valueConfig.pointageMode ?? 'count',
          pointageTarget: String(task.valueConfig.pointageTarget ?? task.targetValue),
          pointageItems: writePointageItems(task.valueConfig.pointageItems ?? []),
          pointageResponseMode: task.valueConfig.pointageResponseMode,
          pointageOptions: task.valueConfig.pointageOptions,
          pointageRhythmTarget: String(task.valueConfig.pointageRhythmTarget ?? ''),
          pointageRhythmPeriod: task.valueConfig.pointageRhythmPeriod ?? 'daily',
          pointageFollowMode: task.valueConfig.pointageFollowMode ?? 'single',
          pointageAllowPartial:task.valueConfig.pointageAllowPartial,
          listType: task.valueConfig.listType ?? 'single',
          listeOrganisation:task.valueConfig.listeOrganisation,
          listeReference:task.valueConfig.listeReference??'aucune',
          listeDevise:task.valueConfig.listeDevise??'FCFA',
          listeReferenceInitiale:String(task.valueConfig.listeReferenceInitiale??0),
          listeGroupesAutorises:task.valueConfig.listeGroupesAutorises??true,
          listItems: task.valueConfig.listItems?.join(', ') ?? '',
          evolutionSteps: (task.valueConfig.evolutionSteps?.length
            ? task.valueConfig.evolutionSteps
            : [...defaultEvolutionSteps]).join(', '),
          evolutionStepperName: task.valueConfig.evolutionStepperName ?? 'defaut',
          evolutionStepperNames: (task.valueConfig.evolutionStepperNames?.length
            ? task.valueConfig.evolutionStepperNames
            : ['defaut']).join(', '),
          evolutionSteppersData: JSON.stringify(
            task.valueConfig.evolutionSteppers ?? {
              [task.valueConfig.evolutionStepperName ?? 'defaut']:
                task.valueConfig.evolutionSteps?.length
                  ? task.valueConfig.evolutionSteps
                  : [...defaultEvolutionSteps],
            },
          ),
          simpleValueMode: task.trackingType === 'simple' || task.trackingType === 'execution' ? 'number' : task.valueConfig.simpleValueMode ?? 'number',
          valueEntryMode: task.valueConfig.valueEntryMode ?? 'realized',
          valueUnit: task.valueConfig.valueUnit ?? 'unités',
          valueDirection: task.valueConfig.valueDirection ?? 'positive',
          valueMin: String(task.valueConfig.valueMin ?? ''),
          valueMax: String(task.valueConfig.valueMax ?? ''),
          objectiveMode: task.valueConfig.objectiveMode ?? 'achieve',
          scheduleWindows: task.scheduleWindows ?? [],
          appearance: task.appearance ?? { mode: 'auto' },
          status: task.status,
          groupId: task.groupId ?? '',
          parentTaskId: task.parentTaskId ?? '',
          sharedWithEmails: task.sharedWithEmails?.join(', ') ?? '',
          sharedWithAccessModesData: JSON.stringify(
            task.sharedWithAccessModes ??
              task.sharedWithEmails?.map(() => 'read') ??
              [],
          ),
        });
        setSelectedEvolutionStepperDraftName(task.valueConfig.evolutionStepperName ?? 'defaut');
        setWebReminderTime(reminderValue);
        setSimpleDriver('target');
      })
      .finally(() => {
        if (mounted) {
          setLoading(false);
        }
      });

    return () => {
      mounted = false;
    };
  }, [taskId]);

  useEffect(() => {
    const unsubscribe = subscribeTasks((nextTasks) => setTasks(nextTasks));
    return unsubscribe;
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeGroups(
      (nextGroups) => {
        setGroups(nextGroups);
        setGroupsLoading(false);
      },
      (serviceError) => {
        setGroupsError(serviceError.message);
        setGroupsLoading(false);
      }
    );

    return unsubscribe;
  }, []);

  const updateField = <K extends keyof TaskFormValues>(key: K, value: TaskFormValues[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };
  const evolutionStepItems = useMemo(
    () => parseEvolutionStepOptions(form.evolutionSteps.split(',').map((item) => item.trim()).filter(Boolean)),
    [form.evolutionSteps]
  );
  const evolutionStepperNames = useMemo(
    () => {
      const items = splitCsv(form.evolutionStepperNames);
      const withFallback = items.length ? items : ['defaut'];
      if (!withFallback.includes(form.evolutionStepperName || 'defaut')) {
        return [...withFallback, form.evolutionStepperName || 'defaut'];
      }
      return withFallback;
    },
    [form.evolutionStepperName, form.evolutionStepperNames]
  );
  const isOneTime = form.reportingFrequency === 'once';
  const usesSimpleParameters =
    form.trackingType === 'simple' ||
    form.trackingType === 'execution' ||
    form.trackingType === 'list_calculated';

  useEffect(() => {
    if (!usesSimpleParameters) return;
    const synced = syncSimpleValues({
      startDate: form.startDate,
      endDate: form.endDate,
      frequency: form.reportingFrequency,
      simpleStartValue: form.simpleStartValue,
      targetValue: form.targetValue,
      pointageTarget: form.pointageTarget,
      driver: simpleDriver,
    });

    if (synced.targetValue !== form.targetValue || synced.pointageTarget !== form.pointageTarget) {
      setForm((current) => ({ ...current, targetValue: synced.targetValue, pointageTarget: synced.pointageTarget }));
    }
  }, [form.startDate, form.endDate, form.reportingFrequency, form.simpleStartValue, form.targetValue, form.pointageTarget, simpleDriver, usesSimpleParameters]);

  useEffect(() => {
    if (form.trackingType !== 'chronocompta' || form.chronocomptaTargetMode !== 'auto') return;
    const computed = computeChronocomptaTargetCount(
      Number(form.targetValue) || 0,
      Number(form.chronocomptaStartHours) || 0,
      Number(form.chronocomptaMinutes) || 12,
    );
    const nextValue = formatCompactNumber(computed);
    if (nextValue !== form.pointageTarget) {
      setForm((current) => ({ ...current, pointageTarget: nextValue }));
    }
  }, [form.chronocomptaMinutes, form.chronocomptaStartHours, form.chronocomptaTargetMode, form.pointageTarget, form.targetValue, form.trackingType]);

  useEffect(() => {
    setSelectedEvolutionStepperDraftName(form.evolutionStepperName || 'defaut');
  }, [form.evolutionStepperName]);

  useEffect(() => {
    if (form.trackingType !== 'pointage_calculation') return;
    if (pointageCalculationSyncRef.current) {
      pointageCalculationSyncRef.current = false;
      return;
    }
    setPointageCalculationItemsDraft(parsePointageCalculationItems(form.listItems));
  }, [form.listItems, form.trackingType]);

  const commitPointageCalculationItems = (items: PointageCalculationItemDraft[]) => {
    setPointageCalculationItemsDraft(items);
    pointageCalculationSyncRef.current = true;
    updateField('listItems', serializePointageCalculationItems(items));
  };

  const pickerValue = useMemo(() => {
    if (pickerMode === 'startDate') {
      return dateKeyToDate(form.startDate || todayKey());
    }
    if (pickerMode === 'endDate') {
      return dateKeyToDate(form.endDate || todayKey());
    }
    return timeValueToDate(form.reminders || '08:00');
  }, [form.endDate, form.reminders, form.startDate, pickerMode]);

  const openPicker = (mode: Exclude<PickerMode, null>) => {
    setPickerMode(mode);
  };

  const handleDateTimeChange = (event: DateTimePickerEvent, selectedValue?: Date) => {
    if (Platform.OS !== 'ios') {
      setPickerMode(null);
    }

    if (event.type === 'dismissed' || !selectedValue || !pickerMode) {
      return;
    }

    if (pickerMode === 'startDate') {
      const nextStartDate = dateToKey(selectedValue);
      updateField('startDate', nextStartDate);
      if (isOneTime || form.endDate < nextStartDate) {
        updateField('endDate', nextStartDate);
      }
      return;
    }

    if (pickerMode === 'endDate') {
      if (isOneTime) {
        return;
      }
      updateField('endDate', dateToKey(selectedValue));
      return;
    }

    const timeValue = dateToTimeValue(selectedValue);
    updateField('reminders', timeValue);
    setWebReminderTime(timeValue);
  };

  const handleSave = async () => {
    if (!form.title.trim()) {
      setPointageMore(true);
      Alert.alert('Validation', 'Le titre est obligatoire.');
      return;
    }

    if (!form.startDate || !form.endDate) {
      setPointageMore(true);
      Alert.alert('Validation', 'Les dates de debut et de fin sont obligatoires.');
      return;
    }

    if (form.endDate < form.startDate) {
      Alert.alert('Validation', 'La date de fin doit etre apres la date de debut.');
      return;
    }

    if (form.reportingFrequencyPreset === 'custom' && !form.reportingFrequency.trim()) {
      Alert.alert('Validation', 'Renseignez une frequence personnalisee.');
      return;
    }

    if (form.parentTaskId && form.parentTaskId === form.id) {
      Alert.alert('Validation', 'Une Ling ne peut pas etre sa propre sous-Ling.');
      return;
    }

    if (form.trackingType === 'chronocompta' && (!Number(form.chronocomptaMinutes) || Number(form.chronocomptaMinutes) <= 0)) {
      Alert.alert('Validation', 'Renseignez un palier Chronocompta superieur a zero.');
      return;
    }

    if ((form.trackingType === 'pointage' || form.trackingType === 'pointage_calculation') && Number(form.pointageTarget) < 0) {
      Alert.alert('Validation', 'La cible de pointage doit etre positive.');
      return;
    }

    if (form.trackingType === 'pointage' && form.pointageResponseMode === 'three') {
      const labels = (form.pointageOptions ?? []).map((option) => option.label.trim().toLocaleLowerCase('fr'));
      if (labels.length < 3 || labels.some((label) => !label) || new Set(labels).size !== labels.length) {
        Alert.alert('Appréciations à compléter', 'Renseignez au moins trois intitulés différents.');
        return;
      }
    }

    if (form.trackingType === 'pointage_calculation' && !form.listItems.trim()) {
      Alert.alert('Validation', 'Renseignez au moins un element de liste.');
      return;
    }

    if (form.trackingType === 'evolution' && form.evolutionSteps.split(',').map((item) => item.trim()).filter(Boolean).length < 2) {
      Alert.alert('Validation', 'Renseignez au moins deux etapes pour la valeur evolution.');
      return;
    }

    setLoading(true);
    try {
      const savedTask = await saveTask(form);
      if(toolMode==='follow'&&taskRecord?.toolOnly)await updateTaskFields(savedTask.id,{toolOnly:false});
      if(windowOptions){router.replace(executionRoute(savedTask,{openExecution:true}) as never);return;}
      router.replace({
        pathname: '/TaskDetailParamScreen',
        params: { taskId: savedTask.id },
      });
    } catch (serviceError) {
      const message =
        serviceError instanceof Error
          ? serviceError.message
          : 'Impossible d enregistrer la tache pour le moment.';
      logAppError('ParametersScreen.handleSave', serviceError);
      Alert.alert('Erreur', message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!groups.length) return;
    const linked = groups.find(
      (group) => group.id === form.groupId || group.sharedTaskId === taskId,
    );
    if (!linked) return;
    setWorkMode('group');
    if (!form.groupId) {
      setForm((current) => ({ ...current, groupId: linked.id }));
    }
  }, [form.groupId, groups, taskId]);

  const availableParentTasks = tasks.filter((task) => task.id !== form.id);

  const handleAddEvolutionStep = () => {
    const trimmedStep = newEvolutionStepName.trim();
    if (!trimmedStep) return;

    const hasDuplicate = evolutionStepItems.some(
      (item) => item.label.toLowerCase() === trimmedStep.toLowerCase()
    );
    if (hasDuplicate) {
      Alert.alert('Validation', 'Ce step existe deja.');
      return;
    }

    updateField(
      'evolutionSteps',
      [...evolutionStepItems, { label: trimmedStep, value: 0 }]
        .map((item) => item.label)
        .join(', ')
    );
    setNewEvolutionStepName('');
  };

  const handleAddEvolutionStepper = () => {
    const trimmedName = newEvolutionStepperName.trim();
    if (!trimmedName) return;

    const exists = evolutionStepperNames.some((item) => item.toLowerCase() === trimmedName.toLowerCase());
    if (exists) {
      Alert.alert('Validation', 'Ce stepper existe deja.');
      return;
    }

    const nextNames = [...evolutionStepperNames, trimmedName];
    updateField('evolutionStepperNames', nextNames.join(', '));
    updateField('evolutionStepperName', trimmedName);
    setSelectedEvolutionStepperDraftName(trimmedName);
    setNewEvolutionStepperName('');
  };

  const handleRenameSelectedStepper = () => {
    const currentSelected = form.evolutionStepperName || 'defaut';
    const trimmedName = selectedEvolutionStepperDraftName.trim();
    if (!trimmedName) {
      Alert.alert('Validation', 'Le nom du stepper est obligatoire.');
      return;
    }

    const duplicate = evolutionStepperNames.some(
      (item) => item.toLowerCase() === trimmedName.toLowerCase() && item.toLowerCase() !== currentSelected.toLowerCase()
    );
    if (duplicate) {
      Alert.alert('Validation', 'Ce nom de stepper existe deja.');
      return;
    }

    const nextNames = evolutionStepperNames.map((item) => (item === currentSelected ? trimmedName : item));
    updateField('evolutionStepperNames', Array.from(new Set(nextNames)).join(', '));
    updateField('evolutionStepperName', trimmedName);
  };

  const handleSelectEvolutionStepper = (stepperName: string) => {
    updateField('evolutionStepperName', stepperName);
    setSelectedEvolutionStepperDraftName(stepperName);
  };

  const handleDeleteEvolutionStepper = (stepperName: string) => {
    if (stepperName.toLowerCase() === 'defaut') {
      Alert.alert('Validation', 'Le stepper defaut ne peut pas etre supprime.');
      return;
    }
    const nextNames = evolutionStepperNames.filter((item) => item !== stepperName);
    const safeNames = nextNames.length ? nextNames : ['defaut'];
    const nextSelected = form.evolutionStepperName === stepperName ? safeNames[0] : form.evolutionStepperName;
    updateField('evolutionStepperNames', safeNames.join(', '));
    updateField('evolutionStepperName', nextSelected || 'defaut');
  };

  const handleRemoveEvolutionStep = (indexToRemove: number) => {
    const nextSteps = evolutionStepItems.filter((_, index) => index !== indexToRemove);
    updateField(
      'evolutionSteps',
      nextSteps.map((item) => item.label).join(', ')
    );
  };

  const handleAddPointageCalculationItem = () => {
    commitPointageCalculationItems([
      ...pointageCalculationItemsDraft,
      { id: createId('point-item'), label: '', value: '1' },
    ]);
  };

  const handleUpdatePointageCalculationItem = (id: string, field: 'label' | 'value', value: string) => {
    commitPointageCalculationItems(
      pointageCalculationItemsDraft.map((item) => (item.id === id ? { ...item, [field]: value, raw: undefined } : item))
    );
  };

  const handleRemovePointageCalculationItem = (id: string) => {
    commitPointageCalculationItems(pointageCalculationItemsDraft.filter((item) => item.id !== id));
  };

  const cardAppearance = form.appearance ?? { mode: 'auto' as const };
  const frequencySettings = (
          <View style={styles.groupBlock}>
            <FormSectionTitle icon="repeat-outline">{form.trackingType === "pointage" ? "Fréquence du pointage et du rapport" : "Fréquence de reporting"}</FormSectionTitle>
            <View style={styles.chips}>
              <SelectableChip
                label="Ponctuelle"
                selected={isOneTime}
                onPress={() => {
                  updateField('reportingFrequencyPreset', 'custom');
                  updateField('reportingFrequency', 'once');
                  updateField('endDate', form.startDate);
                }}
              />
              {reportingFrequencies.map((frequency) => {
                const selected = !isOneTime && form.reportingFrequencyPreset === frequency;
                return (
                  <SelectableChip
                    key={frequency}
                    label={getReportingFrequencyLabel(frequency)}
                    selected={selected}
                    onPress={() => {
                      updateField('reportingFrequencyPreset', frequency);
                      if (frequency !== 'custom') {
                        updateField('reportingFrequency', frequency);
                      }
                    }}
                  />
                );
              })}
            </View>
            {form.reportingFrequencyPreset === 'custom' && !isOneTime ? (
              <FormField
                label="Frequence personnalisee"
                placeholder="Ex: tous les 10 jours"
                value={form.reportingFrequency}
                onChangeText={(value) => updateField('reportingFrequency', value)}
              />
            ) : null}
          </View>
  );

  return (
    <ScreenContainer scrollable={false}>
      <ScrollView
        bounces={false}
        overScrollMode="never"
        style={{ flex: 1 }}
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={[styles.content, { paddingBottom: 140 }]}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <SectionHeader
          title={windowOptions?'Options de la fenêtre':'Réglages du suivi'}
          subtitle={windowOptions?'Réglages de saisie de cette Ling':'Objectif actuel · Réglez le rythme et les rappels selon votre usage.'}
        />

        {!windowOptions?frequencySettings:null}
          {form.trackingType === 'pointage' ? (
            <View style={styles.groupBlock}>
              <FormSectionTitle icon="list-outline">Liste et occurrences</FormSectionTitle>
              <View style={styles.chips}>
                <SelectableChip
                  label="Liste unique"
                  selected={(form.pointageFollowMode ?? 'single') === 'single'}
                  onPress={() => updateField('pointageFollowMode', 'single')}
                />
                <SelectableChip
                  label="Même liste à chaque occurrence"
                  selected={form.pointageFollowMode === 'occurrence'}
                  onPress={() => updateField('pointageFollowMode', 'occurrence')}
                />
              </View>
              <Text style={styles.helperText}>
                Liste unique : les réponses sont reprises à chaque exécution. Occurrence : une nouvelle liste de réponses est ouverte à chaque période.
              </Text>
              {form.pointageFollowMode === 'occurrence' ? <View style={{ gap: 6 }}>
                <FormSectionTitle icon="calendar-outline">Fréquence des occurrences</FormSectionTitle>
                <View style={styles.chips}>
                  {([{ id: 'once', label: 'À la demande' }, { id: 'daily', label: 'Chaque jour' },
                    { id: 'weekly', label: 'Chaque semaine' }, { id: 'monthly', label: 'Chaque mois' },
                    { id: 'month:1:lun', label: 'Premier lundi du mois' }] as const).map((entry) =>
                    <SelectableChip key={entry.id} label={entry.label} selected={form.reportingFrequency === entry.id}
                      onPress={() => setForm((current) => ({ ...current, reportingFrequency: entry.id,
                        reportingFrequencyPreset: entry.id === 'once' || entry.id.startsWith('month:') ? 'custom' : entry.id as 'daily' | 'weekly' | 'monthly' }))} />)}
                </View>
                {form.reportingFrequency === 'weekly' ? <Text style={styles.helperText}>La période commence le même jour de la semaine que la date de début.</Text> : null}
              </View> : null}
              <FormSectionTitle icon="list-outline">Mode de pointage</FormSectionTitle>
              <View style={styles.chips}>
                {pointageModes.map((mode) => {
                  const selected = form.pointageMode === mode;
                  return (
                    <SelectableChip
                      key={mode}
                      label={getPointageModeLabel(mode)}
                      selected={selected}
                      onPress={() => updateField('pointageMode', mode as PointageMode)}
                    />
                  );
                })}
              </View>
              <FormField
                label="Nombre total de points"
                placeholder="5"
                keyboardType="numeric"
                value={form.pointageTarget}
                onChangeText={(value) => updateField('pointageTarget', value)}
              />
              <PointageItemsEditor
                value={form.pointageItems}
                onChange={(value) => updateField('pointageItems', value)}
                onCountChange={(count) => {
                  if (count > 0) updateField('pointageTarget', String(count));
                }}
              />
              <FormSectionTitle icon="speedometer-outline">Objectif de rythme</FormSectionTitle>
              <FormField label="Nombre de points attendus par période" value={form.pointageRhythmTarget ?? ''}
                keyboardType="numeric" onChangeText={(value) => updateField('pointageRhythmTarget', value)} placeholder="Sans objectif" />
              <View style={styles.chips}>
                {([{ id: 'daily', label: 'Jour' }, { id: 'weekly', label: 'Semaine' }, { id: 'monthly', label: 'Mois' }] as const).map((period) =>
                  <SelectableChip key={period.id} label={period.label} selected={(form.pointageRhythmPeriod ?? 'daily') === period.id}
                    onPress={() => updateField('pointageRhythmPeriod', period.id)} />)}
              </View>
              <SelectableChip label="Demander un motif en cas de retard" selected={form.requireJustificationOnLate}
                onPress={() => updateField('requireJustificationOnLate', !form.requireJustificationOnLate)} />
              <FormSectionTitle icon="options-outline">Mode de réponse</FormSectionTitle>
              <View style={styles.chips}>
                <SelectableChip label="Coche simple" selected={(form.pointageResponseMode ?? 'check') === 'check'} onPress={() => updateField('pointageResponseMode', 'check')} />
                <SelectableChip label="Appréciations personnalisées" selected={form.pointageResponseMode === 'three'} onPress={() => updateField('pointageResponseMode', 'three')} />
              </View>
              {form.pointageResponseMode === 'three' ? (
                <>
                  <Text style={styles.helperText}>Configurez les intitulés proposés sur chaque ligne. Les réponses marquées « Compte comme réalisé » alimentent le suivi.</Text>
                  {(form.pointageOptions ?? [{ id: 'non_ok', label: 'Non OK', countsAsDone: false }, { id: 'moyen', label: 'Moyen', countsAsDone: false }, { id: 'ok', label: 'OK', countsAsDone: true }]).map((option, index) => (
                    <View key={option.id} style={{ gap: 4 }}>
                      <FormField
                        label={`Option ${index + 1}`}
                        value={option.label}
                        onChangeText={(value) => {
                          const current = form.pointageOptions ?? [{ id: 'non_ok', label: 'Non OK', countsAsDone: false }, { id: 'moyen', label: 'Moyen', countsAsDone: false }, { id: 'ok', label: 'OK', countsAsDone: true }];
                          updateField('pointageOptions', current.map((item) => item.id === option.id ? { ...item, label: value } : item));
                        }}
                      />
                      <View style={styles.chips}>
                        {([{ color: undefined, label: 'Standard' }, { color: activePalette.success, label: 'Vert' },
                          { color: activePalette.gold, label: 'Ambre' }, { color: activePalette.danger, label: 'Rouge' }] as const).map((theme) =>
                          <SelectableChip key={theme.label} label={theme.label} selected={option.color === theme.color}
                            onPress={() => updateField('pointageOptions', (form.pointageOptions ?? []).map((item) =>
                              item.id === option.id ? { ...item, color: theme.color } : item))} />)}
                      </View>
                      <View style={styles.chips}>
                        {([{ icon: undefined, label: 'Sans icône' }, { icon: 'checkmark-circle-outline', label: 'Coche' },
                          { icon: 'alert-circle-outline', label: 'Alerte' }, { icon: 'close-circle-outline', label: 'Croix' },
                          { icon: 'time-outline', label: 'Horloge' }] as const).map((theme) =>
                          <SelectableChip key={theme.label} label={theme.label} selected={option.icon === theme.icon}
                            onPress={() => updateField('pointageOptions', (form.pointageOptions ?? []).map((item) =>
                              item.id === option.id ? { ...item, icon: theme.icon } : item))} />)}
                      </View>
                      <View style={{ alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                        {index > 0 && form.pointageOptions ? <SelectableChip label="Monter" selected={false} onPress={() => {
                          const next = [...(form.pointageOptions ?? [])];
                          [next[index - 1], next[index]] = [next[index], next[index - 1]];
                          updateField('pointageOptions', next);
                        }} /> : null}
                        <SelectableChip
                          label={option.countsAsDone ? 'Compte comme réalisé' : 'Ne compte pas'}
                          selected={Boolean(option.countsAsDone)}
                          onPress={() => {
                            const current = form.pointageOptions ?? [{ id: 'non_ok', label: 'Non OK', countsAsDone: false }, { id: 'moyen', label: 'Moyen', countsAsDone: false }, { id: 'ok', label: 'OK', countsAsDone: true }];
                            updateField('pointageOptions', current.map((item) => item.id === option.id ? { ...item, countsAsDone: !item.countsAsDone } : item));
                          }}
                        />
                        <Pressable
                          onPress={() => {
                            const current = form.pointageOptions ?? [{ id: 'non_ok', label: 'Non OK', countsAsDone: false }, { id: 'moyen', label: 'Moyen', countsAsDone: false }, { id: 'ok', label: 'OK', countsAsDone: true }];
                            updateField('pointageOptions', current.filter((item) => item.id !== option.id));
                          }}
                          style={{ padding: 4 }}
                        >
                          <Ionicons name="trash-outline" size={15} color={activePalette.danger}/>
                        </Pressable>
                      </View>
                    </View>
                  ))}
                  <Pressable
                    onPress={() => {
                      const current = form.pointageOptions ?? [{ id: 'non_ok', label: 'Non OK', countsAsDone: false }, { id: 'moyen', label: 'Moyen', countsAsDone: false }, { id: 'ok', label: 'OK', countsAsDone: true }];
                      updateField('pointageOptions', [...current, { id: createId('point-option'), label: `Option ${current.length + 1}`, countsAsDone: false }]);
                    }}
                    style={styles.evolutionStepAddButton}
                  >
                    <Text style={styles.evolutionStepAddButtonText}>+ Ajouter une option</Text>
                  </Pressable>
                </>
              ) : null}
              <Text style={styles.helperText}>
                Si des elements sont renseignes, l ecran de pointage affichera une vraie checklist. Sinon, le total manuel reste disponible.
              </Text>
            </View>
          ) : null}

        {form.trackingType === 'pointage' ? (
          <FocusButton label={pointageMore ? 'Masquer les autres réglages' : 'Plus de réglages'} onPress={() => setPointageMore((open) => !open)} />
        ) : null}
        {form.trackingType !== 'pointage' || pointageMore ? <>
        {!windowOptions?<>
        <FocusButton label={managementOpen ? 'Masquer l’accès et la gestion' : 'Accès, engagement et rapports'} onPress={() => setManagementOpen((open) => !open)} />
        {managementOpen ? <>
        {taskId ? (
          <Pressable
            onPress={() => router.push({ pathname: '/LingReportsScreen', params: { taskId } })}
            style={styles.wizardEntry}
          >
            <Ionicons name="document-text-outline" size={18} color={colors.primary} />
            <Text style={styles.wizardEntryText}>Voir tous les rapports</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.subtleText} />
          </Pressable>
        ) : null}

        {taskId ? (
          <Pressable
            onPress={() => router.push({ pathname: '/LingWizardScreen', params: { taskId } })}
            style={styles.wizardEntry}
          >
            <Ionicons name="sparkles-outline" size={18} color={colors.primary} />
            <Text style={styles.wizardEntryText}>Ouvrir l’assistant guidé</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.subtleText} />
          </Pressable>
        ) : null}

        {taskRecord ? (
          <View style={styles.engagementCard}>
            <View style={styles.engagementHeader}>
              <View>
                <Text style={styles.engagementLabel}>Engagement</Text>
                <Text style={styles.engagementState}>
                  {taskRecord.engagementState === 'suspended'
                    ? 'Suspendu'
                    : taskRecord.engagementState === 'ended'
                      ? 'Arrêté'
                      : 'Actif'}
                </Text>
              </View>
              <Ionicons
                name={
                  taskRecord.engagementState === 'suspended'
                    ? 'pause-circle-outline'
                    : taskRecord.engagementState === 'ended'
                      ? 'stop-circle-outline'
                      : 'play-circle-outline'
                }
                size={24}
                color={colors.primary}
              />
            </View>
            <View style={styles.engagementActions}>
              {taskRecord.engagementState === 'suspended' ? (
                <Pressable
                  disabled={engagementBusy}
                  onPress={async () => {
                    if (!taskRecord) return;
                    setEngagementBusy(true);
                    try {
                      const nowDate = todayKey();
                      const suspensions = (taskRecord.suspensions ?? []).map((item, index) =>
                        index === (taskRecord.suspensions?.length ?? 0) - 1 && !item.endDate
                          ? { ...item, endDate: nowDate, endTime: new Date().toISOString() }
                          : item,
                      );
                      await updateTaskEngagement(taskRecord.id, {
                        engagementState: 'active',
                        suspensions,
                      });
                      setTaskRecord({ ...taskRecord, engagementState: 'active', suspensions });
                    } finally {
                      setEngagementBusy(false);
                    }
                  }}
                  style={styles.engagementButton}
                >
                  <Text style={styles.engagementButtonText}>Reprendre</Text>
                </Pressable>
              ) : (
                <Pressable
                  disabled={engagementBusy || taskRecord.engagementState === 'ended'}
                  onPress={async () => {
                    if (!taskRecord) return;
                    setEngagementBusy(true);
                    try {
                      const suspensions = [
                        ...(taskRecord.suspensions ?? []),
                        { startDate: todayKey(), startTime: new Date().toISOString(), reason: 'Suspension manuelle' },
                      ];
                      await updateTaskEngagement(taskRecord.id, {
                        engagementState: 'suspended',
                        suspensions,
                      });
                      setTaskRecord({ ...taskRecord, engagementState: 'suspended', suspensions });
                    } finally {
                      setEngagementBusy(false);
                    }
                  }}
                  style={styles.engagementButton}
                >
                  <Text style={styles.engagementButtonText}>Suspendre</Text>
                </Pressable>
              )}
              <Pressable
                disabled={engagementBusy || taskRecord.engagementState === 'ended'}
                onPress={async () => {
                  if (!taskRecord) return;
                  setEngagementBusy(true);
                  try {
                    await updateTaskEngagement(taskRecord.id, {
                      engagementState: 'ended',
                      status: 'completed',
                    });
                    setTaskRecord({ ...taskRecord, engagementState: 'ended', status: 'completed' });
                  } finally {
                    setEngagementBusy(false);
                  }
                }}
                style={[styles.engagementButton, styles.engagementDanger]}
              >
                <Text style={[styles.engagementButtonText, { color: activePalette.danger }]}>Arrêter</Text>
              </Pressable>
            </View>
            <Text style={styles.engagementHint}>
              Une Ling suspendue ou arrêtée n’apparaît plus dans Ma journée. L’historique est conservé.
            </Text>
          </View>
        ) : null}

        <View style={styles.accessCard}>
          <FormSectionTitle icon="people-outline">Accès</FormSectionTitle>
          <FormField
            label="Partager avec (emails)"
            placeholder="Ex: ami@mail.com, equipe@mail.com"
            value={form.sharedWithEmails}
            onChangeText={(value) => updateField('sharedWithEmails', value)}
          />
          <Text style={styles.helperText}>
            Les emails invalides sont ignorés. Le propriétaire peut modifier ce partage.
          </Text>
          <View style={styles.accessModeRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.accessModeTitle}>Autoriser l’écriture</Text>
              <Text style={styles.accessModeHint}>
                Les invités peuvent exécuter, modifier et envoyer des rapports.
              </Text>
            </View>
            <Switch
              value={(() => {
                try {
                  const modes = JSON.parse(form.sharedWithAccessModesData || '[]');
                  return Array.isArray(modes) && modes.some((mode) => mode === 'write');
                } catch {
                  return false;
                }
              })()}
              onValueChange={(value) => {
                const count = form.sharedWithEmails
                  .split(',')
                  .map((email) => email.trim())
                  .filter(Boolean).length;
                updateField(
                  'sharedWithAccessModesData',
                  JSON.stringify(Array.from({ length: count }, () => (value ? 'write' : 'read'))),
                );
              }}
              trackColor={{ false: activePalette.surfaceSecondary, true: activePalette.primaryContainer }}
              thumbColor={activePalette.primary}
            />
          </View>
        </View>

        </> : null}

        <View style={styles.appearanceCard}>
          <FormSectionTitle icon="color-palette-outline">Apparence de la carte</FormSectionTitle>
          <View
            style={[
              styles.appearancePreview,
              { backgroundColor: cardAppearance.mode === 'auto' ? activePalette.surface : cardAppearance.color || activePalette.primaryContainer },
            ]}
          >
            {cardAppearance.mode === 'illustrated' && cardAppearance.illustrationUri ? (
              <Image source={{ uri: cardAppearance.illustrationUri }} style={styles.appearancePreviewImage} resizeMode="cover" />
            ) : null}
            <View style={styles.appearancePreviewCopy}>
              <Text style={styles.appearancePreviewTitle} numberOfLines={1}>{form.title || 'Ma Ling'}</Text>
              <Text style={styles.appearancePreviewMeta}>{getTrackingTypeLabel(form.trackingType)}</Text>
            </View>
          </View>
          <View style={styles.chips}>
            {([
              ['auto', 'Auto'],
              ['solid', 'Couleur'],
              ['illustrated', 'Couleur + image'],
            ] as const).map(([mode, label]) => (
              <SelectableChip
                key={mode}
                label={label}
                icon={mode === 'auto' ? 'sparkles-outline' : mode === 'solid' ? 'color-fill-outline' : 'image-outline'}
                selected={cardAppearance.mode === mode}
                onPress={() => updateField('appearance', { ...cardAppearance, mode })}
              />
            ))}
          </View>
          {cardAppearance.mode !== 'auto' ? (
            <View style={styles.appearanceSwatches}>
              {[activePalette.surfaceSecondary, activePalette.primaryContainer, activePalette.dangerContainer, activePalette.surface].map((color) => (
                <Pressable
                  key={color}
                  accessibilityLabel={`Couleur ${color}`}
                  onPress={() => updateField('appearance', { ...cardAppearance, color })}
                  style={[
                    styles.appearanceSwatch,
                    { backgroundColor: color },
                    (cardAppearance.color ?? activePalette.primaryContainer) === color && styles.appearanceSwatchSelected,
                  ]}
                />
              ))}
            </View>
          ) : null}
          {cardAppearance.mode === 'illustrated' ? (
            <View style={styles.appearanceImageActions}>
              <Pressable
                disabled={appearanceUploading}
                onPress={async () => {
                  const result = await ImagePicker.launchImageLibraryAsync({
                    mediaTypes: ['images'],
                    allowsEditing: true,
                    quality: 0.7,
                  });
                  if (!result.canceled && result.assets[0]?.uri) {
                    setAppearanceUploading(true);
                    try {
                      if (!taskId) throw new Error('Ling introuvable.');
                      const remoteUrl = await uploadTaskAppearanceImage(
                        taskId,
                        result.assets[0].uri,
                      );
                      updateField('appearance', {
                        ...cardAppearance,
                        illustrationUri: remoteUrl,
                      });
                    } catch (uploadError) {
                      // Firebase Storage n'est pas encore provisionné sur ce projet.
                      // On conserve l'aperçu local au lieu de perdre le choix.
                      updateField('appearance', {
                        ...cardAppearance,
                        illustrationUri: result.assets[0].uri,
                      });
                      Alert.alert(
                        'Image conservée localement',
                        'Firebase Storage n’est pas disponible. L’image reste sur cet appareil pour le moment.',
                      );
                    } finally {
                      setAppearanceUploading(false);
                    }
                  }
                }}
                style={styles.appearanceImageButton}
              >
                {appearanceUploading ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <Ionicons name="image-outline" size={16} color={colors.primary} />
                )}
                <Text style={styles.appearanceImageText}>
                  {appearanceUploading
                    ? 'Envoi en cours…'
                    : cardAppearance.illustrationUri
                      ? 'Changer l’image'
                      : 'Choisir une image'}
                </Text>
              </Pressable>
              {cardAppearance.illustrationUri ? (
                <Pressable
                  onPress={() => updateField('appearance', { ...cardAppearance, illustrationUri: undefined })}
                  style={styles.appearanceImageButton}
                >
                  <Ionicons name="close-circle-outline" size={16} color={activePalette.danger} />
                  <Text style={[styles.appearanceImageText, { color: activePalette.danger }]}>Retirer</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
          <FormSectionTitle icon="sparkles-outline">Icône de la Ling</FormSectionTitle>
          <Text style={styles.helperText}>
            Cette icône sera utilisée dans Ma journée, Mes Ling et les cartes de groupe.
          </Text>
          <View style={styles.iconGrid}>
            {lingIconKeys.map((key) => {
              const icon = lingIcons[key];
              const selected = cardAppearance.icon === key;
              return (
                <Pressable
                  key={key}
                  onPress={() => updateField('appearance', { ...cardAppearance, icon: key as LingIconKey })}
                  style={[styles.iconChoice, selected && styles.iconChoiceActive]}
                >
                  <Ionicons name={icon.icon} size={17} color={icon.color} />
                  <Text style={styles.iconChoiceLabel} numberOfLines={1}>{icon.label}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={styles.helperText}>
            L’image reste derrière le texte, à droite. Aucune donnée métier n’est modifiée.
          </Text>
        </View>

        {taskId && !form.trackingType.includes('combination') ? (
          <Pressable
            onPress={() => router.push({ pathname: '/CombinationsScreen', params: { primaryTaskId: taskId } })}
            style={styles.combinationCreateCard}
          >
            <View style={styles.combinationCreateIcon}>
              <Ionicons name="layers-outline" size={18} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.combinationCreateTitle}>Créer une combinaison</Text>
              <Text style={styles.combinationCreateHint}>Cette Ling devient la Ling mère du regroupement.</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={colors.subtleText} />
          </Pressable>
        ) : null}

        </>:null}
        {!windowOptions?<View style={styles.panel}>
          <FormField label="Titre" placeholder="Ex: Appeler 5 prospects" value={form.title} onChangeText={(value) => updateField('title', value)} />
          <FormField label="Description" placeholder="Contexte, attendu, perimetre..." multiline value={form.description} onChangeText={(value) => updateField('description', value)} />

          <View style={styles.dateGrid}>
            <PickerField label="Date de debut" value={formatPickerDate(form.startDate)} onPress={() => openPicker('startDate')} />
            <PickerField
              label="Date de fin"
              value={formatPickerDate(form.endDate)}
              onPress={() => {
                if (!isOneTime) {
                  openPicker('endDate');
                }
              }}
              disabled={isOneTime}
            />
          </View>
          <FormField
            label="Heure de début"
            placeholder="00:00"
            value={form.startTime}
            onChangeText={(value) => updateField('startTime', value)}
          />
          <Text style={styles.helperText}>
            Par défaut 00:00 le jour du début. Sert de point zéro pour les durées et les rechutes.
          </Text>

          {!usesSimpleParameters && form.trackingType !== 'chronocompta' && form.trackingType !== 'rechute' ? (
            <>
              <FormField
                label={form.objectiveMode === 'avoid' ? 'Maximum autorisé' : 'Valeur cible'}
                placeholder="10"
                keyboardType="numeric"
                value={form.targetValue}
                onChangeText={(value) => updateField('targetValue', value)}
              />
              <View style={styles.groupBlock}>
                <FormSectionTitle icon="swap-horizontal-outline">Sens de l’objectif</FormSectionTitle>
                <View style={styles.chips}>
                  <SelectableChip
                    label="Atteindre la cible"
                    icon="trending-up-outline"
                    selected={form.objectiveMode !== 'avoid'}
                    onPress={() => updateField('objectiveMode', 'achieve')}
                  />
                  <SelectableChip
                    label="Ne pas dépasser"
                    icon="shield-checkmark-outline"
                    selected={form.objectiveMode === 'avoid'}
                    onPress={() => updateField('objectiveMode', 'avoid')}
                  />
                </View>
                <Text style={styles.helperText}>
                  {form.objectiveMode === 'avoid'
                    ? '0 = 100 % · maximum = 0 %. Exemple : rechute, erreurs.'
                    : 'La cible est la valeur à atteindre sur la durée.'}
                </Text>
              </View>
            </>
          ) : null}

          <Pressable onPress={() => setAdvancedOpen((current) => !current)} style={styles.advancedToggle}>
            <View style={styles.advancedIcon}>
              <Ionicons name={advancedOpen ? "options" : "options-outline"} size={18} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.advancedTitle}>Options avancées</Text>
              <Text style={styles.advancedHint}>Planning, rappels et fréquence</Text>
            </View>
            <Ionicons name={advancedOpen ? "chevron-up" : "chevron-down"} size={17} color={colors.subtleText} />
          </Pressable>

          {advancedOpen ? (
            <>
          <View style={styles.groupBlock}>
            <FormSectionTitle icon="alarm-outline">Heure d’exécution</FormSectionTitle>
            <FormField
              label="Heure"
              placeholder="08:00"
              value={form.executionTime}
              onChangeText={(value) => updateField('executionTime', value)}
            />
            <Text style={styles.helperText}>
              Heure à laquelle la Ling apparaît dans Ma journée et dans l’ordre des actions.
            </Text>
            {form.trackingType === 'execution' ? (
              <>
                <View style={styles.chips}>
                  <SelectableChip label="Heure précise désactivée" selected={!form.executionPreciseTimeEnabled} onPress={() => updateField('executionPreciseTimeEnabled', false)} />
                  <SelectableChip label="Heure précise activée" selected={Boolean(form.executionPreciseTimeEnabled)} onPress={() => updateField('executionPreciseTimeEnabled', true)} />
                </View>
                {form.executionPreciseTimeEnabled ? (
                  <FormField
                    label="Heures d’exécution"
                    placeholder="08:00, 18:00"
                    value={form.executionTimes}
                    onChangeText={(value) => updateField('executionTimes', value)}
                  />
                ) : null}
                <Text style={styles.helperText}>
                  Désactivée par défaut. Activez-la pour choisir une ou plusieurs heures d’exécution par jour.
                </Text>
              </>
            ) : null}
          </View>

          <View style={styles.groupBlock}>
            <FormSectionTitle icon="time-outline">Plages horaires</FormSectionTitle>
            <Text style={styles.helperText}>
              Le rythme du jour ne compte que le temps dans ces plages. Exemple : 15:00 → 24:00.
            </Text>
            {form.scheduleWindows.map((window) => (
              <View key={window.id} style={styles.windowRow}>
                <TextInput
                  value={window.startTime}
                  onChangeText={(value) =>
                    updateField(
                      'scheduleWindows',
                      form.scheduleWindows.map((item) =>
                        item.id === window.id ? { ...item, startTime: value } : item,
                      ),
                    )
                  }
                  placeholder="15:00"
                  placeholderTextColor={colors.subtleText}
                  style={styles.windowInput}
                />
                <Text style={styles.windowArrow}>→</Text>
                <TextInput
                  value={window.endTime}
                  onChangeText={(value) =>
                    updateField(
                      'scheduleWindows',
                      form.scheduleWindows.map((item) =>
                        item.id === window.id ? { ...item, endTime: value } : item,
                      ),
                    )
                  }
                  placeholder="24:00"
                  placeholderTextColor={colors.subtleText}
                  style={styles.windowInput}
                />
                <Pressable
                  accessibilityLabel="Supprimer la plage"
                  onPress={() =>
                    updateField(
                      'scheduleWindows',
                      form.scheduleWindows.filter((item) => item.id !== window.id),
                    )
                  }
                  style={styles.windowDelete}
                >
                  <Ionicons name="close" size={16} color={colors.subtleText} />
                </Pressable>
              </View>
            ))}
            <Pressable
              onPress={() =>
                updateField('scheduleWindows', [
                  ...form.scheduleWindows,
                  { id: `window-${Date.now()}`, startTime: '15:00', endTime: '18:00' },
                ])
              }
              style={styles.windowAdd}
            >
              <Ionicons name="add" size={16} color={colors.primary} />
              <Text style={styles.windowAddText}>Ajouter une plage</Text>
            </Pressable>
          </View>

          <View style={styles.groupBlock}>
            <FormSectionTitle icon="notifications-outline">Rappel</FormSectionTitle>
            <Text style={styles.helperText}>Choisissez une heure principale pour le rappel quotidien.</Text>
            {Platform.OS === 'web' ? (
              <FormField
                label="Heure"
                placeholder="08:00"
                value={webReminderTime}
                onChangeText={(value) => {
                  setWebReminderTime(value);
                  updateField('reminders', value);
                }}
              />
            ) : (
              <PickerField label="Heure du rappel" value={formatTimeLabel(form.reminders || '08:00')} onPress={() => openPicker('reminderTime')} />
            )}
          </View>

          <FormField label="Sous-objectifs" placeholder="Preparer, executer, verifier" value={form.subGoals} onChangeText={(value) => updateField('subGoals', value)} />


          <FormField label="Notes de reporting" placeholder="Consolider le vendredi" value={form.reportingNotes} onChangeText={(value) => updateField('reportingNotes', value)} />

          <View style={styles.groupBlock}>
            <FormSectionTitle icon="people-outline">Qui doit exécuter cette Ling ?</FormSectionTitle>
            <Text style={styles.helperText}>
              Choisissez « Moi » pour une Ling personnelle, ou « Groupe » pour superviser plusieurs personnes avec un lien d'invitation.
            </Text>
            <View style={styles.chips}>
              <SelectableChip
                label="Moi"
                selected={workMode === 'self'}
                onPress={() => setWorkMode('self')}
              />
              <SelectableChip
                label="Groupe"
                selected={workMode === 'group'}
                onPress={() => setWorkMode('group')}
              />
            </View>

            {workMode === 'group' ? (
              (() => {
                const linkedGroup = groups.find(
                  (group) => group.id === form.groupId || group.sharedTaskId === taskId,
                );
                if (!linkedGroup) {
                  return (
                    <View style={styles.groupLinkBox}>
                      <Text style={styles.helperText}>
                        Aucun groupe n'est encore lié. Créez le groupe de cette Ling, puis partagez son lien.
                      </Text>
                      <Pressable
                        disabled={groupBusy || !taskId}
                        onPress={async () => {
                          if (!taskId) {
                            Alert.alert('Enregistrez la Ling', 'Enregistrez d’abord la Ling, puis créez le groupe.');
                            return;
                          }
                          setGroupBusy(true);
                          try {
                            const created = await saveGroup({
                              name: `${form.title || 'Ling'} · Groupe`,
                              description: form.description || 'Groupe de suivi de cette Ling.',
                              mode: 'shared_ling',
                              startDate: form.startDate,
                              endDate: form.endDate,
                              sharedTaskId: taskId,
                            });
                            setForm((current) => ({ ...current, groupId: created.id }));
                          } catch (error) {
                            Alert.alert('Création impossible', error instanceof Error ? error.message : 'Réessayez.');
                          } finally {
                            setGroupBusy(false);
                          }
                        }}
                        style={[styles.workButton, (groupBusy || !taskId) && { opacity: 0.5 }]}
                      >
                        <Ionicons name="people-outline" size={16} color={activePalette.primaryText} />
                        <Text style={styles.workButtonText}>
                          {groupBusy ? 'Création…' : 'Créer le groupe de cette Ling'}
                        </Text>
                      </Pressable>
                    </View>
                  );
                }
                return (
                  <View style={styles.groupLinkBox}>
                    <Text style={styles.groupLinkedTitle}>{linkedGroup.name}</Text>
                    <Text style={styles.helperText}>
                      {linkedGroup.membersCount} membre(s) · invitation et suivi du groupe.
                    </Text>
                    <Pressable
                      disabled={groupBusy}
                      onPress={async () => {
                        setGroupBusy(true);
                        try {
                          if (taskId) {
                            await updateGroup(linkedGroup.id, { sharedTaskId: taskId });
                          }
                          const token = await createGroupInviteLink(linkedGroup.id, 'member');
                          const link = `${typeof window !== 'undefined' ? window.location.origin : ''}/GroupInviteScreen?token=${token}`;
                          setGroupLink(link);
                        } catch (error) {
                          Alert.alert('Lien impossible', error instanceof Error ? error.message : 'Réessayez.');
                        } finally {
                          setGroupBusy(false);
                        }
                      }}
                      style={styles.workButton}
                    >
                      <Ionicons name="link-outline" size={16} color={activePalette.primaryText} />
                      <Text style={styles.workButtonText}>Créer un lien d'invitation</Text>
                    </Pressable>
                    {groupLink ? (
                      <Pressable
                        onPress={async () => {
                          try {
                            if (typeof navigator !== 'undefined' && navigator.clipboard) {
                              await navigator.clipboard.writeText(groupLink);
                            }
                            Alert.alert('Lien copié', groupLink);
                          } catch {
                            Alert.alert('Lien d’invitation', groupLink);
                          }
                        }}
                        style={styles.groupLinkBox}
                      >
                        <Text style={styles.groupLinkText} numberOfLines={2}>{groupLink}</Text>
                        <Text style={styles.groupLinkCopy}>Copier</Text>
                      </Pressable>
                    ) : null}
                    <Pressable
                      onPress={() => router.push({ pathname: '/GroupDetailScreen', params: { groupId: linkedGroup.id } })}
                      style={styles.workButtonSecondary}
                    >
                      <Text style={styles.workButtonSecondaryText}>Ouvrir la fenêtre du groupe</Text>
                    </Pressable>
                  </View>
                );
              })()
            ) : null}
            {groupsError ? <ErrorState title="Groupes indisponibles" description={groupsError} /> : null}
          </View>

          {availableParentTasks.length > 0 ? (
            <View style={styles.groupBlock}>
              <FormSectionTitle icon="git-branch-outline">Ling parente</FormSectionTitle>
              <Text style={styles.helperText}>Associez cette Ling a une Ling principale pour creer une sous-Ling.</Text>
              <View style={styles.chips}>
                <SelectableChip
                  label="Aucune"
                  selected={!form.parentTaskId}
                  onPress={() => updateField('parentTaskId', '')}
                />
                {availableParentTasks.map((task) => {
                  const selected = form.parentTaskId === task.id;
                  return (
                    <SelectableChip
                      key={task.id}
                      label={task.title}
                      selected={selected}
                      onPress={() => updateField('parentTaskId', task.id)}
                    />
                  );
                })}
              </View>
            </View>
          ) : null}


            </>
          ) : null}
        </View>:null}
        <View style={styles.panel}>
          <FormSectionTitle icon="options-outline">{windowOptions?'Paramètres de la fenêtre':'Type de suivi'}</FormSectionTitle>
          {form.trackingType==='counter'?<>
            <FormField label="Valeur initiale du compteur" value={form.counterInitialValue} keyboardType="numeric"
              onChangeText={(value)=>updateField('counterInitialValue',value)} />
            <FormField label="Pas du compteur" value={form.counterStep} keyboardType="numeric"
              onChangeText={(value)=>updateField('counterStep',value)} />
            <FormField label="Unité du compteur" value={form.valueUnit} onChangeText={(value)=>updateField('valueUnit',value)} />
            <View style={styles.chips}>
              <SelectableChip label="Croissant" selected={form.counterDirection!=='down'} onPress={()=>updateField('counterDirection','up')} />
              <SelectableChip label="Décroissant" selected={form.counterDirection==='down'} onPress={()=>updateField('counterDirection','down')} />
            </View>
          </>:null}
          {form.trackingType === 'simple' ? (
            <View style={styles.chips}>
              <SelectableChip label="Bornes numériques" selected={form.intervalMode !== 'time'} onPress={() => updateField('intervalMode', 'numeric')} />
              <SelectableChip label="Début / fin horaire" selected={form.intervalMode === 'time'} onPress={() => updateField('intervalMode', 'time')} />
            </View>
          ) : null}
          {form.trackingType === 'simple' && form.intervalMode !== 'time' ? <View style={styles.groupBlock}>
            <FormField label="Unité de l’intervalle" value={form.valueUnit} onChangeText={(value)=>updateField('valueUnit',value)} />
          </View>:null}
          {form.trackingType === 'evolution' ? (
            <View style={styles.chips}>
              <SelectableChip label="Par étapes" selected={form.evolutionMode !== 'measurement'} onPress={() => updateField('evolutionMode', 'steps')} />
              <SelectableChip label="Mesure successive" selected={form.evolutionMode === 'measurement'} onPress={() => updateField('evolutionMode', 'measurement')} />
            </View>
          ) : null}
          {!windowOptions?<FocusGrid items={trackingTypes.filter((type) => type !== 'evolution' || form.trackingType === 'evolution')} itemKey={(type) => type} label="Pages des types de suivi"
            renderItem={(type) => <FocusButton label={getTrackingTypeLabel(type)} primary={form.trackingType === type}
              onPress={() => updateField('trackingType', type as TrackingType)} />}
          />:null}         <Text style={styles.helperText}>{getTrackingTypeDescription(form.trackingType)}</Text>
          {form.trackingType === 'evolution' && form.evolutionMode !== 'measurement' ? (
            <View style={styles.groupBlock}>
              <FormSectionTitle icon="git-branch-outline">Stepper actif</FormSectionTitle>
              <FormField
                label="Stepper"
                value={form.evolutionStepperName || 'defaut'}
                onChangeText={() => {}}
                editable={false}
              />
              <FormField
                label="Ajouter un stepper"
                placeholder="Nom du stepper"
                value={newEvolutionStepperName}
                onChangeText={setNewEvolutionStepperName}
              />
              <Pressable style={styles.evolutionStepAddButton} onPress={handleAddEvolutionStepper}>
                <Text style={styles.evolutionStepAddButtonText}>Ajouter un stepper</Text>
              </Pressable>
              <FormSectionTitle icon="albums-outline">Steppers créés</FormSectionTitle>
              <View style={styles.evolutionStepperList}>
                {evolutionStepperNames.map((stepperName) => {
                  const selected = (form.evolutionStepperName || 'defaut') === stepperName;
                  return (
                    <View key={`quick-${stepperName}`} style={styles.evolutionStepperRow}>
                      <Pressable
                        onPress={() => handleSelectEvolutionStepper(stepperName)}
                        style={[styles.evolutionStepperChip, selected && styles.evolutionStepperChipSelected]}>
                        <Text style={[styles.evolutionStepperChipText, selected && styles.evolutionStepperChipTextSelected]}>
                          {stepperName}
                        </Text>
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            </View>
          ) : null}

          {form.trackingType === 'valeur_simple' || (form.trackingType === 'evolution' && form.evolutionMode === 'measurement') ? (
            <View style={styles.groupBlock}>
              <FormField label="Valeur initiale" keyboardType="numeric" value={form.simpleStartValue}
                onChangeText={(value)=>updateField('simpleStartValue',value)} />
              <FormSectionTitle icon="calculator-outline">Mode de saisie</FormSectionTitle>
              <View style={styles.chips}>
                <SelectableChip
                  label="Valeur réalisée"
                  icon="add-circle-outline"
                  selected={form.valueEntryMode === 'realized'}
                  onPress={() => updateField('valueEntryMode', 'realized')}
                />
                <SelectableChip
                  label="Valeur cumulée / actuelle"
                  icon="swap-vertical-outline"
                  selected={form.valueEntryMode === 'cumulative_difference'}
                  onPress={() => updateField('valueEntryMode', 'cumulative_difference')}
                />
                <SelectableChip
                  label="Valeur cumulée / totale"
                  icon="trending-up-outline"
                  selected={form.valueEntryMode === 'cumulative_total'}
                  onPress={() => updateField('valueEntryMode', 'cumulative_total')}
                />
              </View>
              <Text style={styles.helperText}>
                {form.valueEntryMode === 'realized'
                  ? 'Vous saisissez la valeur réalisée. Ling calcule le cumul.'
                  : form.valueEntryMode === 'cumulative_total'
                    ? 'Vous saisissez la valeur actuelle. Ling suit la valeur totale.'
                    : 'Vous saisissez la valeur actuelle. Ling calcule la différence avec la précédente.'}
              </Text>
              <FormField
                label="Unité"
                placeholder="unités, km, kg, €…"
                value={form.valueUnit}
                onChangeText={(value) => updateField('valueUnit', value)}
              />
              <FormSectionTitle icon="swap-horizontal-outline">Sens de la valeur</FormSectionTitle>
              <View style={styles.chips}>
                <SelectableChip
                  label="Plus haut = mieux"
                  icon="arrow-up-outline"
                  selected={form.valueDirection !== 'negative'}
                  onPress={() => updateField('valueDirection', 'positive')}
                />
                <SelectableChip
                  label="Plus bas = mieux"
                  icon="arrow-down-outline"
                  selected={form.valueDirection === 'negative'}
                  onPress={() => updateField('valueDirection', 'negative')}
                />
              </View>
              <View style={styles.dateGrid}>
                <FormField
                  label="Seuil minimum"
                  placeholder="0"
                  keyboardType="numeric"
                  value={form.valueMin}
                  onChangeText={(value) => updateField('valueMin', value)}
                />
                <FormField
                  label="Seuil maximum"
                  placeholder="0"
                  keyboardType="numeric"
                  value={form.valueMax}
                  onChangeText={(value) => updateField('valueMax', value)}
                />
              </View>
            </View>
          ) : null}

          {form.trackingType === 'rechute' ? (
            <View style={styles.groupBlock}>
              <FormSectionTitle icon="refresh-circle-outline">Paramètres de rechute</FormSectionTitle>
              <Text style={styles.helperText}>
                Aucun objectif numérique. La Ling suit le temps sans rechute et se met à jour avec « Faire le point ».
              </Text>
              <Text style={styles.helperText}>
                Chaque jour sans rechute vaut 1/1. Le jour d’une rechute vaut 0/1.
              </Text>
            </View>
          ) : null}

          {usesSimpleParameters ? (
            <View style={styles.groupBlock}>
              <Text style={styles.blockTitle}>
                {form.trackingType === 'list_calculated' ? 'Paramètres de la liste' : 'Paramètres de l’objectif'}
              </Text>
              <FormField
                label="Valeur de depart"
                placeholder="0"
                keyboardType="numeric"
                value={form.simpleStartValue}
                onChangeText={(value) => updateField('simpleStartValue', value)}
              />
              <Text style={styles.helperText}>
                {`Occurrences prevues : ${countPlannedOccurrences(form.startDate, form.endDate, form.reportingFrequency)}`}
              </Text>
              <FormField
                label="Objectif"
                placeholder="10"
                keyboardType="numeric"
                value={form.targetValue}
                onChangeText={(value) => {
                  setSimpleDriver('target');
                  updateField('targetValue', value);
                }}
              />
              <FormField
                label="Valeur cible par occurrence"
                placeholder="1"
                keyboardType="numeric"
                value={form.pointageTarget}
                onChangeText={(value) => {
                  setSimpleDriver('occurrence');
                  updateField('pointageTarget', value);
                }}
              />
              <Text style={styles.helperText}>
                {form.trackingType === 'list_calculated'
                  ? 'La somme de la liste sera interpretee comme un nombre brut.'
                  : 'La valeur saisie sera interpretee comme un nombre brut.'}
              </Text>
            </View>
          ) : null}

          {form.trackingType === 'counting_list' ? (
            <View style={styles.groupBlock}>
              <FormSectionTitle icon="list-outline">Liste comptage</FormSectionTitle>
              <FormField
                label="Objectif (nombre de lignes)"
                placeholder="30"
                keyboardType="numeric"
                value={form.targetValue}
                onChangeText={(value) => updateField('targetValue', value)}
              />
              <FormField
                label="Unité"
                placeholder="lignes"
                value={form.valueUnit}
                onChangeText={(value) => updateField('valueUnit', value)}
              />
              <Text style={styles.helperText}>
                La valeur suivie correspond au nombre de lignes ajoutées.
              </Text>
              <CountingColumnsEditor
                columnsData={form.countingColumnsData}
                primary={form.countingPrimary}
                secondary={form.countingSecondary}
                onChange={({ columnsData, primary, secondary }) => {
                  updateField('countingColumnsData', columnsData);
                  updateField('countingPrimary', primary);
                  updateField('countingSecondary', secondary);
                }}
              />
            </View>
          ) : null}

          {form.trackingType === 'list_calculated' ? (
            <View style={styles.groupBlock}>
              <FormSectionTitle icon="list-outline">Type de liste</FormSectionTitle>
              <View style={styles.chips}>
                {listTypes.map((type) => {
                  const selected = form.listType === type;
                  return (
                    <SelectableChip
                      key={type}
                      label={getListTypeLabel(type)}
                      selected={selected}
                      onPress={() => {updateField('listType', type as ListType);updateField('listeOrganisation',type==='multiple'?'multiple':'unique');}}
                    />
                  );
                })}
              </View>
              <FormSectionTitle icon="flag-outline">Référence de la liste</FormSectionTitle>
              <View style={styles.chips}>
                {([
                  ['aucune', 'Aucune'],
                  ['objectif', 'Objectif'],
                  ['budget', 'Budget'],
                ] as const).map(([value, label]) => (
                  <SelectableChip
                    key={value}
                    label={label}
                    selected={(form.listeReference ?? 'aucune') === value}
                    onPress={() => updateField('listeReference', value)}
                  />
                ))}
              </View>
              {(form.listeReference??'aucune')!=='aucune'?<FormField label="Montant de référence" value={form.targetValue}
                onChangeText={(value)=>updateField('targetValue',value)} keyboardType="numeric" />:null}
              <SelectableChip label="Groupes autorisés" selected={form.listeGroupesAutorises!==false}
                onPress={()=>updateField('listeGroupesAutorises',form.listeGroupesAutorises===false)} />
              <FormField
                label="Devise"
                placeholder="FCFA"
                value={form.listeDevise ?? 'FCFA'}
                onChangeText={(value) => updateField('listeDevise', value)}
              />
              <Pressable
                onPress={() => router.push({ pathname: '/ListBudgetRevisionsScreen', params: { taskId: form.id ?? taskId ?? '' } })}
                style={styles.wizardEntry}
              >
                <Ionicons name="trending-up-outline" size={17} color={colors.primary} />
                <Text style={styles.wizardEntryText}>Révisions du budget</Text>
                <Ionicons name="chevron-forward" size={15} color={colors.subtleText} />
              </Pressable>
            </View>
          ) : null}

          {form.trackingType === 'chronocompta' ? (
            <View style={styles.groupBlock}>
              <FormSectionTitle icon="stopwatch-outline">Paramètres de chronocompta</FormSectionTitle>
              <FormField
                label="Valeur de depart (heures)"
                placeholder="0"
                keyboardType="numeric"
                value={form.chronocomptaStartHours}
                onChangeText={(value) => updateField('chronocomptaStartHours', value)}
              />
              <FormField
                label="Objectif (heures)"
                placeholder="1"
                keyboardType="numeric"
                value={form.targetValue}
                onChangeText={(value) => updateField('targetValue', value)}
              />
              <FormField
                label="Intervalle (minutes)"
                placeholder="12"
                keyboardType="numeric"
                value={form.chronocomptaMinutes}
                onChangeText={(value) => updateField('chronocomptaMinutes', value)}
              />
              <View style={styles.chips}>
                {chronocomptaTargetModes.map((mode) => {
                  const selected = form.chronocomptaTargetMode === mode;
                  return (
                    <SelectableChip
                      key={mode}
                      label={mode === 'auto' ? 'Automatique' : 'Manuelle'}
                      selected={selected}
                      onPress={() => updateField('chronocomptaTargetMode', mode as ChronocomptaTargetMode)}
                    />
                  );
                })}
              </View>
              <FormField
                label="Valeur cible"
                placeholder="0"
                keyboardType="numeric"
                value={form.pointageTarget}
                onChangeText={(value) => updateField('pointageTarget', value)}
                editable={form.chronocomptaTargetMode === 'manual'}
              />
              <Text style={styles.helperText}>
                {form.chronocomptaTargetMode === 'auto'
                  ? 'La cible est calculee automatiquement a partir de l objectif restant et de l intervalle.'
                  : 'Vous pouvez definir manuellement la cible a atteindre.'}
              </Text>
            </View>
          ) : null}

          {form.trackingType === 'pointage_calculation' ? (
            <View style={styles.groupBlock}>
              <FormSectionTitle icon="checkmark-done-outline">Points valorisés</FormSectionTitle>
              <Text style={styles.helperText}>
                Ajoutez les points a cocher avec la valeur associee.
              </Text>
              <View style={styles.pointageCalculationListCard}>
                {pointageCalculationItemsDraft.length ? (
                  pointageCalculationItemsDraft.map((item, index) => (
                    <View key={item.id} style={styles.pointageCalculationItemRow}>
                      <FormField
                        label={`Point ${index + 1}`}
                        placeholder="Ex: Lecture"
                        value={item.label}
                        onChangeText={(value) => handleUpdatePointageCalculationItem(item.id, 'label', value)}
                        containerStyle={styles.pointageCalculationField}
                      />
                      <FormField
                        label="Valeur"
                        placeholder="1"
                        keyboardType="numeric"
                        value={item.value}
                        onChangeText={(value) => handleUpdatePointageCalculationItem(item.id, 'value', value)}
                        containerStyle={styles.pointageCalculationValueField}
                      />
                      <Pressable
                        accessibilityLabel={`Supprimer le point ${index + 1}`}
                        onPress={() => handleRemovePointageCalculationItem(item.id)}
                        style={styles.pointageCalculationDeleteButton}>
                        <Text style={styles.pointageCalculationDeleteText}>x</Text>
                      </Pressable>
                    </View>
                  ))
                ) : (
                  <Text style={styles.helperText}>Aucun point ajoute pour le moment.</Text>
                )}

                <Pressable
                  accessibilityLabel="Ajouter un point valorise"
                  onPress={handleAddPointageCalculationItem}
                  style={styles.pointageCalculationFloatingAddButton}>
                  <Text style={styles.pointageCalculationFloatingAddButtonText}>+</Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          {form.trackingType === 'pointage_calculation' ? (
            <View style={styles.groupBlock}>
              <FormSectionTitle icon="list-outline">Organisation du pointage calculé</FormSectionTitle>
              <View style={styles.chips}>
                <SelectableChip label="Liste unique" selected={form.pointageFollowMode!=='occurrence'} onPress={()=>updateField('pointageFollowMode','single')} />
                <SelectableChip label="Fiche par occurrence" selected={form.pointageFollowMode==='occurrence'} onPress={()=>updateField('pointageFollowMode','occurrence')} />
              </View>
              <SelectableChip label="Réalisation partielle autorisée" selected={form.pointageAllowPartial!==false}
                onPress={()=>updateField('pointageAllowPartial',form.pointageAllowPartial===false)} />
              <FormField label="Unité des points" value={form.valueUnit} onChangeText={(value)=>updateField('valueUnit',value)} placeholder="points" />
            <FormField
              label="Valeur cible du total coche"
              placeholder="10"
              keyboardType="numeric"
              value={form.pointageTarget}
              onChangeText={(value) => updateField('pointageTarget', value)}
            />
            </View>
          ) : null}

          {form.trackingType === 'evolution' && form.evolutionMode !== 'measurement' ? (
            <View style={styles.groupBlock}>
              <FormSectionTitle icon="git-branch-outline">Stepper</FormSectionTitle>
              <FormField
                label="Stepper actif"
                value={form.evolutionStepperName || 'defaut'}
                onChangeText={() => {}}
                editable={false}
              />
              <FormField
                label="Ajouter un stepper"
                placeholder="Nom du stepper"
                value={newEvolutionStepperName}
                onChangeText={setNewEvolutionStepperName}
              />
              <Pressable style={styles.evolutionStepAddButton} onPress={handleAddEvolutionStepper}>
                <Text style={styles.evolutionStepAddButtonText}>Ajouter un stepper</Text>
              </Pressable>

              <Text style={styles.blockTitle}>Steppers créés</Text>
              <View style={styles.evolutionStepperList}>
                {evolutionStepperNames.map((stepperName) => {
                  const selected = (form.evolutionStepperName || 'defaut') === stepperName;
                  return (
                    <View key={stepperName} style={styles.evolutionStepperRow}>
                      <Pressable
                        onPress={() => handleSelectEvolutionStepper(stepperName)}
                        style={[
                          styles.evolutionStepperChip,
                          selected && styles.evolutionStepperChipSelected,
                        ]}>
                        <Text
                          style={[
                            styles.evolutionStepperChipText,
                            selected && styles.evolutionStepperChipTextSelected,
                          ]}>
                          {stepperName}
                        </Text>
                      </Pressable>
                      <Pressable
                        accessibilityLabel={`Supprimer le stepper ${stepperName}`}
                        onPress={() => handleDeleteEvolutionStepper(stepperName)}
                        style={styles.evolutionStepperDeleteButton}>
                        <Text style={styles.evolutionStepperDeleteText}>×</Text>
                      </Pressable>
                    </View>
                  );
                })}
              </View>
              <FormField
                label="Modifier le stepper selectionne"
                placeholder="Nouveau nom du stepper"
                value={selectedEvolutionStepperDraftName}
                onChangeText={setSelectedEvolutionStepperDraftName}
              />
              <Pressable style={styles.evolutionStepperRenameButton} onPress={handleRenameSelectedStepper}>
                <Text style={styles.evolutionStepperRenameButtonText}>Renommer le stepper</Text>
              </Pressable>

              <FormSectionTitle icon="trending-up-outline">Étapes d’évolution</FormSectionTitle>
              <Text style={styles.helperText}>
                Chaque stepper est en pourcentage, et le total est toujours 100%.
              </Text>
              <View style={styles.evolutionStepList}>
                {evolutionStepItems.map((step, index) => (
                  <View key={`${step.label}-${index}`} style={styles.evolutionStepRow}>
                    <Text style={styles.evolutionStepLabel}>{step.label}</Text>
                    <View style={styles.evolutionStepRight}>
                      <View style={styles.evolutionStepValueBadge}>
                        <Text style={styles.evolutionStepValueText}>{formatCompactNumber(step.value)}%</Text>
                      </View>
                      <Pressable
                        accessibilityLabel={`Supprimer le step ${step.label}`}
                        onPress={() => handleRemoveEvolutionStep(index)}
                        style={styles.evolutionStepDeleteButton}>
                        <Text style={styles.evolutionStepDeleteText}>×</Text>
                      </Pressable>
                    </View>
                  </View>
                ))}
              </View>
              <FormField
                label="Nom du stepper"
                placeholder="Ex: Verification"
                value={newEvolutionStepName}
                onChangeText={setNewEvolutionStepName}
              />
              <Pressable style={styles.evolutionStepAddButton} onPress={handleAddEvolutionStep}>
                <Text style={styles.evolutionStepAddButtonText}>Ajouter une etape</Text>
              </Pressable>
            </View>
          ) : null}

          {!windowOptions?<View style={styles.switchRow}>
            <View style={styles.switchText}>
              <FormSectionTitle icon="toggle-outline">Activer immédiatement</FormSectionTitle>
              <Text style={styles.switchHint}>Passe le statut en cours des l enregistrement.</Text>
            </View>
            <Switch
              value={form.status === 'in_progress'}
              onValueChange={(value) => updateField('status', value ? 'in_progress' : 'planned')}
              trackColor={{ false: '#D5DCE6', true: '#9AB7FF' }}
              thumbColor="#FFFFFF"
            />
          </View>:null}
        </View>

        </> : null}

        {pickerMode && Platform.OS !== 'web' ? (
          <DateTimePicker
            mode={pickerMode === 'reminderTime' ? 'time' : 'date'}
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            value={pickerValue}
            onChange={handleDateTimeChange}
          />
        ) : null}



        {!windowOptions && taskId && (form.trackingType !== "pointage" || pointageMore) ? (
          <Pressable
            disabled={deleting}
            onPress={() => {
              Alert.alert(
                'Supprimer cette Ling ?',
                'La Ling et toutes ses exécutions seront supprimées. Cette action est définitive.',
                [
                  { text: 'Annuler', style: 'cancel' },
                  {
                    text: 'Supprimer',
                    style: 'destructive',
                    onPress: async () => {
                      setDeleting(true);
                      try {
                        await deleteTask(taskId);
                        router.replace('/(tabs)/mesling' as never);
                      } catch (deleteError) {
                        Alert.alert(
                          'Suppression impossible',
                          deleteError instanceof Error ? deleteError.message : 'Réessayez.',
                        );
                      } finally {
                        setDeleting(false);
                      }
                    },
                  },
                ],
              );
            }}
            style={styles.deleteLingButton}
          >
            <Ionicons name="trash-outline" size={17} color={activePalette.danger} />
            <Text style={styles.deleteLingText}>
              {deleting ? 'Suppression…' : 'Supprimer la Ling'}
            </Text>
          </Pressable>
        ) : null}
      </ScrollView>
        <View style={[styles.actions, { paddingBottom: spacing.xs }]}>
          <SecondaryButton title="Annuler" onPress={() => router.back()} />
          <PrimaryButton title={loading ? 'Enregistrement…' : 'Enregistrer'} onPress={handleSave} disabled={loading} />
        </View>
    </ScreenContainer>
  );
}

function PickerField({
  label,
  value,
  onPress,
  disabled = false,
}: {
  label: string;
  value: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable onPress={disabled ? undefined : onPress} style={[styles.pickerField, disabled && styles.pickerFieldDisabled]}>
      <Text style={[styles.pickerLabel, disabled && styles.pickerTextDisabled]}>{label}</Text>
      <Text style={[styles.pickerValue, disabled && styles.pickerTextDisabled]}>{value}</Text>
    </Pressable>
  );
}

function FormSectionTitle({
  icon,
  children,
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
  children: string;
}) {
  return (
    <View style={styles.blockTitleRow}>
      <Ionicons name={icon} size={16} color={colors.primary} />
      <Text style={styles.blockTitle}>{children}</Text>
    </View>
  );
}

function SelectableChip({
  label,
  icon,
  selected,
  onPress,
}: {
  label: string;
  icon?: ComponentProps<typeof Ionicons>['name'];
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.chip, selected && styles.chipSelected]}
    >
      {icon ? (
        <Ionicons
          name={icon}
          size={15}
          color={selected ? '#FFFFFF' : colors.text}
        />
      ) : null}
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
        {label}
      </Text>
    </Pressable>
  );
}

function formatCompactNumber(value: number) {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/\.?0+$/, '');
}

function parsePointageCalculationItems(rawValue: string): PointageCalculationItemDraft[] {
  const items = splitCsv(rawValue).map((item) => {
    const parsed = parseCashierPurchase(item);
    const [labelPart, valuePart] = item.split(/[:=]/, 2).map((part) => part.trim());
    const numericValue = parsed?.total ?? Number((valuePart || '').replace(',', '.'));
    return {
      id: createId('point-item'),
      label: parsed?.product || labelPart || item.trim(),
      value: Number.isFinite(numericValue) ? formatCompactNumber(numericValue) : '1',
      raw: item,
    };
  });

  return items;
}

function serializePointageCalculationItems(items: PointageCalculationItemDraft[]) {
  return items
    .map((item) => {
      if (item.raw) return item.raw;
      const label = item.label.trim();
      if (!label) return null;
      const numericValue = Number(item.value.replace(',', '.'));
      const safeValue = Number.isFinite(numericValue) ? numericValue : 1;
      return `${label}: ${formatCompactNumber(safeValue)}`;
    })
    .filter((item): item is string => Boolean(item))
    .join(', ');
}

const styles = StyleSheet.create({
  engagementCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 16,
    borderWidth: 1,
    gap: 10,
    padding: 14,
  },
  engagementHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  engagementLabel: { color: colors.subtleText, fontSize: 11 },
  engagementState: { color: colors.text, fontSize: 16, fontWeight: "800", marginTop: 2 },
  engagementActions: { flexDirection: "row", gap: 8 },
  engagementButton: {
    alignItems: "center",
    borderColor: colors.border,
    borderRadius: 10,
    borderWidth: 1,
    flex: 1,
    height: 38,
    justifyContent: "center",
  },
  engagementButtonText: { color: colors.text, fontSize: 12, fontWeight: "700" },
  engagementDanger: { borderColor: activePalette.danger },
  engagementHint: { color: colors.subtleText, fontSize: 10.5, lineHeight: 15 },
  content: { gap: spacing.lg, paddingBottom: spacing.xxl },
  panel: { backgroundColor: colors.surface, borderRadius: radii.lg, gap: spacing.md, padding: spacing.lg, ...shadow.card },
  blockTitleRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 7,
  },
  blockTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
  helperText: { color: colors.subtleText, fontSize: 14, lineHeight: 20 },
  typePagerWrap: { marginTop: 2, overflow: 'hidden' },
  typePagerContent: { gap: 0 },
  typePagerPage: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingBottom: 2 },
  typePickerCard: { alignItems: 'center', backgroundColor: activePalette.surfaceSecondary, borderColor: activePalette.border, borderRadius: 10, borderWidth: 1, flexDirection: 'row', gap: 6, height: 46, paddingHorizontal: 7, width: '48.9%' },
  typePickerCardSelected: { backgroundColor: activePalette.primaryContainer, borderColor: activePalette.primary },
  typePickerIcon: { alignItems: 'center', backgroundColor: activePalette.primaryContainer, borderRadius: 8, height: 27, justifyContent: 'center', width: 27 },
  typePickerIconSelected: { backgroundColor: activePalette.primary },
  typePickerLabel: { color: activePalette.textSecondary, flex: 1, fontSize: 8.5, fontWeight: '700', lineHeight: 11 },
  typePickerLabelSelected: { color: activePalette.text, fontWeight: '900' },
  typePagerDots: { flexDirection: 'row', gap: 4, justifyContent: 'center', paddingTop: 3 },
  typePagerDot: { backgroundColor: activePalette.border, borderRadius: 99, height: 4, width: 14 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    alignItems: 'center',
    backgroundColor: colors.muted,
    flexDirection: 'row',
    gap: 6,
    borderColor: colors.border,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 44,
    overflow: 'hidden',
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
  },
  chipSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { color: colors.text, fontSize: 14, fontWeight: '700' },
  chipTextSelected: { color: activePalette.onAccent},
  switchRow: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  switchText: { flex: 1, gap: 4, paddingRight: spacing.md },
  switchHint: { color: colors.subtleText, fontSize: 14 },
  windowRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 6,
  },
  windowInput: {
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: colors.border,
    borderRadius: 10,
    borderWidth: 1,
    color: colors.text,
    flex: 1,
    fontSize: 14,
    height: 44,
    paddingHorizontal: 10,
    textAlign: "center",
  },
  windowArrow: { color: colors.subtleText, fontSize: 14 },
  windowDelete: { alignItems: "center", height: 36, justifyContent: "center", width: 30 },
  windowAdd: {
    alignItems: "center",
    flexDirection: "row",
    gap: 4,
    paddingVertical: 6,
  },
  windowAddText: { color: colors.primary, fontSize: 12, fontWeight: "700" },
  accessModeRow: {
    alignItems: "center",
    borderTopColor: colors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    gap: 8,
    paddingTop: 8,
  },
  accessModeTitle: { color: colors.text, fontSize: 12, fontWeight: "800" },
  accessModeHint: { color: colors.subtleText, fontSize: 10, marginTop: 1 },
  combinationCreateCard: {
    alignItems: "center",
    backgroundColor: activePalette.surface,
    borderColor: colors.border,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    gap: 10,
    padding: 12,
  },
  combinationCreateIcon: {
    alignItems: "center",
    backgroundColor: activePalette.primaryContainer,
    borderRadius: 999,
    height: 34,
    justifyContent: "center",
    width: 34,
  },
  combinationCreateTitle: { color: colors.text, fontSize: 12.5, fontWeight: "800" },
  combinationCreateHint: { color: colors.subtleText, fontSize: 10, marginTop: 1 },
  appearanceCard: {
    backgroundColor: activePalette.surface,
    borderColor: colors.border,
    borderRadius: 16,
    borderWidth: 1,
    gap: 9,
    padding: 12,
  },
  appearancePreview: {
    borderRadius: 14,
    minHeight: 86,
    overflow: "hidden",
    position: "relative",
    padding: 12,
  },
  appearancePreviewImage: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0.55,
  },
  appearancePreviewCopy: { justifyContent: "flex-end", minHeight: 62 },
  appearancePreviewTitle: { color: activePalette.text, fontSize: 17, fontWeight: "800" },
  appearancePreviewMeta: { color: activePalette.textSecondary, fontSize: 11, marginTop: 2 },
  appearanceSwatches: { flexDirection: "row", gap: 12, paddingVertical: 2 },
  appearanceSwatch: {
    borderColor: activePalette.border,
    borderRadius: 999,
    borderWidth: 2,
    height: 32,
    width: 32,
  },
  appearanceSwatchSelected: { borderColor: activePalette.primary, borderWidth: 3 },
  appearanceImageActions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  appearanceImageButton: { alignItems: "center", flexDirection: "row", gap: 5, paddingVertical: 4 },
  appearanceImageText: { color: colors.primary, fontSize: 11, fontWeight: "700" },
  wizardEntry: {
    alignItems: "center",
    backgroundColor: activePalette.primaryContainer,
    borderColor: activePalette.primary,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: "row",
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 12,
  },
  wizardEntryText: { color: activePalette.text, flex: 1, fontSize: 12, fontWeight: "800" },
  groupLinkBox: { backgroundColor: activePalette.primaryContainer, borderColor: activePalette.border, borderRadius: 12, borderWidth: 1, gap: 7, marginTop: 8, padding: 10 },
  groupLinkedTitle: { color: activePalette.text, fontSize: 14, fontWeight: "800" },
  workButton: { alignItems: "center", backgroundColor: activePalette.primary, borderRadius: 10, flexDirection: "row", gap: 6, minHeight: 44, justifyContent: "center", marginTop: 4, paddingHorizontal: 10 },
  workButtonText: { color: activePalette.primaryText, fontSize: 11.5, fontWeight: "800" },
  workButtonSecondary: { alignItems: "center", borderColor: activePalette.border, borderRadius: 10, borderWidth: 1, minHeight: 42, justifyContent: "center", paddingHorizontal: 10 },
  workButtonSecondaryText: { color: activePalette.text, fontSize: 11, fontWeight: "700" },
  groupLinkText: { color: activePalette.primary, fontSize: 9.5, lineHeight: 14 },
  groupLinkCopy: { color: activePalette.primary, fontSize: 10, fontWeight: "800", marginTop: 2 },
  iconGrid: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 },
  iconChoice: { alignItems: "center", backgroundColor: activePalette.surfaceSecondary, borderColor: activePalette.border, borderRadius: 10, borderWidth: 1, gap: 2, paddingHorizontal: 6, paddingVertical: 6, width: "31%" },
  iconChoiceActive: { backgroundColor: activePalette.primaryContainer, borderColor: activePalette.primary },
  iconChoiceLabel: { color: activePalette.textSecondary, fontSize: 8.5 },
  accessCard: {
    backgroundColor: activePalette.surface,
    borderColor: colors.border,
    borderRadius: 14,
    borderWidth: 1,
    gap: 8,
    padding: 12,
  },
  advancedToggle: {
    alignItems: "center",
    backgroundColor: activePalette.surface,
    borderColor: colors.border,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    gap: 10,
    padding: 12,
  },
  advancedIcon: {
    alignItems: "center",
    backgroundColor: activePalette.primaryContainer,
    borderRadius: 999,
    height: 34,
    justifyContent: "center",
    width: 34,
  },
  advancedTitle: { color: colors.text, fontSize: 13, fontWeight: "800" },
  advancedHint: { color: colors.subtleText, fontSize: 10.5, marginTop: 1 },
  deleteLingButton: {
    alignItems: "center",
    borderColor: activePalette.danger,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: "row",
    gap: 7,
    height: 48,
    justifyContent: "center",
    marginTop: 6,
  },
  deleteLingText: { color: activePalette.danger, fontSize: 12, fontWeight: "800" },
  groupBlock: { gap: spacing.sm },
  dateGrid: { gap: spacing.md },
  pickerField: {
    backgroundColor: 'activePalette.surfaceSecondary',
    borderColor: colors.border,
    borderRadius: radii.md,
    borderWidth: 1,
    gap: 6,
    minHeight: 58,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
  },
  pickerFieldDisabled: {
    backgroundColor: 'activePalette.surfaceSecondary',
    opacity: 0.7,
  },
  pickerLabel: { color: colors.subtleText, fontSize: 14, fontWeight: '600' },
  pickerValue: { color: colors.text, fontSize: 16, fontWeight: '600' },
  pickerTextDisabled: { color: 'activePalette.textMuted' },
  actions: { flexDirection: 'row', gap: spacing.sm, justifyContent: 'space-between' },
  evolutionStepperList: { gap: spacing.sm },
  evolutionStepperRow: { alignItems: 'center', flexDirection: 'row', gap: spacing.sm },
  evolutionStepperChip: {
    alignItems: 'center',
    backgroundColor: colors.muted,
    borderColor: colors.border,
    borderRadius: 999,
    borderWidth: 1,
    flex: 1,
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  evolutionStepperChipSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  evolutionStepperChipText: { color: colors.text, fontSize: 14, fontWeight: '700' },
  evolutionStepperChipTextSelected: { color: activePalette.onAccent},
  evolutionStepperDeleteButton: {
    alignItems: 'center',
    backgroundColor: 'activePalette.surfaceSecondary',
    borderColor: colors.border,
    borderRadius: 999,
    borderWidth: 1,
    height: 30,
    justifyContent: 'center',
    width: 30,
  },
  evolutionStepperDeleteText: { color: 'activePalette.danger', fontSize: 18, lineHeight: 20 },
  evolutionStepperRenameButton: {
    alignItems: 'center',
    backgroundColor: 'activePalette.surfaceSecondary',
    borderColor: colors.border,
    borderRadius: radii.md,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 42,
    paddingHorizontal: spacing.md,
  },
  evolutionStepperRenameButtonText: { color: colors.text, fontSize: 14, fontWeight: '700' },
  evolutionStepList: { gap: spacing.sm },
  evolutionStepRow: {
    alignItems: 'center',
    backgroundColor: colors.muted,
    borderColor: colors.border,
    borderRadius: radii.md,
    borderWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    minHeight: 48,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
  },
  evolutionStepLabel: { color: colors.text, flex: 1, fontSize: 15, fontWeight: '700', paddingRight: spacing.sm },
  evolutionStepRight: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  evolutionStepValueBadge: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: 999,
    minWidth: 36,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  evolutionStepValueText: { color: activePalette.onAccent, fontSize: 13, fontWeight: '800' },
  evolutionStepDeleteButton: {
    alignItems: 'center',
    backgroundColor: 'activePalette.surfaceSecondary',
    borderColor: colors.border,
    borderRadius: 999,
    borderWidth: 1,
    height: 28,
    justifyContent: 'center',
    width: 28,
  },
  evolutionStepDeleteText: { color: 'activePalette.danger', fontSize: 18, lineHeight: 20 },
  evolutionStepAddButton: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: radii.md,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: spacing.md,
  },
  evolutionStepAddButtonText: { color: activePalette.onAccent, fontSize: 15, fontWeight: '700' },
  pointageCalculationListCard: {
    backgroundColor: 'activePalette.surfaceSecondary',
    borderColor: colors.border,
    borderRadius: radii.md,
    borderWidth: 1,
    gap: spacing.sm,
    padding: spacing.md,
    paddingBottom: 72,
    position: 'relative',
  },
  pointageCalculationItemRow: {
    alignItems: 'flex-end',
    flexDirection: 'row',
    gap: spacing.sm,
  },
  pointageCalculationField: { flex: 1 },
  pointageCalculationValueField: { width: 110 },
  pointageCalculationDeleteButton: {
    alignItems: 'center',
    backgroundColor: 'activePalette.surfaceSecondary',
    borderColor: colors.border,
    borderRadius: 999,
    borderWidth: 1,
    height: 36,
    justifyContent: 'center',
    marginBottom: 6,
    width: 36,
  },
  pointageCalculationDeleteText: { color: 'activePalette.danger', fontSize: 18, lineHeight: 20 },
  pointageCalculationFloatingAddButton: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: 999,
    bottom: spacing.md,
    height: 46,
    justifyContent: 'center',
    position: 'absolute',
    right: spacing.md,
    width: 46,
    ...shadow.card,
  },
  pointageCalculationFloatingAddButtonText: {
    color: activePalette.onAccent,
    fontSize: 26,
    fontWeight: '700',
    lineHeight: 28,
    marginTop: -2,
  },
});
