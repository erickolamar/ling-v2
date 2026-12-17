import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { MultiDateField } from '@/components/kit/MultiDateField';
import { TimeInput } from '@/components/kit/DateTimeInput';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  ProgramButton,
  ProgramCheckbox,
  ProgramField,
  ProgramIcon,
  ProgramModal,
  ProgramSegmented,
  gold,
  onGold,
  statusColors,
} from '@/components/program-ui/ProgramUi';
import {
  FREQUENCY_OPTIONS,
  REMINDER_LABELS,
  daysInclusive,
  durationLong,
  enumerateDays,
  inferProgramFrequency,
  longDate,
  longDateWithoutYear,
  numericDate,
  shortDate,
  toleranceExample,
  type ProgramFrequency,
} from '@/components/program-ui/programUtils';
import { createProgramSessions, subscribeProgramSessions } from '@/services/programSessionsService';
import { saveTask, subscribeTaskById, updateTaskFields } from '@/services/tasksService';
import { activePalette as p } from '@/utils/activePalette';
import { addDays, todayKey } from '@/utils/date';
import {
  generateProgramSessions,
  programDateIsValid,
  programDuration,
  programTimeIsValid,
  type ProgramSessionV2,
} from '@/utils/reformV2';
import { createEmptyTaskForm, type Task } from '@/utils/types';

const MANUAL_CHECKLIST_LIMIT = 62;
const LIST_LIMIT = 5;

type Override = {
  startTime?: string;
  endTime?: string;
  objective?: string;
};

type LaunchMode = NonNullable<ProgramSessionV2['launchMode']>;

/**
 * Assistant de paramétrage d'un programme en 10 étapes (maquette « Ling Programme »).
 *
 * Réutilisable comme fenêtre de paramètres spécifiques :
 * - `taskId` absent  → création d'un programme (tâche créée à la validation) ;
 * - `taskId` fourni  → paramètres du programme existant (les séances déjà générées sont conservées,
 *   le service createProgramSessions ne les remplace pas).
 * - `onSaved(taskId)` est appelé après l'enregistrement ; l'écran route l'utilise pour ouvrir le suivi.
 * - `onClose()` revient en arrière / ferme la fenêtre.
 * - `embedded` retire la marge de zone sûre haute quand le composant est déjà dans une fenêtre.
 */
export type ProgramWizardProps = {
  taskId?: string;
  mode?: 'create' | 'settings';
  onClose?: () => void;
  onSaved?: (taskId: string) => void | Promise<void>;
  embedded?: boolean;
  /** Préremplissage depuis « Mon engagement » : nom, début et durée en jours compris dans la phrase. */
  preset?: { name?: string; start?: string; days?: number; autoCreate?: boolean };
};

function titleFor(prefix: string, index: number) {
  return `${prefix.trim() || 'Séance'} ${index + 1}`;
}

function Step({ number, title, description, children }: {
  number: number;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.stepCard}>
      <View style={styles.stepHeader}>
        <View style={styles.stepNumber}><Text style={styles.stepNumberText}>{number}</Text></View>
        <Text accessibilityRole="header" style={styles.stepTitle}>{title}</Text>
      </View>
      <Text style={styles.stepDescription}>{description}</Text>
      {children}
    </View>
  );
}

export function ProgramWizard({ taskId, mode, onClose, onSaved, embedded = false, preset }: ProgramWizardProps) {
  const insets = useSafeAreaInsets();
  const effectiveMode: 'create' | 'settings' = mode ?? (taskId ? 'settings' : 'create');
  const [loaded, setLoaded] = useState(!taskId);
  const [loadError, setLoadError] = useState('');
  const [task, setTask] = useState<Task>();
  const [sessions, setSessions] = useState<ProgramSessionV2[] | null>(null);

  const [title, setTitle] = useState(() => (taskId ? '' : preset?.name?.trim() ?? ''));
  const [goal, setGoal] = useState('');
  const [first, setFirst] = useState(() => (taskId ? todayKey() : preset?.start || todayKey()));
  const [last, setLast] = useState(() => (taskId ? todayKey() : preset?.days && preset.days > 1 ? addDays(preset.start || todayKey(), preset.days - 1) : todayKey()));
  const [frequencyMode, setFrequencyMode] = useState<'auto' | 'manual'>('auto');
  const [frequency, setFrequency] = useState<ProgramFrequency>('daily');
  const [manualExcluded, setManualExcluded] = useState<Set<string>>(new Set());
  const [datesText, setDatesText] = useState('');
  const [durationMode, setDurationMode] = useState<'uniform' | 'custom'>('uniform');
  const [from, setFrom] = useState('00:00');
  const [through, setThrough] = useState('18:00');
  const [prefix, setPrefix] = useState('Séance');
  const [launchMode, setLaunchMode] = useState<LaunchMode>('confirmation');
  const [tolerance, setTolerance] = useState('15');
  const [beforeStart, setBeforeStart] = useState('15');
  const [atStart, setAtStart] = useState(false);
  const [beforeEnd, setBeforeEnd] = useState('');
  const [atEnd, setAtEnd] = useState(true);
  const [reportReminder, setReportReminder] = useState(false);
  const [actions, setActions] = useState({ before: '', during: '', after: '' });
  const [overrides, setOverrides] = useState<Record<string, Override>>({});
  const [requireJustification, setRequireJustification] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [customizeDate, setCustomizeDate] = useState<string>();
  const [draft, setDraft] = useState<{ startTime: string; endTime: string; objective: string }>({ startTime: '', endTime: '', objective: '' });
  const [customError, setCustomError] = useState('');
  const [showAllObjectives, setShowAllObjectives] = useState(false);
  const [showAllCustom, setShowAllCustom] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  const hydrated = useRef(false);
  const lock = useRef(false);
  const newTask = useRef<string | undefined>(undefined);
  const scrollRef = useRef<ScrollView>(null);
  const advancedY = useRef(0);

  useEffect(() => {
    if (!taskId) {
      setLoaded(true);
      return undefined;
    }
    setLoaded(false);
    setLoadError('');
    hydrated.current = false;
    setSessions(null);
    setTask(undefined);
    newTask.current = undefined;
    setTitle('');
    setGoal('');
    setFirst(todayKey());
    setLast(todayKey());
    setFrequencyMode('auto');
    setFrequency('daily');
    setManualExcluded(new Set());
    setDatesText('');
    setDurationMode('uniform');
    setFrom('00:00');
    setThrough('18:00');
    setPrefix('Séance');
    setLaunchMode('confirmation');
    setTolerance('15');
    setBeforeStart('15');
    setAtStart(false);
    setBeforeEnd('');
    setAtEnd(true);
    setReportReminder(false);
    setActions({ before: '', during: '', after: '' });
    setOverrides({});
    setRequireJustification(false);
    setAdvancedOpen(false);
    setCustomizeDate(undefined);
    setCustomError('');
    setShowAllObjectives(false);
    setShowAllCustom(false);
    setError('');
    setSaved(false);
    setBusy(false);
    const stopTask = subscribeTaskById(taskId, (value) => {
      if (!value) {
        setLoadError('Programme introuvable.');
        setLoaded(true);
        return;
      }
      setTask(value);
    }, (failure) => {
      setLoadError(failure.message);
      setLoaded(true);
    });
    const stopSessions = subscribeProgramSessions(taskId, (rows) => setSessions(rows), (failure) => {
      setLoadError(failure.message);
      setSessions([]);
    });
    return () => {
      stopTask();
      stopSessions();
    };
  }, [taskId]);

  useEffect(() => {
    if (!taskId || hydrated.current || !task || sessions === null || loadError) return;
    hydrated.current = true;
    const activeSessions = sessions;
    const ordered = activeSessions.slice().sort((left, right) =>
      left.date.localeCompare(right.date) || left.startTime.localeCompare(right.startTime) || left.index - right.index);
    const allDates = Array.from(new Set(ordered.map((session) => session.date))).sort();
    const minSession = allDates[0];
    const maxSession = allDates[allDates.length - 1];
    const taskStart = programDateIsValid(task.startDate) ? task.startDate : undefined;
    const taskEnd = programDateIsValid(task.endDate) ? task.endDate : undefined;
    const start = taskStart ?? minSession ?? todayKey();
    const end = taskEnd && taskEnd >= start ? taskEnd : maxSession && maxSession >= start ? maxSession : start;
    const effectiveStart = minSession && minSession < start ? minSession : start;
    const effectiveEnd = maxSession && maxSession > end ? maxSession : end;

    setTitle(task.title);
    setGoal(task.description);
    setFirst(effectiveStart);
    setLast(effectiveEnd);
    setRequireJustification(Boolean(task.requireJustificationOnLate));

    if (!ordered.length) {
      setLoaded(true);
      return;
    }

    const base = ordered[0];
    setFrom(base.startTime || '00:00');
    setThrough(base.endTime || '18:00');
    if (ordered.some((session) => session.startTime !== base.startTime || session.endTime !== base.endTime)) {
      setDurationMode('custom');
    }
    const nextOverrides: Record<string, Override> = {};
    ordered.forEach((session) => {
      const entry: Override = {};
      if (session.startTime !== base.startTime) entry.startTime = session.startTime;
      if (session.endTime !== base.endTime) entry.endTime = session.endTime;
      if (session.objective && session.objective.trim() !== (task.description ?? '').trim()) entry.objective = session.objective;
      if (Object.keys(entry).length) nextOverrides[session.date] = entry;
    });
    setOverrides(nextOverrides);
    setPrefix((base.title || 'Séance').replace(/\s*\d+\s*$/, '').trim() || 'Séance');
    const inferred = inferProgramFrequency(ordered, effectiveStart, effectiveEnd);
    if (inferred === 'manual') {
      setFrequencyMode('manual');
      const days = enumerateDays(effectiveStart, effectiveEnd);
      if (days.length > 0 && days.length <= MANUAL_CHECKLIST_LIMIT) {
        const selected = new Set(allDates);
        setManualExcluded(new Set(days.filter((date) => !selected.has(date))));
        setDatesText('');
      } else {
        setManualExcluded(new Set());
        setDatesText(allDates.join(', '));
      }
    } else {
      setFrequencyMode('auto');
      setFrequency(inferred);
      setManualExcluded(new Set());
      setDatesText('');
    }
    setLaunchMode(base.launchMode ?? 'manual');
    setTolerance(String(base.toleranceMinutes ?? 15));
    const reminders = base.reminders;
    setBeforeStart(reminders?.beforeStart != null ? String(reminders.beforeStart) : '');
    setAtStart(reminders?.atStart != null);
    setBeforeEnd(reminders?.beforeEnd != null ? String(reminders.beforeEnd) : '');
    setAtEnd(reminders?.atEnd != null);
    setReportReminder(Boolean(reminders?.report));
    setActions({ before: base.actions?.before ?? '', during: base.actions?.during ?? '', after: base.actions?.after ?? '' });
    setLoaded(true);
  }, [loadError, sessions, task, taskId]);

  const validMinutes = (value: string) => /^\d+$/.test(value) && Number(value) <= 1440;
  const toleranceValid = validMinutes(tolerance);
  const toleranceValue = toleranceValid ? Number(tolerance) : 15;
  const beforeStartValid = !beforeStart.trim() || validMinutes(beforeStart);
  const beforeEndValid = !beforeEnd.trim() || validMinutes(beforeEnd);
  const remindersIssue = !beforeStartValid || !beforeEndValid ? 'Saisissez un nombre de minutes entre 0 et 1 440.' : '';
  const nameIssue = title.trim() ? '' : 'Renseignez le nom du programme.';
  const periodIssue = !programDateIsValid(first) || !programDateIsValid(last)
    ? 'Indiquez deux dates valides au format AAAA-MM-JJ.'
    : last < first ? 'La date de fin doit suivre la date de début.' : '';
  const toleranceIssue = toleranceValid ? '' : 'Saisissez une tolérance entre 0 et 1 440 minutes.';

  const allDays = useMemo(() => enumerateDays(first, last), [first, last]);
  const canChecklist = allDays.length > 0 && allDays.length <= MANUAL_CHECKLIST_LIMIT;
  const parsedFreeDates = useMemo(() => datesText.split(/[,\s;]+/).map((value) => value.trim()).filter(Boolean), [datesText]);
  const freeDatesInvalid = parsedFreeDates.some((date) => !programDateIsValid(date));
  const freeDatesOutside = parsedFreeDates.some((date) => programDateIsValid(date) && (date < first || date > last));
  const manualSelected = useMemo(() => {
    if (frequencyMode !== 'manual') return [];
    if (canChecklist) {
      const selected = allDays.filter((date) => !manualExcluded.has(date));
      const extra = parsedFreeDates.filter((date) => programDateIsValid(date) && date >= first && date <= last);
      return Array.from(new Set([...selected, ...extra])).sort();
    }
    return Array.from(new Set(parsedFreeDates.filter((date) => programDateIsValid(date) && date >= first && date <= last))).sort();
  }, [allDays, canChecklist, first, frequencyMode, last, manualExcluded, parsedFreeDates]);

  const occurrenceDates = useMemo(() => {
    if (programDateIsValid(first) && programDateIsValid(last) && last >= first && frequencyMode === 'auto') {
      const generated = generateProgramSessions({
        startDate: first,
        endDate: last,
        frequency,
        startTime: '00:00',
        endTime: '18:00',
        namingPrefix: 'Séance',
      });
      return generated.map((session) => session.date);
    }
    if (frequencyMode === 'manual') return manualSelected;
    return [];
  }, [first, frequency, frequencyMode, last, manualSelected]);

  const frequencyIssue = frequencyMode === 'manual'
    ? freeDatesInvalid
      ? 'Dates libres : utilisez le format AAAA-MM-JJ.'
      : freeDatesOutside
        ? 'Les dates libres doivent être comprises dans la période.'
        : manualSelected.length === 0
          ? 'Sélectionnez au moins une date.'
          : ''
    : '';

  const effectiveFrequency: 'manual' | ProgramFrequency = frequencyMode === 'manual' ? 'manual' : frequency;

  const overridesForInput = useMemo(() => {
    const result: Record<string, Partial<Pick<ProgramSessionV2, 'startTime' | 'endTime' | 'objective'>>> = {};
    Object.entries(overrides).forEach(([date, entry]) => {
      const next: Partial<Pick<ProgramSessionV2, 'startTime' | 'endTime' | 'objective'>> = {};
      if (durationMode === 'custom') {
        if (entry.startTime?.trim()) next.startTime = entry.startTime.trim();
        if (entry.endTime?.trim()) next.endTime = entry.endTime.trim();
      }
      if (entry.objective?.trim()) next.objective = entry.objective.trim();
      if (Object.keys(next).length) result[date] = next;
    });
    return result;
  }, [durationMode, overrides]);

  const remindersForInput = useMemo<ProgramSessionV2['reminders']>(() => ({
    ...(beforeStart.trim() && beforeStartValid ? { beforeStart: Number(beforeStart) } : {}),
    ...(atStart ? { atStart: 0 } : {}),
    ...(beforeEnd.trim() && beforeEndValid ? { beforeEnd: Number(beforeEnd) } : {}),
    ...(atEnd ? { atEnd: 0 } : {}),
    report: reportReminder,
  }), [atEnd, atStart, beforeEnd, beforeEndValid, beforeStart, beforeStartValid, reportReminder]);

  const input = useMemo<Parameters<typeof generateProgramSessions>[0]>(() => ({
    startDate: first,
    endDate: last,
    frequency: effectiveFrequency,
    manualDates: frequencyMode === 'manual' ? manualSelected : undefined,
    startTime: from,
    endTime: through,
    namingPrefix: prefix.trim() || 'Séance',
    objective: goal.trim(),
    launchMode,
    toleranceMinutes: toleranceValue,
    reminders: remindersForInput,
    actions: { before: actions.before.trim(), during: actions.during.trim(), after: actions.after.trim() },
    overrides: overridesForInput,
  }), [actions, effectiveFrequency, first, frequencyMode, from, goal, launchMode, last, manualSelected, overridesForInput, prefix, remindersForInput, through, toleranceValue]);

  const preview = useMemo(() => generateProgramSessions(input), [input]);

  const durationIssue = useMemo(() => {
    if (!programTimeIsValid(from) || !programTimeIsValid(through)) return 'Utilisez des heures valides (HH:MM).';
    if (!programDuration(from, through)) return 'L’heure de fin doit être différente de l’heure de début.';
    if (durationMode === 'custom') {
      const bad = occurrenceDates.find((date) => {
        const startTime = overrides[date]?.startTime?.trim() || from;
        const endTime = overrides[date]?.endTime?.trim() || through;
        return !programTimeIsValid(startTime) || !programTimeIsValid(endTime) || !programDuration(startTime, endTime);
      });
      if (bad) return `Vérifiez les horaires de ${longDate(bad)}.`;
    }
    return '';
  }, [durationMode, from, occurrenceDates, overrides, through]);

  const countIssue = occurrenceDates.length > 450 ? 'Le programme accepte de 1 à 450 séances.' : '';
  const allIssues = [nameIssue, periodIssue, frequencyIssue, durationIssue, remindersIssue, toleranceIssue, countIssue].filter(Boolean);
  const firstIssue = allIssues[0] ?? '';
  const previewReady = preview.length > 0 && preview.length <= 450 && preview.every((session) => session.durationMinutes > 0);
  const canValidate = allIssues.length === 0 && occurrenceDates.length > 0 && previewReady;

  const reminderCount = (beforeStart.trim() ? 1 : 0) + (atStart ? 1 : 0) + (beforeEnd.trim() ? 1 : 0) + (atEnd ? 1 : 0) + (reportReminder ? 1 : 0);
  const existingCount = sessions?.length ?? 0;

  function resetError() {
    if (error) setError('');
    if (saved) setSaved(false);
  }

  function changeTitle(value: string) {
    setTitle(value);
    resetError();
  }

  function toggleManualDate(date: string) {
    setManualExcluded((previous) => {
      const next = new Set(previous);
      if (next.has(date)) next.delete(date);
      else next.add(date);
      return next;
    });
    resetError();
  }

  function setManualAll(excluded: boolean) {
    setManualExcluded(excluded ? new Set(allDays) : new Set());
    resetError();
  }

  function setOverrideTime(date: string, field: 'startTime' | 'endTime', value: string) {
    setOverrides((previous) => ({ ...previous, [date]: { ...previous[date], [field]: value } }));
    resetError();
  }

  function setOverrideObjective(date: string, value: string) {
    setOverrides((previous) => {
      const next = { ...previous };
      const entry: Override = { ...next[date] };
      if (value.trim() === goal.trim()) delete entry.objective;
      else entry.objective = value;
      if (Object.keys(entry).length) next[date] = entry;
      else delete next[date];
      return next;
    });
    resetError();
  }

  function openCustomize(date: string) {
    setCustomizeDate(date);
    setDraft({
      startTime: overrides[date]?.startTime ?? from,
      endTime: overrides[date]?.endTime ?? through,
      objective: overrides[date]?.objective ?? goal,
    });
    setCustomError('');
  }

  function applyCustomize() {
    if (!customizeDate) return;
    if (!programTimeIsValid(draft.startTime) || !programTimeIsValid(draft.endTime) ||
      !programDuration(draft.startTime, draft.endTime)) {
      setCustomError('Vérifiez les deux horaires (HH:MM, fin différente du début).');
      return;
    }
    setOverrides((previous) => {
      const next = { ...previous };
      const entry: Override = { ...next[customizeDate], startTime: draft.startTime, endTime: draft.endTime };
      if (draft.objective.trim() === '' || draft.objective.trim() === goal.trim()) delete entry.objective;
      else entry.objective = draft.objective;
      next[customizeDate] = entry;
      return next;
    });
    setCustomizeDate(undefined);
    setCustomError('');
    resetError();
  }

  function openAdvanced() {
    setAdvancedOpen(true);
    setTimeout(() => {
      if (advancedY.current > 0) scrollRef.current?.scrollTo({ y: Math.max(0, advancedY.current - 10), animated: true });
    }, 80);
  }

  async function save() {
    if (lock.current || busy) return;
    if (!canValidate) {
      setError(firstIssue || 'Vérifiez les dates et les horaires des séances.');
      return;
    }
    if (!preview.length || preview.some((session) => session.durationMinutes <= 0)) {
      setError('Vérifiez les dates et les horaires des séances.');
      return;
    }
    lock.current = true;
    setBusy(true);
    setError('');
    setSaved(false);
    try {
      let id = taskId ?? newTask.current;
      if (!id) {
        const form = createEmptyTaskForm();
        form.title = title.trim();
        form.description = goal.trim();
        form.startDate = first;
        form.endDate = last;
        form.trackingType = 'program';
        form.targetValue = String(preview.length);
        form.requireJustificationOnLate = requireJustification;
        const createdTask = await saveTask(form);
        id = createdTask.id;
        newTask.current = id;
      } else {
        await updateTaskFields(id, {
          targetValue: preview.length,
          startDate: first,
          endDate: last,
          title: title.trim(),
          description: goal.trim(),
          requireJustificationOnLate: requireJustification,
        } as never);
      }
      await createProgramSessions(id, input);
      setSaved(true);
      await onSaved?.(id);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Le planning n’a pas pu être enregistré.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  // « Créer et commencer » depuis « Mon engagement » : valeurs par défaut de cette fenêtre, validation immédiate.
  const autoDone = useRef(false);
  useEffect(() => {
    if (!preset?.autoCreate || taskId || !loaded || autoDone.current) return;
    if (!canValidate || !preview.length) return;
    autoDone.current = true;
    void save();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset?.autoCreate, taskId, loaded, canValidate, preview.length]);

  if (loadError) {
    return (
      <View style={[styles.root, { paddingTop: Math.max(insets.top, 8) }]}>
        <View style={styles.loadErrorWrap}>
          <ProgramIcon name="warning-outline" size={36} color={statusColors.warn} />
          <Text accessibilityRole="header" style={styles.loadErrorTitle}>Programme indisponible</Text>
          <Text style={styles.loadErrorText}>{loadError}</Text>
          {onClose ? <ProgramButton label="Retour" variant="line" onPress={onClose} /> : null}
        </View>
      </View>
    );
  }

  if (!loaded) {
    return (
      <View style={[styles.root, { paddingTop: Math.max(insets.top, 8) }]}>
        <ActivityIndicator color={p.primary} style={{ marginTop: 80 }} />
      </View>
    );
  }

  const prefixValue = prefix.trim() || 'Séance';
  const customDates = showAllCustom ? occurrenceDates : occurrenceDates.slice(0, LIST_LIMIT);
  const objectiveDates = showAllObjectives ? occurrenceDates : occurrenceDates.slice(0, LIST_LIMIT);
  const recapDates = occurrenceDates.slice(0, 4);
  const reminderSummary = reminderCount > 1 ? `${reminderCount} rappels` : reminderCount === 1 ? '1 rappel' : 'aucun rappel';
  const launchSummary = launchMode === 'confirmation' ? 'automatique avec confirmation' : 'manuel';

  return (
    <View style={[styles.root, { paddingTop: embedded ? 0 : Math.max(insets.top, 8) }]}>
      <View style={styles.header}>
        {onClose ? (
          <Pressable onPress={onClose} style={styles.headerIcon} accessibilityRole="button" accessibilityLabel="Retour">
            <ProgramIcon name="chevron-back" size={24} color={gold} />
          </Pressable>
        ) : <View style={styles.headerIcon} />}
        <Text accessibilityRole="header" style={styles.headerTitle} numberOfLines={2}>
          {effectiveMode === 'settings' ? 'Paramètres du programme' : 'Créer un programme'}
        </Text>
        <Pressable onPress={openAdvanced} style={styles.headerOptions} accessibilityRole="button" accessibilityLabel="Options avancées">
          <ProgramIcon name="options-outline" size={17} color={gold} />
          <Text style={styles.headerOptionsText}>Options</Text>
        </Pressable>
      </View>

      <ScrollView
        ref={scrollRef}
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        <Text style={styles.intro}>
          {effectiveMode === 'settings'
            ? 'Ajustez les paramètres spécifiques du programme en 10 étapes. Les séances déjà générées sont conservées.'
            : 'Suivez ces 10 étapes pour créer un programme et générer automatiquement la liste des occurrences.'}
        </Text>

        {existingCount > 0 ? (
          <View style={styles.infoBanner}>
            <ProgramIcon name="information-circle-outline" size={18} color={gold} />
            <Text style={styles.infoBannerText}>
              Ce programme contient déjà {existingCount} séance{existingCount > 1 ? 's' : ''}. L’assistant met à jour les
              informations du programme ; les séances existantes ne sont pas régénérées. Pour ajuster une séance déjà
              planifiée, utilisez « Modifier » ou « Reporter » depuis le suivi.
            </Text>
          </View>
        ) : null}

        <Step number={1} title="Nommer le programme" description="Choisir un nom et préciser son objectif global.">
          <ProgramField
            label="Nom du programme"
            value={title}
            onChangeText={changeTitle}
            placeholder="Ex. Jeûne de 12 jours"
            autoCapitalize="sentences"
          />
          <ProgramField
            label="Objectif global"
            value={goal}
            onChangeText={(value) => { setGoal(value); resetError(); }}
            placeholder="Ex. Respecter un jeûne sur 12 jours selon le planning défini."
            multiline
          />
        </Step>

        <Step number={2} title="Définir la période générale" description="Indiquer la date de début et la date de fin du programme.">
          <View style={styles.twoCols}>
            <View style={styles.col}>
              <ProgramField label="Date de début" value={first} onChangeText={(value) => { setFirst(value); resetError(); }} placeholder="AAAA-MM-JJ" />
            </View>
            <View style={styles.col}>
              <ProgramField label="Date de fin" value={last} onChangeText={(value) => { setLast(value); resetError(); }} placeholder="AAAA-MM-JJ" />
            </View>
          </View>
          {periodIssue ? (
            <Text accessibilityRole="alert" style={styles.inlineError}>{periodIssue}</Text>
          ) : (
            <Text style={styles.okText}>Durée totale : {daysInclusive(first, last)} jour{daysInclusive(first, last) > 1 ? 's' : ''}</Text>
          )}
        </Step>

        <Step
          number={3}
          title="Définir la fréquence"
          description="Choisir la périodicité pour calculer automatiquement le nombre d’occurrences, ou définir manuellement les dates."
        >
          <ProgramSegmented
            label="Mode de fréquence"
            options={[
              { id: 'auto', label: 'A. Automatique (fréquence)' },
              { id: 'manual', label: 'B. Manuel (dates)' },
            ]}
            value={frequencyMode}
            onChange={(value) => { setFrequencyMode(value); resetError(); }}
          />
          {frequencyMode === 'auto' ? (
            <>
              <View style={styles.fieldBlock}>
                <Text style={styles.fieldLabel}>Fréquence</Text>
                <View style={styles.choiceWrap}>
                  {FREQUENCY_OPTIONS.map((option) => {
                    const active = frequency === option.id;
                    return (
                      <Pressable
                        key={option.id}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        onPress={() => { setFrequency(option.id); resetError(); }}
                        style={[styles.choiceChip, active && styles.choiceChipActive]}
                      >
                        <Text style={[styles.choiceChipText, active && styles.choiceChipTextActive]}>{option.label}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
              {frequency === 'monthly' ? (
                <Text style={styles.okText}>Fréquence personnalisée : chaque mois (Options avancées).</Text>
              ) : null}
              <Text style={styles.helperText}>
                Le système calcule automatiquement le nombre d’occurrences (<Text style={styles.helperAccent}>{occurrenceDates.length}</Text>).
              </Text>
            </>
          ) : (
            <>
              {canChecklist ? (
                <>
                  <View style={styles.manualHeader}>
                    <Text style={styles.fieldLabel}>Dates des occurrences</Text>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setManualAll(manualExcluded.size !== allDays.length)}
                      style={styles.linkButton}
                    >
                      <Text style={styles.linkText}>{manualExcluded.size === allDays.length ? 'Tout sélectionner' : 'Tout désélectionner'}</Text>
                    </Pressable>
                  </View>
                  <ScrollView style={styles.checklist} nestedScrollEnabled showsVerticalScrollIndicator={false}>
                    {allDays.map((date, index) => {
                      const checked = !manualExcluded.has(date);
                      return (
                        <Pressable
                          key={date}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked }}
                          onPress={() => toggleManualDate(date)}
                          style={[styles.checkRow, index > 0 && styles.rowDivider]}
                        >
                          <View style={[styles.smallCheck, checked && styles.smallCheckOn]}>
                            {checked ? <ProgramIcon name="checkmark" size={13} color={onGold} /> : null}
                          </View>
                          <Text style={styles.checkRowDate}>{longDateWithoutYear(date)}</Text>
                          <Text style={styles.checkRowMeta}>{overrides[date]?.startTime ?? from}</Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                  <Text style={styles.helperText}>
                    {manualSelected.length} occurrence{manualSelected.length > 1 ? 's' : ''} sélectionnée{manualSelected.length > 1 ? 's' : ''} sur {allDays.length} jour{allDays.length > 1 ? 's' : ''}.
                  </Text>
                </>
              ) : (
                <>
                  <MultiDateField
                    label="Dates des séances"
                    value={datesText}
                    onChangeText={(value) => { setDatesText(value); resetError(); }}
                    min={first}
                    max={last}
                    hint="Période longue : touchez les jours souhaités dans le calendrier."
                  />
                  <Text style={styles.helperText}>
                    {manualSelected.length} occurrence{manualSelected.length > 1 ? 's' : ''} sélectionnée{manualSelected.length > 1 ? 's' : ''}.
                  </Text>
                </>
              )}
              {frequencyIssue ? <Text accessibilityRole="alert" style={styles.inlineError}>{frequencyIssue}</Text> : null}
            </>
          )}
        </Step>

        <Step
          number={4}
          title="Définir la durée"
          description="Spécifier les heures de début et de fin, soit de manière uniforme pour toutes les occurrences, soit en personnalisant chaque séance."
        >
          <ProgramSegmented
            label="Mode de durée"
            options={[
              { id: 'uniform', label: 'A. Durée uniforme' },
              { id: 'custom', label: 'B. Durée personnalisée' },
            ]}
            value={durationMode}
            onChange={(value) => { setDurationMode(value); resetError(); }}
          />
          <View style={styles.twoCols}>
            <View style={styles.col}>
              <ProgramField
                label={durationMode === 'uniform' ? 'Heure de début' : 'Heure de début par défaut'}
                value={from}
                onChangeText={(value) => { setFrom(value); resetError(); }}
                placeholder="HH:MM"
              />
            </View>
            <View style={styles.col}>
              <ProgramField
                label={durationMode === 'uniform' ? 'Heure de fin' : 'Heure de fin par défaut'}
                value={through}
                onChangeText={(value) => { setThrough(value); resetError(); }}
                placeholder="HH:MM"
              />
            </View>
          </View>
          {durationMode === 'uniform' ? (
            durationIssue ? <Text accessibilityRole="alert" style={styles.inlineError}>{durationIssue}</Text> : (
              <Text style={styles.okText}>Durée : {durationLong(programDuration(from, through))}</Text>
            )
          ) : (
            <>
              <Text style={styles.helperText}>Les séances non personnalisées gardent les horaires par défaut. Touchez la date pour régler aussi l’objectif de la séance.</Text>
              <View style={styles.table}>
                <View style={styles.tableHeadRow}>
                  <Text style={[styles.tableHeadCell, styles.colDateWidth]}>Date</Text>
                  <Text style={[styles.tableHeadCell, styles.colTime]}>Début</Text>
                  <View style={styles.dash} />
                  <Text style={[styles.tableHeadCell, styles.colTime]}>Fin</Text>
                </View>
                {customDates.map((date, index) => (
                  <View key={date} style={[styles.customRow, index > 0 && styles.rowDivider]}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Personnaliser ${titleFor(prefixValue, index)}`}
                      onPress={() => openCustomize(date)}
                      style={styles.customDate}
                    >
                      <Text style={styles.customDateText}>{numericDate(date).slice(0, 5)}</Text>
                      <ProgramIcon name="create-outline" size={12} color={gold} />
                    </Pressable>
                    <TimeInput
                      accessibilityLabel={`Heure de début ${titleFor(prefixValue, index)}`}
                      value={overrides[date]?.startTime ?? from}
                      onChangeText={(value) => setOverrideTime(date, 'startTime', value)}
                      placeholderTextColor={p.textMuted}
                      style={[styles.compactInput, styles.colTime]}
                    />
                    <Text style={styles.dash}>–</Text>
                    <TimeInput
                      accessibilityLabel={`Heure de fin ${titleFor(prefixValue, index)}`}
                      value={overrides[date]?.endTime ?? through}
                      onChangeText={(value) => setOverrideTime(date, 'endTime', value)}
                      placeholderTextColor={p.textMuted}
                      style={[styles.compactInput, styles.colTime]}
                    />
                  </View>
                ))}
                {occurrenceDates.length > LIST_LIMIT ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setShowAllCustom(!showAllCustom)}
                    style={styles.expandRow}
                  >
                    <Text style={styles.expandText}>
                      {showAllCustom ? 'Réduire' : `Afficher les ${occurrenceDates.length - LIST_LIMIT} autres occurrences`}
                    </Text>
                    <ProgramIcon name={showAllCustom ? 'chevron-up' : 'chevron-down'} size={16} color={gold} />
                  </Pressable>
                ) : null}
                {occurrenceDates.length === 0 ? <Text style={styles.helperText}>Aucune occurrence pour l’instant.</Text> : null}
              </View>
              {durationIssue ? <Text accessibilityRole="alert" style={styles.inlineError}>{durationIssue}</Text> : null}
            </>
          )}
        </Step>

        <Step number={5} title="Nommer les occurrences" description="Choisir un préfixe pour la nomination automatique.">
          <ProgramField
            label="Préfixe (nom des occurrences)"
            value={prefix}
            onChangeText={(value) => { setPrefix(value); resetError(); }}
            placeholder="Séance"
            autoCapitalize="sentences"
          />
          <Text style={styles.helperText}>Exemple de génération automatique :</Text>
          <View style={styles.chipsWrap}>
            {[0, 1, 2].map((index) => (
              <View key={index} style={styles.chipPreview}><Text style={styles.chipPreviewText}>{titleFor(prefixValue, index)}</Text></View>
            ))}
            {occurrenceDates.length > 3 ? <View style={styles.chipPreview}><Text style={styles.chipPreviewText}>…</Text></View> : null}
          </View>
          <Text style={styles.helperText}>Par défaut : « Séance » → « Séance 1 », « Séance 2 », etc.</Text>
        </Step>

        <Step number={6} title="Objectif par occurrence" description="Ajouter un objectif spécifique pour chaque séance individuelle.">
          <Text style={styles.helperText}>Laissez vide pour utiliser l’objectif global du programme.</Text>
          <View style={styles.table}>
            <View style={styles.tableHeadRow}>
              <Text style={[styles.tableHeadCell, styles.colOcc]}>Occurrence</Text>
              <Text style={[styles.tableHeadCell, styles.colSmallDate]}>Date</Text>
              <Text style={[styles.tableHeadCell, styles.colObjective]}>Objectif spécifique</Text>
            </View>
            {objectiveDates.map((date, index) => (
              <View key={date} style={[styles.objectiveRow, index > 0 && styles.rowDivider]}>
                <Text style={[styles.tableCellText, styles.colOcc]} numberOfLines={1}>{titleFor(prefixValue, index)}</Text>
                <Text style={[styles.tableCellText, styles.colSmallDate]}>{shortDate(date)}</Text>
                <TextInput
                  accessibilityLabel={`Objectif de ${titleFor(prefixValue, index)}`}
                  value={overrides[date]?.objective ?? goal}
                  onChangeText={(value) => setOverrideObjective(date, value)}
                  placeholder={goal.trim() || 'Objectif spécifique'}
                  placeholderTextColor={p.textMuted}
                  autoCapitalize="sentences"
                  style={[styles.compactInput, styles.colObjective]}
                />
              </View>
            ))}
            {occurrenceDates.length > LIST_LIMIT ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => setShowAllObjectives(!showAllObjectives)}
                style={styles.expandRow}
              >
                <Text style={styles.expandText}>
                  {showAllObjectives ? 'Réduire' : `Afficher les ${occurrenceDates.length - LIST_LIMIT} autres occurrences`}
                </Text>
                <ProgramIcon name={showAllObjectives ? 'chevron-up' : 'chevron-down'} size={16} color={gold} />
              </Pressable>
            ) : null}
            {occurrenceDates.length === 0 ? <Text style={styles.helperText}>Aucune occurrence pour l’instant.</Text> : null}
          </View>
        </Step>

        <Step number={7} title="Paramètres d’exécution : mode de lancement" description="Choisir le mode de lancement des séances.">
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: launchMode === 'confirmation' }}
            onPress={() => { setLaunchMode('confirmation'); resetError(); }}
            style={[styles.optionCard, launchMode === 'confirmation' && styles.optionCardActive]}
          >
            <Text style={styles.optionTitle}>A. Automatique (avec confirmation)</Text>
            <Text style={styles.optionText}>Le système demande une confirmation à l’heure prévue. L’utilisateur peut alors :</Text>
            <View style={styles.actionGrid}>
              <View style={styles.actionMini}>
                <View style={[styles.actionMiniIcon, { borderColor: statusColors.ok }]}><ProgramIcon name="checkmark" size={16} color={statusColors.ok} /></View>
                <Text style={styles.actionMiniText}>Confirmer l’heure</Text>
              </View>
              <View style={styles.actionMini}>
                <View style={[styles.actionMiniIcon, { borderColor: statusColors.soon }]}><ProgramIcon name="create-outline" size={16} color={statusColors.soon} /></View>
                <Text style={styles.actionMiniText}>Modifier l’heure</Text>
              </View>
              <View style={styles.actionMini}>
                <View style={[styles.actionMiniIcon, { borderColor: statusColors.warn }]}><ProgramIcon name="repeat-outline" size={16} color={statusColors.warn} /></View>
                <Text style={styles.actionMiniText}>Reporter la séance</Text>
              </View>
              <View style={styles.actionMini}>
                <View style={[styles.actionMiniIcon, { borderColor: statusColors.bad }]}><ProgramIcon name="close" size={16} color={statusColors.bad} /></View>
                <Text style={styles.actionMiniText}>Annuler la séance</Text>
              </View>
            </View>
            <View style={styles.infoBox}>
              <ProgramIcon name="time-outline" size={15} color={statusColors.soon} />
              <Text style={styles.infoText}>Dans ce mode, la séance est considérée comme lancée dès l’heure prévue.</Text>
            </View>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: launchMode === 'manual' }}
            onPress={() => { setLaunchMode('manual'); resetError(); }}
            style={[styles.optionCard, launchMode === 'manual' && styles.optionCardActive]}
          >
            <Text style={styles.optionTitle}>B. Manuel (lancement manuel)</Text>
            <Text style={styles.optionText}>L’utilisateur lance la séance lui-même via le bouton dédié.</Text>
            <View style={styles.fakeLaunch}>
              <ProgramIcon name="play" size={14} color={onGold} />
              <Text style={styles.fakeLaunchText}>LANCER LA SÉANCE</Text>
            </View>
            <View style={styles.infoBox}>
              <ProgramIcon name="time-outline" size={15} color={statusColors.soon} />
              <Text style={styles.infoText}>Dans ce mode, l’heure de la séance est définie au moment précis du clic sur le bouton.</Text>
            </View>
          </Pressable>
        </Step>

        <Step number={8} title="Définir les rappels" description="Configurer des alertes pour ne rien manquer.">
          <ProgramCheckbox
            checked={beforeStart.trim() !== ''}
            onChange={(checked) => { setBeforeStart(checked ? (beforeStart.trim() ? beforeStart : '15') : ''); resetError(); }}
            label={REMINDER_LABELS.beforeStart}
            description={beforeStart.trim() && beforeStart !== '15' ? `Délai personnalisé : ${beforeStart} min (Options avancées)` : undefined}
          />
          <ProgramCheckbox
            checked={atStart}
            onChange={(checked) => { setAtStart(checked); resetError(); }}
            label={REMINDER_LABELS.atStart}
          />
          <ProgramCheckbox
            checked={beforeEnd.trim() !== ''}
            onChange={(checked) => { setBeforeEnd(checked ? (beforeEnd.trim() ? beforeEnd : '15') : ''); resetError(); }}
            label={REMINDER_LABELS.beforeEnd}
            description={beforeEnd.trim() && beforeEnd !== '15' ? `Délai personnalisé : ${beforeEnd} min (Options avancées)` : undefined}
          />
          <ProgramCheckbox
            checked={atEnd}
            onChange={(checked) => { setAtEnd(checked); resetError(); }}
            label={REMINDER_LABELS.atEnd}
          />
          <ProgramCheckbox
            checked={reportReminder}
            onChange={(checked) => { setReportReminder(checked); resetError(); }}
            label={REMINDER_LABELS.report}
          />
          <Text style={styles.helperText}>Les délais personnalisés (autres que 15 min) se règlent dans Options avancées.</Text>
        </Step>

        <Step number={9} title="Définir la tolérance de retard" description="Autoriser une marge de manœuvre après l’heure de lancement prévue.">
          <ProgramField
            label="Tolérance de retard (minutes)"
            value={tolerance}
            onChangeText={(value) => { setTolerance(value); resetError(); }}
            placeholder="15"
            keyboardType="numeric"
          />
          <View style={styles.exampleBox}>
            <Text style={styles.exampleText}>
              Exemple : heure prévue 08:00 → en retard à partir de{' '}
              <Text style={styles.exampleStrong}>{toleranceExample(toleranceValid ? Number(tolerance) : 15)}</Text>
            </Text>
          </View>
          {toleranceIssue ? <Text accessibilityRole="alert" style={styles.inlineError}>{toleranceIssue}</Text> : null}
        </Step>

        <View
          style={styles.stepCard}
          onLayout={(event) => { advancedY.current = event.nativeEvent.layout.y; }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: advancedOpen }}
            onPress={() => setAdvancedOpen(!advancedOpen)}
            style={styles.advancedHeader}
          >
            <View style={styles.advancedHeaderLeft}>
              <Text style={styles.advancedTitle}>Options avancées</Text>
              <Text style={styles.advancedSmall}>facultatif</Text>
            </View>
            <Text style={styles.advancedToggle}>{advancedOpen ? '–' : '+'}</Text>
          </Pressable>
          {advancedOpen ? (
            <View style={styles.advancedBody}>
              {frequencyMode === 'auto' ? (
                <ProgramCheckbox
                  checked={frequency === 'monthly'}
                  onChange={(checked) => { setFrequency(checked ? 'monthly' : 'daily'); resetError(); }}
                  label="Chaque mois (une occurrence par mois)"
                  description="Fréquence avancée, en complément des quatre choix de l’étape 3."
                />
              ) : canChecklist ? (
                <MultiDateField
                  label="Dates libres à ajouter"
                  value={datesText}
                  onChangeText={(value) => { setDatesText(value); resetError(); }}
                  min={first}
                  max={last}
                  hint="Ces dates s’ajoutent aux dates cochées à l’étape 3, dans la limite de la période."
                  error={freeDatesInvalid ? 'Utilisez le format AAAA-MM-JJ.' : freeDatesOutside ? 'Les dates doivent être comprises dans la période.' : undefined}
                />
              ) : null}

              <Text style={styles.advancedSectionTitle}>Actions de chaque séance</Text>
              <ProgramField label="Avant la séance" value={actions.before} onChangeText={(value) => { setActions({ ...actions, before: value }); resetError(); }} placeholder="Actions avant la séance" autoCapitalize="sentences" />
              <ProgramField label="Pendant la séance" value={actions.during} onChangeText={(value) => { setActions({ ...actions, during: value }); resetError(); }} placeholder="Actions pendant la séance" autoCapitalize="sentences" />
              <ProgramField label="Après la séance" value={actions.after} onChangeText={(value) => { setActions({ ...actions, after: value }); resetError(); }} placeholder="Actions après la séance" autoCapitalize="sentences" />

              <Text style={styles.advancedSectionTitle}>Rappels personnalisés</Text>
              <View style={styles.twoCols}>
                <View style={styles.col}>
                  <ProgramField
                    label="Avant le début (min)"
                    value={beforeStart}
                    onChangeText={(value) => { setBeforeStart(value); resetError(); }}
                    placeholder="Facultatif"
                    keyboardType="numeric"
                  />
                </View>
                <View style={styles.col}>
                  <ProgramField
                    label="Avant la fin (min)"
                    value={beforeEnd}
                    onChangeText={(value) => { setBeforeEnd(value); resetError(); }}
                    placeholder="Facultatif"
                    keyboardType="numeric"
                  />
                </View>
              </View>
              {remindersIssue ? <Text accessibilityRole="alert" style={styles.inlineError}>{remindersIssue}</Text> : null}
              <Text style={styles.helperText}>Ces valeurs pilotent les cases « 15 minutes avant le début » et « 15 minutes avant la fin » de l’étape 8.</Text>

              <ProgramCheckbox
                checked={requireJustification}
                onChange={(checked) => { setRequireJustification(checked); resetError(); }}
                label="Commentaire obligatoire à la clôture"
                description="Une justification est demandée en cas d’écart (séance plus courte ou commencée en retard), comme dans le suivi."
              />

              <View style={styles.infoBox}>
                <ProgramIcon name="information-circle-outline" size={15} color={statusColors.soon} />
                <Text style={styles.infoText}>
                  Planification, participants, séance type, clôture, replanification et activités liées (sous-Ling) se
                  règlent par séance depuis le suivi (activités, validation) ou la vue détaillée.
                </Text>
              </View>
            </View>
          ) : null}
        </View>

        <Step number={10} title="Validation" description="Cliquer sur « Valider » pour générer automatiquement la liste des occurrences.">
          <View style={styles.recapChecks}>
            <View style={styles.recapCheckRow}>
              <ProgramIcon name="checkmark-circle-outline" size={16} color={statusColors.ok} />
              <Text style={styles.recapCheckText}>
                Calcule et génère la liste des occurrences : <Text style={styles.helperAccent}>{occurrenceDates.length}</Text>
              </Text>
            </View>
            <View style={styles.recapCheckRow}>
              <ProgramIcon name="checkmark-circle-outline" size={16} color={statusColors.ok} />
              <Text style={styles.recapCheckText}>Applique les durées, objectifs, rappels et tolérances</Text>
            </View>
            <View style={styles.recapCheckRow}>
              <ProgramIcon name="checkmark-circle-outline" size={16} color={statusColors.ok} />
              <Text style={styles.recapCheckText}>Affiche le récapitulatif avant l’enregistrement</Text>
            </View>
          </View>
          <Text style={styles.recapHeading}>Récapitulatif</Text>
          {recapDates.map((date, index) => {
            const startTime = overrides[date]?.startTime?.trim() || from;
            const endTime = overrides[date]?.endTime?.trim() || through;
            const objective = (overrides[date]?.objective ?? goal).trim();
            return (
              <View key={date} style={styles.occRow}>
                <Text style={styles.occTitle}>{titleFor(prefixValue, index)} · {shortDate(date)} · {startTime} – {endTime}</Text>
                {objective ? <Text style={styles.occObjective}>{objective}</Text> : null}
              </View>
            );
          })}
          {occurrenceDates.length > 4 ? (
            <Text style={styles.occMore}>… et {occurrenceDates.length - 4} autre{occurrenceDates.length - 4 > 1 ? 's' : ''} occurrence{occurrenceDates.length - 4 > 1 ? 's' : ''}</Text>
          ) : null}
          {occurrenceDates.length === 0 ? <Text style={styles.helperText}>Aucune occurrence générée pour l’instant.</Text> : null}
          <Text style={styles.recapSummary}>
            Lancement {launchSummary} · tolérance {toleranceValid ? tolerance : '15'} min · {reminderSummary}.
          </Text>
          {existingCount > 0 ? (
            <Text style={styles.recapNote}>
              {existingCount} séance{existingCount > 1 ? 's' : ''} déjà générée{existingCount > 1 ? 's' : ''} : elle{existingCount > 1 ? 's restent' : ' reste'} conservée{existingCount > 1 ? 's' : ''} telles quelles à l’enregistrement.
            </Text>
          ) : null}
          {firstIssue ? <Text accessibilityRole="alert" style={styles.inlineError}>{firstIssue}</Text> : null}
          {error ? <Text accessibilityRole="alert" style={styles.inlineError}>{error}</Text> : null}
          {saved ? (
            <Text accessibilityLiveRegion="polite" style={styles.okText}>
              Programme enregistré · {occurrenceDates.length} occurrence{occurrenceDates.length > 1 ? 's' : ''} générée{occurrenceDates.length > 1 ? 's' : ''}.
            </Text>
          ) : null}
          <ProgramButton
            label={busy ? 'Enregistrement…' : 'Valider'}
            icon="checkmark"
            full
            busy={busy}
            disabled={!canValidate && !busy}
            onPress={() => void save()}
          />
          <Text style={styles.recapNote}>
            Après validation, vous pouvez modifier chaque occurrence individuellement si nécessaire.
          </Text>
        </Step>
      </ScrollView>

      <ProgramModal
        visible={!!customizeDate}
        onClose={() => { setCustomizeDate(undefined); setCustomError(''); }}
        icon="create-outline"
        title="Personnaliser la séance"
        subtitle={customizeDate ? `${shortDate(customizeDate)} · horaires et objectif de cette occurrence` : undefined}
        error={customError}
        footer={<>
          <ProgramButton label="Annuler" variant="line" onPress={() => { setCustomizeDate(undefined); setCustomError(''); }} style={styles.flexOne} />
          <ProgramButton label="Appliquer à cette séance" onPress={applyCustomize} style={styles.flexWide} />
        </>}
      >
        <View style={styles.sheetForm}>
          <View style={styles.twoCols}>
            <View style={styles.col}>
              <ProgramField label="Début de la séance" value={draft.startTime} onChangeText={(startTime) => setDraft({ ...draft, startTime })} placeholder="HH:MM" />
            </View>
            <View style={styles.col}>
              <ProgramField label="Fin de la séance" value={draft.endTime} onChangeText={(endTime) => setDraft({ ...draft, endTime })} placeholder="HH:MM" />
            </View>
          </View>
          <ProgramField label="Objectif de la séance" value={draft.objective} onChangeText={(objective) => setDraft({ ...draft, objective })} placeholder={goal.trim() || 'Objectif spécifique'} autoCapitalize="sentences" />
        </View>
      </ProgramModal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, minWidth: 0, backgroundColor: p.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: p.border,
    backgroundColor: p.background,
  },
  headerIcon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, minWidth: 0, color: p.text, fontSize: 17, fontWeight: '700', textAlign: 'center', lineHeight: 22 },
  headerOptions: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 6 },
  headerOptionsText: { color: gold, fontSize: 12, fontWeight: '600' },
  content: { width: '100%', maxWidth: 580, alignSelf: 'center', padding: 14, paddingBottom: 36, gap: 12 },
  intro: { color: p.textMuted, fontSize: 13.5, lineHeight: 19, textAlign: 'center', marginHorizontal: 4 },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderWidth: 1,
    borderColor: 'rgba(241,199,119,0.35)',
    backgroundColor: 'rgba(241,199,119,0.07)',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  infoBannerText: { flex: 1, color: p.textMuted, fontSize: 13, lineHeight: 18 },
  stepCard: {
    backgroundColor: p.surface,
    borderWidth: 1,
    borderColor: p.border,
    borderRadius: 20,
    padding: 14,
    gap: 10,
    minWidth: 0,
  },
  stepHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepNumber: { width: 32, height: 32, borderRadius: 16, backgroundColor: gold, alignItems: 'center', justifyContent: 'center' },
  stepNumberText: { color: onGold, fontSize: 15, fontWeight: '800' },
  stepTitle: { flex: 1, minWidth: 0, color: gold, fontSize: 14, fontWeight: '700', letterSpacing: 0.4, textTransform: 'uppercase', lineHeight: 18 },
  stepDescription: { color: p.textMuted, fontSize: 13.5, lineHeight: 19 },
  twoCols: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  col: { flex: 1, minWidth: 0 },
  fieldBlock: { gap: 5, minWidth: 0 },
  fieldLabel: { color: p.textSecondary, fontSize: 13, lineHeight: 18 },
  inlineError: { color: p.danger, fontSize: 13, lineHeight: 18 },
  okText: { color: gold, fontSize: 13.5, fontWeight: '600', lineHeight: 19 },
  helperText: { color: p.textMuted, fontSize: 13, lineHeight: 18 },
  helperAccent: { color: gold, fontWeight: '700' },
  choiceWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choiceChip: {
    borderWidth: 1,
    borderColor: p.border,
    backgroundColor: p.surfaceElevated,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  choiceChipActive: { borderColor: gold, backgroundColor: 'rgba(241,199,119,0.12)' },
  choiceChipText: { color: p.textMuted, fontSize: 13.5, fontWeight: '600' },
  choiceChipTextActive: { color: gold },
  manualHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 2 },
  linkButton: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 4 },
  linkText: { color: gold, fontSize: 13, fontWeight: '600' },
  checklist: { borderWidth: 1, borderColor: p.border, borderRadius: 12, maxHeight: 196 },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 42, paddingHorizontal: 10 },
  rowDivider: { borderTopWidth: 1, borderTopColor: p.border },
  smallCheck: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: p.textMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallCheckOn: { backgroundColor: gold, borderColor: gold },
  checkRowDate: { flex: 1, minWidth: 0, color: p.text, fontSize: 13.5 },
  checkRowMeta: { color: p.textMuted, fontSize: 12.5 },
  table: { borderWidth: 1, borderColor: p.border, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 2, marginTop: 2 },
  tableHeadRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
  tableHeadCell: { color: gold, fontSize: 12, fontWeight: '600' },
  tableCellText: { color: p.text, fontSize: 12.5 },
  customRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
  customDate: { width: 64, minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 3 },
  customDateText: { color: p.text, fontSize: 12.5 },
  colDateWidth: { width: 64 },
  colTime: { flex: 1, minWidth: 0 },
  colOcc: { flex: 1.1, minWidth: 0 },
  colSmallDate: { width: 54 },
  colObjective: { flex: 2.2, minWidth: 0, fontSize: 20, fontWeight: '700', minHeight: 60, },
  compactInput: {
    borderWidth: 1,
    borderColor: p.border,
    backgroundColor: p.surfaceElevated,
    color: p.text,
    borderRadius: 10,
    minHeight: 60,
    paddingHorizontal: 8,
    paddingVertical: 6,
    fontSize: 20, fontWeight: '700', },
  dash: { width: 10, textAlign: 'center', color: p.textMuted, fontSize: 12 },
  objectiveRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
  expandRow: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingTop: 2 },
  expandText: { color: gold, fontSize: 13, fontWeight: '600' },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  chipPreview: { borderWidth: 1, borderColor: 'rgba(241,199,119,0.4)', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 6 },
  chipPreviewText: { color: gold, fontSize: 13 },
  optionCard: {
    borderWidth: 1.5,
    borderColor: p.border,
    backgroundColor: p.surfaceElevated,
    borderRadius: 16,
    padding: 12,
    gap: 4,
  },
  optionCardActive: { borderColor: gold, backgroundColor: 'rgba(241,199,119,0.08)' },
  optionTitle: { color: gold, fontSize: 13, fontWeight: '800', letterSpacing: 0.3, textTransform: 'uppercase', marginBottom: 2 },
  optionText: { color: p.textMuted, fontSize: 13.5, lineHeight: 19 },
  actionGrid: { flexDirection: 'row', gap: 4, marginTop: 8, marginBottom: 2 },
  actionMini: { flex: 1, minWidth: 0, alignItems: 'center', gap: 4 },
  actionMiniIcon: { width: 32, height: 32, borderRadius: 16, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  actionMiniText: { color: p.textMuted, fontSize: 12, lineHeight: 16, textAlign: 'center' },
  infoBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderWidth: 1,
    borderColor: p.border,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginTop: 8,
  },
  infoText: { flex: 1, color: p.textMuted, fontSize: 12.5, lineHeight: 17 },
  fakeLaunch: {
    marginTop: 8,
    backgroundColor: gold,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  fakeLaunchText: { color: onGold, fontSize: 12, fontWeight: '800', letterSpacing: 0.5 },
  exampleBox: { borderWidth: 1, borderColor: p.border, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, marginTop: 2 },
  exampleText: { color: p.textMuted, fontSize: 13.5, lineHeight: 19 },
  exampleStrong: { color: gold, fontWeight: '700' },
  advancedHeader: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  advancedHeaderLeft: { flexDirection: 'row', alignItems: 'baseline', gap: 8, flex: 1, minWidth: 0 },
  advancedTitle: { color: p.text, fontSize: 16, fontWeight: '700' },
  advancedSmall: { color: p.textMuted, fontSize: 13 },
  advancedToggle: { color: gold, fontSize: 24, fontWeight: '500', lineHeight: 26 },
  advancedBody: { gap: 10 },
  advancedSectionTitle: { color: gold, fontSize: 12, fontWeight: '800', letterSpacing: 0.4, textTransform: 'uppercase', marginTop: 4 },
  recapChecks: { borderTopWidth: 1, borderTopColor: p.border, paddingTop: 10, gap: 6, marginTop: 2 },
  recapCheckRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  recapCheckText: { flex: 1, minWidth: 0, color: p.textMuted, fontSize: 13.5, lineHeight: 19 },
  recapHeading: { color: p.text, fontSize: 14, fontWeight: '700', marginTop: 4 },
  occRow: { borderTopWidth: 1, borderTopColor: p.border, paddingVertical: 6, gap: 2 },
  occTitle: { color: p.text, fontSize: 13, fontWeight: '600', lineHeight: 18 },
  occObjective: { color: p.textMuted, fontSize: 12.5, lineHeight: 17 },
  occMore: { color: p.textMuted, fontSize: 12.5, paddingVertical: 4 },
  recapSummary: { color: p.textMuted, fontSize: 13, lineHeight: 18, marginTop: 6 },
  recapNote: { color: p.textMuted, fontSize: 12.5, lineHeight: 17 },
  flexOne: { flex: 1 },
  flexWide: { flex: 1.7 },
  sheetForm: { gap: 10, marginTop: 8 },
  loadErrorWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 10 },
  loadErrorTitle: { color: p.text, fontSize: 21, fontWeight: '800', textAlign: 'center' },
  loadErrorText: { color: p.textMuted, fontSize: 14, lineHeight: 20, textAlign: 'center', marginBottom: 8 },
});
