import { Ionicons } from '@expo/vector-icons';
import { openWindowOptions } from '@/utils/windowOptionsBus';
import { DateInput } from '@/components/kit/DateTimeInput';
import { useExecutionParams, useIsEmbeddedExecution } from '@/utils/embeddedExecution';
import { dashboardRoute, usesStandardPath } from '@/utils/lingActions';
import { useRouter } from 'expo-router';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
} from 'react';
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

import { AliveCheck, AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { CountingListSequentialEntry } from '@/components/CountingListSequentialEntry';
import { ExecutionProofPicker } from '@/components/ExecutionProofPicker';
import {
  countingGap,
  countingPercent,
  countedRowsOf,
  type CountingListEntry,
  expectedCountingTarget,
  findAppendableTodayExecution,
  findLatestTodayExecution,
  formatLongDate,
  resolveCountingLayout,
  sampleColumnValue,
  signedNumber,
  summarizeCountingList,
  summarizeCountingRow,
  withAlpha,
} from '@/components/countingListModel';
import {
  saveExecution,
  subscribeExecutionsForTask,
  subscribeTaskById,
  updateExecution,
} from '@/services/tasksService';
import { uploadExecutionProofImage } from '@/services/taskAssetService';
import { activePalette, activePalette as p } from '@/utils/activePalette';
import type { CountingDraft, CountingRow } from '@/utils/countingEntry';
import { todayKey } from '@/utils/date';
import { logAppError } from '@/utils/logger';
import type { CountingColumn, Execution, Task } from '@/utils/types';

const gold = p.primary;
const onGold = p.primaryText;
const warn = activePalette.warning;
const goldSoft = withAlpha(gold, 0.1);
const goldLine = withAlpha(gold, 0.45);

const LIST_PREVIEW_COUNT = 6;
const REPORT_PREVIEW_COUNT = 6;

type SheetKind = 'menu' | 'guide' | 'proof' | 'report' | null;
type MenuAction =
  | 'settings'
  | 'advanced'
  | 'history'
  | 'calendar'
  | 'reports'
  | 'proof'
  | 'note'
  | 'guide';

const MENU_ITEMS: {
  key: MenuAction;
  label: string;
  hint: string;
  icon: ComponentProps<typeof Ionicons>['name'];
}[] = [
  {
    key: 'settings',
    label: 'Paramètres de la liste',
    hint: 'Nom, objectif et colonnes',
    icon: 'settings-outline',
  },
  {
    key: 'advanced',
    label: 'Options avancées',
    hint: 'Unité, type de liste, référence, devise, groupes…',
    icon: 'options-outline',
  },
  {
    key: 'history',
    label: 'Historique',
    hint: 'Exécutions et journal de la Ling',
    icon: 'time-outline',
  },
  {
    key: 'calendar',
    label: 'Calendrier',
    hint: 'Occurrences et déplacements',
    icon: 'calendar-outline',
  },
  {
    key: 'reports',
    label: 'Rapports',
    hint: 'Rapports envoyés et suivi',
    icon: 'document-text-outline',
  },
  {
    key: 'proof',
    label: 'Photo preuve',
    hint: 'Joindre une photo au rapport du jour',
    icon: 'camera-outline',
  },
  {
    key: 'note',
    label: 'Note',
    hint: 'Note de la Ling',
    icon: 'create-outline',
  },
  {
    key: 'guide',
    label: 'Guide de la saisie',
    hint: 'Entrée, Retour, Ignorer, validation finale',
    icon: 'help-circle-outline',
  },
];

function sameRow(left: CountingRow, right: CountingRow) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function isRowPrefix(prefix: CountingRow[], full: CountingRow[]) {
  if (prefix.length > full.length) return false;
  return prefix.every((row, index) => sameRow(row, full[index]));
}

function columnIcon(column: CountingColumn): ComponentProps<typeof Ionicons>['name'] {
  const key = `${column.id} ${column.label}`.toLowerCase();
  if (/t[ée]l[ée]?phone|phone|portable|whatsapp/.test(key)) return 'call-outline';
  if (/e-?mail|courriel/.test(key)) return 'mail-outline';
  if (/entreprise|soci[ée]t[ée]|sarl|company/.test(key)) return 'business-outline';
  if (/ville|quartier|commune/.test(key)) return 'location-outline';
  if (/nom|prospect|contact|client/.test(key)) return 'person-outline';
  if (/source|origine/.test(key)) return 'pricetag-outline';
  if (/date|jour/.test(key)) return 'calendar-outline';
  if (column.type === 'number') return 'calculator-outline';
  if (column.type === 'boolean') return 'checkbox-outline';
  if (column.type === 'select') return 'list-outline';
  return 'document-text-outline';
}

/** Ligne de « Ma liste » (et du rapport) : avatar, nom, secondaires, ville, chevron. */
function ListRow({
  row,
  ordered,
  first,
  showChevron = true,
  onPress,
}: {
  row: CountingRow;
  ordered: CountingColumn[];
  first?: boolean;
  showChevron?: boolean;
  onPress?: () => void;
}) {
  const summary = summarizeCountingRow(row, ordered);
  const Wrapper = onPress ? Pressable : View;
  return (
    <Wrapper
      {...(onPress ? { accessibilityRole: 'button' as const, accessibilityLabel: `Modifier la ligne ${summary.title}`, onPress } : {})}
      style={[styles.personRow, !first && styles.personRowBorder]}
    >
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>{summary.initials}</Text>
      </View>
      <View style={styles.personText}>
        <Text style={styles.personName} numberOfLines={1}>
          {summary.title}
        </Text>
        {summary.meta ? (
          <Text style={styles.personMeta} numberOfLines={1}>
            {summary.meta}
          </Text>
        ) : null}
      </View>
      {summary.right ? (
        <View style={styles.personRight}>
          <Text style={styles.personRightText} numberOfLines={1}>
            {summary.right}
          </Text>
        </View>
      ) : null}
      {showChevron ? (
        <Ionicons name="chevron-forward" size={16} color={p.textMuted} />
      ) : null}
    </Wrapper>
  );
}

function StateScreen({
  insetsTop,
  title,
  message,
  onBack,
  primaryLabel,
  onPrimary,
}: {
  insetsTop: number;
  title: string;
  message: string;
  onBack: () => void;
  primaryLabel?: string;
  onPrimary?: () => void;
}) {
  return (
    <View style={[styles.root, { paddingTop: Math.max(insetsTop, 10) }]}>
      <View style={styles.stateWrap}>
        <View style={styles.stateIcon}>
          <Ionicons name="list-outline" size={26} color={gold} />
        </View>
        <Text style={styles.stateTitle}>{title}</Text>
        <Text style={styles.stateText}>{message}</Text>
        <View style={styles.stateActions}>
          {primaryLabel && onPrimary ? (
            <Pressable
              accessibilityRole="button"
              onPress={onPrimary}
              style={({ pressed }) => [styles.statePrimary, pressed && styles.pressed]}
            >
              <Text style={styles.statePrimaryText}>{primaryLabel}</Text>
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            onPress={onBack}
            style={({ pressed }) => [styles.stateSecondary, pressed && styles.pressed]}
          >
            <Text style={styles.stateSecondaryText}>Retour</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

export default function CountingListScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { taskId } = useExecutionParams<{ taskId?: string }>();
  const embedded = useIsEmbeddedExecution();
  const today = todayKey();

  const [task, setTask] = useState<Task | null>(null);
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [expandedList, setExpandedList] = useState(false);
  const [entryFocusTick, setEntryFocusTick] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [reportComment, setReportComment] = useState('');
  const [reportSending, setReportSending] = useState(false);
  const [proofDraft, setProofDraft] = useState<string | null>(null);
  const [proofSaving, setProofSaving] = useState(false);

  const scrollRef = useRef<ScrollView>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /**
   * Référence de l'exécution du jour qui reçoit les nouvelles lignes.
   * `rows` est dans l'ordre de saisie (la plus récente en dernier), comme
   * `countedRows` dans Firestore. L'affichage inverse l'ordre pour placer la
   * dernière ligne ajoutée en haut de « Ma liste ».
   */
  const todayExecutionRef = useRef<{ id: string | null; rows: CountingRow[]; note: string }>({
    id: null,
    rows: [],
    note: '',
  });
  const commentDirtyRef = useRef(false);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 2600);
  }, []);

  useEffect(
    () => () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    },
    [],
  );

  const goBackOr = useCallback(
    (fallback: () => void) => {
      if (router.canGoBack()) router.back();
      else fallback();
    },
    [router],
  );
  const goBack = useCallback(
    () => goBackOr(() => router.replace('/(tabs)/mesling' as never)),
    [goBackOr, router],
  );

  /* ----------------------------- Abonnements ----------------------------- */
  useEffect(() => {
    if (!taskId) {
      setLoading(false);
      setError('Ling introuvable.');
      return undefined;
    }
    setLoading(true);
    setError(null);
    const stopTask = subscribeTaskById(
      taskId,
      (nextTask) => {
        setTask(nextTask ?? null);
        setLoading(false);
        if (!nextTask) setError('Cette Ling est introuvable ou a été supprimée.');
      },
      (serviceError) => {
        setError(serviceError.message);
        setLoading(false);
      },
    );
    const stopExecutions = subscribeExecutionsForTask(
      taskId,
      (nextExecutions) => setExecutions(nextExecutions),
      (serviceError) => setError(serviceError.message),
    );
    return () => {
      stopTask();
      stopExecutions();
    };
  }, [taskId]);

  // Réinitialise l'état local quand on change de Ling.
  useEffect(() => {
    todayExecutionRef.current = { id: null, rows: [], note: '' };
    commentDirtyRef.current = false;
    setReportComment('');
    setExpandedList(false);
    setSheet(null);
    setToast(null);
    setEntryFocusTick(0);
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
  }, [taskId]);

  // Aligne la référence sur les exécutions réelles, sans écraser une ligne
  // qui vient d'être ajoutée et que le snapshot Firestore n'a pas encore rendue.
  useEffect(() => {
    if (!taskId) return;
    const appendable = findAppendableTodayExecution(executions, today);
    const latest = findLatestTodayExecution(executions, today);
    const next = {
      id: appendable?.id ?? null,
      rows: appendable ? [...countedRowsOf(appendable)] : [],
      note: latest?.note ?? appendable?.note ?? '',
    };
    const current = todayExecutionRef.current;
    const staleSnapshot =
      Boolean(current.id) &&
      next.id === current.id &&
      next.rows.length < current.rows.length &&
      isRowPrefix(next.rows, current.rows);
    if (staleSnapshot) {
      todayExecutionRef.current = { ...current, note: next.note || current.note };
    } else {
      todayExecutionRef.current = next;
    }
    if (!commentDirtyRef.current) setReportComment(next.note);
  }, [executions, taskId, today]);

  /* ------------------------------ Données -------------------------------- */
  const layout = useMemo(
    () => resolveCountingLayout(task?.valueConfig),
    [task?.valueConfig],
  );
  const orderedColumns = layout.ordered;
  const summary = useMemo(
    () => summarizeCountingList(executions, today),
    [executions, today],
  );
  const target = Math.max(0, Number(task?.targetValue) || 0);
  const expected = task ? expectedCountingTarget(task) : 0;
  const gap = countingGap(summary.total, expected);
  const percent = countingPercent(summary.total, target);

  const visibleEntries = expandedList
    ? summary.entries
    : summary.entries.slice(0, LIST_PREVIEW_COUNT);
  const hiddenEntriesCount = Math.max(0, summary.entries.length - LIST_PREVIEW_COUNT);
  const reportTodayEntries = summary.todayEntries.slice(0, REPORT_PREVIEW_COUNT);
  const reportRemainingToday = Math.max(
    0,
    summary.todayCount - reportTodayEntries.length,
  );

  /* ----------------------------- Actions -------------------------------- */
  const focusEntry = useCallback(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: true });
    setEntryFocusTick((tick) => tick + 1);
  }, []);

  /* Modification d'une ligne de « Ma liste » (modale du bas). */
  const [editTarget, setEditTarget] = useState<CountingListEntry | null>(null);
  const [editDraft, setEditDraft] = useState<CountingDraft>({});
  const openRowEdit = useCallback((entry: CountingListEntry) => {
    const draft: CountingDraft = {};
    for (const [key, value] of Object.entries(entry.row)) draft[key] = typeof value === 'number' ? String(value) : value;
    if (typeof draft.__date !== 'string' || !draft.__date) draft.__date = entry.date;
    setEditDraft(draft);
    setEditTarget(entry);
  }, []);
  const closeRowEdit = useCallback(() => setEditTarget(null), []);
  const writeRows = useCallback(
    async (entry: CountingListEntry, change: (rows: CountingRow[]) => CountingRow[]) => {
      if (!taskId) return;
      const execution = executions.find((item) => item.id === entry.executionId);
      const current = execution ? countedRowsOf(execution) : [];
      const nextRows = change(current);
      try {
        await updateExecution(taskId, entry.executionId, { countedRows: nextRows, value: nextRows.length });
        if (todayExecutionRef.current.id === entry.executionId) {
          todayExecutionRef.current = { ...todayExecutionRef.current, rows: nextRows };
        }
        setEditTarget(null);
      } catch (writeError) {
        logAppError('CountingListScreen.editRow', writeError);
        Alert.alert('Enregistrement impossible', writeError instanceof Error ? writeError.message : 'Réessayez.');
      }
    },
    [executions, taskId],
  );
  const saveRowEdit = useCallback(() => {
    if (!editTarget) return;
    const missing = orderedColumns.find((column) => column.required && !String(editDraft[column.id] ?? '').trim() && typeof editDraft[column.id] !== 'boolean');
    if (missing) {
      Alert.alert('Champ obligatoire', `Renseignez ${missing.label}.`);
      return;
    }
    const row: CountingRow = {};
    for (const column of orderedColumns) {
      const raw = editDraft[column.id];
      if (typeof raw === 'boolean') row[column.id] = raw;
      else if (column.type === 'number') row[column.id] = String(raw ?? '').trim() === '' ? '' : Number(String(raw).replace(',', '.').replace(/\s/g, '')) || 0;
      else row[column.id] = String(raw ?? '');
    }
    const date = String(editDraft.__date ?? '').trim();
    if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      Alert.alert('Date invalide', 'Format attendu : AAAA-MM-JJ.');
      return;
    }
    row.__date = date;
    row.__observation = String(editDraft.__observation ?? '').trim();
    void writeRows(editTarget, (rows) => rows.map((item, index) => (index === editTarget.rowIndex ? { ...item, ...row } : item)));
  }, [editDraft, editTarget, orderedColumns, writeRows]);
  const deleteRowEdit = useCallback(() => {
    if (!editTarget) return;
    void writeRows(editTarget, (rows) => rows.filter((_, index) => index !== editTarget.rowIndex));
  }, [editTarget, writeRows]);

  /**
   * Ajout d'une ligne validée à la dernière colonne : la ligne part en tête de
   * « Ma liste » (via le snapshot local Firestore) et est persistée dans
   * l'exécution du jour. Un premier ajout crée l'exécution du jour ; les
   * suivants l'étendent via `updateExecution`.
   */
  const handleRowComplete = useCallback(
    (row: CountingRow) => {
      if (!taskId) return;
      const base = todayExecutionRef.current;
      showToast('Élément ajouté : la ligne est ajoutée à la liste.');

      if (base.id) {
        const nextRows = [...base.rows, row];
        todayExecutionRef.current = { ...base, rows: nextRows };
        void updateExecution(taskId, base.id, {
          countedRows: nextRows,
          value: nextRows.length,
          status: 'done',
        }).catch((writeError: unknown) => {
          logAppError('CountingListScreen.addRow', writeError);
          todayExecutionRef.current = base;
          Alert.alert(
            'Enregistrement impossible',
            writeError instanceof Error
              ? `${writeError.message} La ligne n’a pas été enregistrée : saisissez-la à nouveau.`
              : 'La ligne n’a pas été enregistrée : saisissez-la à nouveau.',
          );
        });
        return;
      }

      // Aucune exécution du jour exploitable : on en crée une nouvelle.
      void saveExecution(taskId, {
        date: today,
        createdAt: new Date().toISOString(),
        note: base.note ?? '',
        value: 1,
        countedRows: [row],
        status: 'done',
        trackingType: 'counting_list',
      })
        .then((saved) => {
          if (!todayExecutionRef.current.id) {
            todayExecutionRef.current = { id: saved.id, rows: [row], note: base.note ?? '' };
          }
        })
        .catch((writeError: unknown) => {
          logAppError('CountingListScreen.addRow', writeError);
          Alert.alert(
            'Enregistrement impossible',
            writeError instanceof Error
              ? `${writeError.message} La ligne n’a pas été enregistrée : saisissez-la à nouveau.`
              : 'La ligne n’a pas été enregistrée : saisissez-la à nouveau.',
          );
        });
    },
    [showToast, taskId, today],
  );

  const openReport = useCallback(() => {
    if (!commentDirtyRef.current) {
      setReportComment(todayExecutionRef.current.note ?? '');
    }
    setSheet('report');
  }, []);

  /* Parcours standard : les lignes sont déjà enregistrées une à une, on passe au rapport d'exécution. */
  const standard = !!task && !embedded && usesStandardPath(task);
  const finishStandard = useCallback(() => {
    const id = todayExecutionRef.current.id ?? findLatestTodayExecution(executions, today)?.id;
    if (!id) { Alert.alert('Rien à enregistrer', 'Ajoute d’abord une ligne.'); return; }
    router.replace({ pathname: '/reportDetail', params: { taskId: taskId ?? '', executionId: id, saved: '1' } } as never);
  }, [executions, router, taskId, today]);

  const sendReport = useCallback(async () => {
    if (!taskId || reportSending) return;
    setReportSending(true);
    try {
      const base = todayExecutionRef.current;
      const rows = base.rows;
      const comment = reportComment.trim();
      const status = rows.length > 0 ? ('done' as const) : ('not_done' as const);
      if (base.id) {
        await updateExecution(taskId, base.id, {
          countedRows: rows,
          value: rows.length,
          status,
          note: comment,
          reportStatus: 'saved',
        });
        todayExecutionRef.current = { ...base, note: comment };
      } else {
        const saved = await saveExecution(taskId, {
          date: today,
          note: comment,
          value: rows.length,
          countedRows: rows,
          status,
          trackingType: 'counting_list',
          reportStatus: 'saved',
        });
        todayExecutionRef.current = { id: saved.id, rows, note: comment };
      }
      commentDirtyRef.current = false;
      setSheet(null);
      showToast('Rapport d’exécution enregistré.');
    } catch (sendError) {
      logAppError('CountingListScreen.sendReport', sendError);
      Alert.alert(
        'Envoi impossible',
        sendError instanceof Error ? sendError.message : 'Réessayez.',
      );
    } finally {
      setReportSending(false);
    }
  }, [reportComment, reportSending, showToast, taskId, today]);

  const openProof = useCallback(() => {
    const base = todayExecutionRef.current;
    const source = base.id
      ? executions.find((execution) => execution.id === base.id)
      : findLatestTodayExecution(executions, today);
    setProofDraft(source?.proofImageUri ?? null);
    setSheet('proof');
  }, [executions, today]);

  const saveProof = useCallback(async () => {
    if (!taskId || proofSaving) return;
    setProofSaving(true);
    try {
      const base = todayExecutionRef.current;
      const uploaded =
        proofDraft && !proofDraft.startsWith('http')
          ? await uploadExecutionProofImage(taskId, proofDraft)
          : proofDraft;
      const uri = uploaded ?? null;
      if (!base.id && !uri) {
        setSheet(null);
        return;
      }
      if (base.id) {
        await updateExecution(taskId, base.id, { proofImageUri: uri ?? '' });
      } else if (uri) {
        const saved = await saveExecution(taskId, {
          date: today,
          note: base.note ?? '',
          value: 0,
          countedRows: [],
          status: 'not_done',
          trackingType: 'counting_list',
          proofImageUri: uri,
        });
        todayExecutionRef.current = { ...base, id: saved.id };
      }
      setSheet(null);
      showToast(uri ? 'Photo preuve enregistrée.' : 'Photo preuve retirée.');
    } catch (proofError) {
      logAppError('CountingListScreen.saveProof', proofError);
      Alert.alert(
        'Photo impossible',
        proofError instanceof Error ? proofError.message : 'Réessayez.',
      );
    } finally {
      setProofSaving(false);
    }
  }, [proofDraft, proofSaving, showToast, taskId, today]);

  const closeSheet = useCallback(() => setSheet(null), []);

  const goToDetails = useCallback(() => {
    if (!taskId) return;
    if (task && usesStandardPath(task) && !embedded) { router.dismissTo(dashboardRoute(task) as never); return; }
    router.push(task ? (dashboardRoute(task) as never) : ({ pathname: '/LingDashboardScreen', params: { taskId } } as never));
  }, [embedded, router, task, taskId]);

  const handleMenuAction = useCallback(
    (action: MenuAction) => {
      if (!task) return;
      if (action === 'proof') {
        openProof();
        return;
      }
      if (action === 'guide') {
        setSheet('guide');
        return;
      }
      setSheet(null);
      if (action === 'settings') {
        router.push({
          pathname: '/LingWizardScreen',
          params: { taskId: task.id, mode: 'settings' },
        } as never);
        return;
      }
      if (action === 'advanced') {
        openWindowOptions(task.id);
        return;
      }
      if (action === 'history') {
        router.push({
          pathname: '/TaskDetailParamScreen',
          params: { taskId: task.id, tab: 'history' },
        });
        return;
      }
      if (action === 'calendar') {
        router.push({
          pathname: '/LingCalendarScreen',
          params: { taskId: task.id, initialDate: today },
        });
        return;
      }
      if (action === 'reports') {
        router.push({ pathname: '/LingReportsScreen', params: { taskId: task.id } });
        return;
      }
      if (action === 'note') {
        router.push({
          pathname: '/TaskDetailParamScreen',
          params: { taskId: task.id, tab: 'notes' },
        });
      }
    },
    [openProof, router, task, today],
  );

  /* ------------------------------ Rendu ---------------------------------- */
  if (loading && !task && !error) {
    return (
      <View style={[styles.root, styles.center, { paddingTop: insets.top }]}>
        <ActivityIndicator color={gold} />
      </View>
    );
  }

  if (!taskId || !task) {
    return (
      <StateScreen
        insetsTop={insets.top}
        title="Liste indisponible"
        message={error ?? 'Cette Ling est introuvable ou a été supprimée.'}
        onBack={goBack}
      />
    );
  }

  if (task.trackingType !== 'counting_list') {
    return (
      <StateScreen
        insetsTop={insets.top}
        title="Cette Ling n’est pas une liste comptage"
        message="Ouvrez la vue détaillée pour retrouver ses écrans d’exécution."
        onBack={goBack}
        primaryLabel="Ouvrir la vue détaillée"
        onPrimary={goToDetails}
      />
    );
  }

  const guidePrimary = layout.primary;
  const guideSecondary = [...layout.secondary, ...layout.extras];

  return (
    <View style={styles.root}>
      <View pointerEvents="none" style={styles.topGlow}>
        <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
          <Defs>
            <RadialGradient id="clTopGlow" cx="50%" cy="0%" r="85%">
              <Stop offset="0" stopColor={gold} stopOpacity={0.14} />
              <Stop offset="0.55" stopColor={gold} stopOpacity={0.035} />
              <Stop offset="1" stopColor={gold} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#clTopGlow)" />
        </Svg>
      </View>

      <View style={[styles.header, { paddingTop: Math.max(insets.top, 8) + 4 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Retour"
          onPress={goBack}
          style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
        >
          <Ionicons name="arrow-back" size={22} color={p.text} />
        </Pressable>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            Liste comptage
          </Text>
          <View style={styles.headerSubRow}>
            <View style={styles.headerDot} />
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {task.title}
            </Text>
          </View>
        </View>
        <Text style={styles.headerDate} numberOfLines={1}>
          {formatLongDate(today)}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Plus d’options"
          onPress={() => setSheet('menu')}
          style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
        >
          <Ionicons name="ellipsis-vertical" size={22} color={p.text} />
        </Pressable>
      </View>

      <View style={styles.quickBar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Vue détaillée"
          onPress={goToDetails}
          style={({ pressed }) => [styles.detailsButton, pressed && styles.pressed]}
        >
          <Ionicons name="stats-chart-outline" size={15} color={gold} />
          <Text style={styles.detailsButtonText}>Vue détaillée</Text>
        </Pressable>
        <View style={styles.quickSpacer} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Guide de la saisie"
          onPress={() => setSheet('guide')}
          style={({ pressed }) => [styles.helpButton, pressed && styles.pressed]}
        >
          <Ionicons name="help-circle-outline" size={18} color={gold} />
          <Text style={styles.helpButtonText}>Guide</Text>
        </Pressable>
      </View>

      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Cartes de synthèse */}
        <View style={{ backgroundColor: p.surface, borderColor: p.border, borderRadius: 14, borderWidth: 1, gap: 6, paddingHorizontal: 12, paddingVertical: 9 }}>
          <View style={{ alignItems: 'center', flexDirection: 'row', gap: 8, justifyContent: 'space-between' }}>
            <Text numberOfLines={1} style={{ color: p.text, flex: 1, fontSize: 14, fontWeight: '800' }}>
              {summary.total} lignes
              <Text style={{ color: p.textMuted ?? p.text, fontWeight: '600' }}> · +{summary.todayCount} aujourd’hui</Text>
            </Text>
            <Text style={{ color: gap >= 0 ? gold : warn, fontSize: 12, fontWeight: '800' }}>
              Cible {expected} · {signedNumber(gap)}
            </Text>
          </View>
          <View style={{ backgroundColor: p.border, borderRadius: 3, height: 5, overflow: 'hidden' }}>
            <View style={{ backgroundColor: gold, height: 5, width: `${expected > 0 ? Math.min(100, Math.round((summary.total / expected) * 100)) : 0}%` }} />
          </View>
        </View>

        {/* Saisie séquentielle */}
        <CountingListSequentialEntry
          columns={orderedColumns}
          onComplete={handleRowComplete}
          focusSignal={entryFocusTick}
        />

        {/* Ma liste (cumul des lignes de la Ling) */}
        <View style={styles.listCard}>
          <View style={styles.listHead}>
            <Text style={styles.listTitle}>Ma liste</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Ajouter un : revenir à la saisie"
              onPress={focusEntry}
              style={({ pressed }) => [styles.addOneButton, pressed && styles.pressed]}
            >
              <Ionicons name="add" size={15} color={p.text} />
              <Text style={styles.addOneText}>Ajouter un</Text>
            </Pressable>
          </View>

          {summary.entries.length === 0 ? (
            <View style={styles.emptyList}>
              <Ionicons name="list-outline" size={22} color={p.textMuted} />
              <Text style={styles.emptyTitle}>Aucune ligne pour le moment.</Text>
              <Text style={styles.emptyText}>
                Saisissez une première ligne ci-dessus : elle apparaîtra ici et sera
                enregistrée dans l’exécution du jour.
              </Text>
            </View>
          ) : (
            <>
              {visibleEntries.map((entry, index) => (
                <ListRow
                  key={`${entry.executionId}-${index}`}
                  row={entry.row}
                  ordered={orderedColumns}
                  first={index === 0}
                  onPress={() => openRowEdit(entry)}
                />
              ))}
              {summary.entries.length > LIST_PREVIEW_COUNT ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    expandedList
                      ? 'Réduire la liste'
                      : `Voir les ${hiddenEntriesCount} autres lignes`
                  }
                  onPress={() => setExpandedList((current) => !current)}
                  style={({ pressed }) => [styles.moreRow, pressed && styles.pressed]}
                >
                  <Text style={styles.moreText}>
                    {expandedList
                      ? 'Réduire la liste'
                      : `Voir les ${hiddenEntriesCount} autres lignes`}
                  </Text>
                  <Ionicons
                    name={expandedList ? 'chevron-up' : 'chevron-forward'}
                    size={15}
                    color={p.textMuted}
                  />
                </Pressable>
              ) : null}
            </>
          )}
        </View>
      </ScrollView>

      <View
        style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={standard ? 'Enregistrer' : 'Envoyer rapport'}
          onPress={standard ? finishStandard : openReport}
          style={({ pressed }) => [styles.sendButton, pressed && styles.pressed]}
        >
          <Ionicons name="send" size={17} color={onGold} />
          <Text style={styles.sendButtonText}>{standard ? 'Enregistrer' : 'Envoyer rapport'}</Text>
        </Pressable>
      </View>

      {/* Modifier une ligne (modale du bas) */}
      <Modal visible={editTarget != null} transparent animationType="fade" onRequestClose={closeRowEdit}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.sheetOverlay}>
          <Pressable accessibilityLabel="Fermer" onPress={closeRowEdit} style={styles.backdrop} />
          <View style={[styles.bottomSheet, { paddingBottom: Math.max(insets.bottom, 14) }]}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <View style={styles.sheetHeaderText}>
                <Text style={styles.sheetTitle}>Modifier la ligne</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Fermer" onPress={closeRowEdit} style={({ pressed }) => [styles.sheetClose, pressed && styles.pressed]}>
                <Ionicons name="close" size={20} color={p.text} />
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 420 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between' }}>
              {orderedColumns.map((column) => (
                <View key={column.id} style={{ marginBottom: 2, width: column.type === 'select' && (column.options?.length ?? 0) > 3 ? '100%' : '48.5%' }}>
                  <Text style={{ color: p.textSecondary, fontSize: 12, fontWeight: '700', marginBottom: 3 }}>
                    {column.label}{column.required ? ' *' : ''}
                  </Text>
                  {column.type === 'boolean' ? (
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      {[true, false].map((choice) => {
                        const on = editDraft[column.id] === choice;
                        return (
                          <Pressable key={String(choice)} accessibilityRole="button" accessibilityState={{ selected: on }}
                            onPress={() => setEditDraft((cur) => ({ ...cur, [column.id]: choice }))}
                            style={{ backgroundColor: on ? gold : p.surfaceSecondary, borderColor: on ? gold : p.border, borderRadius: 99, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 8 }}>
                            <Text style={{ color: on ? onGold : p.textSecondary, fontWeight: '700' }}>{choice ? 'Oui' : 'Non'}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  ) : column.type === 'select' && column.options?.length ? (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                      {column.options.map((option) => {
                        const on = editDraft[column.id] === option;
                        return (
                          <Pressable key={option} accessibilityRole="button" accessibilityState={{ selected: on }}
                            onPress={() => setEditDraft((cur) => ({ ...cur, [column.id]: option }))}
                            style={{ backgroundColor: on ? gold : p.surfaceSecondary, borderColor: on ? gold : p.border, borderRadius: 99, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 7 }}>
                            <Text style={{ color: on ? onGold : p.textSecondary, fontWeight: '600' }}>{option}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  ) : (
                    <TextInput
                      accessibilityLabel={column.label}
                      value={String(editDraft[column.id] ?? '')}
                      onChangeText={(value) => setEditDraft((cur) => ({ ...cur, [column.id]: value }))}
                      onSubmitEditing={saveRowEdit}
                      submitBehavior="submit"
                      returnKeyType="done"
                      keyboardType={column.type === 'number' ? 'numeric' : 'default'}
                      placeholderTextColor={p.textMuted}
                      style={{ backgroundColor: p.background, borderColor: p.border, borderRadius: 12, borderWidth: 1, color: p.text, fontSize: 16, minHeight: 42, paddingHorizontal: 12 }}
                    />
                  )}
                </View>
              ))}
              <View style={{ marginBottom: 2, width: '48.5%' }}>
                <Text style={{ color: p.textSecondary, fontSize: 12, fontWeight: '700', marginBottom: 3 }}>Date</Text>
                <DateInput
                  accessibilityLabel="Date de la ligne"
                  value={String(editDraft.__date ?? '')}
                  onChangeText={(value) => setEditDraft((cur) => ({ ...cur, __date: value }))}
                  placeholderTextColor={p.textMuted}
                  style={{ backgroundColor: p.background, borderColor: p.border, borderRadius: 12, borderWidth: 1, color: p.text, fontSize: 16, minHeight: 42, paddingHorizontal: 12 }}
                />
              </View>
              <View style={{ marginBottom: 2, width: '100%' }}>
                <Text style={{ color: p.textSecondary, fontSize: 12, fontWeight: '700', marginBottom: 3 }}>Observation</Text>
                <TextInput
                  accessibilityLabel="Observation"
                  value={String(editDraft.__observation ?? '')}
                  onChangeText={(value) => setEditDraft((cur) => ({ ...cur, __observation: value }))}
                  placeholder="Facultatif"
                  placeholderTextColor={p.textMuted}
                  multiline
                  textAlignVertical="top"
                  style={{ backgroundColor: p.background, borderColor: p.border, borderRadius: 12, borderWidth: 1, color: p.text, fontSize: 20, minHeight: 60, paddingHorizontal: 12, paddingTop: 8 }}
                />
              </View>
              </View>
            </ScrollView>
            <Pressable accessibilityRole="button" accessibilityLabel="Enregistrer la ligne" onPress={saveRowEdit} style={({ pressed }) => [styles.sendButton, { marginTop: 8 }, pressed && styles.pressed]}>
              <Text style={styles.sendButtonText}>Enregistrer</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Supprimer la ligne" onPress={deleteRowEdit} hitSlop={8} style={{ alignSelf: 'center', paddingVertical: 10 }}>
              <Text style={{ color: p.danger, fontSize: 12.5, fontWeight: '600' }}>Supprimer la ligne</Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Menu « Plus » */}
      <Modal
        visible={sheet === 'menu'}
        transparent
        animationType="fade"
        onRequestClose={closeSheet}
      >
        <View style={styles.sheetOverlay}>
          <Pressable
            accessibilityLabel="Fermer le menu"
            onPress={closeSheet}
            style={styles.backdrop}
          />
          <View
            style={[
              styles.bottomSheet,
              { paddingBottom: Math.max(insets.bottom, 14) },
            ]}
          >
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <View style={styles.sheetHeaderText}>
                <Text style={styles.sheetTitle}>Plus d’options</Text>
                <Text style={styles.sheetSubtitle} numberOfLines={1}>
                  {task.title}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Fermer"
                onPress={closeSheet}
                style={({ pressed }) => [styles.sheetClose, pressed && styles.pressed]}
              >
                <Ionicons name="close" size={20} color={p.text} />
              </Pressable>
            </View>
            <ScrollView
              style={styles.menuScroll}
              contentContainerStyle={styles.menuList}
              showsVerticalScrollIndicator={false}
            >
              {MENU_ITEMS.map((item) => (
                <Pressable
                  key={item.key}
                  accessibilityRole="button"
                  accessibilityLabel={item.label}
                  onPress={() => handleMenuAction(item.key)}
                  style={({ pressed }) => [styles.menuItem, pressed && styles.pressed]}
                >
                  <View style={styles.menuItemIcon}>
                    <Ionicons name={item.icon} size={18} color={gold} />
                  </View>
                  <View style={styles.menuItemBody}>
                    <Text style={styles.menuItemLabel}>{item.label}</Text>
                    <Text style={styles.menuItemHint} numberOfLines={2}>
                      {item.hint}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={p.textMuted} />
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Feuille Rapport d'exécution */}
      <Modal
        visible={sheet === 'report'}
        transparent
        animationType="slide"
        onRequestClose={closeSheet}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.reportOverlay}
        >
          <Pressable
            accessibilityLabel="Fermer le rapport"
            onPress={closeSheet}
            style={styles.backdrop}
          />
          <View
            style={[
              styles.reportSheet,
              { paddingBottom: Math.max(insets.bottom, 12) },
            ]}
          >
            <View style={styles.sheetHandle} />
            <ScrollView
              contentContainerStyle={styles.reportContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.reportHeader}>
                <View style={styles.sheetHeaderText}>
                  <Text style={styles.reportTitle}>Rapport d’exécution</Text>
                  <Text style={styles.reportSubtitle} numberOfLines={1}>
                    {task.title}
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Fermer le rapport"
                  onPress={closeSheet}
                  style={({ pressed }) => [styles.reportClose, pressed && styles.pressed]}
                >
                  <Ionicons name="close" size={20} color={p.text} />
                </Pressable>
              </View>

              <View style={styles.reportHero}>
                <View style={styles.reportHeroIcon}>
                  <Ionicons name="person-add-outline" size={20} color={gold} />
                </View>
                <View style={styles.reportHeroBody}>
                  <Text style={styles.reportHeroLabel}>Nbre ajoutées</Text>
                  <Text style={styles.reportHeroValue}>{summary.todayCount}</Text>
                  <View style={styles.reportDatePill}>
                    <Ionicons name="calendar-outline" size={12} color={p.textSecondary} />
                    <Text style={styles.reportDateText}>{formatLongDate(today)}</Text>
                  </View>
                </View>
              </View>

              <View style={styles.reportStats}>
                <View style={styles.reportStat}>
                  <Text style={styles.reportStatLabel}>Total réalisé</Text>
                  <Text style={styles.reportStatValue}>{summary.total}</Text>
                </View>
                <View style={styles.reportStat}>
                  <Text style={styles.reportStatLabel}>Objectif</Text>
                  <Text style={styles.reportStatValue}>{target}</Text>
                </View>
                <View style={styles.reportStat}>
                  <Text style={styles.reportStatLabel}>% Réalisation</Text>
                  <Text style={styles.reportStatValue}>{percent}%</Text>
                </View>
              </View>

              <View style={styles.reportGapRow}>
                <Text style={styles.reportGapText}>
                  Rythme : <Text style={styles.reportGapValue}>{expected}</Text>
                </Text>
                <Text style={styles.reportGapText}>
                  Écart :{' '}
                  <Text
                    style={[
                      styles.reportGapValue,
                      { color: gap >= 0 ? gold : warn },
                    ]}
                  >
                    {signedNumber(gap)}
                  </Text>
                </Text>
              </View>

              <View style={styles.reportListCard}>
                <Text style={styles.reportListTitle}>Liste ajoutée</Text>
                {reportTodayEntries.map((entry, index) => (
                  <ListRow
                    key={`${entry.executionId}-${index}`}
                    row={entry.row}
                    ordered={orderedColumns}
                    first={index === 0}
                    showChevron={false}
                  />
                ))}
                {reportTodayEntries.length === 0 && summary.todayCount === 0 ? (
                  <Text style={styles.reportEmpty}>
                    Aucune ligne ajoutée aujourd’hui.
                  </Text>
                ) : null}
                {reportTodayEntries.length === 0 && summary.todayCount > 0 ? (
                  <Text style={styles.reportEmpty}>
                    Aucune ligne détaillée pour aujourd’hui ({summary.todayCount}{' '}
                    ajoutée{summary.todayCount > 1 ? 's' : ''} sans détail).
                  </Text>
                ) : null}
                {reportRemainingToday > 0 ? (
                  <View style={styles.moreRow}>
                    <Text style={styles.moreText}>
                      … et {reportRemainingToday} autre
                      {reportRemainingToday > 1 ? 's' : ''}
                    </Text>
                  </View>
                ) : null}
              </View>

              <Text style={styles.reportCommentLabel}>Commentaire :</Text>
              <TextInput
                accessibilityLabel="Commentaire du rapport"
                value={reportComment}
                onChangeText={(value) => {
                  setReportComment(value);
                  commentDirtyRef.current = true;
                }}
                placeholder="Ajouter un commentaire (optionnel)"
                placeholderTextColor={p.textMuted}
                multiline
                textAlignVertical="top"
                style={styles.reportCommentInput}
              />

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Envoyer le rapport"
                accessibilityState={{ disabled: reportSending }}
                disabled={reportSending}
                onPress={() => void sendReport()}
                style={({ pressed }) => [
                  styles.sendButton,
                  styles.reportSendButton,
                  (pressed || reportSending) && styles.pressed,
                ]}
              >
                {reportSending ? (
                  <ActivityIndicator color={onGold} size="small" />
                ) : (
                  <Ionicons name="send" size={17} color={onGold} />
                )}
                <Text style={styles.sendButtonText}>
                  {reportSending ? 'Envoi…' : 'Envoyer'}
                </Text>
              </Pressable>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Feuille Photo preuve */}
      <Modal
        visible={sheet === 'proof'}
        transparent
        animationType="slide"
        onRequestClose={closeSheet}
      >
        <View style={styles.sheetOverlay}>
          <Pressable
            accessibilityLabel="Fermer la photo preuve"
            onPress={closeSheet}
            style={styles.backdrop}
          />
          <View
            style={[
              styles.bottomSheet,
              { paddingBottom: Math.max(insets.bottom, 14) },
            ]}
          >
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <View style={styles.sheetHeaderText}>
                <Text style={styles.sheetTitle}>Photo preuve</Text>
                <Text style={styles.sheetSubtitle}>
                  La photo est jointe au rapport d’exécution du jour.
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Fermer"
                onPress={closeSheet}
                style={({ pressed }) => [styles.sheetClose, pressed && styles.pressed]}
              >
                <Ionicons name="close" size={20} color={p.text} />
              </Pressable>
            </View>
            <ExecutionProofPicker
              value={proofDraft}
              onChange={setProofDraft}
              disabled={proofSaving}
            />
            <View style={styles.proofActions}>
              <Pressable
                accessibilityRole="button"
                onPress={closeSheet}
                style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
              >
                <Text style={styles.secondaryButtonText}>Annuler</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Enregistrer la photo preuve"
                accessibilityState={{ disabled: proofSaving }}
                disabled={proofSaving}
                onPress={() => void saveProof()}
                style={({ pressed }) => [
                  styles.primarySmallButton,
                  (pressed || proofSaving) && styles.pressed,
                ]}
              >
                {proofSaving ? (
                  <ActivityIndicator color={onGold} size="small" />
                ) : (
                  <Text style={styles.primarySmallButtonText}>Enregistrer</Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Guide de la saisie (infographie reproduite) */}
      <Modal
        visible={sheet === 'guide'}
        animationType="slide"
        onRequestClose={closeSheet}
      >
        <View
          style={[
            styles.guideRoot,
            {
              paddingTop: Math.max(insets.top, 8) + 4,
              paddingBottom: Math.max(insets.bottom, 10),
            },
          ]}
        >
          <View style={styles.guideHeader}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Fermer le guide"
              onPress={closeSheet}
              style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
            >
              <Ionicons name="close" size={22} color={p.text} />
            </Pressable>
            <View style={styles.headerTitleWrap}>
              <Text style={styles.guideHeaderTitle}>Guide de la saisie</Text>
              <Text style={styles.guideHeaderSub}>Saisie séquentielle intelligente</Text>
            </View>
            <View style={styles.guideHeaderSpacer} />
          </View>

          <ScrollView
            contentContainerStyle={styles.guideContent}
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.guideEyebrow}>GUIDE DE LA SAISIE</Text>
            <Text style={styles.guideTitle}>Saisie séquentielle intelligente</Text>
            <Text style={styles.guideAccent}>
              Une seule zone de saisie pour toutes les colonnes
            </Text>
            <Text style={styles.guideLead}>
              Saisissez les informations successivement dans une seule zone. À chaque{' '}
              <Text style={styles.guideLeadStrong}>Entrée</Text>, la saisie passe
              automatiquement à la colonne suivante.
            </Text>

            <Text style={styles.guideSection}>Informations à saisir</Text>
            <View style={styles.guideCard}>
              <View style={styles.guideFieldsCols}>
                <View style={styles.guideFieldGroup}>
                  <Text style={styles.guideFieldGroupTitle}>
                    Champs principaux (2 max)
                  </Text>
                  {guidePrimary.map((column) => (
                    <View key={column.id} style={styles.guideFieldItem}>
                      <Ionicons name={columnIcon(column)} size={14} color={gold} />
                      <Text style={styles.guideFieldItemText} numberOfLines={2}>
                        {column.label}
                        {column.required ? ' *' : ' (optionnel)'}
                      </Text>
                    </View>
                  ))}
                </View>
                <View style={styles.guideFieldGroup}>
                  <Text style={styles.guideFieldGroupTitle}>
                    Champs secondaires (3 max)
                  </Text>
                  {guideSecondary.map((column) => (
                    <View key={column.id} style={styles.guideFieldItem}>
                      <Ionicons name={columnIcon(column)} size={14} color={gold} />
                      <Text style={styles.guideFieldItemText} numberOfLines={2}>
                        {column.label}
                        {column.required ? ' *' : ' (optionnel)'}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            </View>

            <Text style={styles.guideSection}>Comment ça marche ?</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.guideSteps}
            >
              {orderedColumns.map((column, index) => {
                const isLast = index === orderedColumns.length - 1;
                const caption = isLast
                  ? 'Dernière information saisie, l’élément est créé.'
                  : !column.required
                    ? 'Les champs optionnels peuvent être laissés vides.'
                    : index === 0
                      ? `Saisissez ${column.label.toLowerCase()}.`
                      : 'Appuyez sur Entrée, la saisie passe à la colonne suivante.';
                return (
                  <View key={column.id} style={styles.guideStep}>
                    <View style={styles.guideStepHead}>
                      <View style={styles.guideStepNum}>
                        <Text style={styles.guideStepNumText}>{index + 1}</Text>
                      </View>
                      <View style={styles.guideStepHeadText}>
                        <Text style={styles.guideStepTitle}>Colonne {index + 1}</Text>
                        <Text style={styles.guideStepSub} numberOfLines={1}>
                          {column.label}
                          {column.required ? '' : ' (optionnel)'}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.guideMini}>
                      <View style={styles.guideMiniHandle} />
                      <View style={styles.guideMiniHead}>
                        <Text style={styles.guideMiniAdd}>× Ajouter un élément</Text>
                        <Text style={styles.guideMiniCount}>
                          {index + 1} / {orderedColumns.length}
                        </Text>
                      </View>
                      <View style={styles.guideMiniField}>
                        <Ionicons name={columnIcon(column)} size={13} color={gold} />
                        <Text style={styles.guideMiniFieldText} numberOfLines={1}>
                          {column.label}
                          {column.required ? ' *' : ''}
                        </Text>
                      </View>
                      <View style={styles.guideMiniValue}>
                        <Text style={styles.guideMiniValueText} numberOfLines={1}>
                          {sampleColumnValue(column)}
                        </Text>
                      </View>
                      <View style={styles.guideMiniEnter}>
                        <Text style={styles.guideMiniEnterText}>Appuyez sur Entrée</Text>
                        <Ionicons
                          name="return-down-back-outline"
                          size={11}
                          color={p.textMuted}
                        />
                      </View>
                    </View>
                    <Text style={styles.guideStepCaption}>{caption}</Text>
                  </View>
                );
              })}
              <View style={styles.guideOkBox}>
                <View style={styles.guideOkIcon}>
                  <AliveCheck size={20} color={p.background} />
                </View>
                <Text style={styles.guideOkTitle}>Élément ajouté</Text>
                <Text style={styles.guideOkText}>
                  La ligne est automatiquement ajoutée à la liste.
                </Text>
              </View>
            </ScrollView>

            <Text style={styles.guideSection}>Actions rapides</Text>
            <View style={styles.guideCard}>
              <View style={styles.guideQa}>
                <View style={styles.guideQaIcon}>
                  <Ionicons name="return-down-back-outline" size={15} color={gold} />
                </View>
                <View style={styles.guideQaBody}>
                  <Text style={styles.guideQaTitle}>Entrée</Text>
                  <Text style={styles.guideQaText}>Passer à la colonne suivante</Text>
                </View>
              </View>
              <View style={styles.guideQa}>
                <View style={styles.guideQaIcon}>
                  <Ionicons name="arrow-back" size={15} color={gold} />
                </View>
                <View style={styles.guideQaBody}>
                  <Text style={styles.guideQaTitle}>Retour</Text>
                  <Text style={styles.guideQaText}>Revenir à la colonne précédente</Text>
                </View>
              </View>
              <View style={styles.guideQa}>
                <View style={styles.guideQaIcon}>
                  <Ionicons name="close" size={15} color={gold} />
                </View>
                <View style={styles.guideQaBody}>
                  <Text style={styles.guideQaTitle}>Ignorer (optionnel)</Text>
                  <Text style={styles.guideQaText}>
                    Laisser vide et passer à la suivante
                  </Text>
                </View>
              </View>
              <View style={[styles.guideQa, styles.guideQaLast]}>
                <View style={styles.guideQaIcon}>
                  <AliveCheck size={15} color={gold} />
                </View>
                <View style={styles.guideQaBody}>
                  <Text style={styles.guideQaTitle}>Validation finale</Text>
                  <Text style={styles.guideQaText}>La ligne est créée dans la liste</Text>
                </View>
              </View>
              <Text style={styles.guideRule}>
                Les champs obligatoires bloquent la validation tant qu’ils sont vides ;
                les champs optionnels peuvent être ignorés ou laissés vides.
              </Text>
            </View>

            <View style={styles.guideCallout}>
              <Ionicons name="information-circle-outline" size={18} color={gold} />
              <Text style={styles.guideCalloutText}>
                La même zone de saisie change selon la colonne en cours. Restez
                concentré, on s’occupe de changer de colonne !
              </Text>
            </View>

            <Pressable
              accessibilityRole="button"
              onPress={closeSheet}
              style={({ pressed }) => [styles.guideCloseButton, pressed && styles.pressed]}
            >
              <Text style={styles.guideCloseButtonText}>Fermer le guide</Text>
            </Pressable>
          </ScrollView>
        </View>
      </Modal>

      {toast ? (
        <View
          pointerEvents="none"
          style={[styles.toastWrap, { top: Math.max(insets.top, 8) + 6 }]}
        >
          <View style={styles.toast} accessibilityLiveRegion="polite">
            <Text style={styles.toastText}>{toast}</Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: p.background, flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.72 },
  scroll: { flex: 1 },
  topGlow: { height: 460, left: 0, position: 'absolute', right: 0, top: 0 },

  header: {
    alignItems: 'center',
    alignSelf: 'center',
    flexDirection: 'row',
    gap: 2,
    maxWidth: 560,
    paddingBottom: 6,
    paddingHorizontal: 10,
    width: '100%',
  },
  headerButton: {
    alignItems: 'center',
    borderRadius: 22,
    height: 44,
    justifyContent: 'center',
    width: 40,
  },
  headerTitleWrap: { flex: 1, minWidth: 0 },
  headerTitle: { color: p.text, fontSize: 20, fontWeight: '800', letterSpacing: -0.2 },
  headerSubRow: { alignItems: 'center', flexDirection: 'row', gap: 5, marginTop: 2 },
  headerDot: { backgroundColor: gold, borderRadius: 4, height: 8, width: 8 },
  headerSubtitle: { color: p.textMuted, flexShrink: 1, fontSize: 13 },
  headerDate: {
    color: gold,
    fontSize: 12.5,
    fontWeight: '600',
    marginRight: 2,
    marginLeft: 4,
  },

  quickBar: {
    alignItems: 'center',
    alignSelf: 'center',
    flexDirection: 'row',
    gap: 8,
    maxWidth: 560,
    paddingBottom: 8,
    paddingHorizontal: 14,
    width: '100%',
  },
  quickSpacer: { flex: 1 },
  detailsButton: {
    alignItems: 'center',
    backgroundColor: goldSoft,
    borderColor: goldLine,
    borderRadius: 99,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 6,
    minHeight: 38,
    paddingHorizontal: 13,
  },
  detailsButtonText: { color: gold, fontSize: 12.5, fontWeight: '800' },
  helpButton: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 4,
    minHeight: 38,
    paddingHorizontal: 6,
  },
  helpButtonText: { color: gold, fontSize: 12.5, fontWeight: '700' },

  content: {
    alignSelf: 'center',
    maxWidth: 560,
    paddingBottom: 12,
    paddingHorizontal: 14,
    paddingTop: 2,
    width: '100%',
  },

  kpiRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  kpiCard: {
    backgroundColor: p.surface,
    borderColor: p.border,
    borderRadius: 16,
    borderWidth: 1,
    flex: 1,
    justifyContent: 'space-between',
    minHeight: 92,
    padding: 10,
    paddingBottom: 12,
  },
  kpiHead: { alignItems: 'flex-start', flexDirection: 'row', gap: 5 },
  kpiLabel: { color: p.text, flex: 1, fontSize: 12, fontWeight: '600', lineHeight: 15 },
  kpiValue: {
    color: p.text,
    fontSize: 27,
    fontVariant: ['tabular-nums'],
    fontWeight: '800',
    lineHeight: 30,
    marginTop: 4,
  },
  kpiValueRow: { alignItems: 'baseline', flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  kpiGap: { fontSize: 12, fontWeight: '700' },

  listCard: {
    backgroundColor: p.surface,
    borderColor: p.border,
    borderRadius: 20,
    borderWidth: 1,
    marginBottom: 8,
    paddingBottom: 5,
    paddingHorizontal: 14,
    paddingTop: 13,
  },
  listHead: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  listTitle: { color: p.text, fontSize: 19, fontWeight: '800' },
  addOneButton: {
    alignItems: 'center',
    borderColor: goldLine,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 5,
    minHeight: 42,
    paddingHorizontal: 11,
  },
  addOneText: { color: gold, fontSize: 13, fontWeight: '700' },

  personRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
    minHeight: 60,
    paddingVertical: 10,
  },
  personRowBorder: { borderTopColor: p.border, borderTopWidth: 1 },
  avatar: {
    alignItems: 'center',
    backgroundColor: withAlpha(gold, 0.14),
    borderRadius: 99,
    height: 40,
    justifyContent: 'center',
    width: 40,
  },
  avatarText: { color: gold, fontSize: 14, fontWeight: '800' },
  personText: { flex: 1, minWidth: 0 },
  personName: { color: p.text, fontSize: 16, fontWeight: '700' },
  personMeta: { color: p.textMuted, fontSize: 13, marginTop: 1 },
  personRight: {
    alignSelf: 'stretch',
    borderLeftColor: p.border,
    borderLeftWidth: 1,
    justifyContent: 'center',
    minWidth: 64,
    paddingLeft: 12,
  },
  personRightText: { color: p.textSecondary, fontSize: 13.5, fontWeight: '500' },

  moreRow: {
    alignItems: 'center',
    borderTopColor: p.border,
    borderTopWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    minHeight: 48,
    paddingVertical: 12,
  },
  moreText: { color: p.textSecondary, fontSize: 14, fontWeight: '500' },
  emptyList: {
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 22,
  },
  emptyTitle: { color: p.text, fontSize: 14.5, fontWeight: '700' },
  emptyText: {
    color: p.textMuted,
    fontSize: 12.5,
    lineHeight: 18,
    maxWidth: 280,
    textAlign: 'center',
  },

  footer: {
    alignSelf: 'center',
    maxWidth: 560,
    paddingHorizontal: 14,
    paddingTop: 8,
    width: '100%',
  },
  sendButton: {
    alignItems: 'center',
    backgroundColor: gold,
    borderRadius: 14,
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
    minHeight: 50,
    paddingHorizontal: 16,
  },
  sendButtonText: { color: onGold, fontSize: 15.5, fontWeight: '800', letterSpacing: 0.2 },

  /* Feuilles modales */
  sheetOverlay: {
    backgroundColor: 'rgba(3,8,16,0.68)',
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: { ...StyleSheet.absoluteFillObject },
  bottomSheet: {
    alignSelf: 'center',
    backgroundColor: p.surface,
    borderColor: p.border,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    maxHeight: '88%',
    maxWidth: 560,
    paddingHorizontal: 14,
    paddingTop: 10,
    width: '100%',
  },
  sheetHandle: {
    alignSelf: 'center',
    backgroundColor: p.textMuted,
    borderRadius: 99,
    height: 4,
    marginBottom: 10,
    opacity: 0.5,
    width: 38,
  },
  sheetHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
    marginBottom: 8,
  },
  sheetHeaderText: { flex: 1, minWidth: 0 },
  sheetTitle: { color: p.text, fontSize: 20, fontWeight: '800' },
  sheetSubtitle: { color: p.textMuted, fontSize: 12.5, marginTop: 2 },
  sheetClose: {
    alignItems: 'center',
    backgroundColor: p.surfaceSecondary,
    borderColor: p.border,
    borderRadius: 14,
    borderWidth: 1,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  menuScroll: { flexGrow: 0 },
  menuList: { paddingBottom: 4 },
  menuItem: {
    alignItems: 'center',
    borderTopColor: p.border,
    borderTopWidth: 1,
    flexDirection: 'row',
    gap: 11,
    minHeight: 60,
    paddingVertical: 10,
  },
  menuItemIcon: {
    alignItems: 'center',
    backgroundColor: goldSoft,
    borderColor: goldLine,
    borderRadius: 12,
    borderWidth: 1,
    height: 38,
    justifyContent: 'center',
    width: 38,
  },
  menuItemBody: { flex: 1, minWidth: 0 },
  menuItemLabel: { color: p.text, fontSize: 15, fontWeight: '700' },
  menuItemHint: { color: p.textMuted, fontSize: 12, marginTop: 1 },

  proofActions: { flexDirection: 'row', gap: 8, marginTop: 12 },
  secondaryButton: {
    alignItems: 'center',
    borderColor: p.border,
    borderRadius: 12,
    borderWidth: 1,
    flex: 1,
    height: 48,
    justifyContent: 'center',
  },
  secondaryButtonText: { color: p.text, fontSize: 14, fontWeight: '700' },
  primarySmallButton: {
    alignItems: 'center',
    backgroundColor: gold,
    borderRadius: 12,
    flex: 1,
    height: 48,
    justifyContent: 'center',
  },
  primarySmallButtonText: { color: onGold, fontSize: 14, fontWeight: '800' },

  /* Rapport */
  reportOverlay: {
    backgroundColor: 'rgba(3,8,16,0.68)',
    flex: 1,
    justifyContent: 'flex-end',
  },
  reportSheet: {
    alignSelf: 'center',
    backgroundColor: p.surface,
    borderColor: p.border,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderWidth: 1,
    maxHeight: '94%',
    maxWidth: 560,
    paddingHorizontal: 14,
    paddingTop: 10,
    width: '100%',
  },
  reportContent: { paddingBottom: 8 },
  reportHeader: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
    paddingHorizontal: 2,
  },
  reportTitle: { color: p.text, fontSize: 24, fontWeight: '800', lineHeight: 28 },
  reportSubtitle: { color: p.textMuted, fontSize: 13, marginTop: 2 },
  reportClose: {
    alignItems: 'center',
    backgroundColor: p.surfaceSecondary,
    borderColor: p.border,
    borderRadius: 14,
    borderWidth: 1,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  reportHero: {
    alignItems: 'center',
    backgroundColor: withAlpha(gold, 0.05),
    borderColor: withAlpha(gold, 0.55),
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10,
    padding: 12,
  },
  reportHeroIcon: {
    alignItems: 'center',
    borderColor: goldLine,
    borderRadius: 12,
    borderWidth: 1,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  reportHeroBody: { alignItems: 'center', flex: 1, gap: 2 },
  reportHeroLabel: { color: gold, fontSize: 13, fontWeight: '800' },
  reportHeroValue: { color: p.text, fontSize: 34, fontWeight: '800', lineHeight: 38 },
  reportDatePill: {
    alignItems: 'center',
    backgroundColor: p.surfaceSecondary,
    borderRadius: 10,
    flexDirection: 'row',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  reportDateText: { color: p.textSecondary, fontSize: 12.5, fontWeight: '600' },
  reportStats: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  reportStat: {
    alignItems: 'center',
    backgroundColor: p.surfaceSecondary,
    borderColor: p.border,
    borderRadius: 14,
    borderWidth: 1,
    flex: 1,
    gap: 3,
    paddingHorizontal: 4,
    paddingVertical: 10,
  },
  reportStatLabel: { color: p.textSecondary, fontSize: 12, textAlign: 'center' },
  reportStatValue: { color: p.text, fontSize: 23, fontWeight: '800' },
  reportGapRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
    paddingHorizontal: 4,
  },
  reportGapText: { color: p.textSecondary, fontSize: 14 },
  reportGapValue: { color: p.text, fontSize: 17, fontWeight: '800' },
  reportListCard: {
    backgroundColor: p.surfaceSecondary,
    borderColor: p.border,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 10,
    padding: 12,
    paddingBottom: 4,
  },
  reportListTitle: { color: p.text, fontSize: 16, fontWeight: '600', marginBottom: 4 },
  reportEmpty: {
    color: p.textMuted,
    fontSize: 12.5,
    lineHeight: 18,
    paddingVertical: 6,
  },
  reportCommentLabel: { color: p.textMuted, fontSize: 14, marginBottom: 4, marginTop: 2 },
  reportCommentInput: {
    backgroundColor: p.background,
    borderColor: p.border,
    borderRadius: 12,
    borderWidth: 1,
    color: p.text,
    fontSize: 20,
    minHeight: 84,
    paddingHorizontal: 14,
    paddingVertical: 10,
    textAlignVertical: 'top', fontWeight: '700', },
  reportSendButton: { marginBottom: 4, marginTop: 10 },

  /* Guide */
  guideRoot: { backgroundColor: p.background, flex: 1 },
  guideHeader: {
    alignItems: 'center',
    alignSelf: 'center',
    flexDirection: 'row',
    gap: 8,
    maxWidth: 640,
    paddingBottom: 8,
    paddingHorizontal: 10,
    width: '100%',
  },
  guideHeaderTitle: { color: p.text, fontSize: 17, fontWeight: '800' },
  guideHeaderSub: { color: p.textMuted, fontSize: 12, marginTop: 1 },
  guideHeaderSpacer: { height: 44, width: 40 },
  guideContent: {
    alignSelf: 'center',
    maxWidth: 640,
    paddingBottom: 30,
    paddingHorizontal: 14,
    paddingTop: 4,
    width: '100%',
  },
  guideEyebrow: {
    color: gold,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 4,
  },
  guideTitle: { color: p.text, fontSize: 26, fontWeight: '800', lineHeight: 31 },
  guideAccent: { color: gold, fontSize: 17, fontWeight: '700', marginTop: 4 },
  guideLead: { color: p.textSecondary, fontSize: 14, lineHeight: 20, marginBottom: 16, marginTop: 6 },
  guideLeadStrong: { color: p.text, fontWeight: '800' },
  guideSection: {
    color: gold,
    fontSize: 12.5,
    fontWeight: '800',
    letterSpacing: 0.6,
    marginBottom: 8,
    marginTop: 4,
    textTransform: 'uppercase',
  },
  guideCard: {
    backgroundColor: p.surface,
    borderColor: p.border,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 14,
    padding: 14,
  },
  guideFieldsCols: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  guideFieldGroup: { flexBasis: 130, flexGrow: 1, minWidth: 130 },
  guideFieldGroupTitle: {
    color: p.textSecondary,
    fontSize: 12,
    fontWeight: '800',
    marginBottom: 6,
  },
  guideFieldItem: { alignItems: 'flex-start', flexDirection: 'row', gap: 6, marginBottom: 5 },
  guideFieldItemText: { color: p.text, flex: 1, fontSize: 12.5, fontWeight: '600', lineHeight: 17 },
  guideSteps: { alignItems: 'flex-start', flexDirection: 'row', gap: 8, paddingBottom: 6, paddingRight: 6 },
  guideStep: { width: 176 },
  guideStepHead: { alignItems: 'center', flexDirection: 'row', gap: 8, marginBottom: 8 },
  guideStepNum: {
    alignItems: 'center',
    backgroundColor: gold,
    borderRadius: 99,
    height: 24,
    justifyContent: 'center',
    width: 24,
  },
  guideStepNumText: { color: onGold, fontSize: 12, fontWeight: '800' },
  guideStepHeadText: { flex: 1, minWidth: 0 },
  guideStepTitle: { color: p.text, fontSize: 13, fontWeight: '700' },
  guideStepSub: { color: p.textMuted, fontSize: 12, marginTop: 1 },
  guideMini: {
    backgroundColor: p.background,
    borderColor: p.border,
    borderRadius: 16,
    borderWidth: 1,
    padding: 8,
    paddingBottom: 10,
  },
  guideMiniHandle: {
    alignSelf: 'center',
    backgroundColor: p.border,
    borderRadius: 99,
    height: 4,
    marginBottom: 8,
    width: 36,
  },
  guideMiniHead: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  guideMiniAdd: { color: p.text, fontSize: 12, fontWeight: '600' },
  guideMiniCount: { color: gold, fontSize: 12, fontWeight: '800' },
  guideMiniField: { alignItems: 'center', flexDirection: 'row', gap: 5, marginBottom: 6 },
  guideMiniFieldText: { color: gold, flexShrink: 1, fontSize: 12, fontWeight: '600' },
  guideMiniValue: {
    borderColor: gold,
    borderRadius: 10,
    borderWidth: 1.5,
    minHeight: 42,
    paddingHorizontal: 9,
    paddingVertical: 8,
  },
  guideMiniValueText: { color: p.text, fontSize: 13 },
  guideMiniEnter: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 4,
    justifyContent: 'center',
    marginTop: 9,
  },
  guideMiniEnterText: { color: p.textMuted, fontSize: 12 },
  guideStepCaption: {
    color: p.textMuted,
    fontSize: 12.5,
    lineHeight: 17,
    marginTop: 8,
    textAlign: 'center',
  },
  guideOkBox: {
    alignItems: 'center',
    alignSelf: 'center',
    backgroundColor: p.surface,
    borderColor: p.border,
    borderRadius: 16,
    borderWidth: 1,
    marginLeft: 4,
    padding: 14,
    width: 150,
  },
  guideOkIcon: {
    alignItems: 'center',
    backgroundColor: gold,
    borderRadius: 99,
    height: 40,
    justifyContent: 'center',
    marginBottom: 8,
    width: 40,
  },
  guideOkTitle: { color: p.text, fontSize: 14, fontWeight: '800' },
  guideOkText: {
    color: p.textMuted,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 3,
    textAlign: 'center',
  },
  guideQa: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  guideQaLast: { marginBottom: 8 },
  guideQaIcon: {
    alignItems: 'center',
    backgroundColor: goldSoft,
    borderRadius: 10,
    height: 34,
    justifyContent: 'center',
    width: 34,
  },
  guideQaBody: { flex: 1, minWidth: 0 },
  guideQaTitle: { color: p.text, fontSize: 14, fontWeight: '800' },
  guideQaText: { color: p.textMuted, fontSize: 12.5, lineHeight: 18, marginTop: 1 },
  guideRule: {
    borderTopColor: p.border,
    borderTopWidth: 1,
    color: p.textMuted,
    fontSize: 12.5,
    lineHeight: 18,
    paddingTop: 10,
  },
  guideCallout: {
    alignItems: 'flex-start',
    backgroundColor: withAlpha(gold, 0.12),
    borderColor: goldLine,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    marginBottom: 4,
    marginTop: 2,
    padding: 11,
  },
  guideCalloutText: { color: p.text, flex: 1, fontSize: 13, lineHeight: 19 },
  guideCloseButton: {
    alignItems: 'center',
    borderColor: goldLine,
    borderRadius: 14,
    borderWidth: 1,
    height: 48,
    justifyContent: 'center',
    marginTop: 16,
  },
  guideCloseButtonText: { color: gold, fontSize: 14.5, fontWeight: '800' },

  /* Toast */
  toastWrap: {
    alignItems: 'center',
    left: 0,
    paddingHorizontal: 14,
    position: 'absolute',
    right: 0,
    zIndex: 40,
  },
  toast: {
    backgroundColor: gold,
    borderRadius: 14,
    elevation: 10,
    maxWidth: 520,
    paddingHorizontal: 14,
    paddingVertical: 12,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.35,
    shadowRadius: 18,
    width: '100%',
  },
  toastText: { color: onGold, fontSize: 14, fontWeight: '700' },

  /* États */
  stateWrap: {
    alignItems: 'center',
    alignSelf: 'center',
    gap: 8,
    justifyContent: 'center',
    maxWidth: 420,
    paddingHorizontal: 24,
    paddingVertical: 40,
  },
  stateIcon: {
    alignItems: 'center',
    backgroundColor: goldSoft,
    borderColor: goldLine,
    borderRadius: 22,
    borderWidth: 1,
    height: 54,
    justifyContent: 'center',
    marginBottom: 4,
    width: 54,
  },
  stateTitle: { color: p.text, fontSize: 19, fontWeight: '800', textAlign: 'center' },
  stateText: {
    color: p.textSecondary,
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: 'center',
  },
  stateActions: { flexDirection: 'row', gap: 8, marginTop: 10 },
  statePrimary: {
    alignItems: 'center',
    backgroundColor: gold,
    borderRadius: 12,
    justifyContent: 'center',
    minHeight: 46,
    paddingHorizontal: 16,
  },
  statePrimaryText: { color: onGold, fontSize: 13.5, fontWeight: '800' },
  stateSecondary: {
    alignItems: 'center',
    borderColor: p.border,
    borderRadius: 12,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 46,
    paddingHorizontal: 16,
  },
  stateSecondaryText: { color: p.text, fontSize: 13.5, fontWeight: '700' },
});
