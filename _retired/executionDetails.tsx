import { Ionicons } from "@expo/vector-icons";
import * as Print from "expo-print";
import { useLocalSearchParams, useNavigation } from "expo-router";
import * as Sharing from "expo-sharing";
import { useEffect, useMemo, useRef, useState } from "react";
import {
    Alert,
    Keyboard,
    KeyboardAvoidingView,
    Modal,
    Platform,
    Pressable,
    ScrollView,
    Share,
    StyleSheet,
    Text,
    TextInput,
    View,
} from "react-native";
import DateTimePicker, {
  type DateTimePickerEvent,
} from "@react-native-community/datetimepicker";
import { captureRef } from "react-native-view-shot";

import { CashierListInputLegacy } from "@/components/CashierListInputLegacy";
import { ErrorState } from "@/components/ErrorState";
import { FormField } from "@/components/FormField";
import { LoadingState } from "@/components/LoadingState";
import { ScreenContainer } from "@/components/ScreenContainer";
import { PrimaryButton, SecondaryButton } from "@/components/TaskActionButton";
import {
    deleteExecution,
    saveExecution,
    subscribeExecutionsForTask,
    subscribeTaskById,
} from "@/services/tasksService";
import {
    buildListCalculatedExecutionPrintHtml,
    buildListCalculatedExecutionShareText,
    ensureCashierItemTimestamps,
    ensureUniqueCashierItemIds,
    formatCashierAmount,
    formatCashierLabelWithoutPrice,
    getCashierExecutionTotal,
    getListCalculatedExecutionComment,
    getListCalculatedExecutionReportLines,
    sumCashierExecutionTotals,
} from "@/utils/cashier";
import {
  addDays,
  createId,
  dateKeyToDate,
  dateToKey,
  formatClockTime,
    formatHumanDate,
    todayKey,
} from "@/utils/date";
import { logAppError } from "@/utils/logger";
import { colors, radii, shadow, spacing } from "@/utils/theme";
import {
    countPlannedOccurrences,
    countSimpleTargetOccurrences,
    defaultEvolutionSteps,
    getEvolutionRatio,
    getExecutionEffectiveValue,
    getTrackingTypeLabel,
    getValueConfigSummary,
    parseConfiguredListItems,
    parseEvolutionStepOptions,
    parseNumberCsv,
    type CashierLineItem,
    type ExecutionAction,
    type Execution,
    type Task
} from "@/utils/types";

export default function ExecutionDetailsScreen() {
  const navigation = useNavigation();
  const { taskId } = useLocalSearchParams<{ taskId: string }>();
  const [task, setTask] = useState<Task | null>(null);
  const [numericValue, setNumericValue] = useState("0");
  const [listValuesText, setListValuesText] = useState("");
  const [cashierItems, setCashierItems] = useState<CashierLineItem[]>([]);
  const [selectedPointIds, setSelectedPointIds] = useState<string[]>([]);
  const [selectedEvolutionIndex, setSelectedEvolutionIndex] = useState(0);
  const [simpleViewMode, setSimpleViewMode] = useState<
    "day" | "week" | "period"
  >("day");
  const [simpleViewAnchor, setSimpleViewAnchor] = useState(todayKey());
  const [saveValue, setSaveValue] = useState("1");
  const [saveNote, setSaveNote] = useState("");
  const [saveListTitle, setSaveListTitle] = useState("");
  const [saveDate, setSaveDate] = useState(todayKey());
  const [saveDatePickerVisible, setSaveDatePickerVisible] =
    useState(false);
  const [saveCashierBaselineItems, setSaveCashierBaselineItems] = useState<
    CashierLineItem[]
  >([]);
  const [saveListValuesBaseline, setSaveListValuesBaseline] = useState<
    number[]
  >([]);
  const [saveNoteVisible, setSaveNoteVisible] = useState(false);
  const [saveSheetVisible, setSaveSheetVisible] = useState(false);
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);

  useEffect(() => {
    const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const showSubscription = Keyboard.addListener(showEvent, () => setIsKeyboardVisible(true));
    const hideSubscription = Keyboard.addListener(hideEvent, () => setIsKeyboardVisible(false));

    return () => {
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, []);

  useEffect(() => {
    if (!taskId) return;
    const unsubscribe = subscribeExecutionsForTask(
      taskId,
      (items) => setExecutions(items),
      (serviceError) =>
        logAppError(
          "ExecutionDetailsScreen.subscribeExecutionsForTask",
          serviceError,
        ),
    );
    return unsubscribe;
  }, [taskId]);

  useEffect(() => {
    if (!taskId) return;
    const unsubscribe = subscribeTaskById(
      taskId,
      (data) => {
        setTask(data ?? null);
        navigation.setOptions({
          title: data ? getTrackingTypeLabel(data.trackingType) : "Execution",
        });
        setLoading(false);
      },
      (serviceError) => {
        logAppError("ExecutionDetailsScreen.subscribeTaskById", serviceError);
        setError(serviceError.message);
        setLoading(false);
      },
    );
    return unsubscribe;
  }, [navigation, taskId]);

  const configuredPointItems = useMemo(
    () => parseConfiguredListItems(task?.valueConfig.listItems ?? []),
    [task?.valueConfig.listItems],
  );
  const evolutionSteps = useMemo(
    () =>
      task?.valueConfig.evolutionSteps?.length
        ? task.valueConfig.evolutionSteps
        : [...defaultEvolutionSteps],
    [task?.valueConfig.evolutionSteps],
  );
  const evolutionStepOptions = useMemo(
    () => parseEvolutionStepOptions(evolutionSteps),
    [evolutionSteps],
  );

  const previewValue = useMemo(() => {
    if (!task) return 0;

    if (
      task.trackingType === "simple" ||
      task.trackingType === "execution"
    ) {
      return saveSheetVisible ? Math.max(0, Number(saveValue) || 0) : 0;
    }
    if (task.trackingType === "counter") {
      return Number(numericValue) || 0;
    }
    if (task.trackingType === "list_calculated") {
      if (!saveSheetVisible) {
        return 0;
      }
      if ((task.valueConfig.listType ?? "single") === "single") {
        return sumCashierExecutionTotals(cashierItems);
      }
      return parseNumberCsv(listValuesText).reduce(
        (total, item) => total + item,
        0,
      );
    }
    if (task.trackingType === "pointage_calculation") {
      return configuredPointItems
        .filter((item) => selectedPointIds.includes(item.id))
        .reduce((total, item) => total + item.value, 0);
    }
    if (task.trackingType === "evolution") {
      return getEvolutionRatio(selectedEvolutionIndex, evolutionSteps);
    }
    return Number(numericValue) || 0;
  }, [
    cashierItems,
    configuredPointItems,
    evolutionSteps,
    listValuesText,
    numericValue,
    saveSheetVisible,
    saveValue,
    selectedEvolutionIndex,
    selectedPointIds,
    task,
  ]);

  const totalDone = useMemo(
    () =>
      executions.reduce(
        (total, item) => total + getExecutionEffectiveValue(item),
        0,
      ),
    [executions],
  );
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
  const todayListExecutions = useMemo(
    () =>
      executions.filter(
        (item) =>
          item.date === todayKey() && item.trackingType === "list_calculated",
      ),
    [executions],
  );
  const primaryTodayListExecution = todayListExecutions[0];
  const todayListExecutionValue = useMemo(
    () =>
      todayListExecutions.reduce(
        (total, item) => total + getExecutionEffectiveValue(item),
        0,
      ),
    [todayListExecutions],
  );
  const projectedTotal = useMemo(() => {
    if (task?.trackingType === "simple" || task?.trackingType === "execution") {
      return totalDone + previewValue;
    }
    if (task?.trackingType === "list_calculated") {
      return totalDone - todayListExecutionValue + previewValue;
    }
    return totalDone - todaySavedTotal + previewValue;
  }, [
    previewValue,
    task?.trackingType,
    todayListExecutionValue,
    todaySavedTotal,
    totalDone,
  ]);
  const remainingValue = Math.max((task?.targetValue ?? 0) - projectedTotal, 0);
  const targetValue = task?.targetValue ?? 0;
  const projectedProgressPercent = useMemo(() => {
    if (!targetValue) {
      return previewValue > 0 ? 100 : 0;
    }

    return Math.max(
      0,
      Math.min(999, Math.round((projectedTotal / targetValue) * 100)),
    );
  }, [previewValue, projectedTotal, targetValue]);
  const recentExecutions = executions.slice(0, 5);
  const simpleProgress = useMemo(() => {
    if (
      !task ||
      (task.trackingType !== "simple" && task.trackingType !== "execution")
    )
      return null;

    const enteredSimpleValue = Math.max(0, Number(saveValue) || 0);
    const startValue = task.valueConfig.simpleStartValue ?? 0;
    const globalObjective = Math.max(0, task.targetValue - startValue);
    const simpleTargetOccurrences = countSimpleTargetOccurrences(
      task.startDate,
      task.endDate,
    );
    const perOccurrenceTarget =
      simpleTargetOccurrences > 0
        ? Math.max(0, globalObjective / simpleTargetOccurrences)
        : globalObjective;
    const totalCurrentValue = startValue + projectedTotal;
    const globalRemaining = Math.max(0, task.targetValue - totalCurrentValue);
    const daysRemaining = getRemainingDays(todayKey(), task.endDate);
    const remainingOccurrences =
      perOccurrenceTarget > 0
        ? Math.max(0, globalRemaining / perOccurrenceTarget)
        : 0;
    const perDayRemaining =
      remainingOccurrences > 0
        ? globalRemaining / remainingOccurrences
        : globalRemaining;
    const plannedOccurrences = countPlannedOccurrences(
      task.startDate,
      task.endDate,
      task.reporting.frequency,
    );
    const previewValuesByDate = {
      ...executionValuesByDate,
      [todayKey()]: saveSheetVisible
        ? enteredSimpleValue
        : (executionValuesByDate[todayKey()] ?? 0) + previewValue,
    };
    const activeRange = resolveSimpleViewRange(
      simpleViewMode,
      simpleViewAnchor,
      task.startDate,
      task.endDate,
    );
    const chartSeries = buildSimpleSeries({
      mode: simpleViewMode,
      anchorDate: simpleViewAnchor,
      startDate: task.startDate,
      endDate: task.endDate,
      executionValuesByDate: previewValuesByDate,
    });
    const windowOccurrences = countPlannedOccurrences(
      activeRange.startDate,
      activeRange.endDate,
      task.reporting.frequency,
    );
    const selectedWindowTotal = chartSeries.reduce(
      (total, item) => total + item.value,
      0,
    );
    const selectedDateValue = previewValuesByDate[simpleViewAnchor] ?? 0;
    const dailyTarget = Math.max(0, perOccurrenceTarget);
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
      saveSheetVisible && simpleViewAnchor === todayKey()
        ? enteredSimpleValue
        : selectedDateValue;
    const completionRatio = Math.min(
      Math.max(
        (simpleViewMode === "day"
          ? dayProgressValue
          : simpleViewMode === "period"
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
      windowTarget,
      viewTarget,
    };
  }, [
    executionValuesByDate,
    previewValue,
    projectedTotal,
    saveSheetVisible,
    saveValue,
    simpleViewAnchor,
    simpleViewMode,
    task,
  ]);

  const handleSave = async (nextSaveValue?: string) => {
    if (!task) return;
    if (saving) return;

    const payload = buildExecutionPayload({
      task,
      date: saveDate,
      saveValue: nextSaveValue ?? saveValue,
      numericValue,
      note: saveNote,
      listTitle: saveListTitle,
      listValuesText,
      baselineCashierItems: saveCashierBaselineItems,
      baselineListValues: saveListValuesBaseline,
      cashierItems,
      configuredPointItems,
      selectedPointIds,
      selectedEvolutionIndex,
      evolutionSteps,
    });

    setSaving(true);
    try {
      await saveExecution(task.id, payload);
      closeSaveSheet();
      setSaveValue(task.trackingType === "simple" ? "1" : "0");
      setSaveNote("");
      setSaveListTitle("");
      setCashierItems([]);
      setListValuesText("");
      Alert.alert("Sauvegarde", "La valeur du jour a ete enregistree.");
    } catch (serviceError) {
      logAppError("ExecutionDetailsScreen.handleSave", serviceError);
      Alert.alert(
        "Erreur",
        serviceError instanceof Error
          ? serviceError.message
          : "Enregistrement impossible.",
      );
    } finally {
      setSaving(false);
    }
  };

  const openSaveSheet = () => {
    if (task?.trackingType === "execution") {
      setSaveValue("0");
      setSaveNote("");
    }
    if (task?.trackingType === "list_calculated") {
      setSaveDate(todayKey());
      setSaveDatePickerVisible(false);
      if ((task.valueConfig.listType ?? "single") === "single") {
        const mergedItems = ensureUniqueCashierItemIds(
          todayListExecutions.flatMap((execution) =>
            ensureCashierItemTimestamps(
              execution.cashierItems,
              execution.createdAt,
            ),
          ),
        );
        setCashierItems(mergedItems);
        setSaveCashierBaselineItems(mergedItems);
      } else {
        const mergedValues = todayListExecutions.flatMap(
          (execution) => execution.listValues ?? [],
        );
        setListValuesText(mergedValues.join(", "));
        setSaveListValuesBaseline(mergedValues);
        setSaveCashierBaselineItems([]);
      }
      setSaveListTitle(primaryTodayListExecution?.listTitle ?? "");
      setSaveNote(primaryTodayListExecution?.note ?? "");
    } else {
      setSaveDate(todayKey());
      setSaveDatePickerVisible(false);
      setSaveCashierBaselineItems([]);
      setSaveListValuesBaseline([]);
    }
    setSaveNoteVisible(false);
    setSaveSheetVisible(true);
  };

  const closeSaveSheet = () => {
    setSaveSheetVisible(false);
    setSaveNoteVisible(false);
    setSaveDate(todayKey());
    setSaveDatePickerVisible(false);
    setSaveCashierBaselineItems([]);
    setSaveListValuesBaseline([]);
  };

  const handleSaveDateChange = (
    event: DateTimePickerEvent,
    selectedValue?: Date,
  ) => {
    if (Platform.OS !== "ios") {
      setSaveDatePickerVisible(false);
    }

    if (event.type === "dismissed" || !selectedValue) {
      return;
    }

    setSaveDate(dateToKey(selectedValue));
  };

  const handleListCalculatedConfirm = () => {
    void handleSave();
  };

  const handleDeleteExecution = (execution: Execution) => {
    if (!task) return;

    Alert.alert(
      "Supprimer cette ligne",
      "Cette action supprimera cette execution et decrementera le compteur/progres correspondant.",
      [
        { text: "Annuler", style: "cancel" },
        {
          text: "Supprimer",
          style: "destructive",
          onPress: () => {
            void deleteExecution(task.id, execution.id).catch(
              (serviceError) => {
                logAppError(
                  "ExecutionDetailsScreen.handleDeleteExecution",
                  serviceError,
                );
                Alert.alert(
                  "Erreur",
                  serviceError instanceof Error
                    ? serviceError.message
                    : "Suppression impossible.",
                );
              },
            );
          },
        },
      ],
    );
  };

  if (loading) {
    return (
      <ScreenContainer>
        <LoadingState label="Chargement de la tache..." />
      </ScreenContainer>
    );
  }

  if (error) {
    return (
      <ScreenContainer>
        <ErrorState
          title="Impossible de charger la tache"
          description={error}
        />
      </ScreenContainer>
    );
  }

  if (!task) {
    return (
      <ScreenContainer>
        <ErrorState
          title="Tache introuvable"
          description="Cette Ling n a pas pu etre chargee."
        />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer scrollable={false}>
      <ScrollView
        style={{ flex: 1 }}
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {task.trackingType !== "simple" ? (
          <>
            <View style={styles.heroCard}>
              <Text style={styles.label}>{task.title}</Text>
              <View style={styles.heroMainRow}>
                <View style={styles.heroValueBlock}>
                  <Text style={styles.counter}>{previewValue}</Text>
                  <Text style={styles.caption}>
                    {getValueConfigSummary(task)}
                  </Text>
                </View>
                <View style={styles.heroAside}>
                  <Text style={styles.heroAsideLabel}>Reste</Text>
                  <Text style={styles.heroAsideValue}>{remainingValue}</Text>
                  <Text style={styles.heroAsideHint}>
                    sur {task.targetValue}
                  </Text>
                </View>
              </View>
              <Text style={styles.heroInstruction}>
                {buildExecutionInstruction(task)}
              </Text>
            </View>

            <View style={styles.compactStatsRow}>
              <View style={styles.statCard}>
                <Text style={styles.statLabel}>Cumule</Text>
                <Text style={styles.statValue}>{totalDone}</Text>
              </View>
              <View style={styles.statCard}>
                <Text style={styles.statLabel}>Projection</Text>
                <Text style={styles.statValue}>{projectedTotal}</Text>
              </View>
              <View style={styles.statCard}>
                <Text style={styles.statLabel}>Statut</Text>
                <Text style={styles.statStatus}>
                  {remainingValue > 0 ? "En cours" : "Atteint"}
                </Text>
              </View>
            </View>

            <View style={styles.inlineInfoCard}>
              <Text style={styles.helperText}>
                {buildProgressSummary(task, projectedTotal, remainingValue)}
              </Text>
              <Text style={styles.historyCaption}>
                {todaySavedTotal > 0
                  ? `Aujourd hui enregistre: ${todaySavedTotal}`
                  : "Aucune execution enregistree aujourd'hui."}
              </Text>
            </View>
          </>
        ) : null}

        {task.trackingType === "simple" && simpleProgress ? (
          <SimpleExecutionOverview
            viewMode={simpleViewMode}
            viewLabel={buildSimpleViewLabel(
              simpleViewMode,
              simpleViewAnchor,
              task.startDate,
              task.endDate,
            )}
            onChangeViewMode={setSimpleViewMode}
            onPrevious={() =>
              setSimpleViewAnchor((current) =>
                shiftSimpleAnchor(current, simpleViewMode, -1),
              )
            }
            onNext={() =>
              setSimpleViewAnchor((current) =>
                shiftSimpleAnchor(current, simpleViewMode, 1),
              )
            }
            currentValue={simpleProgress.totalCurrentValue}
            globalRemaining={simpleProgress.globalRemaining}
            perDayRemaining={simpleProgress.perDayRemaining}
            daysRemaining={simpleProgress.daysRemaining}
            remainingOccurrences={simpleProgress.remainingOccurrences}
            startValue={simpleProgress.startValue}
            targetValue={task.targetValue}
            perOccurrenceTarget={simpleProgress.perOccurrenceTarget}
            completionRatio={simpleProgress.completionRatio}
            plannedOccurrences={simpleProgress.plannedOccurrences}
            chartMax={simpleProgress.chartMax}
            chartSeries={simpleProgress.chartSeries}
            selectedWindowTotal={simpleProgress.selectedWindowTotal}
            selectedDateValue={simpleProgress.selectedDateValue}
            globalObjective={simpleProgress.globalObjective}
            dailyTarget={simpleProgress.dailyTarget}
            windowTarget={simpleProgress.windowTarget}
            viewTarget={simpleProgress.viewTarget}
          />
        ) : null}

        {task.trackingType === "counter" ? (
          <>
            <FormField
              label="Valeur realisee"
              placeholder="0"
              keyboardType="numeric"
              value={numericValue}
              onChangeText={setNumericValue}
            />
            <View style={styles.actions}>
              <SecondaryButton
                title="-1"
                onPress={() =>
                  setNumericValue(
                    String(Math.max(0, (Number(numericValue) || 0) - 1)),
                  )
                }
              />
              <PrimaryButton
                title="+1"
                onPress={() =>
                  setNumericValue(String((Number(numericValue) || 0) + 1))
                }
              />
            </View>
          </>
        ) : null}

        {task.trackingType === "list_calculated" ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Liste de l&apos;execution</Text>
            <Text style={styles.helperText}>
              Remplissez la liste dans le bottom sheet en appuyant sur le bouton
              +.
            </Text>
          </View>
        ) : null}

        {task.trackingType === "pointage_calculation" ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Points a cocher</Text>
            <View style={styles.chips}>
              {configuredPointItems.map((item) => {
                const selected = selectedPointIds.includes(item.id);
                return (
                  <Pressable
                    key={item.id}
                    onPress={() =>
                      setSelectedPointIds((current) =>
                        selected
                          ? current.filter((value) => value !== item.id)
                          : [...current, item.id],
                      )
                    }
                    style={[styles.chip, selected && styles.chipSelected]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        selected && styles.chipTextSelected,
                      ]}
                    >
                      {item.label} ({item.value})
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {task.trackingType === "evolution" ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Etape atteinte</Text>
            <View style={styles.chips}>
              {evolutionStepOptions.map((step, index) => {
                const selected = selectedEvolutionIndex === index;
                return (
                  <Pressable
                    key={`${step.label}-${index}`}
                    onPress={() => setSelectedEvolutionIndex(index)}
                    style={[styles.chip, selected && styles.chipSelected]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        selected && styles.chipTextSelected,
                      ]}
                    >
                      {step.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        <View style={styles.compactCard}>
          <View style={styles.compactHeaderRow}>
            <Text style={styles.sectionTitle}>Historique recent</Text>
            <Text style={styles.historyCaption}>
              {recentExecutions.length} entree(s)
            </Text>
          </View>
          {recentExecutions.length ? (
            recentExecutions.map((execution) => (
              <View key={execution.id} style={styles.historyItem}>
                <View style={styles.historyItemMain}>
                  <View style={styles.historyItemText}>
                    <Text style={styles.historyTitle}>
                      {formatHumanDate(execution.date)}
                    </Text>
                    <Text style={styles.historyMeta}>
                      {execution.status} • {formatExecutionTime(execution)}
                    </Text>
                    {(() => {
                      const noteText =
                        execution.trackingType === "list_calculated"
                          ? getListCalculatedExecutionComment(execution)
                          : execution.note?.trim() ?? "";
                      return noteText ? (
                        <Text style={styles.historyNote}>{noteText}</Text>
                      ) : null;
                    })()}
                    <ExecutionHistoryBreakdown execution={execution} />
                  </View>
                  <Pressable
                    style={styles.historyDeleteButton}
                    onPress={() => handleDeleteExecution(execution)}
                  >
                    <Text style={styles.historyDeleteIcon}>×</Text>
                  </Pressable>
                </View>
                {execution.trackingType === "execution" ? (
                  <Text style={styles.historyValue}>
                    {getExecutionEffectiveValue(execution) > 0
                      ? "Fait"
                      : "Non fait"}
                  </Text>
                ) : (
                <Text style={styles.historyValue}>
                  {getExecutionEffectiveValue(execution)}
                </Text>
                )}
              </View>
            ))
          ) : (
            <Text style={styles.helperText}>
              Aucune execution pour le moment.
            </Text>
          )}
        </View>
      </ScrollView>

      <Pressable
        style={styles.floatingSaveButton}
        onPress={() => {
          setSaveValue(
            task.trackingType === "simple" ? "1" : numericValue || "0",
          );
          setSaveNote("");
          openSaveSheet();
        }}
      >
        <Text style={styles.floatingSaveButtonIcon}>+</Text>
      </Pressable>

      <Modal
        animationType="slide"
        transparent
        visible={saveSheetVisible}
        onRequestClose={closeSaveSheet}
      >
        <View style={styles.saveModalOverlay}>
          <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : "height"}
            style={[styles.saveModalCard, styles.saveModalCardFullPage]}
          >
            <Text style={styles.saveModalTitle}>
              Sauvegarder l&apos;execution
            </Text>
            <Text style={styles.saveModalHint}>
              {task.trackingType === "list_calculated"
                ? "Remplissez la liste, ajoutez un commentaire si besoin, puis validez."
                : task.trackingType === "execution"
                  ? "Ajoutez une note puis choisissez Fait ou Non fait."
                  : "Ajoute une note optionnelle. Elle apparaitra dans l&apos;historique avec l&apos;heure."}
            </Text>
            <ScrollView
              keyboardDismissMode="on-drag"
              style={styles.saveModalScroll}
              contentContainerStyle={[
                styles.saveModalFormContent,
                !isKeyboardVisible &&
                  styles.saveModalFormContentWithFloatingActions,
              ]}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.reportingHeroCard}>
                <View style={styles.reportingHeroTopRow}>
                  <Pressable
                    accessibilityLabel="Modifier la date du rapport"
                    disabled={task.trackingType !== "list_calculated"}
                    onPress={() =>
                      task.trackingType === "list_calculated"
                        ? setSaveDatePickerVisible((current) => !current)
                        : undefined
                    }
                    style={styles.reportingHeroMetaRow}
                  >
                    <Ionicons
                      name="calendar-outline"
                      size={16}
                      color={colors.primary}
                    />
                    <Text style={styles.reportingHeroMetaText}>
                      Date : {formatHumanDate(saveDate)}
                    </Text>
                  </Pressable>
                  <View style={styles.reportingHeroBadge}>
                    <Text style={styles.reportingHeroBadgeText}>
                      {formatCompactNumber(projectedProgressPercent)}%
                    </Text>
                  </View>
                </View>
                <Text style={styles.reportingHeroTitle}>Reporting form</Text>
                <Text style={styles.reportingHeroSubtitle}>{task.title}</Text>
                <Text style={styles.reportingHeroDescription}>
                  {buildExecutionInstruction(task)}
                </Text>
              </View>

              <View style={styles.reportingSummaryCard}>
                <View style={styles.reportingSummaryHeader}>
                  <View>
                    <Text style={styles.saveModalTotalLabel}>
                      Total execution
                    </Text>
                    <Text style={styles.reportingSummaryValue}>
                      {formatCompactNumber(projectedTotal)}
                    </Text>
                  </View>
                  <View style={styles.reportingSummaryMiniBadge}>
                    <Text style={styles.reportingSummaryMiniBadgeText}>
                      {getTrackingTypeLabel(task.trackingType)}
                    </Text>
                  </View>
                </View>

                <View style={styles.reportingProgressTrack}>
                  <View
                    style={[
                      styles.reportingProgressFill,
                      {
                        width: `${Math.max(6, Math.min(100, projectedProgressPercent))}%`,
                      },
                    ]}
                  />
                </View>

                <View style={styles.reportingSummaryStats}>
                  <View style={styles.reportingSummaryStat}>
                    <Text style={styles.reportingSummaryStatLabel}>
                      Valeur realisee
                    </Text>
                    <Text style={styles.reportingSummaryStatValue}>
                      {formatCompactNumber(projectedTotal)}
                    </Text>
                  </View>
                  <View style={styles.reportingSummaryStat}>
                    <Text style={styles.reportingSummaryStatLabel}>
                      Reste a realiser
                    </Text>
                    <Text style={styles.reportingSummaryStatValue}>
                      {formatCompactNumber(remainingValue)}
                    </Text>
                  </View>
                  <View style={styles.reportingSummaryStat}>
                    <Text style={styles.reportingSummaryStatLabel}>
                      Depassement
                    </Text>
                    <Text style={styles.reportingSummaryStatValue}>
                      {formatCompactNumber(
                        Math.max(projectedTotal - targetValue, 0),
                      )}
                    </Text>
                  </View>
                  <View style={styles.reportingSummaryStat}>
                    <Text style={styles.reportingSummaryStatLabel}>Statut</Text>
                    <Text style={styles.reportingSummaryStatValue}>
                      {projectedTotal > 0 ? "En cours" : "A remplir"}
                    </Text>
                  </View>
                </View>
              </View>

              <View style={styles.reportingFormCard}>
                <Text style={styles.reportingSectionTitle}>
                  Saisie de l&apos;execution
                </Text>
                {task.trackingType === "list_calculated" ? (
                  (task.valueConfig.listType ?? "single") === "single" ? (
                    <CashierListInputLegacy
                      items={cashierItems}
                      onItemsChange={setCashierItems}
                    />
                  ) : (
                    <View style={styles.saveModalFormBlock}>
                      <Text style={styles.saveModalFieldLabel}>
                        Valeurs de la liste
                      </Text>
                      <TextInput
                        value={listValuesText}
                        onChangeText={setListValuesText}
                        placeholder="Ex: 3, 5, 2.5"
                        placeholderTextColor={colors.subtleText}
                        style={styles.saveModalValueInput}
                      />
                    </View>
                  )
                ) : task.trackingType === "execution" ? (
                  <Text style={styles.reportingHintText}>
                    Ajoutez seulement une note. Le statut sera choisi en bas.
                  </Text>
                ) : task.trackingType === "counter" ||
                  task.trackingType === "simple" ? (
                  <TextInput
                    value={saveValue}
                    onChangeText={setSaveValue}
                    keyboardType="default"
                    returnKeyType="done"
                    onSubmitEditing={() => Keyboard.dismiss()}
                    placeholder="Valeur"
                    placeholderTextColor={colors.subtleText}
                    style={styles.saveModalValueInput}
                  />
                ) : (
                  <Text style={styles.reportingHintText}>
                    La valeur est deja definie sur l&apos;ecran principal.
                    Validez simplement pour l&apos;enregistrer avec votre note.
                  </Text>
                )}
              </View>

              <View style={styles.reportingFormCard}>
                <Text style={styles.reportingSectionTitle}>Commentaires</Text>
                {task.trackingType === "list_calculated" ? (
                  <View style={styles.saveModalFormBlock}>
                    <Text style={styles.saveModalFieldLabel}>
                      Titre du tableau
                    </Text>
                    <TextInput
                      value={saveListTitle}
                      onChangeText={setSaveListTitle}
                      placeholder="Ex: Courses du lundi"
                      placeholderTextColor={colors.subtleText}
                      style={styles.saveModalValueInput}
                    />
                  </View>
                ) : null}
                <TextInput
                  value={saveNote}
                  onChangeText={setSaveNote}
                  autoFocus={false}
                  multiline
                  placeholder="Ajouter une note..."
                  placeholderTextColor={colors.subtleText}
                  style={styles.reportingNoteInput}
                />
              </View>

              {task.trackingType === "execution" ? (
                <View style={styles.saveModalActions}>
                  <SecondaryButton
                    title="Non fait"
                    onPress={() => void handleSave("0")}
                    disabled={saving}
                  />
                  <PrimaryButton
                    title="Fait"
                    onPress={() => void handleSave("1")}
                    disabled={saving}
                  />
                </View>
              ) : task.trackingType !== "list_calculated" ? (
                <View style={styles.saveModalActions}>
                  <SecondaryButton title="Annuler" onPress={closeSaveSheet} />
                  <PrimaryButton title="Valider" onPress={handleSave} />
                </View>
              ) : null}
            </ScrollView>

            {task.trackingType === "list_calculated" ? (
              !isKeyboardVisible ? (
                <View
                  style={[
                    styles.saveModalActions,
                    styles.saveModalActionsIconRight,
                    styles.saveModalActionsFloating,
                  ]}
                >
                  <Pressable
                    accessibilityLabel="Annuler"
                    style={[
                      styles.saveModalIconButton,
                      styles.saveModalIconButtonMuted,
                    ]}
                    onPress={closeSaveSheet}
                  >
                    <Ionicons name="close" size={22} color={colors.text} />
                  </Pressable>
                  <Pressable
                    accessibilityLabel="Valider"
                    style={[
                      styles.saveModalIconButton,
                      styles.saveModalIconButtonAccent,
                    ]}
                    onPress={handleListCalculatedConfirm}
                  >
                    <Ionicons name="checkmark" size={22} color="#0E1713" />
                  </Pressable>
                </View>
              ) : (
                <View style={styles.saveModalActions}>
                  <SecondaryButton title="Annuler" onPress={closeSaveSheet} />
                  <PrimaryButton title="Valider" onPress={handleSave} />
                </View>
              )
            ) : null}
          </KeyboardAvoidingView>
        </View>
      </Modal>

      {saveDatePickerVisible ? (
        <DateTimePicker
          mode="date"
          value={dateKeyToDate(saveDate || todayKey())}
          display={Platform.OS === "ios" ? "spinner" : "default"}
          onChange={handleSaveDateChange}
        />
      ) : null}
    </ScreenContainer>
  );
}

function ExecutionHistoryBreakdown({ execution }: { execution: Execution }) {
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
      <View style={styles.historyBreakdownSection}>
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
        <View style={styles.historyBreakdownActions}>
          <Pressable
            accessibilityLabel="Partager la liste"
            onPress={handleShareBreakdown}
            style={styles.historyBreakdownActionButton}
          >
            <Ionicons name="share-social-outline" size={16} color={colors.text} />
          </Pressable>
          <Pressable
            accessibilityLabel="Imprimer la liste"
            onPress={handlePrintBreakdown}
            style={styles.historyBreakdownActionButton}
          >
            <Ionicons name="print-outline" size={16} color={colors.text} />
          </Pressable>
        </View>
      </View>
    );
  }

  if (cashierRows.length) {
    return (
      <View style={styles.historyBreakdownSection}>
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
            <View
              key={`${execution.id}-${item.id}-${index}`}
              style={styles.historyBreakdownRow}
            >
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
          ))}
          <View style={styles.historyBreakdownFooter}>
            <Text style={styles.historyBreakdownTotalLabel}>Total</Text>
            <Text style={styles.historyBreakdownTotalValue}>{totalLabel}</Text>
          </View>
        </View>
        <View style={styles.historyBreakdownActions}>
          <Pressable
            accessibilityLabel="Partager la liste"
            onPress={handleShareBreakdown}
            style={styles.historyBreakdownActionButton}
          >
            <Ionicons
              name="share-social-outline"
              size={16}
              color={colors.text}
            />
          </Pressable>
          <Pressable
            accessibilityLabel="Imprimer la liste"
            onPress={handlePrintBreakdown}
            style={styles.historyBreakdownActionButton}
          >
            <Ionicons name="print-outline" size={16} color={colors.text} />
          </Pressable>
        </View>
      </View>
    );
  }

  if (!listValues.length) {
    return null;
  }

  return (
    <View style={styles.historyBreakdownSection}>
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
        <Pressable
          accessibilityLabel="Partager la liste"
          onPress={handleShareBreakdown}
          style={styles.historyBreakdownActionButton}
        >
          <Ionicons name="share-social-outline" size={16} color={colors.text} />
        </Pressable>
        <Pressable
          accessibilityLabel="Imprimer la liste"
          onPress={handlePrintBreakdown}
          style={styles.historyBreakdownActionButton}
        >
          <Ionicons name="print-outline" size={16} color={colors.text} />
        </Pressable>
      </View>
    </View>
  );
}

function buildCashierDraftDelta(
  initialItems: CashierLineItem[],
  nextItems: CashierLineItem[],
) {
  const initialById = new Map(
    initialItems.map((item) => [item.id, item] as const),
  );
  const actions: Array<{
    id: string;
    kind: "added" | "modified" | "removed";
    before?: CashierLineItem;
    after?: CashierLineItem;
  }> = [];

  nextItems.forEach((item) => {
    const previous = initialById.get(item.id);
    if (!previous) {
      actions.push({ id: item.id, kind: "added", after: item });
      return;
    }

    if (!areCashierItemsEqual(previous, item)) {
      actions.push({
        id: item.id,
        kind: "modified",
        before: previous,
        after: item,
      });
    }

    initialById.delete(item.id);
  });

  initialById.forEach((item) => {
    actions.push({ id: item.id, kind: "removed", before: item });
  });

  const currentTotal = actions.reduce(
    (sum, item) =>
      sum + (item.after ? getCashierExecutionTotal(item.after) : 0),
    0,
  );
  const baselineTotal = actions.reduce(
    (sum, item) =>
      sum + (item.before ? getCashierExecutionTotal(item.before) : 0),
    0,
  );

  return { actions, currentTotal, baselineTotal };
}

function buildCashierActionHistory(
  actions: Array<{
    id: string;
    kind: "added" | "modified" | "removed";
    before?: CashierLineItem;
    after?: CashierLineItem;
  }>,
): ExecutionAction[] {
  return actions.map((action) => ({
    id: createId("action"),
    type: "save",
    timestamp: new Date().toISOString(),
    label: buildCashierHistoryLineLabel(action),
    valueSnapshot: action.after?.total ?? action.before?.total ?? 0,
  }));
}

function buildCashierReportLines(
  actions: Array<{
    id: string;
    kind: "added" | "modified" | "removed";
    before?: CashierLineItem;
    after?: CashierLineItem;
  }>,
) {
  return actions.map((action) => formatCashierHistoryLine(action));
}

function buildExecutionNoteWithReportLines(
  note: string,
  reportLines: string[],
) {
  const trimmedNote = note.trim();
  if (!reportLines.length) {
    return trimmedNote;
  }

  const reportText = reportLines.join("\n");
  if (!trimmedNote) {
    return reportText;
  }

  return `${reportText}\n\nNote: ${trimmedNote}`;
}

function buildCashierHistoryLineLabel(action: {
  kind: "added" | "modified" | "removed";
  before?: CashierLineItem;
  after?: CashierLineItem;
}) {
  const source = action.after ?? action.before;
  if (!source) return "Aucune action";

  const label = formatCashierLabelWithoutPrice(source).trim() || source.product;
  const quantityLabel = formatCompactNumber(source.quantity);

  if (action.kind === "removed") {
    return `-${quantityLabel} ${label}`;
  }

  return `${quantityLabel} ${label}`;
}

function formatCashierHistoryLine(action: {
  kind: "added" | "modified" | "removed";
  before?: CashierLineItem;
  after?: CashierLineItem;
}) {
  const source = action.after ?? action.before;
  if (!source) return "Aucune action";

  const label = formatCashierLabelWithoutPrice(source).trim() || source.product;
  const quantityLabel = formatCompactNumber(source.quantity);

  if (action.kind === "removed") {
    return `-${quantityLabel} ${label} ${formatCashierAmount(source.total)}`;
  }

  return `${quantityLabel} ${label} ${formatCashierAmount(source.total)}`;
}

function areCashierItemsEqual(left: CashierLineItem, right: CashierLineItem) {
  return (
    left.product === right.product &&
    left.quantity === right.quantity &&
    left.unitPrice === right.unitPrice &&
    left.total === right.total &&
    left.currency === right.currency &&
    left.priceValidated === right.priceValidated
  );
}

function buildExecutionPayload({
  task,
  date,
  saveValue,
  numericValue,
  note,
  listTitle,
  listValuesText,
  baselineCashierItems,
  baselineListValues,
  cashierItems,
  configuredPointItems,
  selectedPointIds,
  selectedEvolutionIndex,
  evolutionSteps,
}: {
  task: Task;
  date: string;
  saveValue: string;
  numericValue: string;
  note: string;
  listTitle: string;
  listValuesText: string;
  baselineCashierItems: CashierLineItem[];
  baselineListValues: number[];
  cashierItems: CashierLineItem[];
  configuredPointItems: { id: string; label: string; value: number }[];
  selectedPointIds: string[];
  selectedEvolutionIndex: number;
  evolutionSteps: string[];
}): Omit<Execution, "taskId" | "id" | "ownerId"> {
  const parsedSaveValue = Math.max(0, Number(saveValue) || 0);

  if (task.trackingType === "simple") {
    const value = parsedSaveValue;
    return {
      date,
      note: note.trim(),
      value,
      simpleValue: value,
      status: value > 0 ? "done" : "not_done",
      trackingType: "simple",
    };
  }

  if (task.trackingType === "execution") {
    const value = parsedSaveValue;
    return {
      date,
      note: note.trim(),
      value,
      executionValue: value,
      status: value > 0 ? "done" : "not_done",
      trackingType: "execution",
    };
  }

  if (task.trackingType === "counter") {
    const value = parsedSaveValue;
    return {
      date,
      note: note.trim(),
      value,
      counterValue: value,
      status: value > 0 ? "done" : "not_done",
      trackingType: "counter",
    };
  }

  if (task.trackingType === "list_calculated") {
    const isSingleList = (task.valueConfig.listType ?? "single") === "single";
    const trimmedListTitle = listTitle.trim();
    if (isSingleList) {
      const normalizedCashierItems = ensureUniqueCashierItemIds(cashierItems);
      const sessionDelta = buildCashierDraftDelta(
        baselineCashierItems,
        normalizedCashierItems,
      );
      const actionHistory = buildCashierActionHistory(sessionDelta.actions);
      const reportLines = buildCashierReportLines(sessionDelta.actions);
      const listValues = normalizedCashierItems.map((item) =>
        getCashierExecutionTotal(item),
      );
      const value = listValues.reduce((total, item) => total + item, 0);

      return {
        date,
        note: buildExecutionNoteWithReportLines(note, reportLines),
        ...(trimmedListTitle ? { listTitle: trimmedListTitle } : {}),
        value,
        listValues,
        cashierItems: normalizedCashierItems,
        ...(actionHistory.length ? { actionHistory } : {}),
        status: value > 0 ? "done" : "not_done",
        trackingType: "list_calculated",
      };
    }

    const listValues = parseNumberCsv(listValuesText);
    const addedValues = listValues.slice(baselineListValues.length);
    const actionHistory = addedValues.map((value, index) => ({
      id: createId("action"),
      type: "save" as const,
      timestamp: new Date().toISOString(),
      label: `Element ${baselineListValues.length + index + 1}`,
      valueSnapshot: value,
    }));
    const reportLines = addedValues.map(
      (value, index) =>
        `Element ${baselineListValues.length + index + 1} | ${formatCashierAmount(value)}`,
    );
    const value = listValues.reduce((total, item) => total + item, 0);

    return {
      date,
      note: buildExecutionNoteWithReportLines(note, reportLines),
      ...(trimmedListTitle ? { listTitle: trimmedListTitle } : {}),
      value,
      listValues,
      ...(actionHistory.length ? { actionHistory } : {}),
      status: value > 0 ? "done" : "not_done",
      trackingType: "list_calculated",
    };
  }

  if (task.trackingType === "pointage_calculation") {
    const selectedPointValues = configuredPointItems
      .filter((item) => selectedPointIds.includes(item.id))
      .map((item) => item.value);
    const value = selectedPointValues.reduce((total, item) => total + item, 0);
    return {
      date,
      note: note.trim(),
      value,
      selectedPointValues,
      pointedCount: selectedPointValues.length,
      pointedTotal: configuredPointItems.length,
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
  return {
    date,
    note: note.trim(),
    value,
    evolutionStepIndex: selectedEvolutionIndex,
    evolutionStepLabel: stepLabel,
    status: selectedEvolutionIndex > 0 ? "done" : "not_done",
    trackingType: "evolution",
  };
}

function buildExecutionInstruction(task: Task) {
  if (task.trackingType === "simple")
    return "Suivez la valeur de debut a fin puis enregistrez-la.";
  if (task.trackingType === "execution")
    return "Ajoutez une note puis choisissez Fait ou Non fait.";
  if (task.trackingType === "counter")
    return "Saisissez la valeur de cette execution puis enregistrez-la.";
  if (
    task.trackingType === "list_calculated" &&
    (task.valueConfig.listType ?? "single") === "single"
  )
    return "Ajoutez les achats en langage naturel. Ling calcule chaque ligne et additionne la liste.";
  if (task.trackingType === "list_calculated")
    return "Renseignez les valeurs de la liste. Ling calculera automatiquement leur somme.";
  if (task.trackingType === "pointage_calculation")
    return "Cochez les points realises. Le total sera additionne automatiquement.";
  if (task.trackingType === "evolution")
    return "Choisissez l etape atteinte pour mettre a jour la progression.";
  return "Renseignez votre execution du jour puis sauvegardez pour mettre le suivi a jour.";
}

function buildProgressSummary(
  task: Task,
  projectedTotal: number,
  remainingValue: number,
) {
  if (remainingValue <= 0) {
    return `Avec cette saisie, vous aurez atteint ou depasse la cible de ${task.targetValue}.`;
  }
  return `Avec cette saisie, vous serez a ${projectedTotal} / ${task.targetValue}. Il restera ${remainingValue} a faire.`;
}

function formatExecutionTime(execution: Execution) {
  return execution.createdAt
    ? formatClockTime(execution.createdAt)
    : "00:00:00";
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
  windowTarget: number;
  viewTarget: number;
}) {
  const currentViewValue =
    viewMode === "day" ? selectedDateValue : selectedWindowTotal;
  const progressNumerator =
    viewMode === "period" ? currentValue - startValue : currentViewValue;
  const progressHelper =
    viewMode === "day"
      ? `${formatCompactNumber(progressNumerator)} / ${formatCompactNumber(dailyTarget)} cible du jour`
      : viewMode === "week"
        ? `${formatCompactNumber(progressNumerator)} / ${formatCompactNumber(windowTarget)} cible de la vue`
        : `${formatCompactNumber(progressNumerator)} / ${formatCompactNumber(globalObjective)} objectif global`;

  return (
    <View style={styles.simpleOverviewCard}>
      <View style={styles.simpleSwitchRow}>
        {(
          [
            ["day", "Jour"],
            ["week", "Semaine"],
            ["period", "Periode"],
          ] as const
        ).map(([mode, label]) => {
          const selected = viewMode === mode;
          return (
            <Pressable
              key={mode}
              style={[
                styles.simpleSwitchChip,
                selected && styles.simpleSwitchChipActive,
              ]}
              onPress={() => onChangeViewMode(mode)}
            >
              <Text
                style={[
                  styles.simpleSwitchChipText,
                  selected && styles.simpleSwitchChipTextActive,
                ]}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.simpleOverviewEyebrow}>Suivi efficace</Text>
      <View style={styles.simpleOverviewHeader}>
        <View>
          <Text style={styles.simpleOverviewTitle}>
            Progression quotidienne
          </Text>
          <Text style={styles.simpleOverviewPercent}>
            {Math.round(completionRatio * 100)} %
          </Text>
          <Text style={styles.simpleOverviewSubtle}>{progressHelper}</Text>
        </View>
        <View style={styles.simpleOverviewTrend}>
          <Text style={styles.simpleOverviewTrendValue}>
            {formatCompactNumber(dailyTarget)}
          </Text>
          <Text style={styles.simpleOverviewTrendLabel}>cible journaliere</Text>
        </View>
      </View>

      <View style={styles.simpleRangeHeader}>
        <Pressable style={styles.simpleRangeButton} onPress={onPrevious}>
          <Text style={styles.simpleRangeButtonText}>‹</Text>
        </Pressable>
        <Text style={styles.simpleRangeTitle}>{viewLabel}</Text>
        <Pressable style={styles.simpleRangeButton} onPress={onNext}>
          <Text style={styles.simpleRangeButtonText}>›</Text>
        </Pressable>
      </View>

      <View style={styles.simpleOverviewProgressTrack}>
        <View
          style={[
            styles.simpleOverviewProgressFill,
            { width: `${Math.max(6, completionRatio * 100)}%` },
          ]}
        />
      </View>
      <Text style={styles.simpleOverviewRange}>
        Debut {formatCompactNumber(startValue)} • Actuel{" "}
        {formatCompactNumber(currentValue)} • Objectif{" "}
        {formatCompactNumber(targetValue)}
      </Text>

      <View style={styles.simpleChartCard}>
        <View style={styles.simpleChartGrid}>
          {chartSeries.map((item) => (
            <View key={item.date} style={styles.simpleChartColumnWrap}>
              <View style={styles.simpleChartColumnTrack}>
                <View
                  style={[
                    styles.simpleChartColumn,
                    item.active
                      ? styles.simpleChartColumnActive
                      : styles.simpleChartColumnMuted,
                    {
                      height: `${Math.max(8, (item.value / chartMax) * 100)}%`,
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
          value={formatCompactNumber(currentValue)}
        />
        <SimpleMetricCard
          label={viewMode === "day" ? "Valeur du jour" : "Valeur periode"}
          value={formatCompactNumber(
            viewMode === "day" ? selectedDateValue : selectedWindowTotal,
          )}
        />
        <SimpleMetricCard
          label="Cible journaliere"
          value={formatCompactNumber(dailyTarget)}
        />
        <SimpleMetricCard
          label="Restant / occurrence"
          value={formatCompactNumber(remainingOccurrences)}
        />
        <SimpleMetricCard
          label="Restant global"
          value={formatCompactNumber(globalRemaining)}
        />
        <SimpleMetricCard label="Jours restants" value={`${daysRemaining}`} />
        <SimpleMetricCard
          label="Occurrences restantes"
          value={`${remainingOccurrences}`}
        />
      </View>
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

function formatCompactNumber(value: number) {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? `${rounded}` : `${rounded.toFixed(1)}`;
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
        active: true,
      };
    });
  }

  const totalDays = Math.max(1, getDateDiffInDays(startDate, endDate) + 1);
  const bucketCount = Math.min(7, totalDays);
  const bucketSize = Math.max(1, Math.ceil(totalDays / bucketCount));

  return Array.from({ length: bucketCount }, (_, index) => {
    const bucketStart = addDays(startDate, index * bucketSize);
    const bucketEnd =
      index === bucketCount - 1
        ? endDate
        : addDays(bucketStart, bucketSize - 1);
    let total = 0;
    for (
      let cursor = bucketStart;
      cursor <= bucketEnd;
      cursor = addDays(cursor, 1)
    ) {
      total += executionValuesByDate[cursor] ?? 0;
    }
    return {
      date: bucketStart,
      label: `${index + 1}`,
      value: total,
      active: true,
    };
  });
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
    const weekEnd = addDays(weekStart, 6);
    return `${formatHumanDate(weekStart)} - ${formatHumanDate(weekEnd)}`;
  }

  return `${formatHumanDate(startDate)} - ${formatHumanDate(endDate)}`;
}

function shiftSimpleAnchor(
  anchorDate: string,
  mode: "day" | "week" | "period",
  direction: -1 | 1,
) {
  if (mode === "day") return addDays(anchorDate, direction);
  if (mode === "week") return addDays(anchorDate, direction * 7);
  return anchorDate;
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
  const day = date.getDay();
  const offset = day === 0 ? -6 : 1 - day;
  date.setDate(date.getDate() + offset);
  return dateToKey(date);
}

function getDateDiffInDays(startDate: string, endDate: string) {
  const start = dateKeyToDate(startDate);
  const end = dateKeyToDate(endDate);
  return Math.floor((end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000));
}

const styles = StyleSheet.create({
  content: { gap: spacing.md, paddingBottom: spacing.xxl },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    gap: spacing.sm,
    padding: spacing.lg,
    ...shadow.card,
  },
  compactCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    gap: spacing.sm,
    padding: spacing.lg,
    ...shadow.card,
  },
  heroCard: {
    backgroundColor: "#16213B",
    borderRadius: radii.xl,
    gap: spacing.sm,
    padding: spacing.lg,
    ...shadow.card,
  },
  heroMainRow: { alignItems: "center", flexDirection: "row", gap: spacing.md },
  heroValueBlock: { flex: 1, gap: 4 },
  heroAside: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.08)",
    borderRadius: radii.lg,
    minWidth: 92,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  heroAsideLabel: { color: "#AEBAD3", fontSize: 13, fontWeight: "700" },
  heroAsideValue: { color: "#FFFFFF", fontSize: 25, fontWeight: "800" },
  heroAsideHint: { color: "#C8D3E8", fontSize: 13 },
  heroInstruction: { color: "#D9E2F3", fontSize: 14, lineHeight: 20 },
  label: { color: colors.subtleText, fontSize: 14 },
  counter: { color: "#FFFFFF", fontSize: 40, fontWeight: "900" },
  caption: { color: "#B8C7E2", fontSize: 13 },
  sectionTitle: { color: colors.text, fontSize: 16, fontWeight: "700" },
  helperText: { color: colors.subtleText, fontSize: 14, lineHeight: 20 },
  actions: { flexDirection: "row", gap: spacing.sm },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  chip: {
    backgroundColor: colors.muted,
    borderRadius: 999,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
  },
  chipSelected: { backgroundColor: colors.primary },
  chipText: { color: colors.text, fontSize: 14, fontWeight: "600" },
  chipTextSelected: { color: "#FFFFFF" },
  compactStatsRow: { flexDirection: "row", gap: spacing.sm },
  statCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    flex: 1,
    gap: 2,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    ...shadow.card,
  },
  statLabel: { color: colors.subtleText, fontSize: 13, fontWeight: "700" },
  statValue: { color: colors.text, fontSize: 22, fontWeight: "800" },
  statStatus: {
    color: colors.primary,
    fontSize: 16,
    fontWeight: "800",
    marginTop: 4,
  },
  inlineInfoCard: {
    backgroundColor: "#EEF3FB",
    borderRadius: radii.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
  },
  historyCaption: { color: colors.subtleText, fontSize: 13 },
  simpleSwitchRow: {
    backgroundColor: "#1A1D22",
    borderRadius: 12,
    flexDirection: "row",
    gap: 8,
    padding: 6,
  },
  simpleSwitchChip: {
    alignItems: "center",
    borderRadius: 9,
    flex: 1,
    paddingVertical: 10,
  },
  simpleSwitchChipActive: {
    backgroundColor: "#2A2F38",
  },
  simpleSwitchChipText: {
    color: "#8C929D",
    fontSize: 14,
    fontWeight: "700",
  },
  simpleSwitchChipTextActive: {
    color: "#FFFFFF",
  },
  simpleOverviewCard: {
    backgroundColor: "#131417",
    borderRadius: radii.xl,
    gap: spacing.sm,
    padding: spacing.lg,
    ...shadow.card,
  },
  simpleOverviewEyebrow: {
    color: "#8C929D",
    fontSize: 13,
    fontWeight: "700",
    textTransform: "uppercase",
  },
  simpleOverviewHeader: {
    alignItems: "flex-start",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  simpleOverviewTitle: {
    color: "#D8DCE2",
    fontSize: 19,
    fontWeight: "600",
  },
  simpleOverviewPercent: {
    color: "#FFFFFF",
    fontSize: 36,
    fontWeight: "900",
    marginTop: 4,
  },
  simpleOverviewSubtle: {
    color: "#8C929D",
    fontSize: 13,
    marginTop: 2,
  },
  simpleOverviewTrend: {
    alignItems: "flex-end",
    paddingTop: 8,
  },
  simpleOverviewTrendValue: {
    color: "#D4F85A",
    fontSize: 19,
    fontWeight: "800",
  },
  simpleOverviewTrendLabel: {
    color: "#8C929D",
    fontSize: 13,
    marginTop: 4,
  },
  simpleRangeHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  simpleRangeButton: {
    alignItems: "center",
    backgroundColor: "#1A1D22",
    borderRadius: 999,
    height: 32,
    justifyContent: "center",
    width: 32,
  },
  simpleRangeButtonText: {
    color: "#FFFFFF",
    fontSize: 19,
    fontWeight: "700",
    lineHeight: 20,
  },
  simpleRangeTitle: {
    color: "#D8DCE2",
    fontSize: 14,
    fontWeight: "700",
    textAlign: "center",
  },
  simpleOverviewProgressTrack: {
    backgroundColor: "#23262D",
    borderRadius: 999,
    height: 10,
    overflow: "hidden",
  },
  simpleOverviewProgressFill: {
    backgroundColor: "#2B91FF",
    borderRadius: 999,
    height: "100%",
  },
  simpleOverviewRange: {
    color: "#B1B7C3",
    fontSize: 13,
    lineHeight: 20,
  },
  simpleChartCard: {
    backgroundColor: "#181B20",
    borderColor: "#242831",
    borderRadius: radii.lg,
    borderWidth: 1,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.md,
  },
  simpleChartGrid: {
    alignItems: "flex-end",
    flexDirection: "row",
    gap: 10,
    height: 148,
  },
  simpleChartColumnWrap: {
    alignItems: "center",
    flex: 1,
    gap: 8,
    justifyContent: "flex-end",
  },
  simpleChartColumnTrack: {
    alignItems: "center",
    backgroundColor: "#23262D",
    borderRadius: 8,
    flex: 1,
    justifyContent: "flex-end",
    overflow: "hidden",
    width: "100%",
  },
  simpleChartColumn: {
    borderRadius: 8,
    minHeight: 8,
    width: "100%",
  },
  simpleChartColumnActive: {
    backgroundColor: "#2B91FF",
  },
  simpleChartColumnMuted: {
    backgroundColor: "#3A404A",
  },
  simpleChartLabel: {
    color: "#868D99",
    fontSize: 13,
    fontWeight: "700",
    textTransform: "uppercase",
  },
  simpleChartLabelActive: {
    color: "#D9E6FF",
  },
  simpleMetricGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  simpleMetricCard: {
    backgroundColor: "#1A1D22",
    borderColor: "#252A33",
    borderRadius: radii.lg,
    borderWidth: 1,
    minWidth: "47%",
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
  },
  simpleMetricLabel: {
    color: "#8C929D",
    fontSize: 13,
    fontWeight: "700",
    textTransform: "uppercase",
  },
  simpleMetricValue: {
    color: "#FFFFFF",
    fontSize: 23,
    fontWeight: "800",
    marginTop: 8,
  },
  compactHeaderRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  historyItem: {
    borderTopColor: colors.border,
    borderTopWidth: 1,
    gap: 8,
    paddingTop: 10,
  },
  historyItemMain: {
    alignItems: "flex-start",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  historyItemText: { flex: 1, paddingRight: 10 },
  historyTitle: { color: colors.text, fontSize: 15, fontWeight: "700" },
  historyMeta: { color: colors.subtleText, fontSize: 13 },
  historyNote: {
    color: colors.text,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 6,
    maxWidth: 240,
  },
  historyBreakdownSection: {
    gap: 8,
    marginTop: spacing.sm,
  },
  historyBreakdownCard: {
    backgroundColor: "#161B22",
    borderColor: colors.border,
    borderRadius: radii.md,
    borderWidth: 1,
    overflow: "hidden",
  },
  historyBreakdownTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "800",
    paddingHorizontal: spacing.sm,
    paddingTop: 12,
  },
  historyBreakdownHeader: {
    backgroundColor: "#1B212A",
    flexDirection: "row",
    paddingHorizontal: spacing.sm,
    paddingVertical: 8,
  },
  historyBreakdownHead: {
    color: colors.subtleText,
    fontSize: 13,
    fontWeight: "700",
    textTransform: "uppercase",
  },
  historyBreakdownHeadLabel: {
    flex: 1,
  },
  historyBreakdownHeadNumeric: {
    color: colors.subtleText,
    fontSize: 13,
    fontWeight: "700",
    minWidth: 52,
    textAlign: "right",
    textTransform: "uppercase",
  },
  historyBreakdownRow: {
    alignItems: "center",
    borderTopColor: colors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    paddingHorizontal: spacing.sm,
    paddingVertical: 10,
  },
  historyBreakdownRowSimple: {
    alignItems: "center",
    borderTopColor: colors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    paddingHorizontal: spacing.sm,
    paddingVertical: 10,
  },
  historyBreakdownCell: {
    color: colors.text,
    fontSize: 13,
    lineHeight: 18,
  },
  historyBreakdownCellLabel: {
    flex: 1,
    paddingRight: spacing.sm,
  },
  historyBreakdownCellNumeric: {
    color: colors.text,
    fontSize: 13,
    minWidth: 52,
    textAlign: "right",
  },
  historyBreakdownFooter: {
    alignItems: "center",
    borderTopColor: colors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: spacing.sm,
    paddingVertical: 10,
  },
  historyBreakdownTotalLabel: {
    color: colors.subtleText,
    fontSize: 13,
    fontWeight: "700",
    textTransform: "uppercase",
  },
  historyBreakdownTotalValue: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: "800",
  },
  historyBreakdownActions: {
    flexDirection: "row",
    gap: spacing.sm,
    justifyContent: "flex-end",
  },
  historyBreakdownActionButton: {
    alignItems: "center",
    backgroundColor: colors.muted,
    borderColor: colors.border,
    borderRadius: 999,
    borderWidth: 1,
    height: 32,
    justifyContent: "center",
    width: 32,
  },
  historyValue: { color: colors.primary, fontSize: 16, fontWeight: "800" },
  historyDeleteButton: {
    alignItems: "center",
    backgroundColor: colors.muted,
    borderRadius: 999,
    height: 28,
    justifyContent: "center",
    width: 28,
  },
  historyDeleteIcon: {
    color: "#FF7A7A",
    fontSize: 20,
    lineHeight: 22,
  },
  floatingSaveButton: {
    alignItems: "center",
    backgroundColor: colors.primary,
    borderRadius: 999,
    bottom: 18,
    justifyContent: "center",
    height: 58,
    position: "absolute",
    right: 18,
    width: 58,
    ...shadow.card,
  },
  floatingSaveButtonIcon: {
    color: "#0F1813",
    fontSize: 30,
    fontWeight: "700",
    lineHeight: 32,
  },
  saveModalOverlay: {
    backgroundColor: "rgba(0,0,0,0.45)",
    flex: 1,
    justifyContent: "flex-end",
  },
  saveModalBackdrop: {
    flex: 1,
  },
  saveModalCard: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    gap: spacing.md,
    padding: spacing.lg,
    paddingBottom: spacing.xl,
  },
  saveModalCardFullPage: {
    flex: 1,
  },
  noteSheetCard: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    gap: spacing.md,
    padding: spacing.lg,
    paddingBottom: spacing.xl,
  },
  noteSheetSummaryCard: {
    backgroundColor: colors.muted,
    borderColor: colors.border,
    borderRadius: radii.md,
    borderWidth: 1,
    gap: 4,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
  },
  noteSheetTotalValue: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "800",
  },
  saveModalTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "800",
  },
  saveModalHint: {
    color: colors.subtleText,
    fontSize: 13,
    lineHeight: 18,
  },
  saveModalScroll: {
    flex: 1,
  },
  saveModalFormContent: {
    flexGrow: 1,
    gap: spacing.md,
    paddingBottom: 4,
  },
  saveModalFormContentWithFloatingActions: {
    paddingBottom: 92,
  },
  reportingHeroCard: {
    backgroundColor: "#18212E",
    borderColor: "#2F3A4A",
    borderRadius: radii.xl,
    borderWidth: 1,
    gap: 10,
    padding: spacing.lg,
  },
  reportingHeroTopRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  reportingHeroMetaRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
  },
  reportingHeroMetaText: {
    color: colors.subtleText,
    fontSize: 12,
    fontWeight: "600",
  },
  reportingHeroBadge: {
    alignItems: "center",
    backgroundColor: "rgba(32, 192, 111, 0.14)",
    borderColor: colors.primary,
    borderRadius: 999,
    borderWidth: 1,
    minWidth: 64,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  reportingHeroBadgeText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: "800",
  },
  reportingHeroTitle: {
    color: colors.text,
    fontSize: 22,
    fontWeight: "900",
    letterSpacing: -0.4,
  },
  reportingHeroSubtitle: {
    color: colors.subtleText,
    fontSize: 14,
    fontWeight: "700",
  },
  reportingHeroDescription: {
    color: colors.subtleText,
    fontSize: 13,
    lineHeight: 19,
  },
  reportingSummaryCard: {
    backgroundColor: "#111820",
    borderColor: colors.border,
    borderRadius: radii.xl,
    borderWidth: 1,
    gap: 14,
    padding: spacing.lg,
  },
  reportingSummaryHeader: {
    alignItems: "flex-start",
    flexDirection: "row",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  reportingSummaryValue: {
    color: colors.text,
    fontSize: 28,
    fontWeight: "900",
    letterSpacing: -0.6,
    marginTop: 4,
  },
  reportingSummaryMiniBadge: {
    alignItems: "center",
    backgroundColor: "#132A23",
    borderColor: "rgba(32, 192, 111, 0.35)",
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  reportingSummaryMiniBadgeText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: "800",
  },
  reportingProgressTrack: {
    backgroundColor: "#1A2230",
    borderRadius: 999,
    height: 10,
    overflow: "hidden",
  },
  reportingProgressFill: {
    backgroundColor: colors.primary,
    borderRadius: 999,
    height: "100%",
  },
  reportingSummaryStats: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  reportingSummaryStat: {
    backgroundColor: "#121A24",
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    flexGrow: 1,
    flexBasis: "48%",
    gap: 4,
    padding: 12,
  },
  reportingSummaryStatLabel: {
    color: colors.subtleText,
    fontSize: 12,
    fontWeight: "700",
  },
  reportingSummaryStatValue: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "800",
  },
  reportingFormCard: {
    backgroundColor: "#141B25",
    borderColor: colors.border,
    borderRadius: radii.xl,
    borderWidth: 1,
    gap: spacing.md,
    padding: spacing.lg,
  },
  reportingSectionTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "800",
  },
  reportingHintText: {
    color: colors.subtleText,
    fontSize: 13,
    lineHeight: 19,
  },
  reportingNoteInput: {
    backgroundColor: colors.muted,
    borderColor: colors.border,
    borderRadius: radii.md,
    borderWidth: 1,
    color: colors.text,
    minHeight: 112,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    textAlignVertical: "top",
  },
  saveModalFormBlock: {
    gap: spacing.sm,
  },
  saveModalFieldLabel: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "700",
  },
  saveModalValueInput: {
    backgroundColor: colors.muted,
    borderColor: colors.border,
    borderRadius: radii.md,
    borderWidth: 1,
    color: colors.text,
    justifyContent: "center",
    minHeight: 52,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
  },
  saveModalTotalLabel: {
    color: colors.subtleText,
    fontSize: 13,
    fontWeight: "700",
    textTransform: "uppercase",
  },
  saveModalTotalValue: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "800",
    marginTop: 4,
  },
  saveModalInput: {
    backgroundColor: colors.muted,
    borderColor: colors.border,
    borderRadius: radii.md,
    borderWidth: 1,
    color: colors.text,
    minHeight: 112,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    textAlignVertical: "top",
  },
  saveModalActions: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  saveModalActionsIconRight: {
    justifyContent: "flex-end",
  },
  saveModalActionsFloating: {
    bottom: 18,
    position: "absolute",
    right: 18,
  },
  saveModalIconButton: {
    alignItems: "center",
    borderRadius: 999,
    height: 48,
    justifyContent: "center",
    width: 48,
  },
  saveModalIconButtonMuted: {
    backgroundColor: colors.muted,
    borderColor: colors.border,
    borderWidth: 1,
  },
  saveModalIconButtonAccent: {
    backgroundColor: colors.primary,
  },
});
