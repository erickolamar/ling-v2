import { areCashierItemsEqual, buildCashierDraftDelta, buildCashierActionHistory, buildCashierReportLines, buildExecutionNoteWithReportLines } from '@/utils/cashierMovements';
import { openWindowOptions } from '@/utils/windowOptionsBus';
import { taskToEditForm } from '@/utils/taskForm';
import { timeToleranceOf } from '@/utils/followLevel';
import { SimpleGate } from '@/components/day/SimpleDashboards';
import { isRuleFrequency, ruleLabel, ruleSpec } from "@/utils/frequencyRules";
import { realizedPointageLines, valuedPointageMetrics, valuedPointageLineValue } from '@/utils/pointageExecution';
import { pointagePeriodStart } from '@/utils/pointageOccurrence';
import { CompactCountingInput, SequentialCountingInput, parseCountingPaste } from '@/components/SequentialCountingInput';
import { NumberOriginSheet, type NumberOrigin } from "@/components/NumberOriginSheet";
import { ExecBar, ExecLine, ExecLines, ExecZone, shortDay } from '@/components/ExecWindow';
import { LingFocusOverview } from '@/components/reports/LingFocusOverview';
import { ExecutionFocusDashboard } from '@/components/reports/ExecutionFocusDashboard';
import { DaysValidatedCard } from '@/components/day/DaysValidated';
import { executionLateMinutes, hasFocusTracking, pointageCalculationUnit } from '@/utils/trackingFocus';
import { uploadExecutionProofImage } from '@/services/taskAssetService';
import { executionRoute } from '@/utils/executionNavigation';
import { FocusButton, FocusGrid, FocusPager } from '@/components/FocusLayout';
import { Ionicons } from "@expo/vector-icons";
import DateTimePicker, {
    DateTimePickerAndroid,
    type DateTimePickerEvent,
} from "@react-native-community/datetimepicker";
import Constants from "expo-constants";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import * as Print from "expo-print";
import { plannedExecutionTimesOnDate } from '@/utils/dailyProgress';
import { RhythmBlock } from '@/components/RhythmBlock';
import { RhythmSheet } from '@/components/RhythmSheet';
import { ProgrammedEntry } from '@/components/ProgrammedEntry';
import { EntrySwitch } from '@/components/EntrySwitch';
import { useEntryChoice } from '@/utils/entryMemory';
import { doneTimesOn, entryTimesOf, entryToleranceOf, openMinOf } from '@/utils/programmedEntry';
import { useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import * as Sharing from "expo-sharing";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ComponentProps } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";

import { AlivePressable as Pressable, AliveValue } from '@/components/kit/Alive';
import { remember, remembered } from '@/utils/lingMemory';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Path, Rect, Text as SvgText } from "react-native-svg";
import { captureRef } from "react-native-view-shot";

import { CashierListInput } from "@/components/CashierListInput";
import { ExecutionProofPicker } from "@/components/ExecutionProofPicker";
import { OptionLink, OptionTab, OptionsSheet } from "@/components/kit/OptionsSheet";
import { executionTiming, formatClock, isSpontaneousExecution, longPressMark, timingLabel } from "@/utils/executionTiming";
import { CashierListInputLegacy } from "@/components/CashierListInputLegacy";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { ListCalculatedDashboard } from "@/components/ListCalculatedDashboard";
import { LoadingState } from "@/components/LoadingState";
import { useAuth } from "@/providers/AuthProvider";
import { subscribeGroups } from "@/services/groupsService";
import {
    deleteExecution,
    replaceExecution,
    saveExecution,
    saveTask,
    subscribeExecutionsForTask,
    subscribeTaskById,
    updateExecution,
    updateTaskValueConfig,
} from "@/services/tasksService";
import { getTaskById } from "@/services/tasksService";
import {
    buildListCalculatedExecutionPrintHtml,
    buildListCalculatedExecutionShareText,
    ensureCashierItemTimestamps,
    ensureUniqueCashierItemIds,
    formatCashierAmount,
    formatTotalAmount,
    formatCashierLabelWithoutPrice,
    formatCashierProductLabel,
    getCashierExecutionTotal,
    getListCalculatedExecutionComment,
    getListCalculatedExecutionReportLines,
    parseCashierPurchase,
    sumCashierExecutionTotals,
} from "@/utils/cashier";
import {
    addDays,
    createId,
    dateKeyToDate,
    dateToKey,
    dateToTimeValue,
    formatChronocomptaNextSessionLabel,
    formatClockTime,
    formatHumanDate,
    formatTimeLabel,
    getChronocomptaNextSessionShiftHours,
    timeValueToDate,
    todayKey,
} from "@/utils/date";
import { computePace } from "@/utils/rhythmPace";
import { CHRONOCOMPTA_SCOPES, chronocomptaScopeRange, type ChronocomptaScope } from "@/utils/chronocomptaScope";
import { GroupageBoard } from "@/components/GroupageBoard";
import { groupedValue, itemsOfGroup, newGroup, readGroups, writeGroups, type Group as LcGroup } from "@/utils/groupage";
import { hasClosureReport, isLingClosed } from "@/utils/lingOutcome";
import { dashboardRoute, usesStandardPath, settingsRoute } from "@/utils/lingActions";
import { quantityUnit } from "@/utils/quantityFacts";
import { cardLook } from "@/components/kit/elevation";
import { logAppError } from "@/utils/logger";
import { activePalette } from "@/utils/activePalette";
import { getTrackingIconName } from "@/utils/trackingIcons";
import {
    chronocomptaTargetModes,
    computeChronocomptaTargetCount,
    countPlannedOccurrences,
    countSimpleTargetOccurrences,
    createTaskFromForm,
    defaultEvolutionSteps,
    getElapsedRhythmTarget,
    getEvolutionRatio,
    getExecutionEffectiveValue,
    getListTypeLabel,
    getPointageModeLabel,
    getShareAccessModeLabel,
    getTrackingTypeDescription,
    getTrackingTypeLabel,
    listTypes,
    normalizeEmailList,
    normalizeTask,
    parseEvolutionStepOptions,
    parseNumberCsv,
    pointageModes,
    shareAccessModes,
    syncSimpleValues,
    trackingTypes,
    type CashierLineItem,
    type ChronocomptaTargetMode,
    type Execution,
    type Group,
    type ExecutionAction,
    type ListType,
    type ShareAccessMode,
    type Task,
    type TaskFormValues,
    type TrackingType,
} from "@/utils/types";
import { PeriodTabs } from '@/components/kit/PeriodTabs';

const screenColors = {
  background: activePalette.background,
  surface: activePalette.surface,
  surfaceMuted: activePalette.surfaceSecondary,
  border: activePalette.border,
  text: activePalette.text,
  subtle: activePalette.textSecondary,
  accent: activePalette.primary,
  divider: activePalette.borderLight,
};

const chronoColors = {
  panel: "#1B181C",
  panelRaised: "#2A242B",
  ring: "#FF2F6D",
  ringMuted: "#543342",
  ringReady: "#E1B72B",
  ringReadyMuted: "#5C4A1E",
  tick: "#5E5961",
  text: activePalette.text,
  subtle: activePalette.textSecondary,
  shadow: "rgba(255,47,109,0.14)",
  readyShadow: "rgba(225,183,43,0.18)",
};

type PickerMode = "startDate" | "endDate" | "reminderTime" | null;
type RepeatWeekday = "lun" | "mar" | "mer" | "jeu" | "ven" | "sam" | "dim";
type ChronocomptaChartMode = "day" | "week" | "month";
type TaskDetailTab = "graphs" | "history" | "notes" | "settings";
const repeatWeekdays: RepeatWeekday[] = [
  "lun",
  "mar",
  "mer",
  "jeu",
  "ven",
  "sam",
  "dim",
];
// Full-page modals rendered inside RN's <Modal> can't reliably read safe
// area insets (via the hook or the native SafeAreaView) on some devices, so
// fall back to Constants.statusBarHeight, which is measured independently
// at launch and always available.
const MODAL_TOP_SAFE_PADDING =
  (Constants.statusBarHeight || (Platform.OS === "ios" ? 47 : 24)) + 12;

function TaskDetailParamScreenOriginal() {
  const [legacyDashboardOpen, setLegacyDashboardOpen] = useState(false);
  const { user } = useAuth();
  const router = useRouter();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { taskId, tab, openExecution, smartValue, smartDate, smartFlow, plannedTime, kb } =
    useLocalSearchParams<{
      taskId: string;
      tab?: string;
      openExecution?: string;
      smartValue?: string;
      smartDate?: string;
      plannedTime?: string;
      smartFlow?: string;
      kb?: string;
    }>();
  const smartFlowValue = Array.isArray(smartFlow) ? smartFlow[0] : smartFlow;
  const smartValueValue = Array.isArray(smartValue) ? smartValue[0] : smartValue;
  const smartDateValue = Array.isArray(smartDate) ? smartDate[0] : smartDate;
  const [task, setTask] = useState<Task | null>(null);
  const [linkedGroup, setLinkedGroup] = useState<Group | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [shareSheetVisible, setShareSheetVisible] = useState(false);
  const [contextMenuVisible, setContextMenuVisible] = useState(false);
  const [shareEmailDraft, setShareEmailDraft] = useState("");
  const [shareAccessModeDraft, setShareAccessModeDraft] =
    useState<ShareAccessMode>("read");
  const [shareSaving, setShareSaving] = useState(false);
  const [activePopover, setActivePopover] = useState<
    | "reminder"
    | "date"
    | "startDate"
    | "repeat"
    | "evolutionStepper"
    | "trackingType"
    | "chronocomptaTargetMode"
    | "listType"
    | "pointageMode"
    | null
  >(null);
  const [activeTab, setActiveTab] = useState<TaskDetailTab>("graphs");
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [pickerMode, setPickerMode] = useState<PickerMode>(null);
  const [simpleDriver, setSimpleDriver] = useState<"target" | "occurrence">(
    "target",
  );
  const [executionNumericValue, setExecutionNumericValue] = useState("0");
  const [executionListValuesText, setExecutionListValuesText] = useState("");
  const [executionCashierItems, setExecutionCashierItems] = useState<
    CashierLineItem[]
  >([]);
  const [executionPointageBaselineItems, setExecutionPointageBaselineItems] =
    useState<CashierLineItem[]>([]);
  const [executionRemovedCashierItems, setExecutionRemovedCashierItems] =
    useState<CashierLineItem[]>([]);
  const [evolutionUndo, setEvolutionUndo] = useState<{ previous: number; label: string } | null>(null);
  const [evolutionReachedAt, setEvolutionReachedAt] = useState<Record<number, string>>({});
  useEffect(() => {
    if (!evolutionUndo) return;
    const timer = setTimeout(() => setEvolutionUndo(null), 6000);
    return () => clearTimeout(timer);
  }, [evolutionUndo]);
  const [executionSelectedEvolutionIndex, setExecutionSelectedEvolutionIndex] =
    useState(0);
  const [executionSaveValue, setExecutionSaveValue] = useState("1");
  const [counterEntryMode, setCounterEntryMode] = useState<"delta" | "absolute">("delta");
  const [counterAmount, setCounterAmount] = useState("1");
  const [counterBaseTotal, setCounterBaseTotal] = useState(0);
  const [executionSaveNote, setExecutionSaveNote] = useState("");
  const [executionProofUri, setExecutionProofUri] = useState<string | null>(null);
  const [countingRows, setCountingRows] = useState<Record<string, string | number | boolean>[]>([]);
  const [countingDraft, setCountingDraft] = useState<Record<string, string | boolean>>({});
  const [countingStep, setCountingStep] = useState(0);
  const [executionExtraValues, setExecutionExtraValues] = useState<Record<string, string>>({});
  const [executionSaveListTitle, setExecutionSaveListTitle] = useState("");
  const [executionSaveDate, setExecutionSaveDate] = useState(todayKey());
  const [plannedExecutionTime, setPlannedExecutionTime] = useState<string>();
  const [preferredDeclaration, setPreferredDeclaration] = useState<'0' | '1'>();
  const [executionSaveDatePickerVisible, setExecutionSaveDatePickerVisible] =
    useState(false);
  const [executionListIncomplete, setExecutionListIncomplete] = useState(false);
  const [listMultipleConfirmVisible, setListMultipleConfirmVisible] =
    useState(false);
  const [executionEvolutionNotes, setExecutionEvolutionNotes] = useState<
    Record<string, string>
  >({});
  const [executionStepNoteSheetIndex, setExecutionStepNoteSheetIndex] =
    useState<number | null>(null);
  const [executionStepNoteDraft, setExecutionStepNoteDraft] = useState("");
  const [executionSaveNoteVisible, setExecutionSaveNoteVisible] =
    useState(false);
  const [executionSaveSheetVisible, setExecutionSaveSheetVisible] =
    useState(false);
  const [executionSaveSheetReadOnly, setExecutionSaveSheetReadOnly] =
    useState(false);
  const [executionSaving, setExecutionSaving] = useState(false);
  const [pcOptionsOpen, setPcOptionsOpen] = useState(false);
  const [lcOptionsOpen, setLcOptionsOpen] = useState(false);
  const [lcBulkRequest, setLcBulkRequest] = useState(0);
  const [lcDisplayOpen, setLcDisplayOpen] = useState(false);
  /* Les réglages d'affichage retenus pour cette Ling (ou pour toutes). */
  const [lcEntryAtBottom, setLcEntryAtBottom] = useState(false);
  const [lcZoneShows, setLcZoneShows] = useState<'total' | 'solde' | 'both'>('total');
  const [lcAmountStyle, setLcAmountStyle] = useState<'auto' | 'full' | 'compact'>('auto');
  /* Occurrence groupée : sous-listes comptées en plus ou en moins. */
  const [lcGroupageOn, setLcGroupageOn] = useState(false);
  const [lcGroups, setLcGroups] = useState<LcGroup[]>([]);
  /* Clavier levé : ✕ et ✓ se masquent pour laisser la place aux lignes. */
  const [lcInputFocused, setLcInputFocused] = useState(false);
  const [lcRetient, setLcRetient] = useState<'solde' | 'total'>('solde');
  const [lcOpenGroup, setLcOpenGroup] = useState<string | null>(null);
  useEffect(() => {
    if (!taskId) return;
    setLcEntryAtBottom(remembered('entryPosition', taskId) === 'bottom');
    setLcZoneShows(remembered('zoneShows', taskId));
    setLcAmountStyle(remembered('amountStyle', taskId));
    setLcGroupageOn(remembered('groupage', taskId) === 'on');
    setLcGroups(readGroups(taskId));
    setLcRetient(remembered('seanceRetient', taskId));
  }, [taskId]);
  const lcSum = (list: CashierLineItem[]) => (lcGroupageOn && lcRetient === 'total' ? groupedValue(list, 'total') : sumCashierExecutionTotals(list));
  const lcOccLabel = (() => {
    if (remembered('occurrenceNaming', taskId) === 'date') return `${(executionSaveDate || todayKey()).slice(8, 10)}/${(executionSaveDate || todayKey()).slice(5, 7)}`;
    const before = new Set(executions.filter((e) => e.trackingType === 'list_calculated' && e.status !== 'pending' && e.date < (executionSaveDate || todayKey())).map((e) => e.date));
    return `Séance ${before.size + 1}`;
  })();
  const [smartSavedExecutionId, setSmartSavedExecutionId] = useState<string | null>(null);
  const [
    pointageCalculationListSetupMode,
    setPointageCalculationListSetupMode,
  ] = useState(false);
  const [
    pointageCalculationListInitializing,
    setPointageCalculationListInitializing,
  ] = useState(false);
  const [chronocomptaNoteModalVisible, setChronocomptaNoteModalVisible] =
    useState(false);
  const [
    chronocomptaPauseNoteModalVisible,
    setChronocomptaPauseNoteModalVisible,
  ] = useState(false);
  const [chronocomptaPauseNoteDraft, setChronocomptaPauseNoteDraft] =
    useState("");
  const [simpleViewMode, setSimpleViewMode] = useState<
    "day" | "week" | "period"
  >("day");
  const [simpleViewAnchor, setSimpleViewAnchor] = useState(todayKey());
  const [historyEditExecution, setHistoryEditExecution] =
    useState<Execution | null>(null);
  const [historyEditValue, setHistoryEditValue] = useState("0");
  const [historyEditNote, setHistoryEditNote] = useState("");
  const [historyEditListTitle, setHistoryEditListTitle] = useState("");
  const [historyEditDate, setHistoryEditDate] = useState(todayKey());
  const [historyEditCashierItems, setHistoryEditCashierItems] = useState<
    CashierLineItem[]
  >([]);
  const [historyEditListValueRows, setHistoryEditListValueRows] = useState<
    string[]
  >([]);
  const [historyEditDatePickerVisible, setHistoryEditDatePickerVisible] =
    useState(false);
  const [historyGrouped, setHistoryGrouped] = useState(false);
  const [expandedHistoryDates, setExpandedHistoryDates] = useState<string[]>(
    [],
  );
  const [expandedHistorySenderGroups, setExpandedHistorySenderGroups] =
    useState<string[]>([]);
  const [chronocomptaElapsed, setChronocomptaElapsed] = useState(0);
  const [chronocomptaCompletedHits, setChronocomptaCompletedHits] = useState(0);
  const [chronocomptaRunning, setChronocomptaRunning] = useState(false);
  const [chronocomptaActionHistory, setChronocomptaActionHistory] = useState<
    ExecutionAction[]
  >([]);
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);
  const [clockTick, setClockTick] = useState(() => Date.now());
  const [durationPickerConfig, setDurationPickerConfig] = useState<{
    title: string;
    field: "chronocomptaStartHours" | "targetValue" | "chronocomptaMinutes";
    mode: "hoursMinutes" | "minutesOnly";
    hours: number;
    minutes: number;
  } | null>(null);
  const [evolutionStepperSheetMode, setEvolutionStepperSheetMode] = useState<
    "create" | "edit" | null
  >(null);
  const [evolutionStepperSelectorVisible, setEvolutionStepperSelectorVisible] =
    useState(false);
  const [evolutionStepperDraftName, setEvolutionStepperDraftName] =
    useState("");
  const [evolutionStepperDraftStepsText, setEvolutionStepperDraftStepsText] =
    useState("");
  const [
    pointageCalculationSettingCashierItems,
    setPointageCalculationSettingCashierItems,
  ] = useState<CashierLineItem[]>([]);
  const autoOpenExecutionHandledRef = useRef(false);

  const legacyListCalculatedMigrationHandledRef = useRef<string | null>(null);
  const executionFloatingActionsBottom = Math.max(
    insets.bottom,
    Platform.OS === "ios" ? 34 : 18,
  );

  useEffect(() => {
    const showSubscription = Keyboard.addListener("keyboardDidShow", () =>
      setIsKeyboardVisible(true),
    );
    const hideSubscription = Keyboard.addListener("keyboardDidHide", () =>
      setIsKeyboardVisible(false),
    );

    return () => {
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      setClockTick(Date.now());
    }, 60_000);

    return () => clearInterval(interval);
  }, []);

  const handleExecutionCashierItemsChange = (nextItems: CashierLineItem[]) => {
    setExecutionCashierItems((currentItems) => {
      const removedItems = currentItems.filter(
        (item) => !nextItems.some((nextItem) => nextItem.id === item.id),
      );

      if (removedItems.length) {
        setExecutionRemovedCashierItems((currentRemoved) =>
          ensureUniqueCashierItemIds([...currentRemoved, ...removedItems]),
        );
      }

      return nextItems;
    });
  };

  const [editorConfig, setEditorConfig] = useState<{
    title: string;
    field: keyof TaskFormValues;
    value: string;
    multiline?: boolean;
    numeric?: boolean;
    customSave?: (value: string) => Promise<void>;
  } | null>(null);
  const chronocomptaStartRef = useRef<number | null>(null);
  const chronocomptaHydratedRef = useRef(false);
  const chronocomptaLastHitsRef = useRef(0);
  const pointageCalculationConfigHydratingRef = useRef(false);
  const pointageCalculationConfigLastSerializedRef = useRef("");
  const pointageCalculationConfigSaveTimeoutRef = useRef<ReturnType<
    typeof setTimeout
  > | null>(null);
  const initialTab = useMemo<TaskDetailTab>(() => {
    const requestedTab = Array.isArray(tab) ? tab[0] : tab;
    if (
      requestedTab === "graphs" ||
      requestedTab === "history" ||
      requestedTab === "notes" ||
      requestedTab === "settings"
    ) {
      return requestedTab;
    }

    return "graphs";
  }, [tab]);
  const kbRequested = (Array.isArray(kb) ? kb[0] : kb) === "1";
  const openExecutionRequested = (() => {
    const requested = Array.isArray(openExecution)
      ? openExecution[0]
      : openExecution;
    return requested === "1" || requested === "true";
  })();

  const normalizedTask = useMemo(
    () => (task ? normalizeTask(task) : null),
    [task],
  );
  /** Pointage calculé : fenêtre d'exécution compacte (date + heure + Options sur la ligne 1, preuve dans Options). */
  const pcCompact = normalizedTask?.trackingType === "pointage_calculation" && !pointageCalculationListSetupMode && !executionSaveSheetReadOnly;
  /** Calcul List : fenêtre d'exécution compacte (nom de la Ling, date, preuve et collage sur une ligne, note et détails dans les Options). */
  const lcCompact = normalizedTask?.trackingType === "list_calculated" && !executionSaveSheetReadOnly;
  /* Design V2 commun aux fenêtres d'exécution : fond de l'écran, barre pleine largeur, pied en barre. */
  const [numberOrigin, setNumberOrigin] = useState<NumberOrigin | null>(null);
  const nbCompact = normalizedTask?.trackingType === "counting_list" && !executionSaveSheetReadOnly;
  const mqWin = lcCompact || pcCompact || nbCompact;
  const [nbOptionsOpen, setNbOptionsOpen] = useState(false);
  const [nbPasteOpen, setNbPasteOpen] = useState(false);
  const [nbPasteText, setNbPasteText] = useState("");
  useEffect(() => {
    if (!normalizedTask || !openExecutionRequested) return;
    if (!['chronocompta', 'chronometer', 'pointage', 'rechute'].includes(normalizedTask.trackingType)) return;
    router.replace(executionRoute(normalizedTask, { openExecution: true }) as never);
  }, [normalizedTask?.id, normalizedTask?.trackingType, openExecutionRequested, router]);

  /* Parcours standard : fermer l'exécution sans enregistrer ramène au tableau de bord, jamais à l'ancien écran. */
  const inStandardFlow = !!normalizedTask && openExecutionRequested && !smartFlowValue && usesStandardPath(normalizedTask);
  const standardSavedRef = useRef(false);
  const standardWasOpenRef = useRef(false);
  useEffect(() => {
    if (!normalizedTask || !openExecutionRequested || smartFlowValue || !usesStandardPath(normalizedTask)) return;
    if (executionSaveSheetVisible) { standardWasOpenRef.current = true; return; }
    if (standardWasOpenRef.current && !standardSavedRef.current) {
      standardWasOpenRef.current = false;
      router.dismissTo({ pathname: "/LingDashboardScreen", params: { taskId: normalizedTask.id, page: "dashboard" } } as never);
    }
  }, [normalizedTask, openExecutionRequested, smartFlowValue, executionSaveSheetVisible, router]);

  /* Calcul list : l'ancien tableau générique ne s'affiche plus jamais — on va au tableau de bord défini. */
  const lcWasOpenRef = useRef(false);
  useEffect(() => {
    if (normalizedTask?.trackingType !== "list_calculated" || inStandardFlow || standardSavedRef.current) return;
    if (executionSaveSheetVisible) { lcWasOpenRef.current = true; return; }
    const noWindowComing = !openExecutionRequested && initialTab === "graphs" && activeTab === "graphs";
    if (lcWasOpenRef.current || noWindowComing) {
      lcWasOpenRef.current = false;
      router.replace({ pathname: "/LingDashboardScreen", params: { taskId: normalizedTask.id, page: "dashboard" } } as never);
    }
  }, [normalizedTask?.id, normalizedTask?.trackingType, executionSaveSheetVisible, openExecutionRequested, initialTab, activeTab, inStandardFlow, router]);

  useEffect(() => {
    if (!normalizedTask || normalizedTask.trackingType !== "valeur_simple") return;
    router.replace({
      pathname: "/ValeurSimpleScreen",
      params: {
        taskId: normalizedTask.id,
        ...(openExecutionRequested ? { openExecution: "1" } : {}),
      },
    });
  }, [normalizedTask?.id, normalizedTask?.trackingType, openExecutionRequested, router]);


  useEffect(() => {
    if (!normalizedTask) {
      setLinkedGroup(null);
      return undefined;
    }
    const stop = subscribeGroups((groups) => {
      setLinkedGroup(
        groups.find(
          (group) =>
            group.sharedTaskId === normalizedTask.id ||
            group.id === normalizedTask.groupId,
        ) ?? null,
      );
    });
    return stop;
  }, [normalizedTask?.id, normalizedTask?.groupId]);

  const currentUserEmail = (user?.email ?? "").trim().toLowerCase();
  const isTaskOwner =
    !normalizedTask?.ownerId || normalizedTask.ownerId === user?.uid;
  const sharedEmails = useMemo(
    () => normalizedTask?.sharedWithEmails ?? [],
    [normalizedTask?.sharedWithEmails],
  );
  const sharedAccessModes = useMemo(
    () => normalizedTask?.sharedWithAccessModes ?? [],
    [normalizedTask?.sharedWithAccessModes],
  );
  const sharedWriteEmails = useMemo(
    () => normalizedTask?.sharedWithWriteEmails ?? [],
    [normalizedTask?.sharedWithWriteEmails],
  );
  const canEditTask =
    Boolean(isTaskOwner) ||
    Boolean(currentUserEmail && sharedWriteEmails.includes(currentUserEmail));
  const canEditSettings = canEditTask;
  const showExecutionFloatingActions =
    canEditTask &&
    !isKeyboardVisible &&
    (normalizedTask?.trackingType === "list_calculated" ||
      normalizedTask?.trackingType === "pointage_calculation" ||
      normalizedTask?.trackingType === "counting_list" ||
      normalizedTask?.trackingType === "evolution");
  const sharedAccessEntries = useMemo(
    () =>
      sharedEmails.map((email, index) => ({
        email,
        mode: sharedAccessModes[index] ?? "read",
      })),
    [sharedAccessModes, sharedEmails],
  );
  const historyEditUsesCashierItems = useMemo(() => {
    if (
      !historyEditExecution ||
      historyEditExecution.trackingType !== "list_calculated"
    ) {
      return false;
    }

    return (
      (historyEditExecution.cashierItems?.length ?? 0) > 0 ||
      (normalizedTask?.valueConfig.listType ?? "single") === "single"
    );
  }, [historyEditExecution, normalizedTask?.valueConfig.listType]);
  const historyEditCanAddListRows = useMemo(() => {
    if (
      !historyEditExecution ||
      historyEditExecution.trackingType !== "list_calculated"
    ) {
      return false;
    }

    return (
      (normalizedTask?.valueConfig.listType ?? "single") === "single" ||
      historyEditExecution.listIncomplete === true
    );
  }, [historyEditExecution, normalizedTask?.valueConfig.listType]);
  const historyEditListValueTotal = useMemo(() => {
    if (
      !historyEditExecution ||
      historyEditExecution.trackingType !== "list_calculated"
    ) {
      return 0;
    }

    if (historyEditUsesCashierItems) {
      return sumCashierExecutionTotals(historyEditCashierItems);
    }

    return parseEditableHistoryListValues(historyEditListValueRows).reduce(
      (total, value) => total + value,
      0,
    );
  }, [
    historyEditCashierItems,
    historyEditExecution,
    historyEditListValueRows,
    historyEditUsesCashierItems,
  ]);
  const historyEditHasChanges = useMemo(() => {
    if (!historyEditExecution) return false;

    if (historyEditDate !== (historyEditExecution.date ?? "")) return true;
    if (historyEditNote !== (historyEditExecution.note ?? "")) return true;

    if (historyEditExecution.trackingType === "list_calculated") {
      if (
        historyEditListTitle !== (historyEditExecution.listTitle ?? "")
      ) {
        return true;
      }

      if (historyEditUsesCashierItems) {
        const baselineCashierItems = ensureUniqueCashierItemIds(
          ensureCashierItemTimestamps(
            historyEditExecution.cashierItems,
            historyEditExecution.createdAt,
          ),
        );
        return (
          JSON.stringify(historyEditCashierItems) !==
          JSON.stringify(baselineCashierItems)
        );
      }

      const baselineListValueRows = (
        historyEditExecution.listValues?.length
          ? historyEditExecution.listValues
          : !historyEditExecution.cashierItems?.length
            ? [historyEditExecution.value]
            : []
      ).map((value) => `${value}`);
      return (
        JSON.stringify(historyEditListValueRows) !==
        JSON.stringify(baselineListValueRows)
      );
    }

    return (
      historyEditValue !==
      String(getExecutionEffectiveValue(historyEditExecution))
    );
  }, [
    historyEditCashierItems,
    historyEditDate,
    historyEditExecution,
    historyEditListTitle,
    historyEditListValueRows,
    historyEditNote,
    historyEditUsesCashierItems,
    historyEditValue,
  ]);

  useEffect(() => {
    navigation.setOptions({
      headerShown: false,
    });
  }, [navigation]);

  useEffect(() => {
    if (!normalizedTask?.id) return;
    setSimpleViewMode("day");
    setSimpleViewAnchor(todayKey());
  }, [normalizedTask?.id]);

  useEffect(() => {
    autoOpenExecutionHandledRef.current = false;
  }, [taskId]);

  useEffect(() => {
    legacyListCalculatedMigrationHandledRef.current = null;
  }, [taskId]);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab, taskId]);

  useEffect(() => {
    if (
      activeTab === "graphs" &&
      normalizedTask?.trackingType === "chronocompta"
    ) {
      setSimpleViewMode("day");
      setSimpleViewAnchor(todayKey());
    }
  }, [activeTab, normalizedTask?.trackingType]);

  useEffect(() => {
    if (!canEditSettings && activeTab === "settings") {
      setActiveTab("graphs");
    }
  }, [activeTab, canEditSettings]);

  useEffect(() => {
    if (!taskId) return;
    const unsubscribe = subscribeTaskById(
      taskId,
      (data) => {
        setTask(data ?? null);
        setLoading(false);
      },
      (serviceError) => {
        logAppError("TaskDetailParamScreen.subscribeTaskById", serviceError);
        setError(serviceError.message);
        setLoading(false);
      },
    );
    return unsubscribe;
  }, [taskId]);

  useEffect(() => {
    if (!taskId) return;
    const unsubscribe = subscribeExecutionsForTask(
      taskId,
      (items) => setExecutions(items),
      (serviceError) =>
        logAppError(
          "TaskDetailParamScreen.subscribeExecutionsForTask",
          serviceError,
        ),
    );
    return unsubscribe;
  }, [taskId]);

  // Legacy cleanup for older multiple list_calculated entries saved before
  // listIncomplete was stored explicitly.
  useEffect(() => {
    if (!normalizedTask) return;
    if (normalizedTask.trackingType !== "list_calculated") return;
    if ((normalizedTask.valueConfig.listType ?? "single") !== "multiple") {
      return;
    }
    if (legacyListCalculatedMigrationHandledRef.current === normalizedTask.id) {
      return;
    }

    const legacyExecutions = executions.filter(
      (execution) =>
        execution.trackingType === "list_calculated" &&
        execution.status === "done" &&
        execution.listIncomplete == null,
    );

    legacyListCalculatedMigrationHandledRef.current = normalizedTask.id;

    if (!legacyExecutions.length) {
      return;
    }

    void Promise.all(
      legacyExecutions.map((execution) =>
        updateExecution(normalizedTask.id, execution.id, {
          listIncomplete: execution.status === "pending",
        }),
      ),
    ).catch((serviceError) => {
      logAppError(
        "TaskDetailParamScreen.legacyListCalculatedMigration",
        serviceError,
      );
      legacyListCalculatedMigrationHandledRef.current = null;
    });
  }, [
    executions,
    normalizedTask?.id,
    normalizedTask?.trackingType,
    normalizedTask?.valueConfig.listType,
  ]);

  const reminderLabel = normalizedTask?.reminders[0]
    ? `Rappel a ${formatTimeLabel(normalizedTask.reminders[0])}`
    : "Ajouter un rappel";
  const isOneTime = normalizedTask?.reporting.frequency === "once";
  const usesSimpleParameters =
    normalizedTask?.trackingType === "simple" ||
    normalizedTask?.trackingType === "list_calculated";
  const startDateLabel = normalizedTask
    ? getStartDateLabel(normalizedTask.startDate)
    : "Ajouter date debut";
  const dueDateLabel = normalizedTask
    ? getDueDateLabel(normalizedTask.endDate)
    : "Ajouter une date d echeance";
  const repeatLabel = normalizedTask
    ? getRepeatLabel(normalizedTask.reporting.frequency)
    : "Repeter";
  const startDateValue = normalizedTask?.startDate
    ? formatHumanDate(normalizedTask.startDate)
    : "Aujourd'hui";
  const dueDateValue = normalizedTask?.endDate
    ? formatHumanDate(normalizedTask.endDate)
    : "Aujourd'hui";
  const durationBadge = normalizedTask
    ? getDurationBadgeLabel(
        normalizedTask.startDate,
        normalizedTask.endDate,
        normalizedTask.reporting.frequency,
        normalizedTask.valueConfig.durationDays,
      )
    : "Duree : 1 jour";
  const repeatValue = normalizedTask
    ? getRepeatValue(normalizedTask.reporting.frequency)
    : "Ponctuelle";
  const reminderValue = normalizedTask?.reminders[0]
    ? formatTimeLabel(normalizedTask.reminders[0])
    : "Aucun";
  const selectedRepeatDays = useMemo(
    () => parseRepeatWeekdays(normalizedTask?.reporting.frequency),
    [normalizedTask?.reporting.frequency],
  );
  const noteLabel = normalizedTask?.description?.trim()
    ? normalizedTask.description
    : "Ajouter une note";
  const createdLabel = normalizedTask
    ? `Creee le ${formatHumanDate(normalizedTask.createdAt)}`
    : "";
  const executionCoverImageUri = normalizedTask?.coverImageUri?.trim() ?? "";
  const executionActionInProgress =
    executionSaving || pointageCalculationListInitializing;
  const { choice: execEntry, set: setExecEntry } = useEntryChoice(normalizedTask);
  const [execFree, setExecFree] = useState(false);
  const [rhythmOpen, setRhythmOpen] = useState(false);
  const programmedSlots = useMemo(() => (normalizedTask && normalizedTask.trackingType === 'execution' && execEntry.type === 'programmee' ? entryTimesOf(normalizedTask) : []), [normalizedTask, execEntry.type]);
  const programmedActive = programmedSlots.length > 0 && !execFree;
  const doneSlotsToday = useMemo(() => doneTimesOn(executions, todayKey()), [executions]);

  useEffect(() => {
    if (normalizedTask?.trackingType !== "pointage_calculation") {
      if (pointageCalculationConfigSaveTimeoutRef.current) {
        clearTimeout(pointageCalculationConfigSaveTimeoutRef.current);
      }
      setPointageCalculationSettingCashierItems([]);
      pointageCalculationConfigLastSerializedRef.current = "";
      return;
    }
    pointageCalculationConfigHydratingRef.current = true;
    const parsed = parsePointageCalculationSettingCashierItems(
      normalizedTask.valueConfig.listItems ?? [],
    );
    setPointageCalculationSettingCashierItems(parsed);
    pointageCalculationConfigLastSerializedRef.current =
      serializePointageCalculationSettingCashierItems(parsed);
  }, [
    normalizedTask?.id,
    normalizedTask?.trackingType,
    normalizedTask?.valueConfig.listItems,
  ]);

  const inlineExecutionSupported = normalizedTask
    ? [
        "simple",
        "execution",
        "valeur_simple",
        "counter",
        "counting_list",
        "chronocompta",
        "list_calculated",
        "pointage_calculation",
        "evolution",
      ].includes(normalizedTask.trackingType)
    : false;
  const hasExecutionFooter =
    inlineExecutionSupported ||
    normalizedTask?.trackingType === "chronometer" ||
    normalizedTask?.trackingType === "pointage";
  const totalValue = executions.reduce(
    (total, item) => total + getExecutionEffectiveValue(item),
    0,
  );
  const countingColumns = (normalizedTask?.valueConfig.countingColumns?.length
    ? normalizedTask.valueConfig.countingColumns
    : [
        { id: "nom", label: "Nom", type: "text" as const, required: true },
        { id: "quartier", label: "Quartier", type: "text" as const },
        { id: "interet", label: "Intérêt", type: "select" as const, options: ["Élevé", "Moyen", "Faible"] },
      ]);
  const latestExecution = executions[0];
  const recentExecutions = executions.slice(0, 6);
  const historyExecutionGroups = useMemo(
    () =>
      executions.reduce<
        {
          date: string;
          items: Execution[];
          total: number;
          senderGroups: {
            senderKey: string;
            senderLabel: string;
            items: Execution[];
            total: number;
          }[];
        }[]
      >((groups, execution) => {
        const senderKey =
          execution.ownerEmail?.trim().toLowerCase() ||
          execution.ownerId ||
          "inconnu";
        const senderLabel = formatExecutionSender(execution);
        const executionValue = getExecutionEffectiveValue(execution);

        let dateGroup = groups.find((group) => group.date === execution.date);
        if (!dateGroup) {
          dateGroup = {
            date: execution.date,
            items: [],
            total: 0,
            senderGroups: [],
          };
          groups.push(dateGroup);
        }

        dateGroup.items.push(execution);
        dateGroup.total += executionValue;

        let senderGroup = dateGroup.senderGroups.find(
          (group) => group.senderKey === senderKey,
        );
        if (!senderGroup) {
          senderGroup = {
            senderKey,
            senderLabel,
            items: [],
            total: 0,
          };
          dateGroup.senderGroups.push(senderGroup);
        }

        senderGroup.items.push(execution);
        senderGroup.total += executionValue;
        return groups;
      }, []),
    [executions],
  );
  const evolutionSteps = useMemo(
    () =>
      normalizedTask?.valueConfig.evolutionSteps?.length
        ? normalizedTask.valueConfig.evolutionSteps
        : [...defaultEvolutionSteps],
    [normalizedTask?.valueConfig.evolutionSteps],
  );
  const evolutionStepOptions = useMemo(
    () => parseEvolutionStepOptions(evolutionSteps),
    [evolutionSteps],
  );
  const evolutionSteppers = useMemo(() => {
    const activeName =
      normalizedTask?.valueConfig.evolutionStepperName ?? "defaut";
    const fromTask = normalizedTask?.valueConfig.evolutionSteppers ?? {};
    const safeFromTask = Object.keys(fromTask).length
      ? fromTask
      : {
          [activeName]: normalizedTask?.valueConfig.evolutionSteps?.length
            ? normalizedTask.valueConfig.evolutionSteps
            : [...defaultEvolutionSteps],
        };
    const names = normalizedTask?.valueConfig.evolutionStepperNames?.length
      ? normalizedTask.valueConfig.evolutionStepperNames
      : Object.keys(safeFromTask);

    const merged = Array.from(new Set([...names, activeName])).reduce<
      Record<string, string[]>
    >((accumulator, name) => {
      const steps = safeFromTask[name]?.length
        ? safeFromTask[name]
        : [...defaultEvolutionSteps];
      accumulator[name] = steps;
      return accumulator;
    }, {});
    return merged;
  }, [
    normalizedTask?.valueConfig.evolutionStepperName,
    normalizedTask?.valueConfig.evolutionStepperNames,
    normalizedTask?.valueConfig.evolutionSteppers,
    normalizedTask?.valueConfig.evolutionSteps,
  ]);
  const todayExecutionValue = useMemo(
    () =>
      executions
        .filter((item) => item.date === todayKey())
        .reduce((total, item) => total + getExecutionEffectiveValue(item), 0),
    [executions],
  );
  const todayListExecutions = useMemo(
    () =>
      executions.filter(
        (item) =>
          item.date === todayKey() && item.trackingType === "list_calculated",
      ),
    [executions],
  );
  const primaryTodayListExecution = todayListExecutions[0];
  const latestListExecution = useMemo(
    () => executions.find((item) => item.trackingType === "list_calculated"),
    [executions],
  );
  const primaryListExecution = primaryTodayListExecution ?? latestListExecution;
  const valuedDate=smartDateValue || todayKey();
  const valuedOccurrence=normalizedTask?.valueConfig.pointageFollowMode==='occurrence';
  const valuedStart=valuedOccurrence?pointagePeriodStart(normalizedTask?.reporting.frequency??'daily',
    normalizedTask?.startDate??valuedDate,valuedDate,true):valuedDate;
  const todayPointageCalculationExecutions=useMemo(()=>executions.filter((item)=>item.trackingType==='pointage_calculation'&&
    item.date>=valuedStart&&item.date<=valuedDate),[executions,valuedStart,valuedDate]);
  const primaryTodayPointageCalculationExecution =
    todayPointageCalculationExecutions[0];
  const latestPointageCalculationExecution = useMemo(
    () =>
      executions.find((item) => item.trackingType === "pointage_calculation"),
    [executions],
  );
  const primaryPointageCalculationExecution =
    primaryTodayPointageCalculationExecution ??
    (valuedOccurrence ? undefined : latestPointageCalculationExecution);
  const pointageCalculationListIsEmpty =
    normalizedTask?.trackingType === "pointage_calculation" &&
    (normalizedTask?.valueConfig?.listItems?.length ?? 0) === 0 &&
    (primaryPointageCalculationExecution?.cashierItems?.length ?? 0) === 0;
  const readOnlyPointageCalculationItems = useMemo(() => {
    const baselineItems =
      primaryPointageCalculationExecution?.cashierItems ?? [];
    if (baselineItems.length) {
      return ensureUniqueCashierItemIds(baselineItems);
    }

    return parsePointageCalculationSettingCashierItems(
      normalizedTask?.valueConfig.listItems ?? [],
    );
  }, [
    normalizedTask?.valueConfig.listItems,
    primaryPointageCalculationExecution?.cashierItems,
  ]);
  useEffect(() => {
    if (!normalizedTask || !canEditTask) return;
    if (activeTab !== "graphs" || executionSaveSheetVisible) return;
    primeExecutionDraft();
  }, [
    activeTab,
    canEditTask,
    executionSaveSheetVisible,
    normalizedTask?.id,
    normalizedTask?.trackingType,
    primaryTodayListExecution?.id,
    primaryTodayPointageCalculationExecution?.id,
    primaryListExecution?.id,
    primaryPointageCalculationExecution?.id,
  ]);
  const pointageCalculationDisplayedItems =
    canEditTask && executionSaveSheetVisible
      ? executionCashierItems
      : readOnlyPointageCalculationItems;
  const todayEvolutionExecutions = useMemo(
    () =>
      executions.filter(
        (item) => item.date === todayKey() && item.trackingType === "evolution",
      ),
    [executions],
  );
  const primaryTodayEvolutionExecution = todayEvolutionExecutions[0];
  const todayListExecutionValue = useMemo(
    () =>
      todayListExecutions.reduce(
        (total, item) => total + getListCalculatedExecutionTotal(item),
        0,
      ),
    [todayListExecutions],
  );
  const executionPreviewValue = useMemo(() => {
    if (!normalizedTask) return 0;

    if (
      normalizedTask.trackingType === "simple" ||
      normalizedTask.trackingType === "execution" ||
      normalizedTask.trackingType === "valeur_simple"
    ) {
      return executionSaveSheetVisible
        ? Math.max(0, Number(executionSaveValue) || 0)
        : 0;
    }
    if (normalizedTask.trackingType === "counter") {
      return executionSaveSheetVisible ? Number(executionNumericValue) || 0 : 0;
    }
    if (normalizedTask.trackingType === "counting_list") {
      return executionSaveSheetVisible ? countingRows.length : 0;
    }
    if (normalizedTask.trackingType === "list_calculated") {
      if (!executionSaveSheetVisible) {
        return 0;
      }
      if ((normalizedTask.valueConfig.listType ?? "single") === "single") {
        return lcSum(executionCashierItems);
      }
      const cashierTotal = lcSum(executionCashierItems);
      if (cashierTotal > 0 || executionCashierItems.length > 0) {
        return cashierTotal;
      }
      return parseNumberCsv(executionListValuesText).reduce(
        (total, item) => total + item,
        0,
      );
    }
    if (normalizedTask.trackingType === "pointage_calculation") {
      return executionSaveSheetVisible
        ? sumPointageCalculationRealizedItems(executionCashierItems)
        : 0;
    }
    if (normalizedTask.trackingType === "evolution") {
      return executionSaveSheetVisible
        ? getEvolutionRatio(executionSelectedEvolutionIndex, evolutionSteps)
        : 0;
    }

    return Number(executionNumericValue) || 0;
  }, [
    countingRows,
    executionCashierItems,
    evolutionSteps,
    executionListValuesText,
    executionNumericValue,
    executionSaveSheetVisible,
    executionSaveValue,
    executionSelectedEvolutionIndex,
    normalizedTask,
    lcGroupageOn,
    lcRetient,
  ]);
  const isSingleListCalculated =
    normalizedTask?.trackingType === "list_calculated" &&
    (normalizedTask.valueConfig.listType ?? "single") === "single";
  const listCalculatedExecutionTotal = useMemo(
    () => lcSum(executionCashierItems),
    [executionCashierItems, lcGroupageOn, lcRetient],
  );
  const listCalculatedListOptions = useMemo(() => {
    const byTitle = new Map<string, { title: string; complete: boolean; source: Execution }>();
    executions.forEach((execution) => {
      if (execution.trackingType !== "list_calculated") return;
      const title = (execution.listeTitre ?? execution.listTitle ?? "").trim();
      if (!title) return;
      const complete = execution.listeStatut === "complete" || (execution.listIncomplete === false && execution.status === "done");
      const current = byTitle.get(title.toLowerCase());
      const stamp = (row:Execution) => row.createdAt || row.date;
      const source = !current || stamp(execution) > stamp(current.source) ? execution : current.source;
      byTitle.set(title.toLowerCase(), { title, source, complete: complete || Boolean(current?.complete) });
    });
    return Array.from(byTitle.values()).sort((left, right) => left.title.localeCompare(right.title));
  }, [executions]);
  const listCalculatedBudgetValue = Math.max(
    0,
    normalizedTask?.targetValue ?? 0,
  );
  const listCalculatedRemainingValue = Math.max(
    0,
    listCalculatedBudgetValue - listCalculatedExecutionTotal,
  );
  const listCalculatedCompletionPercent =
    listCalculatedBudgetValue > 0
      ? Math.min(
          (listCalculatedExecutionTotal / listCalculatedBudgetValue) * 100,
          100,
        )
      : 0;
  const listCalculatedDailyTarget = useMemo(() => {
    if (!normalizedTask) {
      return 0;
    }

    const durationDays = Math.max(
      1,
      normalizedTask.valueConfig.durationDays ??
        getDateRangeDurationDays(
          normalizedTask.startDate,
          normalizedTask.endDate,
        ),
    );

    return listCalculatedBudgetValue > 0
      ? listCalculatedBudgetValue / durationDays
      : 0;
  }, [
    listCalculatedBudgetValue,
    normalizedTask,
    normalizedTask?.endDate,
    normalizedTask?.startDate,
    normalizedTask?.valueConfig.durationDays,
  ]);
  const executionPointageCalculationTotals = useMemo(() => {
    const {planned,value}=valuedPointageMetrics(pointageCalculationDisplayedItems);
    return {realized:value,total:planned};
  },[pointageCalculationDisplayedItems]);
  const executionPointageCalculationSummary = useMemo(() => {
    if (normalizedTask?.trackingType !== "pointage_calculation") return null;
    return getPointageCalculationSummaryStats(
      normalizedTask,
      pointageCalculationDisplayedItems,
    );
  }, [normalizedTask, pointageCalculationDisplayedItems]);
  const executionValuesByDate = useMemo(
    () =>
      executions.reduce<Record<string, number>>((accumulator, item) => {
        accumulator[item.date] =
          (accumulator[item.date] ?? 0) + getExecutionEffectiveValue(item);
        return accumulator;
      }, {}),
    [executions],
  );
  const todaySavedTotal = executionValuesByDate[todayKey()] ?? 0;
  const chronocomptaTodaySavedHits = useMemo(
    () =>
      executions
        .filter(
          (item) =>
            item.date === todayKey() && item.trackingType === "chronocompta",
        )
        .reduce(
          (total, item) => total + (item.chronocomptaHits ?? item.value ?? 0),
          0,
        ),
    [executions],
  );
  const chronocomptaStepMinutes =
    normalizedTask?.valueConfig.chronocomptaMinutes ?? 12;
  const chronocomptaStepSeconds = chronocomptaStepMinutes * 60;
  const chronocomptaHits = chronocomptaCompletedHits;
  const projectedTotal = useMemo(() => {
    if (
      normalizedTask?.trackingType === "simple" ||
      normalizedTask?.trackingType === "execution"
    ) {
      return totalValue + executionPreviewValue;
    }
    if (normalizedTask?.trackingType === "list_calculated") {
      return totalValue - todayListExecutionValue + executionPreviewValue;
    }
    return totalValue - todaySavedTotal + executionPreviewValue;
  }, [
    executionPreviewValue,
    normalizedTask?.trackingType,
    todayListExecutionValue,
    todaySavedTotal,
    totalValue,
  ]);
  const remainingValue = Math.max(
    (normalizedTask?.targetValue ?? 0) - projectedTotal,
    0,
  );
  const simpleProgress = useMemo(() => {
    if (
      !normalizedTask ||
      (normalizedTask.trackingType !== "simple" &&
        normalizedTask.trackingType !== "execution")
    )
      return null;

    const enteredSimpleValue = Math.max(0, Number(executionSaveValue) || 0);
    const startValue = normalizedTask.valueConfig.simpleStartValue ?? 0;
    const globalObjective = Math.max(
      0,
      normalizedTask.targetValue - startValue,
    );
    const durationDays = Math.max(
      1,
      normalizedTask.valueConfig.durationDays ??
        getDateRangeDurationDays(
          normalizedTask.startDate,
          normalizedTask.endDate,
        ),
    );
    const simpleTargetOccurrences = countSimpleTargetOccurrences(
      normalizedTask.startDate,
      normalizedTask.endDate,
    );
    const perOccurrenceTarget =
      simpleTargetOccurrences > 0
        ? Math.max(0, globalObjective / simpleTargetOccurrences)
        : globalObjective;
    const totalCurrentValue = startValue + projectedTotal;
    const globalRemaining = Math.max(
      0,
      normalizedTask.targetValue - totalCurrentValue,
    );
    const daysRemaining = getRemainingDays(todayKey(), normalizedTask.endDate);
    const perDayRemaining =
      daysRemaining > 0 ? globalRemaining / daysRemaining : globalRemaining;
    const remainingOccurrences =
      perOccurrenceTarget > 0
        ? Math.max(0, globalRemaining / perOccurrenceTarget)
        : 0;
    const plannedOccurrences = countPlannedOccurrences(
      normalizedTask.startDate,
      normalizedTask.endDate,
      normalizedTask.reporting.frequency,
    );
    const previewValuesByDate = {
      ...executionValuesByDate,
      [todayKey()]: executionSaveSheetVisible
        ? enteredSimpleValue
        : (executionValuesByDate[todayKey()] ?? 0) + executionPreviewValue,
    };
    const activeRange = resolveSimpleViewRange(
      simpleViewMode,
      simpleViewAnchor,
      normalizedTask.startDate,
      normalizedTask.endDate,
    );
    const chartSeries = buildSimpleSeries({
      mode: simpleViewMode,
      anchorDate: simpleViewAnchor,
      startDate: normalizedTask.startDate,
      endDate: normalizedTask.endDate,
      executionValuesByDate: previewValuesByDate,
    });
    const windowOccurrences = countPlannedOccurrences(
      activeRange.startDate,
      activeRange.endDate,
      normalizedTask.reporting.frequency,
    );
    const selectedWindowTotal = chartSeries.reduce(
      (total, item) => total + item.value,
      0,
    );
    const selectedDateValue = previewValuesByDate[simpleViewAnchor] ?? 0;
    const dailyTarget = Math.max(0, globalObjective / durationDays);
    const windowTarget = Math.max(
      perOccurrenceTarget * Math.max(1, windowOccurrences),
      1,
    );
    const viewTarget = Math.max(
      simpleViewMode === "period"
        ? globalObjective
        : simpleViewMode === "day"
          ? dailyTarget
          : windowTarget,
      1,
    );
    const dayProgressValue =
      executionSaveSheetVisible && simpleViewAnchor === todayKey()
        ? enteredSimpleValue
        : selectedDateValue;
    const rhythmCurrentValue = Math.max(0, totalCurrentValue - startValue);
    const rhythmTarget = getElapsedRhythmTarget(
      normalizedTask,
      new Date(clockTick),
    );
    const rhythmProgressRatio =
      rhythmTarget > 0
        ? rhythmCurrentValue / rhythmTarget
        : rhythmCurrentValue > 0
          ? 1
          : 0;
    const completionRatio = Math.min(
      Math.max(
        simpleViewMode === "day"
          ? rhythmProgressRatio
          : (simpleViewMode === "period"
              ? totalCurrentValue - startValue
              : selectedWindowTotal) / viewTarget,
        0,
      ),
      1,
    );
    const chartMax = Math.max(
      perOccurrenceTarget,
      ...chartSeries.map((item) => item.value),
      1,
    );

    return {
      startValue,
      totalCurrentValue,
      globalRemaining,
      perDayRemaining,
      daysRemaining,
      remainingOccurrences,
      perOccurrenceTarget,
      plannedOccurrences,
      completionRatio,
      chartMax,
      chartSeries,
      selectedWindowTotal,
      selectedDateValue: dayProgressValue,
      globalObjective,
      dailyTarget,
      rhythmTarget,
      windowTarget,
      viewTarget,
    };
  }, [
    executionPreviewValue,
    executionSaveSheetVisible,
    executionSaveValue,
    executionValuesByDate,
    clockTick,
    normalizedTask,
    projectedTotal,
    simpleViewAnchor,
    simpleViewMode,
  ]);
  const chronocomptaProgress = useMemo(() => {
    if (!normalizedTask || normalizedTask.trackingType !== "chronocompta") {
      return null;
    }

    const durationDays = Math.max(
      1,
      normalizedTask.valueConfig.durationDays ??
        getDateRangeDurationDays(
          normalizedTask.startDate,
          normalizedTask.endDate,
        ),
    );
    const configuredDailyTarget = Math.max(
      0,
      (normalizedTask.valueConfig.pointageTarget ?? 0) / durationDays,
    );
    const totalTarget = Math.max(0, configuredDailyTarget * durationDays);
    const effectiveTodayHits = Math.max(
      chronocomptaTodaySavedHits,
      chronocomptaHits,
    );
    const totalCurrentValue = Math.max(
      0,
      totalValue - todaySavedTotal + effectiveTodayHits,
    );
    const globalRemaining = Math.max(0, totalTarget - totalCurrentValue);
    const daysRemaining = getRemainingDays(todayKey(), normalizedTask.endDate);
    const perDayRemaining =
      daysRemaining > 0 ? globalRemaining / daysRemaining : globalRemaining;
    const remainingOccurrences =
      configuredDailyTarget > 0 ? globalRemaining / configuredDailyTarget : 0;

    const previewValuesByDate = {
      ...executionValuesByDate,
      [todayKey()]: effectiveTodayHits,
    };
    const activeRange = resolveSimpleViewRange(
      simpleViewMode,
      simpleViewAnchor,
      normalizedTask.startDate,
      normalizedTask.endDate,
    );
    const chartSeries = buildSimpleSeries({
      mode: simpleViewMode,
      anchorDate: simpleViewAnchor,
      startDate: normalizedTask.startDate,
      endDate: normalizedTask.endDate,
      executionValuesByDate: previewValuesByDate,
    });
    const windowOccurrences = getDateRangeDurationDays(
      activeRange.startDate,
      activeRange.endDate,
    );
    const selectedWindowTotal = chartSeries.reduce(
      (total, item) => total + item.value,
      0,
    );
    const selectedDateValue = previewValuesByDate[simpleViewAnchor] ?? 0;
    const dailyTarget = configuredDailyTarget;
    const windowTarget = Math.max(
      dailyTarget * Math.max(1, windowOccurrences),
      1,
    );
    const viewTarget = Math.max(
      simpleViewMode === "period"
        ? totalTarget
        : simpleViewMode === "day"
          ? dailyTarget
          : windowTarget,
      1,
    );
    const currentViewValue =
      simpleViewMode === "day" ? selectedDateValue : selectedWindowTotal;
    const completionRatio = Math.min(
      Math.max(
        (simpleViewMode === "period" ? totalCurrentValue : currentViewValue) /
          viewTarget,
        0,
      ),
      1,
    );
    const chartMax = Math.max(
      dailyTarget,
      ...chartSeries.map((item) => item.value),
      1,
    );
    const rhythmTarget = getElapsedRhythmTarget(
      normalizedTask,
      new Date(clockTick),
    );

    return {
      startValue: 0,
      totalCurrentValue,
      globalRemaining,
      perDayRemaining,
      daysRemaining,
      remainingOccurrences,
      perOccurrenceTarget: dailyTarget,
      plannedOccurrences: durationDays,
      completionRatio,
      chartMax,
      chartSeries,
      selectedWindowTotal,
      selectedDateValue,
      globalObjective: totalTarget,
      dailyTarget,
      rhythmTarget,
      windowTarget,
      viewTarget,
    };
  }, [
    chronocomptaTodaySavedHits,
    chronocomptaHits,
    executionValuesByDate,
    normalizedTask,
    simpleViewAnchor,
    simpleViewMode,
    clockTick,
    todaySavedTotal,
    totalValue,
  ]);
  const chronocomptaNextSessionShiftHours =
    getChronocomptaNextSessionShiftHours(
      chronocomptaTodaySavedHits +
        chronocomptaHits -
        (chronocomptaProgress?.rhythmTarget ?? 0),
    );
  const chronocomptaCurrentIntervalIndex = Math.max(1, chronocomptaHits + 1);
  const chronocomptaIntervalElapsed = Math.round(chronocomptaElapsed);
  const chronocomptaRemainingSeconds =
    chronocomptaIntervalElapsed <= 0
      ? chronocomptaStepSeconds
      : Math.max(0, chronocomptaStepSeconds - chronocomptaIntervalElapsed);
  const chronocomptaRingProgress =
    chronocomptaStepSeconds > 0
      ? chronocomptaIntervalElapsed / chronocomptaStepSeconds
      : 0;
  const chronocomptaDurationDays = normalizedTask
    ? Math.max(
        1,
        normalizedTask.valueConfig.durationDays ??
          getDateRangeDurationDays(
            normalizedTask.startDate,
            normalizedTask.endDate,
          ),
      )
    : 1;
  const chronocomptaDailyTarget = Math.max(
    0,
    (normalizedTask?.valueConfig.pointageTarget ?? 0) /
      chronocomptaDurationDays,
  );
  const chronocomptaTargetIntervals = Math.max(
    1,
    Math.ceil(chronocomptaDailyTarget || 1),
  );
  const chronocomptaIntervalDots = Array.from(
    { length: chronocomptaTargetIntervals },
    (_, index) => index,
  );
  const chronocomptaRecentActions = chronocomptaActionHistory
    .slice()
    .reverse()
    .slice(0, 6);
  const chronocomptaSessionDurationSeconds =
    chronocomptaHits * chronocomptaStepSeconds +
    Math.round(chronocomptaElapsed);

  useEffect(() => {
    if (normalizedTask?.trackingType !== "chronocompta") {
      chronocomptaHydratedRef.current = false;
      chronocomptaStartRef.current = null;
      chronocomptaLastHitsRef.current = 0;
      setChronocomptaRunning(false);
      setChronocomptaElapsed(0);
      setChronocomptaCompletedHits(0);
      setChronocomptaActionHistory([]);
      return;
    }

    if (chronocomptaHydratedRef.current || chronocomptaRunning) return;

    const todayExecution = executions.find(
      (item) =>
        item.date === todayKey() && item.trackingType === "chronocompta",
    );

    if (!todayExecution) return;

    const savedHits = chronocomptaTodaySavedHits;
    const savedDuration = Math.max(0, todayExecution.durationSeconds ?? 0);
    const partialElapsed =
      savedDuration > savedHits * chronocomptaStepSeconds
        ? savedDuration - savedHits * chronocomptaStepSeconds
        : 0;
    setChronocomptaElapsed(partialElapsed);
    setChronocomptaCompletedHits(savedHits);
    setChronocomptaActionHistory(todayExecution.actionHistory ?? []);
    chronocomptaLastHitsRef.current = savedHits;
    chronocomptaHydratedRef.current = true;
  }, [
    chronocomptaTodaySavedHits,
    chronocomptaRunning,
    chronocomptaStepSeconds,
    executions,
    normalizedTask?.trackingType,
  ]);

  useEffect(() => {
    chronocomptaLastHitsRef.current = chronocomptaHits;
  }, [chronocomptaHits]);

  useEffect(() => {
    if (
      normalizedTask?.trackingType !== "chronocompta" ||
      !chronocomptaRunning
    ) {
      return;
    }

    const interval = setInterval(() => {
      if (!chronocomptaStartRef.current) return;

      const nextElapsed = (Date.now() - chronocomptaStartRef.current) / 1000;
      if (nextElapsed < chronocomptaStepSeconds) {
        setChronocomptaElapsed(nextElapsed);
        return;
      }

      const targetMode =
        normalizedTask.valueConfig.chronocomptaTargetMode ?? "auto";
      const completedCycles = Math.max(
        1,
        Math.floor(nextElapsed / chronocomptaStepSeconds),
      );

      if (targetMode === "auto") {
        const nextHits = chronocomptaLastHitsRef.current + completedCycles;
        const newActions: ExecutionAction[] = [];
        for (
          let milestone = chronocomptaLastHitsRef.current + 1;
          milestone <= nextHits;
          milestone += 1
        ) {
          newActions.push(
            createChronocomptaAction(
              "milestone",
              `Palier atteint: compteur = ${milestone}`,
              milestone,
              milestone * chronocomptaStepSeconds,
            ),
          );
        }
        setChronocomptaCompletedHits(nextHits);
        setChronocomptaActionHistory((current) => [...current, ...newActions]);
        chronocomptaLastHitsRef.current = nextHits;
        const remainingElapsed = nextElapsed % chronocomptaStepSeconds;
        chronocomptaStartRef.current = Date.now() - remainingElapsed * 1000;
        setChronocomptaElapsed(remainingElapsed);
        return;
      }

      const nextHits = chronocomptaLastHitsRef.current + 1;
      setChronocomptaCompletedHits(nextHits);
      setChronocomptaActionHistory((current) => [
        ...current,
        createChronocomptaAction(
          "milestone",
          `Palier atteint: compteur = ${nextHits}`,
          nextHits,
          nextHits * chronocomptaStepSeconds,
        ),
        createChronocomptaAction(
          "pause",
          "Chronocompta mise en pause",
          nextHits,
          nextHits * chronocomptaStepSeconds,
        ),
      ]);
      chronocomptaLastHitsRef.current = nextHits;
      chronocomptaStartRef.current = null;
      setChronocomptaElapsed(0);
      setChronocomptaRunning(false);
    }, 250);

    return () => clearInterval(interval);
  }, [
    chronocomptaRunning,
    chronocomptaStepSeconds,
    chronocomptaTargetIntervals,
    normalizedTask?.trackingType,
    normalizedTask?.valueConfig.chronocomptaTargetMode,
  ]);
  const pickerValue = useMemo(() => {
    if (!normalizedTask) return new Date();
    if (pickerMode === "startDate") {
      return dateKeyToDate(normalizedTask.startDate || todayKey());
    }
    if (pickerMode === "endDate") {
      return dateKeyToDate(normalizedTask.endDate || todayKey());
    }
    return timeValueToDate(normalizedTask.reminders[0] || "08:00");
  }, [normalizedTask, pickerMode]);

  const buildFormValues = useCallback(
    (currentTask: Task): TaskFormValues => ({
      ...taskToEditForm(currentTask),
      id: currentTask.id,
      coverImageUri: currentTask.coverImageUri ?? "",
      title: currentTask.title,
      description: currentTask.description,
      startDate: currentTask.startDate,
      endDate: currentTask.endDate,
      targetValue: String(currentTask.targetValue),
      reminders: currentTask.reminders[0] ?? "",
      subGoals: currentTask.subGoals.join(", "),
      reportingFrequency: currentTask.reporting.frequency,
      reportingFrequencyPreset: [
        "daily",
        "weekly",
        "monthly",
        "custom",
      ].includes(currentTask.reporting.frequency)
        ? (currentTask.reporting
            .frequency as TaskFormValues["reportingFrequencyPreset"])
        : "custom",
      reportingNotes: currentTask.reporting.notes,
      trackingType: currentTask.trackingType,
      simpleStartValue: String(currentTask.valueConfig.simpleStartValue ?? 0),
      durationDays: String(
        currentTask.valueConfig.durationDays ??
          getDateRangeDurationDays(currentTask.startDate, currentTask.endDate),
      ),
      chronocomptaMinutes: String(
        currentTask.valueConfig.chronocomptaMinutes ?? 12,
      ),
      chronocomptaStartHours: String(
        currentTask.valueConfig.chronocomptaStartHours ?? 0,
      ),
      chronocomptaTargetMode:
        currentTask.valueConfig.chronocomptaTargetMode ?? "auto",
      pointageMode: currentTask.valueConfig.pointageMode ?? "count",
      pointageTarget: String(
        currentTask.valueConfig.pointageTarget ?? currentTask.targetValue,
      ),
      listType: currentTask.valueConfig.listType ?? "single",
      listItems: currentTask.valueConfig.listItems?.join(", ") ?? "",
      evolutionSteps:
        currentTask.valueConfig.evolutionSteps?.join(", ") ??
        defaultEvolutionSteps.join(", "),
      evolutionStepperName:
        currentTask.valueConfig.evolutionStepperName ?? "defaut",
      evolutionStepperNames:
        currentTask.valueConfig.evolutionStepperNames?.join(", ") ?? "defaut",
      evolutionSteppersData: JSON.stringify(
        currentTask.valueConfig.evolutionSteppers ?? {
          [currentTask.valueConfig.evolutionStepperName ?? "defaut"]:
            currentTask.valueConfig.evolutionSteps?.length
              ? currentTask.valueConfig.evolutionSteps
              : [...defaultEvolutionSteps],
        },
      ),
      simpleValueMode:
        currentTask.trackingType === "simple"
          ? "number"
          : (currentTask.valueConfig.simpleValueMode ?? "number"),
      status: currentTask.status,
      groupId: currentTask.groupId ?? "",
      parentTaskId: currentTask.parentTaskId ?? "",
      sharedWithEmails: currentTask.sharedWithEmails?.join(", ") ?? "",
      sharedWithAccessModesData: JSON.stringify(
        currentTask.sharedWithAccessModes ??
          currentTask.sharedWithEmails?.map(() => "read") ??
          [],
      ),
    }),
    [],
  );

  const buildOptimisticTask = useCallback(
    (currentTask: Task, patch: Partial<TaskFormValues>) => {
      const mergedForm = { ...buildFormValues(currentTask), ...patch };
      const optimisticTask = createTaskFromForm(mergedForm);

      return normalizeTask({
        ...currentTask,
        ...optimisticTask,
        id: currentTask.id,
        ownerId: currentTask.ownerId,
        createdAt: currentTask.createdAt,
      });
    },
    [buildFormValues],
  );

  useEffect(() => {
    if (!normalizedTask || !usesSimpleParameters) return;
    const synced = syncSimpleValues({
      startDate: normalizedTask.startDate,
      endDate: normalizedTask.endDate,
      frequency: normalizedTask.reporting.frequency,
      simpleStartValue: String(
        normalizedTask.valueConfig.simpleStartValue ?? 0,
      ),
      targetValue: String(normalizedTask.targetValue),
      pointageTarget: String(
        normalizedTask.valueConfig.pointageTarget ?? normalizedTask.targetValue,
      ),
      driver: simpleDriver,
    });

    const nextTarget = Number(synced.targetValue);
    const nextOccurrence = Number(synced.pointageTarget);

    if (
      nextTarget === normalizedTask.targetValue &&
      nextOccurrence ===
        (normalizedTask.valueConfig.pointageTarget ??
          normalizedTask.targetValue)
    ) {
      return;
    }

    void (async () => {
      const savedTask = await saveTask({
        ...buildFormValues(normalizedTask),
        targetValue: synced.targetValue,
        pointageTarget: synced.pointageTarget,
      });
      setTask((current) => {
        if (!current) return normalizeTask(savedTask);
        return normalizeTask({
          ...current,
          ...savedTask,
          valueConfig: {
            ...current.valueConfig,
            ...savedTask.valueConfig,
          },
          reporting: {
            ...current.reporting,
            ...savedTask.reporting,
          },
        });
      });
    })().catch((serviceError) => {
      logAppError("TaskDetailParamScreen.syncSimpleValues", serviceError);
    });
  }, [buildFormValues, normalizedTask, simpleDriver, usesSimpleParameters]);

  const patchTask = useCallback(
    async (
      patch: Partial<TaskFormValues>,
      options?: { keepPopover?: boolean },
    ) => {
      if (!normalizedTask) return;
      if (!canEditTask) {
        Alert.alert(
          "Acces refuse",
          "Cette Ling est en lecture seule pour votre compte.",
        );
        return;
      }

      try {
        setTask((current) =>
          current ? buildOptimisticTask(current, patch) : current,
        );
        const form = buildFormValues(normalizedTask);
        const savedTask = await saveTask({ ...form, ...patch });
        setTask((current) => {
          if (!current) return normalizeTask(savedTask);
          return normalizeTask({
            ...current,
            ...savedTask,
            valueConfig: {
              ...current.valueConfig,
              ...savedTask.valueConfig,
            },
            reporting: {
              ...current.reporting,
              ...savedTask.reporting,
            },
          });
        });
        if (!options?.keepPopover) {
          setActivePopover(null);
        }
      } catch (serviceError) {
        logAppError("TaskDetailParamScreen.patchTask", serviceError);
        Alert.alert(
          "Erreur",
          serviceError instanceof Error
            ? serviceError.message
            : "Modification impossible.",
        );
      }
    },
    [buildFormValues, buildOptimisticTask, canEditTask, normalizedTask],
  );

  const handleChangeExecutionCoverImage = async () => {
    if (!normalizedTask || !canEditTask) return;

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      base64: true,
      quality: 0.9,
    });

    if (result.canceled || !result.assets.length) return;
    const selectedAsset = result.assets[0];
    const nextUri = selectedAsset?.uri?.trim();
    if (!nextUri) return;
    const shareableUri =
      selectedAsset?.base64 && nextUri.startsWith("file:")
        ? `data:image/jpeg;base64,${selectedAsset.base64}`
        : nextUri;

    try {
      const form = buildFormValues(normalizedTask);
      const payload: TaskFormValues = {
        ...form,
        coverImageUri: shareableUri,
      };
      const savedTask = await saveTask(payload);
      setTask((current) => {
        if (!current) return normalizeTask(savedTask);
        return normalizeTask({
          ...current,
          ...savedTask,
          valueConfig: {
            ...current.valueConfig,
            ...savedTask.valueConfig,
          },
          reporting: {
            ...current.reporting,
            ...savedTask.reporting,
          },
        });
      });
    } catch (serviceError) {
      logAppError(
        "TaskDetailParamScreen.handleChangeExecutionCoverImage",
        serviceError,
      );
      Alert.alert(
        "Erreur",
        serviceError instanceof Error
          ? serviceError.message
          : "Modification impossible.",
      );
    }
  };

  const handleRemoveExecutionCoverImage = async () => {
    if (!normalizedTask || !canEditTask) return;
    try {
      const form = buildFormValues(normalizedTask);
      const payload: TaskFormValues = {
        ...form,
        coverImageUri: "",
      };
      const savedTask = await saveTask(payload);
      setTask((current) => {
        if (!current) return normalizeTask(savedTask);
        return normalizeTask({
          ...current,
          ...savedTask,
          valueConfig: {
            ...current.valueConfig,
            ...savedTask.valueConfig,
          },
          reporting: {
            ...current.reporting,
            ...savedTask.reporting,
          },
        });
      });
    } catch (serviceError) {
      logAppError(
        "TaskDetailParamScreen.handleRemoveExecutionCoverImage",
        serviceError,
      );
      Alert.alert(
        "Erreur",
        serviceError instanceof Error
          ? serviceError.message
          : "Suppression impossible.",
      );
    }
  };

  const handleOpenExecutionCoverMenu = () => {
    if (!canEditTask) return;
    Alert.alert("Photo du ling", undefined, [
      {
        text: executionCoverImageUri
          ? "Modifier la photo"
          : "Charger une photo",
        onPress: () => void handleChangeExecutionCoverImage(),
      },
      ...(executionCoverImageUri
        ? [
            {
              text: "Supprimer la photo",
              style: "destructive" as const,
              onPress: () => void handleRemoveExecutionCoverImage(),
            },
          ]
        : []),
      { text: "Annuler", style: "cancel" },
    ]);
  };

  useEffect(() => {
    if (normalizedTask?.trackingType !== "pointage_calculation") return;
    if (pointageCalculationConfigHydratingRef.current) {
      pointageCalculationConfigHydratingRef.current = false;
      return;
    }

    const serialized = serializePointageCalculationSettingCashierItems(
      pointageCalculationSettingCashierItems,
    );
    if (serialized === pointageCalculationConfigLastSerializedRef.current) {
      return;
    }

    if (pointageCalculationConfigSaveTimeoutRef.current) {
      clearTimeout(pointageCalculationConfigSaveTimeoutRef.current);
    }

    pointageCalculationConfigSaveTimeoutRef.current = setTimeout(() => {
      if (normalizedTask?.trackingType !== "pointage_calculation") return;
      pointageCalculationConfigLastSerializedRef.current = serialized;
      void patchTask({ listItems: serialized }, { keepPopover: true });
    }, 350);

    return () => {
      if (pointageCalculationConfigSaveTimeoutRef.current) {
        clearTimeout(pointageCalculationConfigSaveTimeoutRef.current);
      }
    };
  }, [
    normalizedTask?.trackingType,
    pointageCalculationSettingCashierItems,
    patchTask,
  ]);

  const openInlineEditor = ({
    title,
    field,
    value,
    multiline,
    numeric,
    customSave,
    keepPopover,
  }: {
    title: string;
    field: keyof TaskFormValues;
    value: string;
    multiline?: boolean;
    numeric?: boolean;
    customSave?: (value: string) => Promise<void>;
    keepPopover?: boolean;
  }) => {
    if (!keepPopover) {
      setActivePopover(null);
    }
    setEditorConfig({ title, field, value, multiline, numeric, customSave });
  };

  const applyReportingFrequency = async (
    frequency: string,
    preset?: TaskFormValues["reportingFrequencyPreset"],
  ) => {
    if (!normalizedTask) return;

    setTask((current) =>
      current
        ? normalizeTask({
            ...current,
            reporting: {
              ...current.reporting,
              frequency,
            },
          })
        : current,
    );

    await patchTask({
      reportingFrequencyPreset:
        preset ??
        (["daily", "weekly", "monthly", "custom"].includes(frequency)
          ? (frequency as TaskFormValues["reportingFrequencyPreset"])
          : "custom"),
      reportingFrequency: frequency,
    });
  };

  const applyDurationDays = async (rawValue: string) => {
    if (!normalizedTask) return;

    const durationDays = Math.max(1, Number(rawValue) || 0);
    if (!Number.isFinite(durationDays) || durationDays <= 0) {
      Alert.alert("Validation", "Renseignez une duree valide en jours.");
      return;
    }

    const computedEndDate = addDays(normalizedTask.startDate, durationDays - 1);

    setTask((current) =>
      current
        ? normalizeTask({
            ...current,
            endDate: computedEndDate,
            valueConfig: {
              ...current.valueConfig,
              durationDays,
            },
          })
        : current,
    );

    await patchTask({
      endDate: computedEndDate,
      durationDays: String(durationDays),
    });
  };

  const toggleRepeatWeekday = async (day: RepeatWeekday) => {
    const currentDays = parseRepeatWeekdays(
      normalizedTask?.reporting.frequency,
    );
    const nextDays = currentDays.includes(day)
      ? currentDays.filter((item) => item !== day)
      : [...currentDays, day].sort(
          (left, right) =>
            repeatWeekdays.indexOf(left) - repeatWeekdays.indexOf(right),
        );
    const safeDays = nextDays.length ? nextDays : ["lun"];
    await applyReportingFrequency(`weekdays:${safeDays.join(",")}`, "custom");
  };

  const handleSaveEditor = async () => {
    if (!editorConfig) return;
    try {
      if (editorConfig.customSave) {
        await editorConfig.customSave(editorConfig.value);
      } else {
        await patchTask({
          [editorConfig.field]: editorConfig.value,
        } as Partial<TaskFormValues>);
      }
      setEditorConfig(null);
    } catch (serviceError) {
      logAppError("TaskDetailParamScreen.handleSaveEditor", serviceError);
      Alert.alert(
        "Erreur",
        serviceError instanceof Error
          ? serviceError.message
          : "Modification impossible.",
      );
    }
  };

  const handleSaveDurationPicker = async () => {
    if (!durationPickerConfig) return;

    const patch: Partial<TaskFormValues> =
      durationPickerConfig.mode === "hoursMinutes"
        ? {
            [durationPickerConfig.field]: formatDurationHoursValue(
              durationPickerConfig.hours,
              durationPickerConfig.minutes,
            ),
          }
        : {
            chronocomptaMinutes: String(
              Math.max(1, durationPickerConfig.minutes),
            ),
          };

    await patchTask(patch);
    setDurationPickerConfig(null);
  };

  const applyChronocomptaElapsed = (nextElapsed: number) => {
    const safeElapsed = Math.max(0, nextElapsed);
    setChronocomptaElapsed(safeElapsed);
    if (chronocomptaRunning) {
      chronocomptaStartRef.current = Date.now() - safeElapsed * 1000;
    } else {
      chronocomptaStartRef.current = null;
    }
  };

  const handleChronocomptaStartPause = () => {
    if (normalizedTask?.trackingType !== "chronocompta") return;

    if (chronocomptaRunning) {
      setChronocomptaPauseNoteDraft("");
      setChronocomptaPauseNoteModalVisible(true);
      return;
    }

    const totalDurationSeconds =
      chronocomptaHits * chronocomptaStepSeconds +
      Math.round(chronocomptaElapsed);

    chronocomptaStartRef.current = Date.now() - chronocomptaElapsed * 1000;
    setChronocomptaRunning(true);
    setChronocomptaActionHistory((current) => [
      ...current,
      createChronocomptaAction(
        "start",
        "Chronocompta demarree",
        chronocomptaHits,
        totalDurationSeconds,
      ),
    ]);
  };

  const handleChronocomptaReset = () => {
    setChronocomptaRunning(false);
    applyChronocomptaElapsed(0);
    chronocomptaLastHitsRef.current = 0;
    setChronocomptaCompletedHits(0);
    setChronocomptaActionHistory((current) => [
      ...current,
      createChronocomptaAction("reset", "Chronocompta reinitialisee", 0, 0),
    ]);
  };

  const confirmChronocomptaPause = () => {
    if (normalizedTask?.trackingType !== "chronocompta") return;
    if (executionSaving) return;

    const totalDurationSeconds =
      chronocomptaHits * chronocomptaStepSeconds +
      Math.round(chronocomptaElapsed);
    const pauseLabel =
      chronocomptaPauseNoteDraft.trim() || "Chronocompta mise en pause";
    const nextHistory = [
      ...chronocomptaActionHistory,
      createChronocomptaAction(
        "pause",
        pauseLabel,
        chronocomptaHits,
        totalDurationSeconds,
      ),
    ];

    setChronocomptaRunning(false);
    setChronocomptaActionHistory(nextHistory);
    setChronocomptaPauseNoteModalVisible(false);
    setChronocomptaPauseNoteDraft("");
  };

  const handleChronocomptaAdjustInterval = (delta: -1 | 1) => {
    const currentRemaining = chronocomptaRemainingSeconds;
    const nextRemaining = Math.min(
      chronocomptaStepSeconds,
      Math.max(0, currentRemaining + delta * 60),
    );
    const nextElapsed = Math.max(0, chronocomptaStepSeconds - nextRemaining);

    applyChronocomptaElapsed(nextElapsed);
    setChronocomptaActionHistory((current) => [
      ...current,
      createChronocomptaAction(
        "adjust",
        delta > 0 ? "1 minute ajoutee" : "1 minute retiree",
        chronocomptaHits,
        chronocomptaHits * chronocomptaStepSeconds + nextElapsed,
      ),
    ]);
  };

  const handleChronocomptaSave = async () => {
    if (!normalizedTask || normalizedTask.trackingType !== "chronocompta")
      return;

    setExecutionSaveNote("");
    setExecutionSaveNoteVisible(false);
    setExecutionSaveSheetVisible(true);
  };

  function primeExecutionDraft() {
    if (!canEditTask || !normalizedTask) return;
    setCountingRows([]);
    setCountingDraft({});
    setCountingStep(0);

    if (normalizedTask.trackingType === "list_calculated") {
      const usesSingleList =
        (normalizedTask.valueConfig.listType ?? "single") === "single";
      const hasCashierDraft = executionCashierItems.length > 0;
      const hasListValuesDraft = executionListValuesText.trim().length > 0;
      let nextCashierItems: CashierLineItem[] = [];

      if (usesSingleList) {
        // Liste unique: on repart toujours de la dernière base enregistrée
        // pour pouvoir ajouter puis soumettre un nouveau rapport.
        if (!hasCashierDraft) {
          const latestCashierItems = ensureUniqueCashierItemIds(
            ensureCashierItemTimestamps(
              primaryListExecution?.cashierItems,
              primaryListExecution?.createdAt,
            ),
          );
          nextCashierItems = latestCashierItems;
        } else {
          nextCashierItems = ensureUniqueCashierItemIds(executionCashierItems);
        }
      } else {
        // Mode multiple : toujours démarrer avec une liste vide
        if (!hasCashierDraft) {
          nextCashierItems = [];
        } else {
          nextCashierItems = ensureUniqueCashierItemIds(executionCashierItems);
        }
      }

      if (!hasCashierDraft && !executions.length && normalizedTask.quickPlannedCashierItems?.length) {
        nextCashierItems = normalizedTask.quickPlannedCashierItems;
      }
      setExecutionCashierItems(nextCashierItems);
      if (usesSingleList) {
        setExecutionPointageBaselineItems(
          nextCashierItems.map((item) => ({ ...item })),
        );
      } else {
        setExecutionPointageBaselineItems([]);
      }

      if (usesSingleList) {
        if (!executionSaveListTitle.trim()) {
          setExecutionSaveListTitle(primaryListExecution?.listTitle ?? "");
        }
        if (!executionSaveNote.trim()) {
          setExecutionSaveNote(primaryListExecution?.note ?? "");
        }
      } else {
        if (!hasCashierDraft && !hasListValuesDraft) {
          setExecutionSaveListTitle("");
          setExecutionSaveNote("");
          setExecutionListIncomplete(false);
          setExecutionListValuesText("");
        }
      }
      setExecutionRemovedCashierItems([]);
      return;
    }

    if (normalizedTask.trackingType === "simple") {
      setExecutionSaveValue("1");
      setExecutionSaveNote("");
      setExecutionCashierItems([]);
      setExecutionListValuesText("");
      setExecutionPointageBaselineItems([]);
      setExecutionRemovedCashierItems([]);
      return;
    }

    if (normalizedTask.trackingType === "execution") {
      setExecutionSaveValue("0");
      setExecutionSaveNote("");
      setExecutionCashierItems([]);
      setExecutionListValuesText("");
      setExecutionPointageBaselineItems([]);
      setExecutionRemovedCashierItems([]);
      return;
    }

    if (normalizedTask.trackingType === "valeur_simple") {
      setExecutionSaveValue("0");
      setExecutionSaveNote("");
      setExecutionCashierItems([]);
      setExecutionListValuesText("");
      setExecutionPointageBaselineItems([]);
      setExecutionRemovedCashierItems([]);
      return;
    }

    if (normalizedTask.trackingType === "counter") {
      setExecutionNumericValue("0");
      setExecutionSaveNote("");
      setExecutionCashierItems([]);
      setExecutionListValuesText("");
      setExecutionPointageBaselineItems([]);
      setExecutionRemovedCashierItems([]);
      return;
    }

    if (normalizedTask.trackingType === "pointage_calculation") {
      const hasCashierDraft = executionCashierItems.length > 0;
      let nextCashierItems: CashierLineItem[] = [];
      if (!hasCashierDraft) {
        const latestCashierItems = ensureUniqueCashierItemIds(
          ensureCashierItemTimestamps(
            primaryPointageCalculationExecution?.cashierItems,
            primaryPointageCalculationExecution?.createdAt,
          ),
        );
        const configuredItems = parsePointageCalculationSettingCashierItems(
          normalizedTask.valueConfig.listItems ?? [],
        ).map((item) => ({ ...item, priceValidated: undefined }));

        if (latestCashierItems.length) {
          nextCashierItems = latestCashierItems;
        } else if (configuredItems.length) {
          nextCashierItems = configuredItems;
        } else {
          nextCashierItems = [];
        }
      } else {
        nextCashierItems = ensureUniqueCashierItemIds(executionCashierItems);
      }
      setExecutionCashierItems(nextCashierItems);
      setExecutionPointageBaselineItems(
        nextCashierItems.map((item) => ({ ...item })),
      );
      if (!executionSaveNote.trim()) {
        setExecutionSaveNote(
          extractUserNoteFromPointageCalculationNote(
            primaryPointageCalculationExecution?.note ?? "",
          ),
        );
      }
      if (!executionSaveListTitle.trim()) {
        setExecutionSaveListTitle(
          primaryPointageCalculationExecution?.listTitle ?? "",
        );
      }
      setExecutionRemovedCashierItems([]);
      return;
    }

    if (normalizedTask.trackingType === "evolution") {
      setExecutionSelectedEvolutionIndex(0);
      setExecutionEvolutionNotes({});
      setExecutionSaveNote("");
      setExecutionStepNoteSheetIndex(null);
      setExecutionStepNoteDraft("");
      setExecutionCashierItems([]);
      setExecutionListValuesText("");
      setExecutionPointageBaselineItems([]);
      setExecutionRemovedCashierItems([]);
    }
  }

  const applyCounterDraft = (amountText: string, mode: "delta" | "absolute" = counterEntryMode) => {
    const numeric = Number(amountText.replace(",", "."));
    const safe = Number.isFinite(numeric) ? numeric : 0;
    const delta = mode === "absolute"
      ? safe - counterBaseTotal
      : (normalizedTask?.valueConfig.counterDirection === "down" ? -safe : safe);
    setCounterAmount(amountText);
    setExecutionSaveValue(String(delta));
    setExecutionNumericValue(String(delta));
  };

  const openExecutionSaveSheet = () => {
    setPlannedExecutionTime(normalizedTask && plannedTime && plannedExecutionTimesOnDate(normalizedTask,smartDateValue||todayKey()).includes(plannedTime) ? plannedTime : undefined);
    setPreferredDeclaration(undefined);
    if (normalizedTask && ((normalizedTask.trackingType === 'simple' && normalizedTask.valueConfig.intervalMode === 'time') ||
      (normalizedTask.trackingType === 'evolution' && normalizedTask.valueConfig.evolutionMode === 'measurement'))) {
      router.push(executionRoute(normalizedTask, { openExecution: true }) as never);
      return;
    }
    setPointageCalculationListSetupMode(false);
    setPointageCalculationListInitializing(false);
    setExecutionSaveSheetReadOnly(false);
    setExecutionSaveDate(smartDateValue || todayKey());
    setExecutionSaveDatePickerVisible(false);
    setExecutionListIncomplete(false);
    primeExecutionDraft();
    if (normalizedTask?.quickPlannedRows?.length && !executions.length && normalizedTask.trackingType === 'counting_list') {
      setCountingRows(normalizedTask.quickPlannedRows.map((row) => Object.fromEntries(row.cells.map((value,index) => ['col' + (index+1),value]))));
    }
    if (normalizedTask?.trackingType === "counter") {
      const savedTotal = (Number(normalizedTask.valueConfig.counterInitialValue) || 0) + executions.reduce((total, item) => total + (Number(item.value) || 0), 0);
      setCounterBaseTotal(savedTotal);
      setCounterEntryMode("delta");
      setCounterAmount("1");
      setExecutionSaveValue("1");
      setExecutionNumericValue("1");
    }
    if (
      smartValueValue &&
      normalizedTask &&
      ["simple", "valeur_simple", "counter"].includes(normalizedTask.trackingType)
    ) {
      const numeric = String(Number(smartValueValue.replace(",", ".")) || 0);
      setExecutionSaveValue(numeric);
      setExecutionNumericValue(numeric);
    }
    setExecutionSaveNoteVisible(false);
    setExecutionSaveSheetVisible(true);
  };

  const [quickToast, setQuickToast] = useState<{ text: string; executionId: string } | null>(null);
  useEffect(() => {
    if (!quickToast) return;
    const timer = setTimeout(() => setQuickToast(null), 6000);
    return () => clearTimeout(timer);
  }, [quickToast]);

  /** Appui long sur une date : marque « fait » sans modal (vert si à l'heure, orange si en retard). */
  const quickMarkExecution = async (date: string, time?: string) => {
    if (!normalizedTask || normalizedTask.trackingType !== 'execution' || executionSaving) return;
    const today = todayKey();
    if (date > today) return;
    const slots = plannedExecutionTimesOnDate(normalizedTask, date);
    const planned = time ?? (slots.length === 1 ? slots[0] : undefined);
    const nowMs = Date.now();
    const mark = longPressMark(date, today, planned, nowMs);
    const createdAt = date === today ? new Date(nowMs).toISOString()
      : new Date(`${date}T${planned ?? '12:00'}:00`).toISOString();
    const delay = planned ? executionLateMinutes(date, planned, createdAt) : undefined;
    try {
      const saved = await saveExecution(normalizedTask.id, {
        ...buildInlineExecutionPayload({
          task: normalizedTask, date, saveValue: '1', numericValue: '1', note: '', listTitle: '',
          listValuesText: '', listIncomplete: false, cashierItems: [], baselineCashierItems: [],
          selectedEvolutionIndex: executionSelectedEvolutionIndex, evolutionSteps, evolutionStepNotes: {},
          extraReportValues: {}, countedRows: [],
        }),
        ...(planned ? { plannedTime: planned } : {}),
        createdAt,
        ...(delay != null ? { executionDelayMinutes: delay } : {}),
        source: 'manual' as const,
      });
      setQuickToast({ text: `${formatHumanDate(date)} marqué · ${mark === 'late' ? 'en retard' : 'à l’heure'}`, executionId: saved.id });
    } catch (serviceError) {
      logAppError('TaskDetailParamScreen.quickMarkExecution', serviceError);
      Alert.alert('Erreur', serviceError instanceof Error ? serviceError.message : 'Enregistrement impossible.');
    }
  };

  const openScheduledDeclaration = (date: string, time?: string, outcome?: '0' | '1') => {
    openExecutionSaveSheet();
    setExecutionSaveDate(date);
    setPlannedExecutionTime(time);
    setPreferredDeclaration(outcome);
  };

  const openListCalculatedExecutionSheet = (
    execution: Execution,
    readOnly: boolean,
  ) => {
    setPointageCalculationListSetupMode(false);
    setPointageCalculationListInitializing(false);
    setExecutionSaveSheetReadOnly(readOnly);
    setExecutionSaveDate(execution.date || todayKey());
    setExecutionSaveDatePickerVisible(false);
    setExecutionSaveValue("0");
    setExecutionNumericValue("0");
    setExecutionSaveNote(execution.note ?? "");
    setExecutionSaveListTitle(execution.listeTitre ?? execution.listTitle ?? "");
    setExecutionListIncomplete(execution.listIncomplete ?? execution.listeStatut === 'a_completer');
    setExecutionCashierItems(
      buildListCalculatedCashierItemsFromExecution(execution),
    );
    setExecutionPointageBaselineItems([]);
    setExecutionRemovedCashierItems([]);
    setExecutionListValuesText((execution.listValues ?? []).join(", "));
    setExecutionEvolutionNotes({});
    setExecutionSelectedEvolutionIndex(0);
    setExecutionSaveNoteVisible(false);
    setExecutionSaveSheetVisible(true);
  };

  const openPointageCalculationListSetupSheet = () => {
    if (
      !normalizedTask ||
      normalizedTask.trackingType !== "pointage_calculation"
    )
      return;

    setPointageCalculationListSetupMode(true);
    setPointageCalculationListInitializing(false);
    setExecutionSaveNoteVisible(false);
    setExecutionSaveSheetVisible(true);
    setExecutionSaveValue("0");
    setExecutionNumericValue("0");
    setExecutionSaveNote("");
    setExecutionProofUri(null);
    setExecutionSaveListTitle("");
    setExecutionCashierItems([]);
    setExecutionPointageBaselineItems([]);
    setExecutionRemovedCashierItems([]);
    setExecutionListValuesText("");
    setExecutionEvolutionNotes({});
    setExecutionSelectedEvolutionIndex(0);
  };

  useEffect(() => {
    if (!openExecutionRequested || autoOpenExecutionHandledRef.current) {
      return;
    }
    if (!normalizedTask || activeTab !== "graphs") {
      return;
    }

    autoOpenExecutionHandledRef.current = true;

    if (
      normalizedTask.trackingType === "pointage_calculation" &&
      pointageCalculationListIsEmpty
    ) {
      openPointageCalculationListSetupSheet();
      return;
    }

    openExecutionSaveSheet();
  }, [
    activeTab,
    normalizedTask,
    openExecutionRequested,
    openExecutionSaveSheet,
    openPointageCalculationListSetupSheet,
    pointageCalculationListIsEmpty,
  ]);

  const closeExecutionSaveNoteSheet = () => {
    setExecutionSaveNoteVisible(false);
  };

  /* Fermer la fenêtre d'exécution Calcul list = aller au tableau défini, jamais à l'ancien tableau générique. */
  const leaveListWindow = () => {
    closeExecutionSaveSheet();
    if (normalizedTask?.trackingType === "list_calculated" && !inStandardFlow) router.replace({ pathname: "/LingDashboardScreen", params: { taskId: normalizedTask.id, page: "dashboard" } } as never);
  };
  const closeExecutionSaveSheet = () => {
    Keyboard.dismiss();
    setLcInputFocused(false);
    setExecutionSaveSheetVisible(false);
    setExecutionSaveSheetReadOnly(false);
    setExecutionSaveNoteVisible(false);
    setExecutionSaveDate(todayKey());
    setExecutionSaveDatePickerVisible(false);
    setPointageCalculationListSetupMode(false);
    setPointageCalculationListInitializing(false);
    setExecutionSaveValue("0");
    setExecutionNumericValue("0");
    setExecutionSaveNote("");
    setExecutionSaveListTitle("");
    setExecutionListIncomplete(false);
    setListMultipleConfirmVisible(false);
    setExecutionCashierItems([]);
    setExecutionListValuesText("");
    setExecutionRemovedCashierItems([]);
    setExecutionPointageBaselineItems([]);
    setExecutionEvolutionNotes({});
    setExecutionSelectedEvolutionIndex(0);
    setExecutionStepNoteSheetIndex(null);
    setExecutionStepNoteDraft("");
  };

  const openChronocomptaNoteModal = () => {
    setChronocomptaNoteModalVisible(true);
  };

  const openChronocomptaScreen = () => {
    setActivePopover(null);
    setShareSheetVisible(false);
    setExecutionSaveSheetVisible(false);
    setExecutionSaveNoteVisible(false);
    setHistoryEditExecution(null);
    setChronocomptaNoteModalVisible(false);
    setChronocomptaPauseNoteModalVisible(false);
    router.replace({
      pathname: "/ChronocomptaScreenV2",
      params: { taskId: normalizedTask?.id ?? "" },
    } as never);
  };

  async function handlePointageCalculationListSetupConfirm() {
    if (
      !normalizedTask ||
      normalizedTask.trackingType !== "pointage_calculation"
    ) {
      return;
    }
    if (!canEditTask || pointageCalculationListInitializing) return;

    const normalizedCashierItems = ensureUniqueCashierItemIds(
      executionCashierItems,
    );
    if (!normalizedCashierItems.length) {
      Alert.alert(
        "Validation",
        "Ajoutez au moins un point a la liste avant de l initialiser.",
      );
      return;
    }

    const serialized = serializePointageCalculationSettingCashierItems(
      normalizedCashierItems,
    );
    if (!serialized.trim()) {
      Alert.alert("Validation", "La liste ne contient aucun element valable.");
      return;
    }

    setPointageCalculationListInitializing(true);
    try {
      await patchTask({ listItems: serialized }, { keepPopover: true });
      closeExecutionSaveSheet();
      setExecutionCashierItems([]);
      setExecutionSaveValue("0");
      setExecutionNumericValue("0");
      setExecutionSaveNote("");
      setExecutionExtraValues({});
      setExecutionSaveListTitle("");
      setExecutionListValuesText("");
      setExecutionPointageBaselineItems([]);
      setExecutionRemovedCashierItems([]);
      Alert.alert(
        "Liste prête",
        `${normalizedCashierItems.length} élément${normalizedCashierItems.length > 1 ? "s" : ""} enregistré${normalizedCashierItems.length > 1 ? "s" : ""}. Vous pouvez commencer votre premier pointage.`,
        [
          { text: "Plus tard", style: "cancel" },
          {
            text: "Commencer",
            onPress: () => {
              setPointageCalculationListSetupMode(false);
              setExecutionSaveSheetVisible(true);
            },
          },
        ],
      );
    } catch (serviceError) {
      logAppError(
        "TaskDetailParamScreen.handlePointageCalculationListSetupConfirm",
        serviceError,
      );
      Alert.alert(
        "Erreur",
        serviceError instanceof Error
          ? serviceError.message
          : "Creation de liste impossible.",
      );
    } finally {
      setPointageCalculationListInitializing(false);
    }
  }

  const handleListCalculatedExecutionConfirm = () => {
    Keyboard.dismiss();
    if (
      normalizedTask?.trackingType === "pointage_calculation" &&
      pointageCalculationListSetupMode
    ) {
      void handlePointageCalculationListSetupConfirm();
      return;
    }

    if (normalizedTask?.trackingType === "list_calculated") {
      const isMultiple =
        (normalizedTask.valueConfig.listType ?? "single") === "multiple";
      if (isMultiple) {
        setListMultipleConfirmVisible(true);
      } else if (inStandardFlow) {
        // Parcours standard : pas de fenêtre de plus, le rapport d'exécution suit.
        void handleExecutionSave();
      } else {
        setExecutionSaveNoteVisible(true);
      }
      return;
    }

    if (normalizedTask?.trackingType === "pointage_calculation" && !inStandardFlow) {
      setExecutionSaveNoteVisible(true);
      return;
    }

    void handleExecutionSave();
  };

  const confirmChronocomptaSave = async () => {
    if (!normalizedTask || normalizedTask.trackingType !== "chronocompta")
      return;
    if (executionSaving) return;

    const nextHistory = [
      ...chronocomptaActionHistory,
      createChronocomptaAction(
        "save",
        "Execution sauvegardee",
        chronocomptaHits,
        chronocomptaHits * chronocomptaStepSeconds +
          Math.round(chronocomptaElapsed),
      ),
    ];
    setChronocomptaActionHistory(nextHistory);

    setExecutionSaving(true);
    try {
      await saveExecution(normalizedTask.id, {
        date: executionSaveDate,
        note: executionSaveNote.trim(),
        durationSeconds:
          chronocomptaHits * chronocomptaStepSeconds +
          Math.round(chronocomptaElapsed),
        value: chronocomptaHits,
        chronocomptaHits,
        status: chronocomptaHits > 0 ? "done" : "not_done",
        trackingType: "chronocompta",
        actionHistory: nextHistory,
      });
      setChronocomptaNoteModalVisible(false);
      closeExecutionSaveSheet();
      setExecutionSaveNote("");
      Alert.alert(
        "Sauvegarde",
        "Le chronocomptage du jour a bien ete enregistre.",
      );
    } catch (serviceError) {
      logAppError("TaskDetailParamScreen.handleChronocomptaSave", serviceError);
      Alert.alert(
        "Erreur",
        serviceError instanceof Error
          ? serviceError.message
          : "Enregistrement impossible.",
      );
    } finally {
      setExecutionSaving(false);
    }
  };

  const openShareSheet = () => {
    setShareEmailDraft("");
    setShareAccessModeDraft("read");
    setShareSheetVisible(true);
  };

  const closeShareSheet = () => {
    if (shareSaving) return;
    setShareSheetVisible(false);
    setShareEmailDraft("");
  };

  const handleAddSharedEmails = async () => {
    if (!normalizedTask || !isTaskOwner) return;
    const emailsToAdd = normalizeEmailList(shareEmailDraft);
    if (!emailsToAdd.length) {
      Alert.alert(
        "Validation",
        "Ajoutez au moins un email valide (plusieurs possibles separes par des virgules).",
      );
      return;
    }

    const nextEntries = [
      ...sharedAccessEntries,
      ...emailsToAdd
        .filter((email) => !sharedEmails.includes(email))
        .map((email) => ({
          email,
          mode: shareAccessModeDraft,
        })),
    ];
    if (nextEntries.length === sharedAccessEntries.length) {
      Alert.alert("Information", "Ces emails sont deja partages.");
      return;
    }

    setShareSaving(true);
    try {
      await patchTask(
        {
          sharedWithEmails: nextEntries.map((item) => item.email).join(", "),
          sharedWithAccessModesData: JSON.stringify(
            nextEntries.map((item) => item.mode),
          ),
        },
        { keepPopover: true },
      );
      setShareEmailDraft("");
    } finally {
      setShareSaving(false);
    }
  };

  const handleRemoveSharedEmail = async (email: string) => {
    if (!normalizedTask || !isTaskOwner) return;
    const nextEntries = sharedAccessEntries.filter(
      (item) => item.email !== email,
    );

    setShareSaving(true);
    try {
      await patchTask(
        {
          sharedWithEmails: nextEntries.map((item) => item.email).join(", "),
          sharedWithAccessModesData: JSON.stringify(
            nextEntries.map((item) => item.mode),
          ),
        },
        { keepPopover: true },
      );
    } finally {
      setShareSaving(false);
    }
  };

  const handleChangeSharedEmailMode = async (
    email: string,
    mode: ShareAccessMode,
  ) => {
    if (!normalizedTask || !isTaskOwner) return;

    const nextEntries = sharedAccessEntries.map((item) =>
      item.email === email ? { ...item, mode } : item,
    );

    setShareSaving(true);
    try {
      await patchTask(
        {
          sharedWithEmails: nextEntries.map((item) => item.email).join(", "),
          sharedWithAccessModesData: JSON.stringify(
            nextEntries.map((item) => item.mode),
          ),
        },
        { keepPopover: true },
      );
    } finally {
      setShareSaving(false);
    }
  };

  const handleFilePlaceholder = () => {
    Alert.alert(
      "Bientot disponible",
      "L ajout de fichier n est pas encore implemente.",
    );
  };

  const openTrackingSheet = () => {
    setEditorConfig(null);
    setActivePopover("trackingType");
  };

  const openPicker = (mode: PickerMode) => {
    if (!mode) return;
    setActivePopover(null);
    setEditorConfig(null);
    setPickerMode(mode);
  };

  const handleDateTimeChange = async (
    event: DateTimePickerEvent,
    selectedValue?: Date,
  ) => {
    if (Platform.OS !== "ios") {
      setPickerMode(null);
    }

    if (
      event.type === "dismissed" ||
      !selectedValue ||
      !pickerMode ||
      !normalizedTask
    ) {
      return;
    }

    const nextDate = dateToKey(selectedValue);

    if (pickerMode === "startDate") {
      const nextDurationDays =
        normalizedTask.valueConfig.durationDays ??
        getDateRangeDurationDays(
          normalizedTask.startDate,
          normalizedTask.endDate,
        );
      const computedEndDate = addDays(nextDate, nextDurationDays - 1);
      await patchTask({
        startDate: nextDate,
        endDate: computedEndDate,
        durationDays: String(nextDurationDays),
      });
      setPickerMode(null);
      return;
    }

    if (pickerMode === "endDate") {
      await patchTask({
        endDate: nextDate,
        durationDays: String(
          getDateRangeDurationDays(normalizedTask.startDate, nextDate),
        ),
      });
      setPickerMode(null);
      return;
    }

    await patchTask({ reminders: dateToTimeValue(selectedValue) });
    setPickerMode(null);
  };

  const closeTrackingSheet = () => {
    setActivePopover(null);
    setEditorConfig(null);
  };

  const openEvolutionStepperSheet = (mode: "create" | "edit") => {
    if (!normalizedTask) return;
    const activeName =
      normalizedTask.valueConfig.evolutionStepperName ?? "defaut";
    const activeSteps = evolutionSteppers[activeName] ?? [
      ...defaultEvolutionSteps,
    ];
    setEvolutionStepperDraftName(mode === "create" ? "" : activeName);
    setEvolutionStepperDraftStepsText(activeSteps.join(", "));
    setEvolutionStepperSheetMode(mode);
    setActivePopover(null);
  };

  const openEvolutionStepperSelector = () => {
    setActivePopover(null);
    setEvolutionStepperSelectorVisible(true);
  };

  const closeEvolutionStepperSelector = () => {
    setEvolutionStepperSelectorVisible(false);
  };

  const closeEvolutionStepperSheet = () => {
    setEvolutionStepperSheetMode(null);
    setEvolutionStepperDraftName("");
    setEvolutionStepperDraftStepsText("");
  };

  const applyActiveEvolutionStepper = async (stepperName: string) => {
    if (!normalizedTask) return;
    const nextSteps = evolutionSteppers[stepperName]?.length
      ? evolutionSteppers[stepperName]
      : [...defaultEvolutionSteps];
    const nextSteppers = {
      ...evolutionSteppers,
      [stepperName]: nextSteps,
    };
    await patchTask({
      evolutionStepperName: stepperName,
      evolutionStepperNames: Object.keys(nextSteppers).join(", "),
      evolutionSteps: nextSteps.join(", "),
      evolutionSteppersData: JSON.stringify(nextSteppers),
    });
    setActivePopover(null);
  };

  const saveEvolutionStepperSheet = async () => {
    if (!normalizedTask || !evolutionStepperSheetMode) return;
    const draftName = evolutionStepperDraftName.trim();
    if (!draftName) {
      Alert.alert("Validation", "Le nom du stepper est obligatoire.");
      return;
    }

    const steps = evolutionStepperDraftStepsText
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
    if (steps.length < 2) {
      Alert.alert("Validation", "Ajoutez au moins deux etapes.");
      return;
    }

    const activeName =
      normalizedTask.valueConfig.evolutionStepperName ?? "defaut";
    const currentNames = Object.keys(evolutionSteppers);
    const duplicateName = currentNames.some(
      (item) =>
        item.toLowerCase() === draftName.toLowerCase() &&
        item.toLowerCase() !== activeName.toLowerCase(),
    );
    if (evolutionStepperSheetMode === "create" && duplicateName) {
      Alert.alert("Validation", "Ce stepper existe deja.");
      return;
    }

    const nextSteppers = { ...evolutionSteppers };
    if (evolutionStepperSheetMode === "edit" && draftName !== activeName) {
      delete nextSteppers[activeName];
    }
    nextSteppers[draftName] = steps;

    await patchTask({
      evolutionStepperName: draftName,
      evolutionStepperNames: Object.keys(nextSteppers).join(", "),
      evolutionSteps: steps.join(", "),
      evolutionSteppersData: JSON.stringify(nextSteppers),
    });
    closeEvolutionStepperSheet();
  };

  const handleTrackingTypeChange = async (type: TrackingType) => {
    if (!normalizedTask) return;
    if (normalizedTask.trackingType === type) {
      setActivePopover(null);
      return;
    }
    await patchTask({ trackingType: type });
    setActivePopover(null);
  };

  const handleExecutionSave = async (
    nextSaveValue?: string,
    options?: { listIncomplete?: boolean; plannedTime?: string },
  ) => {
    if (!normalizedTask) return;

    if (normalizedTask.trackingType === "chronocompta") {
      await confirmChronocomptaSave();
      return;
    }
    if (executionSaving) return;

    if (normalizedTask.requireJustificationOnLate && !executionSaveNote.trim() && !inStandardFlow) {
      const slot = normalizedTask.trackingType === 'execution' ? options?.plannedTime ?? plannedExecutionTime : undefined;
      const lateMin = slot ? executionLateMinutes(executionSaveDate, slot, new Date().toISOString()) ?? 0 : 0;
      const isLate = slot ? lateMin > timeToleranceOf(normalizedTask) : totalValue < getElapsedRhythmTarget(normalizedTask, new Date());
      if (isLate) {
        Alert.alert(
          'Justification requise',
          slot ? `Prévu à ${slot}, il est plus tard que le retard permis. Écris ce qui s’est passé avant de valider.` : 'Votre rythme est en retard. Ajoutez une observation avant de valider.',
        );
        return;
      }
    }

    if (
      normalizedTask.trackingType === "list_calculated" &&
      (normalizedTask.valueConfig.listeOrganisation ?? (normalizedTask.valueConfig.listType === "multiple" ? "multiple" : "unique")) === "multiple"
    ) {
      const title = executionSaveListTitle.trim();
      if (!title) {
        Alert.alert("Titre de liste requis", "Donnez un titre à cette liste avant de continuer.");
        return;
      }
      const completed = executions.some((execution) => {
        const executionTitle = (execution.listeTitre ?? execution.listTitle ?? "").trim().toLowerCase();
        const isComplete = execution.listeStatut === "complete" || (execution.listIncomplete === false && execution.status === "done");
        return Boolean(executionTitle) && executionTitle === title.toLowerCase() && isComplete;
      });
      if (completed) {
        Alert.alert("Liste complète", "Cette liste est verrouillée. Choisissez un autre titre pour créer une nouvelle liste.");
        return;
      }
    }

    const requiredExtra = (normalizedTask.reporting.extraFields ?? []).filter(
      (field) => field.required && !executionExtraValues[field.id]?.trim(),
    );
    if (requiredExtra.length) {
      Alert.alert('Complément requis', `Renseignez : ${requiredExtra.map((field) => field.title).join(', ')}`);
      return;
    }

    const plannedTimes = plannedExecutionTimesOnDate(normalizedTask,executionSaveDate);
    const plannedTime = options?.plannedTime ?? plannedExecutionTime ?? (plannedTimes.length === 1 ? plannedTimes[0] : undefined);
    if (plannedTimes.length > 1 && !plannedTime) {
      Alert.alert("Créneau à renseigner", "Choisissez l’heure prévue de cette occurrence.");
      return;
    }

    let proofImageUri: string | undefined;
    if (executionProofUri) {
      proofImageUri = executionProofUri.startsWith("http")
        ? executionProofUri
        : await uploadExecutionProofImage(normalizedTask.id, executionProofUri);
    }

    const declarationAt = normalizedTask.trackingType === 'execution' ? new Date().toISOString() : undefined;
    const delay = plannedTime && declarationAt ? executionLateMinutes(executionSaveDate, plannedTime, declarationAt) : undefined;
    const payload = {
      ...buildInlineExecutionPayload({
        task: normalizedTask,
        date: executionSaveDate,
        saveValue: nextSaveValue ?? executionSaveValue,
        numericValue: executionNumericValue,
        note: executionSaveNote,
        listTitle: executionSaveListTitle,
        listValuesText: executionListValuesText,
        listIncomplete: options?.listIncomplete ?? executionListIncomplete,
        cashierItems: executionCashierItems,
        baselineCashierItems: executionPointageBaselineItems,
        selectedEvolutionIndex: executionSelectedEvolutionIndex,
        evolutionSteps,
        evolutionStepNotes: executionEvolutionNotes,
        extraReportValues: executionExtraValues,
        countedRows: countingRows,
      }),
      ...(proofImageUri ? { proofImageUri } : {}),
      ...(plannedTime ? { plannedTime } : {}),
      ...(declarationAt ? { createdAt: declarationAt } : {}),
      ...(delay != null ? { executionDelayMinutes: delay } : {}),
      source: smartFlowValue ? 'text' as const : 'manual' as const,
      ...(smartFlowValue === 'execute'
        ? { reportStatus: 'awaiting' as const }
        : smartFlowValue === 'report'
          ? { reportStatus: 'draft' as const }
          : {}),
    };

    setExecutionSaving(true);
    try {
      // Always store a new report entry on each save.
      const savedExecution = await saveExecution(normalizedTask.id, payload);
      standardSavedRef.current = true;
      closeExecutionSaveSheet();
      setExecutionSaveValue(
        normalizedTask.trackingType === "simple" ? "1" : "0",
      );

      setExecutionSaveNote("");
      setCountingRows([]);
      setCountingDraft({});
      setExecutionSaveListTitle("");
      setExecutionListIncomplete(false);
      setListMultipleConfirmVisible(false);
      setExecutionCashierItems([]);
      setExecutionRemovedCashierItems([]);
      setExecutionPointageBaselineItems([]);
      setExecutionListValuesText("");
      setExecutionEvolutionNotes({});
      if (smartFlowValue === "execute") {
        setSmartSavedExecutionId(savedExecution.id);
        return;
      }
      /* Calcul list : le tableau défini remplace cet écran, le rapport s'ouvre par-dessus. */
      if (normalizedTask.trackingType === "list_calculated" && !usesStandardPath(normalizedTask)) router.replace({ pathname: "/LingDashboardScreen", params: { taskId: normalizedTask.id, page: "dashboard" } } as never);
      const report = { pathname: "/reportDetail" as const, params: { taskId: normalizedTask.id, executionId: savedExecution.id, saved: '1' } };
      if (usesStandardPath(normalizedTask)) router.replace(report);
      else router.push(report);
    } catch (serviceError) {
      logAppError("TaskDetailParamScreen.handleExecutionSave", serviceError);
      Alert.alert(
        "Erreur",
        serviceError instanceof Error
          ? serviceError.message
          : "Enregistrement impossible.",
      );
    } finally {
      setExecutionSaving(false);
    }
  };

  const handleExecutionSaveDateChange = (
    event: DateTimePickerEvent,
    selectedValue?: Date,
  ) => {
    if (Platform.OS !== "ios") {
      setExecutionSaveDatePickerVisible(false);
    }

    if (event.type === "dismissed" || !selectedValue) {
      return;
    }

    setExecutionSaveDate(dateToKey(selectedValue));
  };

  const openExecutionSaveDatePicker = () => {
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        mode: "date",
        value: dateKeyToDate(executionSaveDate || todayKey()),
        onChange: handleExecutionSaveDateChange,
      });
      return;
    }
    setExecutionSaveDatePickerVisible((current) => !current);
  };

  const handleDeleteExecution = (execution: Execution) => {
    if (!normalizedTask) return;

    Alert.alert(
      "Supprimer cette execution ?",
      "Cette action supprimera cette exécution et décrémentera le compteur correspondant.",
      [
        { text: "Annuler", style: "cancel" },
        {
          text: "Supprimer",
          style: "destructive",
          onPress: () => {
            void deleteExecution(normalizedTask.id, execution.id)
              .then(() => {
                closeHistoryEditor();
              })
              .catch((serviceError) => {
                logAppError(
                  "TaskDetailParamScreen.handleDeleteExecution",
                  serviceError,
                );
                Alert.alert(
                  "Erreur",
                  serviceError instanceof Error
                    ? serviceError.message
                    : "Suppression impossible.",
                );
              });
          },
        },
      ],
    );
  };

  const closeHistoryEditor = () => {
    setHistoryEditExecution(null);
    setHistoryEditValue("0");
    setHistoryEditNote("");
    setHistoryEditListTitle("");
    setHistoryEditDate(todayKey());
    setHistoryEditCashierItems([]);
    setHistoryEditListValueRows([]);
    setHistoryEditDatePickerVisible(false);
  };

  const handleResumeIncompleteList = (execution: Execution) => {
    openListCalculatedExecutionSheet(execution, false);
  };

  const openHistoryEditor = (execution: Execution) => {
    setHistoryEditExecution(execution);
    setHistoryEditValue(String(getExecutionEffectiveValue(execution)));
    setHistoryEditNote(execution.note ?? "");
    setHistoryEditListTitle(execution.listTitle ?? "");
    setHistoryEditDate(execution.date);
    setHistoryEditCashierItems(
      ensureUniqueCashierItemIds(
        ensureCashierItemTimestamps(
          execution.cashierItems,
          execution.createdAt,
        ),
      ),
    );
    setHistoryEditListValueRows(
      (execution.listValues?.length
        ? execution.listValues
        : execution.trackingType === "list_calculated" &&
            !execution.cashierItems?.length
          ? [execution.value]
          : []
      ).map((value) => `${value}`),
    );
  };

  function handleOpenDashboardExecution(execution: Execution) {
    if (execution.trackingType !== "list_calculated") {
      openHistoryEditor(execution);
      return;
    }

    const isIncomplete =
      execution.listIncomplete === true || execution.status === "pending";

    if (isIncomplete) {
      openListCalculatedExecutionSheet(execution, false);
      return;
    }

    openListCalculatedExecutionSheet(execution, true);
  }

  const handleUpdateExecution = async () => {
    if (!normalizedTask || !historyEditExecution) return;

    if (historyEditExecution.trackingType === "list_calculated") {
      const nextNote = historyEditNote.trim();
      const nextListTitle = historyEditListTitle.trim();
      const nextDate = historyEditDate;
      const nextCashierItems = historyEditUsesCashierItems
        ? ensureUniqueCashierItemIds(historyEditCashierItems)
        : [];
      const nextListValues = historyEditUsesCashierItems
        ? nextCashierItems.map((item) => getCashierExecutionTotal(item))
        : parseEditableHistoryListValues(historyEditListValueRows);
      const nextValue = nextListValues.reduce(
        (total, value) => total + value,
        0,
      );
      const nextListIncomplete = historyEditExecution.listIncomplete === true;

      try {
        await replaceExecution(normalizedTask.id, historyEditExecution.id, {
          createdAt: historyEditExecution.createdAt ?? new Date().toISOString(),
          date: nextDate,
          note: nextNote,
          ...(nextListTitle ? { listTitle: nextListTitle } : {}),
          value: nextValue,
          listValues: nextListValues,
          ...(historyEditUsesCashierItems
            ? { cashierItems: nextCashierItems }
            : {}),
          listIncomplete: nextListIncomplete,
          status: nextListIncomplete
            ? "pending"
            : nextValue > 0
              ? "done"
              : "not_done",
          trackingType: "list_calculated",
        });
        closeHistoryEditor();
      } catch (serviceError) {
        logAppError(
          "TaskDetailParamScreen.handleUpdateExecution",
          serviceError,
        );
        Alert.alert(
          "Erreur",
          serviceError instanceof Error
            ? serviceError.message
            : "Modification impossible.",
        );
      }
      return;
    }

    const nextValue = Math.max(0, Number(historyEditValue) || 0);
    const patch: Partial<
      Pick<
        Execution,
        "date" | "value" | "note" | "simpleValue" | "counterValue"
      >
    > = {
      date: historyEditDate,
      value: nextValue,
      note: historyEditNote.trim(),
    };

    if (
      historyEditExecution.trackingType === "simple" ||
      historyEditExecution.trackingType === "valeur_simple"
    ) {
      patch.simpleValue = nextValue;
    }

    if (historyEditExecution.trackingType === "counter") {
      patch.counterValue = nextValue;
    }

    try {
      await updateExecution(normalizedTask.id, historyEditExecution.id, patch);
      closeHistoryEditor();
    } catch (serviceError) {
      logAppError("TaskDetailParamScreen.handleUpdateExecution", serviceError);
      Alert.alert(
        "Erreur",
        serviceError instanceof Error
          ? serviceError.message
          : "Modification impossible.",
      );
    }
  };

  const handleHistoryEditDateChange = (
    event: DateTimePickerEvent,
    selectedValue?: Date,
  ) => {
    if (Platform.OS !== "ios") {
      setHistoryEditDatePickerVisible(false);
    }

    if (event.type === "dismissed" || !selectedValue) {
      return;
    }

    setHistoryEditDate(dateToKey(selectedValue));
  };

  const openHistoryEditDatePicker = () => {
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        mode: "date",
        value: dateKeyToDate(historyEditDate || todayKey()),
        onChange: handleHistoryEditDateChange,
      });
      return;
    }
    setHistoryEditDatePickerVisible(true);
  };

  const toggleHistoryDateGroup = (date: string) => {
    const dateGroup = historyExecutionGroups.find(
      (group) => group.date === date,
    );
    const senderGroupIds =
      dateGroup?.senderGroups.map((group) => `${date}::${group.senderKey}`) ??
      [];

    setExpandedHistoryDates((current) =>
      current.includes(date)
        ? current.filter((item) => item !== date)
        : [...current, date],
    );
    setExpandedHistorySenderGroups((current) =>
      current.includes(date)
        ? current.filter((item) => !item.startsWith(`${date}::`))
        : Array.from(new Set([...current, ...senderGroupIds])),
    );
  };

  const toggleHistorySenderGroup = (groupKey: string) => {
    setExpandedHistorySenderGroups((current) =>
      current.includes(groupKey)
        ? current.filter((item) => item !== groupKey)
        : [...current, groupKey],
    );
  };

  if (loading) {
    return (
      <View style={styles.stateScreen}>
        <LoadingState label="Chargement de la tache..." />
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.stateScreen}>
        <ErrorState
          title="Impossible de charger la tache"
          description={error}
        />
      </View>
    );
  }

  if (!normalizedTask) {
    return (
      <View style={styles.stateScreen}>
        <EmptyState
          title="Tache introuvable"
          description="Cette tache n existe plus ou n a pas encore ete synchronisee."
        />
      </View>
    );
  }

  const showDismissLayer = activePopover && activePopover !== "trackingType";

  return (
    <View style={styles.screen}>
      {showDismissLayer ? (
        <Pressable
          style={styles.dismissLayer}
          onPress={() => setActivePopover(null)}
        />
      ) : null}
      <View style={[styles.topBar, { paddingTop: Math.max(insets.top, 8) }]}>
        <Pressable onPress={() => router.back()} hitSlop={6} style={styles.topBarIconButton}>
          <Ionicons name="chevron-back" size={22} color={screenColors.text} />
        </Pressable>
        <View style={styles.topBarCenter}>
          {editorConfig?.field === "title" ? (
            <View style={styles.headerEditorRow}>
              <TextInput
                value={editorConfig.value}
                onChangeText={(value) =>
                  setEditorConfig((current) =>
                    current ? { ...current, value } : current,
                  )
                }
                autoFocus
                placeholderTextColor={screenColors.subtle}
                style={styles.headerEditorInput}
                onSubmitEditing={handleSaveEditor}
                returnKeyType="done"
              />
            </View>
          ) : (
            <Text style={styles.topBarTitle} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.72}>{normalizedTask.title}</Text>
          )}
          <Text style={styles.topBarSubtitle} numberOfLines={1}>
            Objectif {normalizedTask.targetValue}{normalizedTask.endDate ? " · fin le " + formatHumanDate(normalizedTask.endDate) : ""}
          </Text>
        </View>
        {linkedGroup ? (
          <Pressable
            onPress={() => router.push({ pathname: "/LingGroupScreen", params: { taskId: normalizedTask.id } })}
            hitSlop={6}
            accessibilityLabel="Vue groupe"
            style={[styles.topBarIconButton, { marginRight: 4 }]}
          >
            <Ionicons name="people-outline" size={20} color={screenColors.text} />
          </Pressable>
        ) : null}
        {canEditSettings ? (
          <Pressable
            onPress={() =>
              router.push(settingsRoute(normalizedTask) as never)
            }
            hitSlop={6}
            style={[styles.topBarIconButton, { marginRight: 4 }]}
          >
            <Ionicons name="create-outline" size={20} color={screenColors.text} />
          </Pressable>
        ) : null}
        <Pressable
          onPress={() => setContextMenuVisible(true)}
          hitSlop={6}
          accessibilityLabel="Menu de la Ling"
          style={[styles.topBarIconButton, { marginRight: 2 }]}
        >
          <Ionicons name="ellipsis-vertical" size={20} color={screenColors.text} />
        </Pressable>
        <Pressable onPress={openShareSheet} hitSlop={6} style={styles.topBarIconButton}>
          <Ionicons
            name={shareSheetVisible ? "share-social" : "share-social-outline"}
            size={20}
            color={screenColors.text}
          />
        </Pressable>
      </View>

      <ScrollView
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={[
          styles.content,
          {
            paddingBottom:
              activeTab === "graphs"
                ? normalizedTask.trackingType === "chronocompta"
                  ? Math.max(insets.bottom, 16) + 24
                  : inlineExecutionSupported
                    ? Math.max(insets.bottom, 16) + 84
                    : 16
                : 16,
          },
        ]}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {activeTab === "graphs" ? (
          <View style={styles.graphsPane}>
            {hasFocusTracking(normalizedTask.trackingType) && normalizedTask.trackingType !== 'program' ? <>
              {isSpontaneousExecution(normalizedTask) ? null : <DaysValidatedCard task={normalizedTask} rows={executions} />}
              {isSpontaneousExecution(normalizedTask) ? (
                <View style={{ borderWidth: 1, borderColor: activePalette.border, backgroundColor: activePalette.surface, borderRadius: 16, padding: 16, gap: 10 }}>
                  <Text style={{ color: activePalette.primary, fontWeight: '800', fontSize: 13 }}>EXÉCUTION SPONTANÉE</Text>
                  <Text style={{ color: activePalette.text, fontSize: 20, fontWeight: '800' }}>{normalizedTask.title}</Text>
                  <Text style={{ color: activePalette.textSecondary, fontSize: 14 }}>Sans suivi : une seule validation, gardée dans l’historique général. Pas de tableau de bord.</Text>
                  {canEditTask ? <FocusButton primary label="Valider l’exécution" onPress={openExecutionSaveSheet} /> : null}
                </View>
              ) : normalizedTask.trackingType === 'execution' ? <ExecutionFocusDashboard task={normalizedTask} executions={executions} canDeclare={canEditTask}
                onDeclare={openScheduledDeclaration} onQuickMark={quickMarkExecution} onReport={(executionId) => router.push({ pathname: '/reportDetail', params: { taskId: normalizedTask.id, executionId } })} /> :
                <LingFocusOverview task={normalizedTask} executions={executions} />}
              {isSpontaneousExecution(normalizedTask) ? null : <FocusButton label={legacyDashboardOpen ? 'Masquer les vues détaillées' : 'Plus · vues détaillées'}
                onPress={() => setLegacyDashboardOpen((value) => !value)} />}
            </> : null}
            {!hasFocusTracking(normalizedTask.trackingType) || legacyDashboardOpen || normalizedTask.trackingType === 'program' ? <>
            {normalizedTask.trackingType === "chronocompta" ? (
              <ChronocomptaDashboardOverview
                task={normalizedTask}
                executions={executions}
                historyTotalValue={historyExecutionGroups.reduce(
                  (total, group) => total + group.total,
                  0,
                )}
                remainingSeconds={chronocomptaRemainingSeconds}
                running={chronocomptaRunning}
                currentSessionSeconds={chronocomptaSessionDurationSeconds}
                clockTick={clockTick}
                onAddValue={openChronocomptaScreen}
                onSave={openChronocomptaNoteModal}
              />
            ) : normalizedTask.trackingType === "list_calculated" ? (
              <ExecutionBudgetDashboardOverview
                task={normalizedTask}
                executions={executions}
                totalValue={totalValue}
                targetValue={normalizedTask.targetValue}
                pointageSummary={executionPointageCalculationSummary}
                pointageTotals={executionPointageCalculationTotals}
                trackingType={normalizedTask.trackingType}
                clockTick={clockTick}
                onAddValue={openExecutionSaveSheet}
                onOpenExecution={handleOpenDashboardExecution}
                onOpenHistory={() => setActiveTab("history")}
              />
            ) : normalizedTask.trackingType === "pointage_calculation" ? (
              <ListCalculatedDashboard
                task={normalizedTask}
                executions={executions}
                totalValue={totalValue}
                plannedOccurrences={countPlannedOccurrences(
                  normalizedTask.startDate,
                  normalizedTask.endDate,
                  normalizedTask.reporting.frequency,
                )}
              />
            ) : (
              <>
                {executionCoverImageUri ? (
                  <View style={styles.executionModernHeroCard}>
                    <View style={styles.executionModernHeroImageWrap}>
                      <Image
                        source={{ uri: executionCoverImageUri }}
                        style={styles.executionModernHeroImage}
                        contentFit="cover"
                      />
                      <View style={styles.executionModernHeroScrim} />
                      <View style={styles.executionModernHeroCopy}>
                        <Text style={styles.executionModernHeroTitle} numberOfLines={2}>
                          {normalizedTask.title}
                        </Text>
                      </View>
                      {canEditTask ? (
                        <Pressable
                          accessibilityLabel="Modifier la photo"
                          style={styles.executionModernHeroMenuButton}
                          onPress={handleOpenExecutionCoverMenu}
                        >
                          <Ionicons name="ellipsis-vertical" size={18} color={activePalette.text} />
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
                ) : (
                  <View style={styles.executionCompactHero}>
                    <View style={styles.executionCompactIcon}>
                      <Ionicons
                        name={getTrackingIconName(normalizedTask.trackingType)}
                        size={22}
                        color={activePalette.primary}
                      />
                    </View>
                    <View style={styles.executionCompactCopy}>
                      <Text style={styles.executionCompactTitle} numberOfLines={2}>
                        {normalizedTask.title}
                      </Text>
                      <Text style={styles.executionCompactMeta} numberOfLines={2}>
                        {getTrackingTypeLabel(normalizedTask.trackingType)} ·{" "}
                        {formatHumanDate(normalizedTask.startDate)} →{" "}
                        {formatHumanDate(normalizedTask.endDate)}
                      </Text>
                    </View>
                    {canEditTask ? (
                      <Pressable
                        accessibilityLabel="Photo du ling"
                        style={styles.executionCompactMenu}
                        onPress={handleOpenExecutionCoverMenu}
                      >
                        <Ionicons name="ellipsis-vertical" size={16} color={activePalette.textSecondary} />
                      </Pressable>
                    ) : null}
                  </View>
                )}


                {(normalizedTask.trackingType as string) === "list_calculated" ? (
                  <ListCalculatedDashboard
                    task={normalizedTask}
                    executions={executions}
                    totalValue={totalValue}
                    plannedOccurrences={countPlannedOccurrences(
                      normalizedTask.startDate,
                      normalizedTask.endDate,
                      normalizedTask.reporting.frequency,
                    )}
                  />
                ) : (
                  <>
                    {normalizedTask.trackingType === "counting_list" ? (
                      <CountingListDashboard task={normalizedTask} executions={executions} onAdd={openExecutionSaveSheet} />
                    ) : null}
                    {normalizedTask.trackingType === "counter" ? (
                      <CounterDashboardSummary task={normalizedTask} executions={executions} />
                    ) : null}
                    <ExecutionGraphDashboard
                      totalValue={totalValue}
                      targetValue={normalizedTask.targetValue}
                      executions={executions}
                      pointageSummary={executionPointageCalculationSummary}
                      pointageTotals={executionPointageCalculationTotals}
                      pointageItems={pointageCalculationDisplayedItems}
                      trackingType={normalizedTask.trackingType}
                    />
                  </>
                )}
              </>
            )}
            </> : null}
          </View>
        ) : null}

        {activeTab === "history" ? (
          <View style={styles.listPane}>
            <View style={styles.historyFilterRow}>
              <Pressable
                style={[
                  styles.historyFilterChip,
                  !historyGrouped && styles.historyFilterChipActive,
                ]}
                onPress={() => setHistoryGrouped(false)}
              >
                <Text
                  style={[
                    styles.historyFilterChipText,
                    !historyGrouped && styles.historyFilterChipTextActive,
                  ]}
                >
                  Lignes
                </Text>
              </Pressable>
              <Pressable
                style={[
                  styles.historyFilterChip,
                  historyGrouped && styles.historyFilterChipActive,
                ]}
                onPress={() => setHistoryGrouped(true)}
              >
                <Text
                  style={[
                    styles.historyFilterChipText,
                    historyGrouped && styles.historyFilterChipTextActive,
                  ]}
                >
                  Groupees
                </Text>
              </Pressable>
            </View>
            {executions.length ? (
              historyGrouped ? (
                historyExecutionGroups.map((group) => {
                  const expanded = expandedHistoryDates.includes(group.date);
                  return (
                    <View key={group.date} style={styles.historyGroupBlock}>
                      <Pressable
                        style={styles.historyGroupHeader}
                        onPress={() => toggleHistoryDateGroup(group.date)}
                      >
                        <View style={styles.historyGroupCopy}>
                          <Text style={styles.historyGroupTitle}>
                            {formatHumanDate(group.date)}
                          </Text>
                          <Text style={styles.historyGroupMeta}>
                            {group.items.length} ligne(s)
                          </Text>
                        </View>
                        <View style={styles.historyGroupRight}>
                          <View style={styles.historyGroupTotalCopy}>
                            <Text style={styles.historyGroupTotalLabel}>
                              Total
                            </Text>
                            <Text style={styles.historyGroupValue}>
                              {formatCompactNumber(group.total)}
                            </Text>
                          </View>
                          <Ionicons
                            name={
                              expanded
                                ? "chevron-up-outline"
                                : "chevron-down-outline"
                            }
                            size={16}
                            color={activePalette.textSecondary}
                          />
                        </View>
                      </Pressable>
                      {expanded ? (
                        <>
                          {group.senderGroups.map((senderGroup) => {
                            const senderGroupId = `${group.date}::${senderGroup.senderKey}`;
                            const senderExpanded =
                              expandedHistorySenderGroups.includes(
                                senderGroupId,
                              );
                            const primarySenderExecution = senderGroup.items[0];
                            const senderReportLines =
                              normalizedTask.trackingType ===
                              "pointage_calculation"
                                ? extractPointageReportLines(
                                    primarySenderExecution?.note,
                                  )
                                : [];

                            return (
                              <View
                                key={`${group.date}-${senderGroup.senderKey}`}
                                style={styles.historySenderBlock}
                              >
                                <Pressable
                                  style={styles.historySenderHeader}
                                  onPress={() =>
                                    toggleHistorySenderGroup(senderGroupId)
                                  }
                                >
                                  <View style={styles.historySenderCopy}>
                                    <Text style={styles.historySenderTitle}>
                                      {senderGroup.senderLabel}
                                    </Text>
                                    <Text style={styles.historySenderMeta}>
                                      {senderGroup.items.length} ligne(s)
                                    </Text>
                                  </View>
                                  <View style={styles.historySenderRight}>
                                    <Text style={styles.historySenderValue}>
                                      {formatCompactNumber(senderGroup.total)}
                                    </Text>
                                    <Ionicons
                                      name={
                                        senderExpanded
                                          ? "chevron-up-outline"
                                          : "chevron-down-outline"
                                      }
                                      size={14}
                                      color={activePalette.textSecondary}
                                    />
                                  </View>
                                </Pressable>

                                {senderExpanded ? (
                                  <>
                                    {senderReportLines.length ? (
                                      <View
                                        style={styles.historyGroupReportCard}
                                      >
                                        <Text
                                          style={styles.historyGroupReportTitle}
                                        >
                                          Rapport du jour
                                        </Text>
                                        {senderReportLines.map(
                                          (line, index) => (
                                            <Text
                                              key={`${group.date}-${senderGroup.senderKey}-report-${index}`}
                                              style={
                                                styles.historyGroupReportLine
                                              }
                                            >
                                              {line}
                                            </Text>
                                          ),
                                        )}
                                      </View>
                                    ) : null}

                                    {senderGroup.items.map((execution) => (
                                      <HistoryExecutionRow
                                        key={execution.id}
                                        execution={execution}
                                        compact
                                        onPress={() =>
                                          openHistoryEditor(execution)
                                        }
                                        onResume={
                                          execution.listIncomplete
                                            ? () =>
                                                handleResumeIncompleteList(
                                                  execution,
                                                )
                                            : undefined
                                        }
                                      />
                                    ))}
                                  </>
                                ) : null}
                              </View>
                            );
                          })}
                        </>
                      ) : null}
                    </View>
                  );
                })
              ) : (
                executions.map((execution) => (
                  <HistoryExecutionRow
                    key={execution.id}
                    execution={execution}
                    onPress={() => openHistoryEditor(execution)}
                    onResume={
                      execution.listIncomplete
                        ? () => handleResumeIncompleteList(execution)
                        : undefined
                    }
                  />
                ))
              )
            ) : (
              <Text style={styles.emptyPaneText}>
                Aucune exécution pour le moment.
              </Text>
            )}
          </View>
        ) : null}

        {activeTab === "notes" ? (
          <Pressable
            style={styles.notesPane}
            onPress={() =>
              openInlineEditor({
                title: "Note",
                field: "description",
                value: normalizedTask.description,
                multiline: true,
              })
            }
          >
            {editorConfig?.field === "description" ? (
              <View style={styles.noteInlineEditor}>
                <TextInput
                  value={editorConfig.value}
                  onChangeText={(value) =>
                    setEditorConfig((current) =>
                      current ? { ...current, value } : current,
                    )
                  }
                  autoFocus
                  multiline
                  placeholder="Ajouter une note"
                  placeholderTextColor={screenColors.subtle}
                  style={styles.noteInlineInput}
                />
                <Pressable
                  onPress={handleSaveEditor}
                  hitSlop={10}
                  style={styles.inlineCheckButton}
                >
                  <Ionicons name="checkmark-circle" size={24} color={activePalette.primary} />
                </Pressable>
              </View>
            ) : (
              <Text
                style={[
                  styles.noteText,
                  !normalizedTask.description?.trim() && styles.notePlaceholder,
                ]}
              >
                {noteLabel}
              </Text>
            )}
          </Pressable>
        ) : null}

        {activeTab === "settings" && canEditSettings ? (
          <>
            <View style={{ marginBottom: 12 }}>
              <RhythmBlock task={normalizedTask} unit={normalizedTask.valueConfig?.valueUnit} onPress={() => setRhythmOpen(true)} />
              <RhythmSheet task={normalizedTask} visible={rhythmOpen} onClose={() => setRhythmOpen(false)}
                onSaved={() => { void getTaskById(normalizedTask.id).then((t) => { if (t) setTask(normalizeTask(t)); }); }} />
            </View>
            <View style={[styles.sectionBlock, styles.hiddenBlock]}>
              <Text style={styles.sectionTitleLarge}>Parametres de suivi</Text>
              <View style={styles.settingGroup}>
                <SettingCard
                  icon="options-outline"
                  label="Type de suivi"
                  value={getTrackingTypeLabel(normalizedTask.trackingType)}
                  accent
                  onPress={openTrackingSheet}
                />

                <SettingCard
                  icon="trophy-outline"
                  label="Valeur cible"
                  value={
                    normalizedTask.targetValue
                      ? `${normalizedTask.targetValue}`
                      : "Aucun objectif fixe"
                  }
                  editing={editorConfig?.field === "targetValue"}
                  editorValue={
                    editorConfig?.field === "targetValue"
                      ? editorConfig.value
                      : ""
                  }
                  editorNumeric
                  onChangeEditorValue={(value) =>
                    setEditorConfig((current) =>
                      current ? { ...current, value } : current,
                    )
                  }
                  onSubmitEditor={handleSaveEditor}
                  onCancelEditor={() => setEditorConfig(null)}
                  onPress={() =>
                    openInlineEditor({
                      title: "Valeur cible",
                      field: "targetValue",
                      value: String(normalizedTask.targetValue),
                      numeric: true,
                    })
                  }
                />

                <Pressable
                  style={[
                    styles.rowWithPopover,
                    activePopover === "repeat" && styles.rowWithPopoverActive,
                  ]}
                  onPress={() => {}}
                >
                  <SettingCard
                    icon="repeat-outline"
                    label={repeatLabel}
                    accent
                    onPress={() =>
                      setActivePopover((current) =>
                        current === "repeat" ? null : "repeat",
                      )
                    }
                    editing={editorConfig?.field === "reportingFrequency"}
                    editorValue={
                      editorConfig?.field === "reportingFrequency"
                        ? editorConfig.value
                        : ""
                    }
                    onChangeEditorValue={(value) =>
                      setEditorConfig((current) =>
                        current ? { ...current, value } : current,
                      )
                    }
                    onSubmitEditor={handleSaveEditor}
                    onCancelEditor={() => setEditorConfig(null)}
                  />
                  {activePopover === "repeat" ? (
                    <View style={styles.popoverInline}>
                      <View style={styles.popover}>
                        <PopoverItem
                          icon="apps-outline"
                          label="Tous les jours"
                          onPress={() =>
                            applyReportingFrequency("daily", "daily")
                          }
                        />
                        <PopoverItem
                          icon="apps-outline"
                          label="Jours de semaine"
                          onPress={() =>
                            applyReportingFrequency("weekdays", "custom")
                          }
                        />
                        <PopoverItem
                          icon="apps-outline"
                          label="Toutes les semaines"
                          onPress={() =>
                            applyReportingFrequency("weekly", "weekly")
                          }
                        />
                        <PopoverItem
                          icon="apps-outline"
                          label="Tous les mois"
                          onPress={() =>
                            applyReportingFrequency("monthly", "monthly")
                          }
                        />
                        <PopoverItem
                          icon="apps-outline"
                          label="Tous les ans"
                          onPress={() =>
                            applyReportingFrequency("yearly", "custom")
                          }
                        />
                        <PopoverItem
                          icon="apps-outline"
                          label="Personnalise"
                          onPress={() =>
                            openInlineEditor({
                              title: "Répéter",
                              field: "reportingFrequency",
                              value: normalizedTask.reporting.frequency,
                              customSave: async (value) => {
                                await applyReportingFrequency(value, "custom");
                              },
                            })
                          }
                        />
                      </View>
                    </View>
                  ) : null}
                </Pressable>

                {normalizedTask.trackingType === "simple" ||
                normalizedTask.trackingType === "counter" ||
                normalizedTask.trackingType === "valeur_simple" ||
                normalizedTask.trackingType === "chronometer" ? (
                  <>
                    {normalizedTask.trackingType === "valeur_simple" ? (
                      <>
                        <SettingCard
                          icon="radio-button-on-outline"
                          label="Objectif"
                          value={
                            normalizedTask.targetValue
                              ? `${normalizedTask.targetValue}`
                              : "Aucun objectif fixe"
                          }
                          accent
                          editing={editorConfig?.field === "targetValue"}
                          editorValue={
                            editorConfig?.field === "targetValue"
                              ? editorConfig.value
                              : ""
                          }
                          editorNumeric
                          onChangeEditorValue={(value) =>
                            setEditorConfig((current) =>
                              current ? { ...current, value } : current,
                            )
                          }
                          onSubmitEditor={handleSaveEditor}
                          onCancelEditor={() => setEditorConfig(null)}
                          onPress={() =>
                            openInlineEditor({
                              title: "Objectif",
                              field: "targetValue",
                              value: String(normalizedTask.targetValue),
                              numeric: true,
                            })
                          }
                        />
                      </>
                    ) : null}
                    {normalizedTask.trackingType === "simple" ? (
                      <>
                        <SettingCard
                          icon="play-outline"
                          label="Valeur de depart"
                          value={`${normalizedTask.valueConfig.simpleStartValue ?? 0}`}
                          accent
                          editing={editorConfig?.field === "simpleStartValue"}
                          editorValue={
                            editorConfig?.field === "simpleStartValue"
                              ? editorConfig.value
                              : ""
                          }
                          editorNumeric
                          onChangeEditorValue={(value) =>
                            setEditorConfig((current) =>
                              current ? { ...current, value } : current,
                            )
                          }
                          onSubmitEditor={handleSaveEditor}
                          onCancelEditor={() => setEditorConfig(null)}
                          onPress={() =>
                            openInlineEditor({
                              title: "Valeur de depart",
                              field: "simpleStartValue",
                              value: String(
                                normalizedTask.valueConfig.simpleStartValue ??
                                  0,
                              ),
                              numeric: true,
                            })
                          }
                        />
                        <SettingCard
                          icon="radio-button-on-outline"
                          label="Objectif"
                          value={
                            normalizedTask.targetValue
                              ? `${normalizedTask.targetValue}`
                              : "Aucun objectif fixe"
                          }
                          accent
                          editing={editorConfig?.field === "targetValue"}
                          editorValue={
                            editorConfig?.field === "targetValue"
                              ? editorConfig.value
                              : ""
                          }
                          editorNumeric
                          onChangeEditorValue={(value) =>
                            setEditorConfig((current) =>
                              current ? { ...current, value } : current,
                            )
                          }
                          onSubmitEditor={handleSaveEditor}
                          onCancelEditor={() => setEditorConfig(null)}
                          onPress={() =>
                            openInlineEditor({
                              title: "Objectif",
                              field: "targetValue",
                              value: String(normalizedTask.targetValue),
                              numeric: true,
                            })
                          }
                        />
                      </>
                    ) : null}
                    <SettingCard
                      icon="bar-chart-outline"
                      label={
                        normalizedTask.trackingType === "simple"
                          ? "Valeur cible par occurrence"
                          : normalizedTask.trackingType === "counter" ||
                              normalizedTask.trackingType === "valeur_simple"
                            ? "Increment par occurrence"
                            : "Duree par occurrence (minutes)"
                      }
                      value={
                        normalizedTask.valueConfig.pointageTarget
                          ? `${normalizedTask.valueConfig.pointageTarget}`
                          : "Aucune valeur definie"
                      }
                      accent
                      editing={editorConfig?.field === "pointageTarget"}
                      editorValue={
                        editorConfig?.field === "pointageTarget"
                          ? editorConfig.value
                          : ""
                      }
                      editorNumeric
                      onChangeEditorValue={(value) =>
                        setEditorConfig((current) =>
                          current ? { ...current, value } : current,
                        )
                      }
                      onSubmitEditor={handleSaveEditor}
                      onCancelEditor={() => setEditorConfig(null)}
                      onPress={() =>
                        openInlineEditor({
                          title:
                            normalizedTask.trackingType === "simple"
                              ? "Valeur cible par occurrence"
                              : normalizedTask.trackingType === "counter" ||
                                  normalizedTask.trackingType ===
                                    "valeur_simple"
                                ? "Increment par occurrence"
                                : "Duree par occurrence",
                          field: "pointageTarget",
                          value: String(
                            normalizedTask.valueConfig.pointageTarget ??
                              normalizedTask.targetValue,
                          ),
                          numeric: true,
                        })
                      }
                    />
                  </>
                ) : null}

                {normalizedTask.trackingType === "chronocompta" ? (
                  <>
                    <SettingCard
                      icon="time-outline"
                      label="Palier Chronocompta (minutes)"
                      value={
                        normalizedTask.valueConfig.chronocomptaMinutes
                          ? `${normalizedTask.valueConfig.chronocomptaMinutes}`
                          : "Aucun palier"
                      }
                      editing={editorConfig?.field === "chronocomptaMinutes"}
                      editorValue={
                        editorConfig?.field === "chronocomptaMinutes"
                          ? editorConfig.value
                          : ""
                      }
                      editorNumeric
                      onChangeEditorValue={(value) =>
                        setEditorConfig((current) =>
                          current ? { ...current, value } : current,
                        )
                      }
                      onSubmitEditor={handleSaveEditor}
                      onCancelEditor={() => setEditorConfig(null)}
                      onPress={() =>
                        openInlineEditor({
                          title: "Palier Chronocompta",
                          field: "chronocomptaMinutes",
                          value: String(
                            normalizedTask.valueConfig.chronocomptaMinutes ??
                              12,
                          ),
                          numeric: true,
                        })
                      }
                    />
                    <SettingCard
                      icon="bar-chart-outline"
                      label="Valeur gagnee par palier"
                      value={
                        normalizedTask.valueConfig.pointageTarget
                          ? `${normalizedTask.valueConfig.pointageTarget}`
                          : "Aucune valeur definie"
                      }
                      editing={editorConfig?.field === "pointageTarget"}
                      editorValue={
                        editorConfig?.field === "pointageTarget"
                          ? editorConfig.value
                          : ""
                      }
                      editorNumeric
                      onChangeEditorValue={(value) =>
                        setEditorConfig((current) =>
                          current ? { ...current, value } : current,
                        )
                      }
                      onSubmitEditor={handleSaveEditor}
                      onCancelEditor={() => setEditorConfig(null)}
                      onPress={() =>
                        openInlineEditor({
                          title: "Valeur gagnee par palier",
                          field: "pointageTarget",
                          value: String(
                            normalizedTask.valueConfig.pointageTarget ??
                              normalizedTask.targetValue,
                          ),
                          numeric: true,
                        })
                      }
                    />
                  </>
                ) : null}

                {normalizedTask.trackingType === "pointage" ? (
                  <>
                    <Pressable
                      style={[
                        styles.rowWithPopover,
                        activePopover === "pointageMode" &&
                          styles.rowWithPopoverActive,
                      ]}
                      onPress={() => {}}
                    >
                      <SettingCard
                        icon="checkbox-outline"
                        label="Mode de pointage"
                        value={getPointageModeLabel(
                          normalizedTask.valueConfig.pointageMode ?? "count",
                        )}
                        onPress={() =>
                          setActivePopover((current) =>
                            current === "pointageMode" ? null : "pointageMode",
                          )
                        }
                      />
                      {activePopover === "pointageMode" ? (
                        <View style={styles.popoverInline}>
                          <View style={styles.popover}>
                            {pointageModes.map((mode) => (
                              <PopoverItem
                                key={mode}
                                icon="apps-outline"
                                label={getPointageModeLabel(mode)}
                                onPress={() =>
                                  patchTask({ pointageMode: mode })
                                }
                              />
                            ))}
                          </View>
                        </View>
                      ) : null}
                    </Pressable>
                    <SettingCard
                      icon="bar-chart-outline"
                      label="Nombre total de points possibles"
                      value={
                        normalizedTask.valueConfig.pointageTarget
                          ? `${normalizedTask.valueConfig.pointageTarget}`
                          : "Aucune valeur definie"
                      }
                      editing={editorConfig?.field === "pointageTarget"}
                      editorValue={
                        editorConfig?.field === "pointageTarget"
                          ? editorConfig.value
                          : ""
                      }
                      editorNumeric
                      onChangeEditorValue={(value) =>
                        setEditorConfig((current) =>
                          current ? { ...current, value } : current,
                        )
                      }
                      onSubmitEditor={handleSaveEditor}
                      onCancelEditor={() => setEditorConfig(null)}
                      onPress={() =>
                        openInlineEditor({
                          title: "Nombre total de points possibles",
                          field: "pointageTarget",
                          value: String(
                            normalizedTask.valueConfig.pointageTarget ??
                              normalizedTask.targetValue,
                          ),
                          numeric: true,
                        })
                      }
                    />
                    <SettingCard
                      icon="list-outline"
                      label="Elements de la checklist"
                      value={
                        normalizedTask.valueConfig.pointageItems?.length
                          ? normalizedTask.valueConfig.pointageItems.join(", ")
                          : "Aucun élément défini"
                      }
                      editing={editorConfig?.field === "pointageItems"}
                      editorValue={
                        editorConfig?.field === "pointageItems"
                          ? editorConfig.value
                          : ""
                      }
                      onChangeEditorValue={(value) =>
                        setEditorConfig((current) =>
                          current ? { ...current, value } : current,
                        )
                      }
                      onSubmitEditor={handleSaveEditor}
                      onCancelEditor={() => setEditorConfig(null)}
                      onPress={() =>
                        openInlineEditor({
                          title: "Elements de la checklist",
                          field: "pointageItems",
                          value:
                            normalizedTask.valueConfig.pointageItems?.join(
                              ", ",
                            ) ?? "",
                        })
                      }
                    />
                  </>
                ) : null}

                {normalizedTask.trackingType === "list_calculated" ? (
                  <SettingCard
                    icon="list-outline"
                    label="Elements a additionner"
                    value={
                      normalizedTask.valueConfig.listItems?.length
                        ? normalizedTask.valueConfig.listItems.join(", ")
                        : "Aucun élément défini"
                    }
                    editing={editorConfig?.field === "listItems"}
                    editorValue={
                      editorConfig?.field === "listItems"
                        ? editorConfig.value
                        : ""
                    }
                    onChangeEditorValue={(value) =>
                      setEditorConfig((current) =>
                        current ? { ...current, value } : current,
                      )
                    }
                    onSubmitEditor={handleSaveEditor}
                    onCancelEditor={() => setEditorConfig(null)}
                    onPress={
                      canEditTask
                        ? () =>
                            openInlineEditor({
                              title: "Elements a additionner",
                              field: "listItems",
                              value:
                                normalizedTask.valueConfig.listItems?.join(
                                  ", ",
                                ) ?? "",
                            })
                        : undefined
                    }
                  />
                ) : null}

                {normalizedTask.trackingType === "pointage_calculation" ? (
                  <>
                    <SettingCard
                      icon="bar-chart-outline"
                      label="Total cible des points coches"
                      value={
                        normalizedTask.valueConfig.pointageTarget
                          ? `${normalizedTask.valueConfig.pointageTarget}`
                          : "Aucune valeur definie"
                      }
                      editing={editorConfig?.field === "pointageTarget"}
                      editorValue={
                        editorConfig?.field === "pointageTarget"
                          ? editorConfig.value
                          : ""
                      }
                      editorNumeric
                      onChangeEditorValue={(value) =>
                        setEditorConfig((current) =>
                          current ? { ...current, value } : current,
                        )
                      }
                      onSubmitEditor={handleSaveEditor}
                      onCancelEditor={() => setEditorConfig(null)}
                      onPress={() =>
                        openInlineEditor({
                          title: "Total cible des points coches",
                          field: "pointageTarget",
                          value: String(
                            normalizedTask.valueConfig.pointageTarget ??
                              normalizedTask.targetValue,
                          ),
                          numeric: true,
                        })
                      }
                    />
                  </>
                ) : null}

                {normalizedTask.trackingType === "evolution" ? (
                  <>
                    <SettingCard
                      icon="layers-outline"
                      label="Stepper actif"
                      value={
                        normalizedTask.valueConfig.evolutionStepperName ??
                        "defaut"
                      }
                      editing={editorConfig?.field === "evolutionStepperName"}
                      editorValue={
                        editorConfig?.field === "evolutionStepperName"
                          ? editorConfig.value
                          : ""
                      }
                      onChangeEditorValue={(value) =>
                        setEditorConfig((current) =>
                          current ? { ...current, value } : current,
                        )
                      }
                      onSubmitEditor={handleSaveEditor}
                      onCancelEditor={() => setEditorConfig(null)}
                      onPress={() =>
                        openInlineEditor({
                          title: "Stepper actif",
                          field: "evolutionStepperName",
                          value:
                            normalizedTask.valueConfig.evolutionStepperName ??
                            "defaut",
                        })
                      }
                    />
                    <SettingCard
                      icon="list-outline"
                      label="Steppers crees"
                      value={
                        normalizedTask.valueConfig.evolutionStepperNames?.length
                          ? normalizedTask.valueConfig.evolutionStepperNames.join(
                              ", ",
                            )
                          : "defaut"
                      }
                      editing={editorConfig?.field === "evolutionStepperNames"}
                      editorValue={
                        editorConfig?.field === "evolutionStepperNames"
                          ? editorConfig.value
                          : ""
                      }
                      onChangeEditorValue={(value) =>
                        setEditorConfig((current) =>
                          current ? { ...current, value } : current,
                        )
                      }
                      onSubmitEditor={handleSaveEditor}
                      onCancelEditor={() => setEditorConfig(null)}
                      onPress={() =>
                        openInlineEditor({
                          title: "Ajouter/Modifier des steppers",
                          field: "evolutionStepperNames",
                          value:
                            normalizedTask.valueConfig.evolutionStepperNames?.join(
                              ", ",
                            ) ?? "defaut",
                        })
                      }
                    />
                    <SettingCard
                      icon="git-branch-outline"
                      label="Etapes de progression"
                      value={
                        evolutionStepOptions.length
                          ? evolutionStepOptions
                              .map(
                                (step) =>
                                  `${step.label} (${formatCompactNumber(step.value)}%)`,
                              )
                              .join(", ")
                          : "Aucune etape definie"
                      }
                      editing={editorConfig?.field === "evolutionSteps"}
                      editorValue={
                        editorConfig?.field === "evolutionSteps"
                          ? editorConfig.value
                          : ""
                      }
                      onChangeEditorValue={(value) =>
                        setEditorConfig((current) =>
                          current ? { ...current, value } : current,
                        )
                      }
                      onSubmitEditor={handleSaveEditor}
                      onCancelEditor={() => setEditorConfig(null)}
                      onPress={() =>
                        openInlineEditor({
                          title: "Etapes de progression",
                          field: "evolutionSteps",
                          value: evolutionStepOptions
                            .map((step) => step.label)
                            .join(", "),
                        })
                      }
                    />
                    <SettingCard
                      icon="add-circle-outline"
                      label="Ajouter une etape"
                      value="Donnez un nom a l etape"
                      onPress={() => {
                        const currentSteps = evolutionStepOptions
                          .map((step) => step.label)
                          .join(", ");
                        openInlineEditor({
                          title: "Ajouter une etape",
                          field: "evolutionSteps",
                          value: `${currentSteps}${currentSteps ? ", " : ""}Nouvelle etape`,
                        });
                      }}
                    />
                  </>
                ) : null}

                <Pressable
                  style={[
                    styles.rowWithPopover,
                    activePopover === "startDate" &&
                      styles.rowWithPopoverActive,
                  ]}
                  onPress={() => {}}
                >
                  <SettingCard
                    icon="calendar-outline"
                    label={startDateLabel}
                    accent
                    onPress={() =>
                      Platform.OS === "web"
                        ? setActivePopover((current) =>
                            current === "startDate" ? null : "startDate",
                          )
                        : openPicker("startDate")
                    }
                    editing={editorConfig?.field === "startDate"}
                    editorValue={
                      editorConfig?.field === "startDate"
                        ? editorConfig.value
                        : ""
                    }
                    onChangeEditorValue={(value) =>
                      setEditorConfig((current) =>
                        current ? { ...current, value } : current,
                      )
                    }
                    onSubmitEditor={handleSaveEditor}
                    onCancelEditor={() => setEditorConfig(null)}
                  />
                  {activePopover === "startDate" ? (
                    <View style={styles.popoverInline}>
                      <View style={styles.popover}>
                        <PopoverItem
                          icon="calendar-outline"
                          label={`Aujourd'hui (${formatWeekday(todayKey())})`}
                          onPress={() => patchTask({ startDate: todayKey() })}
                        />
                        <PopoverItem
                          icon="calendar-outline"
                          label={`Demain (${formatWeekday(addDays(todayKey(), 1))})`}
                          onPress={() =>
                            patchTask({ startDate: addDays(todayKey(), 1) })
                          }
                        />
                        <PopoverItem
                          icon="calendar-outline"
                          label={`Semaine prochaine (${formatWeekday(addDays(todayKey(), 7))})`}
                          onPress={() =>
                            patchTask({ startDate: addDays(todayKey(), 7) })
                          }
                        />
                        <PopoverItem
                          icon="calendar-clear-outline"
                          label="Choisir une date"
                          onPress={() =>
                            openInlineEditor({
                              title: "Date de début",
                              field: "startDate",
                              value: normalizedTask.startDate,
                            })
                          }
                        />
                      </View>
                    </View>
                  ) : null}
                </Pressable>

                <Pressable
                  style={[
                    styles.rowWithPopover,
                    activePopover === "date" && styles.rowWithPopoverActive,
                  ]}
                  onPress={() => {}}
                >
                  <SettingCard
                    icon="calendar-outline"
                    label={dueDateLabel}
                    accent
                    onPress={() =>
                      Platform.OS === "web"
                        ? setActivePopover((current) =>
                            current === "date" ? null : "date",
                          )
                        : openPicker("endDate")
                    }
                    editing={editorConfig?.field === "endDate"}
                    editorValue={
                      editorConfig?.field === "endDate"
                        ? editorConfig.value
                        : ""
                    }
                    onChangeEditorValue={(value) =>
                      setEditorConfig((current) =>
                        current ? { ...current, value } : current,
                      )
                    }
                    onSubmitEditor={handleSaveEditor}
                    onCancelEditor={() => setEditorConfig(null)}
                  />
                  {activePopover === "date" ? (
                    <View style={styles.popoverInline}>
                      <View style={styles.popover}>
                        <PopoverItem
                          icon="calendar-outline"
                          label={`Aujourd'hui (${formatWeekday(todayKey())})`}
                          onPress={() => patchTask({ endDate: todayKey() })}
                        />
                        <PopoverItem
                          icon="calendar-outline"
                          label={`Demain (${formatWeekday(addDays(todayKey(), 1))})`}
                          onPress={() =>
                            patchTask({ endDate: addDays(todayKey(), 1) })
                          }
                        />
                        <PopoverItem
                          icon="calendar-outline"
                          label={`Semaine prochaine (${formatWeekday(addDays(todayKey(), 7))})`}
                          onPress={() =>
                            patchTask({ endDate: addDays(todayKey(), 7) })
                          }
                        />
                        <PopoverItem
                          icon="calendar-clear-outline"
                          label="Choisir une date"
                          onPress={() =>
                            openInlineEditor({
                              title: "Date de fin",
                              field: "endDate",
                              value: normalizedTask.endDate,
                            })
                          }
                        />
                      </View>
                    </View>
                  ) : null}
                </Pressable>

                <Pressable
                  style={[
                    styles.rowWithPopover,
                    activePopover === "reminder" && styles.rowWithPopoverActive,
                  ]}
                  onPress={() => {}}
                >
                  <SettingCard
                    icon="notifications-outline"
                    label={reminderLabel}
                    onPress={() =>
                      setActivePopover((current) =>
                        current === "reminder" ? null : "reminder",
                      )
                    }
                    editing={editorConfig?.field === "reminders"}
                    editorValue={
                      editorConfig?.field === "reminders"
                        ? editorConfig.value
                        : ""
                    }
                    onChangeEditorValue={(value) =>
                      setEditorConfig((current) =>
                        current ? { ...current, value } : current,
                      )
                    }
                    onSubmitEditor={handleSaveEditor}
                    onCancelEditor={() => setEditorConfig(null)}
                  />
                  {activePopover === "reminder" ? (
                    <View style={styles.popoverInline}>
                      <View style={styles.popover}>
                        <PopoverItem
                          icon="reload-circle-outline"
                          label="Plus tard dans la journee (20:00)"
                          onPress={() => patchTask({ reminders: "20:00" })}
                        />
                        <PopoverItem
                          icon="time-outline"
                          label={`Demain (${formatWeekday(addDays(todayKey(), 1))}, 09:00)`}
                          onPress={() =>
                            patchTask({
                              reminders: "09:00",
                              startDate: addDays(todayKey(), 1),
                              endDate: addDays(todayKey(), 1),
                            })
                          }
                        />
                        <PopoverItem
                          icon="add-circle-outline"
                          label={`Semaine prochaine (${formatWeekday(addDays(todayKey(), 7))}, 09:00)`}
                          onPress={() =>
                            patchTask({
                              reminders: "09:00",
                              startDate: addDays(todayKey(), 7),
                              endDate: addDays(todayKey(), 7),
                            })
                          }
                        />
                        <PopoverItem
                          icon="calendar-clear-outline"
                          label="Choisir une date et une heure"
                          onPress={() =>
                            openInlineEditor({
                              title: "Rappel",
                              field: "reminders",
                              value: normalizedTask.reminders[0] ?? "",
                            })
                          }
                        />
                      </View>
                    </View>
                  ) : null}
                </Pressable>
                <TrackingSummaryCard
                  value={buildTrackingSummary(buildFormValues(normalizedTask))}
                  onPress={openTrackingSheet}
                />
                <SettingCard
                  icon="attach-outline"
                  label="Ajouter un fichier"
                  onPress={handleFilePlaceholder}
                />
              </View>
            </View>

            <View style={[styles.sectionBlock, styles.hiddenBlock]}>
              <Text style={styles.sectionTitleLarge}>Paramètres reporting</Text>
              <View style={styles.settingGroup}>
                <SettingCard
                  icon="lock-closed-outline"
                  label="Paramètre par défaut (non modifiable)"
                  muted
                  onPress={() => {}}
                />
                <Pressable
                  style={[
                    styles.rowWithPopover,
                    activePopover === "repeat" && styles.rowWithPopoverActive,
                  ]}
                  onPress={() => {}}
                >
                  <SettingCard
                    icon="repeat-outline"
                    label={repeatLabel}
                    accent
                    onPress={() =>
                      setActivePopover((current) =>
                        current === "repeat" ? null : "repeat",
                      )
                    }
                    editing={editorConfig?.field === "reportingFrequency"}
                    editorValue={
                      editorConfig?.field === "reportingFrequency"
                        ? editorConfig.value
                        : ""
                    }
                    onChangeEditorValue={(value) =>
                      setEditorConfig((current) =>
                        current ? { ...current, value } : current,
                      )
                    }
                    onSubmitEditor={handleSaveEditor}
                    onCancelEditor={() => setEditorConfig(null)}
                  />
                  {activePopover === "repeat" ? (
                    <View style={styles.popoverInline}>
                      <View style={styles.popover}>
                        <PopoverItem
                          icon="apps-outline"
                          label="Tous les jours"
                          onPress={() =>
                            patchTask({
                              reportingFrequencyPreset: "daily",
                              reportingFrequency: "daily",
                            })
                          }
                        />
                        <PopoverItem
                          icon="apps-outline"
                          label="Jours de semaine"
                          onPress={() =>
                            patchTask({
                              reportingFrequencyPreset: "custom",
                              reportingFrequency: "weekdays",
                            })
                          }
                        />
                        <PopoverItem
                          icon="apps-outline"
                          label="Toutes les semaines"
                          onPress={() =>
                            patchTask({
                              reportingFrequencyPreset: "weekly",
                              reportingFrequency: "weekly",
                            })
                          }
                        />
                        <PopoverItem
                          icon="apps-outline"
                          label="Tous les mois"
                          onPress={() =>
                            patchTask({
                              reportingFrequencyPreset: "monthly",
                              reportingFrequency: "monthly",
                            })
                          }
                        />
                        <PopoverItem
                          icon="apps-outline"
                          label="Tous les ans"
                          onPress={() =>
                            patchTask({
                              reportingFrequencyPreset: "custom",
                              reportingFrequency: "yearly",
                            })
                          }
                        />
                        <PopoverItem
                          icon="apps-outline"
                          label="Personnalise"
                          onPress={() =>
                            openInlineEditor({
                              title: "Répéter",
                              field: "reportingFrequency",
                              value: normalizedTask.reporting.frequency,
                              customSave: async (value) => {
                                await patchTask({
                                  reportingFrequencyPreset: "custom",
                                  reportingFrequency: value,
                                });
                              },
                            })
                          }
                        />
                      </View>
                    </View>
                  ) : null}
                </Pressable>

                <SettingCard
                  icon="options-outline"
                  label="Type de suivi"
                  value={getTrackingTypeLabel(normalizedTask.trackingType)}
                  onPress={openTrackingSheet}
                />
                <SettingCard
                  icon="attach-outline"
                  label="Ajouter un fichier"
                  onPress={handleFilePlaceholder}
                />
              </View>
            </View>

            <View style={styles.sectionBlock}>
              <Text style={styles.sectionTitleLarge}>Reglages</Text>
              <View style={styles.settingGroup}>
                <SettingCard
                  icon="options-outline"
                  label="Type de suivi"
                  value={getTrackingTypeLabel(normalizedTask.trackingType)}
                  onPress={openTrackingSheet}
                />

                <Pressable
                  style={[
                    styles.rowWithPopover,
                    activePopover === "startDate" &&
                      styles.rowWithPopoverActive,
                  ]}
                  onPress={() => {}}
                >
                  <SettingCard
                    icon="calendar-outline"
                    label="Ajouter date debut"
                    value={startDateValue}
                    accent
                    onPress={() =>
                      Platform.OS === "web"
                        ? setActivePopover((current) =>
                            current === "startDate" ? null : "startDate",
                          )
                        : openPicker("startDate")
                    }
                    editing={editorConfig?.field === "startDate"}
                    editorValue={
                      editorConfig?.field === "startDate"
                        ? editorConfig.value
                        : ""
                    }
                    onChangeEditorValue={(value) =>
                      setEditorConfig((current) =>
                        current ? { ...current, value } : current,
                      )
                    }
                    onSubmitEditor={handleSaveEditor}
                    onCancelEditor={() => setEditorConfig(null)}
                  />
                  {activePopover === "startDate" ? (
                    <View style={styles.popoverInline}>
                      <View style={styles.popover}>
                        <PopoverItem
                          icon="calendar-outline"
                          label={`Aujourd'hui (${formatWeekday(todayKey())})`}
                          onPress={() => patchTask({ startDate: todayKey() })}
                        />
                        <PopoverItem
                          icon="calendar-outline"
                          label={`Demain (${formatWeekday(addDays(todayKey(), 1))})`}
                          onPress={() =>
                            patchTask({ startDate: addDays(todayKey(), 1) })
                          }
                        />
                        <PopoverItem
                          icon="calendar-outline"
                          label={`Semaine prochaine (${formatWeekday(addDays(todayKey(), 7))})`}
                          onPress={() =>
                            patchTask({ startDate: addDays(todayKey(), 7) })
                          }
                        />
                        <PopoverItem
                          icon="calendar-clear-outline"
                          label="Choisir une date"
                          onPress={() =>
                            openInlineEditor({
                              title: "Date de debut",
                              field: "startDate",
                              value: normalizedTask.startDate,
                            })
                          }
                        />
                      </View>
                    </View>
                  ) : null}
                </Pressable>

                <Pressable
                  style={[
                    styles.rowWithPopover,
                    activePopover === "repeat" && styles.rowWithPopoverActive,
                  ]}
                  onPress={() => {}}
                >
                  <SettingCard
                    icon="repeat-outline"
                    label="Repeter"
                    value={repeatValue}
                    accent
                    onPress={() =>
                      setActivePopover((current) =>
                        current === "repeat" ? null : "repeat",
                      )
                    }
                    editing={editorConfig?.field === "reportingFrequency"}
                    editorValue={
                      editorConfig?.field === "reportingFrequency"
                        ? editorConfig.value
                        : ""
                    }
                    onChangeEditorValue={(value) =>
                      setEditorConfig((current) =>
                        current ? { ...current, value } : current,
                      )
                    }
                    onSubmitEditor={handleSaveEditor}
                    onCancelEditor={() => setEditorConfig(null)}
                  />
                </Pressable>

                <Pressable
                  style={[
                    styles.rowWithPopover,
                    activePopover === "date" && styles.rowWithPopoverActive,
                  ]}
                  onPress={() => {}}
                >
                  <SettingCard
                    icon="calendar-outline"
                    label="Ajouter date fin"
                    value={dueDateValue}
                    accent
                    muted={Boolean(isOneTime)}
                    onPress={() =>
                      isOneTime
                        ? undefined
                        : Platform.OS === "web"
                          ? setActivePopover((current) =>
                              current === "date" ? null : "date",
                            )
                          : openPicker("endDate")
                    }
                    editing={editorConfig?.field === "endDate"}
                    editorValue={
                      editorConfig?.field === "endDate"
                        ? editorConfig.value
                        : ""
                    }
                    onChangeEditorValue={(value) =>
                      setEditorConfig((current) =>
                        current ? { ...current, value } : current,
                      )
                    }
                    onSubmitEditor={handleSaveEditor}
                    onCancelEditor={() => setEditorConfig(null)}
                  />
                  {activePopover === "date" ? (
                    <View style={styles.popoverInline}>
                      <View style={styles.popover}>
                        <PopoverItem
                          icon="calendar-outline"
                          label={`Aujourd'hui (${formatWeekday(todayKey())})`}
                          onPress={() =>
                            patchTask({
                              endDate: todayKey(),
                              durationDays: String(
                                getDateRangeDurationDays(
                                  normalizedTask.startDate,
                                  todayKey(),
                                ),
                              ),
                            })
                          }
                        />
                        <PopoverItem
                          icon="calendar-outline"
                          label={`Demain (${formatWeekday(addDays(todayKey(), 1))})`}
                          onPress={() =>
                            patchTask({
                              endDate: addDays(todayKey(), 1),
                              durationDays: String(
                                getDateRangeDurationDays(
                                  normalizedTask.startDate,
                                  addDays(todayKey(), 1),
                                ),
                              ),
                            })
                          }
                        />
                        <PopoverItem
                          icon="calendar-outline"
                          label={`Semaine prochaine (${formatWeekday(addDays(todayKey(), 7))})`}
                          onPress={() =>
                            patchTask({
                              endDate: addDays(todayKey(), 7),
                              durationDays: String(
                                getDateRangeDurationDays(
                                  normalizedTask.startDate,
                                  addDays(todayKey(), 7),
                                ),
                              ),
                            })
                          }
                        />
                        <PopoverItem
                          icon="calendar-clear-outline"
                          label="Choisir une date"
                          onPress={() =>
                            openInlineEditor({
                              title: "Date de fin",
                              field: "endDate",
                              value: normalizedTask.endDate,
                              customSave: async (value) => {
                                await patchTask({
                                  endDate: value,
                                  durationDays: String(
                                    getDateRangeDurationDays(
                                      normalizedTask.startDate,
                                      value,
                                    ),
                                  ),
                                });
                              },
                            })
                          }
                        />
                      </View>
                    </View>
                  ) : null}
                </Pressable>

                <View style={styles.durationBadgeRow}>
                  <Pressable
                    onPress={() =>
                      openInlineEditor({
                        title: "Entrer une duree (jours)",
                        field: "durationDays",
                        value: String(
                          normalizedTask.valueConfig.durationDays ??
                            getDateRangeDurationDays(
                              normalizedTask.startDate,
                              normalizedTask.endDate,
                            ),
                        ),
                        numeric: true,
                        customSave: async (value) => {
                          await applyDurationDays(value);
                        },
                      })
                    }
                    style={styles.durationBadge}
                  >
                    <Ionicons name="time-outline" size={14} color={activePalette.textSecondary}/>
                    <Text style={styles.durationBadgeText}>
                      {durationBadge}
                    </Text>
                  </Pressable>
                </View>

                <Pressable
                  style={[
                    styles.rowWithPopover,
                    activePopover === "reminder" && styles.rowWithPopoverActive,
                  ]}
                  onPress={() => {}}
                >
                  <SettingCard
                    icon="notifications-outline"
                    label="Ajouter un rappel"
                    value={reminderValue}
                    accent
                    onPress={() =>
                      Platform.OS === "web"
                        ? setActivePopover((current) =>
                            current === "reminder" ? null : "reminder",
                          )
                        : openPicker("reminderTime")
                    }
                    editing={editorConfig?.field === "reminders"}
                    editorValue={
                      editorConfig?.field === "reminders"
                        ? editorConfig.value
                        : ""
                    }
                    onChangeEditorValue={(value) =>
                      setEditorConfig((current) =>
                        current ? { ...current, value } : current,
                      )
                    }
                    onSubmitEditor={handleSaveEditor}
                    onCancelEditor={() => setEditorConfig(null)}
                  />
                  {activePopover === "reminder" ? (
                    <View style={styles.popoverInline}>
                      <View style={styles.popover}>
                        <PopoverItem
                          icon="reload-circle-outline"
                          label="Plus tard dans la journee (20:00)"
                          onPress={() => patchTask({ reminders: "20:00" })}
                        />
                        <PopoverItem
                          icon="time-outline"
                          label={`Demain (${formatWeekday(addDays(todayKey(), 1))}, 09:00)`}
                          onPress={() =>
                            patchTask({
                              reminders: "09:00",
                              startDate: addDays(todayKey(), 1),
                              endDate: addDays(todayKey(), 1),
                            })
                          }
                        />
                        <PopoverItem
                          icon="add-circle-outline"
                          label={`Semaine prochaine (${formatWeekday(addDays(todayKey(), 7))}, 09:00)`}
                          onPress={() =>
                            patchTask({
                              reminders: "09:00",
                              startDate: addDays(todayKey(), 7),
                              endDate: addDays(todayKey(), 7),
                            })
                          }
                        />
                        <PopoverItem
                          icon="calendar-clear-outline"
                          label="Choisir une date et une heure"
                          onPress={() =>
                            openInlineEditor({
                              title: "Rappel",
                              field: "reminders",
                              value: normalizedTask.reminders[0] ?? "",
                            })
                          }
                        />
                      </View>
                    </View>
                  ) : null}
                </Pressable>

                <SettingCard
                  icon="share-social-outline"
                  label="Partager avec (emails)"
                  value={
                    sharedAccessEntries.length
                      ? sharedAccessEntries
                          .map(
                            ({ email, mode }) =>
                              `${email} (${getShareAccessModeLabel(mode)})`,
                          )
                          .join(", ")
                      : "Aucun partage"
                  }
                  onPress={openShareSheet}
                />

                {usesSimpleParameters ? (
                  <SettingCard
                    icon="play-outline"
                    label="Valeur de depart"
                    value={`${normalizedTask.valueConfig.simpleStartValue ?? 0}`}
                    accent
                    editing={editorConfig?.field === "simpleStartValue"}
                    editorValue={
                      editorConfig?.field === "simpleStartValue"
                        ? editorConfig.value
                        : ""
                    }
                    editorNumeric
                    onChangeEditorValue={(value) =>
                      setEditorConfig((current) =>
                        current ? { ...current, value } : current,
                      )
                    }
                    onSubmitEditor={handleSaveEditor}
                    onCancelEditor={() => setEditorConfig(null)}
                    onPress={() =>
                      openInlineEditor({
                        title: "Valeur de depart",
                        field: "simpleStartValue",
                        value: String(
                          normalizedTask.valueConfig.simpleStartValue ?? 0,
                        ),
                        numeric: true,
                      })
                    }
                  />
                ) : null}

                {usesSimpleParameters ? (
                  <View style={styles.durationBadgeRow}>
                    <View style={styles.durationBadge}>
                      <Ionicons
                        name="calculator-outline"
                        size={14}
                        color={activePalette.textSecondary}/>
                      <Text style={styles.durationBadgeText}>
                        {`${countPlannedOccurrences(normalizedTask.startDate, normalizedTask.endDate, normalizedTask.reporting.frequency)} occurrence(s)`}
                      </Text>
                    </View>
                  </View>
                ) : null}

                {normalizedTask.trackingType !== "chronocompta" ? (
                  <SettingCard
                    icon="trophy-outline"
                    label={usesSimpleParameters ? "Objectif" : "Valeur cible"}
                    value={
                      normalizedTask.targetValue
                        ? `${normalizedTask.targetValue}`
                        : "Aucun objectif fixe"
                    }
                    accent
                    editing={editorConfig?.field === "targetValue"}
                    editorValue={
                      editorConfig?.field === "targetValue"
                        ? editorConfig.value
                        : ""
                    }
                    editorNumeric
                    onChangeEditorValue={(value) =>
                      setEditorConfig((current) =>
                        current ? { ...current, value } : current,
                      )
                    }
                    onSubmitEditor={handleSaveEditor}
                    onCancelEditor={() => setEditorConfig(null)}
                    onPress={() =>
                      openInlineEditor({
                        title: usesSimpleParameters
                          ? "Objectif"
                          : "Valeur cible",
                        field: "targetValue",
                        value: String(normalizedTask.targetValue),
                        numeric: true,
                        customSave: usesSimpleParameters
                          ? async (value) => {
                              setSimpleDriver("target");
                              const synced = syncSimpleValues({
                                startDate: normalizedTask.startDate,
                                endDate: normalizedTask.endDate,
                                frequency: normalizedTask.reporting.frequency,
                                simpleStartValue: String(
                                  normalizedTask.valueConfig.simpleStartValue ??
                                    0,
                                ),
                                targetValue: value,
                                pointageTarget: String(
                                  normalizedTask.valueConfig.pointageTarget ??
                                    normalizedTask.targetValue,
                                ),
                                driver: "target",
                              });
                              await patchTask({
                                targetValue: synced.targetValue,
                                pointageTarget: synced.pointageTarget,
                              });
                            }
                          : undefined,
                      })
                    }
                  />
                ) : null}

                {usesSimpleParameters ? (
                  <SettingCard
                    icon="bar-chart-outline"
                    label="Valeur cible par occurrence"
                    value={
                      normalizedTask.valueConfig.pointageTarget
                        ? `${normalizedTask.valueConfig.pointageTarget}`
                        : "Aucune valeur par occurrence"
                    }
                    accent
                    editing={editorConfig?.field === "pointageTarget"}
                    editorValue={
                      editorConfig?.field === "pointageTarget"
                        ? editorConfig.value
                        : ""
                    }
                    editorNumeric
                    onChangeEditorValue={(value) =>
                      setEditorConfig((current) =>
                        current ? { ...current, value } : current,
                      )
                    }
                    onSubmitEditor={handleSaveEditor}
                    onCancelEditor={() => setEditorConfig(null)}
                    onPress={() =>
                      openInlineEditor({
                        title: "Valeur cible par occurrence",
                        field: "pointageTarget",
                        value: String(
                          normalizedTask.valueConfig.pointageTarget ??
                            normalizedTask.targetValue,
                        ),
                        numeric: true,
                        customSave: async (value) => {
                          setSimpleDriver("occurrence");
                          const synced = syncSimpleValues({
                            startDate: normalizedTask.startDate,
                            endDate: normalizedTask.endDate,
                            frequency: normalizedTask.reporting.frequency,
                            simpleStartValue: String(
                              normalizedTask.valueConfig.simpleStartValue ?? 0,
                            ),
                            targetValue: String(normalizedTask.targetValue),
                            pointageTarget: value,
                            driver: "occurrence",
                          });
                          await patchTask({
                            targetValue: synced.targetValue,
                            pointageTarget: synced.pointageTarget,
                          });
                        },
                      })
                    }
                  />
                ) : null}

                {normalizedTask.trackingType === "evolution" ? (
                  <>
                    <SettingCard
                      icon="layers-outline"
                      label="Stepper actif"
                      value={
                        normalizedTask.valueConfig.evolutionStepperName ??
                        "defaut"
                      }
                      onPress={openEvolutionStepperSelector}
                    />
                    <SettingCard
                      icon="list-outline"
                      label="Steppers crees"
                      value={
                        normalizedTask.valueConfig.evolutionStepperNames?.length
                          ? normalizedTask.valueConfig.evolutionStepperNames.join(
                              ", ",
                            )
                          : "defaut"
                      }
                      onPress={
                        canEditTask
                          ? () => openEvolutionStepperSheet("edit")
                          : undefined
                      }
                    />
                  </>
                ) : null}

                {normalizedTask.trackingType === "list_calculated" ? (
                  <SettingCard
                    icon="layers-outline"
                    label="Type de liste"
                    value={getListTypeLabel(
                      normalizedTask.valueConfig.listType ?? "single",
                    )}
                    onPress={
                      canEditTask
                        ? () => setActivePopover("listType")
                        : undefined
                    }
                  />
                ) : null}

                {normalizedTask.trackingType === "pointage_calculation" ? (
                  <>
                    <SettingCard
                      icon="bar-chart-outline"
                      label="Total cible des points coches"
                      value={
                        normalizedTask.valueConfig.pointageTarget
                          ? `${normalizedTask.valueConfig.pointageTarget}`
                          : "Aucune valeur definie"
                      }
                      editing={editorConfig?.field === "pointageTarget"}
                      editorValue={
                        editorConfig?.field === "pointageTarget"
                          ? editorConfig.value
                          : ""
                      }
                      editorNumeric
                      onChangeEditorValue={(value) =>
                        setEditorConfig((current) =>
                          current ? { ...current, value } : current,
                        )
                      }
                      onSubmitEditor={handleSaveEditor}
                      onCancelEditor={() => setEditorConfig(null)}
                      onPress={() =>
                        openInlineEditor({
                          title: "Total cible des points coches",
                          field: "pointageTarget",
                          value: String(
                            normalizedTask.valueConfig.pointageTarget ??
                              normalizedTask.targetValue,
                          ),
                          numeric: true,
                        })
                      }
                    />
                  </>
                ) : null}

                {normalizedTask.trackingType === "chronocompta" ? (
                  <>
                    <SettingCard
                      icon="play-outline"
                      label="Valeur de depart (heures)"
                      value={formatHoursAndMinutes(
                        normalizedTask.valueConfig.chronocomptaStartHours ?? 0,
                      )}
                      accent
                      onPress={() =>
                        setDurationPickerConfig({
                          title: "Valeur de depart (heures)",
                          field: "chronocomptaStartHours",
                          mode: "hoursMinutes",
                          ...parseHoursMinutesValue(
                            normalizedTask.valueConfig.chronocomptaStartHours ??
                              0,
                          ),
                        })
                      }
                    />

                    <SettingCard
                      icon="trophy-outline"
                      label="Objectif (heures)"
                      value={formatHoursAndMinutes(normalizedTask.targetValue)}
                      accent
                      onPress={() =>
                        setDurationPickerConfig({
                          title: "Objectif (heures)",
                          field: "targetValue",
                          mode: "hoursMinutes",
                          ...parseHoursMinutesValue(normalizedTask.targetValue),
                        })
                      }
                    />

                    <SettingCard
                      icon="time-outline"
                      label="Intervalle (minutes)"
                      value={`${formatCompactNumber(
                        normalizedTask.valueConfig.chronocomptaMinutes ?? 12,
                      )} min`}
                      accent
                      onPress={() =>
                        setDurationPickerConfig({
                          title: "Intervalle (minutes)",
                          field: "chronocomptaMinutes",
                          mode: "minutesOnly",
                          hours: 0,
                          minutes: Math.max(
                            1,
                            Math.round(
                              normalizedTask.valueConfig.chronocomptaMinutes ??
                                12,
                            ),
                          ),
                        })
                      }
                    />

                    <Pressable
                      style={[
                        styles.rowWithPopover,
                        activePopover === "chronocomptaTargetMode" &&
                          styles.rowWithPopoverActive,
                      ]}
                      onPress={() => {}}
                    >
                      <SettingCard
                        icon="swap-horizontal-outline"
                        label="Mode de valeur cible"
                        value={
                          (normalizedTask.valueConfig.chronocomptaTargetMode ??
                            "auto") === "auto"
                            ? "Automatique"
                            : "Manuelle"
                        }
                        onPress={() =>
                          setActivePopover((current) =>
                            current === "chronocomptaTargetMode"
                              ? null
                              : "chronocomptaTargetMode",
                          )
                        }
                      />
                      {activePopover === "chronocomptaTargetMode" ? (
                        <View style={styles.popoverInline}>
                          <View style={styles.popover}>
                            {chronocomptaTargetModes.map((mode) => (
                              <PopoverItem
                                key={mode}
                                icon="options-outline"
                                label={
                                  mode === "auto" ? "Automatique" : "Manuelle"
                                }
                                onPress={() =>
                                  patchTask({
                                    chronocomptaTargetMode:
                                      mode as ChronocomptaTargetMode,
                                  })
                                }
                              />
                            ))}
                          </View>
                        </View>
                      ) : null}
                    </Pressable>

                    <SettingCard
                      icon="calculator-outline"
                      label="Valeur cible"
                      value={formatCompactNumber(
                        normalizedTask.valueConfig.pointageTarget ?? 0,
                      )}
                      accent
                      muted={
                        (normalizedTask.valueConfig.chronocomptaTargetMode ??
                          "auto") === "auto"
                      }
                      editing={editorConfig?.field === "pointageTarget"}
                      editorValue={
                        editorConfig?.field === "pointageTarget"
                          ? editorConfig.value
                          : ""
                      }
                      editorNumeric
                      onChangeEditorValue={(value) =>
                        setEditorConfig((current) =>
                          current ? { ...current, value } : current,
                        )
                      }
                      onSubmitEditor={handleSaveEditor}
                      onCancelEditor={() => setEditorConfig(null)}
                      onPress={() => {
                        if (
                          (normalizedTask.valueConfig.chronocomptaTargetMode ??
                            "auto") === "auto"
                        ) {
                          return;
                        }
                        openInlineEditor({
                          title: "Valeur cible",
                          field: "pointageTarget",
                          value: String(
                            normalizedTask.valueConfig.pointageTarget ?? 0,
                          ),
                          numeric: true,
                        });
                      }}
                    />
                    <Text style={styles.inlineHelperText}>
                      {`Valeur cible journaliere : ${formatCompactNumber(
                        (normalizedTask.valueConfig.pointageTarget ?? 0) /
                          Math.max(
                            1,
                            normalizedTask.valueConfig.durationDays ??
                              getDateRangeDurationDays(
                                normalizedTask.startDate,
                                normalizedTask.endDate,
                              ),
                          ),
                      )} / jour`}
                    </Text>

                    <Text style={styles.inlineHelperText}>
                      {(normalizedTask.valueConfig.chronocomptaTargetMode ??
                        "auto") === "auto"
                        ? `Calcule automatiquement : (${formatHoursAndMinutes(normalizedTask.targetValue)} - ${formatHoursAndMinutes(normalizedTask.valueConfig.chronocomptaStartHours ?? 0)}) / ${formatCompactNumber(normalizedTask.valueConfig.chronocomptaMinutes ?? 12)} min = ${formatCompactNumber(normalizedTask.valueConfig.pointageTarget ?? 0)}`
                        : "En mode manuelle, vous definissez directement la cible a atteindre."}
                    </Text>
                  </>
                ) : null}

                <TrackingSummaryCard
                  value={buildTrackingSummary(buildFormValues(normalizedTask))}
                  onPress={openTrackingSheet}
                />
              </View>
            </View>

            <Pressable
              style={styles.noteBlock}
              onPress={() =>
                openInlineEditor({
                  title: "Note",
                  field: "description",
                  value: normalizedTask.description,
                  multiline: true,
                })
              }
            >
              {editorConfig?.field === "description" ? (
                <View style={styles.noteInlineEditor}>
                  <TextInput
                    value={editorConfig.value}
                    onChangeText={(value) =>
                      setEditorConfig((current) =>
                        current ? { ...current, value } : current,
                      )
                    }
                    autoFocus
                    multiline
                    placeholder="Ajouter une note"
                    placeholderTextColor={screenColors.subtle}
                    style={styles.noteInlineInput}
                  />
                  <Pressable
                    onPress={handleSaveEditor}
                    hitSlop={10}
                    style={styles.inlineCheckButton}
                  >
                    <Ionicons
                      name="checkmark-circle"
                      size={24}
                      color={activePalette.primary}
                    />
                  </Pressable>
                </View>
              ) : (
                <Text
                  style={[
                    styles.noteText,
                    !normalizedTask.description?.trim() &&
                      styles.notePlaceholder,
                  ]}
                >
                  {noteLabel}
                </Text>
              )}
            </Pressable>

            <View style={styles.metaBlock}>
              <Text style={styles.metaText}>{createdLabel}</Text>
              <Pressable
                onPress={() =>
                  openInlineEditor({
                    title: "Titre de la Ling",
                    field: "title",
                    value: normalizedTask.title,
                  })
                }
                hitSlop={10}
              >
                <Ionicons
                  name="create-outline"
                  size={18}
                  color={screenColors.subtle}
                />
              </Pressable>
            </View>
          </>
        ) : null}
      </ScrollView>

      <Modal
        animationType="fade"
        transparent
        visible={contextMenuVisible}
        onRequestClose={() => setContextMenuVisible(false)}
      >
        <Pressable style={styles.contextOverlay} onPress={() => setContextMenuVisible(false)}>
          <View style={[styles.contextMenu, { top: Math.max(insets.top, 8) + 46 }]}>
            <Pressable
              onPress={() => {
                setContextMenuVisible(false);
                setActiveTab(activeTab === "history" ? "graphs" : "history");
              }}
              style={styles.contextItem}
            >
              <Ionicons name="time-outline" size={18} color={activePalette.text} />
              <Text style={styles.contextText}>Historique</Text>
              {activeTab === "history" ? <Ionicons name="checkmark" size={16} color={activePalette.primary} /> : null}
            </Pressable>
            <Pressable
              onPress={() => {
                setContextMenuVisible(false);
                router.push({ pathname: "/LingReportsScreen", params: { taskId: normalizedTask.id } });
              }}
              style={styles.contextItem}
            >
              <Ionicons name="document-text-outline" size={18} color={activePalette.text} />
              <Text style={styles.contextText}>Rapport</Text>
            </Pressable>
            {canEditSettings ? (
              <Pressable
                onPress={() => {
                  setContextMenuVisible(false);
                  router.push({ pathname: "/LingWizardScreen", params: { taskId: normalizedTask.id, mode: "settings" } });
                }}
                style={styles.contextItem}
              >
                <Ionicons name="settings-outline" size={18} color={activePalette.text} />
                <Text style={styles.contextText}>Paramétrage</Text>
              </Pressable>
            ) : null}
          </View>
        </Pressable>
      </Modal>

      <Modal
        animationType="slide"
        transparent
        visible={shareSheetVisible}
        onRequestClose={closeShareSheet}
      >
        <KeyboardAvoidingView
          style={styles.shareSheetOverlay}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <Pressable
            style={styles.shareSheetBackdrop}
            onPress={closeShareSheet}
          />
          <View
            style={[
              styles.shareSheetCard,
              { paddingBottom: Math.max(insets.bottom, 18) },
            ]}
          >
            <View style={styles.shareSheetHandle} />
            <Text style={styles.shareSheetTitle}>Partager cette Ling</Text>
            <Text style={styles.shareSheetSubtitle}>
              {isTaskOwner
                ? "Choisissez Lecture ou Ecriture pour chaque email."
                : canEditTask
                  ? "Vous pouvez modifier cette Ling, mais pas ses droits de partage."
                  : "Cette Ling vous a ete partagee en lecture seule."}
            </Text>

            {isTaskOwner ? (
              <View style={styles.shareAccessModePicker}>
                {shareAccessModes.map((mode) => {
                  const selected = shareAccessModeDraft === mode;
                  return (
                    <Pressable
                      key={mode}
                      disabled={shareSaving}
                      onPress={() => setShareAccessModeDraft(mode)}
                      style={[
                        styles.shareAccessModeChip,
                        selected && styles.shareAccessModeChipSelected,
                      ]}
                    >
                      <Text
                        style={[
                          styles.shareAccessModeChipText,
                          selected && styles.shareAccessModeChipTextSelected,
                        ]}
                      >
                        {getShareAccessModeLabel(mode)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            <View style={styles.shareSheetList}>
              {sharedAccessEntries.length ? (
                sharedAccessEntries.map(({ email, mode }) => (
                  <View key={email} style={styles.shareEmailRow}>
                    <View style={styles.shareEmailContent}>
                      <Text style={styles.shareEmailText}>{email}</Text>
                      <Text style={styles.shareEmailModeText}>
                        {getShareAccessModeLabel(mode)}
                      </Text>
                    </View>
                    {isTaskOwner ? (
                      <View style={styles.shareEmailActions}>
                        {shareAccessModes.map((nextMode) => {
                          const selected = mode === nextMode;
                          return (
                            <Pressable
                              key={`${email}-${nextMode}`}
                              disabled={shareSaving}
                              onPress={() => {
                                void handleChangeSharedEmailMode(
                                  email,
                                  nextMode,
                                );
                              }}
                              style={[
                                styles.shareAccessModeMiniChip,
                                selected &&
                                  styles.shareAccessModeMiniChipSelected,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.shareAccessModeMiniChipText,
                                  selected &&
                                    styles.shareAccessModeMiniChipTextSelected,
                                ]}
                              >
                                {nextMode === "read"
                                  ? "L"
                                  : nextMode === "write"
                                    ? "E"
                                    : "L+E"}
                              </Text>
                            </Pressable>
                          );
                        })}
                        <Pressable
                          disabled={shareSaving}
                          onPress={() => {
                            void handleRemoveSharedEmail(email);
                          }}
                          style={[
                            styles.shareEmailRemoveButton,
                            shareSaving && styles.saveActionDisabled,
                          ]}
                        >
                          <Ionicons name="close" size={14} color={activePalette.danger} />
                        </Pressable>
                      </View>
                    ) : null}
                  </View>
                ))
              ) : (
                <Text style={styles.shareEmptyText}>Aucun email partage.</Text>
              )}
            </View>

            {isTaskOwner ? (
              <>
                <TextInput
                  value={shareEmailDraft}
                  onChangeText={setShareEmailDraft}
                  multiline
                  editable={!shareSaving}
                  placeholder="ex: ami@mail.com, collegue@mail.com"
                  placeholderTextColor={activePalette.textSecondary}
                  style={styles.shareInput}
                />
                <Pressable
                  disabled={shareSaving}
                  onPress={() => {
                    void handleAddSharedEmails();
                  }}
                  style={[
                    styles.shareAddButton,
                    shareSaving && styles.saveActionDisabled,
                  ]}
                >
                  {shareSaving ? (
                    <ActivityIndicator size="small" color={activePalette.background} />
                  ) : (
                    <Text style={styles.shareAddButtonText}>
                      Ajouter avec ce droit
                    </Text>
                  )}
                </Pressable>
              </>
            ) : null}

            <Pressable
              onPress={closeShareSheet}
              style={styles.shareCloseButton}
            >
              <Text style={styles.shareCloseButtonText}>Fermer</Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {activeTab === "graphs" &&
      normalizedTask.trackingType === "chronocompta" &&
      canEditTask ? (
        <View
          style={[
            styles.executionModernFooterWrap,
            { paddingBottom: Math.max(insets.bottom, 16) },
          ]}
        >
          <Pressable
            style={styles.executionModernFooterButton}
            onPress={openChronocomptaScreen}
          >
            <Text style={styles.executionModernFooterButtonText}>
              COMMENCER
            </Text>
          </Pressable>
        </View>
      ) : null}
      {activeTab === "graphs" &&
      canEditTask &&
      normalizedTask.trackingType === "chronometer" ? (
        <View
          style={[
            styles.executionModernFooterWrap,
            { paddingBottom: Math.max(insets.bottom, 16) },
          ]}
        >
          <Pressable
            style={styles.executionModernFooterButton}
            onPress={() =>
              router.push({
                pathname: "/ChronometerScreen",
                params: { taskId: normalizedTask.id },
              })
            }
          >
            <Text style={styles.executionModernFooterButtonText}>CHRONOMÉTRER</Text>
          </Pressable>
        </View>
      ) : null}
      {activeTab === "graphs" &&
      canEditTask &&
      normalizedTask.trackingType === "pointage" ? (
        <View
          style={[
            styles.executionModernFooterWrap,
            { paddingBottom: Math.max(insets.bottom, 16) },
          ]}
        >
          <Pressable
            style={styles.executionModernFooterButton}
            onPress={() =>
              router.push({
                pathname: "/PointageScreen",
                params: { taskId: normalizedTask.id },
              })
            }
          >
            <Text style={styles.executionModernFooterButtonText}>POINTER</Text>
          </Pressable>
        </View>
      ) : null}
      {activeTab === "graphs" && inlineExecutionSupported ? (
        normalizedTask.trackingType === "chronocompta" ? null : (
          <View
            style={[
              styles.executionModernFooterWrap,
              { paddingBottom: Math.max(insets.bottom, 16) },
            ]}
          >
            <Pressable
              style={styles.executionModernFooterButton}
              onPress={() => {
                if (pointageCalculationListIsEmpty) {
                  openPointageCalculationListSetupSheet();
                } else {
                  setExecutionSaveValue(
                    normalizedTask.trackingType === "simple"
                      ? "1"
                      : normalizedTask.trackingType === "execution"
                        ? "0"
                        : executionNumericValue || "0",
                  );
                  setExecutionSaveNote("");
                  openExecutionSaveSheet();
                }
              }}
            >
              <Text style={styles.executionModernFooterButtonText}>
                {pointageCalculationListIsEmpty ? "Créer la liste" : "Exécuter"}
              </Text>
            </Pressable>
          </View>
        )
      ) : null}

      {activeTab === "graphs" && canEditTask && !hasExecutionFooter && (normalizedTask.trackingType !== 'execution' || legacyDashboardOpen) ? (
        <View
          style={[
            styles.executionModernFooterWrap,
            { paddingBottom: Math.max(insets.bottom, 16) },
          ]}
        >
          <Pressable style={styles.executionModernFooterButton} onPress={openExecutionSaveSheet}>
            <Text style={styles.executionModernFooterButtonText}>Exécuter</Text>
          </Pressable>
        </View>
      ) : null}

      {quickToast ? (
        <View style={{ position: 'absolute', left: 12, right: 12, bottom: Math.max(insets.bottom, 12) + 8, backgroundColor: activePalette.text, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 10, zIndex: 50 }}>
          <Text style={{ flex: 1, color: activePalette.background, fontWeight: '700', fontSize: 13 }}>{quickToast.text}</Text>
          <Pressable accessibilityRole="button" hitSlop={10} onPress={() => { const id = quickToast.executionId; setQuickToast(null); void deleteExecution(normalizedTask.id, id); }}>
            <Text style={{ color: activePalette.primary, fontWeight: '800' }}>Annuler</Text>
          </Pressable>
        </View>
      ) : null}

      <Modal
        animationType="slide"
        transparent
        visible={executionSaveSheetVisible}
        onRequestClose={
          executionSaveNoteVisible
            ? closeExecutionSaveNoteSheet
            : leaveListWindow
        }
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={{ flex: 1 }}
        >
          <View style={styles.saveModalOverlay}>
            <Pressable
              style={styles.saveModalBackdrop}
              onPress={closeExecutionSaveSheet}
            />
            {normalizedTask.trackingType === "chronocompta" ? (
              <Pressable
                style={[
                  styles.saveModalFloatingCloseButton,
                  {
                    right: 18,
                    top: Math.max(insets.top, 12) + 6,
                  },
                ]}
                onPress={closeExecutionSaveSheet}
                hitSlop={10}
              >
                <Ionicons name="close" size={22} color={activePalette.text} />
              </Pressable>
            ) : null}
            <View
              testID={normalizedTask.trackingType==='counter'?'counter-execution-sheet':undefined}
              style={[
                styles.saveModalCard,
                normalizedTask.toolOnly && { maxHeight: '100%' },
                normalizedTask.trackingType==='counter' && { height: '100%' },
                normalizedTask.trackingType === "chronocompta" &&
                  styles.saveModalCardLarge,
                normalizedTask.trackingType === "pointage_calculation" &&
                  styles.saveModalCardPointage,
                (normalizedTask.trackingType === "list_calculated" ||
                  normalizedTask.trackingType === "pointage_calculation" ||
                  normalizedTask.trackingType === "evolution" ||
                  nbCompact) &&
                  styles.saveModalCardFullPage,
                mqWin && { backgroundColor: activePalette.background, borderRadius: 0, gap: 0, paddingHorizontal: 12, paddingTop: 0 },
                { paddingBottom: mqWin ? 59 + Math.max(insets.bottom, 0) : executionFloatingActionsBottom },
              ]}
            >
              <View
                style={
                  normalizedTask.trackingType === "list_calculated" ||
                  normalizedTask.trackingType === "pointage_calculation" ||
                  normalizedTask.trackingType === "evolution" ||
                  nbCompact
                    ? mqWin ? { gap: 8, paddingTop: Platform.OS === "web" ? 0 : Math.max(insets.top, MODAL_TOP_SAFE_PADDING - 12) } : { paddingTop: MODAL_TOP_SAFE_PADDING }
                    : undefined
                }
              >
                {normalizedTask.trackingType !== "chronocompta" ? (
                  <>
                    {pcCompact ? (
                      <View style={{ alignItems: "center", borderBottomColor: activePalette.border, borderBottomWidth: 1, flexDirection: "row", gap: 5, marginBottom: 2, marginHorizontal: -12, paddingBottom: 9, paddingHorizontal: 10, paddingTop: 9 }}>
                        <Pressable accessibilityRole="button" accessibilityLabel="Retour" hitSlop={8} onPress={leaveListWindow} style={{ alignItems: "flex-start", width: 11 }}>
                          <Ionicons name="chevron-back" size={18} color={activePalette.textMuted} style={{ marginLeft: -2 }} />
                        </Pressable>
                        <Text numberOfLines={1} style={{ color: activePalette.text, flex: 1, fontSize: 16.5, fontWeight: "800", lineHeight: 22, minWidth: 0 }}>{normalizedTask.title}</Text>
                        <Pressable accessibilityRole="button" accessibilityLabel="Date de l'exécution" onPress={openExecutionSaveDatePicker}
                          style={{ alignItems: "center", borderColor: activePalette.border, borderRadius: 8, borderWidth: 1, height: 26, justifyContent: "center", paddingHorizontal: 6 }}>
                          <Text style={{ color: activePalette.textMuted, fontSize: 11, fontWeight: "700" }}>{`${executionSaveDate.slice(8, 10)}/${executionSaveDate.slice(5, 7)}`}</Text>
                        </Pressable>
                        {inStandardFlow ? null : <ExecutionProofPicker icon value={executionProofUri} onChange={setExecutionProofUri} disabled={executionSaving} />}
                        <Pressable accessibilityRole="button" accessibilityLabel="Coller plusieurs lignes" onPress={() => setLcBulkRequest((n) => n + 1)}
                          style={{ alignItems: "center", borderColor: activePalette.border, borderRadius: 8, borderWidth: 1, height: 26, justifyContent: "center", width: 26 }}>
                          <Ionicons name="documents-outline" size={14} color={activePalette.textMuted} />
                        </Pressable>
                        <Pressable accessibilityRole="button" accessibilityLabel="Options" onPress={() => setPcOptionsOpen(true)}
                          style={{ alignItems: "center", borderColor: activePalette.border, borderRadius: 8, borderWidth: 1, height: 26, justifyContent: "center", width: 26 }}>
                          <Ionicons name="settings-outline" size={14} color={activePalette.textMuted} />
                        </Pressable>
                      </View>
                    ) : null}
                    {nbCompact ? (
                      <ExecBar title={normalizedTask.title} onBack={closeExecutionSaveSheet} dateLabel={shortDay(executionSaveDate)} onDate={openExecutionSaveDatePicker}
                        proof={inStandardFlow ? undefined : <ExecutionProofPicker icon value={executionProofUri} onChange={setExecutionProofUri} disabled={executionSaving} />}
                        onPaste={() => setNbPasteOpen(true)} onOptions={() => setNbOptionsOpen(true)} />
                    ) : null}
                    {lcCompact ? (
                      <View style={{ alignItems: "center", borderBottomColor: activePalette.border, borderBottomWidth: 1, flexDirection: "row", gap: 5, marginBottom: 10, marginHorizontal: -12, paddingBottom: 9, paddingHorizontal: 10, paddingTop: 9 }}>
                        <Pressable accessibilityRole="button" accessibilityLabel="Retour" hitSlop={8} onPress={lcGroupageOn && lcOpenGroup ? () => setLcOpenGroup(null) : leaveListWindow} style={{ alignItems: "flex-start", width: 11 }}>
                          <Ionicons name="chevron-back" size={18} color={activePalette.textMuted} style={{ marginLeft: -2 }} />
                        </Pressable>
                        <Text numberOfLines={1} style={{ color: activePalette.text, flex: 1, fontSize: 16.5, fontWeight: "800", lineHeight: 22, minWidth: 0 }}>{lcGroupageOn && lcOpenGroup ? `${lcOccLabel} › ${lcGroups.find((g) => g.id === lcOpenGroup)?.name ?? ""}` : normalizedTask.title}</Text>
                        <Pressable accessibilityRole="button" accessibilityLabel="Date de l'exécution" onPress={openExecutionSaveDatePicker}
                          style={{ alignItems: "center", borderColor: activePalette.border, borderRadius: 8, borderWidth: 1, height: 26, justifyContent: "center", paddingHorizontal: 6 }}>
                          <Text style={{ color: activePalette.textMuted, fontSize: 11, fontWeight: "700" }}>{`${executionSaveDate.slice(8, 10)}/${executionSaveDate.slice(5, 7)}`}</Text>
                        </Pressable>
                        {inStandardFlow ? null : <ExecutionProofPicker icon value={executionProofUri} onChange={setExecutionProofUri} disabled={executionSaving} />}
                        <Pressable accessibilityRole="button" accessibilityLabel="Coller plusieurs lignes" onPress={() => setLcBulkRequest((n) => n + 1)}
                          style={{ alignItems: "center", borderColor: activePalette.border, borderRadius: 8, borderWidth: 1, height: 26, justifyContent: "center", width: 26 }}>
                          <Ionicons name="documents-outline" size={14} color={activePalette.textMuted} />
                        </Pressable>
                        <Pressable accessibilityRole="button" accessibilityLabel="Affichage de cette fenêtre" onPress={() => setLcDisplayOpen(true)}
                          style={{ alignItems: "center", borderColor: activePalette.border, borderRadius: 8, borderWidth: 1, height: 26, justifyContent: "center", width: 26 }}>
                          <Ionicons name="settings-outline" size={14} color={activePalette.textMuted} />
                        </Pressable>
                      </View>
                    ) : null}
                    <View
                      style={[
                        (pcCompact || lcCompact || nbCompact) && { display: "none" },
                        styles.saveModalHeader,
                        normalizedTask.trackingType === "pointage_calculation" &&
                          styles.saveModalHeaderCentered,
                      ]}
                    >
                      <Text style={[styles.saveModalTitle, { flexShrink: 1 }, lcCompact && { color: activePalette.text, fontSize: 18, fontWeight: "800" }]} numberOfLines={1}>
                        {pointageCalculationListSetupMode
                          ? "Créer la liste"
                          : normalizedTask.trackingType === "pointage_calculation"
                            ? "Suivi en temps réel des montants"
                            : executionSaveSheetReadOnly
                              ? "Détail de la liste"
                              : lcCompact
                                ? normalizedTask.title
                                : "Sauvegarder l'exécution"}
                      </Text>
                      {lcCompact ? (
                        <Pressable accessibilityRole="button" accessibilityLabel="Options de la liste" hitSlop={8}
                          onPress={() => setLcOptionsOpen(true)} style={{ flexShrink: 0, padding: 6 }}>
                          <Ionicons name="options-outline" size={20} color={activePalette.primary} />
                        </Pressable>
                      ) : null}
                      {normalizedTask.toolOnly?<Pressable accessibilityRole="button" accessibilityLabel="Options" style={{padding:8,flexShrink:0}} onPress={()=>{
                        closeExecutionSaveSheet();openWindowOptions(normalizedTask.id);
                      }}><Text style={{color:activePalette.primary,fontWeight:'700'}}>Options</Text></Pressable>:null}
                    </View>
                    {normalizedTask.trackingType === "execution" && !executionSaveSheetReadOnly && !programmedActive ? (() => {
                      const slots = plannedExecutionTimesOnDate(normalizedTask, executionSaveDate);
                      const planned = plannedExecutionTime ?? slots[0];
                      const timing = executionTiming(executionSaveDate, planned, Date.now());
                      if (timing.kind === 'none') return null;
                      const tone = timing.kind === 'late' ? activePalette.warning : timing.kind === 'early' ? activePalette.primary : activePalette.success;
                      return (
                        <View accessibilityLabel={timingLabel(timing)} style={{ borderWidth: 1, borderColor: tone, backgroundColor: tone + '1A', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, gap: 2 }}>
                          <Text style={{ color: tone, fontSize: 12, fontWeight: '700' }}>Prévu à {timing.planned}</Text>
                          <Text style={{ color: tone, fontSize: 20, fontWeight: '800' }}>
                            {timing.kind === 'ontime' ? 'À l’heure' : (timing.kind === 'late' ? '+ ' : '− ') + formatClock(timing.minutes)}
                          </Text>
                          <Text style={{ color: tone, fontSize: 12 }}>
                            {timing.kind === 'late' ? 'de retard : la réalisation compte quand même' : timing.kind === 'early' ? 'd’avance : vous pouvez valider quand vous voulez' : ''}
                          </Text>
                        </View>
                      );
                    })() : null}
                    {normalizedTask.trackingType === "evolution" && !executionSaveSheetReadOnly ? (
                      <View style={{ backgroundColor: activePalette.surfaceSecondary, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, gap: 6 }}>
                        <Text style={{ color: activePalette.textSecondary, fontSize: 12, fontWeight: "800", letterSpacing: 0.5 }}>
                          {`ÉTAPE COURANTE · ${executionSelectedEvolutionIndex + 1} / ${Math.max(evolutionStepOptions.length, 1)}`}
                        </Text>
                        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
                          <Text style={{ color: activePalette.text, fontSize: 20, fontWeight: "800", flex: 1 }} numberOfLines={1}>
                            {evolutionStepOptions[executionSelectedEvolutionIndex]?.label ?? ""}
                          </Text>
                          <Text style={{ color: activePalette.primary, fontSize: 15, fontWeight: "800" }}>
                            {`${formatCompactNumber(getEvolutionRatio(executionSelectedEvolutionIndex, evolutionSteps))} %`}
                          </Text>
                        </View>
                        <View style={{ height: 7, borderRadius: 4, backgroundColor: activePalette.border, overflow: "hidden" }}>
                          <View style={{ height: 7, backgroundColor: activePalette.success, width: `${Math.min(100, getEvolutionRatio(executionSelectedEvolutionIndex, evolutionSteps))}%` }} />
                        </View>
                      </View>
                    ) : null}
                    {normalizedTask.trackingType === "execution" || (normalizedTask.trackingType === "evolution" && !executionSaveSheetReadOnly) ? null : <ExecutionSessionSummaryCard
                      task={normalizedTask}
                      simpleProgress={simpleProgress}
                      executionPreviewValue={executionPreviewValue}
                      executionSaveValue={executionSaveValue}
                      executionNumericValue={executionNumericValue}
                      executionSelectedEvolutionIndex={
                        executionSelectedEvolutionIndex
                      }
                      evolutionSteps={evolutionSteps}
                      executionEvolutionNotes={executionEvolutionNotes}
                      chronocomptaHits={chronocomptaHits}
                      chronocomptaElapsed={chronocomptaElapsed}
                      chronocomptaStepSeconds={chronocomptaStepSeconds}
                    />}
                  </>
                ) : null}
                {normalizedTask.trackingType !== "chronocompta" ? (
                  (normalizedTask.trackingType === "pointage_calculation" &&
                  !pointageCalculationListSetupMode) || (normalizedTask.trackingType as string) === "execution" || (normalizedTask.trackingType === "evolution" && !executionSaveSheetReadOnly) ||
                  (normalizedTask.trackingType === "list_calculated" && !executionSaveSheetReadOnly) || nbCompact ? null : (
                    <Text
                      style={[
                        styles.saveModalHint,
                        normalizedTask.trackingType === "pointage_calculation" &&
                          styles.saveModalHintPointage,
                      ]}
                    >
                      {pointageCalculationListSetupMode
                        ? "Créez la liste valorisée sans enregistrer d'exécution. Cette configuration servira de base pour les calculs."
                        : normalizedTask.trackingType === "list_calculated"
                          ? executionSaveSheetReadOnly
                            ? "Liste enregistrée. Vous pouvez consulter les lignes sans ajout."
                            : "Remplissez la liste puis validez pour enregistrer l'exécution."
                          : normalizedTask.trackingType === "execution"
                            ? "Ajoutez seulement une note puis choisissez Fait ou Non fait."
                            : normalizedTask.trackingType === "evolution"
                              ? "Sélectionnez une étape puis ajoutez des notes sur chaque étape."
                              : "Entrez la valeur puis une note optionnelle. Elles apparaîtront dans l'historique."}
                    </Text>
                  )
                ) : null}
                <View style={[{ flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" }, (lcCompact || nbCompact) && { display: "none" }]}>
                {!executionSaveSheetReadOnly && !pcCompact ? (
                  <Pressable
                    accessibilityLabel="Modifier la date du rapport"
                    onPress={openExecutionSaveDatePicker}
                    style={({ pressed }) => [
                      {
                        alignSelf: "flex-start",
                        alignItems: "center",
                        backgroundColor: activePalette.primaryContainer,
                        borderColor: activePalette.primary + "55",
                        borderRadius: 999,
                        borderWidth: 1,
                        flexDirection: "row",
                        gap: 8,
                        paddingHorizontal: 14,
                        paddingVertical: 8,
                      },
                      pressed && { opacity: 0.82 },
                    ]}
                  >
                    <Ionicons
                      name="calendar-outline"
                      size={16}
                      color={activePalette.primary}
                    />
                    <Text
                      style={{
                        color: screenColors.text,
                        fontSize: 13,
                        fontWeight: "600",
                      }}
                    >
                      Date : {formatHumanDate(executionSaveDate)}
                    </Text>
                  </Pressable>
                ) : null}
                {(normalizedTask.trackingType === "list_calculated" || normalizedTask.trackingType === "pointage_calculation" || normalizedTask.trackingType === "evolution") && !executionSaveSheetReadOnly && !pcCompact && !inStandardFlow ? (
                  <ExecutionProofPicker
                    value={executionProofUri}
                    onChange={setExecutionProofUri}
                    disabled={executionSaving}
                    collapsed
                  />
                ) : null}
                {lcCompact ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Coller plusieurs lignes"
                    onPress={() => setLcBulkRequest((n) => n + 1)}
                    style={({ pressed }) => [
                      {
                        alignItems: "center",
                        alignSelf: "flex-start",
                        backgroundColor: activePalette.surface,
                        borderColor: activePalette.border,
                        borderRadius: 999,
                        borderWidth: 1,
                        flexDirection: "row",
                        gap: 6,
                        paddingHorizontal: 12,
                        paddingVertical: 8,
                      },
                      pressed && { opacity: 0.82 },
                    ]}
                  >
                    <Ionicons name="documents-outline" size={15} color={activePalette.primary} />
                    <Text style={{ color: screenColors.text, fontSize: 13, fontWeight: "600" }}>Coller</Text>
                  </Pressable>
                ) : null}
                </View>
                {lcCompact ? (
                  <OptionsSheet visible={lcDisplayOpen} onClose={() => setLcDisplayOpen(false)} title="Affichage de cette fenêtre">
                    <OptionTab label="Fenêtre">
                    <Text style={styles.lcRowLabel}>LA SAISIE</Text>
                    <View style={styles.lcRow}>
                      {([['top', 'En haut', 'par défaut'], ['bottom', 'En bas', 'sous la liste']] as const).map(([value, title, hint]) => {
                        const on = (value === 'bottom') === lcEntryAtBottom;
                        return (
                          <Pressable key={value} accessibilityRole="button" style={[styles.lcChip, on && styles.lcChipOn]}
                            onPress={() => { setLcEntryAtBottom(value === 'bottom'); remember('entryPosition', value, normalizedTask.id); }}>
                            <Text style={[styles.lcChipTitle, on && styles.lcChipTitleOn]}>{title}</Text>
                            <Text style={styles.lcChipHint}>{hint}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                    <Text style={styles.lcRowLabel}>LA ZONE MONTRE</Text>
                    <View style={styles.lcRow}>
                      {([['total', 'Total', 'de la liste'], ['solde', 'Solde', 'ce qui reste'], ['both', 'Les deux', '2 lignes']] as const).map(([value, title, hint]) => {
                        const on = lcZoneShows === value;
                        return (
                          <Pressable key={value} accessibilityRole="button" style={[styles.lcChip, on && styles.lcChipOn]}
                            onPress={() => { setLcZoneShows(value); remember('zoneShows', value, normalizedTask.id); }}>
                            <Text style={[styles.lcChipTitle, on && styles.lcChipTitleOn]}>{title}</Text>
                            <Text style={styles.lcChipHint}>{hint}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                    </OptionTab>
                    <OptionTab label="Valeurs">
                    <Text style={styles.lcRowLabel}>LES VALEURS</Text>
                    <View style={styles.lcRow}>
                      {([['auto', 'Auto', 'Total en K / M'], ['full', 'Complet', '18.500'], ['compact', 'Abrégé', '18,5K · 3M']] as const).map(([value, title, hint]) => {
                        const on = lcAmountStyle === value;
                        return (
                          <Pressable key={value} accessibilityRole="button" style={[styles.lcChip, on && styles.lcChipOn]}
                            onPress={() => { setLcAmountStyle(value); remember('amountStyle', value, normalizedTask.id); }}>
                            <Text style={[styles.lcChipTitle, on && styles.lcChipTitleOn]}>{title}</Text>
                            <Text style={styles.lcChipHint}>{hint}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                    <Text style={styles.lcRowLabel}>LE REPÈRE</Text>
                    <View style={styles.lcRow}>
                      <Pressable accessibilityRole="button" style={[styles.lcChip, (normalizedTask.valueConfig.listeReference && normalizedTask.valueConfig.listeReference !== 'aucune' ? normalizedTask.valueConfig.listeReference : (Number(normalizedTask.targetValue) > 0 ? 'objectif' : 'aucune')) === 'budget' && styles.lcChipOn]}
                        onPress={() => { setLcDisplayOpen(false); closeExecutionSaveSheet(); router.push({ pathname: "/Parameters", params: { taskId: normalizedTask.id, toolMode: "window", focus: "reference" } } as never); }}>
                        <Text style={styles.lcChipTitle}>Budget</Text>
                        <Text style={styles.lcChipHint}>modifier ✎</Text>
                      </Pressable>
                      <Pressable accessibilityRole="button" style={[styles.lcChip, (normalizedTask.valueConfig.listeReference && normalizedTask.valueConfig.listeReference !== 'aucune' ? normalizedTask.valueConfig.listeReference : (Number(normalizedTask.targetValue) > 0 ? 'objectif' : 'aucune')) === 'objectif' && styles.lcChipOn]}
                        onPress={() => { setLcDisplayOpen(false); closeExecutionSaveSheet(); router.push({ pathname: "/Parameters", params: { taskId: normalizedTask.id, toolMode: "window", focus: "reference" } } as never); }}>
                        <Text style={styles.lcChipTitle}>Objectif</Text>
                        <Text style={styles.lcChipHint}>modifier ✎</Text>
                      </Pressable>
                      <Pressable accessibilityRole="button" style={[styles.lcChip, (normalizedTask.valueConfig.listeReference && normalizedTask.valueConfig.listeReference !== 'aucune' ? normalizedTask.valueConfig.listeReference : (Number(normalizedTask.targetValue) > 0 ? 'objectif' : 'aucune')) === 'aucune' && styles.lcChipOn]}
                        onPress={() => { setLcDisplayOpen(false); closeExecutionSaveSheet(); router.push({ pathname: "/Parameters", params: { taskId: normalizedTask.id, toolMode: "window", focus: "reference" } } as never); }}>
                        <Text style={styles.lcChipTitle}>Aucun</Text>
                        <Text style={styles.lcChipHint}>total seul</Text>
                      </Pressable>
                    </View>
                    </OptionTab>
                    <OptionTab label="Groupage">
                    <Text style={styles.lcRowLabel}>LE GROUPAGE</Text>
                    <View style={styles.lcRow}>
                      {([['off', 'Aucun', 'une seule liste'], ['on', 'Sous-listes', 'plus / moins']] as const).map(([value, title, hint]) => {
                        const on = (value === 'on') === lcGroupageOn;
                        return (
                          <Pressable key={value} accessibilityRole="button" style={[styles.lcChip, on && styles.lcChipOn]}
                            onPress={() => { setLcGroupageOn(value === 'on'); setLcOpenGroup(null); remember('groupage', value, normalizedTask.id); }}>
                            <Text style={[styles.lcChipTitle, on && styles.lcChipTitleOn]}>{title}</Text>
                            <Text style={styles.lcChipHint}>{hint}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                    {lcGroupageOn ? (
                      <>
                        <Text style={styles.lcRowLabel}>LES SOUS-LISTES COMPTENT</Text>
                        <View style={styles.lcRow}>
                          {lcGroups.map((g) => (
                            <Pressable key={g.id} accessibilityRole="button" style={[styles.lcChip, styles.lcChipOn]}
                              onPress={() => {
                                const sign: 1 | -1 = g.sign === 1 ? -1 : 1;
                                const next = lcGroups.map((x) => (x.id === g.id ? { ...x, sign } : x));
                                setLcGroups(next); writeGroups(normalizedTask.id, next);
                                setExecutionCashierItems((cur) => cur.map((it) => (it.groupeId === g.id ? { ...it, groupeSign: sign } : it)));
                              }}>
                              <Text style={[styles.lcChipTitle, styles.lcChipTitleOn]} numberOfLines={1}>{g.name}</Text>
                              <Text style={styles.lcChipHint}>{g.sign === -1 ? 'en moins −' : 'en plus +'}</Text>
                            </Pressable>
                          ))}
                          <Pressable accessibilityRole="button" style={styles.lcChip}
                            onPress={() => { const g = newGroup(`Sous-liste ${lcGroups.length + 1}`, 1); const next = [...lcGroups, g]; setLcGroups(next); writeGroups(normalizedTask.id, next); }}>
                            <Text style={styles.lcChipTitle}>+ Ajouter</Text>
                            <Text style={styles.lcChipHint}>une sous-liste</Text>
                          </Pressable>
                        </View>
                        <Text style={styles.lcRowLabel}>LA SÉANCE RETIENT</Text>
                        <View style={styles.lcRow}>
                          {([['solde', 'Le solde', formatCashierAmount(groupedValue(executionCashierItems, 'solde'))], ['total', 'Le total', formatCashierAmount(groupedValue(executionCashierItems, 'total'))]] as const).map(([value, title, hint]) => {
                            const on = lcRetient === value;
                            return (
                              <Pressable key={value} accessibilityRole="button" style={[styles.lcChip, on && styles.lcChipOn]}
                                onPress={() => { setLcRetient(value); remember('seanceRetient', value, normalizedTask.id); }}>
                                <Text style={[styles.lcChipTitle, on && styles.lcChipTitleOn]}>{title}</Text>
                                <Text style={styles.lcChipHint}>{hint}</Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      </>
                    ) : null}
                    </OptionTab>
                    <OptionTab label="Plus">
                    <View style={styles.lcRow}>
                      {inStandardFlow ? null : <Pressable accessibilityRole="button" style={styles.lcChip} onPress={() => { setLcDisplayOpen(false); setExecutionSaveNoteVisible(true); }}>
                        <Text style={styles.lcChipTitle}>Note</Text>
                        <Text style={styles.lcChipHint} numberOfLines={1}>{executionSaveNote.trim() || "de l'exécution"}</Text>
                      </Pressable>}
                      <Pressable accessibilityRole="button" style={styles.lcChip} onPress={() => { setLcDisplayOpen(false); closeExecutionSaveSheet(); openWindowOptions(normalizedTask.id); }}>
                        <Text style={styles.lcChipTitle}>Réglages</Text>
                        <Text style={styles.lcChipHint}>de la Ling</Text>
                      </Pressable>
                    </View>
                    <Text style={styles.lcMemo}>Retenu pour cette Ling.</Text>
                    </OptionTab>
                  </OptionsSheet>
                ) : null}
                <NumberOriginSheet data={numberOrigin} onClose={() => setNumberOrigin(null)}
                  onSettings={() => { closeExecutionSaveSheet(); router.push(settingsRoute(normalizedTask) as never); }}
                  onReports={() => { closeExecutionSaveSheet(); router.push({ pathname: "/LingDashboardScreen", params: { taskId: normalizedTask.id, page: "history" } } as never); }} />
                {nbCompact ? (
                  <>
                    <OptionsSheet visible={nbOptionsOpen} onClose={() => setNbOptionsOpen(false)} title="Options">
                      <OptionLink icon="create-outline" label="Note de l'exécution"
                        hint={executionSaveNote.trim() ? executionSaveNote.trim() : "Aucune note"}
                        onPress={() => { setNbOptionsOpen(false); setExecutionSaveNoteVisible(true); }} />
                      <OptionLink icon="calendar-outline" label="Date de l'exécution" hint={formatHumanDate(executionSaveDate)}
                        onPress={() => { setNbOptionsOpen(false); openExecutionSaveDatePicker(); }} />
                      <OptionLink icon="settings-outline" label="Réglages de la Ling"
                        onPress={() => { setNbOptionsOpen(false); closeExecutionSaveSheet(); openWindowOptions(normalizedTask.id); }} />
                    </OptionsSheet>
                    <OptionsSheet visible={nbPasteOpen} onClose={() => setNbPasteOpen(false)} title="Coller plusieurs lignes">
                      <Text style={{ color: activePalette.textMuted, fontSize: 12.5, fontWeight: "600" }}>
                        {`Une ligne par enregistrement. Colonnes dans l'ordre : ${countingColumns.map((c) => c.label).join(", ")}. Séparez-les par une tabulation, « ; » ou « , ».`}
                      </Text>
                      <TextInput value={nbPasteText} onChangeText={setNbPasteText} multiline placeholder="Collez ici…" placeholderTextColor={activePalette.textMuted}
                        style={{ backgroundColor: activePalette.surface, borderColor: activePalette.border, borderRadius: 12, borderWidth: 1, color: activePalette.text, minHeight: 120, padding: 10, textAlignVertical: "top" }} />
                      <Pressable accessibilityRole="button" onPress={() => {
                        const rows = parseCountingPaste(nbPasteText, countingColumns);
                        if (!rows.length) { Alert.alert("Rien à ajouter", "Aucune ligne complète n'a été reconnue."); return; }
                        setCountingRows((current) => [...current, ...rows]);
                        setNbPasteText(""); setNbPasteOpen(false);
                      }} style={{ alignItems: "center", backgroundColor: activePalette.primary, borderRadius: 12, paddingVertical: 12 }}>
                        <Text style={{ color: activePalette.primaryText, fontSize: 14, fontWeight: "800" }}>Ajouter les lignes</Text>
                      </Pressable>
                    </OptionsSheet>
                  </>
                ) : null}
                {lcCompact ? (
                  <OptionsSheet visible={lcOptionsOpen} onClose={() => setLcOptionsOpen(false)} title="Options">
                    <OptionLink icon="eye-outline" label="Affichage de cette fenêtre"
                      hint={`Saisie ${lcEntryAtBottom ? 'en bas' : 'en haut'} · ${lcZoneShows === 'solde' ? 'solde' : lcZoneShows === 'both' ? 'total et solde' : 'total'}`}
                      onPress={() => { setLcOptionsOpen(false); setLcDisplayOpen(true); }} />
                    {inStandardFlow ? null : <OptionLink icon="create-outline" label="Note de l'exécution"
                      hint={executionSaveNote.trim() ? executionSaveNote.trim() : "Aucune note"}
                      onPress={() => { setLcOptionsOpen(false); setExecutionSaveNoteVisible(true); }} />}
                    <OptionLink icon="calendar-outline" label="Date de l'exécution" hint={formatHumanDate(executionSaveDate)}
                      onPress={() => { setLcOptionsOpen(false); openExecutionSaveDatePicker(); }} />
                    <OptionLink icon="settings-outline" label="Réglages de la Ling"
                      onPress={() => { setLcOptionsOpen(false); closeExecutionSaveSheet(); openWindowOptions(normalizedTask.id); }} />
                  </OptionsSheet>
                ) : null}
                {normalizedTask.trackingType === "execution" && !executionSaveSheetReadOnly && programmedActive ? (
                  <View style={{ gap: 6 }}>
                    <ProgrammedEntry times={programmedSlots} doneTimes={doneSlotsToday} presentation={execEntry.presentation}
                      openMin={openMinOf(normalizedTask)} toleranceMin={entryToleranceOf(normalizedTask)} busy={executionActionInProgress}
                      onPick={(t) => { setPlannedExecutionTime(t); void handleExecutionSave("1", { plannedTime: t }); }}
                      onEdit={() => { closeExecutionSaveSheet(); openWindowOptions(normalizedTask.id); }} />
                    <EntrySwitch active={execEntry.presentation} onChange={(id) => setExecEntry({ presentation: id })}
                      options={[{ id: 'cards', label: 'Cartes' }, { id: 'timeline', label: 'Frise' }, { id: 'button', label: 'Bouton' }]} />
                  </View>
                ) : null}
                {normalizedTask.trackingType === "execution" && !executionSaveSheetReadOnly && !programmedActive && plannedExecutionTimesOnDate(normalizedTask,executionSaveDate).length > 0 ? (
                  <FocusGrid columns={2} items={plannedExecutionTimesOnDate(normalizedTask,executionSaveDate)} itemKey={(time) => time} label="Créneaux prévus"
                    renderItem={(time) => <FocusButton label={time} primary={time === plannedExecutionTime || plannedExecutionTimesOnDate(normalizedTask,executionSaveDate).length === 1}
                      onPress={() => setPlannedExecutionTime(time)} />}
                  />
                ) : null}
                {pcCompact ? (
                  <OptionsSheet visible={pcOptionsOpen} onClose={() => setPcOptionsOpen(false)} title="Options">
                    <OptionLink icon="calendar-outline" label="Date et heure" hint={`${formatHumanDate(executionSaveDate)} · ${new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`}
                      onPress={() => { setPcOptionsOpen(false); openExecutionSaveDatePicker(); }} />
                    <ExecutionProofPicker value={executionProofUri} onChange={setExecutionProofUri} disabled={executionSaving} />
                    <OptionLink icon="settings-outline" label="Autres options de la liste"
                      onPress={() => { setPcOptionsOpen(false); closeExecutionSaveSheet(); router.push(settingsRoute(normalizedTask) as never); }} />
                  </OptionsSheet>
                ) : null}
                {executionSaveDatePickerVisible ? (
                  <DateTimePicker
                    mode="date"
                    value={dateKeyToDate(executionSaveDate || todayKey())}
                    display="spinner"
                    onChange={handleExecutionSaveDateChange}
                  />
                ) : null}
              </View>
              {normalizedTask.trackingType === "chronocompta" ? (
                <>
                  <ScrollView
                    automaticallyAdjustKeyboardInsets
                    style={styles.saveModalScroll}
                    contentContainerStyle={[
                      styles.saveModalScrollContent,
                      styles.saveModalChronocomptaScrollContent,
                    ]}
                    showsVerticalScrollIndicator={false}
                  >
                    <View style={styles.saveModalChronocomptaCenter}>
                      <ChronocomptaExecutionOverview
                        task={normalizedTask}
                        executions={executions}
                        remainingSeconds={chronocomptaRemainingSeconds}
                        running={chronocomptaRunning}
                        currentIntervalIndex={chronocomptaCurrentIntervalIndex}
                        hits={chronocomptaHits}
                        stepMinutes={chronocomptaStepMinutes}
                        onStartPause={handleChronocomptaStartPause}
                      />
                    </View>
                  </ScrollView>
                </>
              ) : normalizedTask.trackingType === "list_calculated" ? (
                <ScrollView
                  automaticallyAdjustKeyboardInsets
                  style={styles.saveModalScroll}
                  contentContainerStyle={[
                    styles.saveModalFormScrollContent,
                    !isKeyboardVisible &&
                      styles.saveModalFormScrollContentWithFloatingActions,
                  ]}
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
                >
                  <View style={[styles.saveModalListBlock, lcCompact && { gap: 8 }]}>
                    {(() => {
                      /* La zone de synthèse : chaque repère garde son écriture, en une ou deux lignes.
                         Un appui long l'ouvre aux réglages d'affichage. */
                      if (lcCompact && lcGroupageOn) {
                        const g = lcOpenGroup ? lcGroups.find((x) => x.id === lcOpenGroup) : undefined;
                        const cur = normalizedTask.valueConfig.listeDevise || "";
                        const soldeAll = groupedValue(executionCashierItems, "solde");
                        const totalAll = groupedValue(executionCashierItems, "total");
                        const gTotal = g ? itemsOfGroup(executionCashierItems, g.id).reduce((n, it) => n + getCashierExecutionTotal(it), 0) : 0;
                        const big = g ? gTotal : lcRetient === "total" ? totalAll : soldeAll;
                        const k = g ? `TOTAL ${g.name.toUpperCase()} · COMPTÉ EN ${g.sign === -1 ? "MOINS" : "PLUS"}` : `${lcRetient === "total" ? "TOTAL" : "SOLDE"} DE LA SÉANCE · ${lcOccLabel.toUpperCase()}`;
                        const right = g ? `${itemsOfGroup(executionCashierItems, g.id).filter((it) => !it.parentId).length} lignes` : `${lcGroups.length} sous-liste${lcGroups.length > 1 ? "s" : ""}`;
                        return (
                          <Pressable accessibilityRole="button" onLongPress={() => setLcDisplayOpen(true)} delayLongPress={400}
                            style={{ backgroundColor: activePalette.surface, borderColor: activePalette.border, borderRadius: 13, borderWidth: 1, paddingHorizontal: 11, paddingVertical: 8 }}>
                            <Text style={{ color: activePalette.textMuted, fontSize: 9.5, fontWeight: "800", letterSpacing: 0.7 }}>{k}</Text>
                            <View style={{ alignItems: "baseline", flexDirection: "row", justifyContent: "space-between" }}>
                              <Text style={{ color: !g && big < 0 ? activePalette.danger : activePalette.text, fontSize: 19, fontWeight: "800" }}>{big < 0 ? "−" : ""}{formatCashierAmount(Math.abs(big))}<Text style={{ color: activePalette.textMuted, fontSize: 12, fontWeight: "700" }}>{cur ? ` ${cur}` : ""}</Text></Text>
                              <Text style={{ color: activePalette.textMuted, fontSize: 11, fontWeight: "700" }}>{right}</Text>
                            </View>
                          </Pressable>
                        );
                      }
                      const listTotal = (normalizedTask.valueConfig.listType ?? "single") === "single"
                        ? lcSum(executionCashierItems)
                        : (executionPreviewValue || lcSum(executionCashierItems));
                      const listTarget = Number(normalizedTask.targetValue) || 0;
                      const listCurrency = normalizedTask.valueConfig.listeDevise || undefined;
                      const savedReference = normalizedTask.valueConfig.listeReference;
                      /* Même règle que le tableau de bord : un objectif posé vaut repère. */
                      const reference = savedReference && savedReference !== "aucune" ? savedReference : (listTarget > 0 ? "objectif" : "aucune");
                      const multiLists = (normalizedTask.valueConfig.listeOrganisation ?? (normalizedTask.valueConfig.listType === "multiple" ? "multiple" : "unique")) === "multiple";
                      /* Plusieurs listes : le repère porte sur le cumul de toutes les listes. */
                      const currentTitleKey = executionSaveListTitle.trim().toLowerCase();
                      const cumul = multiLists
                        ? executions.filter((e) => e.trackingType === "list_calculated" && (e.listeTitre ?? e.listTitle ?? "").trim().toLowerCase() !== currentTitleKey).reduce((n, e) => n + (Number(e.value) || 0), 0) + listTotal
                        : listTotal;
                      const hasRef = reference !== "aucune" && listTarget > 0;
                      const listPercent = hasRef ? Math.min(100, Math.round((cumul / listTarget) * 100)) : 0;
                      const remaining = listTarget - cumul;
                      const over = hasRef && remaining < 0;
                      const near = hasRef && !over && listTarget > 0 && remaining <= listTarget * 0.1;
                      const money = (v: number) => `${formatCashierAmount(v)}${listCurrency ? ` ${listCurrency}` : ""}`;
                      const accent = over ? activePalette.danger : near ? activePalette.warning : activePalette.primary;
                      const label = multiLists ? "TOTAL DE CETTE LISTE" : reference === "budget" ? "BUDGET" : "TOTAL LISTE";
                      const showSolde = lcZoneShows !== "total" && hasRef;
                      const showTotal = lcZoneShows !== "solde" || !hasRef;
                      return (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityHint="Appui long : réglages d'affichage"
                          onPress={() => setNumberOrigin({
                            label,
                            value: `${formatCashierAmount(listTotal)}${listCurrency ? ` ${listCurrency}` : ""}`,
                            tone: over ? "warn" : hasRef ? "ok" : "plain",
                            status: over
                              ? `${reference === "budget" ? "Budget" : "Objectif"} dépassé de ${money(-remaining)}`
                              : hasRef
                                ? `${Math.round(listPercent)} % de ${reference === "budget" ? "ton budget" : "ton objectif"} · il reste ${money(remaining)}`
                                : `${executionCashierItems.length} ligne${executionCashierItems.length > 1 ? "s" : ""} saisie${executionCashierItems.length > 1 ? "s" : ""}, sans objectif`,
                            tips: over
                              ? ["Relis les dernières lignes : une erreur ou un doublon est vite arrivé.", "Si la dépense est voulue, révise le budget pour garder un suivi juste."]
                              : near
                                ? ["Tu approches de la limite : garde un œil sur les prochaines lignes."]
                                : !hasRef ? ["Fixe un objectif ou un budget pour savoir si tu le respectes."] : [],
                            settingsHint: reference === "budget" ? "le budget" : "l’objectif",
                          })}
                          onLongPress={lcCompact ? () => setLcDisplayOpen(true) : undefined}
                          delayLongPress={400}
                          style={{ backgroundColor: activePalette.surface, borderColor: activePalette.border, borderRadius: 13, borderWidth: 1, paddingHorizontal: 11, paddingVertical: 8 }}
                        >
                          <Text style={{ color: activePalette.textMuted, fontSize: 9.5, fontWeight: "800", letterSpacing: 0.7, lineHeight: 14 }}>{label}</Text>
                          <View style={{ alignItems: "baseline", flexDirection: "row", gap: 7, justifyContent: "space-between" }}>
                            <View style={{ alignItems: "baseline", flexDirection: "row", flexShrink: 1, gap: 4 }}>
                              <AliveValue
                                value={String(showTotal ? listTotal : Math.abs(remaining))}
                                format={(n) => formatTotalAmount(n, lcCompact ? lcAmountStyle : "full")}
                                style={{ color: showTotal ? activePalette.text : accent, fontSize: 19, fontWeight: "800", letterSpacing: 0, lineHeight: 29 }}
                              />
                              <Text numberOfLines={1} style={{ color: activePalette.textMuted, flexShrink: 1, fontSize: 12, fontWeight: "700" }}>
                                {reference === "budget" && hasRef && showTotal ? `sur ${formatCashierAmount(listTarget)}${listCurrency ? ` ${listCurrency}` : ""}` : listCurrency ?? ""}
                              </Text>
                            </View>
                            <Text numberOfLines={1} style={{ color: activePalette.textMuted, fontSize: 11, fontWeight: "700" }}>
                              {multiLists && !hasRef
                                ? `Cumul ${formatCashierAmount(cumul)}`
                                : !hasRef
                                  ? `${executionCashierItems.length} ligne${executionCashierItems.length > 1 ? "s" : ""}`
                                  : reference === "budget"
                                    ? <>{over ? "dépassé de " : "reste "}<Text style={{ color: accent }}>{formatCashierAmount(Math.abs(remaining))}</Text></>
                                    : <>{multiLists ? `Cumul ${formatCashierAmount(cumul)} · ` : `Objectif ${lcCompact ? formatTotalAmount(listTarget, lcAmountStyle) : formatCashierAmount(listTarget)} · `}<Text style={{ color: accent }}>{listPercent} %</Text></>}
                            </Text>
                          </View>
                          {hasRef ? (
                            <View style={{ backgroundColor: activePalette.surfaceSecondary, borderRadius: 4, height: 5, marginTop: 6, overflow: "hidden" }}>
                              <View style={{ backgroundColor: accent, height: 5, width: `${listPercent}%` as `${number}%` }} />
                            </View>
                          ) : null}
                          {showSolde && showTotal ? (
                            <Text style={{ color: activePalette.textMuted, fontSize: 11, fontWeight: "700", marginTop: 4 }}>
                              {over ? `Dépassé de ${money(-remaining)}` : `Solde restant ${money(remaining)}`}
                            </Text>
                          ) : null}
                          {reference === "budget" ? (
                            <Pressable
                              accessibilityRole="button"
                              hitSlop={6}
                              onPress={() => { closeExecutionSaveSheet(); router.push({ pathname: "/ListBudgetRevisionsScreen", params: { taskId: normalizedTask.id } } as never); }}
                            >
                              <Text style={{ color: activePalette.primary, fontSize: 11.5, fontWeight: "800", marginTop: 6 }}>⇅ Révisions du budget</Text>
                            </Pressable>
                          ) : null}
                        </Pressable>
                      );
                    })()}
                    {(normalizedTask.valueConfig.listeOrganisation ?? (normalizedTask.valueConfig.listType === "multiple" ? "multiple" : "unique")) === "multiple" ? (
                      <View style={{ alignItems: "center", backgroundColor: activePalette.surface, borderColor: activePalette.border, borderRadius: 13, borderWidth: 1, flexDirection: "row", gap: 7, paddingHorizontal: 9, paddingVertical: 7 }}>
                        <Text style={{ color: activePalette.textMuted, fontSize: 10, fontWeight: "800", letterSpacing: 0.6 }}>LISTE</Text>
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7 }}>
                          {listCalculatedListOptions.map((option) => {
                            const on = executionSaveListTitle === option.title;
                            return (
                              <Pressable key={option.title} accessibilityRole="button" disabled={option.complete}
                                onPress={() => { if (!on) openListCalculatedExecutionSheet(option.source, false); }}
                                style={{ backgroundColor: on ? activePalette.primaryContainer : activePalette.surfaceSecondary, borderRadius: 8, opacity: option.complete ? 0.5 : 1, paddingHorizontal: 9, paddingVertical: 5 }}>
                                <Text style={{ color: on ? activePalette.primary : activePalette.textMuted, fontSize: 11.5, fontWeight: "700" }}>{option.title}</Text>
                              </Pressable>
                            );
                          })}
                          <Pressable accessibilityRole="button" onPress={() => {
                            if (!executionSaveListTitle) return;
                            setExecutionSaveListTitle("");
                            setExecutionListIncomplete(false);
                            setExecutionCashierItems([]);
                            setExecutionPointageBaselineItems([]);
                            setExecutionRemovedCashierItems([]);
                            setExecutionListValuesText("");
                            setExecutionSaveNote("");
                          }} style={{ borderColor: activePalette.border, borderRadius: 8, borderStyle: "dashed", borderWidth: 1, paddingHorizontal: 9, paddingVertical: 5 }}>
                            <Text style={{ color: executionSaveListTitle ? activePalette.textMuted : activePalette.primary, fontSize: 11.5, fontWeight: "700" }}>+ Nouvelle</Text>
                          </Pressable>
                        </ScrollView>
                      </View>
                    ) : null}
                    {lcCompact && lcGroupageOn && !lcOpenGroup ? (
                      <GroupageBoard
                        groups={lcGroups}
                        items={executionCashierItems}
                        readOnly={!canEditTask}
                        compact={lcAmountStyle === 'compact'}
                        onOpen={setLcOpenGroup}
                        onAdd={(name) => {
                          const g = newGroup(name, lcGroups.length === 0 ? -1 : 1);
                          const next = [...lcGroups, g];
                          setLcGroups(next);
                          writeGroups(normalizedTask.id, next);
                          setLcOpenGroup(g.id);
                        }}
                      />
                    ) : (
                    <CashierListInput
                      items={lcCompact && lcGroupageOn && lcOpenGroup ? itemsOfGroup(executionCashierItems, lcOpenGroup) : executionCashierItems}
                      onItemsChange={lcCompact && lcGroupageOn && lcOpenGroup ? (next: CashierLineItem[]) => {
                        const g = lcGroups.find((x) => x.id === lcOpenGroup);
                        const others = executionCashierItems.filter((it) => it.groupeId !== lcOpenGroup);
                        handleExecutionCashierItemsChange([...others, ...next.map((it) => ({ ...it, groupeId: lcOpenGroup, groupeNom: g?.name, groupeSign: g?.sign ?? 1 }))]);
                      } : handleExecutionCashierItemsChange}
                      readOnly={executionSaveSheetReadOnly || !canEditTask}
                      showValidationActions={false}
                      showAddButton={!executionSaveSheetReadOnly}
                      showBulkButton={!lcCompact}
                      bulkRequest={lcBulkRequest}
                      newestFirst={lcCompact && !lcEntryAtBottom}
                      entryAtBottom={lcCompact && lcEntryAtBottom}
                      maquette={lcCompact}
                      autoFocusInput={lcCompact && kbRequested}
                      onInputFocusChange={lcCompact ? setLcInputFocused : undefined}
                      compactAmounts={lcCompact && lcAmountStyle === 'compact'}
                    />
                    )}
                  </View>
                </ScrollView>
              ) : normalizedTask.trackingType === "pointage_calculation" ? (
                <View style={[styles.saveModalPointageLayout, pcCompact && { gap: 8 }]}>
                  <View style={styles.saveModalPointageStickyHeader}>
                    <Pressable accessibilityRole="button" accessibilityHint="Voir d’où vient ce chiffre" onPress={() => {
                      const sm = executionPointageCalculationSummary;
                      const left = Math.max(0, executionPointageCalculationTotals.total - executionPointageCalculationTotals.realized);
                      setNumberOrigin({
                        label: "SCORE DU CONTRÔLE",
                        value: `${formatCashierAmount(executionPointageCalculationTotals.realized)} / ${formatCashierAmount(executionPointageCalculationTotals.total)} ${pointageCalculationUnit(normalizedTask)}`,
                        tone: left === 0 ? "ok" : "warn",
                        status: left === 0 ? "Contrôle complet : tout est pointé" : `${sm?.completeCount ?? 0} ligne(s) pointée(s) sur ${sm?.totalPoints ?? 0} · il reste ${formatCashierAmount(left)}`,
                        tips: [
                          ...((sm?.partialCount ?? 0) > 0 ? [`${sm?.partialCount} ligne(s) partielle(s) : termine-les pour gagner les points restants.`] : []),
                          ...(left > 0 && !sm?.partialCount ? ["Pointe les lignes restantes une à une pour finir le contrôle."] : []),
                        ],
                        settingsHint: "la liste",
                      });
                    }} style={[styles.saveModalPointageSummaryCard, { gap: 3, paddingHorizontal: 11, paddingVertical: 8, borderRadius: 13 }]}>
                      <Text style={[styles.saveModalPointageSummaryLabel, { fontSize: 9.5, fontWeight: "800", letterSpacing: 0.7, lineHeight: 14, textTransform: "uppercase" }]}>Score du contrôle</Text>
                      <View style={{ alignItems: "baseline", flexDirection: "row", justifyContent: "space-between", gap: 7 }}>
                        <Text numberOfLines={1} style={{ fontVariant: ["tabular-nums"] }}>
                          <Text style={[styles.saveModalPointageSummaryValuePrimary, { fontSize: 19, fontWeight: "800", lineHeight: 29 }]}>{formatCashierAmount(executionPointageCalculationTotals.realized)}</Text>
                          <Text style={[styles.saveModalPointageSummaryValueSecondary, { fontSize: 12, fontWeight: "700" }]}>{` / ${formatCashierAmount(executionPointageCalculationTotals.total)} ${pointageCalculationUnit(normalizedTask)}`}</Text>
                        </Text>
                        <Text style={{ color: activePalette.primary, fontSize: 11, fontWeight: "800" }}>{`${Math.round(executionPointageCalculationSummary?.completionPercent ?? 0)} %`}</Text>
                      </View>
                      <View style={styles.saveModalPointageProgressTrack}>
                        <View style={[styles.saveModalPointageProgressFill, { width: `${Math.max(3, executionPointageCalculationSummary?.completionPercent ?? 0)}%` }]} />
                      </View>
                      <View style={[styles.saveModalPointageSummaryFooter, { marginTop: 5 }]}>
                        <Text style={[styles.saveModalPointageSummaryFooterText, { fontSize: 11, fontWeight: "700", lineHeight: 16.5 }]}>
                          {`${executionPointageCalculationSummary?.completeCount ?? 0} / ${executionPointageCalculationSummary?.totalPoints ?? 0} pointée${(executionPointageCalculationSummary?.completeCount ?? 0) > 1 ? "s" : ""}${(executionPointageCalculationSummary?.partialCount ?? 0) > 0 ? ` · ${executionPointageCalculationSummary?.partialCount} partielle${(executionPointageCalculationSummary?.partialCount ?? 0) > 1 ? "s" : ""}` : ""}`}
                        </Text>
                        <Text style={[styles.saveModalPointageSummaryFooterText, { fontSize: 11, fontWeight: "700", lineHeight: 16.5 }]}>
                          {`reste ${formatCashierAmount(Math.max(0, executionPointageCalculationTotals.total - executionPointageCalculationTotals.realized))}`}
                        </Text>
                      </View>
                    </Pressable>
                  </View>
                  <View style={styles.saveModalPointageInputArea}>
                    <CashierListInput
                      items={
                        canEditTask
                          ? executionCashierItems
                          : readOnlyPointageCalculationItems
                      }
                      onItemsChange={handleExecutionCashierItemsChange}
                      readOnly={!canEditTask}
                      allowPartial={normalizedTask.valueConfig.pointageAllowPartial!==false}
                      maquette={pcCompact}
                      showBulkButton={!pcCompact}
                      bulkRequest={pcCompact ? lcBulkRequest : undefined}
                      scrollableList
                      scrollListBottomPadding={
                        executionFloatingActionsBottom + 92
                      }
                    />
                  </View>
                </View>
              ) : normalizedTask.trackingType === "evolution" ? (
                <ScrollView
                  automaticallyAdjustKeyboardInsets
                  style={styles.saveModalScroll}
                  contentContainerStyle={[
                    styles.saveModalFormScrollContent,
                    !isKeyboardVisible &&
                      styles.saveModalFormScrollContentWithFloatingActions,
                  ]}
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
                >
                  {evolutionUndo ? (
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: activePalette.text, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, marginBottom: 10 }}>
                      <Text style={{ flex: 1, color: activePalette.background, fontWeight: "700", fontSize: 13 }}>{evolutionUndo.label}</Text>
                      <Pressable accessibilityRole="button" hitSlop={10} onPress={() => { setExecutionSelectedEvolutionIndex(evolutionUndo.previous); setEvolutionUndo(null); }}>
                        <Text style={{ color: activePalette.primary, fontWeight: "800" }}>Annuler</Text>
                      </Pressable>
                    </View>
                  ) : null}
                  <View style={styles.evolutionSheetList}>
                    {evolutionStepOptions.map((step, index) => {
                      const selected =
                        executionSelectedEvolutionIndex === index;
                      const completed = index < executionSelectedEvolutionIndex;
                      const pending = index > executionSelectedEvolutionIndex;
                      const cumulativePercent = getEvolutionRatio(
                        index,
                        evolutionSteps,
                      );
                      return (
                        <View
                          key={`${step.label}-${index}`}
                          style={styles.evolutionSheetItem}
                        >
                          <View style={styles.evolutionSheetTimeline}>
                            <View
                              style={[
                                styles.evolutionSheetDot,
                                completed && styles.evolutionSheetDotCompleted,
                                selected && styles.evolutionSheetDotSelected,
                                pending && styles.evolutionSheetDotPending,
                              ]}
                            >
                              {completed ? (
                                <Ionicons
                                  name="checkmark"
                                  size={12}
                                  color={activePalette.onAccent}/>
                              ) : (
                                <Text
                                  style={[
                                    styles.evolutionSheetDotIndex,
                                    pending &&
                                      styles.evolutionSheetDotIndexPending,
                                  ]}
                                >
                                  {index + 1}
                                </Text>
                              )}
                            </View>
                            {index < evolutionStepOptions.length - 1 ? (
                              <View
                                style={[
                                  styles.evolutionSheetLine,
                                  completed &&
                                    styles.evolutionSheetLineCompleted,
                                ]}
                              />
                            ) : null}
                          </View>
                          <Pressable
                            onPress={() => {
                              if (index === executionSelectedEvolutionIndex) return;
                              setEvolutionUndo({ previous: executionSelectedEvolutionIndex, label: `Étape ${index + 1} · ${step.label} · ${formatCompactNumber(cumulativePercent)} %` });
                              setEvolutionReachedAt((current) => ({ ...current, [index]: new Date().toISOString() }));
                              setExecutionSelectedEvolutionIndex(index);
                            }}
                            style={[
                              styles.evolutionSheetCard,
                              selected && styles.evolutionSheetCardSelected,
                            ]}
                          >
                            <Text style={styles.evolutionSheetStepTag}>
                              {selected ? "ÉTAPE ACTUELLE" : `ÉTAPE ${index + 1}`}
                              {evolutionReachedAt[index] && index <= executionSelectedEvolutionIndex
                                ? ` · ATTEINTE À ${new Date(evolutionReachedAt[index]).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`
                                : ""}
                            </Text>
                            <View style={styles.evolutionSheetHeaderRow}>
                              <Text
                                style={[
                                  styles.evolutionSheetTitle,
                                  completed &&
                                    styles.evolutionSheetTitleCompleted,
                                  selected &&
                                    styles.evolutionSheetTitleSelected,
                                  pending && styles.evolutionSheetTitlePending,
                                ]}
                              >
                                {step.label}
                              </Text>
                              <Text style={styles.evolutionSheetValueBadge}>
                                {formatCompactNumber(cumulativePercent)} %
                              </Text>
                            <View style={[styles.evolutionSheetActionsRow, { marginLeft: 10 }]}>
                              <Pressable
                                onPress={() => {
                                  setExecutionStepNoteSheetIndex(index);
                                  setExecutionStepNoteDraft(
                                    executionEvolutionNotes[String(index)] ??
                                      "",
                                  );
                                }}
                                style={[
                                  styles.evolutionSheetIconButton,
                                  Boolean(
                                    executionEvolutionNotes[
                                      String(index)
                                    ]?.trim(),
                                  ) && styles.evolutionSheetIconButtonActive,
                                ]}
                              >
                                <Ionicons
                                  name="create-outline"
                                  size={16}
                                  color={
                                    Boolean(
                                      executionEvolutionNotes[
                                        String(index)
                                      ]?.trim(),
                                    )
                                      ? activePalette.background
                                      : activePalette.textSecondary
                                  }
                                />
                              </Pressable>
                            </View>
                            </View>
                          </Pressable>
                        </View>
                      );
                    })}
                  </View>
                </ScrollView>
              ) : nbCompact ? (
                (() => {
                  const base = executions.reduce((sum, item) => sum + (Number(item.value) || 0), 0);
                  const total = base + countingRows.length;
                  const target = Math.max(0, normalizedTask.targetValue || 0);
                  const todayN = executions.filter((item) => item.date === executionSaveDate).reduce((sum, item) => sum + (Number(item.value) || 0), 0) + countingRows.length;
                  const gap = total - target;
                  return (
                    <View style={{ gap: 8 }}>
                      <ExecZone label="LIGNES" big={String(total)} onPress={() => setNumberOrigin({
                        label: "LIGNES", value: String(total),
                        tone: target > 0 ? (gap >= 0 ? "ok" : "warn") : "plain",
                        status: target > 0 ? (gap >= 0 ? `Cible atteinte (${target} lignes)` : `Il manque ${Math.abs(gap)} ligne${Math.abs(gap) > 1 ? "s" : ""} pour atteindre ${target}`) : `${total} ligne${total > 1 ? "s" : ""} enregistrée${total > 1 ? "s" : ""}, sans cible`,
                        tips: target > 0 && gap < 0 ? ["Colle plusieurs lignes d’un coup pour avancer plus vite."] : target === 0 ? ["Fixe une cible de lignes pour mesurer ton avancement."] : [],
                        settingsHint: "la liste",
                      })} unit={todayN > 0 ? `· +${todayN} aujourd'hui` : undefined}
                        percent={target > 0 ? (total / target) * 100 : undefined}
                        right={target > 0 ? <>{`Cible ${target} · `}<Text style={{ color: activePalette.primary }}>{`${gap >= 0 ? "+" : "−"}${Math.abs(gap)}`}</Text></> : undefined} />
                      <CompactCountingInput columns={countingColumns} step={countingStep} draft={countingDraft}
                        onIssue={(title, message) => Alert.alert(title, message)}
                        onChange={(draft, step, completed) => {
                          setCountingDraft(draft);
                          setCountingStep(step);
                          if (completed) setCountingRows((current) => [...current, completed]);
                        }} />
                      {countingRows.length ? (
                        <ExecLines>
                          {countingRows.map((row, index) => ({ row, index })).reverse().map(({ row, index }, i) => (
                            <ExecLine key={`${index}-${String(row[countingColumns[0]?.id] ?? "")}`} first={i === 0} circle={String(base + index + 1)}
                              name={String(row[countingColumns[0]?.id] ?? "Ligne")}
                              sub={countingColumns.slice(1).map((column) => String(row[column.id] ?? "")).filter(Boolean).join(" · ")}
                              onLongPress={() => setCountingRows((current) => current.filter((_, rowIndex) => rowIndex !== index))} />
                          ))}
                        </ExecLines>
                      ) : null}
                      {countingRows.length ? <Text style={{ color: activePalette.textMuted, fontSize: 11, fontWeight: "600", textAlign: "center" }}>Appui long sur une ligne pour la retirer</Text> : null}
                    </View>
                  );
                })()
              ) : normalizedTask.trackingType === "counting_list" ? (
                <>
                  <View style={styles.countingListHeader}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.countingListLabel}>Lignes de cette exécution</Text>
                      <Text style={styles.countingListCount}>{countingRows.length}</Text>
                    </View>
                    <View style={styles.countingListBadge}>
                      <Text style={styles.countingListBadgeText}>Cumul {executions.reduce((sum, item) => sum + (Number(item.value) || 0), 0)} ligne(s)</Text>
                    </View>
                  </View>

                  <SequentialCountingInput columns={countingColumns} step={countingStep} draft={countingDraft}
                    onIssue={(title, message) => Alert.alert(title, message)}
                    onChange={(draft, step, completed) => {
                      setCountingDraft(draft);
                      setCountingStep(step);
                      if (completed) setCountingRows((current) => [...current, completed]);
                    }} />

                  {countingRows.length ? (
                    <FocusGrid items={countingRows.map((row, index) => ({ row, index }))}
                      itemKey={({ row, index }) => `${index}-${String(row[countingColumns[0]?.id] ?? '')}`}
                      label="Pages des lignes saisies" renderItem={({ row, index }) => (
                        <View style={styles.countingRowItem}>
                          <View style={styles.countingRowIndex}><Text style={styles.countingRowIndexText}>{index + 1}</Text></View>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.countingRowName} numberOfLines={1}>{String(row[countingColumns[0]?.id] ?? 'Ligne')}</Text>
                            <Text style={styles.countingRowMeta} numberOfLines={1}>
                              {countingColumns.slice(1).map((column) => String(row[column.id] ?? '')).filter(Boolean).join(' · ')}
                            </Text>
                          </View>
                          <Pressable accessibilityRole="button" accessibilityLabel={`Retirer la ligne ${index + 1}`}
                            onPress={() => setCountingRows((current) => current.filter((_, rowIndex) => rowIndex !== index))} style={styles.countingRemove}>
                            <Ionicons name="trash-outline" size={15} color={activePalette.danger} />
                          </Pressable>
                        </View>
                      )} />
                  ) : null}

                  <TextInput
                    value={executionSaveNote}
                    onChangeText={setExecutionSaveNote}
                    multiline
                    placeholder="Ajouter une note..."
                    placeholderTextColor={screenColors.subtle}
                    style={styles.saveModalInput}
                  />
                </>
              ) : normalizedTask.trackingType === "counter" ? (
                <ScrollView style={styles.saveModalScroll} automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:10,paddingBottom:4}}>
                  <View style={styles.counterSheetTotal}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.counterSheetLabel}>Total actuel</Text>
                      <Text style={styles.counterSheetTotalValue}>
                        {formatCompactNumber(counterBaseTotal)} {quantityUnit(normalizedTask)}
                      </Text>
                    </View>
                    {normalizedTask.targetValue > 0 ? (
                      <View style={styles.counterSheetTarget}>
                        <Ionicons name="flag-outline" size={13} color={activePalette.primary} />
                        <Text style={styles.counterSheetTargetText}>
                          Objectif {formatCompactNumber(normalizedTask.targetValue)}
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  <View style={styles.counterModeRow}>
                    <Pressable
                      onPress={() => { setCounterEntryMode("delta"); applyCounterDraft(counterAmount, "delta"); }}
                      style={[styles.counterModeButton, counterEntryMode === "delta" && styles.counterModeButtonActive]}
                    >
                      <Ionicons name="add-circle-outline" size={14} color={counterEntryMode === "delta" ? activePalette.background : activePalette.textSecondary} />
                      <Text style={[styles.counterModeText, counterEntryMode === "delta" && styles.counterModeTextActive]}>Ajouter / retirer</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => { setCounterEntryMode("absolute"); applyCounterDraft(String(counterBaseTotal + (Number(executionSaveValue) || 0)), "absolute"); }}
                      style={[styles.counterModeButton, counterEntryMode === "absolute" && styles.counterModeButtonActive]}
                    >
                      <Ionicons name="calculator-outline" size={14} color={counterEntryMode === "absolute" ? activePalette.background : activePalette.textSecondary} />
                      <Text style={[styles.counterModeText, counterEntryMode === "absolute" && styles.counterModeTextActive]}>Saisir le total</Text>
                    </Pressable>
                  </View>

                  <Text style={styles.counterSheetLabel}>
                    {counterEntryMode === "absolute" ? "Nouveau total" : "Quantité"}
                  </Text>
                  <TextInput
                    value={counterAmount}
                    onChangeText={(value) => applyCounterDraft(value)}
                    keyboardType="numeric"
                    placeholder={counterEntryMode === "absolute" ? String(counterBaseTotal) : "1"}
                    placeholderTextColor={screenColors.subtle}
                    style={styles.saveModalValueInput}
                  />
                  {counterEntryMode === "delta" ? (
                    <View style={styles.counterChipRow}>
                      {[1, 5, 10, 25, 50].map((step) => (
                        <Pressable key={step} onPress={() => applyCounterDraft(String(step))} style={styles.counterChip}>
                          <Text style={styles.counterChipText}>{step}</Text>
                        </Pressable>
                      ))}
                    </View>
                  ) : null}
                  <View style={styles.counterPreview}>
                    <Ionicons name="information-circle-outline" size={15} color={activePalette.primary} />
                    <Text style={styles.counterPreviewText}>
                      {counterEntryMode === "absolute"
                        ? `Variation : ${(Number(executionSaveValue) || 0) >= 0 ? "+" : ""}${formatCompactNumber(Number(executionSaveValue) || 0)} ${normalizedTask.valueConfig.valueUnit || ""}`
                        : `Nouveau total après validation : ${formatCompactNumber(counterBaseTotal + (Number(executionSaveValue) || 0))} ${normalizedTask.valueConfig.valueUnit || ""}`}
                    </Text>
                  </View>
                  <TextInput
                    value={executionSaveNote}
                    onChangeText={setExecutionSaveNote}
                    multiline
                    placeholder="Ajouter une note..."
                    placeholderTextColor={screenColors.subtle}
                    style={styles.saveModalInput}
                  />
                </ScrollView>
              ) : normalizedTask.trackingType === "execution" ? (
                /* Parcours standard : l'observation se met dans le rapport d'exécution. */
                inStandardFlow ? null : <>
                  <TextInput
                    value={executionSaveNote}
                    onChangeText={setExecutionSaveNote}
                    multiline
                    placeholder="Ajouter une note..."
                    placeholderTextColor={screenColors.subtle}
                    style={styles.saveModalInput}
                  />
                </>
              ) : (
                <>
                  <TextInput
                    value={executionSaveValue}
                    onChangeText={setExecutionSaveValue}
                    keyboardType="numeric"
                    placeholder="Valeur"
                    placeholderTextColor={screenColors.subtle}
                    style={styles.saveModalValueInput}
                  />
                  <TextInput
                    value={executionSaveNote}
                    onChangeText={setExecutionSaveNote}
                    multiline
                    placeholder="Ajouter une note..."
                    placeholderTextColor={screenColors.subtle}
                    style={styles.saveModalInput}
                  />
                </>
              )}
              {!inStandardFlow && !nbCompact && !["chronocompta", "rechute"].includes(normalizedTask.trackingType) && !((normalizedTask.trackingType === "list_calculated" || normalizedTask.trackingType === "pointage_calculation" || normalizedTask.trackingType === "evolution") && !executionSaveSheetReadOnly) ? (
                <ExecutionProofPicker
                  value={executionProofUri}
                  onChange={setExecutionProofUri}
                  disabled={executionSaving}
                  collapsed={normalizedTask.trackingType === "execution"}
                />
              ) : null}
              {(normalizedTask.reporting.extraFields ?? []).length ? (
                <View style={styles.extraReportBlock}>
                  <Text style={styles.extraReportTitle}>Ajout complément rapport</Text>
                  {(normalizedTask.reporting.extraFields ?? []).map((field) => (
                    <View key={field.id} style={styles.extraReportField}>
                      <Text style={styles.extraReportLabel}>
                        {field.title}{field.required ? ' *' : ''}
                      </Text>
                      {field.type === 'list' ? (
                        <View style={styles.extraReportOptions}>
                          {(field.options ?? []).map((option) => {
                            const selected = executionExtraValues[field.id] === option;
                            return (
                              <Pressable
                                key={option}
                                onPress={() =>
                                  setExecutionExtraValues((current) => ({
                                    ...current,
                                    [field.id]: option,
                                  }))
                                }
                                style={[styles.extraReportOption, selected && styles.extraReportOptionSelected]}
                              >
                                <Text style={[styles.extraReportOptionText, selected && styles.extraReportOptionTextSelected]}>
                                  {option}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      ) : (
                        <TextInput
                          value={executionExtraValues[field.id] ?? ''}
                          onChangeText={(value) =>
                            setExecutionExtraValues((current) => ({
                              ...current,
                              [field.id]: value,
                            }))
                          }
                          multiline
                          placeholder={field.title}
                          placeholderTextColor={screenColors.subtle}
                          style={styles.saveModalInput}
                        />
                      )}
                    </View>
                  ))}
                </View>
              ) : null}
              {normalizedTask.trackingType !== "chronocompta" ? (
                !canEditTask ? (
                  <View style={styles.saveModalActions}>
                    <Pressable
                      style={[
                        styles.saveModalButton,
                        styles.saveModalButtonMuted,
                      ]}
                      onPress={closeExecutionSaveSheet}
                    >
                      <Text style={styles.saveModalButtonText}>Fermer</Text>
                    </Pressable>
                  </View>
                ) : normalizedTask.trackingType === "execution" && programmedActive ? (
                  <View style={styles.saveModalActions}>
                    <Pressable style={[styles.saveModalButton, styles.saveModalButtonMuted]} onPress={closeExecutionSaveSheet}>
                      <Text style={styles.saveModalButtonText}>Fermer</Text>
                    </Pressable>
                    <Pressable accessibilityRole="button" style={[styles.saveModalButton, styles.saveModalButtonMuted]} onPress={() => setExecFree(true)}>
                      <Text style={styles.saveModalButtonText}>Saisie libre</Text>
                    </Pressable>
                  </View>
                ) : normalizedTask.trackingType === "execution" ? (
                  <View style={styles.saveModalActions}>
                    {execEntry.type === 'programmee' && execFree && programmedSlots.length > 0 ? (
                      <Pressable accessibilityRole="button" style={[styles.saveModalButton, styles.saveModalButtonMuted]} onPress={() => setExecFree(false)}>
                        <Text style={styles.saveModalButtonText}>Saisie programmée</Text>
                      </Pressable>
                    ) : null}
                    <Pressable
                      style={[
                        styles.saveModalButton,
                        preferredDeclaration === '0' ? styles.saveModalButtonAccent : styles.saveModalButtonMuted,
                        executionActionInProgress && styles.saveActionDisabled,
                      ]}
                      disabled={executionActionInProgress}
                      onPress={() => {
                        void handleExecutionSave("0");
                      }}
                    >
                      {executionActionInProgress ? (
                        <ActivityIndicator size="small" color={activePalette.text} />
                      ) : (
                        <Text style={[styles.saveModalButtonText, preferredDeclaration === '0' && styles.saveModalButtonTextDark]}>Non fait</Text>
                      )}
                    </Pressable>
                    <Pressable
                      style={[
                        styles.saveModalButton,
                        preferredDeclaration === '0' ? styles.saveModalButtonMuted : styles.saveModalButtonAccent,
                        executionActionInProgress && styles.saveActionDisabled,
                      ]}
                      disabled={executionActionInProgress}
                      onPress={() => {
                        void handleExecutionSave("1");
                      }}
                    >
                      {executionActionInProgress ? (
                        <ActivityIndicator size="small" color={activePalette.background} />
                      ) : (
                        <Text
                          style={[
                            styles.saveModalButtonText,
                            preferredDeclaration !== '0' && styles.saveModalButtonTextDark,
                          ]}
                        >
                          Fait
                        </Text>
                      )}
                    </Pressable>
                  </View>
                ) : normalizedTask.trackingType === "list_calculated" ||
                  normalizedTask.trackingType === "pointage_calculation" ||
                  nbCompact ||
                  normalizedTask.trackingType === "evolution" ? null : (
                  <View style={styles.saveModalActions}>
                    <Pressable
                      style={[
                        styles.saveModalButton,
                        styles.saveModalButtonMuted,
                      ]}
                      onPress={closeExecutionSaveSheet}
                    >
                      <Text style={styles.saveModalButtonText}>Annuler</Text>
                    </Pressable>
                    <Pressable
                      style={[
                        styles.saveModalButton,
                        styles.saveModalButtonAccent,
                        executionActionInProgress && styles.saveActionDisabled,
                      ]}
                      disabled={executionActionInProgress}
                      onPress={() => {
                        void handleExecutionSave();
                      }}
                    >
                      {executionActionInProgress ? (
                        <ActivityIndicator size="small" color={activePalette.background} />
                      ) : (
                        <Text
                          style={[
                            styles.saveModalButtonText,
                            styles.saveModalButtonTextDark,
                          ]}
                        >
                          Valider
                        </Text>
                      )}
                    </Pressable>
                  </View>
                )
              ) : null}
            </View>
          </View>
          {showExecutionFloatingActions && !(lcCompact && lcInputFocused) ? (
            <View
              pointerEvents="box-none"
              style={[
                styles.saveModalActions,
                styles.saveModalActionsIconRight,
                styles.saveModalActionsFloating,
                mqWin
                  ? { backgroundColor: activePalette.background, borderTopColor: activePalette.border, borderTopWidth: 1, bottom: 0, left: 0, paddingBottom: Math.max(insets.bottom, 9), paddingHorizontal: 13, paddingTop: 9, right: 0 }
                  : { bottom: executionFloatingActionsBottom },
              ]}
            >
              <Pressable
                accessibilityLabel="Annuler"
                hitSlop={12}
                style={[
                  styles.saveModalIconButton,
                  styles.saveModalIconButtonMuted,
                  mqWin && { backgroundColor: "transparent", borderRadius: 20, height: 40, width: 40 },
                ]}
                onPress={closeExecutionSaveSheet}
              >
                <Ionicons name="close" size={mqWin ? 16 : 22} color={mqWin ? activePalette.textMuted : activePalette.text} />
              </Pressable>
              {normalizedTask.trackingType === "list_calculated" &&
              executionSaveSheetReadOnly ? null : (
                <Pressable
                  accessibilityLabel="Valider"
                  hitSlop={12}
                  style={[
                    styles.saveModalIconButton,
                    styles.saveModalIconButtonAccent,
                    mqWin && { borderRadius: 20, height: 40, width: 40 },
                    executionActionInProgress && styles.saveActionDisabled,
                  ]}
                  disabled={executionActionInProgress}
                  onPress={nbCompact ? () => { void handleExecutionSave(); } : handleListCalculatedExecutionConfirm}
                >
                  {executionActionInProgress ? (
                    <ActivityIndicator size="small" color={activePalette.primaryText} />
                  ) : (
                    <Ionicons name="checkmark" size={mqWin ? 20 : 22} color={mqWin ? activePalette.primaryText : activePalette.background} />
                  )}
                </Pressable>
              )}
            </View>
          ) : null}
          {executionSaveNoteVisible ? (
            <View
              style={[styles.saveModalOverlay, styles.saveModalOverlayNested]}
            >
              <Pressable
                style={styles.saveModalBackdrop}
                onPress={closeExecutionSaveNoteSheet}
              />
              {normalizedTask.trackingType === "list_calculated" &&
              isSingleListCalculated ? (
                <ListCalculatedExecutionReportPreview
                  variant="single"
                  dateLabel={formatHumanDate(executionSaveDate)}
                  executionTotal={listCalculatedExecutionTotal}
                  budgetValue={listCalculatedBudgetValue}
                  remainingValue={listCalculatedRemainingValue}
                  dailyTarget={listCalculatedDailyTarget}
                  completionPercent={listCalculatedCompletionPercent}
                  items={executionCashierItems}
                  executionNote={executionSaveNote}
                  onExecutionNoteChange={setExecutionSaveNote}
                  executionListTitle={executionSaveListTitle}
                  onExecutionListTitleChange={setExecutionSaveListTitle}
                  onClose={closeExecutionSaveNoteSheet}
                  onSubmitSingle={() => {
                    void handleExecutionSave();
                  }}
                  saving={executionSaving}
                  bottomPadding={Math.max(insets.bottom, 18)}
                />
              ) : (
                <View
                  style={[
                    styles.notePromptCard,
                    { paddingBottom: Math.max(insets.bottom, 18) },
                  ]}
                >
                  <ScrollView
                    automaticallyAdjustKeyboardInsets
                    style={styles.saveModalScroll}
                    contentContainerStyle={styles.reportingPreviewScrollContent}
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                  >
                    <View style={styles.reportingHeaderRow}>
                      <View>
                        <Text style={styles.saveModalTitle}>
                          Reporting form
                        </Text>
                        <Text style={styles.saveModalHint}>
                          Le reporting est resume ci-dessous. Ajoutez seulement
                          votre note si besoin.
                        </Text>
                      </View>
                    </View>

                    <PointageReportingPreview
                      title={normalizedTask.title}
                      subtitle={
                        user?.email?.trim() || "Sous-titre : email introuvable"
                      }
                      dateLabel={formatHumanDate(todayKey())}
                      completionPercent={
                        executionPointageCalculationSummary?.completionPercent ??
                        0
                      }
                      globalTotalValue={totalValue}
                      executionItems={executionCashierItems}
                      baselineItems={executionPointageBaselineItems}
                      removedItems={executionRemovedCashierItems}
                      executionNote={executionSaveNote}
                      baselineNote={extractUserNoteFromPointageCalculationNote(
                        primaryPointageCalculationExecution?.note ?? "",
                      )}
                      pointageSummary={executionPointageCalculationSummary}
                      pointageTotals={executionPointageCalculationTotals}
                    />

                    <View style={styles.reportingCommentCard}>
                      <View style={styles.reportingCommentHeader}>
                        <Ionicons
                          name="chatbubble-outline"
                          size={14}
                          color={activePalette.text}
                        />
                        <Text style={styles.reportingCommentTitle}>
                          Commentaires
                        </Text>
                      </View>
                      <TextInput
                        autoFocus
                        value={executionSaveNote}
                        onChangeText={setExecutionSaveNote}
                        multiline
                        placeholder="Commentaire : RAS"
                        placeholderTextColor={screenColors.subtle}
                        style={styles.reportingNoteInput}
                      />
                    </View>
                    <View
                      style={[
                        styles.saveModalActions,
                        styles.saveModalActionsIconRight,
                        styles.reportingSheetActions,
                      ]}
                    >
                      <Pressable
                        accessibilityLabel="Fermer la note"
                        style={[
                          styles.saveModalIconButton,
                          styles.saveModalIconButtonMuted,
                        ]}
                        onPress={closeExecutionSaveNoteSheet}
                      >
                        <Ionicons name="close" size={22} color={activePalette.text} />
                      </Pressable>
                      <Pressable
                        accessibilityLabel="Enregistrer la note"
                        style={[
                          styles.saveModalIconButton,
                          styles.saveModalIconButtonAccent,
                          executionSaving && styles.saveActionDisabled,
                        ]}
                        disabled={executionSaving}
                        onPress={() => {
                          void handleExecutionSave();
                        }}
                      >
                        {executionSaving ? (
                          <ActivityIndicator size="small" color={activePalette.background} />
                        ) : (
                          <Ionicons
                            name="checkmark"
                            size={22}
                            color={activePalette.background}
                          />
                        )}
                      </Pressable>
                    </View>
                  </ScrollView>
                </View>
              )}
            </View>
          ) : null}
          {listMultipleConfirmVisible ? (
            <View
              style={[styles.saveModalOverlay, styles.saveModalOverlayNested]}
            >
              <Pressable
                style={styles.saveModalBackdrop}
                onPress={() => setListMultipleConfirmVisible(false)}
              />
              <ListCalculatedExecutionReportPreview
                variant="multiple"
                dateLabel={formatHumanDate(executionSaveDate)}
                executionTotal={listCalculatedExecutionTotal}
                budgetValue={listCalculatedBudgetValue}
                remainingValue={listCalculatedRemainingValue}
                dailyTarget={listCalculatedDailyTarget}
                completionPercent={listCalculatedCompletionPercent}
                items={executionCashierItems}
                executionNote={executionSaveNote}
                onExecutionNoteChange={setExecutionSaveNote}
                executionListTitle={executionSaveListTitle}
                onExecutionListTitleChange={setExecutionSaveListTitle}
                onClose={() => setListMultipleConfirmVisible(false)}
                onSaveIncomplete={() => {
                  setListMultipleConfirmVisible(false);
                  void handleExecutionSave(undefined, {
                    listIncomplete: true,
                  });
                }}
                onSaveComplete={() => {
                  setListMultipleConfirmVisible(false);
                  void handleExecutionSave(undefined, {
                    listIncomplete: false,
                  });
                }}
                saving={executionSaving}
                bottomPadding={Math.max(insets.bottom, 18)}
              />
            </View>
          ) : null}
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        animationType="fade"
        transparent
        visible={chronocomptaPauseNoteModalVisible}
        onRequestClose={() => setChronocomptaPauseNoteModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.saveModalOverlay}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <Pressable
            style={styles.saveModalBackdrop}
            onPress={() => setChronocomptaPauseNoteModalVisible(false)}
          />
          <View
            style={[
              styles.notePromptCard,
              { paddingBottom: Math.max(insets.bottom, 18) },
            ]}
          >
            <View style={styles.saveModalHeader}>
              <Text style={styles.saveModalTitle}>Ajouter une note</Text>
            </View>
            <Text style={styles.saveModalHint}>
              Indiquez le message à afficher sur la pause enregistrée.
            </Text>
            <TextInput
              value={chronocomptaPauseNoteDraft}
              onChangeText={setChronocomptaPauseNoteDraft}
              multiline
              placeholder="Ex: Pause terminée avec concentration"
              placeholderTextColor={screenColors.subtle}
              style={styles.reportingNoteInput}
            />
            <View style={styles.saveModalActions}>
              <Pressable
                style={[styles.saveModalButton, styles.saveModalButtonMuted]}
                onPress={() => {
                  setChronocomptaPauseNoteModalVisible(false);
                  setChronocomptaPauseNoteDraft("");
                }}
              >
                <Text style={styles.saveModalButtonText}>Annuler</Text>
              </Pressable>
              <Pressable
                style={[styles.saveModalButton, styles.saveModalButtonAccent]}
                onPress={confirmChronocomptaPause}
              >
                <Text
                  style={[
                    styles.saveModalButtonText,
                    styles.saveModalButtonTextDark,
                  ]}
                >
                  Enregistrer
                </Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        animationType="fade"
        transparent
        visible={chronocomptaNoteModalVisible}
        onRequestClose={() => setChronocomptaNoteModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.saveModalOverlay}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <Pressable
            style={styles.saveModalBackdrop}
            onPress={() => setChronocomptaNoteModalVisible(false)}
          />
          <View
            style={[
              styles.notePromptCard,
              { paddingBottom: Math.max(insets.bottom, 18) },
            ]}
          >
            <ScrollView
              automaticallyAdjustKeyboardInsets
              style={styles.saveModalScroll}
              contentContainerStyle={styles.chronocomptaReportScrollContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <ChronocomptaReportingPreview
                dateLabel={formatHumanDate(todayKey())}
                title={`Rapport exécution – ${formatHumanDate(todayKey())}`}
                dayLabel={`${formatFrenchOrdinal(
                  Math.min(
                    chronocomptaDurationDays,
                    Math.max(
                      1,
                      getRemainingDays(normalizedTask.startDate, todayKey()),
                    ),
                  ),
                )} jour /${chronocomptaDurationDays}`}
                primaryValue={`+${formatCompactNumber(chronocomptaHits)}`}
                primaryMeta={`Valeur occurrence (${formatChronocomptaDuration(
                  chronocomptaSessionDurationSeconds,
                )})`}
                totalCurrent={chronocomptaTodaySavedHits + chronocomptaHits}
                totalTarget={chronocomptaTargetIntervals}
                progressPercent={
                  chronocomptaTargetIntervals > 0
                    ? Math.min(
                        100,
                        ((chronocomptaTodaySavedHits + chronocomptaHits) /
                          chronocomptaTargetIntervals) *
                          100,
                      )
                    : 0
                }
                advanceCount={Math.max(
                  chronocomptaTodaySavedHits +
                    chronocomptaHits -
                    chronocomptaTargetIntervals,
                  0,
                )}
                rhythmTarget={chronocomptaProgress?.rhythmTarget ?? 0}
                nextSessionLabel={formatChronocomptaNextSessionLabel(
                  normalizedTask.reminders?.[0],
                  new Date(clockTick),
                  chronocomptaNextSessionShiftHours,
                  chronocomptaStepMinutes,
                )}
                catchupCount={Math.max(
                  chronocomptaTargetIntervals -
                    (chronocomptaTodaySavedHits + chronocomptaHits),
                  0,
                )}
                longestSessionLabel={
                  chronocomptaRecentActions.length
                    ? `${formatCompactNumber(
                        Math.max(
                          ...chronocomptaRecentActions.map(
                            (action) => action.valueSnapshot ?? 0,
                          ),
                        ),
                      )} (${formatChronocomptaDuration(
                        Math.max(
                          ...chronocomptaRecentActions.map(
                            (action) => action.durationSeconds ?? 0,
                          ),
                        ),
                      )})`
                    : `0 (${formatChronocomptaDuration(0)})`
                }
                recentActions={chronocomptaRecentActions}
                note={executionSaveNote}
                onNoteChange={setExecutionSaveNote}
                onSave={() => {
                  void confirmChronocomptaSave();
                }}
                saving={executionSaving}
              />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        animationType="slide"
        transparent
        visible={Boolean(historyEditExecution)}
        onRequestClose={closeHistoryEditor}
      >
        <KeyboardAvoidingView
          style={styles.saveModalOverlay}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <Pressable
            style={styles.saveModalBackdrop}
            onPress={closeHistoryEditor}
          />
          <View
            style={[
              styles.saveModalCard,
              historyEditExecution?.trackingType === "list_calculated" &&
                styles.saveModalCardFullPage,
              { paddingBottom: Math.max(insets.bottom, 18) },
            ]}
          >
            <View
              style={
                historyEditExecution?.trackingType === "list_calculated"
                  ? { paddingTop: MODAL_TOP_SAFE_PADDING }
                  : undefined
              }
            >
              <View style={styles.saveModalHeaderRow}>
                <View style={styles.saveModalHeaderCopy}>
                  <Text style={styles.saveModalTitle}>
                    Modifier l&apos;entrée
                  </Text>
                  <Text style={styles.saveModalHint}>
                    {historyEditExecution?.trackingType === "list_calculated"
                      ? "Corrige la date, le titre, la note et les lignes de cette liste historique."
                      : "Corrige la date, la valeur et la note de cette ligne d'historique."}
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    historyEditHasChanges
                      ? "Enregistrer les modifications"
                      : "Supprimer cette execution"
                  }
                  accessibilityHint={
                    historyEditHasChanges
                      ? "Enregistre les modifications de cette entree"
                      : "Ouvre une confirmation avant suppression"
                  }
                  hitSlop={10}
                  onPress={() => {
                    if (historyEditHasChanges) {
                      void handleUpdateExecution();
                      return;
                    }
                    if (historyEditExecution) {
                      handleDeleteExecution(historyEditExecution);
                    }
                  }}
                  style={[
                    styles.saveModalHeaderDeleteButton,
                    historyEditHasChanges && styles.saveModalHeaderSaveButton,
                  ]}
                >
                  <Ionicons
                    name={historyEditHasChanges ? "checkmark" : "trash-outline"}
                    size={18}
                    color={historyEditHasChanges ? activePalette.primary : activePalette.danger}
                  />
                </Pressable>
              </View>
            </View>
            {historyEditExecution?.trackingType === "list_calculated" ? (
              <>
                <ScrollView
                  automaticallyAdjustKeyboardInsets
                  style={styles.saveModalScroll}
                  contentContainerStyle={styles.saveModalFormScrollContent}
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
                >
                  <Pressable
                    style={styles.historyEditDateButton}
                    onPress={openHistoryEditDatePicker}
                  >
                    <Text style={styles.historyEditDateLabel}>
                      Date d execution
                    </Text>
                    <Text style={styles.historyEditDateValue}>
                      {formatHumanDate(historyEditDate)}
                    </Text>
                  </Pressable>
                  {historyEditDatePickerVisible ? (
                    <DateTimePicker
                      mode="date"
                      value={dateKeyToDate(historyEditDate || todayKey())}
                      display="spinner"
                      onChange={handleHistoryEditDateChange}
                    />
                  ) : null}
                  <View style={styles.saveModalListBlock}>
                    <View style={styles.saveModalValueInput}>
                      <Text style={styles.saveModalTotalLabel}>
                        Total liste
                      </Text>
                      <Text style={styles.saveModalTotalValue}>
                        {formatCompactNumber(historyEditListValueTotal)}
                      </Text>
                    </View>
                    {historyEditUsesCashierItems ? (
                      <CashierListInputLegacy
                        items={historyEditCashierItems}
                        onItemsChange={setHistoryEditCashierItems}
                        showAddButton={historyEditCanAddListRows}
                      />
                    ) : (
                      <HistoryListValuesEditor
                        values={historyEditListValueRows}
                        onChange={setHistoryEditListValueRows}
                        allowAdd={historyEditCanAddListRows}
                      />
                    )}
                  </View>
                  <View style={styles.saveModalListBlock}>
                    <Text style={styles.saveModalFieldLabel}>
                      Titre du tableau
                    </Text>
                    <TextInput
                      value={historyEditListTitle}
                      onChangeText={setHistoryEditListTitle}
                      placeholder="Ex: Courses du lundi"
                      placeholderTextColor={screenColors.subtle}
                      style={styles.saveModalValueInput}
                    />
                  </View>
                  <View style={styles.saveModalListBlock}>
                    <Text style={styles.saveModalFieldLabel}>Note</Text>
                    <TextInput
                      value={historyEditNote}
                      onChangeText={setHistoryEditNote}
                      multiline
                      placeholder="Note"
                      placeholderTextColor={screenColors.subtle}
                      style={styles.saveModalInput}
                    />
                  </View>
                </ScrollView>
                <View style={styles.saveModalActions}>
                  <Pressable
                    style={[
                      styles.saveModalButton,
                      styles.saveModalButtonMuted,
                    ]}
                    onPress={closeHistoryEditor}
                  >
                    <Text style={styles.saveModalButtonText}>Annuler</Text>
                  </Pressable>
                  <Pressable
                    style={[
                      styles.saveModalButton,
                      styles.saveModalButtonAccent,
                    ]}
                    onPress={handleUpdateExecution}
                  >
                    <Text
                      style={[
                        styles.saveModalButtonText,
                        styles.saveModalButtonTextDark,
                      ]}
                    >
                      Enregistrer
                    </Text>
                  </Pressable>
                </View>
              </>
            ) : (
              <>
                <Pressable
                  style={styles.historyEditDateButton}
                  onPress={openHistoryEditDatePicker}
                >
                  <Text style={styles.historyEditDateLabel}>
                    Date d execution
                  </Text>
                  <Text style={styles.historyEditDateValue}>
                    {formatHumanDate(historyEditDate)}
                  </Text>
                </Pressable>
                {historyEditDatePickerVisible ? (
                  <DateTimePicker
                    mode="date"
                    value={dateKeyToDate(historyEditDate || todayKey())}
                    display="spinner"
                    onChange={handleHistoryEditDateChange}
                  />
                ) : null}
                <TextInput
                  value={historyEditValue}
                  onChangeText={setHistoryEditValue}
                  keyboardType="numeric"
                  placeholder="Valeur"
                  placeholderTextColor={screenColors.subtle}
                  style={styles.saveModalValueInput}
                />
                <TextInput
                  value={historyEditNote}
                  onChangeText={setHistoryEditNote}
                  multiline
                  placeholder="Note"
                  placeholderTextColor={screenColors.subtle}
                  style={styles.saveModalInput}
                />
                <View style={styles.saveModalActions}>
                  <Pressable
                    style={[
                      styles.saveModalButton,
                      styles.saveModalButtonMuted,
                    ]}
                    onPress={closeHistoryEditor}
                  >
                    <Text style={styles.saveModalButtonText}>Annuler</Text>
                  </Pressable>
                  <Pressable
                    style={[
                      styles.saveModalButton,
                      styles.saveModalButtonAccent,
                    ]}
                    onPress={handleUpdateExecution}
                  >
                    <Text
                      style={[
                        styles.saveModalButtonText,
                        styles.saveModalButtonTextDark,
                      ]}
                    >
                      Enregistrer
                    </Text>
                  </Pressable>
                </View>
              </>
            )}
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        animationType="slide"
        transparent
        visible={Boolean(evolutionStepperSheetMode)}
        onRequestClose={closeEvolutionStepperSheet}
      >
        <KeyboardAvoidingView
          style={styles.saveModalOverlay}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <Pressable
            style={styles.saveModalBackdrop}
            onPress={closeEvolutionStepperSheet}
          />
          <View
            style={[
              styles.saveModalCard,
              { paddingBottom: Math.max(insets.bottom, 18) },
            ]}
          >
            <Text style={styles.saveModalTitle}>
              {evolutionStepperSheetMode === "create"
                ? "Nouveau stepper"
                : "Modifier le stepper"}
            </Text>
            <Text style={styles.saveModalHint}>
              Renseignez le nom du stepper puis ses etapes (separees par des
              virgules).
            </Text>
            <TextInput
              value={evolutionStepperDraftName}
              onChangeText={setEvolutionStepperDraftName}
              placeholder="Nom du stepper"
              placeholderTextColor={screenColors.subtle}
              style={styles.saveModalValueInput}
            />
            <TextInput
              value={evolutionStepperDraftStepsText}
              onChangeText={setEvolutionStepperDraftStepsText}
              multiline
              placeholder="Ex: Non commencer, En cours, Finalisation, Terminer"
              placeholderTextColor={screenColors.subtle}
              style={styles.saveModalInput}
            />
            <View style={styles.saveModalActions}>
              <Pressable
                style={[styles.saveModalButton, styles.saveModalButtonMuted]}
                onPress={closeEvolutionStepperSheet}
              >
                <Text style={styles.saveModalButtonText}>Annuler</Text>
              </Pressable>
              <Pressable
                style={[styles.saveModalButton, styles.saveModalButtonAccent]}
                onPress={() => {
                  void saveEvolutionStepperSheet();
                }}
              >
                <Text
                  style={[
                    styles.saveModalButtonText,
                    styles.saveModalButtonTextDark,
                  ]}
                >
                  Enregistrer
                </Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        animationType="slide"
        transparent
        visible={evolutionStepperSelectorVisible}
        onRequestClose={closeEvolutionStepperSelector}
      >
        <View style={styles.saveModalOverlay}>
          <Pressable
            style={styles.saveModalBackdrop}
            onPress={closeEvolutionStepperSelector}
          />
          <View
            style={[
              styles.saveModalCard,
              { paddingBottom: Math.max(insets.bottom, 18) },
            ]}
          >
            <Text style={styles.saveModalTitle}>Choisir un stepper</Text>
            <Text style={styles.saveModalHint}>
              Selectionnez un stepper existant ou creez-en un nouveau.
            </Text>
            <View style={styles.evolutionStepperSelectList}>
              {Object.keys(evolutionSteppers).map((stepperName) => (
                <Pressable
                  key={stepperName}
                  style={styles.evolutionStepperSelectItem}
                  onPress={() => {
                    closeEvolutionStepperSelector();
                    void applyActiveEvolutionStepper(stepperName);
                  }}
                >
                  <Ionicons name="layers-outline" size={16} color={activePalette.text} />
                  <Text style={styles.evolutionStepperSelectText}>
                    {stepperName}
                  </Text>
                </Pressable>
              ))}
              <Pressable
                style={[
                  styles.evolutionStepperSelectItem,
                  styles.evolutionStepperSelectItemCreate,
                ]}
                onPress={() => {
                  closeEvolutionStepperSelector();
                  setTimeout(() => openEvolutionStepperSheet("create"), 0);
                }}
              >
                <Ionicons name="add-circle-outline" size={16} color={activePalette.background} />
                <Text style={styles.evolutionStepperSelectTextCreate}>
                  Nouveau stepper
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        animationType="slide"
        transparent
        visible={executionStepNoteSheetIndex !== null}
        onRequestClose={() => {
          setExecutionStepNoteSheetIndex(null);
          setExecutionStepNoteDraft("");
        }}
      >
        <KeyboardAvoidingView
          style={styles.saveModalOverlay}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <Pressable
            style={styles.saveModalBackdrop}
            onPress={() => {
              setExecutionStepNoteSheetIndex(null);
              setExecutionStepNoteDraft("");
            }}
          />
          <View
            style={[
              styles.notePromptCard,
              { paddingBottom: Math.max(insets.bottom, 18) },
            ]}
          >
            <Text style={styles.saveModalTitle}>Note de l etape</Text>
            <Text style={styles.saveModalHint}>
              {executionStepNoteSheetIndex !== null
                ? (evolutionStepOptions[executionStepNoteSheetIndex]?.label ??
                  "Etape")
                : "Etape"}
            </Text>
            <TextInput
              autoFocus
              value={executionStepNoteDraft}
              onChangeText={setExecutionStepNoteDraft}
              multiline
              placeholder="Ajouter une note pour cette etape..."
              placeholderTextColor={screenColors.subtle}
              style={styles.saveModalInput}
            />
            <View style={styles.saveModalActions}>
              <Pressable
                style={[styles.saveModalButton, styles.saveModalButtonMuted]}
                onPress={() => {
                  setExecutionStepNoteSheetIndex(null);
                  setExecutionStepNoteDraft("");
                }}
              >
                <Text style={styles.saveModalButtonText}>Annuler</Text>
              </Pressable>
              <Pressable
                style={[styles.saveModalButton, styles.saveModalButtonAccent]}
                onPress={() => {
                  if (executionStepNoteSheetIndex !== null) {
                    setExecutionEvolutionNotes((current) => ({
                      ...current,
                      [String(executionStepNoteSheetIndex)]:
                        executionStepNoteDraft,
                    }));
                  }
                  setExecutionStepNoteSheetIndex(null);
                  setExecutionStepNoteDraft("");
                }}
              >
                <Text
                  style={[
                    styles.saveModalButtonText,
                    styles.saveModalButtonTextDark,
                  ]}
                >
                  Enregistrer
                </Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {pickerMode && Platform.OS !== "web" ? (
        <DateTimePicker
          mode={pickerMode === "reminderTime" ? "time" : "date"}
          value={pickerValue}
          display={Platform.OS === "ios" ? "spinner" : "default"}
          minimumDate={
            pickerMode === "endDate"
              ? dateKeyToDate(normalizedTask.startDate || todayKey())
              : undefined
          }
          onChange={handleDateTimeChange}
        />
      ) : null}

      <Modal
        animationType="slide"
        transparent
        visible={Boolean(durationPickerConfig)}
        onRequestClose={() => setDurationPickerConfig(null)}
      >
        <View style={styles.saveModalOverlay}>
          <Pressable
            style={styles.saveModalBackdrop}
            onPress={() => setDurationPickerConfig(null)}
          />
          <View
            style={[
              styles.saveModalCard,
              { paddingBottom: Math.max(insets.bottom, 18) },
            ]}
          >
            <Text style={styles.saveModalTitle}>
              {durationPickerConfig?.title ?? "Choisir une valeur"}
            </Text>
            <Text style={styles.saveModalHint}>
              {durationPickerConfig?.mode === "hoursMinutes"
                ? "Choisissez les heures et les minutes."
                : "Choisissez le nombre de minutes pour chaque intervalle."}
            </Text>
            {durationPickerConfig ? (
              <View style={styles.durationPickerRow}>
                {durationPickerConfig.mode === "hoursMinutes" ? (
                  <ScrollView
                    automaticallyAdjustKeyboardInsets
                    style={styles.durationPickerColumn}
                    showsVerticalScrollIndicator={false}
                  >
                    {Array.from({ length: 241 }, (_, index) => index).map(
                      (hour) => {
                        const selected = durationPickerConfig.hours === hour;
                        return (
                          <Pressable
                            key={`hour-${hour}`}
                            style={[
                              styles.durationPickerOption,
                              selected && styles.durationPickerOptionSelected,
                            ]}
                            onPress={() =>
                              setDurationPickerConfig((current) =>
                                current ? { ...current, hours: hour } : current,
                              )
                            }
                          >
                            <Text
                              style={[
                                styles.durationPickerOptionText,
                                selected &&
                                  styles.durationPickerOptionTextSelected,
                              ]}
                            >
                              {`${hour} h`}
                            </Text>
                          </Pressable>
                        );
                      },
                    )}
                  </ScrollView>
                ) : null}
                <ScrollView
                  automaticallyAdjustKeyboardInsets
                  style={styles.durationPickerColumn}
                  showsVerticalScrollIndicator={false}
                >
                  {Array.from(
                    {
                      length:
                        durationPickerConfig.mode === "hoursMinutes" ? 60 : 180,
                    },
                    (_, index) =>
                      durationPickerConfig.mode === "hoursMinutes"
                        ? index
                        : index + 1,
                  ).map((minute) => {
                    const selected = durationPickerConfig.minutes === minute;
                    return (
                      <Pressable
                        key={`minute-${minute}`}
                        style={[
                          styles.durationPickerOption,
                          selected && styles.durationPickerOptionSelected,
                        ]}
                        onPress={() =>
                          setDurationPickerConfig((current) =>
                            current ? { ...current, minutes: minute } : current,
                          )
                        }
                      >
                        <Text
                          style={[
                            styles.durationPickerOptionText,
                            selected && styles.durationPickerOptionTextSelected,
                          ]}
                        >
                          {`${minute} min`}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            ) : null}
            <View style={styles.saveModalActions}>
              <Pressable
                style={[styles.saveModalButton, styles.saveModalButtonMuted]}
                onPress={() => setDurationPickerConfig(null)}
              >
                <Text style={styles.saveModalButtonText}>Annuler</Text>
              </Pressable>
              <Pressable
                style={[styles.saveModalButton, styles.saveModalButtonAccent]}
                onPress={handleSaveDurationPicker}
              >
                <Text
                  style={[
                    styles.saveModalButtonText,
                    styles.saveModalButtonTextDark,
                  ]}
                >
                  Valider
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        animationType="slide"
        transparent
        visible={activePopover === "trackingType"}
        onRequestClose={() => {
          setActivePopover(null);
          setEditorConfig(null);
        }}
      >
        <View style={styles.bottomSheetOverlay}>
          <Pressable
            style={styles.bottomSheetBackdrop}
            onPress={() => {
              setActivePopover(null);
              setEditorConfig(null);
            }}
          />
          <View
            style={[
              styles.bottomSheet,
              { paddingBottom: Math.max(insets.bottom, 20) },
            ]}
          >
            <View style={styles.bottomSheetHandle} />
            <View style={styles.bottomSheetHeader}>
              <Text style={styles.bottomSheetTitle}>Type de suivi</Text>
              <Pressable onPress={closeTrackingSheet} hitSlop={8}>
                <Ionicons name="close" size={20} color={screenColors.text} />
              </Pressable>
            </View>
            <ScrollView
              automaticallyAdjustKeyboardInsets
              contentContainerStyle={styles.bottomSheetContent}
              showsVerticalScrollIndicator={false}
            >
              <SheetSection label="Type de suivi">
                <Text style={styles.trackingPanelDescription}>
                  Choisissez uniquement le type de suivi. Les reglages associes
                  restent sur la page Reglages.{" "}
                  {getTrackingTypeDescription(normalizedTask.trackingType)}
                </Text>
                <View style={styles.trackingChips}>
                  {trackingTypes.filter((type) => type !== 'evolution' || normalizedTask.trackingType === 'evolution').map((type) => {
                    const selected = normalizedTask.trackingType === type;
                    return (
                      <Pressable
                        key={type}
                        onPress={() => handleTrackingTypeChange(type)}
                        style={[
                          styles.trackingChip,
                          selected && styles.trackingChipSelected,
                        ]}
                      >
                        <Text
                          style={[
                            styles.trackingChipText,
                            selected && styles.trackingChipTextSelected,
                          ]}
                        >
                          {getTrackingTypeLabel(type)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </SheetSection>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal
        animationType="slide"
        transparent
        visible={activePopover === "listType"}
        onRequestClose={() => setActivePopover(null)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={styles.bottomSheetOverlay}
        >
          <Pressable
            style={styles.bottomSheetBackdrop}
            onPress={() => setActivePopover(null)}
          />
          <View
            style={[
              styles.bottomSheet,
              { paddingBottom: Math.max(insets.bottom, 20) },
            ]}
          >
            <View style={styles.bottomSheetHandle} />
            <View style={styles.bottomSheetHeader}>
              <Text style={styles.bottomSheetTitle}>Type de liste</Text>
              <Pressable onPress={() => setActivePopover(null)} hitSlop={8}>
                <Ionicons name="close" size={20} color={screenColors.text} />
              </Pressable>
            </View>
            <View style={styles.bottomSheetContent}>
              <SheetSection label="Type de liste">
                <Text style={styles.trackingPanelDescription}>
                  {getListTypeLabel(
                    normalizedTask.valueConfig.listType ?? "single",
                  ) +
                    " — " +
                    (normalizedTask.valueConfig.listType === "multiple"
                      ? "Chaque enregistrement cree une nouvelle liste independante avec son propre titre."
                      : "La meme liste est mise a jour a chaque enregistrement.")}
                </Text>
                <View style={styles.trackingChips}>
                  {listTypes.map((type) => {
                    const selected =
                      (normalizedTask.valueConfig.listType ?? "single") ===
                      type;
                    return (
                      <Pressable
                        key={type}
                        onPress={async () => {
                          setActivePopover(null);
                          setTask((current) =>
                            current
                              ? {
                                  ...current,
                                  valueConfig: {
                                    ...current.valueConfig,
                                    listType: type as ListType,
                                  },
                                }
                              : current,
                          );
                          try {
                            await updateTaskValueConfig(
                              normalizedTask.id,
                              normalizedTask.valueConfig,
                              { listType: type as ListType },
                            );
                          } catch (serviceError) {
                            logAppError(
                              "TaskDetailParamScreen.updateListType",
                              serviceError,
                            );
                            Alert.alert("Erreur", "Modification impossible.");
                          }
                        }}
                        style={[
                          styles.trackingChip,
                          selected && styles.trackingChipSelected,
                        ]}
                      >
                        <Text
                          style={[
                            styles.trackingChipText,
                            selected && styles.trackingChipTextSelected,
                          ]}
                        >
                          {getListTypeLabel(type)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </SheetSection>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        animationType="slide"
        transparent
        visible={activePopover === "repeat"}
        onRequestClose={() => {
          setActivePopover(null);
          setEditorConfig(null);
        }}
      >
        <View style={styles.bottomSheetOverlay}>
          <Pressable
            style={styles.bottomSheetBackdrop}
            onPress={() => {
              setActivePopover(null);
              setEditorConfig(null);
            }}
          />
          <View
            style={[
              styles.bottomSheet,
              { paddingBottom: Math.max(insets.bottom, 20) },
            ]}
          >
            <View style={styles.bottomSheetHandle} />
            <View style={styles.bottomSheetHeader}>
              <Text style={styles.bottomSheetTitle}>Repeter</Text>
              <Pressable
                onPress={() => {
                  setActivePopover(null);
                  setEditorConfig(null);
                }}
                hitSlop={8}
              >
                <Ionicons name="close" size={20} color={screenColors.text} />
              </Pressable>
            </View>
            <ScrollView
              automaticallyAdjustKeyboardInsets
              contentContainerStyle={styles.bottomSheetContent}
              showsVerticalScrollIndicator={false}
            >
              <SheetSection label="Frequence">
                <View style={styles.popoverSheetList}>
                  <PopoverItem
                    icon="apps-outline"
                    label="Ponctuelle"
                    onPress={() => applyReportingFrequency("once", "custom")}
                  />
                  <PopoverItem
                    icon="apps-outline"
                    label="Tous les jours"
                    onPress={() => applyReportingFrequency("daily", "daily")}
                  />
                  <PopoverItem
                    icon="apps-outline"
                    label="Jours de semaine"
                    onPress={() =>
                      applyReportingFrequency(
                        "weekdays:lun,mar,mer,jeu,ven",
                        "custom",
                      )
                    }
                  />
                  <PopoverItem
                    icon="apps-outline"
                    label="Toutes les semaines"
                    onPress={() => applyReportingFrequency("weekly", "weekly")}
                  />
                  <PopoverItem
                    icon="apps-outline"
                    label="Tous les mois"
                    onPress={() =>
                      applyReportingFrequency("monthly", "monthly")
                    }
                  />
                  <PopoverItem
                    icon="apps-outline"
                    label="Tous les ans"
                    onPress={() => applyReportingFrequency("yearly", "custom")}
                  />
                </View>
              </SheetSection>
              {selectedRepeatDays.length > 0 ? (
                <SheetSection label="Jours selectionnes">
                  <View style={styles.weekdayChipRow}>
                    {repeatWeekdays.map((day) => {
                      const selected = selectedRepeatDays.includes(day);
                      return (
                        <Pressable
                          key={day}
                          onPress={() => toggleRepeatWeekday(day)}
                          style={[
                            styles.weekdayChip,
                            selected && styles.weekdayChipSelected,
                          ]}
                        >
                          <Text
                            style={[
                              styles.weekdayChipText,
                              selected && styles.weekdayChipTextSelected,
                            ]}
                          >
                            {day}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </SheetSection>
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal
        animationType="fade"
        transparent
        visible={Boolean(editorConfig)}
        onRequestClose={() => setEditorConfig(null)}
      >
        <KeyboardAvoidingView
          style={styles.bottomSheetOverlay}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <Pressable
            style={styles.bottomSheetBackdrop}
            onPress={() => setEditorConfig(null)}
          />
          <View
            style={[
              styles.bottomSheet,
              { paddingBottom: Math.max(insets.bottom, 20) },
            ]}
          >
            <View style={styles.bottomSheetHandle} />
            <View style={styles.bottomSheetHeader}>
              <Text style={styles.bottomSheetTitle}>
                {editorConfig?.title ?? "Modifier"}
              </Text>
              <Pressable onPress={() => setEditorConfig(null)} hitSlop={8}>
                <Ionicons name="close" size={20} color={screenColors.text} />
              </Pressable>
            </View>
            {editorConfig ? (
              <View style={styles.editorSheetBody}>
                <TextInput
                  value={editorConfig.value}
                  onChangeText={(value) =>
                    setEditorConfig((current) =>
                      current ? { ...current, value } : current,
                    )
                  }
                  autoFocus
                  multiline={Boolean(editorConfig.multiline)}
                  keyboardType={editorConfig.numeric ? "numeric" : "default"}
                  placeholderTextColor={screenColors.subtle}
                  style={[
                    styles.editorSheetInput,
                    editorConfig.multiline && styles.editorSheetInputMultiline,
                  ]}
                />
                <View style={styles.bottomSheetActions}>
                  <Pressable
                    style={styles.bottomSheetSecondaryButton}
                    onPress={() => setEditorConfig(null)}
                  >
                    <Text style={styles.bottomSheetSecondaryText}>Annuler</Text>
                  </Pressable>
                  <Pressable
                    style={styles.bottomSheetPrimaryButton}
                    onPress={handleSaveEditor}
                  >
                    <Text style={styles.bottomSheetPrimaryText}>Valider</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        animationType="fade"
        transparent
        visible={Boolean(smartSavedExecutionId)}
        onRequestClose={() => setSmartSavedExecutionId(null)}
      >
        <View style={styles.saveModalOverlay}>
          <Pressable
            style={styles.saveModalBackdrop}
            onPress={() => setSmartSavedExecutionId(null)}
          />
          <View
            style={[
              styles.notePromptCard,
              { paddingBottom: Math.max(insets.bottom, 18) },
            ]}
          >
            <View style={styles.saveModalHeader}>
              <Text style={styles.saveModalTitle}>Exécution enregistrée</Text>
            </View>
            <Text style={styles.saveModalHint}>
              La valeur est enregistrée. Vous pouvez compléter le rapport maintenant
              ou le faire plus tard.
            </Text>
            <View style={styles.saveModalActions}>
              <Pressable
                style={[styles.saveModalButton, styles.saveModalButtonMuted]}
                onPress={() => setSmartSavedExecutionId(null)}
              >
                <Text style={styles.saveModalButtonText}>Terminer</Text>
              </Pressable>
              <Pressable
                style={[styles.saveModalButton, styles.saveModalButtonAccent]}
                onPress={() => {
                  const executionId = smartSavedExecutionId;
                  setSmartSavedExecutionId(null);
                  if (executionId && normalizedTask) {
                    router.push({
                      pathname: "/reportDetail",
                      params: { taskId: normalizedTask.id, executionId },
                    });
                  }
                }}
              >
                <Text
                  style={[
                    styles.saveModalButtonText,
                    styles.saveModalButtonTextDark,
                  ]}
                >
                  Compléter le rapport
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function CountingListDashboard({ task, executions, onAdd }: { task: Task; executions: Execution[]; onAdd?: () => void }) {
  const columns = task.valueConfig.countingColumns?.length
    ? task.valueConfig.countingColumns
    : [{ id: 'nom', label: 'Nom complet', type: 'text' as const }];
  const total = executions.reduce((sum, item) => sum + (Number(item.value) || 0), 0);
  const target = Math.max(0, task.targetValue || 0);
  const percent = target > 0 ? Math.min(100, Math.round((total / target) * 100)) : 0;
  const latest = executions.find((item) => item.countedRows?.length);
  const rows = latest?.countedRows ?? [];
  const today = executions.filter((item) => item.date === todayKey()).reduce((sum, item) => sum + (Number(item.value) || 0), 0);
  const best = executions.reduce((max, item) => Math.max(max, Number(item.value) || 0), 0);
  const totalDays = Math.max(1, Math.ceil((dateKeyToDate(task.endDate).getTime() - dateKeyToDate(task.startDate).getTime()) / 86400000));
  const elapsedDays = Math.max(0, Math.ceil((Date.now() - dateKeyToDate(task.startDate).getTime()) / 86400000));
  const expected = Math.round((target * Math.min(1, elapsedDays / totalDays)));
  const radius = 46;
  const circumference = 2 * Math.PI * radius;
  const dash = circumference * (percent / 100);
  const initials = (value: unknown) => String(value ?? '?').split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('') || '?';
  return (
    <View style={styles.countingDashboardCard}>
      <View style={styles.countingDashboardTop}>
        <Text style={styles.countingDashboardEyebrow}>LISTE COMPTAGE</Text>
        <Text style={styles.countingDashboardPercent}>{percent} %</Text>
      </View>
      <View style={styles.countingRingRow}>
        <Svg width={118} height={118} viewBox="0 0 118 118">
          <Circle cx="59" cy="59" r={radius} stroke={activePalette.border}strokeWidth="9" fill="none" />
          <Circle cx="59" cy="59" r={radius} stroke={activePalette.primary} strokeWidth="9" fill="none" strokeDasharray={`${dash} ${circumference}`} strokeLinecap="round" transform="rotate(-90 59 59)" />
          <SvgText x="59" y="56" textAnchor="middle" fill={activePalette.text} fontSize="27" fontWeight="900">{total}</SvgText>
          <SvgText x="59" y="71" textAnchor="middle" fill={activePalette.textMuted} fontSize="8">SUR {target || '—'}</SvgText>
        </Svg>
        <View style={styles.countingRingSide}>
          <View><Text style={styles.countingRingLabel}>Total lignes</Text><Text style={styles.countingRingValue}>{total}</Text></View>
          <View><Text style={styles.countingRingLabel}>Meilleure valeur</Text><Text style={styles.countingRingValue}>{best}</Text></View>
          <View><Text style={styles.countingRingLabel}>Ajoutées aujourd’hui</Text><Text style={styles.countingRingValue}>{today}</Text></View>
        </View>
      </View>
      <View style={styles.countingRhythmRow}>
        <Text style={styles.countingRhythmLabel}>Rythme attendu</Text>
        <Text style={styles.countingRhythmValue}>{total} / {expected || '—'}</Text>
        <Text style={[styles.countingRhythmLabel, { marginLeft: 'auto' }]}>Cible à ce jour</Text>
        <Text style={styles.countingRhythmValue}>{Math.max(0, target - total)}</Text>
      </View>
      <View style={styles.countingDashboardLast}>
        <View style={styles.countingDashboardLastHead}>
          <Text style={styles.countingDashboardLastTitle}>Ma liste</Text>
          <Pressable onPress={onAdd} style={styles.countingSeeAll}><Text style={styles.countingSeeAllText}>Voir plus</Text></Pressable>
        </View>
        {rows.slice(0, 5).map((row, index) => (
          <View key={`${index}-${String(row[columns[0]?.id] ?? '')}`} style={styles.countingPersonRow}>
            <View style={styles.countingAvatar}><Text style={styles.countingAvatarText}>{initials(row[columns[0]?.id])}</Text></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.countingPersonName} numberOfLines={1}>{String(row[columns[0]?.id] ?? 'Ligne')}</Text>
              <Text style={styles.countingPersonMeta} numberOfLines={1}>
                {columns.slice(1).map((column) => String(row[column.id] ?? '')).filter(Boolean).join(' · ')}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={15} color={activePalette.textMuted} />
          </View>
        ))}
        {!rows.length ? <Text style={styles.countingEmpty}>Aucune ligne pour le moment.</Text> : null}
      </View>
      <Pressable onPress={onAdd} style={styles.countingAddBig}>
        <Ionicons name="add-circle" size={18} color={activePalette.background} />
        <Text style={styles.countingAddBigText}>Ajouter une ligne</Text>
      </Pressable>
    </View>
  );
}

function CounterDashboardSummary({ task, executions }: { task: Task; executions: Execution[] }) {
  const total = (Number(task.valueConfig.counterInitialValue) || 0) + executions.reduce((sum, item) => sum + getExecutionEffectiveValue(item), 0);
  const today = executions
    .filter((item) => item.date === todayKey())
    .reduce((sum, item) => sum + getExecutionEffectiveValue(item), 0);
  const target = Math.max(0, task.targetValue || 0);
  const percent = target > 0 ? Math.min(100, Math.round((Math.max(0, total) / target) * 100)) : 0;
  const start = dateKeyToDate(task.startDate);
  const elapsedDays = Math.max(1, Math.ceil((Date.now() - start.getTime()) / 86400000));
  const average = total / elapsedDays;
  const unit = quantityUnit(task);
  return (
    <View style={styles.counterDashboardCard}>
      <View style={styles.counterDashboardTop}>
        <View style={{ flex: 1 }}>
          <Text style={styles.counterDashboardEyebrow}>COMPTAGE</Text>
          <Text style={styles.counterDashboardTitle}>Progression cumulée</Text>
        </View>
        <Text style={styles.counterDashboardPercent}>{percent >= 100 ? "Atteint" : `reste ${formatCompactNumber(Math.max(0, target - total))}`}</Text>
      </View>
      <Text style={styles.counterDashboardTotal}>
        {formatCompactNumber(total)} <Text style={styles.counterDashboardUnit}>{unit}</Text>
      </Text>
      <Text style={styles.counterDashboardTarget}>
        Objectif : {formatCompactNumber(target)} {unit}
      </Text>
      <View style={styles.counterDashboardTrack}>
        <View style={[styles.counterDashboardFill, { width: `${percent}%` }]} />
      </View>
      <View style={styles.counterDashboardStats}>
        <View style={styles.counterDashboardStat}><Text style={styles.counterDashboardStatValue}>{formatCompactNumber(average)}</Text><Text style={styles.counterDashboardStatLabel}>Moyenne / jour</Text></View>
        <View style={styles.counterDashboardStat}><Text style={styles.counterDashboardStatValue}>{formatCompactNumber(today)}</Text><Text style={styles.counterDashboardStatLabel}>Aujourd’hui</Text></View>
        <View style={styles.counterDashboardStat}><Text style={styles.counterDashboardStatValue}>{executions.length}</Text><Text style={styles.counterDashboardStatLabel}>Exécutions</Text></View>
      </View>
    </View>
  );
}

function SegmentTab({
  label,
  icon,
  active,
  onPress,
}: {
  label: string;
  icon: ComponentProps<typeof Ionicons>["name"];
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.segmentTab, active && styles.segmentTabActive]}
    >
      <Ionicons name={icon} size={14} color={active ? activePalette.primary : activePalette.textSecondary} />
      <Text
        style={[styles.segmentTabText, active && styles.segmentTabTextActive]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function HistoryExecutionRow({
  execution,
  onPress,
  onResume,
  compact = false,
}: {
  execution: Execution;
  onPress: () => void;
  onResume?: () => void;
  compact?: boolean;
}) {
  return (
    <Pressable
      style={[styles.historyListItem, compact && styles.historyListItemCompact]}
      onPress={onPress}
    >
      <View style={styles.historyListTopRow}>
        <View
          style={[
            styles.historyListLead,
            compact && styles.historyListLeadCompact,
          ]}
        >
          <View
            style={[
              styles.historyListIconWrap,
              compact && styles.historyListIconWrapCompact,
            ]}
          >
            <Ionicons
              name="trending-up-outline"
              size={compact ? 14 : 16}
              color={activePalette.textSecondary}/>
          </View>
          <View style={styles.historyListCopy}>
            <Text
              style={[
                styles.historyListSubmeta,
                compact && styles.historyListSubmetaCompact,
              ]}
            >
              {formatHumanDate(execution.date)} •{" "}
              {formatExecutionTime(execution)}
            </Text>
            <Text
              style={[
                styles.historyListAuthor,
                compact && styles.historyListAuthorCompact,
              ]}
            >
              {/*   Envoye par  */}
              {formatExecutionSender(execution)}
            </Text>
            <Text
              style={[
                styles.historyListMeta,
                compact && styles.historyListMetaCompact,
              ]}
              numberOfLines={1}
            >
              {execution.trackingType === "list_calculated"
                ? getListCalculatedExecutionComment(execution) || "Aucune note"
                : execution.note?.trim() || "Aucune note"}
            </Text>
            {execution.reportStatus === "awaiting" ? (
              <Text style={styles.historyReportPending}>Rapport en attente</Text>
            ) : null}
          </View>
        </View>
        <View style={styles.historyListRight}>
          <Text
            style={[
              styles.historyListValue,
              compact && styles.historyListValueCompact,
            ]}
          >
            {execution.trackingType === "execution"
              ? getExecutionEffectiveValue(execution) > 0
                ? "Fait"
                : "Non fait"
              : formatCompactNumber(getExecutionEffectiveValue(execution))}
          </Text>
        </View>
      </View>
      <HistoryExecutionBreakdown
        execution={execution}
        compact={compact}
        onResume={onResume}
      />
    </Pressable>
  );
}

function HistoryExecutionBreakdown({
  execution,
  compact = false,
  onResume,
}: {
  execution: Execution;
  compact?: boolean;
  onResume?: () => void;
}) {
  const captureTargetRef = useRef<View | null>(null);

  if (execution.trackingType !== "list_calculated") {
    return null;
  }

  const uniqueReportLines = execution.actionHistory?.length
    ? getListCalculatedExecutionReportLines(execution)
    : [];
  const cashierRows = execution.cashierItems ?? [];
  const listValues = execution.listValues ?? [];
  const listTitle = execution.listTitle?.trim();
  const totalLabel = formatCashierAmount(execution.value);

  const handleShareBreakdown = async () => {
    try {
      if (captureTargetRef.current && (await Sharing.isAvailableAsync())) {
        const uri = await captureRef(captureTargetRef.current, {
          format: "png",
          quality: 1,
          result: "tmpfile",
        });
        await Sharing.shareAsync(uri, {
          dialogTitle: "Partager la liste calculee",
          mimeType: "image/png",
        });
        return;
      }

      await Share.share({
        message: buildListCalculatedExecutionShareText(execution),
      });
    } catch (error) {
      Alert.alert(
        "Erreur",
        error instanceof Error ? error.message : "Partage impossible.",
      );
    }
  };

  const handlePrintBreakdown = async () => {
    try {
      await Print.printAsync({
        html: buildListCalculatedExecutionPrintHtml(execution),
      });
    } catch (error) {
      Alert.alert(
        "Erreur",
        error instanceof Error ? error.message : "Impression impossible.",
      );
    }
  };

  if (uniqueReportLines.length) {
    return (
      <View
        style={[
          styles.historyBreakdownSection,
          compact && styles.historyBreakdownSectionCompact,
        ]}
      >
        <View
          ref={captureTargetRef}
          collapsable={false}
          style={styles.historyBreakdownCard}
        >
          {listTitle ? (
            <Text style={styles.historyBreakdownTitle}>{listTitle}</Text>
          ) : null}
          <View style={styles.historyBreakdownHeader}>
            <Text
              style={[
                styles.historyBreakdownHead,
                styles.historyBreakdownHeadLabel,
              ]}
            >
              Ligne
            </Text>
            <Text style={styles.historyBreakdownHeadNumeric}>Total</Text>
          </View>
          {uniqueReportLines.map((line, index) => {
            const [label, amount] = line.split(" | ");
            return (
              <View
                key={`${execution.id}-report-${index}`}
                style={styles.historyBreakdownRowSimple}
              >
                <Text
                  style={[
                    styles.historyBreakdownCell,
                    styles.historyBreakdownCellLabel,
                  ]}
                >
                  {label}
                </Text>
                <Text style={styles.historyBreakdownCellNumeric}>
                  {amount ?? ""}
                </Text>
              </View>
            );
          })}
          <View style={styles.historyBreakdownFooter}>
            <Text style={styles.historyBreakdownTotalLabel}>Total</Text>
            <Text style={styles.historyBreakdownTotalValue}>{totalLabel}</Text>
          </View>
        </View>
        {execution.listIncomplete ? (
          <View style={styles.historyIncompleteBar}>
            <Ionicons name="time-outline" size={14} color={activePalette.gold} />
            <Text style={styles.historyIncompleteLabel}>À compléter</Text>
          </View>
        ) : null}
        <View style={styles.historyBreakdownActions}>
          {onResume && execution.listIncomplete ? (
            <Pressable
              accessibilityLabel="Reprendre cette liste"
              onPress={(event) => {
                event.stopPropagation();
                onResume();
              }}
              style={[
                styles.historyBreakdownActionButton,
                styles.historyBreakdownActionButtonResume,
              ]}
            >
              <Ionicons name="play-outline" size={16} color={activePalette.gold} />
              <Text style={styles.historyBreakdownActionButtonResumeLabel}>
                Reprendre
              </Text>
            </Pressable>
          ) : null}
          <Pressable
            accessibilityLabel="Partager la liste"
            onPress={(event) => {
              event.stopPropagation();
              void handleShareBreakdown();
            }}
            style={styles.historyBreakdownActionButton}
          >
            <Ionicons name="share-social-outline" size={16} color={activePalette.text} />
          </Pressable>
          <Pressable
            accessibilityLabel="Imprimer la liste"
            onPress={(event) => {
              event.stopPropagation();
              void handlePrintBreakdown();
            }}
            style={styles.historyBreakdownActionButton}
          >
            <Ionicons name="print-outline" size={16} color={activePalette.text} />
          </Pressable>
        </View>
      </View>
    );
  }

  if (cashierRows.length) {
    return (
      <View
        style={[
          styles.historyBreakdownSection,
          compact && styles.historyBreakdownSectionCompact,
        ]}
      >
        <View
          ref={captureTargetRef}
          collapsable={false}
          style={styles.historyBreakdownCard}
        >
          {listTitle ? (
            <Text style={styles.historyBreakdownTitle}>{listTitle}</Text>
          ) : null}
          <View style={styles.historyBreakdownHeader}>
            <Text
              style={[
                styles.historyBreakdownHead,
                styles.historyBreakdownHeadLabel,
              ]}
            >
              Article
            </Text>
            <Text style={styles.historyBreakdownHeadNumeric}>Qte</Text>
            <Text style={styles.historyBreakdownHeadNumeric}>PU</Text>
            <Text style={styles.historyBreakdownHeadNumeric}>Total</Text>
          </View>
          {cashierRows.map((item, index) => (
            <View key={`${execution.id}-${item.id}-${index}`}>
              <View style={styles.historyBreakdownRow}>
                <Text
                  style={[
                    styles.historyBreakdownCell,
                    styles.historyBreakdownCellLabel,
                  ]}
                >
                  {formatCashierLabelWithoutPrice(item).trim() || item.product}
                </Text>
                <Text style={styles.historyBreakdownCellNumeric}>
                  {formatCompactNumber(item.quantity)}
                </Text>
                <Text style={styles.historyBreakdownCellNumeric}>
                  {formatCashierAmount(item.unitPrice)}
                </Text>
                <Text style={styles.historyBreakdownCellNumeric}>
                  {formatCashierAmount(getCashierExecutionTotal(item))}
                </Text>
              </View>
              {item.executionHistory?.length ? (
                <View style={styles.historyBreakdownTraceList}>
                  {item.executionHistory.map((entry) => (
                    <View
                      key={entry.id}
                      style={styles.historyBreakdownTraceRow}
                    >
                      <View style={styles.historyBreakdownTraceDot} />
                      <Text style={styles.historyBreakdownTraceLabel}>
                        {entry.label}
                      </Text>
                      <Text style={styles.historyBreakdownTraceAmount}>
                        {formatCashierAmount(entry.amount, entry.currency)}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
          ))}
          <View style={styles.historyBreakdownFooter}>
            <Text style={styles.historyBreakdownTotalLabel}>Total</Text>
            <Text style={styles.historyBreakdownTotalValue}>{totalLabel}</Text>
          </View>
        </View>
        {execution.listIncomplete ? (
          <View style={styles.historyIncompleteBar}>
            <Ionicons name="time-outline" size={14} color={activePalette.gold} />
            <Text style={styles.historyIncompleteLabel}>À compléter</Text>
          </View>
        ) : null}
        <View style={styles.historyBreakdownActions}>
          {onResume && execution.listIncomplete ? (
            <Pressable
              accessibilityLabel="Reprendre cette liste"
              onPress={(event) => {
                event.stopPropagation();
                onResume();
              }}
              style={[
                styles.historyBreakdownActionButton,
                styles.historyBreakdownActionButtonResume,
              ]}
            >
              <Ionicons name="play-outline" size={16} color={activePalette.gold} />
              <Text style={styles.historyBreakdownActionButtonResumeLabel}>
                Reprendre
              </Text>
            </Pressable>
          ) : null}
          <Pressable
            accessibilityLabel="Partager la liste"
            onPress={(event) => {
              event.stopPropagation();
              void handleShareBreakdown();
            }}
            style={styles.historyBreakdownActionButton}
          >
            <Ionicons name="share-social-outline" size={16} color={activePalette.text} />
          </Pressable>
          <Pressable
            accessibilityLabel="Imprimer la liste"
            onPress={(event) => {
              event.stopPropagation();
              void handlePrintBreakdown();
            }}
            style={styles.historyBreakdownActionButton}
          >
            <Ionicons name="print-outline" size={16} color={activePalette.text} />
          </Pressable>
        </View>
      </View>
    );
  }

  if (!listValues.length) {
    return null;
  }

  return (
    <View
      style={[
        styles.historyBreakdownSection,
        compact && styles.historyBreakdownSectionCompact,
      ]}
    >
      <View
        ref={captureTargetRef}
        collapsable={false}
        style={styles.historyBreakdownCard}
      >
        {listTitle ? (
          <Text style={styles.historyBreakdownTitle}>{listTitle}</Text>
        ) : null}
        {execution.listIncomplete ? (
          <View style={styles.historyIncompleteBar}>
            <Ionicons name="time-outline" size={14} color={activePalette.gold} />
            <Text style={styles.historyIncompleteLabel}>À compléter</Text>
          </View>
        ) : null}
        <View style={styles.historyBreakdownHeader}>
          <Text
            style={[
              styles.historyBreakdownHead,
              styles.historyBreakdownHeadLabel,
            ]}
          >
            Ligne
          </Text>
          <Text style={styles.historyBreakdownHeadNumeric}>Valeur</Text>
        </View>
        {listValues.map((value, index) => (
          <View
            key={`${execution.id}-value-${index}`}
            style={styles.historyBreakdownRowSimple}
          >
            <Text
              style={[
                styles.historyBreakdownCell,
                styles.historyBreakdownCellLabel,
              ]}
            >
              Element {index + 1}
            </Text>
            <Text style={styles.historyBreakdownCellNumeric}>
              {formatCashierAmount(value)}
            </Text>
          </View>
        ))}
        <View style={styles.historyBreakdownFooter}>
          <Text style={styles.historyBreakdownTotalLabel}>Total</Text>
          <Text style={styles.historyBreakdownTotalValue}>{totalLabel}</Text>
        </View>
      </View>
      <View style={styles.historyBreakdownActions}>
        {onResume && execution.listIncomplete ? (
          <Pressable
            accessibilityLabel="Reprendre cette liste"
            onPress={(event) => {
              event.stopPropagation();
              onResume();
            }}
            style={[
              styles.historyBreakdownActionButton,
              styles.historyBreakdownActionButtonResume,
            ]}
          >
            <Ionicons name="play-outline" size={16} color={activePalette.gold} />
            <Text style={styles.historyBreakdownActionButtonResumeLabel}>
              Reprendre
            </Text>
          </Pressable>
        ) : null}
        <Pressable
          accessibilityLabel="Partager la liste"
          onPress={(event) => {
            event.stopPropagation();
            void handleShareBreakdown();
          }}
          style={styles.historyBreakdownActionButton}
        >
          <Ionicons name="share-social-outline" size={16} color={activePalette.text} />
        </Pressable>
        <Pressable
          accessibilityLabel="Imprimer la liste"
          onPress={(event) => {
            event.stopPropagation();
            void handlePrintBreakdown();
          }}
          style={styles.historyBreakdownActionButton}
        >
          <Ionicons name="print-outline" size={16} color={activePalette.text} />
        </Pressable>
      </View>
    </View>
  );
}

function HistoryListValuesEditor({
  values,
  onChange,
  allowAdd = true,
}: {
  values: string[];
  onChange: (values: string[]) => void;
  allowAdd?: boolean;
}) {
  const rows = values;
  const [activeRowIndex, setActiveRowIndex] = useState<number | null>(null);
  const [editingVisible, setEditingVisible] = useState(false);
  const [editingRowIndex, setEditingRowIndex] = useState<number | null>(null);
  const [editingValue, setEditingValue] = useState("");
  const activeRowValue =
    activeRowIndex === null ? null : (rows[activeRowIndex] ?? null);
  const parsedEditingValue = parseEditableHistoryListValue(editingValue);

  const handleCloseActions = () => {
    setActiveRowIndex(null);
  };

  const handleStartCreate = () => {
    setEditingRowIndex(null);
    setEditingValue("");
    setEditingVisible(true);
  };

  const handleStartEdit = (index: number) => {
    setEditingRowIndex(index);
    setEditingValue(rows[index] ?? "");
    setEditingVisible(true);
    handleCloseActions();
  };

  const handleCloseEdit = () => {
    setEditingVisible(false);
    setEditingRowIndex(null);
    setEditingValue("");
  };

  const handleSaveEdit = () => {
    const normalizedValue = editingValue.trim().replace(",", ".");
    if (!normalizedValue || parsedEditingValue === null) {
      return;
    }

    if (editingRowIndex === null) {
      onChange([...rows, normalizedValue]);
    } else {
      onChange(
        rows.map((value, index) =>
          index === editingRowIndex ? normalizedValue : value,
        ),
      );
    }

    handleCloseEdit();
  };

  const handleRemoveRow = () => {
    if (activeRowIndex === null) {
      return;
    }

    onChange(rows.filter((_, index) => index !== activeRowIndex));
    handleCloseActions();
  };

  return (
    <View style={styles.historyEditListBlock}>
      <View style={styles.historyEditListHeader}>
        <Text style={styles.saveModalFieldLabel}>Lignes du tableau</Text>
        {allowAdd ? (
          <Pressable
            accessibilityLabel="Ajouter une ligne"
            onPress={handleStartCreate}
            style={styles.historyEditListAddIconButton}
          >
            <Ionicons name="add" size={18} color={activePalette.background} />
          </Pressable>
        ) : null}
      </View>
      {rows.length ? (
        rows.map((value, index) => {
          const parsedValue = parseEditableHistoryListValue(value);

          return (
            <Pressable
              key={`history-list-value-${index}`}
              accessibilityLabel={`Ouvrir les actions pour la ligne ${index + 1}`}
              accessibilityHint="Appuyez pour modifier ou supprimer cette ligne"
              onPress={() => setActiveRowIndex(index)}
              style={styles.historyEditListPressable}
            >
              <View style={styles.historyEditListRowContent}>
                <View style={styles.historyEditListBullet} />
                <View style={styles.historyEditListTextBlock}>
                  <Text style={styles.historyEditListIndex}>
                    Ligne {index + 1}
                  </Text>
                  <Text style={styles.historyEditListRowValue}>
                    {parsedValue === null
                      ? value.trim() || "Valeur vide"
                      : `Valeur ${formatCashierAmount(parsedValue)}`}
                  </Text>
                </View>
              </View>
              <Text style={styles.historyEditListAmount}>
                {parsedValue === null ? "--" : formatCashierAmount(parsedValue)}
              </Text>
            </Pressable>
          );
        })
      ) : (
        <View style={styles.historyEditListEmptyState}>
          <Text style={styles.historyEditListEmptyText}>
            Aucune ligne pour le moment.
          </Text>
        </View>
      )}

      <Modal
        animationType="fade"
        transparent
        visible={activeRowValue !== null}
        onRequestClose={handleCloseActions}
      >
        <View style={styles.saveModalOverlay}>
          <Pressable
            style={styles.saveModalBackdrop}
            onPress={handleCloseActions}
          />
          <View style={styles.notePromptCard}>
            <Text style={styles.saveModalTitle}>Action sur la ligne</Text>
            {activeRowIndex !== null ? (
              <View style={styles.noteSheetSummaryCard}>
                <Text style={styles.saveModalTotalLabel}>
                  Ligne {activeRowIndex + 1}
                </Text>
                <Text style={styles.noteSheetTotalValue}>
                  {activeRowValue &&
                  parseEditableHistoryListValue(activeRowValue) !== null
                    ? formatCashierAmount(
                        parseEditableHistoryListValue(activeRowValue) ?? 0,
                      )
                    : activeRowValue?.trim() || "Valeur vide"}
                </Text>
              </View>
            ) : null}
            <Pressable
              style={styles.historyEditActionRow}
              onPress={() => {
                if (activeRowIndex !== null) {
                  handleStartEdit(activeRowIndex);
                }
              }}
            >
              <Ionicons name="create-outline" size={18} color={activePalette.text} />
              <Text style={styles.historyEditActionText}>Modifier</Text>
            </Pressable>
            <Pressable
              style={[
                styles.historyEditActionRow,
                styles.historyEditActionRowDanger,
              ]}
              onPress={handleRemoveRow}
            >
              <Ionicons name="trash-outline" size={18} color={activePalette.danger} />
              <Text style={styles.historyEditActionDangerText}>Supprimer</Text>
            </Pressable>
            <Pressable
              style={[styles.saveModalButton, styles.saveModalButtonMuted]}
              onPress={handleCloseActions}
            >
              <Text style={styles.saveModalButtonText}>Annuler</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal
        animationType="slide"
        transparent
        visible={editingVisible}
        onRequestClose={handleCloseEdit}
      >
        <KeyboardAvoidingView
          style={styles.saveModalOverlay}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <Pressable
            style={styles.saveModalBackdrop}
            onPress={handleCloseEdit}
          />
          <View style={styles.notePromptCard}>
            <Text style={styles.saveModalTitle}>
              {editingRowIndex === null
                ? "Ajouter une ligne"
                : `Modifier la ligne ${editingRowIndex + 1}`}
            </Text>
            <TextInput
              autoFocus
              value={editingValue}
              onChangeText={setEditingValue}
              keyboardType="decimal-pad"
              placeholder="Ex: 2500"
              placeholderTextColor={screenColors.subtle}
              style={styles.saveModalValueInput}
            />
            <View style={styles.noteSheetSummaryCard}>
              <Text style={styles.saveModalTotalLabel}>Valeur interpretee</Text>
              <Text style={styles.noteSheetTotalValue}>
                {parsedEditingValue === null
                  ? "Saisissez un nombre"
                  : formatCashierAmount(parsedEditingValue)}
              </Text>
            </View>
            <View style={styles.saveModalActions}>
              <Pressable
                style={[styles.saveModalButton, styles.saveModalButtonMuted]}
                onPress={handleCloseEdit}
              >
                <Text style={styles.saveModalButtonText}>Annuler</Text>
              </Pressable>
              <Pressable
                disabled={parsedEditingValue === null}
                onPress={handleSaveEdit}
                style={[
                  styles.saveModalButton,
                  styles.saveModalButtonAccent,
                  parsedEditingValue === null &&
                    styles.historyEditDisabledButton,
                ]}
              >
                <Text
                  style={[
                    styles.saveModalButtonText,
                    styles.saveModalButtonTextDark,
                  ]}
                >
                  Enregistrer
                </Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

function parseEditableHistoryListValue(value: string) {
  const numericValue = Number(value.replace(",", ".").trim());

  if (!Number.isFinite(numericValue)) {
    return null;
  }

  return Math.max(0, numericValue);
}

function parseEditableHistoryListValues(values: string[]) {
  return values
    .map((value) => parseEditableHistoryListValue(value))
    .filter((value): value is number => value !== null);
}

function extractPointageReportLines(note?: string) {
  const normalizedNote = note?.trim();
  if (!normalizedNote) return [];

  const reportLabels = [
    "Nombre de points réalisés :",
    "Partiels :",
    "Valeur réalisée :",
    "Reste à réaliser :",
    "Valeur de dépassement :",
    "Ligne ajoutée :",
    "Ligne supprimée :",
  ];

  const lines = normalizedNote
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  return lines.filter(
    (line) =>
      reportLabels.some((label) => line.startsWith(label)) ||
      line.startsWith("+ ") ||
      line.startsWith("- ") ||
      line.startsWith("~ "),
  );
}

function SettingCard({
  icon,
  label,
  value,
  accent = false,
  muted = false,
  editing = false,
  editorValue = "",
  editorNumeric = false,
  editorMultiline = false,
  onChangeEditorValue,
  onSubmitEditor,
  onCancelEditor,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value?: string;
  accent?: boolean;
  muted?: boolean;
  editing?: boolean;
  editorValue?: string;
  editorNumeric?: boolean;
  editorMultiline?: boolean;
  onChangeEditorValue?: (value: string) => void;
  onSubmitEditor?: () => void;
  onCancelEditor?: () => void;
  onPress?: () => void;
}) {
  return (
    <Pressable
      style={[
        styles.settingCard,
        muted && styles.settingCardMuted,
        editing && styles.settingCardEditing,
      ]}
      disabled={muted && !editing}
      onPress={editing || !onPress ? undefined : onPress}
    >
      <View style={styles.settingLead}>
        <View style={styles.settingIconWrap}>
          <Ionicons
            name={icon}
            size={17}
            color={muted ? "#626C7A" : "#C7CED9"}
          />
        </View>
        <View style={styles.settingCopy}>
          {editing ? (
            <TextInput
              value={editorValue}
              onChangeText={onChangeEditorValue}
              autoFocus
              keyboardType={editorNumeric ? "numeric" : "default"}
              multiline={editorMultiline}
              placeholder={label}
              placeholderTextColor={screenColors.subtle}
              style={[
                styles.settingInlineInput,
                editorMultiline && styles.settingInlineInputMultiline,
              ]}
              onSubmitEditing={editorMultiline ? undefined : onSubmitEditor}
              returnKeyType={editorMultiline ? "default" : "done"}
            />
          ) : (
            <Text
              style={[styles.settingLabel, muted && styles.settingLabelMuted]}
              numberOfLines={1}
            >
              {label}
            </Text>
          )}
        </View>
      </View>
      {editing ? null : (
        <View style={styles.settingRight}>
          {value ? (
            <Text
              style={[
                styles.settingValue,
                accent && !muted && styles.settingValueAccent,
                muted && styles.settingValueMuted,
              ]}
              numberOfLines={1}
            >
              {value}
            </Text>
          ) : null}
          {onPress ? (
            <Ionicons
              name="chevron-forward"
              size={15}
              color={muted ? "#4F5662" : "#5B6472"}
            />
          ) : null}
        </View>
      )}
    </Pressable>
  );
}

function TrackingSummaryCard({
  value,
  onPress,
}: {
  value: string;
  onPress: () => void;
}) {
  return (
    <Pressable style={styles.summarySettingCard} onPress={onPress}>
      <View style={styles.summarySettingHeader}>
        <View style={styles.summarySettingIconWrap}>
          <Ionicons name="document-text-outline" size={18} color={activePalette.textSecondary}/>
        </View>
        <View style={styles.summarySettingHeaderCopy}>
          <Text style={styles.summarySettingEyebrow}>Synthese</Text>
          <Text style={styles.summarySettingTitle}>Resume automatique</Text>
        </View>
        <View style={styles.summarySettingChevron}>
          <Ionicons name="chevron-forward" size={17} color={activePalette.textMuted}/>
        </View>
      </View>
      <Text style={styles.summarySettingValue}>{value}</Text>
    </Pressable>
  );
}

function PopoverItem({
  icon,
  label,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable style={styles.popoverItem} onPress={onPress}>
      <Ionicons name={icon} size={16} color={screenColors.text} />
      <Text style={styles.popoverLabel}>{label}</Text>
    </Pressable>
  );
}

function StatBubble({
  label,
  value,
  subtitle,
  accent = false,
}: {
  label: string;
  value: string;
  subtitle: string;
  accent?: boolean;
}) {
  return (
    <View style={styles.statBubble}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={[styles.statValue, accent && styles.statValueAccent]}>
        {value}
      </Text>
      <Text style={styles.statSubtitle}>{subtitle}</Text>
    </View>
  );
}

function SheetSection({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.sheetSection}>
      <Text style={styles.sheetSectionLabel}>{label}</Text>
      <View style={styles.sheetSectionCard}>{children}</View>
    </View>
  );
}

function buildTrackingSummary(draft: TaskFormValues) {
  const start = draft.startDate || "la date choisie";
  const end = draft.endDate || "la date choisie";
  const repeat =
    draft.reportingFrequencyPreset === "custom"
      ? draft.reportingFrequency || "personnalise"
      : getRepeatLabel(draft.reportingFrequencyPreset);
  const reminder = draft.reminders?.trim()
    ? `avec un rappel a ${draft.reminders}`
    : "sans rappel programme";

  if (draft.trackingType === "chronometer") {
    return `Vous devrez enregistrer une duree jusqu a atteindre ${draft.targetValue} minutes entre ${start} et ${end}, ${repeat}, ${reminder}.`;
  }
  if (draft.trackingType === "counter") {
    return `Vous devrez saisir une valeur pour chaque execution jusqu a ${draft.targetValue} entre ${start} et ${end}, ${repeat}, ${reminder}.`;
  }
  if (draft.trackingType === "valeur_simple") {
    return `Vous devrez saisir une valeur numerique jusqu a ${draft.targetValue} entre ${start} et ${end}, ${repeat}, ${reminder}.`;
  }
  if (draft.trackingType === "simple") {
    return `Vous devrez suivre une valeur Debut-Fin entre ${start} et ${end} jusqu a ${draft.targetValue}, ${repeat}, ${reminder}.`;
  }
  if (draft.trackingType === "chronocompta") {
    const computedTarget = computeChronocomptaTargetCount(
      Number(draft.targetValue) || 0,
      Number(draft.chronocomptaStartHours) || 0,
      Number(draft.chronocomptaMinutes) || 12,
    );
    const targetHoursLabel = formatHoursAndMinutes(
      Number(draft.targetValue) || 0,
    );
    const startHoursLabel = formatHoursAndMinutes(
      Number(draft.chronocomptaStartHours) || 0,
    );
    const fractionMinutes = Math.max(
      1,
      Number(draft.chronocomptaMinutes) || 12,
    );
    const targetFractions =
      draft.chronocomptaTargetMode === "manual"
        ? draft.pointageTarget || "0"
        : formatCompactNumber(computedTarget);
    return `Vous devrez partir de ${startHoursLabel} pour atteindre ${targetHoursLabel} avec un intervalle de ${formatCompactNumber(fractionMinutes)} minutes. La valeur cible est de ${targetFractions} en mode ${draft.chronocomptaTargetMode === "manual" ? "manuel" : "automatique"}, ${repeat}, ${reminder}.`;
  }
  if (draft.trackingType === "pointage") {
    return `Vous devrez cocher ou compter des points (${draft.pointageItems || "points libres"}) avec une cible par occurrence de ${draft.pointageTarget || "0"} pour atteindre ${draft.targetValue}, ${repeat}, ${reminder}.`;
  }
  if (draft.trackingType === "list_calculated") {
    return `Vous devrez saisir une liste de valeurs en mode ${getListTypeLabel(draft.listType).toLowerCase()} jusqu a atteindre ${draft.targetValue} entre ${start} et ${end}, ${repeat}, ${reminder}.`;
  }
  if (draft.trackingType === "pointage_calculation") {
    return `Vous devrez renseigner une liste valorisee (${draft.listItems || "points a definir"}) pour totaliser ${draft.targetValue}, avec une occurrence cible a ${draft.pointageTarget || "0"}, ${repeat}, ${reminder}.`;
  }
  if (draft.trackingType === "evolution") {
    return `Vous devrez faire progresser la tache a travers les etapes ${draft.evolutionSteps || defaultEvolutionSteps.join(", ")} jusqu a ${draft.targetValue}% entre ${start} et ${end}, ${repeat}, ${reminder}.`;
  }
  return `Vous devrez saisir une valeur jusqu a ${draft.targetValue} entre ${start} et ${end}, ${repeat}, ${reminder}.`;
}

function getStartDateLabel(dateKey: string) {
  const today = todayKey();
  if (!dateKey) return "Ajouter date début";
  if (dateKey === today) return "Ajouter date début : Aujourd'hui";
  if (dateKey === addDays(today, 1)) return "Ajouter date début : Demain";
  return `Ajouter date début : ${formatHumanDate(dateKey)}`;
}

function getDueDateLabel(dateKey: string) {
  const today = todayKey();
  if (!dateKey) return "Ajouter date fin";
  if (dateKey === today) return "Ajouter date fin : Aujourd'hui";
  if (dateKey === addDays(today, 1)) return "Ajouter date fin : Demain";
  return `Ajouter date fin : ${formatHumanDate(dateKey)}`;
}

function getRepeatLabel(frequency: string) {
  if (frequency === "once") return "Ponctuelle";
  if (frequency === "daily") return "Repeter tous les jours";
  if (frequency === "weekly") return "Repeter toutes les semaines";
  if (frequency === "monthly") return "Repeter tous les mois";
  if (frequency === "weekdays" || frequency.startsWith("weekdays:"))
    return "Repeter les jours de semaine";
  if (frequency === "yearly") return "Repeter tous les ans";
  if (frequency.startsWith("duration:")) return "Ponctuelle";
  if (isRuleFrequency(frequency)) return "Repeter selon une regle";
  if (frequency.startsWith("custom:")) return "Repeter personnalise";
  return "Repeter";
}

function getRepeatValue(frequency: string) {
  if (frequency === "once") return "Ponctuelle";
  if (frequency === "daily") return "Tous les jours";
  if (frequency === "weekly") return "Toutes les semaines";
  if (frequency === "monthly") return "Tous les mois";
  if (frequency === "weekdays" || frequency.startsWith("weekdays:")) {
    const days = parseRepeatWeekdays(frequency);
    return days.length ? `Jours: ${days.join(", ")}` : "Jours de semaine";
  }
  if (frequency === "yearly") return "Tous les ans";
  if (frequency.startsWith("duration:")) return "Ponctuelle";
  if (frequency.startsWith("custom:")) return "Personnalise";
  if (isRuleFrequency(frequency)) return ruleLabel(ruleSpec(frequency));
  return frequency || "Aucun";
}

function parseRepeatWeekdays(frequency?: string) {
  if (!frequency) return [] as RepeatWeekday[];
  if (frequency === "weekdays")
    return ["lun", "mar", "mer", "jeu", "ven"] as RepeatWeekday[];
  if (!frequency.startsWith("weekdays:")) return [] as RepeatWeekday[];
  return frequency
    .slice("weekdays:".length)
    .split(",")
    .map((item) => item.trim())
    .filter((item): item is RepeatWeekday =>
      repeatWeekdays.includes(item as RepeatWeekday),
    );
}

function formatShortHumanDate(dateKey: string) {
  return dateKeyToDate(dateKey).toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "short",
  });
}

function getDurationBadgeLabel(
  startDate: string,
  endDate: string,
  frequency: string,
  durationDays?: number,
) {
  const start = dateKeyToDate(startDate);
  const end = dateKeyToDate(endDate);
  const diffDays = Math.max(
    1,
    durationDays ?? getDateRangeDurationDays(startDate, endDate),
  );
  const dateSpan = `${formatShortHumanDate(startDate)} - ${formatShortHumanDate(endDate)}`;

  if (frequency === "weekly") {
    const weeks = Math.max(1, Math.ceil(diffDays / 7));
    return `${dateSpan} · ${weeks} sem`;
  }

  if (frequency === "monthly") {
    const months = Math.max(
      1,
      (end.getFullYear() - start.getFullYear()) * 12 +
        (end.getMonth() - start.getMonth()) +
        1,
    );
    return `${dateSpan} · ${months} mois`;
  }

  if (frequency === "yearly") {
    const years = Math.max(1, end.getFullYear() - start.getFullYear() + 1);
    return `${dateSpan} · ${years} an${years > 1 ? "s" : ""}`;
  }

  if (diffDays === 1) return "Duree : 1 jour";
  if (diffDays < 7) return `Duree : ${diffDays} jours`;

  const weeks = diffDays / 7;
  if (Number.isInteger(weeks)) {
    return weeks === 1 ? "Duree : 1 semaine" : `Duree : ${weeks} semaines`;
  }

  return `Duree : ${diffDays} jours`;
}

function getDateRangeDurationDays(startDate: string, endDate: string) {
  const start = dateKeyToDate(startDate);
  const end = dateKeyToDate(endDate);
  const dayMs = 24 * 60 * 60 * 1000;
  return Math.max(1, Math.floor((end.getTime() - start.getTime()) / dayMs) + 1);
}

function formatWeekday(dateKey: string) {
  return new Date(dateKey)
    .toLocaleDateString("fr-FR", { weekday: "long" })
    .replace(/^./, (character) => character.toLowerCase());
}

function formatExecutionTime(execution: Execution) {
  return execution.createdAt
    ? formatClockTime(execution.createdAt)
    : "00:00:00";
}

function formatExecutionSender(execution: Execution) {
  const ownerDisplayName = execution.ownerDisplayName?.trim();
  const ownerEmail = execution.ownerEmail?.trim();
  if (ownerDisplayName && ownerEmail) {
    return `${ownerDisplayName} (${ownerEmail})`;
  }
  if (ownerDisplayName) {
    return ownerDisplayName;
  }
  if (ownerEmail) {
    return ownerEmail;
  }
  return execution.ownerId;
}

function getCashierExecutionDisplayedTotal(item: CashierLineItem) {
  return getCashierExecutionTotal(item);
}

function buildInlineExecutionPayload({
  task,
  date,
  saveValue,
  numericValue,
  note,
  listTitle,
  listValuesText,
  listIncomplete,
  cashierItems,
  baselineCashierItems,
  selectedEvolutionIndex,
  evolutionSteps,
  evolutionStepNotes,
  extraReportValues,
  countedRows,
}: {
  task: Task;
  date: string;
  saveValue: string;
  numericValue: string;
  note: string;
  listTitle: string;
  listValuesText: string;
  listIncomplete: boolean;
  cashierItems: CashierLineItem[];
  baselineCashierItems: CashierLineItem[];
  selectedEvolutionIndex: number;
  evolutionSteps: string[];
  evolutionStepNotes: Record<string, string>;
  extraReportValues?: Record<string, string>;
  countedRows?: Record<string, string | number | boolean>[];
}): Omit<Execution, "taskId" | "id" | "ownerId"> {
  const rawSaveValue = Number(saveValue) || 0;
  const parsedSaveValue = Math.max(0, rawSaveValue);

  if (task.trackingType === "counting_list") {
    const rows = countedRows ?? [];
    return {
      date,
      note: note.trim(),
      value: rows.length,
      countedRows: rows,
      status: rows.length > 0 ? "done" : "not_done",
      trackingType: "counting_list",
    };
  }

  if (task.trackingType === "simple") {
    return {
      date,
      note: note.trim(),
      value: parsedSaveValue,
      simpleValue: parsedSaveValue,
      status: parsedSaveValue > 0 ? "done" : "not_done",
      trackingType: "simple",
    };
  }

  if (task.trackingType === "valeur_simple") {
    return {
      date,
      note: note.trim(),
      value: parsedSaveValue,
      simpleValue: parsedSaveValue,
      status: parsedSaveValue > 0 ? "done" : "not_done",
      trackingType: "valeur_simple",
    };
  }

  if (task.trackingType === "execution") {
    return {
      date,
      note: note.trim(),
      value: parsedSaveValue,
      executionValue: parsedSaveValue,
      status: parsedSaveValue > 0 ? "done" : "not_done",
      trackingType: "execution",
    };
  }

  if (task.trackingType === "counter") {
    return {
      date,
      note: note.trim(),
      value: rawSaveValue,
      counterValue: rawSaveValue,
      status: rawSaveValue !== 0 ? "done" : "not_done",
      trackingType: "counter",
    };
  }

  if (task.trackingType === "list_calculated") {
    const normalizedCashierItems = ensureUniqueCashierItemIds(cashierItems);
    const sessionDelta = buildCashierDraftDelta(
      baselineCashierItems,
      normalizedCashierItems,
    );
    const actionHistory = buildCashierActionHistory(sessionDelta.actions);
    const reportLines = buildCashierReportLines(sessionDelta.actions);
    const trimmedListTitle = listTitle.trim();
    const listValues = normalizedCashierItems.map((item) =>
      getCashierExecutionTotal(item),
    );
    const fullValue = listValues.reduce((total, item) => total + item, 0);
    /* Liste unique : l'exécution n'ajoute que ses nouveautés (lignes ajoutées, montants modifiés,
       lignes supprimées), jamais la liste entière : sinon chaque exécution recompte les mêmes valeurs. */
    const singleList = (task.valueConfig.listeOrganisation ?? (task.valueConfig.listType === "multiple" ? "multiple" : "unique")) === "unique";
    let value = fullValue;
    if (singleList && baselineCashierItems.length) {
      const before = new Map(baselineCashierItems.filter((item) => !item.parentId).map((item) => [item.id, getCashierExecutionTotal(item)] as const));
      const now = normalizedCashierItems.filter((item) => !item.parentId);
      const nowIds = new Set(now.map((item) => item.id));
      value =
        now.reduce((total, item) => total + getCashierExecutionTotal(item) - (before.get(item.id) ?? 0), 0) -
        [...before.entries()].filter(([id]) => !nowIds.has(id)).reduce((total, [, amount]) => total + amount, 0);
    }
    const status = listIncomplete ? "pending" : fullValue > 0 ? "done" : "not_done";
    return {
      date,
      note: buildExecutionNoteWithReportLines(note, reportLines),
      ...(trimmedListTitle ? { listTitle: trimmedListTitle, listeTitre: trimmedListTitle } : {}),
      value,
      valeurAjoutee: value,
      ...(task.valueConfig.listeOrganisation === 'multiple'
        ? { listeStatut: listIncomplete ? ('a_completer' as const) : ('complete' as const) }
        : {}),
      listValues,
      cashierItems: normalizedCashierItems,
      ...(actionHistory.length ? { actionHistory } : {}),
      ...(listIncomplete ? { listIncomplete: true } : {}),
      status,
      trackingType: "list_calculated",
    };
  }

  if (task.trackingType === "pointage_calculation") {
    const normalizedCashierItems = ensureUniqueCashierItemIds(cashierItems);
    const realizedCashierItems = realizedPointageLines(
      normalizedCashierItems,
    );
    const sessionDelta = buildCashierDraftDelta(
      baselineCashierItems,
      normalizedCashierItems,
    );
    const actionHistory = buildCashierActionHistory(sessionDelta.actions);
    const reportLines = buildCashierReportLines(sessionDelta.actions);
    const selectedPointValues = realizedCashierItems.map(valuedPointageLineValue);
    const value = selectedPointValues.reduce((total, item) => total + item, 0);
    const trimmedListTitle = listTitle.trim();
    return {
      date,
      note: buildExecutionNoteWithReportLines(note, reportLines),
      ...(trimmedListTitle ? { listTitle: trimmedListTitle } : {}),
      value,
      listValues: selectedPointValues,
      cashierItems: normalizedCashierItems,
      selectedPointValues,
      pointedCount: realizedCashierItems.length,
      pointedTotal: normalizedCashierItems.length,
      ...(actionHistory.length ? { actionHistory } : {}),
      status: value > 0 ? "done" : "not_done",
      trackingType: "pointage_calculation",
    };
  }

  const parsedSteps = parseEvolutionStepOptions(evolutionSteps);
  const stepLabel =
    parsedSteps[selectedEvolutionIndex]?.label ??
    parsedSteps[0]?.label ??
    evolutionSteps[0];
  const value = getEvolutionRatio(selectedEvolutionIndex, evolutionSteps);
  const normalizedEvolutionStepNotes = Object.fromEntries(
    Object.entries(evolutionStepNotes)
      .map(([key, itemNote]) => [key, itemNote.trim()] as const)
      .filter(([, itemNote]) => itemNote.length > 0),
  );
  const selectedStepNote =
    normalizedEvolutionStepNotes[String(selectedEvolutionIndex)] ?? note.trim();
  return {
    date,
    note: selectedStepNote,
    value,
    evolutionStepIndex: selectedEvolutionIndex,
    evolutionStepLabel: stepLabel,
    evolutionStepNotes: normalizedEvolutionStepNotes,
    status: selectedEvolutionIndex > 0 ? "done" : "not_done",
    trackingType: "evolution",
  };
}

function createChronocomptaAction(
  type: ExecutionAction["type"],
  label: string,
  valueSnapshot: number,
  durationSeconds: number,
): ExecutionAction {
  return {
    id: createId("action"),
    type,
    timestamp: new Date().toISOString(),
    label,
    valueSnapshot,
    durationSeconds,
  };
}

function buildPointageCalculationSummaryReport(
  task: Task,
  items: CashierLineItem[],
) {
  const summary = getPointageCalculationSummaryStats(task, items);

  return [
    `Nombre de points réalisés : ${summary.realizedPoints}/${summary.totalPoints}`,
    `Partiels : ${summary.partialCount} Complets : ${summary.completeCount}`,
    `Valeur réalisée : ${formatCashierAmount(summary.realizedValue)}/${formatCashierAmount(summary.totalValue)}`,
    `Reste à réaliser : ${formatCashierAmount(summary.remainingValue)}`,
    `Valeur de dépassement : ${formatCashierAmount(summary.overrunValue)}`,
  ].join("\n");
}

function extractUserNoteFromPointageCalculationNote(note: string) {
  const normalizedNote = note.trim();
  if (!normalizedNote) return "";

  const marker = "\n\nNote:";
  const markerIndex = normalizedNote.lastIndexOf(marker);
  if (markerIndex === -1) {
    return normalizedNote.startsWith("Note:")
      ? normalizedNote.replace(/^Note:\s*/u, "").trim()
      : "";
  }

  return normalizedNote.slice(markerIndex + marker.length).trim();
}

function sumPointageCalculationRealizedItems(items: CashierLineItem[]) {
  return valuedPointageMetrics(items).value;
}

function getPointageCalculationSummaryStats(
  task: Task,
  items: CashierLineItem[],
) {
  const baselineItems = parsePointageCalculationSettingCashierItems(
    task.valueConfig.listItems ?? [],
  );
  const hasBaselineItems = baselineItems.length > 0;
  const totalPoints = hasBaselineItems ? baselineItems.length : items.length;
  const totalValue = items.reduce(
    (sum, item) =>
      sum +
      (Number.isFinite(item.originalTotal)
        ? (item.originalTotal as number)
        : item.total),
    0,
  );
  const completedItems = items.filter((item) => item.priceValidated === true);
  const partialItems = items.filter((item) => item.priceValidated === false);
  const realizedItems = [...completedItems, ...partialItems];
  const realizedPoints = realizedItems.length;
  const realizedValue = realizedItems.reduce(
    (total, item) => total + getCashierExecutionTotal(item),
    0,
  );
  const partialCount = partialItems.length;
  const completeCount = completedItems.length;
  const completionUnits = hasBaselineItems
    ? baselineItems.reduce((sum, baselineItem, index) => {
        const currentItem = items[index];
        if (!currentItem) return sum;
        if (currentItem.priceValidated === true) return sum + 1;
        if (currentItem.priceValidated === false) {
          const currentTotal = getCashierExecutionTotal(currentItem);
          const baseValue = Math.max(baselineItem.total, 0.0001);
          return sum + Math.min(Math.max(currentTotal / baseValue, 0), 1);
        }
        return sum;
      }, 0)
    : items.reduce((sum, item) => {
        if (item.priceValidated === true) return sum + 1;
        if (item.priceValidated === false) {
          const currentTotal = getCashierExecutionTotal(item);
          const baseValue = Number.isFinite(item.originalTotal)
            ? Math.max(item.originalTotal as number, 0.0001)
            : Math.max(currentTotal, 0.0001);
          return sum + Math.min(Math.max(currentTotal / baseValue, 0), 1);
        }
        return sum;
      }, 0);
  const completionPercent =
    totalPoints > 0 ? Math.min((completionUnits / totalPoints) * 100, 100) : 0;

  const remainingValue = hasBaselineItems
    ? baselineItems.reduce((total, baselineItem, index) => {
        const currentItem = items[index];

        if (!currentItem) {
          return total + baselineItem.total;
        }

        if (currentItem.priceValidated === true) {
          return total;
        }

        if (currentItem.priceValidated === false) {
          const currentTotal = getCashierExecutionTotal(currentItem);
          return total + Math.max(baselineItem.total - currentTotal, 0);
        }

        return total + baselineItem.total;
      }, 0)
    : items.reduce((total, item) => {
        const baselineTotal = Number.isFinite(item.originalTotal)
          ? (item.originalTotal as number)
          : item.total;
        const currentTotal = getCashierExecutionTotal(item);

        if (item.priceValidated === true) {
          return total;
        }

        if (item.priceValidated === false) {
          return total + Math.max(baselineTotal - currentTotal, 0);
        }

        return total + baselineTotal;
      }, 0);
  const overrunValue = items.reduce((net, item) => {
    // Match the margin logic: partial lines are "to complete"
    // and do not impact net overrun yet.
    if (item.priceValidated === false) {
      return net;
    }

    if (!Number.isFinite(item.originalTotal)) {
      return net;
    }

    return (
      net + (getCashierExecutionTotal(item) - (item.originalTotal as number))
    );
  }, 0);

  return {
    totalPoints,
    totalValue,
    realizedPoints,
    realizedValue,
    partialCount,
    completeCount,
    completionPercent,
    remainingValue,
    overrunValue,
  };
}

function isPointageLinePartial(item: CashierLineItem) {
  const epsilon = 0.0001;
  const hasOriginalQuantity = Number.isFinite(item.originalQuantity);
  const hasOriginalUnitPrice = Number.isFinite(item.originalUnitPrice);
  const hasOriginalTotal = Number.isFinite(item.originalTotal);

  if (!hasOriginalQuantity && !hasOriginalUnitPrice && !hasOriginalTotal) {
    return false;
  }

  return (
    (hasOriginalQuantity &&
      Math.abs(item.quantity - (item.originalQuantity as number)) > epsilon) ||
    (hasOriginalUnitPrice &&
      Math.abs(item.unitPrice - (item.originalUnitPrice as number)) >
        epsilon) ||
    (hasOriginalTotal &&
      Math.abs(item.total - (item.originalTotal as number)) > epsilon)
  );
}

function buildExecutionInstruction(task: Task) {
  if (task.trackingType === "simple")
    return "Saisissez la valeur du jour puis sauvegardez-la directement ici.";
  if (task.trackingType === "execution")
    return "Ajoutez une note puis choisissez Fait ou Non fait.";
  if (task.trackingType === "counter")
    return "Comptez les occurrences réalisées puis ajoutez la valeur obtenue.";
  if (
    task.trackingType === "list_calculated" &&
    (task.valueConfig.listType ?? "single") === "single"
  )
    return "Ajoutez les achats en langage naturel. Ling calcule chaque ligne et additionne la liste.";
  if (task.trackingType === "list_calculated")
    return "Renseignez les valeurs de la liste. Leur somme sera calculée automatiquement.";
  if (task.trackingType === "pointage_calculation")
    return "Renseignez les valeurs de la liste valorisée. Leur somme sera calculée automatiquement.";
  if (task.trackingType === "evolution")
    return "Choisissez l'étape atteinte pour mettre à jour la progression.";
  return "Renseignez votre exécution du jour puis sauvegardez-la ici.";
}

function ExecutionGraphDashboard({
  totalValue,
  targetValue,
  executions,
  pointageSummary,
  pointageTotals,
  pointageItems = [],
  trackingType,
  mainLabel = "Total des exécutions",
  sectionLabel = "Point effectué :",
  doneLabel = "Terminé",
  startedLabel = "Commencé",
  notDoneLabel = "Non terminé",
}: {
  totalValue: number;
  targetValue: number;
  executions: Execution[];
  pointageSummary: {
    totalPoints: number;
    realizedPoints: number;
    partialCount: number;
    completeCount: number;
    completionPercent: number;
    remainingValue: number;
    overrunValue: number;
  } | null;
  pointageTotals: { total: number; realized: number };
  pointageItems?: CashierLineItem[];
  trackingType: Task["trackingType"];
  mainLabel?: string;
  sectionLabel?: string;
  doneLabel?: string;
  startedLabel?: string;
  notDoneLabel?: string;
}) {
  const executionDoneCount = executions.filter(
    (item) => item.status === "done",
  ).length;
  const executionNotDoneCount = executions.filter(
    (item) => item.status === "not_done",
  ).length;
  const executionStartedCount = Math.max(
    executions.length - executionDoneCount - executionNotDoneCount,
    0,
  );
  const lineTotalCount =
    trackingType === "pointage_calculation"
      ? Math.max(pointageSummary?.totalPoints ?? 0, 1)
      : Math.max(executions.length, 1);
  const doneCount =
    trackingType === "pointage_calculation"
      ? (pointageSummary?.completeCount ?? 0)
      : executionDoneCount;
  const startedCount =
    trackingType === "pointage_calculation"
      ? (pointageSummary?.partialCount ?? 0)
      : executionStartedCount;
  const notDoneCount =
    trackingType === "pointage_calculation"
      ? Math.max(lineTotalCount - doneCount - startedCount, 0)
      : executionNotDoneCount;
  const cumulativeValue =
    trackingType === "pointage_calculation"
      ? pointageTotals.realized
      : totalValue;
  const topTotalValue =
    trackingType === "pointage_calculation"
      ? pointageTotals.total
      : targetValue;
  const completionPercent =
    topTotalValue > 0
      ? Math.min((cumulativeValue / topTotalValue) * 100, 100)
      : 0;
  const animatedProgress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(animatedProgress, {
      toValue: Math.max(0, Math.min(completionPercent, 100)),
      duration: 450,
      useNativeDriver: false,
    }).start();
  }, [animatedProgress, completionPercent]);
  const progressWidth = animatedProgress.interpolate({
    inputRange: [0, 100],
    outputRange: ["0%", "100%"],
  });
  const donePercent = lineTotalCount
    ? Math.round((doneCount / lineTotalCount) * 100)
    : 0;
  const startedPercent = lineTotalCount
    ? Math.round((startedCount / lineTotalCount) * 100)
    : 0;
  const notDonePercent = lineTotalCount
    ? Math.round((notDoneCount / lineTotalCount) * 100)
    : 0;
  const completedOverTotalNumerator =
    trackingType === "pointage_calculation"
      ? (pointageSummary?.completeCount ?? 0)
      : doneCount;
  const completedOverTotalDenominator =
    trackingType === "pointage_calculation"
      ? lineTotalCount
      : Math.max(executions.length, 1);
  const completedOverTotalLabel = `${completedOverTotalNumerator}/${completedOverTotalDenominator}`;
  const startedOverTotalLabel = `${startedCount}/${completedOverTotalDenominator}`;
  const notDoneOverTotalLabel = `${notDoneCount}/${completedOverTotalDenominator}`;
  const pointageCompletedAmount =
    trackingType === "pointage_calculation"
      ? pointageItems
          .filter((item) => item.priceValidated === true)
          .reduce((sum, item) => sum + getCashierExecutionTotal(item), 0)
      : 0;
  const pointagePartialAmount =
    trackingType === "pointage_calculation"
      ? pointageItems
          .filter((item) => item.priceValidated === false)
          .reduce((sum, item) => sum + getCashierExecutionTotal(item), 0)
      : 0;
  const pointageRemainingAmount =
    trackingType === "pointage_calculation"
      ? (pointageSummary?.remainingValue ?? 0)
      : 0;
  const [pointageSheetType, setPointageSheetType] = useState<
    "done" | "started" | "not_done" | null
  >(null);
  const pointageDoneItems = useMemo(
    () =>
      trackingType === "pointage_calculation"
        ? pointageItems.filter((item) => item.priceValidated === true)
        : [],
    [pointageItems, trackingType],
  );
  const pointageStartedItems = useMemo(
    () =>
      trackingType === "pointage_calculation"
        ? pointageItems.filter((item) => item.priceValidated === false)
        : [],
    [pointageItems, trackingType],
  );
  const pointageNotDoneItems = useMemo(
    () =>
      trackingType === "pointage_calculation"
        ? pointageItems.filter((item) => item.priceValidated === undefined)
        : [],
    [pointageItems, trackingType],
  );
  const pointageSheetConfig = useMemo(() => {
    if (pointageSheetType === "done") {
      return {
        title: "Terminé",
        items: pointageDoneItems,
        accent: activePalette.primary,
      };
    }
    if (pointageSheetType === "started") {
      return {
        title: "Complété",
        items: pointageStartedItems,
        accent: activePalette.primary,
      };
    }
    if (pointageSheetType === "not_done") {
      return {
        title: "Non terminé",
        items: pointageNotDoneItems,
        accent: activePalette.gold,
      };
    }
    return null;
  }, [
    pointageDoneItems,
    pointageNotDoneItems,
    pointageSheetType,
    pointageStartedItems,
  ]);
  const [dashboardSheetType, setDashboardSheetType] = useState<
    "ecart" | "lignes" | null
  >(null);
  const completedFooterValue =
    trackingType === "pointage_calculation"
      ? formatCashierAmount(pointageCompletedAmount)
      : completedOverTotalLabel;
  const startedFooterValue =
    trackingType === "pointage_calculation"
      ? formatCashierAmount(pointagePartialAmount)
      : startedOverTotalLabel;
  const notDoneFooterValue =
    trackingType === "pointage_calculation"
      ? formatCashierAmount(pointageRemainingAmount)
      : notDoneOverTotalLabel;
  const formattedCumulativeValue =
    trackingType === "pointage_calculation"
      ? formatCashierAmount(cumulativeValue)
      : formatThousandsWithDots(cumulativeValue);
  const formattedTopTotalValue =
    trackingType === "pointage_calculation"
      ? formatCashierAmount(topTotalValue)
      : formatThousandsWithDots(topTotalValue);
  const positifValue =
    trackingType === "pointage_calculation" && pointageSummary
      ? formatCashierAmount(pointageSummary.remainingValue)
      : formatCompactNumber(Math.max(targetValue - totalValue, 0));
  const negatifValue =
    trackingType === "pointage_calculation" && pointageSummary
      ? formatCashierAmount(pointageSummary.overrunValue)
      : formatCompactNumber(Math.max(totalValue - targetValue, 0));
  const dashboardSheetConfig = useMemo(() => {
    if (dashboardSheetType === "ecart") {
      const positiveItems =
        trackingType === "pointage_calculation"
          ? pointageItems.filter((item) => item.priceValidated === true)
          : [];
      const negativeItems =
        trackingType === "pointage_calculation"
          ? pointageItems.filter((item) => item.priceValidated === false)
          : [];
      return {
        title: "Écart",
        subtitle: "Différence entre le réalisé et le total",
        accent: activePalette.gold,
        summaryCount: positiveItems.length + negativeItems.length || 2,
        summaryValue:
          trackingType === "pointage_calculation"
            ? formatCashierAmount(
                (pointageSummary?.remainingValue ?? 0) +
                  (pointageSummary?.overrunValue ?? 0),
              )
            : formatCashierAmount(Math.abs(totalValue - targetValue)),
        rows: [
          { label: "Positif", value: positifValue },
          { label: "Négatif", value: negatifValue },
        ],
        details: [
          {
            title: "Positif",
            items:
              positiveItems.length > 0
                ? positiveItems.map((item) => ({
                    label: `+ ${
                      formatCashierLabelWithoutPrice(item).trim() ||
                      item.product
                    }`,
                    value: formatCashierAmount(getCashierExecutionTotal(item)),
                  }))
                : [],
          },
          {
            title: "Négatif",
            items:
              negativeItems.length > 0
                ? negativeItems.map((item) => ({
                    label: `- ${
                      formatCashierLabelWithoutPrice(item).trim() ||
                      item.product
                    }`,
                    value: formatCashierAmount(getCashierExecutionTotal(item)),
                  }))
                : [],
          },
        ],
      };
    }

    if (dashboardSheetType === "lignes") {
      const addedLines =
        trackingType === "pointage_calculation"
          ? pointageItems.filter((item) => item.priceValidated === true)
          : [];
      const removedLines =
        trackingType === "pointage_calculation"
          ? pointageItems.filter((item) => item.priceValidated === false)
          : [];
      const addedLinesTotal = addedLines.reduce(
        (sum, item) => sum + getCashierExecutionTotal(item),
        0,
      );
      const removedLinesTotal = removedLines.reduce(
        (sum, item) => sum + getCashierExecutionTotal(item),
        0,
      );
      const lineCount = addedLines.length + removedLines.length;
      return {
        title: "Lignes",
        subtitle: "Éléments réalisés et supprimés",
        accent: activePalette.primary,
        summaryCount: lineCount,
        summaryValue: formatCashierAmount(addedLinesTotal + removedLinesTotal),
        rows: [
          {
            label: "Ajoutées",
            value: `${addedLines.length} (${formatCashierAmount(addedLinesTotal)})`,
          },
          {
            label: "Supprimées",
            value: `${removedLines.length} (${formatCashierAmount(removedLinesTotal)})`,
          },
        ],
        details: [
          {
            title: "Ajoutées",
            items:
              addedLines.length > 0
                ? addedLines.map((item) => ({
                    label: `+ ${
                      formatCashierLabelWithoutPrice(item).trim() ||
                      item.product
                    }`,
                    value: formatCashierAmount(getCashierExecutionTotal(item)),
                  }))
                : [],
          },
          {
            title: "Supprimées",
            items:
              removedLines.length > 0
                ? removedLines.map((item) => ({
                    label: `- ${
                      formatCashierLabelWithoutPrice(item).trim() ||
                      item.product
                    }`,
                    value: formatCashierAmount(getCashierExecutionTotal(item)),
                  }))
                : [],
          },
        ],
      };
    }
    return null;
  }, [
    dashboardSheetType,
    negatifValue,
    pointageCompletedAmount,
    pointageItems,
    pointagePartialAmount,
    positifValue,
    trackingType,
    pointageSummary,
    totalValue,
    targetValue,
    executions,
  ]);

  return (
    <View style={styles.executionDashboardWrap}>
      <View style={styles.executionDashboardCard}>
        <View style={styles.executionDashboardTopRow}>
          <View>
            <Text style={styles.executionDashboardMainValue}>
              {formattedCumulativeValue}{" "}
              <Text style={styles.executionDashboardMainTarget}>
                / {formattedTopTotalValue}
              </Text>
            </Text>
            <Text style={styles.executionDashboardMainLabel}>{mainLabel}</Text>
          </View>
          <View style={styles.executionDashboardCountPill}>
            <View style={styles.executionDashboardPillIcon}>
              <Ionicons name="stats-chart" size={14} color={activePalette.textSecondary}/>
            </View>
            <View>
              <Text style={styles.executionDashboardCountValue}>
                {completedOverTotalLabel}
              </Text>
              <Text style={styles.executionDashboardCountLabel}>Total</Text>
            </View>
          </View>
        </View>
        <View style={styles.executionDashboardProgressTrack}>
          <Animated.View
            style={[
              styles.executionDashboardProgressFill,
              { width: progressWidth },
            ]}
          />
        </View>
        <Text style={styles.executionDashboardPercent}>
          {Math.round(completionPercent)}%
        </Text>
      </View>

      {trackingType !== "counter" && trackingType !== "simple" && trackingType !== "chronometer" && trackingType !== "evolution" ? (
        <>
      <View style={styles.executionDashboardSectionRow}>
        <Ionicons name="radio-button-on" size={13} color={activePalette.primary} />
        <Text style={styles.executionDashboardSectionTitle}>
          {sectionLabel}
        </Text>
      </View>

      <View style={styles.executionDashboardStatusGrid}>
        <Pressable
          style={styles.executionDashboardStatusCard}
          onPress={() => {
            if (trackingType === "pointage_calculation") {
              setPointageSheetType("done");
            }
          }}
        >
          <Ionicons
            name="chevron-forward"
            size={16}
            color={activePalette.textSecondary}style={styles.executionDashboardStatusChevron}
          />
          <View style={styles.executionDashboardStatusMainRow}>
            <View style={styles.executionDashboardStatusIconWrap}>
              <Image
                source={require("../assets/images/icon-1.png")}
                style={styles.executionDashboardStatusImage}
                contentFit="contain"
              />
            </View>
            <View style={styles.executionDashboardStatusTextWrap}>
              <Text style={styles.executionDashboardStatusLabel}>
                {doneLabel}
              </Text>
              <View style={styles.executionDashboardStatusValueRow}>
                <Text style={styles.executionDashboardStatusValue}>
                  {doneCount}
                </Text>
                <Text
                  style={[
                    styles.executionDashboardStatusMeta,
                    styles.executionDashboardStatusMetaDone,
                  ]}
                >
                  {donePercent}%
                </Text>
              </View>
            </View>
          </View>
          <View style={styles.executionDashboardStatusFooter}>
            <Ionicons name="analytics" size={12} color={activePalette.textSecondary} />
            <View>
              <Text style={styles.executionDashboardStatusFooterText}>
                {completedFooterValue}
              </Text>
              <Text style={styles.executionDashboardStatusFooterText}>
                Total
              </Text>
            </View>
          </View>
        </Pressable>
        <Pressable
          style={styles.executionDashboardStatusCard}
          onPress={() => {
            if (trackingType === "pointage_calculation") {
              setPointageSheetType("started");
            }
          }}
        >
          <Ionicons
            name="chevron-forward"
            size={16}
            color={activePalette.textSecondary}style={styles.executionDashboardStatusChevron}
          />
          <View style={styles.executionDashboardStatusMainRow}>
            <View style={styles.executionDashboardStatusIconWrap}>
              <Image
                source={require("../assets/images/icon-2.png")}
                style={styles.executionDashboardStatusImage}
                contentFit="contain"
              />
            </View>
            <View style={styles.executionDashboardStatusTextWrap}>
              <Text style={styles.executionDashboardStatusLabel}>
                {startedLabel}
              </Text>
              <View style={styles.executionDashboardStatusValueRow}>
                <Text style={styles.executionDashboardStatusValue}>
                  {startedCount}
                </Text>
                <Text
                  style={[
                    styles.executionDashboardStatusMeta,
                    styles.executionDashboardStatusMetaStarted,
                  ]}
                >
                  {startedPercent}%
                </Text>
              </View>
            </View>
          </View>
          <View style={styles.executionDashboardStatusFooter}>
            <Ionicons name="analytics" size={12} color={activePalette.textSecondary} />
            <View>
              <Text style={styles.executionDashboardStatusFooterText}>
                {startedFooterValue}
              </Text>
              <Text style={styles.executionDashboardStatusFooterText}>
                Total
              </Text>
            </View>
          </View>
        </Pressable>
        <Pressable
          style={[
            styles.executionDashboardStatusCard,
            styles.executionDashboardStatusCardFull,
          ]}
          onPress={() => {
            if (trackingType === "pointage_calculation") {
              setPointageSheetType("not_done");
            }
          }}
        >
          <Ionicons
            name="chevron-forward"
            size={16}
            color={activePalette.textSecondary}style={styles.executionDashboardStatusChevron}
          />
          <View style={styles.executionDashboardStatusMainRow}>
            <View style={styles.executionDashboardStatusIconWrap}>
              <Image
                source={require("../assets/images/icon-3.png")}
                style={styles.executionDashboardStatusImage}
                contentFit="contain"
              />
            </View>
            <View style={styles.executionDashboardStatusTextWrap}>
              <Text style={styles.executionDashboardStatusLabel}>
                {notDoneLabel}
              </Text>
              <View style={styles.executionDashboardStatusValueRow}>
                <Text style={styles.executionDashboardStatusValue}>
                  {notDoneCount}
                </Text>
                <Text
                  style={[
                    styles.executionDashboardStatusMeta,
                    styles.executionDashboardStatusMetaPending,
                  ]}
                >
                  {notDonePercent}%
                </Text>
              </View>
            </View>
          </View>
          <View style={styles.executionDashboardStatusFooter}>
            <Ionicons name="analytics" size={12} color={activePalette.textSecondary} />
            <View>
              <Text style={styles.executionDashboardStatusFooterText}>
                {notDoneFooterValue}
              </Text>
              <Text style={styles.executionDashboardStatusFooterText}>
                Total
              </Text>
            </View>
          </View>
        </Pressable>
      </View>

        </>
      ) : null}
      <Modal
        animationType="slide"
        transparent
        visible={pointageSheetType !== null && Boolean(pointageSheetConfig)}
        onRequestClose={() => setPointageSheetType(null)}
      >
        <View style={styles.saveModalOverlay}>
          <Pressable
            style={styles.saveModalBackdrop}
            onPress={() => setPointageSheetType(null)}
          />
          <View style={[styles.notePromptCard, { paddingBottom: 18 }]}>
            <View style={styles.pointageDetailHeader}>
              <View>
                <Text style={styles.saveModalTitle}>
                  {pointageSheetConfig?.title}
                </Text>
                <Text style={styles.saveModalHint}>
                  {pointageSheetType === "done"
                    ? "Éléments terminés"
                    : pointageSheetType === "started"
                      ? "Éléments complétés"
                      : "Éléments non terminés"}
                </Text>
              </View>
              <Pressable
                onPress={() => setPointageSheetType(null)}
                style={styles.pointageDetailCloseButton}
              >
                <Ionicons name="close" size={20} color={activePalette.text} />
              </Pressable>
            </View>

            <View style={styles.pointageDetailSummaryCard}>
              <Text style={styles.pointageDetailSummaryText}>
                {pointageSheetConfig?.items.length ?? 0} élément
                {(pointageSheetConfig?.items.length ?? 0) > 1 ? "s" : ""}
              </Text>
              <Text style={styles.pointageDetailSummaryValue}>
                {formatCashierAmount(
                  (pointageSheetConfig?.items ?? []).reduce(
                    (sum, item) => sum + getCashierExecutionTotal(item),
                    0,
                  ),
                )}
              </Text>
            </View>

            <ScrollView
              automaticallyAdjustKeyboardInsets
              style={styles.pointageDetailList}
              contentContainerStyle={styles.pointageDetailListContent}
              showsVerticalScrollIndicator={false}
            >
              {(pointageSheetConfig?.items ?? []).length > 0 ? (
                (pointageSheetConfig?.items ?? []).map((item, index) => (
                  <View
                    key={`${item.id}-${index}`}
                    style={styles.pointageDetailRow}
                  >
                    <Text style={styles.pointageDetailLabel} numberOfLines={1}>
                      {formatCashierLabelWithoutPrice(item).trim() ||
                        item.product}
                    </Text>
                    <Text style={styles.pointageDetailValue}>
                      {formatCashierAmount(getCashierExecutionTotal(item))}
                    </Text>
                  </View>
                ))
              ) : (
                <Text style={styles.pointageDetailEmpty}>Aucune action</Text>
              )}
            </ScrollView>

            {dashboardSheetConfig?.details?.length ? (
              <View style={styles.pointageDetailGroups}>
                {dashboardSheetConfig.details.map((group) => (
                  <View key={group.title} style={styles.pointageDetailGroup}>
                    <Text style={styles.pointageDetailGroupTitle}>
                      {group.title}
                    </Text>
                    <View style={styles.pointageDetailGroupList}>
                      {group.items.length > 0 ? (
                        group.items.map((item, index) => (
                          <View
                            key={`${group.title}-${item.label}-${index}`}
                            style={styles.pointageDetailRow}
                          >
                            <Text
                              style={styles.pointageDetailLabel}
                              numberOfLines={1}
                            >
                              {item.label}
                            </Text>
                            <Text style={styles.pointageDetailValue}>
                              {item.value}
                            </Text>
                          </View>
                        ))
                      ) : (
                        <Text style={styles.pointageDetailEmpty}>
                          Aucune action
                        </Text>
                      )}
                    </View>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        </View>
      </Modal>

      <Modal
        animationType="slide"
        transparent
        visible={dashboardSheetType !== null && Boolean(dashboardSheetConfig)}
        onRequestClose={() => setDashboardSheetType(null)}
      >
        <View style={styles.saveModalOverlay}>
          <Pressable
            style={styles.saveModalBackdrop}
            onPress={() => setDashboardSheetType(null)}
          />
          <View style={[styles.notePromptCard, { paddingBottom: 18 }]}>
            <View style={styles.pointageDetailHeader}>
              <View>
                <Text style={styles.saveModalTitle}>
                  {dashboardSheetConfig?.title}
                </Text>
                <Text style={styles.saveModalHint}>
                  {dashboardSheetConfig?.subtitle}
                </Text>
              </View>
              <Pressable
                onPress={() => setDashboardSheetType(null)}
                style={styles.pointageDetailCloseButton}
              >
                <Ionicons name="close" size={20} color={activePalette.text} />
              </Pressable>
            </View>

            <View style={styles.pointageDetailSummaryCard}>
              <Text style={styles.pointageDetailSummaryText}>
                {dashboardSheetConfig?.summaryCount ?? 0} ligne
                {(dashboardSheetConfig?.summaryCount ?? 0) > 1 ? "s" : ""}
              </Text>
              <Text style={styles.pointageDetailSummaryValue}>
                {dashboardSheetConfig?.summaryValue ?? formatCashierAmount(0)}
              </Text>
            </View>

            <ScrollView
              automaticallyAdjustKeyboardInsets
              style={styles.pointageDetailList}
              contentContainerStyle={styles.pointageDetailListContent}
              showsVerticalScrollIndicator={false}
            >
              {(dashboardSheetConfig?.rows ?? []).length > 0 ? (
                (dashboardSheetConfig?.rows ?? []).map((row, index) => (
                  <View
                    key={`${row.label}-${index}`}
                    style={styles.pointageDetailRow}
                  >
                    <Text style={styles.pointageDetailLabel} numberOfLines={1}>
                      {row.label}
                    </Text>
                    <Text style={styles.pointageDetailValue}>{row.value}</Text>
                  </View>
                ))
              ) : (
                <Text style={styles.pointageDetailEmpty}>Aucune action</Text>
              )}
            </ScrollView>

            {dashboardSheetConfig?.details?.length ? (
              <View style={styles.pointageDetailGroups}>
                {dashboardSheetConfig.details.map((group) => (
                  <View key={group.title} style={styles.pointageDetailGroup}>
                    <Text style={styles.pointageDetailGroupTitle}>
                      {group.title}
                    </Text>
                    <View style={styles.pointageDetailGroupList}>
                      {group.items.length > 0 ? (
                        group.items.map((item, index) => (
                          <View
                            key={`${group.title}-${item.label}-${index}`}
                            style={styles.pointageDetailRow}
                          >
                            <Text
                              style={styles.pointageDetailLabel}
                              numberOfLines={1}
                            >
                              {item.label}
                            </Text>
                            <Text style={styles.pointageDetailValue}>
                              {item.value}
                            </Text>
                          </View>
                        ))
                      ) : (
                        <Text style={styles.pointageDetailEmpty}>
                          Aucune action
                        </Text>
                      )}
                    </View>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        </View>
      </Modal>

      {trackingType === "pointage_calculation" || trackingType === "list_calculated" ? (
      <View style={styles.executionDashboardBottomGrid}>
        <Pressable
          style={styles.executionDashboardMetricCard}
          onPress={() => {
            if (trackingType === "pointage_calculation") {
              setDashboardSheetType("ecart");
            }
          }}
        >
          <View style={styles.executionDashboardMetricHeader}>
            <Ionicons name="pulse" size={16} color={activePalette.primary} />
            <Text style={styles.executionDashboardMetricTitle}>Écart :</Text>
          </View>
          <Text style={styles.executionDashboardMetricLine}>
            Positif : {positifValue}
          </Text>
          <Text style={styles.executionDashboardMetricLine}>
            Negatif : {negatifValue}
          </Text>
        </Pressable>
        <Pressable
          style={styles.executionDashboardMetricCard}
          onPress={() => {
            if (trackingType === "pointage_calculation") {
              setDashboardSheetType("lignes");
            }
          }}
        >
          <View style={styles.executionDashboardMetricHeader}>
            <Ionicons name="list" size={16} color={activePalette.primary} />
            <Text style={styles.executionDashboardMetricTitle}>Lignes :</Text>
          </View>
          <Text style={styles.executionDashboardMetricLine}>
            Ajoutées :{" "}
            {trackingType === "pointage_calculation"
              ? (pointageSummary?.realizedPoints ?? 0)
              : executions.length}
          </Text>
          <Text style={styles.executionDashboardMetricLine}>
            Supprimées :{" "}
            {trackingType === "pointage_calculation"
              ? (pointageSummary?.partialCount ?? 0)
              : 0}
          </Text>
          <Text style={styles.executionDashboardMetricLine}>
            Cumule :{" "}
            {trackingType === "pointage_calculation"
              ? `${formatCashierAmount(pointageTotals.realized)} / ${formatCashierAmount(pointageTotals.total)}`
              : formatCompactNumber(totalValue)}
          </Text>
        </Pressable>
      </View>
      ) : null}
    </View>
  );
}

function PointageReportingPreview({
  title,
  subtitle,
  dateLabel,
  completionPercent,
  globalTotalValue,
  executionItems,
  baselineItems,
  removedItems,
  executionNote,
  baselineNote,
  pointageSummary,
  pointageTotals,
}: {
  title: string;
  subtitle: string;
  dateLabel: string;
  completionPercent: number;
  globalTotalValue: number;
  executionItems: CashierLineItem[];
  baselineItems: CashierLineItem[];
  removedItems: CashierLineItem[];
  executionNote: string;
  baselineNote: string;
  pointageSummary: {
    totalPoints: number;
    realizedPoints: number;
    partialCount: number;
    completeCount: number;
    completionPercent: number;
    remainingValue: number;
    overrunValue: number;
    realizedValue: number;
    totalValue: number;
  } | null;
  pointageTotals: { total: number; realized: number };
}) {
  const sessionDelta = buildCashierDraftDelta(baselineItems, executionItems);
  const completionPercentValue = Math.max(
    0,
    Math.min(100, pointageSummary?.completionPercent ?? completionPercent ?? 0),
  );
  const totalPoints = Math.max(
    pointageSummary?.totalPoints ?? executionItems.length,
    1,
  );
  const realizedPoints =
    pointageSummary?.realizedPoints ?? executionItems.length;
  const globalRealizedAmount =
    pointageSummary?.realizedValue ?? pointageTotals.realized;
  const totalAmount =
    pointageSummary?.totalValue ||
    pointageTotals.total ||
    baselineItems.reduce(
      (sum, item) =>
        sum +
        (Number.isFinite(item.originalTotal)
          ? (item.originalTotal as number)
          : item.total),
      0,
    );
  const positiveValue =
    pointageSummary?.remainingValue ??
    Math.max(pointageTotals.total - pointageTotals.realized, 0);
  const negativeValue =
    pointageSummary?.overrunValue ??
    Math.max(pointageTotals.realized - pointageTotals.total, 0);
  const labelPercent = Math.max(Math.round(completionPercentValue || 0), 0);
  const deltaPercent = Math.max(
    Math.round((completionPercentValue || 0) / 2),
    0,
  );

  const sessionValidatedActions = sessionDelta.actions.filter(
    (action) =>
      action.after?.priceValidated === true ||
      action.after?.priceValidated === false,
  );
  const sessionRealizedAmount = sessionValidatedActions.reduce(
    (total, action) =>
      total + (action.after ? getCashierExecutionTotal(action.after) : 0),
    0,
  );
  const completedSessionActions = sessionValidatedActions.filter(
    (action) => action.after?.priceValidated === true,
  );
  const partialSessionActions = sessionValidatedActions.filter(
    (action) => action.after?.priceValidated === false,
  );
  type PointageReportActionGroup = {
    title: string;
    iconName: keyof typeof Ionicons.glyphMap;
    accent: string;
    actions: Array<{
      before?: CashierLineItem;
      after?: CashierLineItem;
    }>;
    amountColor: string;
  };
  const actionGroups: PointageReportActionGroup[] = [];
  if (completedSessionActions.length > 0) {
    actionGroups.push({
      title: "Complétés",
      iconName: "checkmark-circle",
      accent: activePalette.primary,
      actions: completedSessionActions,
      amountColor: "#F7FAFD",
    });
  }
  if (partialSessionActions.length > 0) {
    actionGroups.push({
      title: "Partiels",
      iconName: "warning",
      accent: activePalette.gold,
      actions: partialSessionActions,
      amountColor: activePalette.gold,
    });
  }
  const hasActions = actionGroups.length > 0;

  const renderActionGroup = (
    title: string,
    iconName: keyof typeof Ionicons.glyphMap,
    accent: string,
    actions: Array<{
      before?: CashierLineItem;
      after?: CashierLineItem;
    }>,
    amountColor: string,
  ) => (
    <View style={styles.pointageReportActionGroup}>
      <View style={styles.pointageReportActionGroupHeader}>
        <Ionicons name={iconName} size={18} color={accent} />
        <Text style={styles.pointageReportActionGroupTitle}>
          {`${title} (${actions.length})`}
        </Text>
      </View>
      {actions.length ? (
        <View style={styles.pointageReportActionRows}>
          {actions.map((action, index) => {
            const source = action.after ?? action.before;
            if (!source) return null;
            return (
              <View
                key={`${title}-${source.id}-${index}`}
                style={styles.pointageReportActionRow}
              >
                <Text style={styles.pointageReportActionLabel}>
                  {buildPointageCalculationLineLabel(source)}
                </Text>
                <Text
                  style={[
                    styles.pointageReportActionValue,
                    { color: amountColor },
                  ]}
                >
                  {formatPointageReportAmount(getCashierExecutionTotal(source))}
                </Text>
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );

  return (
    <View style={styles.pointageReportWrap}>
      <View style={styles.pointageReportCard}>
        <Text style={styles.pointageReportTitle}>Rapport</Text>

        <View style={styles.pointageReportMetaCard}>
          <View style={styles.pointageReportMetaCopy}>
            <Text style={styles.pointageReportMetaLine}>
              <Text style={styles.pointageReportMetaLabel}>Type:</Text>
              <Text style={styles.pointageReportMetaValue}>
                {" "}
                Pointage/Calcul
              </Text>
            </Text>
            <Text style={styles.pointageReportMetaLine}>
              <Text style={styles.pointageReportMetaLabel}>Date:</Text>
              <Text style={styles.pointageReportMetaValue}> {dateLabel}</Text>
            </Text>
            <Text style={styles.pointageReportMetaLine}>
              <Text style={styles.pointageReportMetaLabel}>Titre:</Text>
              <Text style={styles.pointageReportMetaValue}> {title}</Text>
            </Text>
          </View>
          <View style={styles.pointageReportPercentBadge}>
            <Text style={styles.pointageReportPercentBadgeText}>
              {`${labelPercent}%`}
            </Text>
          </View>
        </View>

        <View style={styles.pointageReportPrimaryCard}>
          <View style={styles.pointageReportPrimaryTopRow}>
            <View style={styles.pointageReportPrimaryIconWrap}>
              <Ionicons name="trending-up-outline" size={24} color={activePalette.primary} />
            </View>
            <View style={styles.pointageReportPrimaryCopy}>
              {hasActions ? (
                <Text style={styles.pointageReportPrimaryValue}>
                  {formatPointageReportAmount(sessionRealizedAmount)}
                  <Text style={styles.pointageReportPrimaryDelta}>
                    {` (+${deltaPercent}%)`}
                  </Text>
                </Text>
              ) : null}
              <Text style={styles.pointageReportPrimaryLabel}>
                {hasActions ? "Valeur réalisée" : "Aucune action réalisée"}
              </Text>
            </View>
          </View>
          <View style={styles.pointageReportProgressTrack}>
            <View
              style={[
                styles.pointageReportProgressFill,
                { width: `${Math.max(8, completionPercentValue)}%` },
              ]}
            />
          </View>
          <View style={styles.pointageReportTotalFooter}>
            <Text style={styles.pointageReportTotalFooterText}>
              {`${formatPointageReportAmount(globalRealizedAmount)} / ${formatPointageReportAmount(totalAmount)}`}
            </Text>
            <Text style={styles.pointageReportTotalFooterText}>
              {`${realizedPoints}/${totalPoints} points validés`}
            </Text>
          </View>
        </View>

        {hasActions ? (
          <View style={styles.pointageReportActionsCard}>
            <View style={styles.pointageReportSectionHeader}>
              <Ionicons name="chatbubble-outline" size={14} color={activePalette.text} />
              <Text style={styles.pointageReportSectionTitle}>
                Actions effectuées
              </Text>
            </View>

            {actionGroups.map((group, index) => (
              <View key={group.title}>
                {index > 0 ? (
                  <View style={styles.pointageReportGroupDivider} />
                ) : null}
                {renderActionGroup(
                  group.title,
                  group.iconName,
                  group.accent,
                  group.actions,
                  group.amountColor,
                )}
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
}

function ListCalculatedExecutionProgressRing({
  percent,
  footerLabel,
  compact = false,
}: {
  percent: number;
  footerLabel: string;
  compact?: boolean;
}) {
  const size = compact ? 60 : 84;
  const strokeWidth = compact ? 5 : 7;
  const radius = (size - strokeWidth) / 2;
  const center = size / 2;
  const safePercent = Math.max(0, Math.min(100, percent));
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - safePercent / 100);

  return (
    <View
      style={[
        styles.listCalculatedReportRingWrap,
        compact && styles.listCalculatedReportRingWrapCompact,
      ]}
    >
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={activePalette.border}
          strokeWidth={strokeWidth}
        />
        <Circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke="#2B7CFF"
          strokeLinecap="round"
          strokeWidth={strokeWidth}
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={dashOffset}
          transform={`rotate(-90 ${center} ${center})`}
        />
      </Svg>
      <View
        style={[
          styles.listCalculatedReportRingInner,
          compact && styles.listCalculatedReportRingInnerCompact,
        ]}
      >
        <Text
          style={[
            styles.listCalculatedReportRingPercent,
            compact && styles.listCalculatedReportRingPercentCompact,
          ]}
        >
          {`${Math.round(safePercent)}%`}
        </Text>
      </View>
      <Text
        style={[
          styles.listCalculatedReportRingFooter,
          compact && styles.listCalculatedReportRingFooterCompact,
        ]}
      >
        {footerLabel}
      </Text>
    </View>
  );
}

function ListCalculatedExecutionReportPreview({
  variant,
  dateLabel,
  executionTotal,
  budgetValue,
  remainingValue,
  dailyTarget,
  completionPercent,
  items,
  executionNote,
  onExecutionNoteChange,
  executionListTitle,
  onExecutionListTitleChange,
  onClose,
  onSubmitSingle,
  onSaveIncomplete,
  onSaveComplete,
  saving,
  bottomPadding,
}: {
  variant: "single" | "multiple";
  dateLabel: string;
  executionTotal: number;
  budgetValue: number;
  remainingValue: number;
  dailyTarget: number;
  completionPercent: number;
  items: CashierLineItem[];
  executionNote: string;
  onExecutionNoteChange: (value: string) => void;
  executionListTitle: string;
  onExecutionListTitleChange: (value: string) => void;
  onClose: () => void;
  onSubmitSingle?: () => void;
  onSaveIncomplete?: () => void;
  onSaveComplete?: () => void;
  saving: boolean;
  bottomPadding: number;
}) {
  const { width } = useWindowDimensions();
  const isCompactWidth = width < 480;
  const safeBudgetValue = Math.max(0, budgetValue);
  const safeExecutionTotal = Math.max(0, executionTotal);
  const safeRemainingValue = Math.max(0, remainingValue);
  const safeCompletionPercent = Math.max(0, Math.min(100, completionPercent));
  const signedRhythmDelta = dailyTarget - safeExecutionTotal;
  const signedRhythmLabel = `${signedRhythmDelta > 0 ? "-" : signedRhythmDelta < 0 ? "+" : ""}${formatCashierAmount(Math.abs(signedRhythmDelta))}`;
  const hasItems = items.length > 0;
  const headerTitle = "Rapport d'exécution";
  const headerSubtitle = `Exécution du ${dateLabel}`;

  return (
    <ScrollView
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={[
        styles.listCalculatedReportScrollContent,
        { paddingBottom: bottomPadding },
      ]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <View
        style={[
          styles.listCalculatedReportSheet,
          isCompactWidth && styles.listCalculatedReportSheetCompact,
        ]}
      >
        <View style={styles.listCalculatedReportTopRow}>
          {variant === "multiple" ? (
            <View style={styles.listCalculatedReportHeader}>
              <View style={styles.listCalculatedReportHeaderIcon}>
                <Ionicons
                  name="document-text-outline"
                  size={20}
                  color={activePalette.primary}
                />
              </View>
              <View style={styles.listCalculatedReportHeaderCopy}>
                <Text style={styles.listCalculatedReportHeaderTitle}>
                  {headerTitle}
                </Text>
                <Text style={styles.listCalculatedReportHeaderSubtitle}>
                  {headerSubtitle}
                </Text>
              </View>
            </View>
          ) : (
            <View style={styles.listCalculatedReportSingleHeaderSpacer} />
          )}
          <Pressable
            accessibilityLabel="Fermer"
            hitSlop={10}
            onPress={onClose}
            style={styles.listCalculatedReportCloseButton}
          >
            <Ionicons name="close" size={20} color={activePalette.text} />
          </Pressable>
        </View>

        <View
          style={[
            styles.listCalculatedReportHeroCard,
            isCompactWidth && styles.listCalculatedReportHeroCardCompact,
          ]}
        >
          <Text style={styles.listCalculatedReportHeroEyebrow}>
            MONTANT AJOUTÉ DANS CETTE EXÉCUTION
          </Text>
          <View style={styles.listCalculatedReportHeroValueRow}>
            <View style={styles.listCalculatedReportHeroBadge}>
              <Ionicons name="add" size={24} color={activePalette.text}/>
            </View>
            <View style={styles.listCalculatedReportHeroValueCopy}>
              <View style={styles.listCalculatedReportHeroAmountLine}>
                <Text
                  style={[
                    styles.listCalculatedReportHeroValue,
                    isCompactWidth &&
                      styles.listCalculatedReportHeroValueCompact,
                  ]}
                  adjustsFontSizeToFit
                  minimumFontScale={0.55}
                  numberOfLines={1}
                >
                  {formatCashierAmount(safeExecutionTotal)}
                </Text>
              </View>
            </View>
            <Ionicons
              name="sparkles"
              size={isCompactWidth ? 16 : 18}
              color={activePalette.primary}
            />
          </View>
          <View style={styles.listCalculatedReportHeroBadgeRow}>
            <View style={styles.listCalculatedReportHeroDatePill}>
              <Ionicons name="arrow-up-right-box" size={13} color={activePalette.text}/>
              <Text style={styles.listCalculatedReportHeroDateText}>
                {dateLabel}
              </Text>
            </View>
          </View>
        </View>

        <View
          style={[
            styles.listCalculatedReportMetricsRow,
            isCompactWidth && styles.listCalculatedReportMetricsRowCompact,
          ]}
        >
          <View
            style={[
              styles.listCalculatedReportMetricCard,
              isCompactWidth && styles.listCalculatedReportMetricCardCompact,
            ]}
          >
            <Text
              style={[
                styles.listCalculatedReportMetricLabel,
                isCompactWidth && styles.listCalculatedReportMetricLabelCompact,
              ]}
              adjustsFontSizeToFit
              minimumFontScale={isCompactWidth ? 0.55 : 0.7}
              numberOfLines={1}
            >
              TOTAL / BUDGET
            </Text>
            <View style={styles.listCalculatedReportMetricIconWrap}>
              <Ionicons name="briefcase-outline" size={20} color={activePalette.info}/>
            </View>
            <Text
              style={[
                styles.listCalculatedReportMetricValue,
                isCompactWidth && styles.listCalculatedReportMetricValueCompact,
              ]}
              adjustsFontSizeToFit
              minimumFontScale={isCompactWidth ? 0.5 : 0.6}
              numberOfLines={1}
            >
              {formatCashierAmount(safeBudgetValue)}
            </Text>
          </View>

          <View
            style={[
              styles.listCalculatedReportMetricCard,
              isCompactWidth && styles.listCalculatedReportMetricCardCompact,
            ]}
          >
            <Text
              style={[
                styles.listCalculatedReportMetricLabel,
                isCompactWidth && styles.listCalculatedReportMetricLabelCompact,
              ]}
              adjustsFontSizeToFit
              minimumFontScale={isCompactWidth ? 0.55 : 0.7}
              numberOfLines={1}
            >
              SOLDE RESTANT
            </Text>
            <View style={styles.listCalculatedReportMetricIconWrap}>
              <Ionicons name="wallet-outline" size={20} color={activePalette.primary} />
            </View>
            <Text
              style={[
                styles.listCalculatedReportMetricValue,
                isCompactWidth && styles.listCalculatedReportMetricValueCompact,
              ]}
              adjustsFontSizeToFit
              minimumFontScale={isCompactWidth ? 0.5 : 0.6}
              numberOfLines={1}
            >
              {formatCashierAmount(safeRemainingValue)}
            </Text>
          </View>

          <View
            style={[
              styles.listCalculatedReportMetricCard,
              styles.listCalculatedReportMetricCardRing,
              isCompactWidth &&
                styles.listCalculatedReportMetricCardRingCompact,
            ]}
          >
            <Text
              style={[
                styles.listCalculatedReportMetricLabel,
                isCompactWidth && styles.listCalculatedReportMetricLabelCompact,
              ]}
              adjustsFontSizeToFit
              minimumFontScale={isCompactWidth ? 0.55 : 0.7}
              numberOfLines={1}
            >
              % CONSOMMATION
            </Text>
            <ListCalculatedExecutionProgressRing
              percent={safeCompletionPercent}
              footerLabel={`TR: ${formatCashierAmount(safeExecutionTotal)}`}
              compact={isCompactWidth}
            />
          </View>
        </View>

        <View
          style={[
            styles.listCalculatedReportRhythmRow,
            isCompactWidth && styles.listCalculatedReportRhythmRowCompact,
          ]}
        >
          <Text
            style={[
              styles.listCalculatedReportRhythmText,
              styles.listCalculatedReportRhythmTextLeft,
              isCompactWidth && styles.listCalculatedReportRhythmTextCompact,
            ]}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
            numberOfLines={1}
          >
            {`Rythme: ${formatCashierAmount(dailyTarget)}`}
          </Text>
          <Text
            style={[
              styles.listCalculatedReportRhythmText,
              styles.listCalculatedReportRhythmTextRight,
              isCompactWidth && styles.listCalculatedReportRhythmTextCompact,
            ]}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
            numberOfLines={1}
          >
            {`Ecart: ${signedRhythmLabel}`}
          </Text>
        </View>

        <View style={styles.listCalculatedReportDetailsCard}>
          <View style={styles.listCalculatedReportSectionHeader}>
            <Text style={styles.listCalculatedReportSectionTitle}>
              DÉTAILS DES MONTANTS AJOUTÉS
            </Text>
          </View>
          <View style={styles.listCalculatedReportDetailsHeaderRow}>
            <Text style={styles.listCalculatedReportDetailsHeaderLabel}>
              LIBELLÉ
            </Text>
            <Text style={styles.listCalculatedReportDetailsHeaderValue}>
              MONTANT
            </Text>
          </View>
          {hasItems ? (
            <View style={styles.listCalculatedReportDetailsRows}>
              {items.map((item) => (
                <View
                  key={item.id}
                  style={styles.listCalculatedReportDetailRow}
                >
                  <View style={styles.listCalculatedReportDetailLabelRow}>
                    <View style={styles.listCalculatedReportDetailDot} />
                    <Text
                      style={styles.listCalculatedReportDetailLabel}
                      numberOfLines={1}
                    >
                      {`${formatCashierAmount(item.quantity)} ${formatCashierProductLabel(item.product)}`}
                    </Text>
                  </View>
                  <Text
                    style={styles.listCalculatedReportDetailValue}
                    adjustsFontSizeToFit
                    minimumFontScale={0.72}
                    numberOfLines={1}
                  >
                    {`${formatCashierAmount(getCashierExecutionTotal(item))} `}
                  </Text>
                </View>
              ))}
            </View>
          ) : (
            <Text style={styles.listCalculatedReportEmptyText}>
              Aucune ligne ajoutée pour le moment.
            </Text>
          )}
        </View>

        <View style={styles.listCalculatedReportCommentCard}>
          <Text style={styles.listCalculatedReportCommentLabel}>
            Commentaire:
          </Text>
          <TextInput
            autoFocus={variant === "single"}
            value={executionNote}
            onChangeText={onExecutionNoteChange}
            multiline
            placeholder="Commentaire..."
            placeholderTextColor={activePalette.textSecondary}
            style={styles.listCalculatedReportCommentInput}
          />
        </View>

        {variant === "multiple" ? (
          <TextInput
            autoFocus
            value={executionListTitle}
            onChangeText={onExecutionListTitleChange}
            placeholder="Ex: Session matin, Semaine 1..."
            placeholderTextColor={activePalette.textSecondary}
            style={styles.listCalculatedReportTitleInput}
          />
        ) : null}

        {variant === "single" ? (
          <Pressable
            accessibilityLabel="Envoyer"
            disabled={saving}
            onPress={onSubmitSingle}
            style={[
              styles.listCalculatedReportPrimaryButton,
              saving && styles.saveActionDisabled,
            ]}
          >
            {saving ? (
              <ActivityIndicator size="small" color={activePalette.primaryContainer} />
            ) : (
              <Ionicons name="send" size={16} color={activePalette.primaryContainer} />
            )}
            <Text style={styles.listCalculatedReportPrimaryButtonText}>
              Envoyer
            </Text>
          </Pressable>
        ) : (
          <View style={styles.listCalculatedReportActionRow}>
            <Pressable
              accessibilityLabel="Enregistrer à compléter"
              disabled={saving}
              onPress={onSaveIncomplete}
              style={[
                styles.listCalculatedReportActionButton,
                styles.listCalculatedReportActionButtonMuted,
                saving && styles.saveActionDisabled,
              ]}
            >
              {saving ? (
                <ActivityIndicator size="small" color={activePalette.gold} />
              ) : (
                <Ionicons name="time-outline" size={16} color={activePalette.gold} />
              )}
              <Text style={styles.listCalculatedReportActionTextMuted}>
                À compléter
              </Text>
            </Pressable>

            <Pressable
              accessibilityLabel="Terminer"
              disabled={saving}
              onPress={onSaveComplete}
              style={[
                styles.listCalculatedReportActionButton,
                styles.listCalculatedReportActionButtonAccent,
                saving && styles.saveActionDisabled,
              ]}
            >
              {saving ? (
                <ActivityIndicator size="small" color={activePalette.primaryContainer} />
              ) : (
                <Ionicons name="checkmark" size={16} color={activePalette.primaryContainer} />
              )}
              <Text style={styles.listCalculatedReportActionTextAccent}>
                Terminée
              </Text>
            </Pressable>
          </View>
        )}
      </View>
    </ScrollView>
  );
}

function ExecutionSessionSummaryCard({
  task,
  simpleProgress,
  executionPreviewValue,
  executionSaveValue,
  executionNumericValue,
  executionSelectedEvolutionIndex,
  evolutionSteps,
  executionEvolutionNotes,
  chronocomptaHits,
  chronocomptaElapsed,
  chronocomptaStepSeconds,
}: {
  task: Task;
  simpleProgress: {
    startValue: number;
    totalCurrentValue: number;
    globalRemaining: number;
    perDayRemaining: number;
    daysRemaining: number;
    remainingOccurrences: number;
    perOccurrenceTarget: number;
    plannedOccurrences: number;
    completionRatio: number;
    chartMax: number;
    chartSeries: {
      date: string;
      label: string;
      value: number;
      active?: boolean;
    }[];
    selectedWindowTotal: number;
    selectedDateValue: number;
    globalObjective: number;
    dailyTarget: number;
    rhythmTarget: number;
    windowTarget: number;
    viewTarget: number;
  } | null;
  executionPreviewValue: number;
  executionSaveValue: string;
  executionNumericValue: string;
  executionSelectedEvolutionIndex: number;
  evolutionSteps: string[];
  executionEvolutionNotes: Record<string, string>;
  chronocomptaHits: number;
  chronocomptaElapsed: number;
  chronocomptaStepSeconds: number;
}) {
  const trackingType = task.trackingType;
  const isSimpleLike =
    trackingType === "simple" || trackingType === "execution";
  const percentLabel = isSimpleLike
    ? Math.round((simpleProgress?.completionRatio ?? 0) * 100)
    : trackingType === "counter"
      ? Math.max(
          0,
          Math.min(
            100,
            task.targetValue > 0
              ? (Math.max(0, Number(executionNumericValue) || 0) /
                  task.targetValue) *
                  100
              : 0,
          ),
        )
      : trackingType === "evolution"
        ? Math.round(
            getEvolutionRatio(executionSelectedEvolutionIndex, evolutionSteps),
          )
        : trackingType === "chronocompta"
          ? Math.min(
              100,
              Math.round(
                (chronocomptaElapsed / Math.max(chronocomptaStepSeconds, 1)) *
                  100,
              ),
            )
          : 0;

  if (
    trackingType === "list_calculated" ||
    trackingType === "pointage_calculation" ||
    trackingType === "counting_list"
  ) {
    return null;
  }

  const valueLabel =
    trackingType === "simple"
      ? formatCompactNumber(Number(executionSaveValue) || 0)
      : trackingType === "execution"
        ? Number(executionSaveValue) > 0
          ? "Fait"
          : "Non fait"
        : trackingType === "counter"
          ? formatCompactNumber(Number(executionNumericValue) || 0)
          : trackingType === "evolution"
            ? (evolutionSteps[executionSelectedEvolutionIndex] ??
              evolutionSteps[0] ??
              "Etape")
            : `${chronocomptaHits} hit${chronocomptaHits > 1 ? "s" : ""}`;

  const detailLabel =
    trackingType === "simple"
      ? `Cible : ${formatCompactNumber(task.targetValue)}`
      : trackingType === "execution"
        ? "Note uniquement"
        : trackingType === "counter"
          ? `Cible : ${formatCompactNumber(task.targetValue)}`
          : trackingType === "evolution"
            ? `Note : ${executionEvolutionNotes[String(executionSelectedEvolutionIndex)]?.trim() || "RAS"}`
            : `Temps : ${formatChronocomptaDuration(chronocomptaElapsed)}`;

  return (
    <View style={styles.executionSessionSummaryCard}>
      <View style={styles.executionSessionSummaryHeader}>
        <View>
          <Text style={styles.executionSessionSummaryEyebrow}>
            Resume de la saisie
          </Text>
          <Text style={styles.executionSessionSummaryTitle}>
            {isSimpleLike
              ? getTrackingTypeLabel(trackingType)
              : trackingType === "counter"
                ? getTrackingTypeLabel(trackingType)
                : trackingType === "evolution"
                  ? "Evolution"
                  : "Chronocompta"}
          </Text>
        </View>
        <View style={styles.reportingPercentBadge}>
          <Text
            style={styles.reportingPercentBadgeText}
          >{`${percentLabel}%`}</Text>
        </View>
      </View>

      <View style={styles.executionSessionSummaryValueRow}>
        <Text style={styles.executionSessionSummaryValue}>{valueLabel}</Text>
        <Text style={styles.executionSessionSummaryMeta}>{detailLabel}</Text>
      </View>

      <View style={styles.reportingPreviewProgressTrack}>
        <View
          style={[
            styles.reportingPreviewProgressFill,
            { width: `${Math.max(8, percentLabel)}%` },
          ]}
        />
      </View>

      <Text style={styles.executionSessionSummaryHint}>
        {trackingType === "simple"
          ? `Valeur saisie : ${formatCompactNumber(executionPreviewValue)}`
          : trackingType === "execution"
            ? "Ajoutez une note puis choisissez Fait ou Non fait."
            : trackingType === "counter"
              ? `Valeur saisie : ${formatCompactNumber(executionPreviewValue)}`
              : trackingType === "evolution"
                ? `Etape courante : ${executionSelectedEvolutionIndex + 1}/${Math.max(evolutionSteps.length, 1)}`
                : `Intervalle : ${formatChronocomptaDuration(chronocomptaStepSeconds)}`}
      </Text>
    </View>
  );
}

function ChronocomptaReportingPreview({
  dateLabel,
  title,
  dayLabel,
  primaryValue,
  primaryMeta,
  totalCurrent,
  totalTarget,
  progressPercent,
  advanceCount,
  rhythmTarget,
  nextSessionLabel,
  catchupCount,
  longestSessionLabel,
  recentActions,
  note,
  onNoteChange,
  onSave,
  saving,
}: {
  dateLabel: string;
  title: string;
  dayLabel: string;
  primaryValue: string;
  primaryMeta: string;
  totalCurrent: number;
  totalTarget: number;
  progressPercent: number;
  advanceCount: number;
  rhythmTarget: number;
  nextSessionLabel: string;
  catchupCount: number;
  longestSessionLabel: string;
  recentActions: ExecutionAction[];
  note: string;
  onNoteChange: (value: string) => void;
  onSave: () => void;
  saving: boolean;
}) {
  const currentLabel = `${formatCompactNumber(totalCurrent)}/${formatCompactNumber(totalTarget)}`;
  const progressVisuals = getChronocomptaProgressVisuals(
    totalCurrent,
    totalTarget,
  );
  const progressState = progressVisuals.state;
  const progressFillPercent =
    progressState === "over"
      ? 100
      : Math.max(0, Math.min(100, progressPercent));
  const progressValue =
    progressState === "late"
      ? Math.max(totalTarget - totalCurrent, 0)
      : advanceCount;
  const progressLabel =
    progressState === "late"
      ? "En retard"
      : progressState === "over"
        ? "En avance"
        : "À jour";
  const rhythmTargetValue = Math.round(Math.max(0, rhythmTarget) * 100) / 100;
  const rhythmDelta = totalCurrent - rhythmTargetValue;
  const rhythmState =
    rhythmDelta < 0 ? "late" : rhythmDelta > 0 ? "over" : "on_time";
  const rhythmLabel =
    rhythmState === "late"
      ? "En retard"
      : rhythmState === "over"
        ? "En avance"
        : "À jour";
  const visiblePauseActions = recentActions
    .filter((action) => action.type === "pause" || action.type === "milestone")
    .slice(0, 4);
  const displayedPauseActions =
    visiblePauseActions.length > 0
      ? visiblePauseActions
      : recentActions.slice(0, 4);

  return (
    <View style={styles.chronocomptaReportWrap}>
      <View style={styles.chronocomptaReportHeaderCard}>
        <View style={styles.chronocomptaReportHeaderTopRow}>
          <Text style={styles.chronocomptaReportEyebrow}>
            Formulaire de rapport
          </Text>
          <View style={styles.chronocomptaReportDateRow}>
            <Ionicons name="calendar-outline" size={16} color={activePalette.textSecondary}/>
            <Text style={styles.chronocomptaReportDateText}>
              Date : {dateLabel}
            </Text>
          </View>
        </View>
        <Text style={styles.chronocomptaReportTitle}>{title}</Text>
        <Text style={styles.chronocomptaReportSubtitle}>{dayLabel}</Text>
      </View>

      <View style={styles.chronocomptaReportPrimaryCard}>
        <Text style={styles.chronocomptaReportPrimaryValue}>
          {primaryValue}
        </Text>
        <Text style={styles.chronocomptaReportPrimaryMeta}>{primaryMeta}</Text>
      </View>

      <View style={styles.chronocomptaReportTotalCard}>
        <View style={styles.chronocomptaReportTotalRow}>
          <Text
            style={[
              styles.chronocomptaReportTotalCurrent,
              progressState === "late"
                ? styles.chronocomptaReportTotalCurrentLate
                : styles.chronocomptaReportTotalCurrentGood,
            ]}
          >
            {currentLabel}
          </Text>
          <Text style={styles.chronocomptaReportTotalTarget}>
            {formatCompactNumber(totalTarget)}
          </Text>
        </View>
        <View style={styles.reportingPreviewProgressTrack}>
          {progressState === "over" ? (
            <>
              <View
                style={[
                  styles.reportingPreviewProgressSegment,
                  styles.reportingPreviewProgressSegmentGood,
                  {
                    width: `${progressVisuals.plannedSharePercent}%`,
                  },
                ]}
              />
              <View
                style={[
                  styles.reportingPreviewProgressSegment,
                  styles.reportingPreviewProgressSegmentOverflow,
                  {
                    left: `${progressVisuals.plannedSharePercent}%`,
                    width: `${progressVisuals.overflowSharePercent}%`,
                  },
                ]}
              />
              <View
                style={[
                  styles.reportingPreviewProgressBoundary,
                  {
                    left: `${progressVisuals.plannedSharePercent}%`,
                  },
                ]}
              />
            </>
          ) : (
            <View
              style={[
                styles.reportingPreviewProgressSegment,
                progressState === "late"
                  ? styles.reportingPreviewProgressSegmentLate
                  : styles.reportingPreviewProgressSegmentGood,
                { width: `${progressFillPercent}%` },
              ]}
            />
          )}
        </View>
      </View>

      <View
        style={[
          styles.chronocomptaReportRhythmCard,
          rhythmState === "late"
            ? styles.chronocomptaReportRhythmCardAlert
            : styles.chronocomptaReportRhythmCardAccent,
        ]}
      >
        <View style={styles.chronocomptaReportMetricIconRow}>
          <Ionicons
            name="speedometer-outline"
            size={22}
            color={rhythmState === "late" ? activePalette.danger : activePalette.primary}
          />
          <View style={styles.chronocomptaReportMetricCopy}>
            <Text style={styles.chronocomptaReportRhythmValue}>
              Rythme : {formatCompactNumber(rhythmTargetValue)}
            </Text>
            <Text style={styles.chronocomptaReportMetricLabel}>
              Attendu maintenant
            </Text>
          </View>
          <View
            style={[
              styles.chronocomptaReportRhythmBadge,
              rhythmState === "late"
                ? styles.chronocomptaReportRhythmBadgeAlert
                : styles.chronocomptaReportRhythmBadgeGood,
            ]}
          >
            <Text
              style={[
                styles.chronocomptaReportRhythmBadgeText,
                rhythmState === "late"
                  ? styles.chronocomptaReportRhythmBadgeTextAlert
                  : styles.chronocomptaReportRhythmBadgeTextGood,
              ]}
            >
              {rhythmLabel}
            </Text>
          </View>
        </View>
        <Text style={styles.chronocomptaReportRhythmDetail}>
          {rhythmState === "late"
            ? `Realise ${formatCompactNumber(totalCurrent)} - Retard ${formatCompactNumber(Math.abs(rhythmDelta))}`
            : rhythmState === "over"
              ? `Realise ${formatCompactNumber(totalCurrent)} - Avance ${formatCompactNumber(rhythmDelta)}`
              : `Realise ${formatCompactNumber(totalCurrent)} - Pile au rythme`}
        </Text>
      </View>

      <View style={styles.chronocomptaReportGrid}>
        <View
          style={[
            styles.chronocomptaReportMetricCard,
            progressState === "late"
              ? styles.chronocomptaReportMetricCardAlert
              : styles.chronocomptaReportMetricCardAccent,
          ]}
        >
          <Text style={styles.chronocomptaReportMetricValue}>
            {formatCompactNumber(progressValue)}
          </Text>
          <Text style={styles.chronocomptaReportMetricLabel}>
            {progressLabel}
          </Text>
        </View>
        <View style={styles.chronocomptaReportMetricCard}>
          <View style={styles.chronocomptaReportMetricIconRow}>
            <Ionicons name="time-outline" size={22} color={activePalette.info}/>
            <View style={styles.chronocomptaReportMetricCopy}>
              <Text style={styles.chronocomptaReportMetricHeadline}>
                {nextSessionLabel}
              </Text>
              <Text style={styles.chronocomptaReportMetricLabel}>
                Prochaine séance
              </Text>
            </View>
          </View>
        </View>
        <View style={styles.chronocomptaReportMetricCard}>
          <View style={styles.chronocomptaReportMetricIconRow}>
            <Ionicons name="sync-outline" size={22} color={activePalette.info}/>
            <View style={styles.chronocomptaReportMetricCopy}>
              <Text style={styles.chronocomptaReportMetricValueSmall}>
                {formatCompactNumber(catchupCount)}
              </Text>
              <Text style={styles.chronocomptaReportMetricLabel}>
                Nbre rattrapage
              </Text>
            </View>
          </View>
        </View>
        <View style={styles.chronocomptaReportMetricCard}>
          <View style={styles.chronocomptaReportMetricIconRow}>
            <Ionicons name="hourglass-outline" size={22} color={activePalette.warning}/>
            <View style={styles.chronocomptaReportMetricCopy}>
              <Text style={styles.chronocomptaReportMetricHeadline}>
                {longestSessionLabel}
              </Text>
              <Text style={styles.chronocomptaReportMetricLabel}>
                Plus longue session
              </Text>
            </View>
          </View>
        </View>
      </View>

      <View style={styles.chronocomptaReportSessionsCard}>
        <View style={styles.chronocomptaReportSectionHeader}>
          <Ionicons name="time-outline" size={16} color={activePalette.danger} />
          <Text style={styles.chronocomptaReportSectionTitle}>
            Historique des pauses
          </Text>
          <View style={styles.chronocomptaReportBadge}>
            <Text style={styles.chronocomptaReportBadgeText}>
              {displayedPauseActions.length}
            </Text>
          </View>
        </View>

        {displayedPauseActions.length ? (
          displayedPauseActions.map((action, index) => (
            <View key={action.id} style={styles.chronocomptaReportPauseRow}>
              <View style={styles.chronocomptaReportPauseStatusWrap}>
                <View
                  style={[
                    styles.chronocomptaReportPauseStatusIcon,
                    action.type === "pause" &&
                      styles.chronocomptaReportPauseStatusIconActive,
                  ]}
                >
                  <Ionicons
                    name={
                      action.type === "pause"
                        ? "checkmark"
                        : action.type === "milestone"
                          ? "ellipsis-horizontal"
                          : "time-outline"
                    }
                    size={18}
                    color={action.type === "pause" ? activePalette.danger : "#D7DCEA"}
                  />
                </View>
                {index < displayedPauseActions.length - 1 ? (
                  <View style={styles.chronocomptaReportPauseDivider} />
                ) : null}
              </View>

              <View style={styles.chronocomptaReportPauseContent}>
                <View style={styles.chronocomptaReportPauseTopRow}>
                  <Text style={styles.chronocomptaReportPauseRange}>
                    {formatChronocomptaTimeRange(
                      action.timestamp,
                      action.durationSeconds ?? 0,
                    )}
                  </Text>
                  <Text style={styles.chronocomptaReportPauseValue}>
                    {formatCompactNumber(action.valueSnapshot ?? 0)}
                  </Text>
                </View>
                <Text style={styles.chronocomptaReportPauseMeta}>
                  Durée :{" "}
                  {formatChronocomptaDuration(action.durationSeconds ?? 0)}
                </Text>
                <Text style={styles.chronocomptaReportPauseMessage}>
                  Message : {action.label || "Pause"}
                </Text>
              </View>
            </View>
          ))
        ) : (
          <Text style={styles.chronocomptaReportEmpty}>
            Aucune pause enregistrée pour le moment.
          </Text>
        )}
      </View>
      <View style={styles.chronocomptaReportObservationCard}>
        <View style={styles.chronocomptaReportObservationHeader}>
          <Ionicons name="chatbubble-outline" size={14} color={activePalette.text} />
          <Text style={styles.chronocomptaReportObservationTitle}>
            Observation :
          </Text>
        </View>
        <TextInput
          value={note}
          onChangeText={onNoteChange}
          multiline
          placeholder="Rien à signaler"
          placeholderTextColor={screenColors.subtle}
          style={styles.chronocomptaReportObservationInput}
        />
      </View>

      <View style={styles.chronocomptaReportFooter}>
        <Pressable
          accessibilityLabel="Enregistrer le reporting"
          onPress={onSave}
          disabled={saving}
          style={[
            styles.chronocomptaReportFooterButton,
            saving && styles.saveActionDisabled,
          ]}
        >
          {saving ? (
            <ActivityIndicator size="small" color={activePalette.background} />
          ) : (
            <>
              <Ionicons name="save-outline" size={18} color={activePalette.background} />
              <Text style={styles.chronocomptaReportFooterButtonText}>
                Enregistrer
              </Text>
            </>
          )}
        </Pressable>
      </View>
    </View>
  );
}

function buildActionLabel(
  item:
    | CashierLineItem
    | {
        before?: CashierLineItem;
        after?: CashierLineItem;
      }
    | undefined,
) {
  const source =
    item && "quantity" in item
      ? item
      : item && typeof item === "object"
        ? (item.after ?? item.before)
        : undefined;
  if (!source) return "Aucune action";
  const label = formatCashierLabelWithoutPrice(source).trim() || source.product;
  return `${label} (${formatCashierAmount(source.total)})`;
}

function buildPointageCalculationLineLabel(item: CashierLineItem) {
  const label = formatCashierProductLabel(item.product).trim() || item.product;
  const originalQuantity = Number.isFinite(item.originalQuantity)
    ? (item.originalQuantity as number)
    : null;

  if (
    item.priceValidated === false &&
    originalQuantity !== null &&
    Math.abs(item.quantity - originalQuantity) > 0.0001
  ) {
    return `${formatCompactNumber(item.quantity)}/${formatCompactNumber(originalQuantity)} ${label}`;
  }

  if (Math.abs(item.quantity - 1) <= 0.0001) {
    return label;
  }

  return `${formatCompactNumber(item.quantity)} ${label}`;
}

function formatPointageReportAmount(value: number) {
  const safeValue = Number.isFinite(value) ? value : 0;
  return safeValue.toLocaleString("fr-FR");
}

function formatCashierDeltaLine(action: {
  kind: "added" | "modified" | "removed";
  before?: CashierLineItem;
  after?: CashierLineItem;
}) {
  if (action.kind === "removed") {
    return `- ${buildActionLabel(action.before)}`;
  }

  if (action.kind === "modified") {
    return `~ ${buildActionLabel(action.before)} -> ${buildActionLabel(action.after)}`;
  }

  return `+ ${buildActionLabel(action.after)}`;
}

function SimpleExecutionOverview({
  viewMode,
  viewLabel,
  onChangeViewMode,
  onPrevious,
  onNext,
  currentValue,
  globalRemaining,
  perDayRemaining,
  daysRemaining,
  remainingOccurrences,
  startValue,
  targetValue,
  perOccurrenceTarget,
  completionRatio,
  plannedOccurrences,
  chartMax,
  chartSeries,
  selectedWindowTotal,
  selectedDateValue,
  globalObjective,
  dailyTarget,
  rhythmTarget,
  windowTarget,
  viewTarget,
}: {
  viewMode: "day" | "week" | "period";
  viewLabel: string;
  onChangeViewMode: (mode: "day" | "week" | "period") => void;
  onPrevious: () => void;
  onNext: () => void;
  currentValue: number;
  globalRemaining: number;
  perDayRemaining: number;
  daysRemaining: number;
  remainingOccurrences: number;
  startValue: number;
  targetValue: number;
  perOccurrenceTarget: number;
  completionRatio: number;
  plannedOccurrences: number;
  chartMax: number;
  chartSeries: {
    date: string;
    label: string;
    value: number;
    active?: boolean;
  }[];
  selectedWindowTotal: number;
  selectedDateValue: number;
  globalObjective: number;
  dailyTarget: number;
  rhythmTarget: number;
  windowTarget: number;
  viewTarget: number;
}) {
  const safeCurrentValue = getSafeExecutionNumber(currentValue);
  const safeGlobalRemaining = getSafeExecutionNumber(globalRemaining);
  const safePerDayRemaining = getSafeExecutionNumber(perDayRemaining);
  const safeDaysRemaining = Math.max(
    0,
    Math.round(getSafeExecutionNumber(daysRemaining)),
  );
  const safeRemainingOccurrences = getSafeExecutionNumber(remainingOccurrences);
  const safeStartValue = getSafeExecutionNumber(startValue);
  const safeTargetValue = getSafeExecutionNumber(targetValue);
  const safePerOccurrenceTarget = getSafeExecutionNumber(perOccurrenceTarget);
  const safeCompletionRatio = Math.min(
    Math.max(getSafeExecutionNumber(completionRatio), 0),
    1,
  );
  const safePlannedOccurrences = Math.max(
    0,
    Math.round(getSafeExecutionNumber(plannedOccurrences)),
  );
  const safeChartMax = Math.max(getSafeExecutionNumber(chartMax, 1), 1);
  const safeChartSeries = chartSeries.map((item) => ({
    ...item,
    value: getSafeExecutionNumber(item.value),
  }));
  const safeSelectedWindowTotal = getSafeExecutionNumber(selectedWindowTotal);
  const safeSelectedDateValue = getSafeExecutionNumber(selectedDateValue);
  const safeGlobalObjective = getSafeExecutionNumber(globalObjective);
  const safeDailyTarget = getSafeExecutionNumber(dailyTarget);
  const safeRhythmTarget = getSafeExecutionNumber(rhythmTarget);
  const safeWindowTarget = getSafeExecutionNumber(windowTarget);
  const safeViewTarget = Math.max(getSafeExecutionNumber(viewTarget, 1), 1);
  const safeProgressCurrentValue = Math.max(
    0,
    safeCurrentValue - safeStartValue,
  );
  const currentViewValue =
    viewMode === "day" ? safeSelectedDateValue : safeSelectedWindowTotal;
  const progressNumerator =
    viewMode === "period"
      ? safeCurrentValue - safeStartValue
      : currentViewValue;
  const progressAlert =
    safeProgressCurrentValue < safeRhythmTarget ||
    safeCurrentValue > safeTargetValue;
  const progressHelper =
    viewMode === "day"
      ? safeCurrentValue > safeTargetValue
        ? `${formatCompactNumber(safeCurrentValue)} / ${formatCompactNumber(safeTargetValue)} objectif dépassé`
        : `${formatCompactNumber(safeProgressCurrentValue)} / ${formatCompactNumber(safeRhythmTarget)} rythme attendu`
      : viewMode === "week"
        ? `${formatCompactNumber(progressNumerator)} / ${formatCompactNumber(safeWindowTarget)} cible de la vue`
        : `${formatCompactNumber(progressNumerator)} / ${formatCompactNumber(safeGlobalObjective)} objectif global`;

  return (
    <View style={styles.simpleOverviewCard}>
      <PeriodTabs value={viewMode} onChange={onChangeViewMode}
        items={[{ id: "day", label: "Jour" }, { id: "week", label: "Semaine" }, { id: "period", label: "Période" }]} />

      <Text style={styles.simpleOverviewEyebrow}>Suivi efficace</Text>
      <View style={styles.simpleOverviewHeader}>
        <View>
          <Text style={styles.simpleOverviewTitle}>
            Progression quotidienne
          </Text>
          <Text
            style={[
              styles.simpleOverviewPercent,
              progressAlert
                ? styles.simpleOverviewPercentAlert
                : styles.simpleOverviewPercentGood,
            ]}
          >
            {Math.round(safeCompletionRatio * 100)} %
          </Text>
          <Text style={styles.simpleOverviewSubtle}>{progressHelper}</Text>
        </View>
        <View style={styles.simpleOverviewTrend}>
          <Text
            style={[
              styles.simpleOverviewTrendValue,
              progressAlert
                ? styles.simpleOverviewTrendValueAlert
                : styles.simpleOverviewTrendValueGood,
            ]}
          >
            {formatCompactNumber(safeCurrentValue)}
          </Text>
          <Text
            style={[
              styles.simpleOverviewTrendLabel,
              progressAlert
                ? styles.simpleOverviewTrendLabelAlert
                : styles.simpleOverviewTrendLabelGood,
            ]}
          >
            {`Rythme : ${formatCompactNumber(safeRhythmTarget)}`}
          </Text>
        </View>
      </View>

      <View style={styles.simpleRangeHeader}>
        <Pressable style={styles.simpleRangeButton} onPress={onPrevious}>
          <Ionicons name="chevron-back" size={18} color={activePalette.text} />
        </Pressable>
        <Text style={styles.simpleRangeTitle}>{viewLabel}</Text>
        <Pressable style={styles.simpleRangeButton} onPress={onNext}>
          <Ionicons name="chevron-forward" size={18} color={activePalette.text} />
        </Pressable>
      </View>

      <View style={styles.simpleOverviewProgressTrack}>
        <View
          style={[
            styles.simpleOverviewProgressFill,
            progressAlert
              ? styles.simpleOverviewProgressFillAlert
              : styles.simpleOverviewProgressFillGood,
            { width: `${Math.max(6, safeCompletionRatio * 100)}%` },
          ]}
        />
      </View>
      <Text style={styles.simpleOverviewRange}>
        Début {formatCompactNumber(safeStartValue)} • Actuel{" "}
        {formatCompactNumber(safeCurrentValue)} • Objectif{" "}
        {formatCompactNumber(safeTargetValue)}
      </Text>

      <View style={styles.simpleChartCard}>
        <View style={styles.simpleChartGrid}>
          {safeChartSeries.map((item) => (
            <View key={item.date} style={styles.simpleChartColumnWrap}>
              <View style={styles.simpleChartColumnTrack}>
                <View
                  style={[
                    styles.simpleChartColumn,
                    item.active
                      ? styles.simpleChartColumnActive
                      : styles.simpleChartColumnMuted,
                    {
                      height: `${Math.max(8, (item.value / safeChartMax) * 100)}%`,
                    },
                  ]}
                />
              </View>
              <Text
                style={[
                  styles.simpleChartLabel,
                  item.active && styles.simpleChartLabelActive,
                ]}
              >
                {item.label}
              </Text>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.simpleMetricGrid}>
        <SimpleMetricCard
          label="Valeur totale"
          value={formatCompactNumber(safeCurrentValue)}
        />
        <SimpleMetricCard
          label={viewMode === "day" ? "Valeur du jour" : "Valeur periode"}
          value={formatCompactNumber(
            viewMode === "day"
              ? safeSelectedDateValue
              : safeSelectedWindowTotal,
          )}
        />
        <SimpleMetricCard
          label="Cible journaliere"
          value={formatCompactNumber(safeDailyTarget)}
        />
        <SimpleMetricCard
          label="Restant / jour"
          value={formatCompactNumber(safePerDayRemaining)}
        />
        <SimpleMetricCard
          label="Restant global"
          value={formatCompactNumber(safeGlobalRemaining)}
        />
        <SimpleMetricCard
          label="Jours restants"
          value={`${safeDaysRemaining}`}
        />
        <SimpleMetricCard
          label="Occurrences restantes"
          value={formatCompactNumber(safeRemainingOccurrences)}
        />
        <SimpleMetricCard
          label="Occurrences prevues"
          value={`${safePlannedOccurrences}`}
        />
        <SimpleMetricCard
          label="Cible occurrence"
          value={formatCompactNumber(safePerOccurrenceTarget)}
        />
        <SimpleMetricCard
          label="Cible vue"
          value={formatCompactNumber(safeViewTarget)}
        />
      </View>
    </View>
  );
}

function ChronocomptaExecutionOverview({
  task,
  executions,
  remainingSeconds,
  running,
  currentIntervalIndex,
  hits,
  stepMinutes,
  onStartPause,
}: {
  task: Task;
  executions: Execution[];
  remainingSeconds: number;
  running: boolean;
  currentIntervalIndex: number;
  hits: number;
  stepMinutes: number;
  onStartPause: () => void;
}) {
  const [chartMode, setChartMode] = useState<ChronocomptaChartMode>("day");
  const chronocomptaExecutions = useMemo(
    () => executions.filter((item) => item.trackingType === "chronocompta"),
    [executions],
  );
  const todayExecutions = useMemo(
    () => chronocomptaExecutions.filter((item) => item.date === todayKey()),
    [chronocomptaExecutions],
  );
  const todaySavedHits = useMemo(
    () =>
      todayExecutions.reduce(
        (total, item) => total + (item.chronocomptaHits ?? item.value ?? 0),
        0,
      ),
    [todayExecutions],
  );
  const currentTotalHits = todaySavedHits + hits;
  const targetIntervals = useMemo(() => {
    if ((task.valueConfig.chronocomptaTargetMode ?? "auto") === "manual") {
      return Math.max(1, Math.round(task.targetValue ?? 0));
    }

    return Math.max(
      1,
      Math.round(
        computeChronocomptaTargetCount(
          task.targetValue ?? 0,
          task.valueConfig.chronocomptaStartHours ?? 0,
          stepMinutes,
        ),
      ),
    );
  }, [stepMinutes, task]);
  const progressPercent =
    targetIntervals > 0
      ? Math.min(100, (currentTotalHits / targetIntervals) * 100)
      : 0;
  const progressDelta = currentTotalHits - targetIntervals;
  const catchupCount = Math.max(0, targetIntervals - currentTotalHits);
  const latestSavedExecution = useMemo(() => {
    if (!todayExecutions.length) return null;
    return todayExecutions.reduce<Execution | null>((best, item) => {
      if (!best) return item;
      const bestCreatedAt = best.createdAt
        ? new Date(best.createdAt).getTime()
        : 0;
      const itemCreatedAt = item.createdAt
        ? new Date(item.createdAt).getTime()
        : 0;
      return itemCreatedAt >= bestCreatedAt ? item : best;
    }, null);
  }, [todayExecutions]);
  const longestChronocomptaExecution = useMemo(
    () =>
      chronocomptaExecutions.reduce<Execution | null>((best, item) => {
        if (!best) return item;
        return (item.durationSeconds ?? 0) > (best.durationSeconds ?? 0)
          ? item
          : best;
      }, null),
    [chronocomptaExecutions],
  );
  const streakStats = useMemo(
    () => buildChronocomptaStreakStats(chronocomptaExecutions),
    [chronocomptaExecutions],
  );
  const chartSeries = useMemo(
    () =>
      buildChronocomptaChartSeries({
        executions: chronocomptaExecutions,
        mode: chartMode,
        referenceDate: todayKey(),
      }),
    [chronocomptaExecutions, chartMode],
  );
  const chartMax = Math.max(
    1,
    targetIntervals,
    ...chartSeries.map((item) => item.value),
  );
  const sessionActionLabel = running
    ? "Pause"
    : currentTotalHits > 0
      ? "Continuer"
      : "Démarrer";
  const progressLabel =
    progressDelta >= 0 ? `+${progressDelta}` : `${progressDelta}`;

  return (
    <View style={styles.chronocomptaDashboard}>
      <View style={styles.chronocomptaHeroCard}>
        <View style={styles.chronocomptaHeroTopRow}>
          <View style={styles.chronocomptaHeroCopy}>
            <View style={styles.chronocomptaHeroBadge}>
              <Ionicons name="calendar-outline" size={14} color={activePalette.primary} />
              <Text style={styles.chronocomptaHeroBadgeText}>Ling</Text>
            </View>
            <Text style={styles.chronocomptaHeroTitle}>{task.title}</Text>
            <Text style={styles.chronocomptaHeroSubtitle}>
              Prier {formatHoursAndMinutes(task.targetValue)} entre le{" "}
              {formatHumanDate(task.startDate)} au{" "}
              {formatHumanDate(task.endDate)}
            </Text>
          </View>

          <View style={styles.chronocomptaHeroTargetPill}>
            <Text style={styles.chronocomptaHeroTargetValue}>
              {formatHoursAndMinutes(task.targetValue)}
            </Text>
            <Text style={styles.chronocomptaHeroTargetLabel}>
              Objectif global
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.chronocomptaSessionCard}>
        <View style={styles.chronocomptaSessionIconWrap}>
          <Ionicons name="calendar-outline" size={18} color={activePalette.primary} />
        </View>
        <View style={styles.chronocomptaSessionCopy}>
          <Text style={styles.chronocomptaSessionTitle}>
            Séance en cours lancée du jour
          </Text>
          <View style={styles.chronocomptaSessionMetaRow}>
            <Text style={styles.chronocomptaSessionCounter}>
              {currentIntervalIndex}
            </Text>
            <Text style={styles.chronocomptaSessionMeta}>
              Dernière session:{" "}
              {latestSavedExecution
                ? latestSavedExecution.createdAt
                  ? formatShortClockTime(latestSavedExecution.createdAt)
                  : formatHumanDate(latestSavedExecution.date)
                : "Aucune"}
            </Text>
          </View>
        </View>
        {/*   <Pressable
          style={styles.chronocomptaSessionButton}
          onPress={onStartPause}
        >
          <Text style={styles.chronocomptaSessionButtonText}>
            {sessionActionLabel}
          </Text>
          <Ionicons name="arrow-forward" size={16} color={activePalette.primary} />
        </Pressable> */}
      </View>

      <View style={styles.chronocomptaProgressCard}>
        <View style={styles.chronocomptaProgressHeaderRow}>
          <Text style={styles.chronocomptaProgressTitle}>Progression</Text>
          <Text style={styles.chronocomptaProgressTargetText}>
            {formatHoursAndMinutes(task.targetValue)}
          </Text>
        </View>
        <View style={styles.chronocomptaProgressValueRow}>
          <Text style={styles.chronocomptaProgressCurrentValue}>
            {formatCompactNumber(currentTotalHits)}/
            {formatCompactNumber(targetIntervals)}
          </Text>
          <Text style={styles.chronocomptaProgressTargetSub}>
            Objectif {formatHoursAndMinutes(task.targetValue)}
          </Text>
        </View>
        <View style={styles.chronocomptaProgressBarTrack}>
          <View
            style={[
              styles.chronocomptaProgressBarFill,
              { width: `${Math.max(8, progressPercent)}%` },
            ]}
          />
          <View
            style={[
              styles.chronocomptaProgressMarker,
              { left: `${Math.min(96, Math.max(4, progressPercent))}%` },
            ]}
          />
        </View>
      </View>

      <View style={styles.chronocomptaMetricGrid}>
        <View
          style={[
            styles.chronocomptaMetricCard,
            styles.chronocomptaMetricCardAccent,
          ]}
        >
          <View style={styles.chronocomptaMetricIconRow}>
            <Ionicons name="trending-up-outline" size={18} color={activePalette.onAccent}/>
            <Text style={styles.chronocomptaMetricValue}>{progressLabel}</Text>
          </View>
          <Text style={styles.chronocomptaMetricLabel}>
            Écart: {progressDelta >= 0 ? "en avance" : "en retard"}
          </Text>
        </View>

        <View style={styles.chronocomptaMetricCard}>
          <View style={styles.chronocomptaMetricIconRow}>
            <Ionicons name="time-outline" size={18} color={activePalette.primary} />
            <Text style={styles.chronocomptaMetricValue}>
              {formatChronocomptaDuration(remainingSeconds)}
            </Text>
          </View>
          <Text style={styles.chronocomptaMetricLabel}>
            Prochaine séance dans :
          </Text>
        </View>

        <View style={styles.chronocomptaMetricCard}>
          <View style={styles.chronocomptaMetricIconRow}>
            <Ionicons name="sync-outline" size={18} color={activePalette.primary} />
            <Text style={styles.chronocomptaMetricValue}>
              {formatCompactNumber(catchupCount)}
            </Text>
          </View>
          <Text style={styles.chronocomptaMetricLabel}>
            Nbre de rattrapages
          </Text>
        </View>

        <View style={styles.chronocomptaMetricCard}>
          <View style={styles.chronocomptaMetricIconRow}>
            <Ionicons name="hourglass-outline" size={18} color={activePalette.gold}/>
            <View style={styles.chronocomptaMetricCopy}>
              <Text style={styles.chronocomptaMetricHeadline}>
                {longestChronocomptaExecution
                  ? `${formatCompactNumber(
                      longestChronocomptaExecution.chronocomptaHits ??
                        longestChronocomptaExecution.value ??
                        0,
                    )} (${formatChronocomptaDuration(
                      longestChronocomptaExecution.durationSeconds ?? 0,
                    )})`
                  : "0 (0s)"}
              </Text>
            </View>
          </View>
          <Text style={styles.chronocomptaMetricLabel}>
            Plus longue session:{" "}
            {longestChronocomptaExecution
              ? formatHumanDate(longestChronocomptaExecution.date)
              : "Aucune"}
          </Text>
        </View>

        <View style={styles.chronocomptaMetricCard}>
          <View style={styles.chronocomptaMetricIconRow}>
            <Ionicons name="calendar-outline" size={18} color={activePalette.primary} />
            <Text style={styles.chronocomptaMetricValue}>
              {formatCompactNumber(streakStats.currentStreakDays)} jours
            </Text>
          </View>
          <Text style={styles.chronocomptaMetricLabel}>Serie actuelle</Text>
        </View>

        <View style={styles.chronocomptaMetricCard}>
          <View style={styles.chronocomptaMetricIconRow}>
            <Ionicons name="trophy-outline" size={18} color={activePalette.info}/>
            <Text style={styles.chronocomptaMetricValue}>
              {formatCompactNumber(streakStats.bestStreakDays)} jours
            </Text>
          </View>
          <Text style={styles.chronocomptaMetricLabel}>
            Serie record: {streakStats.bestRangeLabel}
          </Text>
        </View>
      </View>

      <View style={styles.chronocomptaChartCard}>
        <View style={styles.chronocomptaChartHeaderRow}>
          <Text style={styles.chronocomptaChartTitle}>Jour/Semaine/mois</Text>
          <View style={styles.chronocomptaChartTabs}>
            {(["day", "week", "month"] as ChronocomptaChartMode[]).map(
              (mode) => {
                const isActive = chartMode === mode;
                return (
                  <Pressable
                    key={mode}
                    onPress={() => setChartMode(mode)}
                    style={[
                      styles.chronocomptaChartTab,
                      isActive && styles.chronocomptaChartTabActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.chronocomptaChartTabText,
                        isActive && styles.chronocomptaChartTabTextActive,
                      ]}
                    >
                      {mode === "day"
                        ? "Jour"
                        : mode === "week"
                          ? "Semaine"
                          : "Mois"}
                    </Text>
                  </Pressable>
                );
              },
            )}
          </View>
        </View>

        <View style={styles.chronocomptaChartBars}>
          {chartSeries.map((item) => (
            <View key={item.date} style={styles.chronocomptaChartBarWrap}>
              <Text style={styles.chronocomptaChartBarValue}>
                {formatCompactNumber(item.value)}
              </Text>
              <View style={styles.chronocomptaChartTrack}>
                <View
                  style={[
                    styles.chronocomptaChartFill,
                    {
                      height: `${Math.max(10, (item.value / chartMax) * 100)}%`,
                    },
                  ]}
                />
              </View>
              <Text
                style={[
                  styles.chronocomptaChartLabel,
                  item.active && styles.chronocomptaChartLabelActive,
                ]}
                numberOfLines={2}
              >
                {item.label}
              </Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

function ChronocomptaDashboardOverview({
  task,
  executions,
  historyTotalValue,
  remainingSeconds,
  running,
  currentSessionSeconds,
  clockTick,
  onAddValue,
  onSave,
}: {
  task: Task;
  executions: Execution[];
  historyTotalValue: number;
  remainingSeconds: number;
  running: boolean;
  currentSessionSeconds: number;
  clockTick: number;
  onAddValue: () => void;
  onSave: () => void;
}) {
  const chronocomptaExecutions = useMemo(
    () => executions.filter((item) => item.trackingType === "chronocompta"),
    [executions],
  );
  const todayDateKey = todayKey();
  void historyTotalValue;
  void remainingSeconds;
  void onSave;
  const stepMinutes = Math.max(1, task.valueConfig.chronocomptaMinutes ?? 12);
  const stepSeconds = stepMinutes * 60;
  const durationDays = Math.max(
    1,
    task.valueConfig.durationDays ??
      getDateRangeDurationDays(task.startDate, task.endDate),
  );
  const todayExecutions = useMemo(
    () => chronocomptaExecutions.filter((item) => item.date === todayDateKey),
    [chronocomptaExecutions, todayDateKey],
  );
  const todaySavedHits = todayExecutions.reduce(
    (total, item) => total + (item.chronocomptaHits ?? item.value ?? 0),
    0,
  );
  const liveSessionHits = running
    ? Math.max(0, Math.floor(currentSessionSeconds / stepSeconds))
    : 0;
  const todayHits = todaySavedHits + liveSessionHits;
  const periodHits = historyTotalValue + liveSessionHits;
  const totalTargetHits = Math.max(
    0,
    task.valueConfig.pointageTarget ??
      computeChronocomptaTargetCount(
        task.targetValue ?? 0,
        task.valueConfig.chronocomptaStartHours ?? 0,
        stepMinutes,
      ),
  );
  const dailyTargetValue =
    totalTargetHits > 0 ? totalTargetHits / durationDays : 0;
  const periodProgressPercent =
    totalTargetHits > 0
      ? Math.min(100, (periodHits / totalTargetHits) * 100)
      : 0;
  const todayProgressPercent =
    dailyTargetValue > 0
      ? Math.min(100, (todayHits / dailyTargetValue) * 100)
      : 0;
  const elapsedDay = Math.min(
    durationDays,
    getDateRangeDurationDays(task.startDate, todayDateKey),
  );
  const daysRemaining = Math.max(
    0,
    getRemainingDays(todayDateKey, task.endDate),
  );
  const rhythmTargetHits = Math.max(
    0,
    getElapsedRhythmTarget(task, new Date(clockTick)),
  );
  const rhythmDeltaHits = periodHits - rhythmTargetHits;
  // Le report de la prochaine séance ne peut pas dépasser la fin de la période.
  const nextSessionShiftHours = Math.min(
    getChronocomptaNextSessionShiftHours(rhythmDeltaHits),
    daysRemaining * 24,
  );
  const nextSessionLabel = formatChronocomptaNextSessionCompactLabel(
    task.reminders?.[0],
    new Date(clockTick),
    nextSessionShiftHours,
    stepMinutes,
  );
  const streakStats = useMemo(
    () => buildChronocomptaStreakStats(chronocomptaExecutions),
    [chronocomptaExecutions],
  );
  const longestExecution = useMemo(
    () =>
      chronocomptaExecutions.reduce<Execution | null>((best, item) => {
        if (!best) return item;
        return (item.durationSeconds ?? 0) > (best.durationSeconds ?? 0)
          ? item
          : best;
      }, null),
    [chronocomptaExecutions],
  );
  const chartSeries = useMemo(
    () =>
      buildChronocomptaPeriodCountChartSeries({
        executions: chronocomptaExecutions,
        liveSessionHits,
        startDate: task.startDate || todayDateKey,
        endDate: task.endDate || todayDateKey,
        referenceDate: todayDateKey,
      }),
    [
      chronocomptaExecutions,
      liveSessionHits,
      task.endDate,
      task.startDate,
      todayDateKey,
    ],
  );
  const chartMax = Math.max(
    1,
    dailyTargetValue,
    ...chartSeries.map((item) => item.value),
  );
  const chartModeLabel = "Période";
  const chartPeriodLabel = `Du ${formatChronocomptaChartLabel(
    task.startDate || todayDateKey,
  )} au ${formatChronocomptaChartLabel(task.endDate || todayDateKey)}`;
  const router = useRouter();
  const [scope, setScope] = useState<ChronocomptaScope>("today");
  const scopeInfo = CHRONOCOMPTA_SCOPES.find((item) => item.id === scope) ?? CHRONOCOMPTA_SCOPES[0];
  const scopeRange = chronocomptaScopeRange(scope, todayDateKey, task.startDate, task.endDate);
  const scopeIncludesToday = scopeRange.from <= todayDateKey && todayDateKey <= scopeRange.to;
  const scopeHits =
    scope === "today"
      ? todayHits
      : scope === "period"
        ? periodHits
        : chronocomptaExecutions
            .filter((item) => item.date >= scopeRange.from && item.date <= scopeRange.to)
            .reduce((total, item) => total + (item.chronocomptaHits ?? item.value ?? 0), 0) +
          (scopeIncludesToday ? liveSessionHits : 0);
  const scopeTarget =
    scope === "today"
      ? dailyTargetValue
      : scope === "period"
        ? totalTargetHits
        : dailyTargetValue * scopeRange.days;
  const scopePercent = scopeTarget > 0 ? Math.min(100, (scopeHits / scopeTarget) * 100) : 0;
  const noTarget = totalTargetHits <= 0;
  // Rythme : « jour » et « période » gardent le calcul historique (cumul / attendu depuis le début) ;
  // « semaine » et « mois » comparent le réalisé du filtre à l'attendu du même intervalle.
  const scopeExpectedHits = (() => {
    if (scope === "today" || scope === "period") return rhythmTargetHits;
    const now = new Date(clockTick);
    const endOfRange = dateKeyToDate(scopeRange.to);
    endOfRange.setHours(23, 59, 59, 999);
    const upTo = new Date(Math.min(now.getTime(), endOfRange.getTime()));
    const before = dateKeyToDate(scopeRange.from);
    return Math.max(0, getElapsedRhythmTarget(task, upTo) - getElapsedRhythmTarget(task, before));
  })();
  const tileHits = scope === "today" || scope === "period" ? periodHits : scopeHits;
  const tileDelta = tileHits - scopeExpectedHits;
  const rhythmStatusLabel = tileDelta < 0 ? "En retard" : tileDelta > 0 ? "En avance" : "À jour";
  const rhythmStatusTone = tileDelta < 0 ? "late" : "good";
  const chartMetricRows = [
    {
      key: "rhythm",
      label: "Rythme",
      icon: "pulse-outline" as const,
      iconColor: activePalette.primary,
      iconBackground: "rgba(54, 209, 109, 0.14)",
      content: (
        <View style={styles.chronocomptaMetricRatioStack}>
          <View style={styles.chronocomptaMetricRatioLine}>
            <Text
              style={styles.chronocomptaMetricRatioPrimary}
              adjustsFontSizeToFit
              minimumFontScale={0.6}
              numberOfLines={1}
            >
              {formatChronocomptaDashboardNumber(tileHits, 0)}
            </Text>
            <Text style={styles.chronocomptaMetricRatioSeparator}>/</Text>
            <Text
              style={styles.chronocomptaMetricRatioSecondary}
              adjustsFontSizeToFit
              minimumFontScale={0.7}
              numberOfLines={1}
            >
              {formatChronocomptaDashboardNumber(scopeExpectedHits, 1)}
            </Text>
          </View>
          <Text
            style={styles.chronocomptaMetricObjective}
            adjustsFontSizeToFit
            minimumFontScale={0.75}
            numberOfLines={1}
          >
            {`Attendu : ${formatChronocomptaDashboardNumber(
              scopeExpectedHits,
              1,
            )}`}
          </Text>
        </View>
      ),
    },
    {
      key: "status",
      label: "Statut",
      icon: "speedometer-outline" as const,
      iconColor: tileDelta < 0 ? activePalette.danger : activePalette.primary,
      iconBackground:
        tileDelta < 0
          ? "rgba(255, 94, 87, 0.14)"
          : "rgba(54, 209, 109, 0.14)",
      content: null,
    },
  ] as const;
  // Rattrapages : nombre de passages « en retard », selon le réglage Rattrapage de la Ling
  // (cumul : l'avance compense le retard ; sinon chaque jour compte seul).
  const pace = useMemo(() => {
    const doneByDay = new Map<string, number>();
    chronocomptaExecutions.forEach((item) => {
      doneByDay.set(item.date, (doneByDay.get(item.date) ?? 0) + (item.chronocomptaHits ?? item.value ?? 0));
    });
    return computePace({
      expectedAt: (date) => getElapsedRhythmTarget(task, date),
      doneByDay,
      startKey: task.startDate || todayDateKey,
      now: new Date(clockTick),
      carry: task.rhythmCarry ?? true,
    });
  }, [chronocomptaExecutions, task, clockTick, todayDateKey]);
  const quickRows = [
    {
      key: "next",
      label: "Prochaine séance",
      value: nextSessionLabel,
      icon: "calendar-outline" as const,
      iconColor: activePalette.primary,
      iconBackground: "rgba(54, 209, 109, 0.12)",
      chevron: true,
      pressable: true,
    },
    {
      key: "streak",
      label: "Nombre de rattrapages",
      value:
        pace.lateCount === 0
          ? "Aucun"
          : `${formatChronocomptaDashboardNumber(pace.lateCount, 0)} fois`,
      icon: "repeat-outline" as const,
      iconColor: activePalette.gold,
      iconBackground: "rgba(227, 182, 77, 0.12)",
      chevron: false,
      pressable: false,
    },
    {
      key: "converted",
      label: "Temps converti",
      value: formatChronocomptaSessionDuration(periodHits * stepSeconds),
      icon: "time-outline" as const,
      iconColor: activePalette.info,
      iconBackground: "rgba(78, 161, 255, 0.12)",
      chevron: false,
      pressable: false,
    },
    {
      key: "longest",
      label: "Séance la plus longue",
      value: longestExecution
        ? formatChronocomptaSessionDuration(
            longestExecution.durationSeconds ?? 0,
          )
        : "0s",
      icon: "hourglass-outline" as const,
      iconColor: activePalette.info,
      iconBackground: "rgba(78, 161, 255, 0.12)",
      chevron: true,
      pressable: true,
    },
  ] as const;

  return (
    <View style={styles.chronocomptaDashboard}>
      <View style={styles.chronocomptaScopePill}>
        {CHRONOCOMPTA_SCOPES.map((item, index) => (
          <Fragment key={item.id}>
            {index > 0 ? <Text style={styles.chronocomptaScopeDivider}>/</Text> : null}
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: scope === item.id }}
              onPress={() => setScope(item.id)}
              style={[
                styles.chronocomptaScopeChip,
                scope === item.id && styles.chronocomptaScopeChipActive,
              ]}
            >
              <Text
                style={[
                  styles.chronocomptaScopeText,
                  scope === item.id && styles.chronocomptaScopeTextActive,
                ]}
              >
                {item.label}
              </Text>
            </Pressable>
          </Fragment>
        ))}
      </View>

      <View style={styles.chronocomptaHeroCard}>
        <View style={styles.chronocomptaHeroHeader}>
          <Text style={styles.chronocomptaHeroTitle}>{scopeInfo.title}</Text>
          <View style={styles.chronocomptaHeroMeta}>
            <View style={styles.chronocomptaDayBadge}>
              <Text style={styles.chronocomptaDayBadgeText}>
                {formatChronocomptaOrdinalLabel(elapsedDay)}
              </Text>
            </View>
            <Text style={styles.chronocomptaRemainingText}>
              {`Jours restants : ${formatCompactNumber(daysRemaining)}`}
            </Text>
          </View>
        </View>

        <View style={styles.chronocomptaHeroBody}>
          <ChronocomptaProgressRing
            value={scopeHits}
            percent={scopePercent}
            label={scopeInfo.done}
          />

          <View style={styles.chronocomptaHeroAside}>
            <Text style={styles.chronocomptaHeroPercent}>
              {noTarget ? "—" : scopeHits >= scopeTarget ? "Atteint" : `Encore ${formatCompactNumber(Math.ceil(scopeTarget - scopeHits))}`}
            </Text>
            {noTarget ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Définir l'objectif"
                onPress={() => router.push(settingsRoute(task) as never)}
              >
                <Text style={[styles.chronocomptaHeroObjective, { color: activePalette.primary, textDecorationLine: "underline" }]}>
                  Définir l&apos;objectif ›
                </Text>
              </Pressable>
            ) : (
              <Text style={styles.chronocomptaHeroObjective}>
                {`${scopeInfo.objective} : ${formatChronocomptaDailyTarget(scopeTarget)}`}
              </Text>
            )}
            <Text style={styles.chronocomptaHeroTotal}>
              {`Total : ${periodHits} / ${formatChronocomptaDashboardNumber(
                totalTargetHits,
                0,
              )}`}
            </Text>
            <View style={styles.chronocomptaHeroTrack}>
              <View
                style={[
                  styles.chronocomptaHeroFill,
                  {
                    width: `${Math.max(
                      0,
                      Math.min(scopePercent, 100),
                    )}%`,
                  },
                ]}
              />
            </View>
          </View>
        </View>
      </View>

      <View style={styles.chronocomptaStatsRow}>
        {chartMetricRows.map((item) => (
          <View
            key={item.key}
            style={[
              styles.chronocomptaMetricCard,
              styles.chronocomptaMetricTopCard,
            ]}
          >
            <View style={styles.chronocomptaMetricHeader}>
              <View
                style={[
                  styles.chronocomptaMetricIconBubble,
                  styles.chronocomptaMetricTopIconBubble,
                  { backgroundColor: item.iconBackground },
                ]}
              >
                <Ionicons name={item.icon} size={18} color={item.iconColor} />
              </View>
              <View style={styles.chronocomptaMetricCopy}>
                {item.key === "status" ? (
                  <View style={styles.chronocomptaMetricStatusBlock}>
                    <View style={styles.chronocomptaMetricStatusHeadRow}>
                      <Text
                        style={styles.chronocomptaMetricTopLabel}
                        numberOfLines={1}
                      >
                        {item.label}
                      </Text>
                      <Text
                        style={[
                          styles.chronocomptaMetricStatusDelta,
                          rhythmStatusTone === "late"
                            ? styles.chronocomptaMetricStatusDeltaLate
                            : styles.chronocomptaMetricStatusDeltaGood,
                        ]}
                        adjustsFontSizeToFit
                        minimumFontScale={0.7}
                        numberOfLines={1}
                      >
                        (
                        {formatSignedChronocomptaDashboardNumber(
                          tileDelta,
                          2,
                        )}
                        )
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.chronocomptaMetricStatusValue,
                        rhythmStatusTone === "late"
                          ? styles.chronocomptaMetricStatusValueLate
                          : styles.chronocomptaMetricStatusValueGood,
                      ]}
                      adjustsFontSizeToFit
                      minimumFontScale={0.45}
                      numberOfLines={2}
                    >
                      {rhythmStatusLabel}
                    </Text>
                  </View>
                ) : (
                  <>
                    <Text
                      style={styles.chronocomptaMetricTopLabel}
                      numberOfLines={1}
                    >
                      {item.label}
                    </Text>
                    {item.content}
                  </>
                )}
              </View>
            </View>
          </View>
        ))}
      </View>

      <View style={styles.chronocomptaChartCard}>
        <View style={styles.chronocomptaChartHeader}>
          <View style={styles.chronocomptaChartHeaderCopy}>
            <Text style={styles.chronocomptaChartTitle}>Journalisation</Text>
            <Text style={styles.chronocomptaChartSubtitle}>
              {chartPeriodLabel} · Points exécutés
            </Text>
          </View>

          <View style={styles.chronocomptaChartModePill}>
            <Text style={styles.chronocomptaChartModeText}>
              {chartModeLabel}
            </Text>
            <Ionicons name="chevron-down" size={14} color={activePalette.textSecondary}/>
          </View>
        </View>

        <ChronocomptaLineChart
          series={chartSeries}
          maxValue={chartMax}
          targetValue={dailyTargetValue}
        />
      </View>

      <View style={styles.chronocomptaQuickList}>
        {quickRows.map((item) => {
          const rowContent = (
            <>
              <View
                style={[
                  styles.chronocomptaQuickIcon,
                  { backgroundColor: item.iconBackground },
                ]}
              >
                <Ionicons name={item.icon} size={16} color={item.iconColor} />
              </View>
              <View style={styles.chronocomptaQuickCopy}>
                <Text style={styles.chronocomptaQuickTitle}>{item.label}</Text>
              </View>
              <Text style={styles.chronocomptaQuickValue}>{item.value}</Text>
              {item.chevron ? (
                <Ionicons name="chevron-forward" size={18} color={activePalette.textSecondary}/>
              ) : null}
            </>
          );

          if (item.pressable) {
            return (
              <Pressable
                key={item.key}
                style={styles.chronocomptaQuickRow}
                onPress={onAddValue}
              >
                {rowContent}
              </Pressable>
            );
          }

          return (
            <View key={item.key} style={styles.chronocomptaQuickRow}>
              {rowContent}
            </View>
          );
        })}
      </View>
    </View>
  );
}

function ExecutionBudgetDashboardOverview({
  task,
  executions,
  totalValue,
  targetValue,
  pointageSummary,
  pointageTotals,
  trackingType,
  clockTick,
  onAddValue,
  onOpenExecution,
  onOpenHistory,
}: {
  task: Task;
  executions: Execution[];
  totalValue: number;
  targetValue: number;
  pointageSummary: {
    totalPoints: number;
    realizedPoints: number;
    partialCount: number;
    completeCount: number;
    completionPercent: number;
    remainingValue: number;
    overrunValue: number;
    realizedValue: number;
    totalValue: number;
  } | null;
  pointageTotals: { total: number; realized: number };
  trackingType: Task["trackingType"];
  clockTick: number;
  onAddValue: () => void;
  onOpenExecution?: (execution: Execution) => void;
  onOpenHistory?: () => void;
}) {
  const dashboardExecutions = useMemo(
    () => executions.filter((item) => item.trackingType === trackingType),
    [executions, trackingType],
  );
  const todayDateKey = dateToKey(new Date(clockTick));
  const isListCalculated = trackingType === "list_calculated";
  const todayExecutions = useMemo(
    () => dashboardExecutions.filter((item) => item.date === todayDateKey),
    [dashboardExecutions, todayDateKey],
  );
  const isPointage = trackingType === "pointage_calculation";
  const currentValue = isPointage
    ? (pointageSummary?.realizedValue ?? pointageTotals.realized)
    : isListCalculated
      ? dashboardExecutions.reduce(
          (total, execution) =>
            total + getListCalculatedExecutionTotal(execution),
          0,
        )
      : totalValue;
  const budgetValue = Math.max(
    isPointage
      ? (pointageSummary?.totalValue ?? pointageTotals.total)
      : targetValue,
    0,
  );
  const remainingValue = isPointage
    ? (pointageSummary?.remainingValue ??
      Math.max(budgetValue - currentValue, 0))
    : Math.max(budgetValue - currentValue, 0);
  const completionPercent =
    budgetValue > 0 ? Math.min((currentValue / budgetValue) * 100, 100) : 0;
  const durationDays = Math.max(
    1,
    task.valueConfig.durationDays ??
      getDateRangeDurationDays(task.startDate, task.endDate),
  );
  const elapsedDays = Math.max(
    1,
    getDateRangeDurationDays(task.startDate, todayDateKey),
  );
  const dailyTarget = budgetValue > 0 ? budgetValue / durationDays : 0;
  const realizedPerDay = currentValue / elapsedDays;
  const rhythmDelta = realizedPerDay - dailyTarget;
  const chartSeries = useMemo(() => {
    const startDate = addDays(todayDateKey, -6);
    const totalsByDate = dashboardExecutions.reduce<Record<string, number>>(
      (accumulator, execution) => {
        accumulator[execution.date] =
          (accumulator[execution.date] ?? 0) +
          (isListCalculated
            ? getListCalculatedExecutionTotal(execution)
            : getExecutionEffectiveValue(execution));
        return accumulator;
      },
      {},
    );

    return Array.from({ length: 7 }, (_, index) => {
      const date = addDays(startDate, index);
      return {
        active: date === todayDateKey,
        date,
        label: formatDashboardShortDateLabel(date),
        value: totalsByDate[date] ?? 0,
        reached: date <= todayDateKey,
      };
    });
  }, [dashboardExecutions, isListCalculated, todayDateKey]);
  const chartMax = Math.max(
    1,
    dailyTarget,
    ...chartSeries.map((item) => item.value),
  );
  const isSingleListCalculated =
    isListCalculated && (task.valueConfig.listType ?? "single") === "single";
  const latestExecutions = useMemo(
    () =>
      [...dashboardExecutions]
        .sort((left, right) => {
          const leftTime = new Date(
            left.createdAt || `${left.date}T00:00:00`,
          ).getTime();
          const rightTime = new Date(
            right.createdAt || `${right.date}T00:00:00`,
          ).getTime();
          return rightTime - leftTime;
        })
        .slice(0, 5),
    [dashboardExecutions],
  );
  const latestListCalculatedExecution = useMemo(
    () => (isSingleListCalculated ? (latestExecutions[0] ?? null) : null),
    [isSingleListCalculated, latestExecutions],
  );
  const latestListCalculatedItems = useMemo(
    () =>
      buildListCalculatedCashierItemsFromExecution(
        latestListCalculatedExecution,
      ),
    [latestListCalculatedExecution],
  );
  const latestMaxValue = Math.max(
    1,
    ...latestExecutions.map((item) =>
      isListCalculated
        ? getListCalculatedExecutionTotal(item)
        : getExecutionEffectiveValue(item),
    ),
  );
  const chartPeriodLabel = "7 derniers jours";
  const todayValue = todayExecutions.reduce(
    (total, execution) =>
      total +
      (isListCalculated
        ? getListCalculatedExecutionTotal(execution)
        : getExecutionEffectiveValue(execution)),
    0,
  );
  const dashboardBadgeCount = Math.min(
    9,
    Math.max(dashboardExecutions.length, 0),
  );
  const heroActionLabel = "Nouvelle dépense";

  return (
    <View style={styles.valueDashboard}>
      <Pressable
        accessibilityLabel="Changer la date"
        onPress={onOpenHistory}
        style={styles.valueDashboardDatePill}
      >
        <Ionicons name="calendar-outline" size={14} color={activePalette.text} />
        <Text style={styles.valueDashboardDatePillText}>
          {formatDashboardDateLabel(todayDateKey)}
        </Text>
        <Ionicons name="chevron-down" size={14} color={activePalette.textSecondary} />
      </Pressable>

      <View style={styles.valueDashboardHeroCard}>
        <View style={styles.valueDashboardHeroTopRow}>
          <View style={styles.valueDashboardHeroCopy}>
            <View style={styles.valueDashboardHeroBadge}>
              <Ionicons name="wallet-outline" size={18} color="White" />
            </View>
            <Text style={styles.valueDashboardHeroLabel}>SOLDE RESTANT</Text>
            <View style={styles.valueDashboardHeroAmountRow}>
              <Text
                style={styles.valueDashboardHeroAmount}
                adjustsFontSizeToFit
                minimumFontScale={0.72}
                numberOfLines={1}
              >
                {formatDashboardMoney(remainingValue)}
              </Text>
            </View>
            <View style={styles.valueDashboardHeroTrack}>
              <View
                style={[
                  styles.valueDashboardHeroFill,
                  {
                    width: `${Math.max(8, Math.min(completionPercent, 100))}%`,
                  },
                ]}
              />
            </View>
          </View>

          <ValueDashboardProgressRing
            percent={completionPercent}
            label="du budget"
          />
        </View>
      </View>

      <View style={styles.valueDashboardMetricsCard}>
        <View style={styles.valueDashboardMetricItem}>
          <Text
            style={[
              styles.valueDashboardMetricLabel,
              styles.valueDashboardMetricLabelAccent,
            ]}
          >
            TOTAL JOUR
          </Text>
          <Text style={styles.valueDashboardMetricValue}>
            {formatDashboardMoney(todayValue)}{" "}
          </Text>
        </View>
        <View style={styles.valueDashboardMetricDivider} />
        <View style={styles.valueDashboardMetricItem}>
          <Text style={styles.valueDashboardMetricLabel}>TOTAL DÉPENSÉ</Text>
          <Text style={styles.valueDashboardMetricValue}>
            {formatDashboardMoney(currentValue)}{" "}
          </Text>
        </View>
        <View style={styles.valueDashboardMetricDivider} />
        <View style={styles.valueDashboardMetricItem}>
          <Text style={styles.valueDashboardMetricLabel}>BUDGET PRÉVU</Text>
          <Text style={styles.valueDashboardMetricValue}>
            {formatDashboardMoney(budgetValue)}{" "}
          </Text>
        </View>
      </View>

      <View style={styles.valueDashboardRhythmStrip}>
        <Text style={styles.valueDashboardRhythmStripText}>
          {`Rythme : ${formatDashboardMoney(dailyTarget)} `}
        </Text>
        <Text
          style={[
            styles.valueDashboardRhythmStripText,
            currentValue - dailyTarget >= 0
              ? styles.valueDashboardRhythmStripTextGood
              : styles.valueDashboardRhythmStripTextLate,
          ]}
        >
          {`Ecart : ${formatSignedDashboardMoney(currentValue - dailyTarget)}`}
        </Text>
      </View>

      <View style={styles.valueDashboardChartCard}>
        <View style={styles.valueDashboardChartHeader}>
          <View style={styles.valueDashboardChartHeaderCopy}>
            <Text style={styles.valueDashboardChartTitle}>
              DÉPENSES JOURNALIÈRES
            </Text>
          </View>
          <View style={styles.valueDashboardChartModePill}>
            <Text style={styles.valueDashboardChartModeText}>
              {chartPeriodLabel}
            </Text>
            <Ionicons name="chevron-down" size={14} color={activePalette.textSecondary}/>
          </View>
        </View>

        <BudgetDashboardLineChart
          series={chartSeries}
          maxValue={chartMax}
          lineColor={activePalette.primary}
          fillColor={activePalette.primaryContainer}
          valueFormatter={formatDashboardCompactMoney}
          labelFormatter={formatDashboardShortDateLabel}
        />
      </View>

      <View style={styles.valueDashboardListCard}>
        <View style={styles.valueDashboardListHeader}>
          <View>
            <Text style={styles.valueDashboardListTitle}>
              {isSingleListCalculated ? "Dernières liste" : "Dernières listes"}
            </Text>
          </View>
          <Text style={styles.valueDashboardListHeaderTotal}>
            {`Total dépensé : ${formatDashboardMoney(currentValue)}`}
          </Text>
        </View>

        <View style={styles.valueDashboardListRows}>
          {isSingleListCalculated ? (
            latestListCalculatedItems.length > 0 ? (
              <View style={styles.valueDashboardSingleListRows}>
                {latestListCalculatedItems.map((item) => (
                  <Pressable
                    key={item.id}
                    style={styles.valueDashboardSingleListRow}
                    onPress={() => {
                      if (latestListCalculatedExecution && onOpenExecution) {
                        onOpenExecution(latestListCalculatedExecution);
                      }
                    }}
                  >
                    <Text
                      style={styles.valueDashboardSingleListRowLabel}
                      numberOfLines={1}
                    >
                      {`${formatCashierAmount(item.quantity)} ${formatCashierProductLabel(item.product)}`}
                    </Text>
                    <Text style={styles.valueDashboardSingleListRowValue}>
                      {formatCashierAmount(item.total, item.currency)}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : (
              <Text style={styles.valueDashboardEmptyText}>
                Aucune liste enregistrée pour le moment.
              </Text>
            )
          ) : latestExecutions.length > 0 ? (
            latestExecutions.map((execution, index) => {
              const rowValue = isListCalculated
                ? getListCalculatedExecutionTotal(execution)
                : getExecutionEffectiveValue(execution);
              const progressPercent =
                latestMaxValue > 0 ? (rowValue / latestMaxValue) * 100 : 0;
              const theme = getDashboardExecutionTheme(execution, index);
              const statusMeta = isListCalculated
                ? getListCalculatedExecutionStatusMeta(execution)
                : {
                    label: getDashboardExecutionStatusLabel(execution.status),
                    color:
                      execution.status === "done"
                        ? activePalette.primary
                        : execution.status === "pending"
                          ? activePalette.primary
                          : activePalette.gold,
                  };
              return (
                <Pressable
                  key={execution.id}
                  style={styles.valueDashboardListRow}
                  onPress={() => {
                    if (onOpenExecution) {
                      onOpenExecution(execution);
                      return;
                    }
                    onOpenHistory?.();
                  }}
                >
                  <View style={styles.valueDashboardListRowLead}>
                    <View
                      style={[
                        styles.valueDashboardListIconBubble,
                        { backgroundColor: `${theme.accent}18` },
                      ]}
                    >
                      <Ionicons
                        name={theme.icon}
                        size={18}
                        color={theme.accent}
                      />
                    </View>

                    <View style={styles.valueDashboardListCopy}>
                      <Text
                        style={styles.valueDashboardListRowTitle}
                        numberOfLines={1}
                      >
                        {getDashboardExecutionLabel(execution, index)}
                      </Text>
                      <View style={styles.valueDashboardListStatusRow}>
                        <View
                          style={[
                            styles.valueDashboardListStatusChip,
                            {
                              backgroundColor: `${statusMeta.color}18`,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.valueDashboardListStatusText,
                              { color: statusMeta.color },
                            ]}
                          >
                            {statusMeta.label}
                          </Text>
                        </View>
                      </View>
                      <View style={styles.valueDashboardListTrack}>
                        <View
                          style={[
                            styles.valueDashboardListTrackFill,
                            {
                              width: `${Math.max(8, Math.min(progressPercent, 100))}%`,
                              backgroundColor: theme.accent,
                            },
                          ]}
                        />
                      </View>
                    </View>
                  </View>

                  <View style={styles.valueDashboardListRowMeta}>
                    <Text style={styles.valueDashboardListRowValue}>
                      {formatDashboardMoney(rowValue)}
                    </Text>
                    <Ionicons
                      name="chevron-forward"
                      size={18}
                      color={activePalette.textSecondary}/>
                  </View>
                </Pressable>
              );
            })
          ) : (
            <Text style={styles.valueDashboardEmptyText}>
              Aucune liste enregistrée pour le moment.
            </Text>
          )}
        </View>

        {isSingleListCalculated ? null : (
          <View style={styles.valueDashboardLegendRow}>
            <View style={styles.valueDashboardLegendItem}>
              <View
                style={[
                  styles.valueDashboardLegendDotPending,
                  { backgroundColor: activePalette.primary },
                ]}
              />
              <Text style={styles.valueDashboardLegendText}>EN COURS</Text>
            </View>
            <View style={styles.valueDashboardLegendItem}>
              <View
                style={[
                  styles.valueDashboardLegendDotDone,
                  { backgroundColor: activePalette.primary },
                ]}
              />
              <Text style={styles.valueDashboardLegendText}>TERMINÉ</Text>
            </View>
            <Text style={styles.valueDashboardLegendUpdate}>
              {`Mise à jour : ${formatHumanDate(todayDateKey)}`}
            </Text>
          </View>
        )}
      </View>
    </View>
  );
}

function ValueDashboardProgressRing({
  percent,
  label,
}: {
  percent: number;
  label: string;
}) {
  const size = 108;
  const strokeWidth = 9;
  const radius = (size - strokeWidth) / 2;
  const center = size / 2;
  const safePercent = Math.max(0, Math.min(100, percent));
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - safePercent / 100);

  return (
    <View style={styles.valueDashboardRingWrap}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={activePalette.border}strokeWidth={strokeWidth}
        />
        <Circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={activePalette.primary}
          strokeLinecap="round"
          strokeWidth={strokeWidth}
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={dashOffset}
          transform={`rotate(-90 ${center} ${center})`}
        />
      </Svg>
      <View style={styles.valueDashboardRingInner}>
        <Text style={styles.valueDashboardRingPercent}>
          {`${Math.round(safePercent)}%`}
        </Text>
        <Text style={styles.valueDashboardRingLabel}>{label}</Text>
      </View>
    </View>
  );
}

function BudgetDashboardLineChart({
  series: allPoints,
  maxValue,
  lineColor,
  fillColor,
  valueFormatter,
  labelFormatter,
}: {
  series: {
    date: string;
    label: string;
    value: number;
    active?: boolean;
    reached?: boolean;
  }[];
  maxValue: number;
  lineColor: string;
  fillColor: string;
  valueFormatter: (value: number) => string;
  labelFormatter: (dateKey: string) => string;
}) {
  const [chartWidth, setChartWidth] = useState(280);
  const [chartPage, setChartPage] = useState<number>();
  const pageSize = 4;
  const chartPages = Math.max(1, Math.ceil(allPoints.length / pageSize));
  const currentPage = Math.min(chartPage ?? chartPages - 1, chartPages - 1);
  const series = allPoints.slice(currentPage * pageSize, (currentPage + 1) * pageSize);
  const leftGutter = 34;
  const rightGutter = 10;
  const topPadding = 18;
  const bottomPadding = 28;
  const viewHeight = 164;
  const viewWidth = chartWidth;
  const chartHeight = viewHeight - topPadding - bottomPadding;
  const axisCeiling = getBudgetChartCeiling(maxValue);
  const stepX =
    series.length > 1
      ? (viewWidth - leftGutter - rightGutter) / Math.max(1, series.length - 1)
      : 0;
  const points = series.map((item, index) => {
    const normalizedValue = axisCeiling > 0 ? item.value / axisCeiling : 0;
    return {
      ...item,
      x: leftGutter + stepX * index,
      y: topPadding + (1 - normalizedValue) * chartHeight,
    };
  });
  const reachedPoints = points.filter((point) => point.reached !== false);
  const path = buildChronocomptaLinePath(reachedPoints);
  const areaPath =
    reachedPoints.length > 1
      ? `${path} L ${reachedPoints[reachedPoints.length - 1].x} ${
          viewHeight - bottomPadding
        } L ${reachedPoints[0].x} ${viewHeight - bottomPadding} Z`
      : "";
  const tickValues = Array.from(
    { length: 5 },
    (_, index) => (axisCeiling / 4) * index,
  );

  return (
    <View>
      <View style={styles.valueDashboardChartPlot} onLayout={(event) => setChartWidth(Math.max(1, event.nativeEvent.layout.width))}>
        <View style={StyleSheet.absoluteFillObject}>
        <View style={{ width: viewWidth, height: viewHeight }}>
          <Svg
            pointerEvents="none"
            style={StyleSheet.absoluteFillObject}
            viewBox={`0 0 ${viewWidth} ${viewHeight}`}
          >
            {tickValues.map((tickValue, index) => {
              const tickY =
                topPadding + chartHeight - (chartHeight * index) / 4;
              return (
                <SvgText
                  key={`axis-${tickValue}`}
                  fill={activePalette.textMuted}fontSize={9}
                  fontWeight="700"
                  textAnchor="start"
                  x={0}
                  y={tickY + 3}
                >
                  {index === 0 ? "0" : valueFormatter(tickValue)}
                </SvgText>
              );
            })}

            {tickValues.map((tickValue, index) => {
              const tickY =
                topPadding + chartHeight - (chartHeight * index) / 4;
              return (
                <Path
                  key={`grid-${tickValue}`}
                  d={`M ${leftGutter} ${tickY} H ${viewWidth - rightGutter}`}
                  fill="none"
                  stroke="rgba(148, 163, 184, 0.18)"
                  strokeDasharray="4 5"
                  strokeWidth={1}
                />
              );
            })}

            {areaPath ? <Path d={areaPath} fill={fillColor} /> : null}
            <Path
              d={path}
              fill="none"
              stroke={lineColor}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2.2}
            />

            {reachedPoints.map((point) => (
              <Circle
                key={`${point.date}-point`}
                cx={point.x}
                cy={point.y}
                r={point.active ? 4.8 : 4}
                fill={point.active ? activePalette.text : lineColor}
                stroke={point.active ? lineColor : activePalette.border}
                strokeWidth={2}
              />
            ))}

            {points.map((point) => (
              <SvgText
                key={`${point.date}-value`}
                fill={point.reached === false ? "transparent" : activePalette.text}
                fontSize={10}
                fontWeight="700"
                textAnchor="middle"
                x={point.x}
                y={Math.max(12, point.y - 10)}
              >
                {point.reached === false ? "" : valueFormatter(point.value)}
              </SvgText>
            ))}
          </Svg>

          <View style={styles.valueDashboardChartColumns}>
            {series.map((item, index) => (
              <View key={item.date} style={styles.valueDashboardChartColumn}>
                <View style={styles.valueDashboardChartSpacer} />
                <Text
                  style={[
                    styles.valueDashboardChartLabel,
                    item.active && styles.valueDashboardChartLabelActive,
                  ]}
                >
                  {labelFormatter(item.date)}
                </Text>
              </View>
            ))}
          </View>
        </View>
        </View>
      </View>
      <FocusPager current={currentPage} pages={chartPages} label="Pages de la courbe" onPage={setChartPage} />

    </View>
  );
}

function ChronocomptaProgressRing({
  value,
  percent,
  label = "Réalisé ce jour",
}: {
  value: number;
  percent: number;
  label?: string;
}) {
  const size = 146;
  const strokeWidth = 11;
  const radius = (size - strokeWidth) / 2;
  const center = size / 2;
  const safePercent = Math.max(0, Math.min(100, percent));
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - safePercent / 100);

  return (
    <View style={styles.chronocomptaRingWrap}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={activePalette.border}strokeWidth={strokeWidth}
        />
        <Circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={activePalette.primary}
          strokeLinecap="round"
          strokeWidth={strokeWidth}
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={dashOffset}
          transform={`rotate(-90 ${center} ${center})`}
        />
      </Svg>
      <View style={styles.chronocomptaRingInner}>
        <Text style={styles.chronocomptaRingValue}>
          {formatChronocomptaDashboardNumber(value, 2)}
        </Text>
        <Text style={styles.chronocomptaRingLabel}>{label}</Text>
      </View>
    </View>
  );
}

function ChronocomptaLineChart({
  series: allPoints,
  maxValue,
  targetValue,
  lineColor = activePalette.primary,
  fillColor = "rgba(68, 218, 111, 0.16)",
  showArea = false,
  valueFormatter = formatChronocomptaDashboardChartNumber,
  labelFormatter = formatChronocomptaChartLabel,
}: {
  series: {
    date: string;
    label: string;
    value: number;
    active?: boolean;
    reached?: boolean;
  }[];
  maxValue: number;
  targetValue?: number;
  lineColor?: string;
  fillColor?: string;
  showArea?: boolean;
  valueFormatter?: (value: number) => string;
  labelFormatter?: (dateKey: string) => string;
}) {
  const [chartWidth, setChartWidth] = useState(280);
  const [chartPage, setChartPage] = useState<number>();
  const pageSize = 4;
  const chartPages = Math.max(1, Math.ceil(allPoints.length / pageSize));
  const currentPage = Math.min(chartPage ?? chartPages - 1, chartPages - 1);
  const series = allPoints.slice(currentPage * pageSize, (currentPage + 1) * pageSize);
  const viewHeight = 112;
  const paddingX = 14;
  const paddingTop = 16;
  const paddingBottom = 26;
  const viewWidth = chartWidth;
  const chartHeight = viewHeight - paddingTop - paddingBottom;
  const stepX =
    series.length > 1
      ? (viewWidth - paddingX * 2) / Math.max(1, series.length - 1)
      : 0;
  const points = series.map((item, index) => {
    const normalizedValue = maxValue > 0 ? item.value / maxValue : 0;
    return {
      ...item,
      x: paddingX + stepX * index,
      y: paddingTop + (1 - normalizedValue) * chartHeight,
    };
  });
  const reachedPoints = points.filter((point) => point.reached !== false);
  const path = buildChronocomptaLinePath(reachedPoints);
  const areaPath =
    showArea && reachedPoints.length > 1
      ? `${path} L ${reachedPoints[reachedPoints.length - 1].x} ${
          viewHeight - paddingBottom
        } L ${reachedPoints[0].x} ${viewHeight - paddingBottom} Z`
      : "";
  const safeTargetValue = Math.max(0, targetValue ?? 0);
  const targetLineY =
    safeTargetValue > 0 && maxValue > 0
      ? paddingTop + (1 - safeTargetValue / maxValue) * chartHeight
      : null;
  const targetBadgeLabel =
    safeTargetValue > 0
      ? `Cible ${formatChronocomptaDailyTarget(safeTargetValue)}`
      : "";
  const targetBadgeWidth = 94;
  const targetBadgeHeight = 18;
  const targetBadgeX = viewWidth - paddingX - targetBadgeWidth;
  const targetBadgeY =
    targetLineY !== null
      ? Math.max(
          4,
          Math.min(
            viewHeight - targetBadgeHeight - 4,
            targetLineY - targetBadgeHeight - 6,
          ),
        )
      : 0;

  return (
    <View>
      <View style={styles.chronocomptaChartPlot} onLayout={(event) => setChartWidth(Math.max(1, event.nativeEvent.layout.width))}>
        <View style={StyleSheet.absoluteFillObject}>
        <View
          style={{
            height: "100%",
            position: "relative",
            width: viewWidth,
          }}
        >
          <Svg
            pointerEvents="none"
            style={StyleSheet.absoluteFillObject}
            viewBox={`0 0 ${viewWidth} ${viewHeight}`}
          >
            <Path
              d={`M ${paddingX} ${viewHeight - paddingBottom} H ${
                viewWidth - paddingX
              }`}
              fill="none"
              stroke={activePalette.primary}
              strokeLinecap="round"
              strokeDasharray="6 5"
              strokeWidth={1.1}
            />
            <Path
              d={path}
              fill="none"
              stroke={lineColor}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2.4}
            />
            {areaPath ? <Path d={areaPath} fill={fillColor} /> : null}
            {targetLineY !== null ? (
              <>
                <Path
                  d={`M ${paddingX} ${targetLineY} H ${viewWidth - paddingX}`}
                  fill="none"
                  stroke={activePalette.gold}
                  strokeDasharray="6 5"
                  strokeLinecap="round"
                  strokeWidth={1.2}
                />
                <Rect
                  fill="rgba(245, 158, 11, 0.12)"
                  height={targetBadgeHeight}
                  rx={9}
                  ry={9}
                  stroke="rgba(245, 158, 11, 0.35)"
                  strokeWidth={1}
                  width={targetBadgeWidth}
                  x={targetBadgeX}
                  y={targetBadgeY}
                />
                <Circle
                  cx={targetBadgeX + 10}
                  cy={targetBadgeY + targetBadgeHeight / 2}
                  fill={activePalette.gold}
                  r={2.6}
                />
                <SvgText
                  fill={activePalette.gold}fontSize={9}
                  fontWeight="700"
                  x={targetBadgeX + 16}
                  y={targetBadgeY + 12}
                >
                  {targetBadgeLabel}
                </SvgText>
              </>
            ) : null}
            {reachedPoints.map((point) => (
              <Circle
                key={`${point.date}-point`}
                cx={point.x}
                cy={point.y}
                r={point.active ? 5.2 : 4}
                fill={point.active ? activePalette.text : lineColor}
                stroke={point.active ? lineColor : activePalette.border}
                strokeWidth={2}
              />
            ))}
          </Svg>

          <View style={styles.chronocomptaChartColumns}>
            {series.map((item) => (
              <View key={item.date} style={styles.chronocomptaChartColumn}>
                <Text
                  style={[
                    styles.chronocomptaChartValue,
                    item.reached === false &&
                      styles.chronocomptaChartValueFuture,
                    item.active && styles.chronocomptaChartValueActive,
                  ]}
                >
                  {item.reached === false ? "" : valueFormatter(item.value)}
                </Text>
                <View style={styles.chronocomptaChartSpacer} />
                <Text
                  style={[
                    styles.chronocomptaChartLabel,
                    item.reached === false &&
                      styles.chronocomptaChartLabelFuture,
                    item.active && styles.chronocomptaChartLabelActive,
                  ]}
                >
                  {labelFormatter(item.date)}
                </Text>
              </View>
            ))}
          </View>
        </View>
        </View>
      </View>
      <FocusPager current={currentPage} pages={chartPages} label="Pages de la courbe" onPage={setChartPage} />

    </View>
  );
}

function ChronocomptaDial({
  remainingSeconds,
  running,
  ringProgress,
  onDecrease,
  onIncrease,
  readyToStart = false,
  expanded = false,
}: {
  remainingSeconds: number;
  running: boolean;
  ringProgress: number;
  onDecrease: () => void;
  onIncrease: () => void;
  readyToStart?: boolean;
  expanded?: boolean;
}) {
  const tickCount = 60;
  const activeTicks = Math.max(0, Math.round(ringProgress * tickCount));
  const ticks = Array.from({ length: tickCount }, (_, index) => index);

  return (
    <View
      style={[styles.chronoDialWrap, expanded && styles.chronoDialWrapExpanded]}
    >
      <Pressable
        style={[
          styles.chronoSideButton,
          styles.chronoSideButtonLeft,
          expanded && styles.chronoSideButtonExpanded,
          expanded && styles.chronoSideButtonLeftExpanded,
        ]}
        onPress={onDecrease}
      >
        <Text style={styles.chronoSideButtonText}>-</Text>
      </Pressable>

      <View
        style={[
          styles.chronoDialFrame,
          expanded && styles.chronoDialFrameExpanded,
        ]}
      >
        <View style={styles.chronoTopStem} />
        <View style={styles.chronoTopButton} />
        <View
          style={[
            styles.chronoRingGlow,
            readyToStart && styles.chronoRingGlowReady,
            expanded && styles.chronoRingGlowExpanded,
          ]}
        />

        {ticks.map((tick) => {
          const angle = (tick / tickCount) * 360;
          const active = tick < activeTicks;
          return (
            <View
              key={tick}
              style={[
                styles.chronoDialTick,
                {
                  backgroundColor: active
                    ? readyToStart
                      ? chronoColors.ringReady
                      : chronoColors.ring
                    : chronoColors.tick,
                  transform: [
                    { rotate: `${angle}deg` },
                    { translateY: expanded ? -127 : -115 },
                  ],
                },
              ]}
            />
          );
        })}

        <View
          style={[
            styles.chronoRingBase,
            readyToStart && styles.chronoRingBaseReady,
            expanded && styles.chronoRingBaseExpanded,
          ]}
        />
        <View
          style={[
            styles.chronoRingActive,
            readyToStart && styles.chronoRingActiveReady,
            expanded && styles.chronoRingActiveExpanded,
          ]}
        />
        <View
          style={[
            styles.chronoDialCenter,
            expanded && styles.chronoDialCenterExpanded,
          ]}
        >
          <Text
            style={[
              styles.chronoTimerText,
              running && styles.chronoTimerTextRunning,
              expanded && styles.chronoTimerTextExpanded,
            ]}
          >
            {formatChronocomptaDuration(remainingSeconds)}
          </Text>
          <Text style={styles.chronoDialState}>
            {running ? "En cours" : "En pause"}
          </Text>
        </View>
      </View>

      <Pressable
        style={[
          styles.chronoSideButton,
          styles.chronoSideButtonRight,
          expanded && styles.chronoSideButtonExpanded,
          expanded && styles.chronoSideButtonRightExpanded,
        ]}
        onPress={onIncrease}
      >
        <Text style={styles.chronoSideButtonText}>+</Text>
      </Pressable>
    </View>
  );
}

function SimpleMetricCard({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.simpleMetricCard}>
      <Text style={styles.simpleMetricLabel}>{label}</Text>
      <Text style={styles.simpleMetricValue}>{value}</Text>
    </View>
  );
}

function getRemainingDays(fromDate: string, endDate: string) {
  const start = dateKeyToDate(fromDate);
  const end = dateKeyToDate(endDate);
  const dayMs = 24 * 60 * 60 * 1000;
  const diff = Math.floor((end.getTime() - start.getTime()) / dayMs) + 1;
  return Math.max(0, diff);
}

function buildChronocomptaStreakStats(executions: Execution[]) {
  const uniqueDates = [...new Set(executions.map((item) => item.date))].sort();
  if (!uniqueDates.length) {
    return {
      bestRangeLabel: "Aucune",
      bestStreakDays: 0,
      currentStreakDays: 0,
    };
  }

  const dateSet = new Set(uniqueDates);
  const latestDate = uniqueDates[uniqueDates.length - 1];

  let currentStreakDays = 0;
  for (
    let cursor = latestDate;
    dateSet.has(cursor);
    cursor = addDays(cursor, -1)
  ) {
    currentStreakDays += 1;
  }

  let bestStreakDays = 1;
  let bestStart = uniqueDates[0];
  let bestEnd = uniqueDates[0];
  let runStart = uniqueDates[0];
  let runEnd = uniqueDates[0];
  let runDays = 1;

  for (let index = 1; index < uniqueDates.length; index += 1) {
    const date = uniqueDates[index];

    if (addDays(runEnd, 1) === date) {
      runEnd = date;
      runDays += 1;
      continue;
    }

    if (runDays > bestStreakDays) {
      bestStreakDays = runDays;
      bestStart = runStart;
      bestEnd = runEnd;
    }

    runStart = date;
    runEnd = date;
    runDays = 1;
  }

  if (runDays > bestStreakDays) {
    bestStreakDays = runDays;
    bestStart = runStart;
    bestEnd = runEnd;
  }

  return {
    bestRangeLabel:
      bestStart === bestEnd
        ? formatHumanDate(bestStart)
        : `${formatHumanDate(bestStart)} - ${formatHumanDate(bestEnd)}`,
    bestStreakDays,
    currentStreakDays,
  };
}

function buildChronocomptaChartSeries({
  executions,
  mode,
  referenceDate,
}: {
  executions: Execution[];
  mode: ChronocomptaChartMode;
  referenceDate: string;
}) {
  const totalsByDate = executions.reduce<Record<string, number>>(
    (accumulator, execution) => {
      accumulator[execution.date] =
        (accumulator[execution.date] ?? 0) +
        (execution.chronocomptaHits ?? execution.value ?? 0);
      return accumulator;
    },
    {},
  );

  if (mode === "day") {
    return Array.from({ length: 8 }, (_, index) => {
      const date = addDays(referenceDate, index - 7);
      return {
        active: date === referenceDate,
        date,
        label: formatChronocomptaShortDayLabel(date),
        value: totalsByDate[date] ?? 0,
      };
    });
  }

  if (mode === "week") {
    const weekStart = getWeekStart(referenceDate);

    return Array.from({ length: 7 }, (_, index) => {
      const start = addDays(weekStart, (index - 6) * 7);
      const end = addDays(start, 6);
      let total = 0;

      for (let cursor = start; cursor <= end; cursor = addDays(cursor, 1)) {
        total += totalsByDate[cursor] ?? 0;
      }

      return {
        active: referenceDate >= start && referenceDate <= end,
        date: start,
        label: `${dateKeyToDate(start).toLocaleDateString("fr-FR", {
          day: "2-digit",
        })}-${dateKeyToDate(end).toLocaleDateString("fr-FR", {
          day: "2-digit",
        })}`,
        value: total,
      };
    });
  }

  const reference = dateKeyToDate(referenceDate);

  return Array.from({ length: 6 }, (_, index) => {
    const monthDate = new Date(
      reference.getFullYear(),
      reference.getMonth() - 5 + index,
      1,
    );
    const monthStart = dateToKey(monthDate);
    const monthEndDate = new Date(
      monthDate.getFullYear(),
      monthDate.getMonth() + 1,
      0,
    );
    const monthEnd = dateToKey(monthEndDate);
    let total = 0;

    for (
      let cursor = monthStart;
      cursor <= monthEnd;
      cursor = addDays(cursor, 1)
    ) {
      total += totalsByDate[cursor] ?? 0;
    }

    return {
      active:
        monthDate.getFullYear() === reference.getFullYear() &&
        monthDate.getMonth() === reference.getMonth(),
      date: monthStart,
      label: formatChronocomptaMonthLabel(monthStart),
      value: total,
    };
  });
}

function buildChronocomptaPeriodCountChartSeries({
  executions,
  liveSessionHits = 0,
  startDate,
  endDate,
  referenceDate,
}: {
  executions: Execution[];
  liveSessionHits?: number;
  startDate: string;
  endDate: string;
  referenceDate: string;
}) {
  const totalsByDate = executions.reduce<Record<string, number>>(
    (accumulator, execution) => {
      accumulator[execution.date] =
        (accumulator[execution.date] ?? 0) +
        Math.max(0, execution.chronocomptaHits ?? execution.value ?? 0);
      return accumulator;
    },
    {},
  );

  const rangeStart = startDate <= endDate ? startDate : endDate;
  const rangeEnd = startDate <= endDate ? endDate : startDate;
  const activeDateKey =
    referenceDate < rangeStart
      ? null
      : referenceDate > rangeEnd
        ? rangeEnd
        : referenceDate;

  if (liveSessionHits > 0 && activeDateKey === referenceDate) {
    totalsByDate[referenceDate] =
      (totalsByDate[referenceDate] ?? 0) + liveSessionHits;
  }

  const totalDays = getDateRangeDurationDays(rangeStart, rangeEnd);

  return Array.from({ length: totalDays }, (_, index) => {
    const date = addDays(rangeStart, index);
    return {
      active: date === activeDateKey,
      date,
      label: formatChronocomptaChartLabel(date),
      value: totalsByDate[date] ?? 0,
      reached: date <= referenceDate,
    };
  });
}

function formatChronocomptaShortDayLabel(dateKey: string) {
  return dateKeyToDate(dateKey)
    .toLocaleDateString("fr-FR", { day: "2-digit", month: "short" })
    .replace(/\./g, "")
    .toUpperCase();
}

function formatChronocomptaChartLabel(dateKey: string) {
  return dateKeyToDate(dateKey).toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
  });
}

function formatChronocomptaReadableDateLabel(dateKey: string) {
  const rawLabel = dateKeyToDate(dateKey)
    .toLocaleDateString("fr-FR", {
      weekday: "short",
      day: "2-digit",
      month: "long",
      year: "numeric",
    })
    .replace(/\./g, "");
  return rawLabel
    .split(" ")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function formatChronocomptaOrdinalLabel(value: number) {
  const safeValue = Math.max(1, Math.round(value));
  return `${safeValue}${safeValue === 1 ? "er" : "e"} jour`;
}

function formatChronocomptaNextSessionCompactLabel(
  reminderTime: string | undefined,
  referenceDate = new Date(),
  shiftHours = 0,
  cycleMinutes = 0,
) {
  return formatChronocomptaNextSessionLabel(
    reminderTime,
    referenceDate,
    shiftHours,
    cycleMinutes,
  );
}

function formatChronocomptaMonthLabel(dateKey: string) {
  return dateKeyToDate(dateKey)
    .toLocaleDateString("fr-FR", { month: "short" })
    .replace(/\./g, "")
    .toUpperCase();
}

function formatShortClockTime(dateValue: string) {
  return formatClockTime(dateValue).slice(0, 5).replace(":", "h");
}

/** Objectif quotidien : décimales adaptées aux petites valeurs (0,02 et non 0). */
function formatChronocomptaDailyTarget(value: number) {
  const safeValue = Number.isFinite(value) ? value : 0;
  const digits = safeValue === 0 || safeValue >= 10 ? 0 : safeValue >= 1 ? 1 : 2;
  return safeValue.toLocaleString("fr-FR", { maximumFractionDigits: digits });
}

function formatChronocomptaDashboardNumber(value: number, fractionDigits = 2) {
  const safeValue = Number.isFinite(value) ? value : 0;
  return safeValue.toLocaleString("fr-FR", {
    maximumFractionDigits: fractionDigits,
  });
}

function formatSignedChronocomptaDashboardNumber(
  value: number,
  fractionDigits = 1,
) {
  const safeValue = Number.isFinite(value) ? value : 0;
  const sign = safeValue > 0 ? "+" : safeValue < 0 ? "-" : "";
  return `${sign}${Math.abs(safeValue).toLocaleString("fr-FR", {
    maximumFractionDigits: fractionDigits,
  })}`;
}

function formatChronocomptaDashboardChartNumber(value: number) {
  const safeValue = Number.isFinite(value) ? value : 0;
  return safeValue.toLocaleString("fr-FR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
}

function formatChronocomptaSessionDuration(totalSeconds: number) {
  const safeSeconds = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;

  if (hours > 0) {
    return `${hours}h ${String(minutes).padStart(2, "0")}m ${String(
      seconds,
    ).padStart(2, "0")}s`;
  }

  if (minutes > 0) {
    return `${minutes}m ${String(seconds).padStart(2, "0")}s`;
  }

  return `${seconds}s`;
}

function buildChronocomptaLinePath(points: Array<{ x: number; y: number }>) {
  if (!points.length) return "";
  if (points.length === 1) {
    return `M ${points[0].x} ${points[0].y}`;
  }

  let path = `M ${points[0].x} ${points[0].y}`;
  for (let index = 1; index < points.length; index += 1) {
    const previous = points[index - 1];
    const current = points[index];
    const controlX = (previous.x + current.x) / 2;
    path += ` C ${controlX} ${previous.y}, ${controlX} ${current.y}, ${current.x} ${current.y}`;
  }

  return path;
}

function getSafeExecutionNumber(value: number, fallback = 0) {
  return Number.isFinite(value) ? value : fallback;
}

function formatDurationHoursValue(hours: number, minutes: number) {
  const safeHours = Math.max(0, Number(hours) || 0);
  const safeMinutes = Math.max(0, Number(minutes) || 0);
  const totalHours = safeHours + safeMinutes / 60;
  return totalHours.toFixed(2).replace(/\.?0+$/, "");
}

function formatCompactNumber(value: number) {
  const safeValue = getSafeExecutionNumber(value, 0);
  const rounded = Math.round(safeValue * 10) / 10;
  return Number.isInteger(rounded) ? `${rounded}` : `${rounded.toFixed(1)}`;
}

function formatThousandsWithDots(value: number) {
  const safeValue = getSafeExecutionNumber(value, 0);
  const rounded = Math.round(safeValue * 10) / 10;
  const [integerPart, decimalPart] = `${Math.abs(rounded)}`.split(".");
  const grouped = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const signed = rounded < 0 ? `-${grouped}` : grouped;
  return decimalPart ? `${signed},${decimalPart}` : signed;
}

function formatDashboardMoney(value: number) {
  const safeValue = getSafeExecutionNumber(value, 0);
  return Math.round(safeValue)
    .toLocaleString("fr-FR", { maximumFractionDigits: 0 })
    .replace(/\s/g, ".");
}

function formatDashboardCompactMoney(value: number) {
  const safeValue = getSafeExecutionNumber(value, 0);
  const absoluteValue = Math.abs(safeValue);
  const sign = safeValue < 0 ? "-" : "";

  if (absoluteValue >= 1000000) {
    return `${sign}${(absoluteValue / 1000000).toLocaleString("fr-FR", {
      maximumFractionDigits: 1,
    })}M`;
  }

  if (absoluteValue >= 1000) {
    return `${sign}${(absoluteValue / 1000).toLocaleString("fr-FR", {
      maximumFractionDigits: 1,
    })}k`;
  }

  return `${sign}${Math.round(absoluteValue)
    .toLocaleString("fr-FR", { maximumFractionDigits: 0 })
    .replace(/\s/g, ".")}`;
}

function formatDashboardShortDateLabel(dateKey: string) {
  return dateKeyToDate(dateKey)
    .toLocaleDateString("fr-FR", { day: "2-digit", month: "long" })
    .split(" ")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function formatDashboardDateLabel(dateKey: string) {
  return dateKeyToDate(dateKey)
    .toLocaleDateString("fr-FR", {
      day: "numeric",
      month: "long",
      year: "numeric",
    })
    .split(" ")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function formatSignedDashboardMoney(value: number) {
  const safeValue = getSafeExecutionNumber(value, 0);
  const sign = safeValue > 0 ? "+" : safeValue < 0 ? "-" : "";
  return `${sign}${formatDashboardMoney(Math.abs(safeValue))}`;
}

function buildListCalculatedCashierItemsFromExecution(
  execution?: Execution | null,
) {
  if (!execution) {
    return [] as CashierLineItem[];
  }

  const normalizedCashierItems = ensureUniqueCashierItemIds(
    ensureCashierItemTimestamps(
      execution.cashierItems ?? [],
      execution.createdAt,
    ),
  );

  if (normalizedCashierItems.length > 0) {
    return normalizedCashierItems;
  }

  const listValues = execution.listValues ?? [];
  if (!listValues.length) {
    return [] as CashierLineItem[];
  }

  return listValues.map((value, index) => ({
    id: `${execution.id}-value-${index}`,
    product: `Ligne ${index + 1}`,
    quantity: 1,
    unitPrice: value,
    total: value,
    currency: "XAF",
    rawText: `${value}`,
    createdAt: execution.createdAt,
  }));
}

function getListCalculatedExecutionTotal(execution: Execution) {
  const cashierItems = ensureUniqueCashierItemIds(
    ensureCashierItemTimestamps(
      execution.cashierItems ?? [],
      execution.createdAt,
    ),
  );
  if (cashierItems.length > 0) {
    return sumCashierExecutionTotals(cashierItems);
  }

  const listValues = execution.listValues ?? [];
  if (listValues.length > 0) {
    return listValues.reduce((total, value) => total + value, 0);
  }

  return getExecutionEffectiveValue(execution);
}

function getListCalculatedExecutionStatusMeta(execution: Execution) {
  const isIncomplete =
    execution.listIncomplete === true || execution.status === "pending";

  if (isIncomplete) {
    return {
      label: "À COMPLÉTER",
      color: activePalette.gold,
      icon: "time-outline" as keyof typeof Ionicons.glyphMap,
    };
  }

  if (getListCalculatedExecutionTotal(execution) > 0) {
    return {
      label: "TERMINÉ",
      color: activePalette.primary,
      icon: "checkmark-circle" as keyof typeof Ionicons.glyphMap,
    };
  }

  return {
    label: "EN COURS",
    color: activePalette.primary,
    icon: "alert-circle" as keyof typeof Ionicons.glyphMap,
  };
}

function getDashboardExecutionStatusLabel(status: string) {
  if (status === "done") {
    return "TERMINÉ";
  }

  if (status === "pending" || status === "not_done") {
    return "EN COURS";
  }

  return "EN COURS";
}

function getDashboardExecutionIconName(status: string) {
  if (status === "done") {
    return "checkmark-circle";
  }

  if (status === "not_done") {
    return "alert-circle";
  }

  return "time-outline";
}

function getDashboardExecutionLabel(execution: Execution, index: number) {
  const rawLabel =
    execution.listTitle?.trim() ||
    execution.note?.trim()?.split(/\r?\n/)[0]?.trim() ||
    "";

  if (rawLabel) {
    return rawLabel;
  }

  return `Liste ${index + 1}`;
}

function getDashboardExecutionTheme(
  execution: Execution,
  index: number,
): { accent: string; icon: keyof typeof Ionicons.glyphMap } {
  const label = (
    execution.listTitle?.trim() ||
    execution.note?.trim()?.split(/\r?\n/)[0]?.trim() ||
    ""
  ).toLowerCase();

  if (/mater/i.test(label) || /matér/i.test(label)) {
    return { accent: activePalette.primary, icon: "albums-outline" };
  }

  if (/main|oeuvre|ouvrier/i.test(label)) {
    return { accent: activePalette.success, icon: "people-outline" };
  }

  if (/equip|outil/i.test(label)) {
    return { accent: activePalette.warning, icon: "construct-outline" };
  }

  if (/transport|livraison|taxi/i.test(label)) {
    return { accent: activePalette.violet, icon: "car-sport-outline" };
  }

  if (/divers|autre|misc/i.test(label)) {
    return { accent: activePalette.info, icon: "color-wand-outline" };
  }

  const palette = [
    { accent: activePalette.primary, icon: "albums-outline" as const },
    { accent: activePalette.success, icon: "people-outline" as const },
    { accent: activePalette.warning, icon: "construct-outline" as const },
    { accent: activePalette.violet, icon: "car-sport-outline" as const },
    { accent: activePalette.info, icon: "color-wand-outline" as const },
  ];

  return palette[index % palette.length];
}

function getBudgetChartCeiling(value: number) {
  const safeValue = Math.max(0, value);

  if (safeValue <= 100000) {
    return 100000;
  }

  if (safeValue <= 500000) {
    return Math.ceil(safeValue / 25000) * 25000;
  }

  if (safeValue <= 1000000) {
    return Math.ceil(safeValue / 50000) * 50000;
  }

  return Math.ceil(safeValue / 100000) * 100000;
}

function parsePointageCalculationSettingCashierItems(rawItems: string[]) {
  return rawItems.map((rawItem, index) => {
    const parsedCashierItem = parseCashierPurchase(rawItem);
    if (parsedCashierItem) {
      return {
        ...parsedCashierItem,
        id: createId(`point-setting-${index}`),
      };
    }

    const [labelPart, valuePart] = rawItem
      .split(/[:=]/, 2)
      .map((part) => part.trim());
    const parsedValue = Number((valuePart || "").replace(",", "."));
    const safeValue = Number.isFinite(parsedValue) ? parsedValue : 1;
    const product = labelPart || rawItem.trim() || `Point ${index + 1}`;

    return {
      id: createId(`point-setting-${index}`),
      product,
      quantity: 1,
      unitPrice: safeValue,
      total: safeValue,
      currency: "XAF",
      rawText: `${product} ${formatCompactNumber(safeValue)}`,
    };
  });
}

function serializePointageCalculationSettingCashierItems(
  items: CashierLineItem[],
) {
  return items
    .map((item) => {
      const rawText = item.rawText?.trim();
      if (rawText) return rawText;

      const label = item.product.trim();
      if (!label) return null;
      const parsedValue = Number(item.unitPrice);
      const safeValue = Number.isFinite(parsedValue) ? parsedValue : 1;
      return `${label}: ${formatCompactNumber(safeValue)}`;
    })
    .filter((item): item is string => Boolean(item))
    .join(", ");
}

function parseHoursMinutesValue(value: number) {
  const safeValue = Math.max(0, Number(value) || 0);
  const totalMinutes = Math.round(safeValue * 60);
  return {
    hours: Math.floor(totalMinutes / 60),
    minutes: totalMinutes % 60,
  };
}

function formatHoursAndMinutes(value: number) {
  const { hours, minutes } = parseHoursMinutesValue(value);
  if (hours === 0) return `${minutes} min`;
  if (minutes === 0) return `${hours} h`;
  return `${hours} h ${minutes} min`;
}

function formatChronocomptaFractionSuffix(totalCount: number) {
  const safeTotal = Number.isFinite(totalCount) ? Math.max(0, totalCount) : 0;
  return `/${formatChronocomptaFractionValue(safeTotal)}`;
}

function formatChronocomptaFractionValue(value: number) {
  const safeValue = Number.isFinite(value) ? Math.max(0, value) : 0;
  const rounded = Math.round(safeValue * 100) / 100;
  return rounded.toFixed(2).replace(/\.?0+$/, "");
}

function formatChronocomptaDuration(totalSeconds: number) {
  const safeSeconds = Math.max(0, totalSeconds);
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;

  if (hours > 0) {
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }

  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function getChronocomptaProgressVisuals(
  totalCurrent: number,
  totalTarget: number,
) {
  const safeCurrent = Math.max(0, totalCurrent);
  const safeTarget = Math.max(0, totalTarget);

  if (safeTarget <= 0) {
    return {
      state: safeCurrent > 0 ? ("over" as const) : ("on_time" as const),
      plannedSharePercent: safeCurrent > 0 ? 0 : 100,
      overflowSharePercent: safeCurrent > 0 ? 100 : 0,
    };
  }

  if (safeCurrent > safeTarget) {
    const plannedSharePercent = Math.max(
      0,
      Math.min((safeTarget / safeCurrent) * 100, 100),
    );
    return {
      state: "over" as const,
      plannedSharePercent,
      overflowSharePercent: Math.max(0, 100 - plannedSharePercent),
    };
  }

  if (safeCurrent < safeTarget) {
    return {
      state: "late" as const,
      plannedSharePercent: 0,
      overflowSharePercent: 0,
    };
  }

  return {
    state: "on_time" as const,
    plannedSharePercent: 100,
    overflowSharePercent: 0,
  };
}

function formatFrenchOrdinal(value: number) {
  const safeValue = Math.max(1, Math.round(value));
  return `${safeValue}${safeValue === 1 ? "er" : "ème"}`;
}

function addSecondsToTimestamp(timestamp: string, seconds: number) {
  return new Date(new Date(timestamp).getTime() + Math.max(0, seconds) * 1000);
}

function formatChronocomptaTimeRange(
  timestamp: string,
  durationSeconds: number,
) {
  const start = formatClockTime(timestamp);
  const end = formatClockTime(
    addSecondsToTimestamp(timestamp, durationSeconds).toISOString(),
  );
  return `${start} → ${end}`;
}

function buildSimpleSeries({
  mode,
  anchorDate,
  startDate,
  endDate,
  executionValuesByDate,
}: {
  mode: "day" | "week" | "period";
  anchorDate: string;
  startDate: string;
  endDate: string;
  executionValuesByDate: Record<string, number>;
}) {
  if (mode === "day") {
    const weekStart = getWeekStart(anchorDate);
    return Array.from({ length: 7 }, (_, index) => {
      const date = addDays(weekStart, index);
      return {
        date,
        label: dateKeyToDate(date).toLocaleDateString("fr-FR", {
          weekday: "narrow",
        }),
        value: executionValuesByDate[date] ?? 0,
        active: date === anchorDate,
      };
    });
  }

  if (mode === "week") {
    const weekStart = getWeekStart(anchorDate);
    return Array.from({ length: 7 }, (_, index) => {
      const date = addDays(weekStart, index);
      return {
        date,
        label: dateKeyToDate(date).toLocaleDateString("fr-FR", {
          weekday: "narrow",
        }),
        value: executionValuesByDate[date] ?? 0,
        active: date >= startDate && date <= endDate,
      };
    });
  }

  const totalDays = getRemainingDays(startDate, endDate);
  const bucketCount = Math.min(8, Math.max(1, totalDays));
  const bucketSize = Math.max(1, Math.ceil(totalDays / bucketCount));
  return Array.from({ length: bucketCount }, (_, index) => {
    const bucketStart = addDays(startDate, index * bucketSize);
    const bucketEnd =
      addDays(bucketStart, bucketSize - 1) > endDate
        ? endDate
        : addDays(bucketStart, bucketSize - 1);
    let value = 0;
    let cursor = bucketStart;
    while (cursor <= bucketEnd) {
      value += executionValuesByDate[cursor] ?? 0;
      cursor = addDays(cursor, 1);
    }

    return {
      date: bucketStart,
      label: bucketCount === 1 ? "Periode" : `${index + 1}`,
      value,
      active: anchorDate >= bucketStart && anchorDate <= bucketEnd,
    };
  });
}

function resolveSimpleViewRange(
  mode: "day" | "week" | "period",
  anchorDate: string,
  startDate: string,
  endDate: string,
) {
  if (mode === "day") {
    return { startDate: anchorDate, endDate: anchorDate };
  }

  if (mode === "week") {
    const weekStart = getWeekStart(anchorDate);
    return { startDate: weekStart, endDate: addDays(weekStart, 6) };
  }

  return { startDate, endDate };
}

function getWeekStart(dateKey: string) {
  const date = dateKeyToDate(dateKey);
  const day = (date.getDay() + 6) % 7;
  return dateToKey(
    new Date(date.getFullYear(), date.getMonth(), date.getDate() - day),
  );
}

function shiftSimpleAnchor(
  anchorDate: string,
  mode: "day" | "week" | "period",
  direction: -1 | 1,
) {
  if (mode === "day") return addDays(anchorDate, direction);
  if (mode === "week") return addDays(anchorDate, direction * 7);
  const anchor = dateKeyToDate(anchorDate);
  return dateToKey(
    new Date(
      anchor.getFullYear(),
      anchor.getMonth() + direction,
      anchor.getDate(),
    ),
  );
}

function buildSimpleViewLabel(
  mode: "day" | "week" | "period",
  anchorDate: string,
  startDate: string,
  endDate: string,
) {
  if (mode === "day") {
    return formatHumanDate(anchorDate);
  }

  if (mode === "week") {
    const weekStart = getWeekStart(anchorDate);
    return `${formatShortHumanDate(weekStart)} - ${formatShortHumanDate(addDays(weekStart, 6))}`;
  }

  return `${formatShortHumanDate(startDate)} - ${formatShortHumanDate(endDate)}`;
}

const styles = StyleSheet.create({
  executionCompactHero: {
    alignItems: "center",
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: "row",
    gap: 12,
    marginBottom: 12,
    padding: 14,
  },
  executionCompactIcon: {
    alignItems: "center",
    backgroundColor: "rgba(32, 192, 111, 0.12)",
    borderRadius: 14,
    height: 44,
    justifyContent: "center",
    width: 44,
  },
  executionCompactCopy: {
    flex: 1,
    minWidth: 0,
  },
  executionCompactTitle: {
    color: activePalette.text,
    fontSize: 19,
    fontWeight: "800",
    lineHeight: 23,
  },
  executionCompactMeta: {
    color: activePalette.textSecondary,
    fontSize: 12,
    marginTop: 3,
  },
  executionCompactMenu: {
    alignItems: "center",
    backgroundColor: activePalette.surfaceSecondary,
    borderRadius: 999,
    height: 34,
    justifyContent: "center",
    width: 34,
  },
  executionModernHeroCard: {
    borderRadius: 24,
    overflow: "hidden",
  },
  executionModernHeroImageWrap: {
    height: 160,
    overflow: "hidden",
  },
  executionModernHeroImage: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: activePalette.surface,
  },
  executionModernHeroFallback: {
    alignItems: "center",
    backgroundColor: activePalette.surface,
    flex: 1,
    justifyContent: "center",
  },
  executionModernHeroFallbackText: {
    color: activePalette.text,
    fontSize: 44,
    fontWeight: "900",
  },
  executionModernHeroScrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  executionModernHeroCopy: {
    bottom: 16,
    left: 16,
    position: "absolute",
    right: 48,
  },
  executionModernHeroTitle: {
    color: activePalette.onAccent,
    fontSize: 28,
    fontWeight: "900",
    lineHeight: 32,
  },
  executionModernHeroMenuButton: {
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.45)",
    borderRadius: 999,
    bottom: 12,
    height: 34,
    justifyContent: "center",
    position: "absolute",
    right: 12,
    width: 34,
  },
  executionDashboardWrap: {
    gap: 10,
  },
  executionDashboardCard: {
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: "activePalette.border",
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    shadowColor: "#001A33",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
  },
  executionDashboardTopRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  executionDashboardMainValue: {
    color: activePalette.primary,
    fontSize: 20,
    fontWeight: "900",
  },
  executionDashboardMainTarget: {
    color: activePalette.textSecondary,
    fontSize: 20,
    fontWeight: "900",
  },
  executionDashboardMainLabel: {
    color: activePalette.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  executionDashboardCountPill: {
    alignItems: "center",
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  executionDashboardPillIcon: {
    alignItems: "center",
    backgroundColor: activePalette.surfaceSecondary,
    borderRadius: 999,
    height: 24,
    justifyContent: "center",
    width: 24,
  },
  executionDashboardCountValue: {
    color: activePalette.textSecondary,
    fontSize: 16,
    fontWeight: "800",
  },
  executionDashboardCountLabel: {
    color: activePalette.textSecondary,
    fontSize: 12,
  },
  executionDashboardProgressTrack: {
    backgroundColor: activePalette.surface,
    borderRadius: 999,
    height: 8,
    marginTop: 10,
    overflow: "hidden",
  },
  executionDashboardProgressFill: {
    backgroundColor: activePalette.primary,
    borderRadius: 999,
    height: "100%",
  },
  executionDashboardPercent: {
    color: activePalette.primary,
    fontSize: 20,
    fontWeight: "800",
    marginTop: 6,
    textAlign: "right",
  },
  executionDashboardSectionTitle: {
    color: activePalette.textSecondary,
    fontSize: 13,
    fontWeight: "700",
  },
  executionDashboardSectionRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 6,
  },
  executionDashboardStatusGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  executionDashboardStatusCard: {
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: "activePalette.border",
    borderRadius: 12,
    borderWidth: 1,
    flexBasis: "48%",
    flexGrow: 1,
    minHeight: 116,
    overflow: "hidden",
    padding: 12,
    position: "relative",
  },
  executionDashboardStatusChevron: {
    position: "absolute",
    right: 10,
    top: 10,
  },
  executionDashboardStatusCardFull: {
    flexBasis: "100%",
    minHeight: 104,
  },
  executionDashboardStatusLabel: {
    color: activePalette.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  executionDashboardStatusIconWrap: {
    alignItems: "center",
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 999,
    borderWidth: 1,
    height: 30,
    justifyContent: "center",
    marginBottom: 4,
    width: 30,
  },
  executionDashboardStatusMainRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
  },
  executionDashboardStatusTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  executionDashboardStatusValueRow: {
    alignItems: "baseline",
    flexDirection: "row",
    justifyContent: "space-between",
    width: "100%",
  },
  executionDashboardStatusImage: {
    height: 20,
    width: 20,
  },
  executionDashboardStatusValue: {
    color: activePalette.text,
    fontSize: 28,
    fontWeight: "900",
    lineHeight: 31,
    marginTop: 0,
  },
  executionDashboardStatusMeta: {
    textAlign: "right",
    fontSize: 12,
    fontWeight: "700",
    marginTop: 0,
  },
  executionDashboardStatusMetaDone: {
    color: activePalette.success,
  },
  executionDashboardStatusMetaStarted: {
    color: activePalette.info,
  },
  executionDashboardStatusMetaPending: {
    color: activePalette.warning,
  },
  executionDashboardStatusFooter: {
    alignItems: "center",
    borderTopColor: "rgba(143,165,199,0.22)",
    borderTopWidth: 1,
    flexDirection: "row",
    gap: 6,
    marginTop: "auto",
    paddingTop: 6,
  },
  executionDashboardStatusFooterText: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "600",
  },
  pointageDetailHeader: {
    alignItems: "flex-start",
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 12,
  },
  pointageDetailCloseButton: {
    alignItems: "center",
    backgroundColor: activePalette.surfaceSecondary,
    borderRadius: 999,
    height: 32,
    justifyContent: "center",
    width: 32,
  },
  pointageDetailSummaryCard: {
    alignItems: "center",
    backgroundColor: activePalette.surface,
    borderColor: "rgba(76,145,255,0.18)",
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  pointageDetailSummaryText: {
    color: activePalette.textSecondary,
    fontSize: 13,
    fontWeight: "700",
  },
  pointageDetailSummaryValue: {
    color: activePalette.text,
    fontSize: 14,
    fontWeight: "800",
  },
  pointageDetailList: {
    maxHeight: 320,
  },
  pointageDetailListContent: {
    gap: 8,
    paddingBottom: 4,
  },
  pointageDetailRow: {
    alignItems: "center",
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  pointageDetailLabel: {
    color: activePalette.text,
    flex: 1,
    fontSize: 13.5,
    fontWeight: "600",
    paddingRight: 12,
  },
  pointageDetailValue: {
    color: activePalette.success,
    fontSize: 14,
    fontWeight: "800",
  },
  pointageDetailEmpty: {
    color: activePalette.textSecondary,
    fontSize: 14,
    paddingVertical: 8,
    textAlign: "center",
  },
  pointageDetailGroups: {
    gap: 12,
    marginTop: 12,
  },
  pointageDetailGroup: {
    gap: 8,
  },
  pointageDetailGroupTitle: {
    color: activePalette.textSecondary,
    fontSize: 13,
    fontWeight: "800",
  },
  pointageDetailGroupList: {
    gap: 8,
  },
  executionDashboardBottomGrid: {
    flexDirection: "row",
    gap: 8,
  },
  executionDashboardMetricCard: {
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: "activePalette.border",
    borderRadius: 12,
    borderWidth: 1,
    flex: 1,
    padding: 12,
  },
  executionDashboardMetricTitle: {
    color: activePalette.text,
    fontSize: 14,
    fontWeight: "800",
    marginBottom: 6,
  },
  executionDashboardMetricHeader: {
    alignItems: "center",
    flexDirection: "row",
    gap: 6,
  },
  executionDashboardMetricLine: {
    color: activePalette.textSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
  executionModernDayStrip: {
    flexDirection: "row",
    gap: 8,
  },
  executionModernDayCard: {
    backgroundColor: activePalette.surface,
    borderRadius: 12,
    flex: 1,
    minHeight: 78,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  executionModernDayCardActive: {
    backgroundColor: activePalette.surface,
  },
  executionModernDayNumber: {
    color: activePalette.text,
    fontSize: 16,
    fontWeight: "800",
  },
  executionModernDayNumberActive: {
    color: activePalette.primaryText,
  },
  executionModernDayLabel: {
    color: activePalette.textSecondary,
    fontSize: 12,
    marginTop: 4,
    textTransform: "lowercase",
  },
  executionModernDayLabelActive: {
    color: activePalette.primaryText,
  },
  executionModernProgressHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  executionModernProgressTitle: {
    color: activePalette.text,
    fontSize: 32,
    fontWeight: "900",
  },
  executionModernStatusBadge: {
    borderColor: activePalette.border,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  executionModernStatusText: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "700",
  },
  executionModernChecklistCard: {
    backgroundColor: activePalette.background,
    borderRadius: 16,
    gap: 4,
    padding: 8,
  },
  executionModernChecklistRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    minHeight: 44,
    paddingHorizontal: 6,
  },
  executionModernCheckCircle: {
    borderColor: activePalette.border,
    borderRadius: 999,
    borderWidth: 1.5,
    height: 22,
    width: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  executionModernCheckCircleActive: {
    backgroundColor: activePalette.text,
    borderColor: activePalette.text,
  },
  executionModernChecklistText: {
    color: activePalette.text,
    flex: 1,
    fontSize: 24,
    fontWeight: "600",
  },
  executionModernFooterWrap: {
    bottom: 0,
    left: 0,
    paddingHorizontal: 14,
    position: "absolute",
    right: 0,
  },
  executionModernFooterButton: {
    alignItems: "center",
    backgroundColor: activePalette.primary,
    borderRadius: 999,
    justifyContent: "center",
    minHeight: 52,
  },
  executionModernFooterButtonText: {
    color: activePalette.primaryText,
    fontSize: 21,
    fontWeight: "800",
  },
  screen: {
    backgroundColor: screenColors.background,
    flex: 1,
  },
  topBarIconButton: {
    alignItems: "center",
    height: 44,
    justifyContent: "center",
    width: 44,
  },
  topBar: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
    minHeight: 54,
    paddingHorizontal: 14,
    paddingTop: 8,
  },
  topBarCenter: {
    flex: 1,
    gap: 2,
  },
  headerEditorRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
  },
  headerEditorInput: {
    borderBottomColor: activePalette.border,
    borderBottomWidth: 1,
    color: screenColors.text,
    flex: 1,
    fontSize: 21,
    fontWeight: "600",
    paddingBottom: 2,
    textAlign: "center", minHeight: 60, },
  topBarTitle: {
    color: screenColors.text,
    fontSize: 18,
    fontWeight: "600",
    textAlign: "center",
  },
  topBarSubtitle: {
    color: screenColors.subtle,
    fontSize: 13,
    textAlign: "center",
  },
  detailMenu: {
    flexDirection: "row",
    gap: 7,
    marginHorizontal: 14,
    marginTop: 8,
  },
  detailMenuItem: {
    alignItems: "center",
    backgroundColor: screenColors.surfaceMuted,
    borderColor: screenColors.border,
    borderRadius: 11,
    borderWidth: 1,
    flex: 1,
    flexDirection: "row",
    gap: 5,
    height: 40,
    justifyContent: "center",
  },
  detailMenuItemActive: {
    backgroundColor: activePalette.primaryContainer,
    borderColor: activePalette.primary,
  },
  detailMenuLabel: {
    color: screenColors.subtle,
    fontSize: 12,
    fontWeight: "700",
  },
  detailMenuLabelActive: {
    color: activePalette.primary,
  },
  contextOverlay: { flex: 1 },
  contextMenu: { backgroundColor: activePalette.surface, borderColor: activePalette.border, borderRadius: 14, borderWidth: 1, padding: 5, position: "absolute", right: 14, width: 190, zIndex: 50 },
  contextItem: { alignItems: "center", borderRadius: 9, flexDirection: "row", gap: 10, minHeight: 45, paddingHorizontal: 11 },
  contextText: { color: activePalette.text, flex: 1, fontSize: 12.5, fontWeight: "700" },
  extraReportBlock: { borderTopColor: screenColors.border, borderTopWidth: StyleSheet.hairlineWidth, gap: 8, marginTop: 12, paddingTop: 12 },
  extraReportTitle: { color: screenColors.text, fontSize: 13, fontWeight: "800" },
  extraReportField: { gap: 4 },
  extraReportLabel: { color: screenColors.subtle, fontSize: 12, fontWeight: "700" },
  extraReportOptions: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  extraReportOption: { borderColor: screenColors.border, borderRadius: 99, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 6 },
  extraReportOptionSelected: { backgroundColor: activePalette.primaryContainer, borderColor: activePalette.primary },
  extraReportOptionText: { color: screenColors.subtle, fontSize: 12 },
  extraReportOptionTextSelected: { color: activePalette.primary, fontWeight: "800" },
  segmentedTabs: {
    backgroundColor: activePalette.surface,
    borderRadius: 12,
    flexDirection: "row",
    marginHorizontal: 14,
    marginTop: 10,
    overflow: "hidden",
  },
  segmentTab: {
    alignItems: "center",
    flex: 1,
    flexDirection: "row",
    gap: 3,
    minHeight: 46,
    paddingHorizontal: 2,
    justifyContent: "center",
  },
  segmentTabActive: {
    backgroundColor: activePalette.primaryContainer,
  },
  segmentTabText: {
    color: activePalette.textSecondary,
    fontSize: 13.5,
    fontWeight: "600",
  },
  segmentTabTextActive: {
    color: activePalette.primary,
  },
  stateScreen: {
    backgroundColor: screenColors.background,
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: 20,
  },
  dismissLayer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 5,
  },
  content: {
    paddingBottom: 28,
    paddingHorizontal: 0,
    paddingTop: 14,
  },
  hiddenBlock: {
    display: "none",
  },
  graphsPane: {
    gap: 18,
    paddingHorizontal: 14,
  },
  graphCaption: {
    color: activePalette.textSecondary,
    fontSize: 16,
  },
  executionHeroCard: {
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 18,
    borderWidth: 1,
    gap: 12,
    padding: 16,
  },
  executionHeroEyebrow: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  executionHeroTitle: {
    color: activePalette.text,
    fontSize: 21,
    fontWeight: "700",
  },
  executionHeroCaption: {
    color: activePalette.textSecondary,
    fontSize: 14,
    lineHeight: 21,
  },
  executionHeroHelper: {
    color: activePalette.textSecondary,
    fontSize: 14,
    lineHeight: 20,
  },
  executionHeroStats: {
    flexDirection: "row",
    gap: 10,
  },
  executionHeroStat: {
    backgroundColor: activePalette.surfaceSecondary,
    borderRadius: 14,
    flex: 1,
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  executionHeroStatLabel: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
  },
  executionHeroStatValue: {
    color: activePalette.text,
    fontSize: 24,
    fontWeight: "800",
  },
  executionHeroButton: {
    alignItems: "center",
    backgroundColor: activePalette.primary,
    borderRadius: 14,
    justifyContent: "center",
    minHeight: 48,
    marginTop: 2,
  },
  executionHeroButtonText: {
    color: activePalette.background,
    fontSize: 16,
    fontWeight: "800",
  },
  executionActionCard: {
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 18,
    borderWidth: 1,
    gap: 14,
    padding: 16,
  },
  executionSectionTitle: {
    color: activePalette.text,
    fontSize: 16,
    fontWeight: "700",
  },
  executionStepperRow: {
    flexDirection: "row",
    gap: 10,
  },
  executionStepperButton: {
    alignItems: "center",
    borderRadius: 14,
    flex: 1,
    justifyContent: "center",
    minHeight: 46,
  },
  executionStepperButtonMuted: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderWidth: 1,
  },
  executionStepperButtonAccent: {
    backgroundColor: activePalette.primary,
  },
  executionStepperButtonText: {
    color: activePalette.text,
    fontSize: 16,
    fontWeight: "700",
  },
  executionStepperButtonTextDark: {
    color: activePalette.background,
  },
  executionChipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  executionChip: {
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  executionChipSelected: {
    backgroundColor: activePalette.primary,
    borderColor: activePalette.primary,
  },
  executionChipText: {
    color: activePalette.textSecondary,
    fontSize: 14,
    fontWeight: "600",
  },
  executionChipTextSelected: {
    color: activePalette.background,
  },
  graphCard: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 8,
    borderWidth: 1,
    minHeight: 118,
    padding: 14,
  },
  graphTitle: {
    color: activePalette.textSecondary,
    fontSize: 14,
  },
  graphValue: {
    color: activePalette.textSecondary,
    fontSize: 18,
    marginTop: 8,
  },
  fakeChart: {
    backgroundColor: activePalette.surface,
    borderRadius: 4,
    flex: 1,
    marginTop: 12,
  },
  chartDates: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 8,
  },
  chartDate: {
    color: activePalette.textMuted,
    fontSize: 12,
  },
  statsRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 4,
  },
  statBubble: {
    alignItems: "center",
    flex: 1,
    gap: 4,
    minHeight: 120,
    justifyContent: "center",
  },
  statLabel: {
    color: activePalette.textSecondary,
    fontSize: 13,
    textAlign: "center",
  },
  statValue: {
    color: activePalette.text,
    fontSize: 24,
    fontWeight: "300",
  },
  statValueAccent: {
    color: activePalette.danger,
  },
  statSubtitle: {
    color: activePalette.textMuted,
    fontSize: 12,
    textAlign: "center",
  },
  largeChart: {
    borderBottomColor: activePalette.border,
    borderBottomWidth: 1,
    borderTopColor: activePalette.border,
    borderTopWidth: 1,
    height: 180,
    marginTop: 10,
    position: "relative",
  },
  largeChartGrid: {
    backgroundColor: activePalette.surface,
    flex: 1,
  },
  largeChartLine: {
    backgroundColor: activePalette.info,
    borderRadius: 999,
    height: 2,
    left: 0,
    position: "absolute",
    top: 18,
    width: "100%",
  },
  executionInlineList: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 16,
    borderWidth: 1,
    gap: 10,
    padding: 14,
  },
  executionInlineTitle: {
    color: activePalette.textSecondary,
    fontSize: 15,
    fontWeight: "700",
  },
  executionInlineHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  executionInlineCount: {
    color: activePalette.textSecondary,
    fontSize: 13,
  },
  executionInlineItem: {
    alignItems: "center",
    borderTopColor: activePalette.border,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingTop: 10,
  },
  executionInlineItemMain: {
    flex: 1,
    gap: 3,
    paddingRight: 12,
  },
  executionInlineItemTitle: {
    color: activePalette.text,
    fontSize: 15,
    fontWeight: "600",
  },
  executionInlineItemNote: {
    color: activePalette.textSecondary,
    fontSize: 13,
    lineHeight: 18,
  },
  executionInlineItemMeta: {
    color: activePalette.textSecondary,
    fontSize: 13,
    marginTop: 4,
  },
  executionInlineItemRight: {
    alignItems: "flex-end",
    gap: 8,
  },
  executionInlineItemValue: {
    color: activePalette.primary,
    fontSize: 17,
    fontWeight: "800",
  },
  executionInlineDeleteButton: {
    alignItems: "center",
    backgroundColor: activePalette.surfaceSecondary,
    borderRadius: 999,
    height: 28,
    justifyContent: "center",
    width: 28,
  },
  chronoHero: {
    alignItems: "center",
    backgroundColor: chronoColors.panel,
    borderColor: activePalette.border,
    borderRadius: 26,
    borderWidth: 1,
    gap: 10,
    marginTop: 0,
    paddingHorizontal: 14,
    paddingVertical: 18,
  },
  chronoHeroEmbedded: {
    backgroundColor: "transparent",
    borderColor: "transparent",
    borderWidth: 0,
    borderRadius: 0,
    gap: 6,
    marginHorizontal: -8,
    marginTop: 6,
    paddingHorizontal: 4,
    paddingVertical: 0,
  },
  chronoTaskTitle: {
    color: chronoColors.text,
    fontSize: 18,
    fontWeight: "700",
    textAlign: "center",
  },
  chronoHelper: {
    color: chronoColors.subtle,
    fontSize: 12,
    textAlign: "center",
  },
  chronoDialWrap: {
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
    minHeight: 296,
    width: "100%",
  },
  chronoDialWrapExpanded: {
    minHeight: 328,
  },
  chronoDialFrame: {
    alignItems: "center",
    height: 254,
    justifyContent: "center",
    position: "relative",
    width: 254,
  },
  chronoDialFrameExpanded: {
    height: 278,
    width: 278,
  },
  chronoTopStem: {
    backgroundColor: activePalette.surfaceSecondary,
    borderRadius: 999,
    height: 26,
    position: "absolute",
    top: 12,
    width: 12,
  },
  chronoTopButton: {
    backgroundColor: activePalette.surfaceSecondary,
    borderRadius: 12,
    height: 14,
    position: "absolute",
    top: 7,
    width: 56,
  },
  chronoRingGlow: {
    backgroundColor: chronoColors.shadow,
    borderRadius: 999,
    height: 216,
    position: "absolute",
    width: 216,
  },
  chronoRingGlowReady: {
    backgroundColor: chronoColors.readyShadow,
  },
  chronoRingGlowExpanded: {
    height: 238,
    width: 238,
  },
  chronoRingBase: {
    borderColor: chronoColors.ringMuted,
    borderRadius: 999,
    borderWidth: 7,
    height: 198,
    position: "absolute",
    width: 198,
  },
  chronoRingBaseReady: {
    borderColor: chronoColors.ringReadyMuted,
  },
  chronoRingBaseExpanded: {
    height: 220,
    width: 220,
  },
  chronoRingActive: {
    borderColor: "rgba(255,47,109,0.22)",
    borderRadius: 999,
    borderWidth: 10,
    height: 210,
    position: "absolute",
    width: 210,
  },
  chronoRingActiveReady: {
    borderColor: "rgba(225,183,43,0.28)",
  },
  chronoRingActiveExpanded: {
    height: 232,
    width: 232,
  },
  chronoDialTick: {
    borderRadius: 999,
    height: 8,
    position: "absolute",
    width: 2.5,
  },
  chronoDialCenter: {
    alignItems: "center",
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 999,
    borderWidth: 1,
    height: 148,
    justifyContent: "center",
    width: 148,
  },
  chronoDialCenterExpanded: {
    height: 164,
    width: 164,
  },
  chronoTimerText: {
    color: chronoColors.text,
    fontSize: 34,
    fontWeight: "800",
    letterSpacing: -1.2,
  },
  chronoTimerTextRunning: {
    fontSize: 50,
    letterSpacing: -2,
  },
  chronoTimerTextExpanded: {
    fontSize: 40,
  },
  chronoDialState: {
    color: chronoColors.subtle,
    fontSize: 12,
    marginTop: 6,
  },
  chronoSideButton: {
    alignItems: "center",
    backgroundColor: activePalette.surface,
    borderRadius: 999,
    height: 50,
    justifyContent: "center",
    position: "absolute",
    top: 102,
    width: 50,
    zIndex: 2,
  },
  chronoSideButtonExpanded: {
    height: 52,
    top: 113,
    width: 52,
  },
  chronoSideButtonLeft: {
    left: 12,
  },
  chronoSideButtonLeftExpanded: {
    left: 4,
  },
  chronoSideButtonRight: {
    right: 12,
  },
  chronoSideButtonRightExpanded: {
    right: 4,
  },
  chronoSideButtonText: {
    color: chronoColors.text,
    fontSize: 24,
    fontWeight: "500",
    lineHeight: 26,
  },
  chronoIntervalLabel: {
    color: chronoColors.subtle,
    fontSize: 14,
    marginTop: 2,
  },
  chronoIntervalDotsRow: {
    alignItems: "center",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 5,
    justifyContent: "center",
    maxWidth: "100%",
  },
  chronoIntervalDot: {
    backgroundColor: activePalette.surface,
    borderRadius: 999,
    height: 7,
    width: 7,
  },
  chronoIntervalDotActive: {
    backgroundColor: chronoColors.ring,
  },
  chronoIntervalDotCurrent: {
    width: 16,
  },
  chronoControlsRow: {
    flexDirection: "row",
    gap: 12,
    marginTop: 10,
    paddingHorizontal: 10,
    width: "100%",
  },
  chronoPrimaryControl: {
    alignItems: "center",
    backgroundColor: chronoColors.ring,
    borderRadius: 999,
    flex: 1,
    justifyContent: "center",
    minHeight: 52,
    paddingHorizontal: 18,
  },
  chronoPrimaryControlReady: {
    backgroundColor: chronoColors.ringReady,
  },
  chronoPrimaryControlText: {
    color: activePalette.text,
    fontSize: 16,
    fontWeight: "700",
  },
  chronoIconControl: {
    alignItems: "center",
    backgroundColor: activePalette.surface,
    borderRadius: 999,
    height: 52,
    justifyContent: "center",
    width: 52,
  },
  chronoSaveIconControl: {
    alignItems: "center",
    backgroundColor: activePalette.primary,
    borderRadius: 999,
    height: 52,
    justifyContent: "center",
    width: 52,
  },
  chronoSaveButton: {
    alignItems: "center",
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 14,
    borderWidth: 1,
    marginTop: 2,
    paddingHorizontal: 18,
    paddingVertical: 13,
    width: "100%",
  },
  chronoSaveButtonText: {
    color: chronoColors.text,
    fontSize: 13,
    fontWeight: "600",
  },
  chronoSummaryRow: {
    flexDirection: "row",
    gap: 8,
  },
  chronoSummaryCard: {
    backgroundColor: chronoColors.panelRaised,
    borderColor: activePalette.border,
    borderRadius: 16,
    borderWidth: 1,
    flex: 1,
    minHeight: 80,
    paddingHorizontal: 10,
    paddingVertical: 12,
  },
  chronoSummaryLabel: {
    color: chronoColors.subtle,
    fontSize: 12,
    letterSpacing: 0.4,
    textAlign: "center",
    textTransform: "uppercase",
  },
  chronoSummaryValue: {
    color: chronoColors.text,
    fontSize: 30,
    fontWeight: "800",
    marginTop: 10,
    textAlign: "center",
  },
  chronoSummaryValueSmall: {
    color: chronoColors.text,
    fontSize: 13,
    fontWeight: "700",
    marginTop: 14,
    textAlign: "center",
  },
  chronoHistoryCard: {
    backgroundColor: chronoColors.panel,
    borderColor: activePalette.border,
    borderRadius: 22,
    borderWidth: 1,
    gap: 12,
    alignSelf: "stretch",
    marginTop: 18,
    padding: 16,
    width: "100%",
  },
  chronoHistoryTitle: {
    color: chronoColors.text,
    fontSize: 15,
    fontWeight: "700",
  },
  chronoHistoryRow: {
    alignItems: "stretch",
    backgroundColor: chronoColors.panelRaised,
    borderColor: activePalette.border,
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: "row",
    gap: 12,
    padding: 12,
  },
  chronoHistoryIconWrap: {
    alignItems: "center",
    justifyContent: "center",
    width: 44,
  },
  chronoHistoryIconBubble: {
    alignItems: "center",
    borderColor: activePalette.danger,
    borderRadius: 999,
    borderWidth: 2,
    height: 34,
    justifyContent: "center",
    width: 34,
  },
  chronoHistoryIconBubbleActive: {
    backgroundColor: "rgba(255, 77, 125, 0.1)",
  },
  chronoHistoryDivider: {
    backgroundColor: activePalette.danger,
    alignSelf: "stretch",
    width: 2,
  },
  chronoHistoryTextWrap: {
    flex: 1,
    gap: 4,
    paddingRight: 8,
  },
  chronoHistoryLabel: {
    color: chronoColors.text,
    fontSize: 15,
    fontWeight: "800",
  },
  chronoHistoryMetaRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 6,
  },
  chronoHistoryMeta: {
    color: chronoColors.subtle,
    fontSize: 12,
  },
  chronoHistoryChevronWrap: {
    alignItems: "center",
    justifyContent: "center",
    width: 20,
  },
  chronoEmptyHistory: {
    color: chronoColors.subtle,
    fontSize: 14,
  },
  listPane: {
    gap: 0,
    paddingHorizontal: 0,
    marginHorizontal: 14,
    borderRadius: 999,
  },
  historyFilterRow: {
    flexDirection: "row",
    gap: 8,
    paddingBottom: 10,
    paddingHorizontal: 14,
  },
  historyFilterChip: {
    alignItems: "center",
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: "center",
    minHeight: 34,
    paddingHorizontal: 14,
  },
  historyFilterChipActive: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
  },
  historyFilterChipText: {
    color: activePalette.textSecondary,
    fontSize: 13,
    fontWeight: "700",
  },
  historyFilterChipTextActive: {
    color: activePalette.text,
  },
  historyGroupBlock: {
    backgroundColor: activePalette.surfaceSecondary,
    borderBottomColor: activePalette.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  historyGroupHeader: {
    alignItems: "center",
    backgroundColor: activePalette.surfaceSecondary,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  historyGroupCopy: {
    flex: 1,
    gap: 4,
    paddingRight: 12,
  },
  historyGroupTitle: {
    color: activePalette.text,
    fontSize: 14,
    fontWeight: "700",
  },
  historyGroupMeta: {
    color: activePalette.textSecondary,
    fontSize: 12,
  },
  historyGroupRight: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
  },
  historyGroupTotalCopy: {
    alignItems: "flex-end",
    gap: 1,
  },
  historyGroupTotalLabel: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.4,
    textTransform: "uppercase",
  },
  historyGroupValue: {
    color: activePalette.text,
    fontSize: 19,
    fontWeight: "700",
  },
  historySenderBlock: {
    paddingBottom: 6,
  },
  historySenderHeader: {
    alignItems: "center",
    backgroundColor: activePalette.surfaceSecondary,
    borderTopColor: activePalette.border,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  historySenderCopy: {
    flex: 1,
    gap: 2,
    paddingRight: 12,
  },
  historySenderTitle: {
    color: activePalette.text,
    fontSize: 14,
    fontWeight: "700",
  },
  historySenderMeta: {
    color: activePalette.textSecondary,
    fontSize: 12,
  },
  historySenderRight: {
    alignItems: "center",
    flexDirection: "row",
    gap: 6,
  },
  historySenderValue: {
    color: activePalette.text,
    fontSize: 15,
    fontWeight: "700",
  },
  historyGroupReportCard: {
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 12,
    borderWidth: 1,
    gap: 4,
    marginHorizontal: 14,
    marginBottom: 10,
    marginTop: 2,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  historyGroupReportTitle: {
    color: activePalette.text,
    fontSize: 13,
    fontWeight: "800",
    marginBottom: 2,
    textTransform: "uppercase",
  },
  historyGroupReportSender: {
    color: "#ffff",
    fontSize: 12,
    marginBottom: 4,
  },
  historyGroupReportLine: {
    color: activePalette.textSecondary,
    fontSize: 13,
    lineHeight: 19,
  },
  historyListItem: {
    gap: 10,
    backgroundColor: activePalette.surfaceSecondary,
    borderBottomColor: activePalette.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  historyListItemCompact: {
    backgroundColor: activePalette.surfaceSecondary,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  historyListTopRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  historyListLead: {
    alignItems: "center",
    flex: 1,
    flexDirection: "row",
    gap: 12,
    paddingRight: 12,
  },
  historyListLeadCompact: {
    gap: 10,
    paddingLeft: 12,
  },
  historyListIconWrap: {
    alignItems: "center",
    borderColor: activePalette.border,
    borderRadius: 999,
    borderWidth: 1,
    height: 28,
    justifyContent: "center",
    width: 28,
  },
  historyListIconWrapCompact: {
    height: 24,
    width: 24,
  },
  historyListCopy: {
    flex: 1,
    gap: 3,
  },
  historyListTitle: {
    color: screenColors.text,
    fontSize: 16,
    fontWeight: "600",
  },
  historyReportPending: { color: activePalette.gold, fontSize: 12, fontWeight: '700', marginTop: 2 },
  historyListMeta: {
    color: screenColors.subtle,
    fontSize: 13,
  },
  historyListMetaCompact: {
    fontSize: 12,
  },
  historyListSubmeta: {
    color: activePalette.text,
    fontSize: 13,
    fontWeight: "700",
  },
  historyListSubmetaCompact: {
    fontSize: 12,
  },
  historyListAuthor: {
    color: activePalette.textSecondary,
    fontSize: 12,
  },
  historyListAuthorCompact: {
    fontSize: 12,
  },
  historyListRight: {
    alignItems: "flex-end",
    minWidth: 88,
  },
  historyListValue: {
    color: activePalette.text,
    fontSize: 21,
    fontWeight: "700",
  },
  historyListValueCompact: {
    fontSize: 17,
  },
  historyBreakdownSection: {
    gap: 8,
  },
  historyBreakdownSectionCompact: {
    marginLeft: 34,
  },
  historyBreakdownCard: {
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 14,
    borderWidth: 1,
    overflow: "hidden",
  },
  historyBreakdownTitle: {
    color: activePalette.text,
    fontSize: 15,
    fontWeight: "800",
    paddingHorizontal: 12,
    paddingTop: 12,
  },
  historyBreakdownCardCompact: {
    marginLeft: 34,
  },
  historyBreakdownHeader: {
    backgroundColor: activePalette.surface,
    flexDirection: "row",
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  historyBreakdownHead: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
  },
  historyBreakdownHeadLabel: {
    flex: 1,
  },
  historyBreakdownHeadNumeric: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "700",
    minWidth: 52,
    textAlign: "right",
    textTransform: "uppercase",
  },
  historyBreakdownRow: {
    alignItems: "center",
    borderTopColor: activePalette.border,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  historyBreakdownRowSimple: {
    alignItems: "center",
    borderTopColor: activePalette.border,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  historyBreakdownCell: {
    color: activePalette.text,
    fontSize: 13,
    lineHeight: 18,
  },
  historyBreakdownCellLabel: {
    flex: 1,
    paddingRight: 8,
  },
  historyBreakdownCellNumeric: {
    color: activePalette.text,
    fontSize: 13,
    minWidth: 52,
    textAlign: "right",
  },
  historyBreakdownTraceList: {
    gap: 6,
    paddingBottom: 8,
    paddingLeft: 18,
    paddingRight: 12,
  },
  historyBreakdownTraceRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
  },
  historyBreakdownTraceDot: {
    backgroundColor: activePalette.textMuted,
    borderRadius: 999,
    height: 6,
    width: 6,
  },
  historyBreakdownTraceLabel: {
    color: activePalette.textSecondary,
    flex: 1,
    fontSize: 12,
    fontWeight: "700",
    minWidth: 0,
  },
  historyBreakdownTraceAmount: {
    color: activePalette.violet,
    fontSize: 12,
    fontWeight: "800",
    minWidth: 52,
    textAlign: "right",
  },
  historyBreakdownFooter: {
    alignItems: "center",
    borderTopColor: activePalette.border,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  historyBreakdownTotalLabel: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
  },
  historyBreakdownTotalValue: {
    color: activePalette.primary,
    fontSize: 14,
    fontWeight: "800",
  },
  historyBreakdownActions: {
    flexDirection: "row",
    gap: 10,
    justifyContent: "flex-end",
  },
  historyBreakdownActionButton: {
    alignItems: "center",
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 999,
    borderWidth: 1,
    height: 32,
    justifyContent: "center",
    width: 32,
  },
  historyBreakdownActionButtonResume: {
    alignItems: "center",
    backgroundColor: "rgba(240, 185, 34, 0.1)",
    borderColor: activePalette.gold,
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 14,
    width: "auto",
  },
  historyBreakdownActionButtonResumeLabel: {
    color: activePalette.gold,
    fontSize: 13,
    fontWeight: "700",
  },
  historyIncompleteBar: {
    alignItems: "center",
    flexDirection: "row",
    gap: 6,
    marginBottom: 8,
  },
  historyIncompleteLabel: {
    color: activePalette.gold,
    fontSize: 12,
    fontWeight: "700",
  },
  historyListRhythm: {
    fontSize: 12,
    marginTop: 4,
  },
  historyListRhythmGood: {
    color: activePalette.primary,
  },
  historyListRhythmAlert: {
    color: activePalette.danger,
  },
  emptyPaneText: {
    color: screenColors.subtle,
    fontSize: 14,
    paddingTop: 12,
  },
  notesPane: {
    minHeight: 260,
    paddingHorizontal: 16,
    paddingTop: 14,
  },
  sectionBlock: {
    gap: 10,
    marginTop: 18,
    paddingHorizontal: 14,
  },
  sectionTitleLarge: {
    color: activePalette.textMuted,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.7,
    paddingHorizontal: 2,
    textTransform: "uppercase",
  },
  settingGroup: {
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 16,
    borderWidth: 1,
    overflow: "visible",
  },
  settingCard: {
    alignItems: "center",
    backgroundColor: activePalette.surfaceSecondary,
    borderBottomColor: activePalette.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    justifyContent: "space-between",
    minHeight: 56,
    paddingHorizontal: 14,
  },
  settingCardEditing: {
    alignItems: "flex-start",
    minHeight: 64,
    paddingVertical: 12,
  },
  settingCardMuted: {
    backgroundColor: activePalette.surface,
    opacity: 1,
  },
  settingLead: {
    alignItems: "center",
    flex: 1,
    flexDirection: "row",
    gap: 12,
    minWidth: 0,
  },
  settingIconWrap: {
    alignItems: "center",
    height: 22,
    justifyContent: "center",
    width: 18,
  },
  settingCopy: {
    flex: 1,
    minWidth: 0,
  },
  settingLabel: {
    color: activePalette.textSecondary,
    fontSize: 15,
    fontWeight: "500",
  },
  settingLabelMuted: {
    color: activePalette.textSecondary,
  },
  settingRight: {
    alignItems: "center",
    flexDirection: "row",
    flexShrink: 1,
    gap: 10,
    marginLeft: 12,
  },
  settingValue: {
    color: activePalette.textSecondary,
    flexShrink: 1,
    fontSize: 15,
    fontWeight: "500",
    textAlign: "right",
  },
  settingValueAccent: {
    color: activePalette.primary,
  },
  settingValueMuted: {
    color: activePalette.textMuted,
  },
  summarySettingCard: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 18,
    borderWidth: 1,
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  summarySettingHeader: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
  },
  summarySettingIconWrap: {
    alignItems: "center",
    backgroundColor: activePalette.surface,
    borderRadius: 12,
    height: 38,
    justifyContent: "center",
    width: 38,
  },
  summarySettingHeaderCopy: {
    flex: 1,
    gap: 2,
  },
  summarySettingEyebrow: {
    color: activePalette.textMuted,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  summarySettingTitle: {
    color: activePalette.text,
    fontSize: 16,
    fontWeight: "700",
  },
  summarySettingChevron: {
    alignItems: "center",
    justifyContent: "center",
  },
  summarySettingValue: {
    color: activePalette.textSecondary,
    fontSize: 14,
    lineHeight: 21,
    paddingLeft: 2,
  },
  settingInlineInput: {
    color: screenColors.text,
    fontSize: 20,
    minHeight: 60,
    paddingVertical: 0, fontWeight: '700', },
  settingInlineInputMultiline: {
    minHeight: 60,
    textAlignVertical: "top", fontSize: 20, fontWeight: '700', },
  bottomSheetOverlay: {
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    flex: 1,
    justifyContent: "flex-end",
  },
  bottomSheetBackdrop: {
    flex: 1,
  },
  bottomSheet: {
    backgroundColor: activePalette.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: "88%",
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  bottomSheetHandle: {
    alignSelf: "center",
    backgroundColor: activePalette.textMuted,
    borderRadius: 999,
    height: 5,
    marginBottom: 12,
    width: 48,
  },
  bottomSheetHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  bottomSheetTitle: {
    color: screenColors.text,
    fontSize: 18,
    fontWeight: "700",
  },
  bottomSheetContent: {
    gap: 14,
    paddingBottom: 12,
  },
  sheetSection: {
    gap: 8,
  },
  sheetSectionLabel: {
    color: activePalette.textSecondary,
    fontSize: 13,
    fontWeight: "700",
  },
  sheetSectionCard: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 18,
    borderWidth: 1,
    gap: 10,
    padding: 14,
  },
  sheetFieldLabel: {
    color: activePalette.text,
  },
  trackingPanelDescription: {
    color: activePalette.textSecondary,
    fontSize: 13,
    lineHeight: 18,
  },
  trackingChips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  trackingChip: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  trackingChipSelected: {
    backgroundColor: activePalette.primary,
    borderColor: activePalette.primary,
  },
  trackingChipText: {
    color: activePalette.text,
    fontSize: 12,
    fontWeight: "600",
  },
  trackingChipTextSelected: {
    color: activePalette.text,
  },
  trackingConfigBlock: {
    gap: 10,
  },
  trackingConfigTitle: {
    color: screenColors.text,
    fontSize: 14,
    fontWeight: "600",
  },
  trackingConfigHint: {
    color: activePalette.textSecondary,
    fontSize: 13,
    lineHeight: 18,
  },
  summaryBox: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
  },
  summaryText: {
    color: activePalette.textSecondary,
    fontSize: 14,
    lineHeight: 21,
  },
  sheetErrorText: {
    color: activePalette.danger,
    fontSize: 13,
    fontWeight: "600",
  },
  bottomSheetActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 4,
  },
  editorSheetBody: {
    gap: 14,
  },
  editorSheetInput: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 14,
    borderWidth: 1,
    color: screenColors.text,
    fontSize: 20,
    minHeight: 60,
    paddingHorizontal: 14,
    paddingVertical: 14, fontWeight: '700', },
  editorSheetInputMultiline: {
    minHeight: 140,
    textAlignVertical: "top", fontSize: 20, fontWeight: '700', },
  bottomSheetSecondaryButton: {
    alignItems: "center",
    backgroundColor: activePalette.surface,
    borderRadius: 14,
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  bottomSheetSecondaryText: {
    color: activePalette.textSecondary,
    fontSize: 14,
    fontWeight: "700",
  },
  bottomSheetPrimaryButton: {
    alignItems: "center",
    backgroundColor: activePalette.primary,
    borderRadius: 14,
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  bottomSheetPrimaryText: {
    color: activePalette.text,
    fontSize: 14,
    fontWeight: "700",
  },
  titleRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 14,
    minHeight: 62,
    paddingHorizontal: 16,
  },
  circle: {
    borderColor: screenColors.subtle,
    borderRadius: 999,
    borderWidth: 2,
    height: 22,
    width: 22,
  },
  title: {
    color: screenColors.text,
    flex: 1,
    fontSize: 28,
    fontWeight: "500",
  },
  inlineAction: {
    alignItems: "center",
    borderBottomColor: screenColors.divider,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    gap: 14,
    minHeight: 54,
    paddingHorizontal: 16,
  },
  inlineActionText: {
    color: screenColors.subtle,
    fontSize: 15,
  },
  stepsBlock: {
    borderBottomColor: screenColors.divider,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 10,
    paddingBottom: 14,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  stepRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
  },
  stepDot: {
    backgroundColor: activePalette.textMuted,
    borderRadius: 999,
    height: 6,
    width: 6,
  },
  stepText: {
    color: screenColors.text,
    fontSize: 14,
  },
  rowWithPopover: {
    position: "relative",
    zIndex: 1,
  },
  durationBadgeRow: {
    paddingHorizontal: 14,
    paddingTop: 2,
  },
  durationBadge: {
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  durationBadgeMuted: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
  },
  durationBadgeText: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "600",
  },
  durationBadgeTextMuted: {
    color: activePalette.textMuted,
  },
  rowWithPopoverActive: {
    elevation: 60,
    zIndex: 60,
  },
  popoverInline: {
    left: 40,
    position: "absolute",
    top: 46,
    elevation: 70,
    zIndex: 70,
  },
  popover: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 10,
    borderWidth: 1,
    overflow: "hidden",
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.28,
    shadowRadius: 20,
    width: 236,
    elevation: 70,
    zIndex: 70,
  },
  popoverSheetList: {
    borderColor: activePalette.border,
    borderRadius: 14,
    borderWidth: 1,
    overflow: "hidden",
  },
  weekdayChipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  weekdayChip: {
    alignItems: "center",
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: "center",
    minWidth: 44,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  weekdayChipSelected: {
    backgroundColor: activePalette.primary,
    borderColor: activePalette.primary,
  },
  weekdayChipText: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "700",
  },
  weekdayChipTextSelected: {
    color: activePalette.text,
  },
  popoverItem: {
    alignItems: "center",
    borderBottomColor: activePalette.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    gap: 12,
    minHeight: 48,
    paddingHorizontal: 14,
  },
  popoverLabel: {
    color: screenColors.text,
    flex: 1,
    fontSize: 13,
  },
  detailRow: {
    alignItems: "center",
    borderBottomColor: screenColors.divider,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    justifyContent: "space-between",
    minHeight: 56,
    paddingHorizontal: 16,
  },
  detailLeft: {
    alignItems: "center",
    flex: 1,
    flexDirection: "row",
    gap: 14,
    paddingRight: 12,
  },
  detailCopy: {
    flex: 1,
    gap: 2,
  },
  detailLabel: {
    color: screenColors.text,
    fontSize: 15,
  },
  detailValue: {
    color: screenColors.subtle,
    fontSize: 12,
  },
  noteBlock: {
    minHeight: 180,
    paddingHorizontal: 16,
    paddingTop: 18,
  },
  noteText: {
    color: screenColors.text,
    fontSize: 15,
  },
  noteInlineEditor: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 10,
  },
  noteInlineInput: {
    color: screenColors.text,
    flex: 1,
    fontSize: 20,
    minHeight: 120,
    paddingVertical: 0,
    textAlignVertical: "top", fontWeight: '700', },
  inlineCheckButton: {
    paddingTop: 2,
  },
  inlineHelperText: {
    color: screenColors.subtle,
    fontSize: 12,
    lineHeight: 18,
    paddingHorizontal: 16,
    paddingTop: 2,
  },
  pointageCalculationSettingsCard: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 16,
    borderWidth: 1,
    gap: 14,
    marginHorizontal: 16,
    padding: 14,
  },
  durationPickerRow: {
    flexDirection: "row",
    gap: 12,
    maxHeight: 260,
  },
  durationPickerColumn: {
    flex: 1,
  },
  durationPickerOption: {
    alignItems: "center",
    backgroundColor: activePalette.surface,
    borderRadius: 14,
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  durationPickerOptionSelected: {
    backgroundColor: activePalette.primary,
  },
  durationPickerOptionText: {
    color: screenColors.text,
    fontSize: 15,
    fontWeight: "600",
  },
  durationPickerOptionTextSelected: {
    color: activePalette.primaryText,
  },
  notePlaceholder: {
    color: screenColors.subtle,
  },
  metaBlock: {
    alignItems: "center",
    borderTopColor: screenColors.divider,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    justifyContent: "space-between",
    minHeight: 40,
    paddingHorizontal: 16,
  },
  metaText: {
    color: screenColors.subtle,
    fontSize: 12,
  },
  summaryCard: {
    backgroundColor: screenColors.surfaceMuted,
    borderRadius: 16,
    gap: 6,
    marginHorizontal: 16,
    marginTop: 16,
    padding: 16,
  },
  summaryLabel: {
    color: screenColors.subtle,
    fontSize: 12,
    textTransform: "uppercase",
  },
  summaryValue: {
    color: screenColors.text,
    fontSize: 18,
    fontWeight: "700",
  },
  summaryCaption: {
    color: screenColors.subtle,
    fontSize: 13,
    lineHeight: 18,
  },
  floatingSaveButton: {
    alignItems: "center",
    backgroundColor: activePalette.primary,
    borderRadius: 999,
    height: 54,
    justifyContent: "center",
    position: "absolute",
    right: 18,
    width: 54,
    zIndex: 20,
  },
  saveModalOverlay: {
    backgroundColor: "rgba(7, 10, 14, 0.48)",
    flex: 1,
    justifyContent: "flex-end",
    paddingHorizontal: 0,
  },
  saveModalOverlayNested: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 40,
    elevation: 40,
  },
  saveModalBackdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  saveModalCard: {
    backgroundColor: activePalette.surfaceSecondary,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    gap: 14,
    paddingHorizontal: 18,
    paddingTop: 18,
  },
  saveModalCardPointage: {
    backgroundColor: activePalette.background,
  },
  saveModalCardLarge: {
    maxHeight: "97%",
    minHeight: "97%",
    justifyContent: "center",
  },
  saveModalCardFullPage: {
    maxHeight: "100%",
    minHeight: "100%",
  },
  saveModalFloatingCloseButton: {
    alignItems: "center",
    backgroundColor: "rgba(21, 26, 34, 0.96)",
    borderColor: activePalette.border,
    borderRadius: 999,
    borderWidth: 1,
    height: 44,
    justifyContent: "center",
    position: "absolute",
    width: 44,
    zIndex: 20,
  },
  notePromptCard: {
    backgroundColor: activePalette.surfaceSecondary,
    borderRadius: 22,
    gap: 14,
    marginHorizontal: 4,
    maxHeight: "99%",
    minHeight: "86%",
    paddingHorizontal: 10,
    paddingTop: 10,
  },
  listCalculatedReportScrollContent: {
    flexGrow: 1,
    justifyContent: "flex-end",
  },
  listCalculatedReportSheet: {
    backgroundColor: activePalette.background,
    borderColor: activePalette.border,
    borderRadius: 28,
    borderWidth: 1,
    gap: 12,
    marginHorizontal: 4,
    paddingHorizontal: 12,
    paddingTop: 12,
  },
  listCalculatedReportSheetCompact: {
    gap: 10,
    paddingHorizontal: 10,
  },
  listCalculatedReportTopRow: {
    alignItems: "flex-start",
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  listCalculatedReportHeader: {
    alignItems: "center",
    flex: 1,
    flexDirection: "row",
    gap: 12,
    minWidth: 0,
  },
  listCalculatedReportSingleHeaderSpacer: {
    flex: 1,
  },
  listCalculatedReportHeaderIcon: {
    alignItems: "center",
    backgroundColor: "rgba(126, 226, 140, 0.12)",
    borderColor: "rgba(126, 226, 140, 0.28)",
    borderRadius: 14,
    borderWidth: 1,
    height: 40,
    justifyContent: "center",
    width: 40,
  },
  listCalculatedReportHeaderCopy: {
    flex: 1,
    gap: 2,
    minWidth: 0,
  },
  listCalculatedReportHeaderTitle: {
    color: activePalette.text,
    fontSize: 18,
    fontWeight: "900",
  },
  listCalculatedReportHeaderSubtitle: {
    color: activePalette.textSecondary,
    fontSize: 13,
    fontWeight: "600",
  },
  listCalculatedReportCloseButton: {
    alignItems: "center",
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 999,
    borderWidth: 1,
    height: 42,
    justifyContent: "center",
    width: 42,
  },
  listCalculatedReportHeroCard: {
    backgroundColor: activePalette.surface,
    borderColor: "rgba(126, 226, 140, 0.28)",
    borderRadius: 20,
    borderWidth: 1,
    gap: 12,
    padding: 14,
  },
  listCalculatedReportHeroCardCompact: {
    gap: 10,
    padding: 12,
  },
  listCalculatedReportHeroEyebrow: {
    color: activePalette.primary,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.4,
    textAlign: "center",
  },
  listCalculatedReportHeroValueRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
  },
  listCalculatedReportHeroBadge: {
    alignItems: "center",
    backgroundColor: activePalette.success,
    borderRadius: 999,
    height: 38,
    justifyContent: "center",
    width: 38,
  },
  listCalculatedReportHeroValueCopy: {
    flex: 1,
    minWidth: 0,
  },
  listCalculatedReportHeroAmountLine: {
    alignItems: "baseline",
    flexDirection: "row",
    gap: 4,
    justifyContent: "center",
    minWidth: 0,
  },
  listCalculatedReportHeroValue: {
    color: activePalette.text,
    fontSize: 32,
    fontWeight: "900",
    lineHeight: 36,
    letterSpacing: -0.4,
  },
  listCalculatedReportHeroValueCompact: {
    fontSize: 30,
    lineHeight: 34,
  },
  listCalculatedReportHeroCurrency: {
    color: activePalette.text,
    fontSize: 14,
    fontWeight: "700",
  },
  listCalculatedReportHeroBadgeRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "center",
  },
  listCalculatedReportHeroDatePill: {
    alignItems: "center",
    alignSelf: "center",
    backgroundColor: "rgba(126, 226, 140, 0.14)",
    borderRadius: 999,
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  listCalculatedReportHeroDateText: {
    color: activePalette.text,
    fontSize: 12,
    fontWeight: "700",
  },
  listCalculatedReportMetricsRow: {
    flexDirection: "row",
    gap: 8,
  },
  listCalculatedReportMetricsRowCompact: {
    flexWrap: "nowrap",
    gap: 3,
    justifyContent: "space-between",
  },
  listCalculatedReportMetricCard: {
    alignItems: "center",
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 16,
    borderWidth: 1,
    flex: 1,
    gap: 6,
    minHeight: 150,
    padding: 12,
  },
  listCalculatedReportMetricCardCompact: {
    flex: 0,
    flexBasis: "31%",
    flexGrow: 0,
    flexShrink: 0,
    maxWidth: "31%",
    minWidth: 0,
    minHeight: 126,
    padding: 7,
  },
  listCalculatedReportMetricCardRing: {
    justifyContent: "space-between",
    paddingBottom: 10,
  },
  listCalculatedReportMetricCardRingCompact: {
    flex: 0,
    flexBasis: "31%",
    flexGrow: 0,
    flexShrink: 0,
    maxWidth: "31%",
    minWidth: 0,
    minHeight: 126,
    padding: 7,
    paddingBottom: 6,
  },
  listCalculatedReportMetricLabel: {
    alignSelf: "flex-start",
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.4,
  },
  listCalculatedReportMetricLabelCompact: {
    fontSize: 12,
    letterSpacing: 0.2,
  },
  listCalculatedReportMetricIconWrap: {
    alignItems: "center",
    backgroundColor: activePalette.surface,
    borderRadius: 999,
    height: 30,
    justifyContent: "center",
    width: 30,
  },
  listCalculatedReportMetricValue: {
    color: activePalette.text,
    fontSize: 24,
    fontWeight: "900",
    lineHeight: 28,
  },
  listCalculatedReportMetricValueCompact: {
    fontSize: 17,
    lineHeight: 21,
  },
  listCalculatedReportMetricCurrency: {
    color: activePalette.text,
    fontSize: 12,
    fontWeight: "700",
  },
  listCalculatedReportMetricCurrencyCompact: {
    fontSize: 12,
  },
  listCalculatedReportRingWrap: {
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
    position: "relative",
    width: 100,
  },
  listCalculatedReportRingWrapCompact: {
    width: 64,
  },
  listCalculatedReportRingInner: {
    alignItems: "center",
    justifyContent: "center",
    left: 0,
    position: "absolute",
    right: 0,
    top: 0,
    bottom: 18,
  },
  listCalculatedReportRingInnerCompact: {
    bottom: 12,
  },
  listCalculatedReportRingPercent: {
    color: activePalette.text,
    fontSize: 18,
    fontWeight: "900",
    letterSpacing: -0.2,
  },
  listCalculatedReportRingPercentCompact: {
    fontSize: 13,
  },
  listCalculatedReportRingFooter: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "700",
    marginTop: 2,
  },
  listCalculatedReportRingFooterCompact: {
    fontSize: 12,
  },
  listCalculatedReportRhythmRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 10,
    paddingHorizontal: 4,
  },
  listCalculatedReportRhythmRowCompact: {
    gap: 8,
  },
  listCalculatedReportRhythmText: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "600",
    flex: 1,
    minWidth: 0,
  },
  listCalculatedReportRhythmTextLeft: {
    textAlign: "left",
  },
  listCalculatedReportRhythmTextRight: {
    textAlign: "right",
  },
  listCalculatedReportRhythmTextCompact: {
    fontSize: 12,
  },
  listCalculatedReportDetailsCard: {
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 18,
    borderWidth: 1,
    gap: 10,
    padding: 12,
  },
  listCalculatedReportSectionHeader: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
  },
  listCalculatedReportSectionTitle: {
    color: activePalette.text,
    fontSize: 14,
    fontWeight: "800",
  },
  listCalculatedReportDetailsHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 10,
  },
  listCalculatedReportDetailsHeaderLabel: {
    color: activePalette.textMuted,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.3,
  },
  listCalculatedReportDetailsHeaderValue: {
    color: activePalette.textMuted,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.3,
  },
  listCalculatedReportDetailsRows: {
    gap: 12,
  },
  listCalculatedReportDetailRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 10,
  },
  listCalculatedReportDetailLabelRow: {
    alignItems: "center",
    flex: 1,
    flexDirection: "row",
    gap: 10,
    minWidth: 0,
  },
  listCalculatedReportDetailDot: {
    backgroundColor: activePalette.success,
    borderRadius: 999,
    height: 6,
    width: 6,
  },
  listCalculatedReportDetailLabel: {
    color: activePalette.text,
    flex: 1,
    fontSize: 13,
    fontWeight: "700",
    minWidth: 0,
  },
  listCalculatedReportDetailValue: {
    color: activePalette.text,
    flexShrink: 1,
    fontSize: 13,
    fontWeight: "700",
    minWidth: 0,
    textAlign: "right",
  },
  listCalculatedReportDetailValueCompact: {
    fontSize: 12,
  },
  listCalculatedReportEmptyText: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontStyle: "italic",
  },
  listCalculatedReportCommentCard: {
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 18,
    borderWidth: 1,
    gap: 10,
    padding: 12,
  },
  listCalculatedReportCommentLabel: {
    color: activePalette.text,
    fontSize: 13,
    fontWeight: "800",
  },
  listCalculatedReportCommentInput: {
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 16,
    borderWidth: 1,
    color: activePalette.text,
    minHeight: 96,
    paddingHorizontal: 14,
    paddingVertical: 12,
    textAlignVertical: "top", fontSize: 20, fontWeight: '700', },
  listCalculatedReportTitleInput: {
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 16,
    borderWidth: 1,
    color: activePalette.text,
    fontSize: 20,
    minHeight: 60,
    paddingHorizontal: 14,
    paddingVertical: 14, fontWeight: '700', },
  listCalculatedReportPrimaryButton: {
    alignItems: "center",
    backgroundColor: activePalette.primary,
    borderRadius: 18,
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    minHeight: 52,
    paddingHorizontal: 16,
  },
  listCalculatedReportPrimaryButtonText: {
    color: activePalette.primaryContainer,
    fontSize: 14,
    fontWeight: "900",
  },
  listCalculatedReportActionRow: {
    flexDirection: "row",
    gap: 10,
  },
  listCalculatedReportActionButton: {
    alignItems: "center",
    borderRadius: 18,
    flex: 1,
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    minHeight: 52,
    paddingHorizontal: 14,
  },
  listCalculatedReportActionButtonMuted: {
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderWidth: 1,
  },
  listCalculatedReportActionButtonAccent: {
    backgroundColor: activePalette.primary,
  },
  listCalculatedReportActionTextMuted: {
    color: activePalette.gold,
    fontSize: 14,
    fontWeight: "900",
  },
  listCalculatedReportActionTextAccent: {
    color: activePalette.primaryContainer,
    fontSize: 14,
    fontWeight: "900",
  },
  reportingPreviewScrollContent: {
    gap: 12,
    paddingBottom: 4,
  },
  executionSessionSummaryCard: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 20,
    borderWidth: 1,
    gap: 10,
    padding: 14,
  },
  executionSessionSummaryHeader: {
    alignItems: "flex-start",
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  executionSessionSummaryEyebrow: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
  },
  executionSessionSummaryTitle: {
    color: activePalette.text,
    fontSize: 16,
    fontWeight: "800",
    marginTop: 2,
  },
  executionSessionSummaryValueRow: {
    gap: 4,
  },
  executionSessionSummaryValue: {
    color: activePalette.text,
    fontSize: 24,
    fontWeight: "900",
    letterSpacing: -0.3,
  },
  executionSessionSummaryMeta: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "600",
  },
  executionSessionSummaryHint: {
    color: activePalette.textSecondary,
    fontSize: 12,
    lineHeight: 18,
  },
  pointageReportWrap: {
    gap: 10,
  },
  pointageReportCard: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 16,
    borderWidth: 1,
    gap: 10,
    padding: 12,
  },
  pointageReportTitle: {
    color: activePalette.text,
    fontSize: 16,
    fontWeight: "800",
    lineHeight: 20,
  },
  pointageReportMetaCard: {
    alignItems: "center",
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: "row",
    gap: 10,
    justifyContent: "space-between",
    padding: 12,
  },
  pointageReportMetaCopy: {
    flex: 1,
    gap: 2,
  },
  pointageReportMetaLine: {
    color: activePalette.text,
    fontSize: 12,
    fontWeight: "700",
    lineHeight: 17,
  },
  pointageReportMetaLabel: {
    color: activePalette.textSecondary,
    fontWeight: "700",
  },
  pointageReportMetaValue: {
    color: activePalette.text,
    fontWeight: "700",
  },
  pointageReportPercentBadge: {
    alignItems: "center",
    backgroundColor: "rgba(32, 192, 111, 0.16)",
    borderColor: activePalette.primary,
    borderRadius: 999,
    borderWidth: 1,
    height: 48,
    justifyContent: "center",
    width: 48,
  },
  pointageReportPercentBadgeText: {
    color: activePalette.primary,
    fontSize: 12,
    fontWeight: "800",
  },
  pointageReportPrimaryCard: {
    alignItems: "stretch",
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 16,
    borderWidth: 1,
    gap: 10,
    padding: 14,
  },
  pointageReportPrimaryTopRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 14,
  },
  pointageReportPrimaryIconWrap: {
    alignItems: "center",
    backgroundColor: "rgba(32, 192, 111, 0.12)",
    borderRadius: 999,
    height: 54,
    justifyContent: "center",
    width: 54,
  },
  pointageReportPrimaryCopy: {
    flex: 1,
  },
  pointageReportPrimaryValue: {
    color: activePalette.text,
    fontSize: 24,
    fontWeight: "900",
    letterSpacing: -0.4,
  },
  pointageReportPrimaryDelta: {
    color: activePalette.success,
    fontSize: 12,
    fontWeight: "700",
  },
  pointageReportPrimaryLabel: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "600",
    marginTop: 2,
  },
  pointageReportTotalCard: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 16,
    borderWidth: 1,
    gap: 8,
    padding: 12,
  },
  pointageReportTotalHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  pointageReportTotalTextRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
  },
  pointageReportTotalText: {
    color: activePalette.text,
    fontSize: 13,
    fontWeight: "700",
  },
  pointageReportProgressTrack: {
    backgroundColor: activePalette.surface,
    borderRadius: 999,
    height: 6,
    overflow: "hidden",
  },
  pointageReportProgressFill: {
    backgroundColor: activePalette.primary,
    borderRadius: 999,
    height: "100%",
  },
  pointageReportTotalFooter: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 10,
  },
  pointageReportTotalFooterText: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "700",
  },
  pointageReportActionsCard: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 16,
    borderWidth: 1,
    gap: 8,
    padding: 12,
  },
  pointageReportSectionHeader: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
  },
  pointageReportSectionTitle: {
    color: activePalette.text,
    fontSize: 16,
    fontWeight: "800",
  },
  pointageReportActionGroup: {
    gap: 6,
  },
  pointageReportActionGroupHeader: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
  },
  pointageReportActionGroupTitle: {
    color: activePalette.text,
    fontSize: 13,
    fontWeight: "600",
  },
  pointageReportActionRows: {
    gap: 4,
    paddingLeft: 28,
  },
  pointageReportActionRow: {
    alignItems: "baseline",
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 10,
  },
  pointageReportActionLabel: {
    color: activePalette.textSecondary,
    flex: 1,
    fontSize: 12,
    fontWeight: "600",
    lineHeight: 17,
  },
  pointageReportActionValue: {
    fontSize: 12,
    fontWeight: "800",
    lineHeight: 17,
    textAlign: "right",
  },
  pointageReportGroupDivider: {
    backgroundColor: activePalette.surfaceSecondary,
    height: 1,
    marginVertical: 6,
  },
  pointageReportEcartRow: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 12,
    paddingTop: 2,
  },
  pointageReportEcartCopy: {
    flex: 1,
    gap: 4,
  },
  pointageReportEcartTitle: {
    color: activePalette.text,
    fontSize: 15,
    fontWeight: "800",
  },
  pointageReportEcartLine: {
    color: activePalette.text,
    fontSize: 12,
    fontWeight: "600",
  },
  reportingPreviewWrap: {
    gap: 12,
  },
  reportingPreviewMetaCard: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 20,
    borderWidth: 1,
    gap: 10,
    padding: 14,
  },
  reportingPreviewDateRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 6,
  },
  reportingPreviewDateText: {
    color: activePalette.text,
    fontSize: 12,
    fontWeight: "700",
  },
  reportingPreviewTitleRow: {
    alignItems: "flex-start",
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  reportingPreviewTitle: {
    color: activePalette.text,
    fontSize: 16,
    fontWeight: "800",
  },
  reportingPreviewSubtitle: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "600",
    marginTop: 2,
  },
  reportingPreviewPrimaryCard: {
    alignItems: "center",
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 20,
    borderWidth: 1,
    flexDirection: "row",
    gap: 14,
    padding: 16,
  },
  reportingPreviewPrimaryIconWrap: {
    alignItems: "center",
    backgroundColor: "rgba(32, 192, 111, 0.12)",
    borderRadius: 999,
    height: 54,
    justifyContent: "center",
    width: 54,
  },
  reportingPreviewPrimaryCopy: {
    flex: 1,
  },
  reportingPreviewPrimaryValue: {
    color: activePalette.text,
    fontSize: 26,
    fontWeight: "900",
    letterSpacing: -0.4,
  },
  reportingPreviewPrimaryDelta: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "700",
  },
  reportingPreviewPrimaryLabel: {
    color: activePalette.textSecondary,
    fontSize: 13,
    fontWeight: "600",
    marginTop: 2,
  },
  reportingPreviewTotalCard: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 20,
    borderWidth: 1,
    gap: 10,
    padding: 14,
  },
  reportingPreviewTotalHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  reportingPreviewTotalTextRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
  },
  reportingPreviewTotalText: {
    color: activePalette.text,
    fontSize: 14,
    fontWeight: "700",
  },
  reportingPreviewProgressTrack: {
    backgroundColor: activePalette.surface,
    borderRadius: 999,
    height: 6,
    overflow: "hidden",
  },
  reportingPreviewProgressFill: {
    backgroundColor: activePalette.primary,
    borderRadius: 999,
    height: "100%",
  },
  reportingPreviewProgressSegment: {
    borderRadius: 999,
    bottom: 0,
    position: "absolute",
    top: 0,
  },
  reportingPreviewProgressSegmentGood: {
    backgroundColor: activePalette.primary,
    left: 0,
  },
  reportingPreviewProgressSegmentLate: {
    backgroundColor: activePalette.danger,
    left: 0,
  },
  reportingPreviewProgressSegmentOverflow: {
    backgroundColor: activePalette.gold,
  },
  reportingPreviewProgressBoundary: {
    backgroundColor: activePalette.text,
    borderRadius: 999,
    bottom: -2,
    marginLeft: -1,
    opacity: 0.95,
    position: "absolute",
    top: -2,
    width: 2,
  },
  reportingPreviewSectionHeader: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
  },
  reportingPreviewSectionTitle: {
    color: activePalette.text,
    fontSize: 13,
    fontWeight: "700",
  },
  reportingPreviewTwoColGrid: {
    flexDirection: "row",
    gap: 12,
  },
  reportingPreviewMetricCard: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 18,
    borderWidth: 1,
    flex: 1,
    minWidth: 0,
    gap: 8,
    padding: 12,
  },
  reportingPreviewMetricHeader: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 8,
  },
  reportingPreviewMetricTitle: {
    color: activePalette.text,
    fontSize: 13,
    fontWeight: "800",
    flexShrink: 1,
    flexWrap: "wrap",
    lineHeight: 18,
    minWidth: 0,
  },
  reportingPreviewMetricLine: {
    color: activePalette.textSecondary,
    fontSize: 12,
    lineHeight: 18,
    flexShrink: 1,
    flexWrap: "wrap",
    minWidth: 0,
  },
  reportingPreviewLinesCard: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 20,
    borderWidth: 1,
    gap: 10,
    padding: 14,
  },
  reportingPreviewLineText: {
    color: activePalette.textSecondary,
    fontSize: 12,
    lineHeight: 18,
  },
  reportingPreviewEmptyText: {
    color: activePalette.textSecondary,
    fontSize: 12,
  },
  chronocomptaDashboard: {
    gap: 12,
  },
  valueDashboard: {
    gap: 14,
  },
  valueDashboardHeaderRow: {
    alignItems: "flex-start",
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  valueDashboardHeaderCopy: {
    flex: 1,
    minWidth: 0,
  },
  valueDashboardTopBar: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 12,
    justifyContent: "space-between",
  },
  valueDashboardTitle: {
    color: activePalette.text,
    fontSize: 24,
    fontWeight: "900",
    letterSpacing: -0.3,
    lineHeight: 28,
  },
  valueDashboardSubtitle: {
    color: activePalette.textMuted,
    fontSize: 13,
    fontWeight: "700",
    lineHeight: 16,
    marginTop: 2,
  },
  valueDashboardMenuButton: {
    alignItems: "center",
    backgroundColor: "transparent",
    borderWidth: 0,
    height: 24,
    justifyContent: "center",
    width: 24,
  },
  valueDashboardTopActions: {
    flexDirection: "row",
    gap: 8,
  },
  valueDashboardTopActionButton: {
    alignItems: "center",
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 14,
    borderWidth: 1,
    height: 38,
    justifyContent: "center",
    width: 38,
  },
  valueDashboardTopActionIconWrap: {
    alignItems: "center",
    justifyContent: "center",
  },
  valueDashboardTopActionBadge: {
    alignItems: "center",
    backgroundColor: activePalette.success,
    borderRadius: 999,
    height: 18,
    justifyContent: "center",
    position: "absolute",
    right: -8,
    top: -8,
    width: 18,
  },
  valueDashboardTopActionBadgeText: {
    color: activePalette.text,
    fontSize: 12,
    fontWeight: "800",
  },
  valueDashboardDatePill: {
    alignSelf: "flex-start",
    alignItems: "center",
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  valueDashboardDatePillText: {
    color: activePalette.text,
    fontSize: 12,
    fontWeight: "700",
  },
  valueDashboardMetricsCard: {
    alignItems: "stretch",
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 20,
    borderWidth: 1,
    flexDirection: "row",
    overflow: "hidden",
    paddingHorizontal: 6,
    paddingVertical: 12,
  },
  valueDashboardMetricItem: {
    flex: 1,
    gap: 4,
    minWidth: 0,
    paddingHorizontal: 8,
  },
  valueDashboardMetricDivider: {
    backgroundColor: activePalette.surfaceSecondary,
    width: 1,
  },
  valueDashboardMetricLabel: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.2,
    lineHeight: 16,
    textTransform: "uppercase",
  },
  valueDashboardMetricLabelAccent: {
    color: activePalette.primary,
  },
  valueDashboardMetricValue: {
    color: activePalette.text,
    fontSize: 18,
    fontWeight: "900",
    lineHeight: 20,
  },
  valueDashboardMetricCurrency: {
    color: activePalette.text,
    fontSize: 12,
    fontWeight: "700",
  },
  valueDashboardRhythmStrip: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 10,
  },
  valueDashboardRhythmStripText: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "700",
  },
  valueDashboardRhythmStripTextGood: {
    color: activePalette.primary,
  },
  valueDashboardRhythmStripTextLate: {
    color: activePalette.danger,
  },
  valueDashboardChartPlot: {
    height: 164,
    position: "relative",
  },
  valueDashboardChartColumns: {
    alignItems: "flex-end",
    bottom: 0,
    flexDirection: "row",
    gap: 0,
    left: 34,
    position: "absolute",
    right: 10,
    top: 0,
  },
  valueDashboardChartColumn: {
    alignItems: "center",
    flex: 1,
    justifyContent: "flex-end",
    minWidth: 0,
  },
  valueDashboardChartSpacer: {
    flex: 1,
  },
  valueDashboardChartLabel: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "700",
    lineHeight: 16,
  },
  valueDashboardChartLabelActive: {
    color: activePalette.success,
  },
  valueDashboardHeroCard: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 26,
    borderWidth: 1,
    gap: 12,
    padding: 16,
    shadowColor: "#000000",
    shadowOffset: {
      width: 0,
      height: 10,
    },
    shadowOpacity: 0.22,
    shadowRadius: 16,
  },
  valueDashboardHeroTopRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 16,
  },
  valueDashboardHeroCopy: {
    flex: 1,
    gap: 8,
    minWidth: 0,
  },
  valueDashboardHeroBadge: {
    alignItems: "center",
    backgroundColor: activePalette.primary,
    borderColor: "rgba(68,218,111,0.34)",
    borderRadius: 999,
    borderWidth: 1,
    height: 44,
    justifyContent: "center",
    width: 44,
  },
  valueDashboardHeroLabel: {
    color: activePalette.primary,
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 0.7,
    lineHeight: 16,
  },
  valueDashboardHeroAmountRow: {
    alignItems: "baseline",
    flexDirection: "row",
    flexWrap: "nowrap",
    gap: 8,
  },
  valueDashboardHeroAmount: {
    color: activePalette.text,
    fontSize: 38,
    fontWeight: "900",
    letterSpacing: -1.1,
    lineHeight: 40,
  },
  valueDashboardHeroCurrency: {
    color: activePalette.text,
    fontSize: 18,
    fontWeight: "800",
    lineHeight: 20,
  },
  valueDashboardHeroTrack: {
    backgroundColor: activePalette.surface,
    borderRadius: 999,
    height: 6,
    overflow: "hidden",
    width: "100%",
  },
  valueDashboardHeroFill: {
    backgroundColor: activePalette.primary,
    borderRadius: 999,
    height: "100%",
  },
  valueDashboardStatsRow: {
    flexDirection: "row",
    gap: 8,
  },
  valueDashboardStatCard: {
    backgroundColor: activePalette.surface,
    borderColor: "rgba(90,140,255,0.16)",
    borderRadius: 18,
    borderWidth: 1,
    flex: 1,
    gap: 4,
    minWidth: 0,
    padding: 12,
  },
  valueDashboardStatLabel: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.3,
    lineHeight: 16,
    textTransform: "uppercase",
  },
  valueDashboardStatValue: {
    color: activePalette.text,
    fontSize: 18,
    fontWeight: "900",
    lineHeight: 20,
  },
  valueDashboardStatCurrency: {
    color: activePalette.text,
    fontSize: 12,
    fontWeight: "700",
  },
  valueDashboardRhythmCard: {
    backgroundColor: activePalette.surface,
    borderColor: "rgba(68,218,111,0.32)",
    borderRadius: 20,
    borderWidth: 1,
    padding: 14,
  },
  valueDashboardRhythmRow: {
    alignItems: "stretch",
    flexDirection: "row",
  },
  valueDashboardRhythmCell: {
    flex: 1,
    gap: 4,
    minWidth: 0,
    paddingHorizontal: 6,
  },
  valueDashboardRhythmDivider: {
    backgroundColor: activePalette.surfaceSecondary,
    width: 1,
  },
  valueDashboardRhythmLabel: {
    color: activePalette.success,
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 0.3,
    lineHeight: 16,
    textTransform: "uppercase",
  },
  valueDashboardRhythmLabelGood: {
    color: activePalette.primary,
  },
  valueDashboardRhythmLabelLate: {
    color: activePalette.danger,
  },
  valueDashboardRhythmValueRow: {
    alignItems: "center",
    flexDirection: "row",
    flexWrap: "nowrap",
    gap: 4,
  },
  valueDashboardRhythmValue: {
    color: activePalette.text,
    flexShrink: 1,
    fontSize: 15,
    fontWeight: "900",
    lineHeight: 18,
  },
  valueDashboardRhythmValueGood: {
    color: activePalette.primary,
  },
  valueDashboardRhythmValueLate: {
    color: activePalette.danger,
  },
  valueDashboardRhythmNote: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "600",
    lineHeight: 16,
  },
  valueDashboardChartCard: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 22,
    borderWidth: 1,
    gap: 12,
    padding: 14,
  },
  valueDashboardChartHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  valueDashboardChartHeaderCopy: {
    flex: 1,
    minWidth: 0,
  },
  valueDashboardChartTitle: {
    color: activePalette.text,
    fontSize: 16,
    fontWeight: "800",
  },
  valueDashboardChartModePill: {
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  valueDashboardChartModeText: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "700",
  },
  valueDashboardListCard: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 22,
    borderWidth: 1,
    gap: 12,
    padding: 14,
  },
  valueDashboardListHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  valueDashboardListTitle: {
    color: activePalette.text,
    fontSize: 16,
    fontWeight: "800",
  },
  valueDashboardListHeaderTotal: {
    color: activePalette.primary,
    fontSize: 12,
    fontWeight: "700",
    textAlign: "right",
  },
  valueDashboardListSubtitle: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "600",
    lineHeight: 16,
    marginTop: 2,
  },
  valueDashboardListRows: {
    gap: 10,
  },
  valueDashboardSingleListRows: {
    gap: 4,
  },
  valueDashboardListRow: {
    alignItems: "center",
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
    minHeight: 66,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  valueDashboardListRowLead: {
    alignItems: "center",
    flex: 1,
    flexDirection: "row",
    gap: 10,
    minWidth: 0,
  },
  valueDashboardListIconBubble: {
    alignItems: "center",
    borderRadius: 999,
    height: 40,
    justifyContent: "center",
    width: 40,
  },
  valueDashboardListIconBubbleDone: {
    backgroundColor: "rgba(34, 211, 125, 0.14)",
  },
  valueDashboardListIconBubblePending: {
    backgroundColor: "rgba(90, 166, 255, 0.14)",
  },
  valueDashboardListIconBubbleStarted: {
    backgroundColor: "rgba(245, 158, 11, 0.14)",
  },
  valueDashboardListCopy: {
    flex: 1,
    gap: 6,
    minWidth: 0,
  },
  valueDashboardListRowTitle: {
    color: activePalette.text,
    fontSize: 14,
    fontWeight: "800",
    lineHeight: 18,
  },
  valueDashboardListStatusRow: {
    flexDirection: "row",
    gap: 6,
  },
  valueDashboardListStatusChip: {
    alignSelf: "flex-start",
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  valueDashboardListStatusChipDone: {
    backgroundColor: "rgba(34, 211, 125, 0.12)",
  },
  valueDashboardListStatusChipPending: {
    backgroundColor: "rgba(90, 166, 255, 0.12)",
  },
  valueDashboardListStatusChipStarted: {
    backgroundColor: "rgba(245, 158, 11, 0.12)",
  },
  valueDashboardListStatusText: {
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.4,
  },
  valueDashboardListStatusTextDone: {
    color: activePalette.primary,
  },
  valueDashboardListStatusTextPending: {
    color: activePalette.primary,
  },
  valueDashboardListStatusTextStarted: {
    color: activePalette.gold,
  },
  valueDashboardListTrack: {
    backgroundColor: activePalette.border,
    borderRadius: 999,
    height: 5,
    overflow: "hidden",
    width: "100%",
  },
  valueDashboardListTrackFill: {
    borderRadius: 999,
    height: "100%",
  },
  valueDashboardListRowMeta: {
    alignItems: "flex-end",
    gap: 4,
    justifyContent: "center",
  },
  valueDashboardListRowValue: {
    color: activePalette.text,
    fontSize: 13,
    fontWeight: "800",
  },
  valueDashboardSingleListRow: {
    alignItems: "center",
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
    minHeight: 30,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  valueDashboardSingleListRowLabel: {
    color: activePalette.text,
    flex: 1,
    fontSize: 15,
    fontWeight: "800",
    lineHeight: 19,
    minWidth: 0,
  },
  valueDashboardSingleListRowValue: {
    color: activePalette.text,
    fontSize: 15,
    fontWeight: "800",
    lineHeight: 19,
  },
  valueDashboardLegendRow: {
    alignItems: "center",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    justifyContent: "space-between",
  },
  valueDashboardLegendItem: {
    alignItems: "center",
    flexDirection: "row",
    gap: 6,
  },
  valueDashboardLegendDotPending: {
    backgroundColor: activePalette.primary,
    borderRadius: 999,
    height: 10,
    width: 10,
  },
  valueDashboardLegendDotDone: {
    backgroundColor: activePalette.primary,
    borderRadius: 999,
    height: 10,
    width: 10,
  },
  valueDashboardLegendText: {
    color: activePalette.text,
    fontSize: 12,
    fontWeight: "700",
  },
  valueDashboardLegendUpdate: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "600",
  },
  valueDashboardPrimaryButton: {
    alignItems: "center",
    backgroundColor: activePalette.success,
    borderRadius: 24,
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    minHeight: 52,
    paddingHorizontal: 16,
  },
  valueDashboardPrimaryButtonText: {
    color: "white",
    fontSize: 16,
    fontWeight: "800",
  },
  valueDashboardRingWrap: {
    alignItems: "center",
    height: 118,
    justifyContent: "center",
    position: "relative",
    width: 118,
  },
  valueDashboardRingInner: {
    alignItems: "center",
    justifyContent: "center",
    position: "absolute",
  },
  valueDashboardRingPercent: {
    color: activePalette.primary,
    fontSize: 27,
    fontWeight: "900",
    lineHeight: 30,
  },
  valueDashboardRingLabel: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "700",
    marginTop: 2,
  },
  valueDashboardEmptyText: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontStyle: "italic",
    paddingVertical: 8,
  },
  chronocomptaScopePill: {
    alignItems: "center",
    alignSelf: "center",
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: "row",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  chronocomptaScopeChip: {
    alignItems: "center",
    borderRadius: 999,
    justifyContent: "center",
    minWidth: 0,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  chronocomptaScopeChipActive: {
    backgroundColor: "rgba(68,218,111,0.14)",
  },
  chronocomptaScopeText: {
    color: activePalette.textMuted,
    fontSize: 12,
    fontWeight: "700",
  },
  chronocomptaScopeTextActive: {
    color: activePalette.primary,
  },
  chronocomptaScopeDivider: {
    color: activePalette.info,
    fontSize: 14,
    fontWeight: "700",
  },
  chronocomptaHeroCard: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 18,
    borderWidth: 1,
    gap: 12,
    padding: 14,
    ...cardLook(1),
  },
  chronocomptaHeroHeader: {
    alignItems: "flex-start",
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  chronocomptaHeroTitle: {
    color: activePalette.text,
    flex: 1,
    fontSize: 18,
    fontWeight: "800",
    lineHeight: 22,
  },
  chronocomptaHeroMeta: {
    alignItems: "flex-end",
    gap: 4,
  },
  chronocomptaDayBadge: {
    alignItems: "center",
    backgroundColor: "rgba(68,218,111,0.14)",
    borderColor: "rgba(68,218,111,0.36)",
    borderRadius: 999,
    borderWidth: 1,
    minWidth: 60,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  chronocomptaDayBadgeText: {
    color: activePalette.primary,
    fontSize: 12,
    fontWeight: "800",
  },
  chronocomptaRemainingText: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "600",
    textAlign: "right",
  },
  chronocomptaHeroBody: {
    alignItems: "center",
    flexDirection: "row",
    gap: 14,
  },
  chronocomptaRingWrap: {
    alignItems: "center",
    height: 152,
    justifyContent: "center",
    position: "relative",
    width: 152,
  },
  chronocomptaRingInner: {
    alignItems: "center",
    justifyContent: "center",
    position: "absolute",
  },
  chronocomptaRingValue: {
    color: activePalette.text,
    fontSize: 34,
    fontWeight: "900",
    letterSpacing: -1.1,
    lineHeight: 36,
  },
  chronocomptaRingLabel: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "600",
    marginTop: 4,
  },
  chronocomptaHeroAside: {
    flex: 1,
    gap: 10,
    minWidth: 0,
  },
  chronocomptaHeroPercent: {
    color: activePalette.text,
    fontSize: 22,
    fontWeight: "900",
    lineHeight: 26,
  },
  chronocomptaHeroTotal: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "600",
    marginTop: 4,
  },
  chronocomptaHeroObjective: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "600",
  },
  chronocomptaHeroTrack: {
    backgroundColor: activePalette.surface,
    borderRadius: 999,
    height: 6,
    overflow: "hidden",
    width: "100%",
  },
  chronocomptaHeroFill: {
    backgroundColor: activePalette.primary,
    borderRadius: 999,
    height: "100%",
  },
  chronocomptaStatsRow: {
    flexDirection: "row",
    gap: 8,
  },
  chronocomptaMetricTopCard: {
    minHeight: 132,
    paddingBottom: 14,
    paddingHorizontal: 14,
    paddingTop: 14,
    borderRadius: 24,
    ...cardLook(1),
  },
  chronocomptaMetricCard: {
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 16,
    borderWidth: 1,
    flex: 1,
    minWidth: 0,
    justifyContent: "flex-start",
  },
  chronocomptaMetricHeader: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 8,
  },
  chronocomptaMetricTopIconBubble: {
    borderRadius: 19,
    height: 38,
    width: 38,
  },
  chronocomptaMetricIconBubble: {
    alignItems: "center",
    borderRadius: 13,
    height: 26,
    justifyContent: "center",
    width: 26,
  },
  chronocomptaMetricCopy: {
    flex: 1,
    gap: 0,
    minWidth: 0,
  },
  chronocomptaMetricLabel: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "700",
    lineHeight: 16,
  },
  chronocomptaMetricValue: {
    color: activePalette.text,
    fontSize: 18,
    fontWeight: "900",
    lineHeight: 20,
  },
  chronocomptaMetricValueMuted: {
    color: activePalette.textSecondary,
    fontSize: 18,
    fontWeight: "700",
    lineHeight: 20,
  },
  chronocomptaMetricValueAccent: {
    color: activePalette.primary,
    fontSize: 12,
    fontWeight: "900",
    lineHeight: 14,
  },
  chronocomptaMetricValueRow: {
    alignItems: "baseline",
    flexDirection: "row",
    flexWrap: "nowrap",
    gap: 0,
  },
  chronocomptaMetricTopLabel: {
    color: activePalette.textSecondary,
    fontSize: 14,
    fontWeight: "700",
    lineHeight: 16,
  },
  chronocomptaMetricRatioStack: {
    marginTop: 12,
    gap: 12,
  },
  chronocomptaMetricRatioLine: {
    alignItems: "baseline",
    flexDirection: "row",
    flexWrap: "nowrap",
  },
  chronocomptaMetricRatioPrimary: {
    color: activePalette.text,
    fontSize: 25,
    fontWeight: "900",
    lineHeight: 42,
    letterSpacing: -0.75,
  },
  chronocomptaMetricRatioSeparator: {
    color: activePalette.textSecondary,
    fontSize: 26,
    fontWeight: "700",
    lineHeight: 30,
    marginHorizontal: 0,
  },
  chronocomptaMetricRatioSecondary: {
    color: activePalette.textSecondary,
    fontSize: 20,
    fontWeight: "700",
    lineHeight: 32,
    letterSpacing: -0.22,
  },
  chronocomptaMetricObjective: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "600",
    lineHeight: 13,
  },
  chronocomptaMetricStatusBlock: {
    gap: 6,
    marginTop: 12,
  },
  chronocomptaMetricStatusHeadRow: {
    alignItems: "baseline",
    flexDirection: "row",
    gap: 10,
    justifyContent: "flex-start",
  },
  chronocomptaMetricStatusValue: {
    fontSize: 18,
    fontWeight: "900",
    lineHeight: 21,
    letterSpacing: -0.55,
  },
  chronocomptaMetricStatusValueGood: {
    color: activePalette.primary,
  },
  chronocomptaMetricStatusValueLate: {
    color: activePalette.danger,
  },
  chronocomptaMetricStatusDelta: {
    fontSize: 12,
    fontWeight: "700",
    lineHeight: 14,
    letterSpacing: 0.05,
  },
  chronocomptaMetricStatusDeltaGood: {
    color: activePalette.textSecondary,
  },
  chronocomptaMetricStatusDeltaLate: {
    color: activePalette.danger,
  },
  chronocomptaQuickList: {
    gap: 8,
  },
  chronocomptaQuickRow: {
    alignItems: "center",
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    gap: 10,
    minHeight: 48,
    paddingHorizontal: 12,
    paddingVertical: 10,
    ...cardLook(1),
  },
  chronocomptaQuickIcon: {
    alignItems: "center",
    borderRadius: 14,
    height: 28,
    justifyContent: "center",
    width: 28,
  },
  chronocomptaQuickCopy: {
    flex: 1,
    minWidth: 0,
  },
  chronocomptaQuickTitle: {
    color: activePalette.text,
    fontSize: 12,
    fontWeight: "700",
  },
  chronocomptaQuickValue: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "700",
  },
  chronocomptaChartCard: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 18,
    borderWidth: 1,
    gap: 12,
    padding: 14,
    ...cardLook(1),
  },
  chronocomptaChartHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  chronocomptaChartHeaderCopy: {
    flex: 1,
    gap: 2,
  },
  chronocomptaChartTitle: {
    color: activePalette.text,
    fontSize: 18,
    fontWeight: "900",
    lineHeight: 22,
  },
  chronocomptaChartSubtitle: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "600",
  },
  chronocomptaChartModePill: {
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.surfaceSecondary,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  chronocomptaChartModeText: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "700",
  },
  chronocomptaChartPlot: {
    height: 162,
    justifyContent: "flex-end",
    position: "relative",
    width: "100%",
  },
  chronocomptaChartColumns: {
    flexDirection: "row",
    height: "100%",
    justifyContent: "space-between",
    paddingTop: 6,
    position: "relative",
    zIndex: 1,
  },
  chronocomptaChartColumn: {
    alignItems: "center",
    flex: 1,
    justifyContent: "space-between",
    minWidth: 0,
  },
  chronocomptaChartSpacer: {
    flex: 1,
    minHeight: 70,
  },
  chronocomptaChartValue: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "700",
    lineHeight: 16,
    textAlign: "center",
  },
  chronocomptaChartValueFuture: {
    color: activePalette.textMuted,
  },
  chronocomptaChartValueActive: {
    color: activePalette.text,
  },
  chronocomptaChartLabel: {
    color: activePalette.textMuted,
    fontSize: 12,
    fontWeight: "700",
    lineHeight: 16,
    textAlign: "center",
  },
  chronocomptaChartLabelFuture: {
    color: activePalette.textMuted,
  },
  chronocomptaChartLabelActive: {
    color: activePalette.text,
  },
  chronocomptaPrimaryButton: {
    alignItems: "center",
    alignSelf: "stretch",
    backgroundColor: activePalette.primary,
    borderRadius: 16,
    justifyContent: "center",
    minHeight: 54,
    marginTop: 2,
  },
  chronocomptaPrimaryButtonText: {
    color: activePalette.onAccent,
    fontSize: 16,
    fontWeight: "900",
    letterSpacing: 0.8,
  },
  chronocomptaDashboardCard: {
    backgroundColor: activePalette.background,
    borderColor: activePalette.surfaceSecondary,
    borderRadius: 16,
    borderWidth: 1,
    gap: 12,
    padding: 14,
  },
  chronocomptaDashboardJournalCard: {
    backgroundColor: activePalette.background,
    borderColor: activePalette.surfaceSecondary,
    borderRadius: 16,
    borderWidth: 1,
    gap: 12,
    padding: 14,
  },
  chronocomptaDashboardHeaderRow: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 12,
    justifyContent: "space-between",
  },
  chronocomptaDashboardHeaderTitle: {
    color: activePalette.text,
    flex: 1,
    flexShrink: 1,
    fontSize: 20,
    fontWeight: "900",
    letterSpacing: -0.45,
    lineHeight: 26,
  },
  chronocomptaDashboardHeaderMeta: {
    alignItems: "flex-end",
    gap: 4,
    minWidth: 112,
  },
  chronocomptaDashboardDayPill: {
    alignItems: "center",
    alignSelf: "flex-end",
    backgroundColor: "rgba(32,192,111,0.14)",
    borderColor: "rgba(32,192,111,0.38)",
    borderRadius: 999,
    borderWidth: 1,
    minWidth: 60,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  chronocomptaDashboardDayPillText: {
    color: activePalette.success,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.1,
  },
  chronocomptaDashboardRemainingText: {
    color: activePalette.textMuted,
    fontSize: 12,
    fontWeight: "600",
    textAlign: "right",
  },
  chronocomptaDashboardTopRow: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 10,
    justifyContent: "space-between",
  },
  chronocomptaDashboardTitle: {
    color: activePalette.text,
    flex: 1,
    flexShrink: 1,
    fontSize: 23,
    fontWeight: "900",
    letterSpacing: -0.4,
    lineHeight: 27,
  },
  chronocomptaDashboardBadge: {
    alignItems: "flex-end",
    gap: 2,
    minWidth: 96,
  },
  chronocomptaDashboardBadgeValue: {
    color: activePalette.text,
    fontSize: 14,
    fontWeight: "800",
    textAlign: "right",
  },
  chronocomptaDashboardBadgeMeta: {
    color: activePalette.info,
    fontSize: 12,
    fontWeight: "600",
    textAlign: "right",
  },
  chronocomptaDashboardSummaryRow: {
    alignItems: "center",
    flexDirection: "row",
    marginTop: 1,
    justifyContent: "space-between",
  },
  chronocomptaDashboardSummaryValue: {
    color: activePalette.text,
    flexShrink: 1,
    fontSize: 28,
    fontWeight: "900",
    letterSpacing: -0.6,
    lineHeight: 32,
  },
  chronocomptaDashboardSummaryMain: {
    color: activePalette.primary,
    fontWeight: "900",
  },
  chronocomptaDashboardSummarySuffix: {
    color: activePalette.textSecondary,
    fontSize: 15,
    fontWeight: "800",
  },
  chronocomptaDashboardSummaryPercent: {
    color: activePalette.text,
    fontSize: 15,
    fontWeight: "800",
  },
  chronocomptaDashboardProgressTrack: {
    backgroundColor: activePalette.info,
    borderRadius: 999,
    height: 7,
    overflow: "hidden",
  },
  chronocomptaDashboardProgressFill: {
    backgroundColor: activePalette.primary,
    borderRadius: 999,
    height: "100%",
  },
  chronocomptaDashboardChartWrap: {
    alignItems: "flex-end",
    flexDirection: "row",
    gap: 10,
    height: 158,
    justifyContent: "space-between",
    paddingTop: 4,
  },
  chronocomptaDashboardChartColumn: {
    alignItems: "center",
    flex: 1,
    gap: 6,
    height: "100%",
    justifyContent: "flex-end",
  },
  chronocomptaDashboardChartValue: {
    color: activePalette.text,
    fontSize: 12,
    fontWeight: "700",
    minHeight: 15,
  },
  chronocomptaDashboardChartLabel: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "700",
    lineHeight: 16,
    textAlign: "center",
  },
  chronocomptaDashboardChartLabelActive: {
    color: activePalette.text,
  },
  chronocomptaDashboardFooter: {
    flexDirection: "row",
    gap: 10,
    marginTop: 2,
  },
  chronocomptaDashboardButton: {
    alignItems: "center",
    borderRadius: 10,
    flex: 1,
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    minHeight: 42,
    paddingHorizontal: 12,
  },
  chronocomptaDashboardButtonSecondary: {
    backgroundColor: activePalette.background,
    borderColor: activePalette.border,
    borderWidth: 1,
  },
  chronocomptaDashboardButtonPrimary: {
    backgroundColor: activePalette.success,
  },
  chronocomptaDashboardButtonText: {
    color: activePalette.text,
    fontSize: 12,
    fontWeight: "800",
  },
  chronocomptaDashboardButtonTextDark: {
    color: activePalette.onAccent,
  },
  chronocomptaDashboardDivider: {
    backgroundColor: activePalette.surfaceSecondary,
    height: 1,
  },
  chronocomptaDashboardMetricsGrid: {
    borderColor: activePalette.border,
    borderRadius: 14,
    borderWidth: 1,
    overflow: "hidden",
  },
  chronocomptaDashboardMetricsRow: {
    flexDirection: "row",
  },
  chronocomptaDashboardMetricCell: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 10,
    paddingVertical: 12,
  },
  chronocomptaDashboardMetricHeader: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 10,
  },
  chronocomptaDashboardMetricIconBubble: {
    alignItems: "center",
    borderRadius: 18,
    height: 36,
    justifyContent: "center",
    width: 36,
  },
  chronocomptaDashboardMetricIconBubbleGreen: {
    backgroundColor: "rgba(32,192,111,0.14)",
  },
  chronocomptaDashboardMetricIconBubbleRed: {
    backgroundColor: "rgba(255,94,87,0.14)",
  },
  chronocomptaDashboardMetricIconBubbleBlue: {
    backgroundColor: "rgba(70,163,255,0.14)",
  },
  chronocomptaDashboardMetricCopy: {
    flex: 1,
    gap: 2,
    minWidth: 0,
  },
  chronocomptaDashboardMetricTitle: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "700",
    lineHeight: 15,
  },
  chronocomptaDashboardMetricValue: {
    color: activePalette.text,
    fontSize: 17,
    fontWeight: "900",
    lineHeight: 21,
  },
  chronocomptaDashboardMetricValueMuted: {
    color: activePalette.textSecondary,
    fontSize: 14,
    fontWeight: "800",
  },
  chronocomptaDashboardMetricValueRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 6,
  },
  chronocomptaDashboardMetricStatusRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
    justifyContent: "space-between",
  },
  chronocomptaDashboardMetricStatusValue: {
    fontSize: 16,
    fontWeight: "900",
    lineHeight: 20,
  },
  chronocomptaDashboardMetricStatusValueGood: {
    color: activePalette.success,
  },
  chronocomptaDashboardMetricStatusValueLate: {
    color: activePalette.danger,
  },
  chronocomptaDashboardMiniBadgeRed: {
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: "rgba(255,94,87,0.14)",
    borderColor: "rgba(255,94,87,0.28)",
    borderRadius: 999,
    borderWidth: 1,
    minWidth: 34,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  chronocomptaDashboardMiniBadgeGreen: {
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: "rgba(32,192,111,0.12)",
    borderColor: "rgba(32,192,111,0.24)",
    borderRadius: 999,
    borderWidth: 1,
    minWidth: 42,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  chronocomptaDashboardMiniBadgeText: {
    color: activePalette.success,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.1,
    textAlign: "center",
  },
  chronocomptaDashboardMiniBadgeTextRed: {
    color: activePalette.danger,
  },
  chronocomptaDashboardMetricNextRow: {
    alignItems: "center",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  chronocomptaDashboardMetricValueAccent: {
    color: activePalette.success,
    fontSize: 16,
    fontWeight: "900",
    lineHeight: 20,
  },
  chronocomptaDashboardMetricValueSmall: {
    color: activePalette.text,
    fontSize: 12,
    fontWeight: "700",
    lineHeight: 16,
  },
  chronocomptaDashboardMetricDividerVertical: {
    backgroundColor: activePalette.surfaceSecondary,
    width: 1,
  },
  chronocomptaDashboardMetricDividerHorizontal: {
    backgroundColor: activePalette.surfaceSecondary,
    height: 1,
  },
  chronocomptaDashboardJournalHeader: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 12,
    justifyContent: "space-between",
  },
  chronocomptaDashboardJournalCopy: {
    flex: 1,
    gap: 2,
  },
  chronocomptaDashboardJournalTitle: {
    color: activePalette.text,
    fontSize: 18,
    fontWeight: "900",
    lineHeight: 22,
  },
  chronocomptaDashboardJournalSubtitle: {
    color: activePalette.textMuted,
    fontSize: 12,
    fontWeight: "600",
  },
  chronocomptaDashboardJournalModePill: {
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.surfaceSecondary,
    borderRadius: 11,
    borderWidth: 1,
    flexDirection: "row",
    gap: 6,
    justifyContent: "center",
    minWidth: 82,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  chronocomptaDashboardJournalModeText: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "700",
  },
  chronocomptaDashboardBarTrack: {
    alignItems: "stretch",
    backgroundColor: activePalette.info,
    borderRadius: 12,
    height: 80,
    justifyContent: "flex-end",
    overflow: "hidden",
    position: "relative",
    width: 24,
  },
  chronocomptaDashboardBarFill: {
    backgroundColor: activePalette.info,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
    bottom: 6,
    left: 0,
    position: "absolute",
    right: 0,
  },
  chronocomptaDashboardBarCap: {
    backgroundColor: activePalette.success,
    borderBottomLeftRadius: 12,
    borderBottomRightRadius: 12,
    bottom: 0,
    height: 6,
    left: 0,
    position: "absolute",
    right: 0,
  },
  chronocomptaDashboardButtonTextSecondary: {
    color: activePalette.success,
    fontSize: 13,
    fontWeight: "800",
  },
  chronocomptaDashboardButtonTextPrimary: {
    color: activePalette.onAccent,
    fontSize: 13,
    fontWeight: "800",
  },
  chronocomptaHeroTopRow: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 12,
    justifyContent: "space-between",
  },
  chronocomptaHeroCopy: {
    flex: 1,
    gap: 6,
  },
  chronocomptaHeroBadge: {
    alignSelf: "flex-start",
    alignItems: "center",
    backgroundColor: "rgba(32,192,111,0.12)",
    borderColor: "rgba(32,192,111,0.32)",
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  chronocomptaHeroBadgeText: {
    color: activePalette.primary,
    fontSize: 13,
    fontWeight: "700",
  },
  chronocomptaHeroSubtitle: {
    color: activePalette.textSecondary,
    fontSize: 15,
    fontWeight: "500",
  },
  chronocomptaHeroTargetPill: {
    alignItems: "center",
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 20,
    borderWidth: 1,
    gap: 2,
    minWidth: 92,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  chronocomptaHeroTargetValue: {
    color: activePalette.text,
    fontSize: 22,
    fontWeight: "900",
  },
  chronocomptaHeroTargetLabel: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "600",
  },
  chronocomptaSessionCard: {
    alignItems: "center",
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 20,
    borderWidth: 1,
    flexDirection: "row",
    gap: 12,
    padding: 14,
  },
  chronocomptaSessionIconWrap: {
    alignItems: "center",
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: "rgba(32,192,111,0.24)",
    borderRadius: 14,
    borderWidth: 1,
    height: 44,
    justifyContent: "center",
    width: 44,
  },
  chronocomptaSessionCopy: {
    flex: 1,
    gap: 6,
  },
  chronocomptaSessionTitle: {
    color: activePalette.text,
    fontSize: 16,
    fontWeight: "700",
  },
  chronocomptaSessionMetaRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
  },
  chronocomptaSessionCounter: {
    color: activePalette.text,
    fontSize: 26,
    fontWeight: "900",
    minWidth: 20,
  },
  chronocomptaSessionMeta: {
    color: activePalette.textSecondary,
    flexShrink: 1,
    fontSize: 13,
    fontWeight: "600",
  },
  chronocomptaSessionButton: {
    alignItems: "center",
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: "rgba(32,192,111,0.26)",
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    minHeight: 44,
    paddingHorizontal: 14,
  },
  chronocomptaSessionButtonText: {
    color: activePalette.text,
    fontSize: 14,
    fontWeight: "700",
  },
  chronocomptaProgressCard: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 20,
    borderWidth: 1,
    gap: 10,
    padding: 14,
  },
  chronocomptaProgressHeaderRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  chronocomptaProgressTitle: {
    color: activePalette.text,
    fontSize: 16,
    fontWeight: "800",
  },
  chronocomptaProgressTargetText: {
    color: activePalette.textSecondary,
    fontSize: 16,
    fontWeight: "800",
  },
  chronocomptaProgressValueRow: {
    gap: 2,
  },
  chronocomptaProgressCurrentValue: {
    color: activePalette.primary,
    fontSize: 24,
    fontWeight: "900",
  },
  chronocomptaProgressTargetSub: {
    color: activePalette.textSecondary,
    fontSize: 13,
    fontWeight: "600",
  },
  chronocomptaProgressBarTrack: {
    backgroundColor: activePalette.surface,
    borderRadius: 999,
    height: 12,
    justifyContent: "center",
    overflow: "hidden",
  },
  chronocomptaProgressBarFill: {
    backgroundColor: activePalette.primary,
    borderRadius: 999,
    height: "100%",
  },
  chronocomptaProgressMarker: {
    backgroundColor: activePalette.success,
    height: 24,
    marginLeft: -1,
    position: "absolute",
    top: -6,
    width: 4,
  },
  chronocomptaMetricGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  chronocomptaMetricCardAccent: {
    backgroundColor: activePalette.surface,
    borderColor: "rgba(52, 208, 125, 0.45)",
  },
  chronocomptaMetricIconRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
  },
  chronocomptaMetricHeadline: {
    color: activePalette.text,
    fontSize: 18,
    fontWeight: "900",
    lineHeight: 22,
  },
  chronocomptaChartHeaderRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  chronocomptaChartTabs: {
    flexDirection: "row",
    gap: 8,
  },
  chronocomptaChartTab: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  chronocomptaChartTabActive: {
    backgroundColor: activePalette.surface,
    borderColor: "rgba(52, 208, 125, 0.45)",
  },
  chronocomptaChartTabText: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "700",
  },
  chronocomptaChartTabTextActive: {
    color: activePalette.primary,
  },
  chronocomptaChartBars: {
    alignItems: "flex-end",
    flexDirection: "row",
    gap: 12,
    height: 260,
    justifyContent: "space-between",
  },
  chronocomptaChartBarWrap: {
    alignItems: "center",
    flex: 1,
    gap: 8,
    height: "100%",
    justifyContent: "flex-end",
  },
  chronocomptaChartBarValue: {
    color: activePalette.text,
    fontSize: 13,
    fontWeight: "700",
    minHeight: 16,
  },
  chronocomptaChartTrack: {
    alignItems: "flex-end",
    backgroundColor: activePalette.surface,
    borderRadius: 10,
    flex: 1,
    justifyContent: "flex-end",
    overflow: "hidden",
    width: 26,
  },
  chronocomptaChartFill: {
    backgroundColor: activePalette.primary,
    borderRadius: 10,
    width: "100%",
  },
  chronocomptaExecutionFooter: {
    alignItems: "flex-end",
    flexDirection: "row",
    gap: 14,
    justifyContent: "space-between",
    marginTop: 4,
  },
  chronocomptaExecutionFooterButton: {
    alignItems: "center",
    borderRadius: 14,
    flex: 1,
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    minHeight: 50,
    paddingHorizontal: 16,
  },
  chronocomptaExecutionFooterButtonSecondary: {
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderWidth: 1,
  },
  chronocomptaExecutionFooterButtonPrimary: {
    backgroundColor: activePalette.primary,
  },
  chronocomptaExecutionFooterButtonText: {
    color: activePalette.text,
    fontSize: 14,
    fontWeight: "700",
  },
  chronocomptaExecutionFooterButtonTextDark: {
    color: activePalette.background,
  },
  chronocomptaReportScrollContent: {
    gap: 12,
    paddingBottom: 6,
  },
  chronocomptaReportWrap: {
    gap: 12,
  },
  chronocomptaReportHeaderCard: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 22,
    borderWidth: 1,
    gap: 10,
    padding: 16,
  },
  chronocomptaReportHeaderTopRow: {
    alignItems: "flex-start",
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  chronocomptaReportEyebrow: {
    color: activePalette.primary,
    fontSize: 13,
    fontWeight: "700",
  },
  chronocomptaReportDateRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 6,
  },
  chronocomptaReportDateText: {
    color: activePalette.textSecondary,
    fontSize: 14,
    fontWeight: "700",
  },
  chronocomptaReportTitle: {
    color: activePalette.text,
    fontSize: 23,
    fontWeight: "900",
    letterSpacing: -0.4,
    lineHeight: 28,
  },
  chronocomptaReportSubtitle: {
    color: activePalette.textSecondary,
    fontSize: 15,
    fontWeight: "500",
  },
  chronocomptaReportPrimaryCard: {
    alignItems: "center",
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 20,
    borderWidth: 1,
    gap: 8,
    paddingVertical: 22,
  },
  chronocomptaReportPrimaryValue: {
    color: activePalette.primary,
    fontSize: 34,
    fontWeight: "900",
    letterSpacing: -0.6,
  },
  chronocomptaReportPrimaryMeta: {
    color: activePalette.textSecondary,
    fontSize: 14,
    fontWeight: "600",
  },
  chronocomptaReportTotalCard: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 18,
    borderWidth: 1,
    gap: 10,
    padding: 14,
  },
  chronocomptaReportTotalRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  chronocomptaReportTotalCurrent: {
    color: activePalette.text,
    fontSize: 18,
    fontWeight: "800",
  },
  chronocomptaReportTotalCurrentGood: {
    color: activePalette.primary,
  },
  chronocomptaReportTotalCurrentLate: {
    color: activePalette.danger,
  },
  chronocomptaReportTotalTarget: {
    color: activePalette.text,
    fontSize: 18,
    fontWeight: "800",
  },
  chronocomptaReportGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  chronocomptaReportMetricCard: {
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 18,
    borderWidth: 1,
    flexBasis: "48%",
    flexGrow: 1,
    gap: 6,
    minWidth: "48%",
    padding: 14,
  },
  chronocomptaReportMetricCardAccent: {
    borderColor: "rgba(52, 208, 125, 0.45)",
    backgroundColor: activePalette.surface,
  },
  chronocomptaReportMetricCardAlert: {
    borderColor: "rgba(255, 94, 87, 0.45)",
    backgroundColor: activePalette.surface,
  },
  chronocomptaReportMetricValue: {
    color: activePalette.primary,
    fontSize: 24,
    fontWeight: "900",
    lineHeight: 28,
  },
  chronocomptaReportMetricValueSmall: {
    color: activePalette.primary,
    fontSize: 18,
    fontWeight: "900",
    lineHeight: 22,
  },
  chronocomptaReportMetricLabel: {
    color: activePalette.textSecondary,
    fontSize: 13,
    fontWeight: "500",
  },
  chronocomptaReportMetricHeadline: {
    color: activePalette.text,
    fontSize: 15,
    fontWeight: "800",
    lineHeight: 20,
  },
  chronocomptaReportMetricIconRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
  },
  chronocomptaReportMetricCopy: {
    flex: 1,
    gap: 2,
  },
  chronocomptaReportRhythmCard: {
    backgroundColor: activePalette.surfaceSecondary,
    borderRadius: 18,
    borderWidth: 1,
    gap: 10,
    padding: 14,
  },
  chronocomptaReportRhythmCardAccent: {
    backgroundColor: activePalette.surface,
    borderColor: "rgba(52, 208, 125, 0.45)",
  },
  chronocomptaReportRhythmCardAlert: {
    backgroundColor: activePalette.surface,
    borderColor: "rgba(255, 94, 87, 0.45)",
  },
  chronocomptaReportRhythmValue: {
    color: activePalette.text,
    fontSize: 20,
    fontWeight: "900",
    lineHeight: 26,
  },
  chronocomptaReportRhythmBadge: {
    alignItems: "center",
    borderRadius: 999,
    justifyContent: "center",
    minWidth: 84,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  chronocomptaReportRhythmBadgeGood: {
    backgroundColor: "rgba(52, 208, 125, 0.14)",
  },
  chronocomptaReportRhythmBadgeAlert: {
    backgroundColor: "rgba(255, 94, 87, 0.14)",
  },
  chronocomptaReportRhythmBadgeText: {
    fontSize: 12,
    fontWeight: "900",
  },
  chronocomptaReportRhythmBadgeTextGood: {
    color: activePalette.primary,
  },
  chronocomptaReportRhythmBadgeTextAlert: {
    color: activePalette.danger,
  },
  chronocomptaReportRhythmDetail: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "500",
  },
  chronocomptaReportSessionsCard: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 20,
    borderWidth: 1,
    gap: 12,
    padding: 14,
  },
  chronocomptaReportSectionHeader: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
  },
  chronocomptaReportSectionTitle: {
    color: activePalette.text,
    fontSize: 16,
    fontWeight: "800",
    flex: 1,
  },
  chronocomptaReportBadge: {
    alignItems: "center",
    backgroundColor: activePalette.surfaceSecondary,
    borderRadius: 10,
    height: 28,
    justifyContent: "center",
    minWidth: 28,
    paddingHorizontal: 8,
  },
  chronocomptaReportBadgeText: {
    color: activePalette.info,
    fontSize: 14,
    fontWeight: "800",
  },
  chronocomptaReportPauseRow: {
    flexDirection: "row",
    gap: 14,
    paddingTop: 2,
  },
  chronocomptaReportPauseStatusWrap: {
    alignItems: "center",
    width: 30,
  },
  chronocomptaReportPauseStatusIcon: {
    alignItems: "center",
    backgroundColor: activePalette.surface,
    borderColor: activePalette.danger,
    borderRadius: 999,
    borderWidth: 1,
    height: 30,
    justifyContent: "center",
    width: 30,
  },
  chronocomptaReportPauseStatusIconActive: {
    backgroundColor: "rgba(255, 77, 125, 0.12)",
  },
  chronocomptaReportPauseDivider: {
    backgroundColor: activePalette.danger,
    flex: 1,
    marginTop: 4,
    width: 2,
  },
  chronocomptaReportPauseContent: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 16,
    borderWidth: 1,
    flex: 1,
    gap: 6,
    padding: 14,
  },
  chronocomptaReportPauseTopRow: {
    alignItems: "flex-start",
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 10,
  },
  chronocomptaReportPauseRange: {
    color: activePalette.text,
    flex: 1,
    fontSize: 16,
    fontWeight: "800",
  },
  chronocomptaReportPauseValue: {
    color: activePalette.violet,
    fontSize: 16,
    fontWeight: "800",
  },
  chronocomptaReportPauseMeta: {
    color: activePalette.textSecondary,
    fontSize: 13,
    fontWeight: "600",
  },
  chronocomptaReportPauseMessage: {
    color: activePalette.text,
    fontSize: 13,
    lineHeight: 18,
  },
  chronocomptaReportEmpty: {
    color: activePalette.textSecondary,
    fontSize: 13,
  },
  chronocomptaReportObservationCard: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 20,
    borderWidth: 1,
    gap: 12,
    padding: 14,
  },
  chronocomptaReportObservationHeader: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
  },
  chronocomptaReportObservationTitle: {
    color: activePalette.text,
    fontSize: 16,
    fontWeight: "800",
  },
  chronocomptaReportObservationInput: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 16,
    borderWidth: 1,
    color: activePalette.text,
    minHeight: 120,
    paddingHorizontal: 14,
    paddingVertical: 12,
    textAlignVertical: "top", fontSize: 20, fontWeight: '700', },
  chronocomptaReportFooter: {
    alignItems: "flex-end",
    flexDirection: "row",
    gap: 14,
    justifyContent: "space-between",
    marginTop: 4,
  },
  chronocomptaReportPrimaryAction: {
    alignItems: "center",
    backgroundColor: activePalette.danger,
    borderRadius: 28,
    flex: 1,
    justifyContent: "center",
    minHeight: 58,
    paddingHorizontal: 20,
  },
  chronocomptaReportPrimaryActionText: {
    color: activePalette.onAccent,
    fontSize: 22,
    fontWeight: "900",
    letterSpacing: 0.2,
  },
  chronocomptaReportFooterActions: {
    alignItems: "center",
    flexDirection: "row",
    gap: 14,
  },
  chronocomptaReportRoundAction: {
    alignItems: "center",
    backgroundColor: activePalette.surface,
    borderRadius: 999,
    height: 58,
    justifyContent: "center",
    width: 58,
  },
  chronocomptaReportRoundActionAccent: {
    backgroundColor: activePalette.success,
  },
  chronocomptaReportFooterButton: {
    alignItems: "center",
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: "rgba(52, 208, 125, 0.45)",
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  chronocomptaReportFooterButtonText: {
    color: activePalette.primary,
    fontSize: 14,
    fontWeight: "700",
  },
  reportingDashboardCard: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 22,
    borderWidth: 1,
    gap: 14,
    padding: 14,
  },
  reportingDashboardHeaderRow: {
    alignItems: "flex-start",
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  reportingDashboardMeta: {
    flex: 1,
    gap: 6,
  },
  reportingDashboardMetaRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 6,
  },
  reportingDashboardMetaText: {
    color: activePalette.text,
    fontSize: 12,
    fontWeight: "700",
  },
  reportingDashboardTitle: {
    color: activePalette.text,
    fontSize: 16,
    fontWeight: "800",
  },
  reportingDashboardSubtitle: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "600",
  },
  reportingHeaderRow: {
    alignItems: "flex-start",
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  reportingSummaryShell: {
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 18,
    borderWidth: 1,
    padding: 1,
  },
  reportingSummaryCard: {
    backgroundColor: activePalette.surfaceSecondary,
    borderRadius: 18,
    gap: 12,
    padding: 14,
  },
  reportingSummaryTopRow: {
    alignItems: "flex-start",
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  reportingMiniBadge: {
    alignItems: "center",
    backgroundColor: "rgba(32, 192, 111, 0.12)",
    borderColor: activePalette.primary,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  reportingMiniBadgeText: {
    color: activePalette.primary,
    fontSize: 12,
    fontWeight: "800",
  },
  reportingProgressTrack: {
    backgroundColor: activePalette.surfaceSecondary,
    borderRadius: 999,
    height: 8,
    overflow: "hidden",
  },
  reportingProgressFill: {
    backgroundColor: activePalette.primary,
    borderRadius: 999,
    height: "100%",
  },
  reportingSummaryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  reportingSummaryStat: {
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 14,
    borderWidth: 1,
    flexGrow: 1,
    flexBasis: "48%",
    gap: 4,
    padding: 12,
  },
  reportingSummaryStatLabel: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "700",
  },
  reportingSummaryStatValue: {
    color: activePalette.text,
    fontSize: 15,
    fontWeight: "800",
  },
  reportingPercentBadge: {
    alignItems: "center",
    backgroundColor: "rgba(32, 192, 111, 0.16)",
    borderColor: activePalette.primary,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: "center",
    minWidth: 56,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  reportingPercentBadgeText: {
    color: activePalette.primary,
    fontSize: 13,
    fontWeight: "800",
    lineHeight: 16,
  },
  reportingNoteInput: {
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 14,
    borderWidth: 1,
    color: activePalette.text,
    minHeight: 118,
    paddingHorizontal: 14,
    paddingVertical: 12,
    textAlignVertical: "top", fontSize: 20, fontWeight: '700', },
  reportingCommentCard: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 22,
    borderWidth: 1,
    gap: 12,
    padding: 14,
  },
  reportingCommentHeader: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
  },
  reportingCommentTitle: {
    color: activePalette.text,
    fontSize: 15,
    fontWeight: "800",
  },
  reportingSheetActions: {
    paddingTop: 2,
  },
  noteSheetSummaryCard: {
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 14,
    borderWidth: 1,
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  noteSheetTotalValue: {
    color: activePalette.text,
    fontSize: 20,
    fontWeight: "800",
  },
  noteSheetSummaryDetails: {
    borderTopColor: activePalette.border,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 4,
    marginTop: 8,
    paddingTop: 8,
  },
  noteSheetSummaryDetailText: {
    color: activePalette.textSecondary,
    fontSize: 13,
    lineHeight: 20,
  },
  noteSheetSummaryDetailLabel: {
    color: activePalette.text,
    fontSize: 13,
    fontWeight: "800",
    lineHeight: 20,
  },
  noteSheetSummaryOverrunValue: {
    color: activePalette.danger,
    fontSize: 13,
    fontWeight: "700",
    lineHeight: 20,
  },
  saveModalHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  saveModalHeaderCentered: {
    justifyContent: "center",
  },
  saveModalHeaderIcon: {
    alignItems: "center",
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 999,
    borderWidth: 1,
    height: 34,
    justifyContent: "center",
    width: 34,
  },
  saveModalTitle: {
    color: activePalette.textMuted,
    fontSize: 14,
    fontWeight: "500",
  },
  saveModalHeaderRow: {
    alignItems: "flex-start",
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  saveModalHeaderCopy: {
    flex: 1,
    gap: 4,
    minWidth: 0,
    paddingRight: 6,
  },
  saveModalHeaderDeleteButton: {
    alignItems: "center",
    backgroundColor: "rgba(255, 107, 107, 0.10)",
    borderColor: "rgba(255, 107, 107, 0.34)",
    borderRadius: 999,
    borderWidth: 1,
    height: 40,
    justifyContent: "center",
    width: 40,
  },
  lcChip: {
    alignItems: "center",
    borderColor: activePalette.border,
    borderRadius: 11,
    borderWidth: 1.5,
    flex: 1,
    paddingHorizontal: 6,
    paddingVertical: 8,
  },
  lcChipHint: {
    color: activePalette.textMuted,
    fontSize: 10,
    fontWeight: "600",
  },
  lcChipOn: {
    backgroundColor: activePalette.primaryContainer,
    borderColor: activePalette.primary,
  },
  lcChipTitle: {
    color: activePalette.text,
    fontSize: 13,
    fontWeight: "800",
  },
  lcChipTitleOn: {
    color: activePalette.primary,
  },
  lcMemo: {
    color: activePalette.textMuted,
    fontSize: 11.5,
    fontWeight: "600",
    marginTop: 10,
  },
  lcRow: {
    flexDirection: "row",
    gap: 7,
  },
  lcRowLabel: {
    color: activePalette.textMuted,
    fontSize: 9.5,
    fontWeight: "800",
    letterSpacing: 0.8,
    marginBottom: 5,
    marginTop: 10,
  },
  saveModalHeaderSaveButton: {
    backgroundColor: activePalette.primaryContainer,
    borderColor: activePalette.primary + "57",
  },
  saveModalPointageSummaryCard: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 16,
    borderWidth: 1,
    gap: 8,
    padding: 12,
  },
  saveModalPointageSummaryHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "flex-start",
  },
  saveModalPointageSummaryLabel: {
    color: activePalette.textSecondary,
    fontSize: 14,
    fontWeight: "600",
  },
  saveModalPointageSummaryValue: {
    color: activePalette.text,
    fontSize: 26,
    fontWeight: "900",
    letterSpacing: -0.5,
    lineHeight: 30,
    flexShrink: 1,
  },
  saveModalPointageSummaryValuePrimary: {
    color: activePalette.text,
    fontSize: 26,
    fontWeight: "900",
    letterSpacing: -0.5,
  },
  saveModalPointageSummaryValueSecondary: {
    color: activePalette.textSecondary,
    fontSize: 15,
    fontWeight: "700",
    letterSpacing: -0.1,
  },
  saveModalPointageProgressTrack: {
    backgroundColor: activePalette.surface,
    borderRadius: 999,
    height: 4,
    overflow: "hidden",
  },
  saveModalPointageProgressFill: {
    backgroundColor: activePalette.gold,
    borderRadius: 999,
    height: "100%",
  },
  saveModalPointageSummaryFooter: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: -2,
  },
  saveModalPointageSummaryFooterText: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "700",
  },
  saveModalPointageLayout: {
    flex: 1,
    gap: 10,
    minHeight: 0,
  },
  saveModalPointageInputArea: {
    flex: 1,
    minHeight: 0,
  },
  saveModalPointageStickyHeader: {
    backgroundColor: activePalette.background,
    paddingBottom: 2,
  },
  saveModalHint: {
    color: activePalette.textMuted,
    fontSize: 13,
    lineHeight: 18,
  },
  saveModalHintPointage: {
    display: "none",
  },
  saveModalScroll: {
    flex: 1,
  },
  saveModalScrollContent: {
    flexGrow: 1,
    gap: 6,
    paddingBottom: 0,
    justifyContent: "center",
  },
  saveModalChronocomptaScrollContent: {
    paddingVertical: 18,
  },
  saveModalChronocomptaCenter: {
    flexGrow: 1,
    justifyContent: "center",
  },
  saveModalFormScrollContent: {
    flexGrow: 1,
    gap: 10,
    paddingBottom: 4,
  },
  saveModalFormScrollContentWithFloatingActions: {
    paddingBottom: 92,
  },
  listSelectorCard: { gap: 5 },
  listSelectorTitle: { color: activePalette.textSecondary, fontSize: 12, fontWeight: "800" },
  listSelectorChips: { flexDirection: "row", gap: 5, paddingRight: 4 },
  listSelectorChip: { alignItems: "center", borderColor: activePalette.border, borderRadius: 99, borderWidth: 1, flexDirection: "row", gap: 4, paddingHorizontal: 8, paddingVertical: 5 },
  listSelectorChipActive: { backgroundColor: activePalette.primaryContainer, borderColor: activePalette.primary },
  listSelectorChipDisabled: { opacity: 0.45 },
  listSelectorChipText: { color: activePalette.textSecondary, fontSize: 12, fontWeight: "700" },
  listSelectorChipTextActive: { color: activePalette.primary, fontWeight: "900" },
  saveModalListBlock: {
    gap: 10,
  },
  saveModalFieldLabel: {
    color: activePalette.text,
    fontSize: 15,
    fontWeight: "700",
  },
  saveModalIncompleteToggle: {
    alignItems: "center",
    borderColor: activePalette.border,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  saveModalIncompleteToggleActive: {
    backgroundColor: "rgba(240, 185, 34, 0.08)",
    borderColor: activePalette.gold,
  },
  saveModalIncompleteLabel: {
    color: activePalette.textSecondary,
    fontSize: 14,
    fontWeight: "600",
  },
  saveModalIncompleteLabelActive: {
    color: activePalette.gold,
  },
  saveModalValueInput: {
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 14,
    borderWidth: 1,
    color: activePalette.text,
    fontSize: 20,
    justifyContent: "center",
    minHeight: 60,
    paddingHorizontal: 14, fontWeight: '700', },
  saveModalReadOnlyList: {
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 14,
    borderWidth: 1,
    gap: 8,
    padding: 12,
  },
  saveModalReadOnlyLine: {
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  saveModalReadOnlyLineText: {
    color: activePalette.text,
    fontSize: 14,
    fontWeight: "600",
  },
  saveModalReadOnlyItemRow: {
    alignItems: "center",
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    minHeight: 42,
    paddingHorizontal: 12,
  },
  saveModalReadOnlyItemValue: {
    color: activePalette.textSecondary,
    fontSize: 14,
    fontWeight: "700",
  },
  saveModalReadOnlyEmptyText: {
    color: activePalette.textSecondary,
    fontSize: 14,
  },
  saveModalTotalLabel: {
    color: activePalette.textSecondary,
    fontSize: 13,
    fontWeight: "700",
    textTransform: "uppercase",
  },
  saveModalTotalValue: {
    color: activePalette.text,
    fontSize: 21,
    fontWeight: "800",
    marginTop: 4,
  },
  historyEditDateButton: {
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 14,
    borderWidth: 1,
    gap: 4,
    justifyContent: "center",
    minHeight: 52,
    paddingHorizontal: 14,
  },
  historyEditDateLabel: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
  },
  historyEditDateValue: {
    color: activePalette.text,
    fontSize: 16,
    fontWeight: "600",
  },
  historyEditListBlock: {
    gap: 10,
  },
  historyEditListHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  historyEditListAddIconButton: {
    alignItems: "center",
    backgroundColor: activePalette.primary,
    borderRadius: 999,
    height: 34,
    justifyContent: "center",
    width: 34,
  },
  historyEditListPressable: {
    alignItems: "center",
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  historyEditListRowContent: {
    alignItems: "flex-start",
    flex: 1,
    flexDirection: "row",
    gap: 10,
    paddingRight: 10,
  },
  historyEditListBullet: {
    backgroundColor: activePalette.primary,
    borderRadius: 999,
    height: 8,
    marginTop: 5,
    width: 8,
  },
  historyEditListTextBlock: {
    flex: 1,
    gap: 4,
  },
  historyEditListIndex: {
    color: activePalette.textSecondary,
    fontSize: 14,
    fontWeight: "700",
  },
  historyEditListRowValue: {
    color: activePalette.text,
    fontSize: 13,
    lineHeight: 18,
  },
  historyEditListAmount: {
    color: activePalette.primary,
    fontSize: 14,
    fontWeight: "800",
    textAlign: "right",
  },
  historyEditListEmptyState: {
    alignItems: "center",
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 18,
  },
  historyEditListEmptyText: {
    color: activePalette.textSecondary,
    fontSize: 14,
    textAlign: "center",
  },
  historyEditActionRow: {
    alignItems: "center",
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  historyEditActionRowDanger: {
    backgroundColor: "rgba(255, 122, 122, 0.12)",
    borderColor: "rgba(255, 122, 122, 0.25)",
  },
  historyEditActionText: {
    color: activePalette.text,
    fontSize: 15,
    fontWeight: "700",
  },
  historyEditActionDangerText: {
    color: activePalette.danger,
    fontSize: 15,
    fontWeight: "700",
  },
  historyEditDisabledButton: {
    opacity: 0.45,
  },
  saveModalInput: {
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 14,
    borderWidth: 1,
    color: activePalette.text,
    fontSize: 20,
    minHeight: 108,
    paddingHorizontal: 14,
    paddingTop: 14,
    textAlignVertical: "top", fontWeight: '700', },
  saveModalActions: {
    flexDirection: "row",
    gap: 10,
  },
  saveModalActionsIconRight: {
    justifyContent: "flex-end",
  },
  saveModalActionsFloating: {
    position: "absolute",
    right: 18,
    zIndex: 30,
    elevation: 30,
  },
  evolutionSheetList: {
    gap: 10,
  },
  evolutionSheetItem: {
    flexDirection: "row",
    gap: 10,
  },
  evolutionSheetTimeline: {
    alignItems: "center",
    width: 34,
  },
  evolutionSheetDot: {
    alignItems: "center",
    backgroundColor: activePalette.primary,
    borderRadius: 999,
    justifyContent: "center",
    height: 20,
    marginTop: 8,
    width: 20,
  },
  evolutionSheetDotCompleted: {
    backgroundColor: activePalette.primary,
  },
  evolutionSheetDotSelected: {
    borderColor: activePalette.primaryContainer,
    borderWidth: 3,
    height: 24,
    width: 24,
  },
  evolutionSheetDotPending: {
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.textMuted,
    borderWidth: 2,
  },
  evolutionSheetDotIndex: {
    color: activePalette.onAccent,
    fontSize: 12,
    fontWeight: "800",
  },
  evolutionSheetDotIndexPending: {
    color: activePalette.textSecondary,
  },
  evolutionSheetLine: {
    backgroundColor: activePalette.border,
    flex: 1,
    marginTop: 8,
    width: 2,
  },
  evolutionSheetLineCompleted: {
    backgroundColor: activePalette.primary,
  },
  evolutionSheetCard: {
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 14,
    borderWidth: 1,
    flex: 1,
    gap: 2,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  evolutionSheetCardSelected: {
    borderColor: activePalette.primary,
    backgroundColor: activePalette.primaryContainer,
  },
  evolutionSheetStepTag: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.6,
  },
  evolutionSheetHeaderRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  evolutionSheetTitle: {
    color: activePalette.textSecondary,
    flex: 1,
    fontSize: 17,
    fontWeight: "700",
    paddingRight: 10,
  },
  evolutionSheetTitleSelected: {
    color: activePalette.text,
  },
  evolutionSheetTitleCompleted: {
    color: activePalette.text,
  },
  evolutionSheetTitlePending: {
    color: activePalette.textSecondary,
  },
  evolutionSheetValueBadge: {
    color: activePalette.primary,
    fontSize: 13,
    fontWeight: "800",
  },
  evolutionSheetActionsRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "flex-end",
  },
  evolutionSheetIconButton: {
    alignItems: "center",
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 999,
    borderWidth: 1,
    height: 30,
    justifyContent: "center",
    width: 30,
  },
  evolutionSheetIconButtonActive: {
    backgroundColor: activePalette.primary,
    borderColor: activePalette.primary,
  },
  evolutionSheetNoteInput: {
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 12,
    borderWidth: 1,
    color: activePalette.text,
    minHeight: 64,
    paddingHorizontal: 12,
    paddingTop: 10,
    textAlignVertical: "top",
  },
  evolutionStepperSelectList: {
    gap: 10,
  },
  evolutionStepperSelectItem: {
    alignItems: "center",
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: "row",
    gap: 10,
    minHeight: 44,
    paddingHorizontal: 12,
  },
  evolutionStepperSelectItemCreate: {
    backgroundColor: activePalette.primary,
    borderColor: activePalette.primary,
  },
  evolutionStepperSelectText: {
    color: activePalette.text,
    fontSize: 14,
    fontWeight: "700",
  },
  evolutionStepperSelectTextCreate: {
    color: activePalette.background,
    fontSize: 14,
    fontWeight: "800",
  },
  saveModalIconButton: {
    alignItems: "center",
    borderRadius: 999,
    height: 48,
    justifyContent: "center",
    width: 48,
  },
  saveModalIconButtonMuted: {
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderWidth: 1,
  },
  saveModalIconButtonAccent: {
    backgroundColor: activePalette.primary,
  },
  saveModalButton: {
    alignItems: "center",
    borderRadius: 14,
    flex: 1,
    justifyContent: "center",
    minHeight: 46,
  },
  saveModalButtonMuted: {
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderWidth: 1,
  },
  saveModalButtonAccent: {
    backgroundColor: activePalette.primary,
  },
  saveActionDisabled: {
    opacity: 0.6,
  },
  shareSheetOverlay: {
    backgroundColor: "rgba(7, 10, 14, 0.48)",
    flex: 1,
    justifyContent: "flex-end",
  },
  shareSheetBackdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  shareSheetCard: {
    backgroundColor: activePalette.surfaceSecondary,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    gap: 12,
    maxHeight: "78%",
    paddingHorizontal: 18,
    paddingTop: 14,
  },
  shareSheetHandle: {
    alignSelf: "center",
    backgroundColor: activePalette.surface,
    borderRadius: 999,
    height: 5,
    marginBottom: 4,
    width: 44,
  },
  shareSheetTitle: {
    color: activePalette.text,
    fontSize: 19,
    fontWeight: "700",
  },
  shareSheetSubtitle: {
    color: activePalette.textSecondary,
    fontSize: 14,
    lineHeight: 20,
  },
  shareAccessModePicker: {
    flexDirection: "row",
    gap: 8,
  },
  shareAccessModeChip: {
    alignItems: "center",
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 999,
    borderWidth: 1,
    flex: 1,
    justifyContent: "center",
    minHeight: 38,
    paddingHorizontal: 10,
  },
  shareAccessModeChipSelected: {
    backgroundColor: activePalette.primary,
    borderColor: activePalette.primary,
  },
  shareAccessModeChipText: {
    color: activePalette.textSecondary,
    fontSize: 13,
    fontWeight: "700",
  },
  shareAccessModeChipTextSelected: {
    color: activePalette.background,
  },
  shareSheetList: {
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 14,
    borderWidth: 1,
    gap: 8,
    maxHeight: 220,
    padding: 12,
  },
  shareEmailRow: {
    alignItems: "center",
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    minHeight: 40,
    paddingHorizontal: 10,
  },
  shareEmailContent: {
    flex: 1,
    gap: 2,
    paddingBottom: 2,
    paddingTop: 2,
  },
  shareEmailText: {
    color: activePalette.text,
    fontSize: 14,
  },
  shareEmailModeText: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "600",
  },
  shareEmailActions: {
    alignItems: "center",
    flexDirection: "row",
    gap: 6,
  },
  shareEmailRemoveButton: {
    alignItems: "center",
    borderRadius: 999,
    height: 24,
    justifyContent: "center",
    width: 24,
  },
  shareAccessModeMiniChip: {
    alignItems: "center",
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 999,
    borderWidth: 1,
    height: 24,
    justifyContent: "center",
    minWidth: 28,
    paddingHorizontal: 6,
  },
  shareAccessModeMiniChipSelected: {
    backgroundColor: activePalette.primary,
    borderColor: activePalette.primary,
  },
  shareAccessModeMiniChipText: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "800",
  },
  shareAccessModeMiniChipTextSelected: {
    color: activePalette.background,
  },
  shareEmptyText: {
    color: activePalette.textSecondary,
    fontSize: 13,
  },
  shareInput: {
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 14,
    borderWidth: 1,
    color: activePalette.text,
    fontSize: 20,
    minHeight: 88,
    paddingHorizontal: 12,
    paddingTop: 12,
    textAlignVertical: "top", fontWeight: '700', },
  shareAddButton: {
    alignItems: "center",
    backgroundColor: activePalette.primary,
    borderRadius: 14,
    justifyContent: "center",
    minHeight: 46,
  },
  shareAddButtonText: {
    color: activePalette.background,
    fontSize: 16,
    fontWeight: "700",
  },
  shareCloseButton: {
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
    minHeight: 42,
  },
  shareCloseButtonText: {
    color: activePalette.textSecondary,
    fontSize: 15,
    fontWeight: "700",
  },
  saveModalButtonText: {
    color: activePalette.text,
    fontSize: 16,
    fontWeight: "700",
  },
  saveModalButtonTextDark: {
    color: activePalette.background,
  },
  simpleOverviewCard: {
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 18,
    borderWidth: 1,
    gap: 14,
    padding: 14,
  },
  simpleSwitchRow: {
    backgroundColor: activePalette.surfaceSecondary,
    borderRadius: 14,
    flexDirection: "row",
    gap: 8,
    padding: 6,
  },
  simpleSwitchChip: {
    alignItems: "center",
    borderRadius: 10,
    flex: 1,
    justifyContent: "center",
    minHeight: 34,
  },
  simpleSwitchChipActive: {
    backgroundColor: activePalette.surface,
  },
  simpleSwitchChipText: {
    color: activePalette.textSecondary,
    fontSize: 13,
    fontWeight: "700",
  },
  simpleSwitchChipTextActive: {
    color: activePalette.text,
  },
  simpleOverviewEyebrow: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.8,
    textTransform: "uppercase",
  },
  simpleOverviewHeader: {
    alignItems: "flex-end",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  simpleTimelineRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  simpleTimelineText: {
    color: activePalette.textSecondary,
    fontSize: 13,
    fontWeight: "600",
  },
  simpleOverviewTitle: {
    color: activePalette.text,
    fontSize: 21,
    fontWeight: "700",
  },
  simpleOverviewPercent: {
    color: activePalette.text,
    fontSize: 38,
    fontWeight: "800",
  },
  simpleOverviewPercentGood: {
    color: activePalette.primary,
  },
  simpleOverviewPercentAlert: {
    color: activePalette.danger,
  },
  simpleOverviewSubtle: {
    color: activePalette.textSecondary,
    fontSize: 13,
  },
  simpleOverviewTrend: {
    alignItems: "flex-end",
    gap: 2,
  },
  simpleOverviewTrendValue: {
    color: activePalette.success,
    fontSize: 23,
    fontWeight: "800",
  },
  simpleOverviewTrendValueGood: {
    color: activePalette.primary,
  },
  simpleOverviewTrendValueAlert: {
    color: activePalette.danger,
  },
  simpleOverviewTrendLabel: {
    color: activePalette.textSecondary,
    fontSize: 12,
  },
  simpleOverviewTrendLabelGood: {
    color: activePalette.primary,
  },
  simpleOverviewTrendLabelAlert: {
    color: activePalette.danger,
  },
  simpleRangeHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  simpleRangeButton: {
    alignItems: "center",
    backgroundColor: activePalette.surfaceSecondary,
    borderRadius: 999,
    height: 28,
    justifyContent: "center",
    width: 28,
  },
  simpleRangeButtonText: {
    color: activePalette.text,
    fontSize: 19,
    fontWeight: "700",
  },
  simpleRangeTitle: {
    color: activePalette.text,
    fontSize: 13,
    fontWeight: "600",
  },
  simpleOverviewProgressTrack: {
    backgroundColor: activePalette.surface,
    borderRadius: 999,
    height: 6,
    overflow: "hidden",
  },
  simpleOverviewProgressFill: {
    backgroundColor: activePalette.info,
    borderRadius: 999,
    height: "100%",
  },
  simpleOverviewProgressFillGood: {
    backgroundColor: activePalette.primary,
  },
  simpleOverviewProgressFillAlert: {
    backgroundColor: activePalette.danger,
  },
  simpleOverviewRange: {
    color: activePalette.textSecondary,
    fontSize: 12,
  },
  chronoInlineDotsCard: {
    backgroundColor: activePalette.surfaceSecondary,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 14,
  },
  simpleChartCard: {
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
  },
  simpleChartGrid: {
    alignItems: "flex-end",
    flexDirection: "row",
    gap: 8,
    height: 126,
  },
  simpleChartColumnWrap: {
    flex: 1,
    gap: 8,
  },
  simpleChartColumnTrack: {
    backgroundColor: activePalette.surface,
    borderRadius: 10,
    flex: 1,
    justifyContent: "flex-end",
    overflow: "hidden",
  },
  simpleChartColumn: {
    borderRadius: 10,
    minHeight: 8,
    width: "100%",
  },
  simpleChartColumnActive: {
    backgroundColor: activePalette.info,
  },
  simpleChartColumnMuted: {
    backgroundColor: activePalette.surface,
  },
  simpleChartLabel: {
    color: activePalette.textMuted,
    fontSize: 12,
    textAlign: "center",
  },
  simpleChartLabelActive: {
    color: activePalette.text,
  },
  simpleMetricGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  simpleMetricCard: {
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 16,
    borderWidth: 1,
    gap: 6,
    minHeight: 88,
    padding: 12,
    width: "48%",
  },
  simpleMetricLabel: {
    color: activePalette.textSecondary,
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
  },
  countingRingRow: { alignItems: 'center', flexDirection: 'row', gap: 8, marginTop: 3 },
  countingRingSide: { flex: 1, gap: 6 },
  countingRingLabel: { color: activePalette.textMuted, fontSize: 12 },
  countingRingValue: { color: activePalette.text, fontSize: 15, fontWeight: '900' },
  countingRhythmRow: { alignItems: 'center', backgroundColor: activePalette.surfaceSecondary, borderRadius: 8, flexDirection: 'row', gap: 5, padding: 7 },
  countingRhythmLabel: { color: activePalette.textMuted, fontSize: 12 },
  countingRhythmValue: { color: activePalette.primary, fontSize: 12, fontWeight: '900' },
  countingDashboardLastHead: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  countingSeeAll: { borderColor: activePalette.primary, borderRadius: 99, borderWidth: 1, paddingHorizontal: 8, paddingVertical: 3 },
  countingSeeAllText: { color: activePalette.primary, fontSize: 12, fontWeight: '800' },
  countingPersonRow: { alignItems: 'center', borderTopColor: activePalette.border, borderTopWidth: 1, flexDirection: 'row', gap: 7, paddingTop: 6 },
  countingAvatar: { alignItems: 'center', backgroundColor: activePalette.primaryContainer, borderRadius: 99, height: 28, justifyContent: 'center', width: 28 },
  countingAvatarText: { color: activePalette.primary, fontSize: 12, fontWeight: '900' },
  countingPersonName: { color: activePalette.text, fontSize: 12, fontWeight: '800' },
  countingPersonMeta: { color: activePalette.textMuted, fontSize: 12, marginTop: 1 },
  countingEmpty: { color: activePalette.textMuted, fontSize: 12 },
  countingAddBig: { alignItems: 'center', backgroundColor: activePalette.primary, borderRadius: 10, flexDirection: 'row', gap: 5, height: 42, justifyContent: 'center', marginTop: 3 },
  countingAddBigText: { color: activePalette.background, fontSize: 12, fontWeight: '900' },
  countingDashboardCard: { backgroundColor: activePalette.surface, borderColor: activePalette.border, borderRadius: 16, borderWidth: 1, gap: 5, marginBottom: 10, padding: 12 },
  countingDashboardTop: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  countingDashboardEyebrow: { color: activePalette.primary, fontSize: 12, fontWeight: '900', letterSpacing: 1 },
  countingDashboardTitle: { color: activePalette.text, fontSize: 16, fontWeight: '900' },
  countingDashboardPercent: { color: activePalette.primary, fontSize: 20, fontWeight: '900' },
  countingDashboardTotal: { color: activePalette.text, fontSize: 34, fontWeight: '900' },
  countingDashboardUnit: { color: activePalette.textSecondary, fontSize: 14, fontWeight: '700' },
  countingDashboardTarget: { color: activePalette.textMuted, fontSize: 12 },
  countingDashboardTrack: { backgroundColor: activePalette.surfaceSecondary, borderRadius: 99, height: 7, marginTop: 3, overflow: 'hidden' },
  countingDashboardFill: { backgroundColor: activePalette.primary, borderRadius: 99, height: '100%' },
  countingDashboardStats: { flexDirection: 'row', gap: 6, marginTop: 7 },
  countingDashboardStat: { backgroundColor: activePalette.surfaceSecondary, borderRadius: 9, flex: 1, padding: 7 },
  countingDashboardStatValue: { color: activePalette.text, fontSize: 13, fontWeight: '900' },
  countingDashboardStatLabel: { color: activePalette.textMuted, fontSize: 12, marginTop: 1 },
  countingDashboardLast: { borderTopColor: activePalette.border, borderTopWidth: 1, gap: 4, marginTop: 4, paddingTop: 8 },
  countingDashboardLastTitle: { color: activePalette.textSecondary, fontSize: 12, fontWeight: '800' },
  countingDashboardRow: { alignItems: 'center', flexDirection: 'row', gap: 6 },
  countingDashboardRowIndex: { color: activePalette.primary, fontSize: 12, fontWeight: '900', width: 12 },
  countingDashboardRowName: { color: activePalette.text, flex: 1, fontSize: 12, fontWeight: '700' },
  countingDashboardRowMeta: { color: activePalette.textMuted, fontSize: 12, maxWidth: '45%' },
  countingDashboardMore: { color: activePalette.textMuted, fontSize: 12, marginLeft: 18 },
  counterDashboardCard: { backgroundColor: activePalette.surface, borderColor: activePalette.primary, borderRadius: 16, borderWidth: 1, gap: 5, marginBottom: 10, padding: 12 },
  counterDashboardTop: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  counterDashboardEyebrow: { color: activePalette.primary, fontSize: 12, fontWeight: '900', letterSpacing: 1 },
  counterDashboardTitle: { color: activePalette.text, fontSize: 16, fontWeight: '900' },
  counterDashboardPercent: { color: activePalette.primary, fontSize: 20, fontWeight: '900' },
  counterDashboardTotal: { color: activePalette.text, fontSize: 34, fontWeight: '900' },
  counterDashboardUnit: { color: activePalette.textSecondary, fontSize: 15, fontWeight: '700' },
  counterDashboardTarget: { color: activePalette.textMuted, fontSize: 12 },
  counterDashboardTrack: { backgroundColor: activePalette.surfaceSecondary, borderRadius: 99, height: 7, marginTop: 3, overflow: 'hidden' },
  counterDashboardFill: { backgroundColor: activePalette.primary, borderRadius: 99, height: '100%' },
  counterDashboardStats: { flexDirection: 'row', gap: 6, marginTop: 7 },
  counterDashboardStat: { backgroundColor: activePalette.surfaceSecondary, borderRadius: 9, flex: 1, padding: 7 },
  counterDashboardStatValue: { color: activePalette.text, fontSize: 13, fontWeight: '900' },
  counterDashboardStatLabel: { color: activePalette.textMuted, fontSize: 12, marginTop: 1 },
  countingListHeader: { alignItems: 'center', backgroundColor: activePalette.surfaceSecondary, borderColor: activePalette.border, borderRadius: 12, borderWidth: 1, flexDirection: 'row', padding: 10 },
  countingListLabel: { color: activePalette.textMuted, fontSize: 12 },
  countingListCount: { color: activePalette.text, fontSize: 26, fontWeight: '900' },
  countingListBadge: { backgroundColor: activePalette.primaryContainer, borderRadius: 99, paddingHorizontal: 8, paddingVertical: 5 },
  countingListBadgeText: { color: activePalette.primary, fontSize: 12, fontWeight: '800' },
  countingRowTitle: { color: activePalette.text, fontSize: 12, fontWeight: '900' },
  countingField: { gap: 3 },
  countingRowItem: { alignItems: 'center', backgroundColor: activePalette.surfaceSecondary, borderRadius: 9, flexDirection: 'row', gap: 7, minHeight: 46, padding: 7 },
  countingRowIndex: { alignItems: 'center', backgroundColor: activePalette.primaryContainer, borderRadius: 999, height: 24, justifyContent: 'center', width: 24 },
  countingRowIndexText: { color: activePalette.primary, fontSize: 12, fontWeight: '900' },
  countingRowName: { color: activePalette.text, fontSize: 12, fontWeight: '700' },
  countingRowMeta: { color: activePalette.textMuted, fontSize: 12, marginTop: 1 },
  countingRemove: { alignItems: 'center', height: 28, justifyContent: 'center', width: 26 },
  counterSheetTotal: { alignItems: "center", backgroundColor: activePalette.surfaceSecondary, borderColor: activePalette.border, borderRadius: 14, borderWidth: 1, flexDirection: "row", gap: 8, padding: 12 },
  counterSheetLabel: { color: activePalette.textMuted, fontSize: 12, fontWeight: "700", marginTop: 6 },
  counterSheetTotalValue: { color: activePalette.text, fontSize: 23, fontWeight: "900", marginTop: 2 },
  counterSheetTarget: { alignItems: "center", backgroundColor: activePalette.primaryContainer, borderRadius: 99, flexDirection: "row", gap: 4, paddingHorizontal: 8, paddingVertical: 5 },
  counterSheetTargetText: { color: activePalette.primary, fontSize: 12, fontWeight: "800" },
  counterModeRow: { flexDirection: "row", gap: 6 },
  counterModeButton: { alignItems: "center", borderColor: activePalette.border, borderRadius: 9, borderWidth: 1, flex: 1, flexDirection: "row", gap: 4, height: 38, justifyContent: "center", paddingHorizontal: 5 },
  counterModeButtonActive: { backgroundColor: activePalette.primary, borderColor: activePalette.primary },
  counterModeText: { color: activePalette.textSecondary, fontSize: 12, fontWeight: "700" },
  counterModeTextActive: { color: activePalette.background, fontWeight: "900" },
  counterChipRow: { flexDirection: "row", gap: 5, marginTop: 2 },
  counterChip: { alignItems: "center", backgroundColor: activePalette.surfaceSecondary, borderColor: activePalette.border, borderRadius: 99, borderWidth: 1, flex: 1, height: 30, justifyContent: "center" },
  counterChipText: { color: activePalette.text, fontSize: 12, fontWeight: "800" },
  counterPreview: { alignItems: "flex-start", backgroundColor: activePalette.primaryContainer, borderRadius: 10, flexDirection: "row", gap: 6, padding: 8 },
  counterPreviewText: { color: activePalette.textSecondary, flex: 1, fontSize: 12, lineHeight: 16 },
  simpleMetricValue: {
    color: activePalette.text,
    fontSize: 26,
    fontWeight: "800",
  },
}); /*  */


export default function TaskDetailParamScreen() {
  const { taskId, tab, openExecution, smartFlow, view } = useLocalSearchParams<{ taskId: string; tab?: string; openExecution?: string; smartFlow?: string; view?: string }>();
  const router = useRouter();
  const executing = openExecution === "1" || openExecution === "true" || !!smartFlow;
  const wantsDashboard = tab === "graphs" && !executing;
  /* Parcours standard : toute ouverture sans exécution (carte, calendrier, liste, historique…) mène au tableau de bord et à ses pages. */
  const mayRedirect = tab !== "notes" && view !== "detail" && !!taskId;
  const [redirected, setRedirected] = useState<boolean | undefined>(mayRedirect ? undefined : false);
  const settledRef = useRef(false);
  useEffect(() => { settledRef.current = false; }, [taskId, tab, openExecution, smartFlow]);
  useEffect(() => {
    if (!mayRedirect) { setRedirected(false); return undefined; }
    return subscribeTaskById(taskId, (t) => {
      // Une fois l'écran ouvert, on ne le quitte plus sous les doigts (ex. : la dernière exécution vient de terminer la Ling).
      if (settledRef.current) return;
      settledRef.current = true;
      const closed = !!t && hasClosureReport(t) && isLingClosed(t);
      if (executing) {
        if (closed) { setRedirected(true); router.replace({ pathname: '/LingFinalReportScreen', params: { taskId } } as never); } else setRedirected(false);
        return;
      }
      const standard = closed || (!!t && usesStandardPath(t));
      if (t && (standard || (wantsDashboard && dashboardRoute(t).pathname === '/LingDashboardScreen'))) {
        setRedirected(true);
        const page = standard && (tab === 'history' || tab === 'settings') ? tab : 'dashboard';
        router.replace({ pathname: '/LingDashboardScreen', params: { taskId, page } } as never);
      } else setRedirected(false);
    }, () => setRedirected(false));
  }, [mayRedirect, executing, wantsDashboard, tab, taskId, router]);
  if (redirected !== false) return null;
  return <SimpleGate kind="dashboard" taskId={taskId} enabled={wantsDashboard}><TaskDetailParamScreenOriginal /></SimpleGate>;
}
