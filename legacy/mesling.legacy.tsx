import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
    Alert,
    Image,
    KeyboardAvoidingView,
    Modal,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from "react-native";
import Svg, { Rect } from "react-native-svg";

import { CreateTaskBottomSheet } from "@/components/CreateTaskBottomSheet";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { LoadingState } from "@/components/LoadingState";
import { LogoutIconButton } from "@/components/LogoutIconButton";
import { ScreenContainer } from "@/components/ScreenContainer";
import { useAuth } from "@/providers/AuthProvider";
import {
    logoutCurrentUser,
    updateCurrentUserPhotoFromDataUrl,
    updateCurrentUserPhotoFromUri,
    updateCurrentUserPhotoURL,
} from "@/services/authService";
import { subscribeGroups } from "@/services/groupsService";
import {
    deleteTask,
    saveExecution,
    subscribeAllExecutions,
    subscribeTasksForDate,
    updateTaskFields,
} from "@/services/tasksService";
import {
    addDays,
    dateKeyToDate,
    formatHumanDate,
    todayKey,
} from "@/utils/date";
import { logAppError } from "@/utils/logger";
import { subscribeTaskChangeLog, type TaskChange } from "@/services/taskChangeLogService";
import { activePalette } from "@/utils/activePalette";
import { getTrackingIconName } from "@/utils/trackingIcons";
import { getLingIcon } from "@/utils/lingIcons";
import { spacing } from "@/utils/theme";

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
import {
    getElapsedRhythmTarget,
    getExecutionEffectiveValue,
    getTrackingTypeLabel,
    type Execution,
    type Group,
    type Task,
} from "@/utils/types";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function MesLingScreen() {
  const router = useRouter();
  const { createTask } = useLocalSearchParams<{ createTask?: string }>();
  const insets = useSafeAreaInsets();
  const { user, loading: authLoading } = useAuth();
  const selectedDate = todayKey();
  const [chartMode, setChartMode] = useState<"week" | "day">("week");
  const [localAvatarUri, setLocalAvatarUri] = useState<string | null>(null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "progress" | "late">("all");
  const showWeeklyChart = false;
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sheetVisible, setSheetVisible] = useState(false);
  const [quickSaveTask, setQuickSaveTask] = useState<Task | null>(null);
  const [quickSaveValue, setQuickSaveValue] = useState("1");
  const [quickSaveNote, setQuickSaveNote] = useState("");
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);
  const [selectionArmed, setSelectionArmed] = useState(false);
  const [summaryTask, setSummaryTask] = useState<Task | null>(null);
  const [summaryChanges, setSummaryChanges] = useState<TaskChange[]>([]);
  const [tasksToDelete, setTasksToDelete] = useState<Task[] | null>(null);
  const [groupPickerVisible, setGroupPickerVisible] = useState(false);
  const [selectedGroupId, setSelectedGroupId] = useState("");
  const [selectionActionLoading, setSelectionActionLoading] = useState(false);
  const [deletingSelection, setDeletingSelection] = useState(false);

  useEffect(() => {
    if (!createTask) return;
    setSheetVisible(true);
    router.setParams({ createTask: undefined });
  }, [createTask, router]);

  useEffect(() => {
    if (authLoading) return undefined;
    if (!user) {
      setTasks([]);
      setLoading(false);
      setError(null);
      return undefined;
    }

    setLoading(true);
    setError(null);
    const unsubscribe = subscribeTasksForDate(
      selectedDate,
      (nextTasks) => {
        setTasks(nextTasks);
        setLoading(false);
      },
      (serviceError) => {
        logAppError("MesLingScreen.subscribeTasksForDate", serviceError);
        setError(serviceError.message);
        setLoading(false);
      },
    );

    return unsubscribe;
  }, [authLoading, selectedDate, user]);

  useEffect(() => {
    if (authLoading) return undefined;
    if (!user) {
      setExecutions([]);
      return undefined;
    }

    const unsubscribe = subscribeAllExecutions(
      (items) => setExecutions(items),
      (serviceError) =>
        logAppError("MesLingScreen.subscribeAllExecutions", serviceError),
    );

    return unsubscribe;
  }, [authLoading, user]);

  useEffect(() => {
    if (authLoading) return undefined;
    if (!user) {
      setGroups([]);
      return undefined;
    }

    const unsubscribe = subscribeGroups(
      (nextGroups) => setGroups(nextGroups),
      (serviceError) =>
        logAppError("MesLingScreen.subscribeGroups", serviceError),
    );

    return unsubscribe;
  }, [authLoading, user]);

  useEffect(() => {
    setSelectedTaskIds((current) =>
      current.filter((taskId) => tasks.some((task) => task.id === taskId)),
    );
  }, [tasks]);

  const executionTotalsByTask = useMemo(
    () =>
      executions.reduce<Record<string, number>>((accumulator, execution) => {
        accumulator[execution.taskId] =
          (accumulator[execution.taskId] ?? 0) +
          getExecutionEffectiveValue(execution);
        return accumulator;
      }, {}),
    [executions],
  );
  const selectedTaskSet = useMemo(
    () => new Set(selectedTaskIds),
    [selectedTaskIds],
  );
  const selectedTasks = useMemo(
    () => tasks.filter((task) => selectedTaskSet.has(task.id)),
    [selectedTaskSet, tasks],
  );
  const selectionMode = selectionArmed || selectedTaskIds.length > 0;
  const selectedTasksPinned =
    selectedTasks.length > 0 &&
    selectedTasks.every((task) => Boolean(task.pinned));
  const userDisplayName = useMemo(() => {
    const emailLocal = user?.email?.split("@")[0]?.trim() || "";
    const rawName =
      user?.displayName?.trim() ||
      (emailLocal.length <= 12 && !emailLocal.includes(".") ? emailLocal : "vous");
    const firstName = rawName.split(/\s+/)[0] ?? rawName;
    return firstName.charAt(0).toUpperCase() + firstName.slice(1);
  }, [user?.displayName, user?.email]);
  const userAvatarLabel = useMemo(() => {
    const source = user?.displayName?.trim() || user?.email?.trim() || "L";
    const firstWord = source.split(/\s+/)[0] ?? source;
    return (firstWord[0] ?? "L").toUpperCase();
  }, [user?.displayName, user?.email]);
  useEffect(() => {
    setLocalAvatarUri(user?.photoURL ?? null);
  }, [user?.photoURL, user?.uid]);
  const nextActionTask = useMemo(
    () =>
      tasks
        .slice()
        .sort(
          (left, right) =>
            left.endDate.localeCompare(right.endDate) ||
            left.startDate.localeCompare(right.startDate),
        )[0] ?? null,
    [tasks],
  );
  const weeklyChart = useMemo(() => {
    const weekStart = getWeekStart(todayKey());
    const totalsByDate = executions.reduce<Record<string, number>>(
      (accumulator, execution) => {
        accumulator[execution.date] =
          (accumulator[execution.date] ?? 0) +
          getExecutionEffectiveValue(execution);
        return accumulator;
      },
      {},
    );
    const series = Array.from({ length: 7 }, (_, index) => {
      const date = addDays(weekStart, index);
      return {
        date,
        label: dateKeyToDate(date).toLocaleDateString("fr-FR", {
          weekday: "narrow",
        }),
        value: totalsByDate[date] ?? 0,
        active: date === todayKey(),
      };
    });
    const max = Math.max(...series.map((item) => item.value), 1);
    return { series, max };
  }, [executions]);
  const dayChart = useMemo(() => {
    const bucketCount = 7;
    const today = todayKey();
    const todayExecutions = executions.filter(
      (execution) => execution.date === today,
    );
    const bucketSizeMinutes = Math.max(1, Math.floor((24 * 60) / bucketCount));
    const totalsByBucket = todayExecutions.reduce<Record<number, number>>(
      (accumulator, execution) => {
        const sourceDate = execution.createdAt
          ? new Date(execution.createdAt)
          : dateKeyToDate(execution.date);
        const minutes = sourceDate.getHours() * 60 + sourceDate.getMinutes();
        const bucket = Math.min(
          bucketCount - 1,
          Math.floor(minutes / bucketSizeMinutes),
        );
        accumulator[bucket] =
          (accumulator[bucket] ?? 0) + getExecutionEffectiveValue(execution);
        return accumulator;
      },
      {},
    );
    const series = Array.from({ length: bucketCount }, (_, index) => {
      const startHour = Math.round((index * 24) / bucketCount);
      const endHour =
        index === bucketCount - 1
          ? 24
          : Math.round(((index + 1) * 24) / bucketCount);
      const activeBucket = Math.min(
        bucketCount - 1,
        Math.floor(
          (new Date().getHours() * 60 + new Date().getMinutes()) /
            bucketSizeMinutes,
        ),
      );
      return {
        date: `${today}-${index}`,
        label: index === bucketCount - 1 ? "24" : `${startHour}`,
        value: totalsByBucket[index] ?? 0,
        active: index === activeBucket,
        windowLabel: `${startHour}-${endHour}h`,
      };
    });
    const max = Math.max(...series.map((item) => item.value), 1);
    const total = todayExecutions.reduce(
      (sum, execution) => sum + getExecutionEffectiveValue(execution),
      0,
    );
    return { series, max, total };
  }, [executions]);
  const weeklyProgressMetrics = useMemo(() => {
    const today = todayKey();
    const currentWeekStart = getWeekStart(today);
    const currentWeekDates = Array.from({ length: 7 }, (_, index) =>
      addDays(currentWeekStart, index),
    );
    const previousWeekDates = Array.from({ length: 7 }, (_, index) =>
      addDays(currentWeekStart, index - 7),
    );
    const totalTarget = tasks.reduce(
      (total, task) =>
        total +
        Math.max(1, task.valueConfig.pointageTarget ?? task.targetValue),
      0,
    );
    const currentWeekTotal = executions
      .filter((execution) => currentWeekDates.includes(execution.date))
      .reduce(
        (total, execution) => total + getExecutionEffectiveValue(execution),
        0,
      );
    const previousWeekTotal = executions
      .filter((execution) => previousWeekDates.includes(execution.date))
      .reduce(
        (total, execution) => total + getExecutionEffectiveValue(execution),
        0,
      );
    const currentWeekPercent =
      totalTarget > 0
        ? Math.min(100, Math.round((currentWeekTotal / totalTarget) * 100))
        : 0;
    const previousWeekPercent =
      totalTarget > 0
        ? Math.min(100, Math.round((previousWeekTotal / totalTarget) * 100))
        : 0;
    const deltaPercent = currentWeekPercent - previousWeekPercent;
    const averageDayValue =
      currentWeekDates.length > 0
        ? currentWeekTotal / currentWeekDates.length
        : 0;

    return {
      currentWeekPercent,
      deltaPercent,
      totalTarget,
      averageDayValue,
    };
  }, [executions, tasks]);
  const dashboardMetrics = useMemo(
    () => ({
      dayTarget: Math.max(
        1,
        weeklyProgressMetrics.averageDayValue ||
          weeklyProgressMetrics.totalTarget / 7 ||
          1,
      ),
    }),
    [weeklyProgressMetrics.averageDayValue, weeklyProgressMetrics.totalTarget],
  );
  const chartSeries =
    chartMode === "week" ? weeklyChart.series : dayChart.series;
  const chartMax = Math.max(
    1,
    chartMode === "week" ? weeklyChart.max : dayChart.max,
  );
  const chartAverageValue =
    chartMode === "week"
      ? weeklyProgressMetrics.averageDayValue
      : dayChart.total / 7;
  const yesterdayTotal = useMemo(
    () =>
      executions
        .filter((execution) => execution.date === addDays(todayKey(), -1))
        .reduce(
          (sum, execution) => sum + getExecutionEffectiveValue(execution),
          0,
        ),
    [executions],
  );
  const dailyDeltaPercent =
    yesterdayTotal > 0
      ? Math.round(((dayChart.total - yesterdayTotal) / yesterdayTotal) * 100)
      : dayChart.total > 0
        ? 100
        : 0;
  const chartPercent =
    chartMode === "week"
      ? weeklyProgressMetrics.currentWeekPercent
      : Math.min(
          100,
          Math.round(
            (dayChart.total / Math.max(dashboardMetrics.dayTarget, 1)) * 100,
          ),
        );
  const chartDeltaPercent =
    chartMode === "week"
      ? weeklyProgressMetrics.deltaPercent
      : dailyDeltaPercent;
  const chartDeltaLabel =
    chartMode === "week" ? "vs semaine derniere" : "vs hier";

  const openTaskExecution = (task: Task) => {
    if (selectionMode) return;
    if (task.trackingType === "rechute") {
      router.push({ pathname: "/RechuteScreen", params: { taskId: task.id } });
      return;
    }
    if (task.trackingType === "valeur_simple") {
      router.push({ pathname: "/ValeurSimpleScreen", params: { taskId: task.id } });
      return;
    }
    if (task.trackingType === "combination" && task.combinationId) {
      router.push({ pathname: "/CombinationDetailScreen", params: { combinationId: task.combinationId } });
      return;
    }
    if (task.trackingType === "chronocompta") {
      router.push({
        pathname: "/TaskDetailParamScreen",
        params: {
          taskId: task.id,
          tab: "graphs",
        },
      });
      return;
    }

    router.push({
      pathname: "/TaskDetailParamScreen",
      params: {
        taskId: task.id,
        tab: "graphs",
        openExecution: "1",
      },
    });
  };

  const handleLogout = async () => {
    try {
      await logoutCurrentUser();
    } catch (serviceError) {
      logAppError("MesLingScreen.handleLogout", serviceError);
      Alert.alert(
        "Erreur",
        serviceError instanceof Error
          ? serviceError.message
          : "Deconnexion impossible.",
      );
    }
  };

  const handleChangeAvatar = async () => {
    if (!user || avatarUploading) return;

    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          "Permission requise",
          "Autorisez l'acces a la galerie pour changer la photo.",
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        base64: true,
        quality: 0.9,
      });

      if (result.canceled || !result.assets.length) {
        return;
      }

      const selectedAsset = result.assets[0];
      const nextUri = selectedAsset?.uri?.trim();
      if (!nextUri) return;

      setAvatarUploading(true);
      const mimeType = selectedAsset.mimeType ?? "image/jpeg";
      const dataUrl = selectedAsset.base64
        ? `data:${mimeType};base64,${selectedAsset.base64}`
        : null;
      let nextPhotoURL: string;
      try {
        nextPhotoURL = dataUrl
          ? await updateCurrentUserPhotoFromDataUrl(dataUrl, mimeType)
          : await updateCurrentUserPhotoFromUri(nextUri, mimeType);
      } catch (uploadError) {
        if (!dataUrl) {
          throw uploadError;
        }

        logAppError(
          "MesLingScreen.handleChangeAvatar.uploadFallback",
          uploadError,
        );
        nextPhotoURL = await updateCurrentUserPhotoURL(dataUrl);
      }
      setLocalAvatarUri(nextPhotoURL);
    } catch (serviceError) {
      logAppError("MesLingScreen.handleChangeAvatar", serviceError);
      Alert.alert(
        "Erreur",
        serviceError instanceof Error
          ? serviceError.message
          : "Mise a jour impossible.",
      );
    } finally {
      setAvatarUploading(false);
    }
  };

  const toggleTaskSelection = (task: Task) => {
    setSelectedTaskIds((current) =>
      current.includes(task.id)
        ? current.filter((taskId) => taskId !== task.id)
        : [...current, task.id],
    );
  };

  const openDeleteConfirmation = () => {
    if (!selectedTasks.length) return;
    setTasksToDelete(selectedTasks);
  };

  const openGroupPicker = () => {
    if (!selectedTasks.length) return;
    if (!groups.length) {
      Alert.alert(
        "Groupes indisponibles",
        "Creez d abord un groupe dans Mes groupes.",
      );
      return;
    }

    const fallbackGroupId =
      selectedTasks.find((task) => task.groupId)?.groupId ??
      groups[0]?.id ??
      "";
    setSelectedGroupId(fallbackGroupId);
    setGroupPickerVisible(true);
  };

  const clearSelection = () => {
    setSelectedTaskIds([]);
    setGroupPickerVisible(false);
    setTasksToDelete(null);
  };

  const togglePinnedSelectedTasks = async () => {
    if (!selectedTasks.length || selectionActionLoading) return;

    const nextPinnedState = !selectedTasksPinned;
    try {
      setSelectionActionLoading(true);
      for (const task of selectedTasks) {
        await updateTaskFields(task.id, { pinned: nextPinnedState });
      }
      clearSelection();
    } catch (serviceError) {
      logAppError("MesLingScreen.togglePinnedSelectedTasks", serviceError);
      Alert.alert(
        "Erreur",
        serviceError instanceof Error
          ? serviceError.message
          : "Mise a jour impossible.",
      );
    } finally {
      setSelectionActionLoading(false);
    }
  };

  const handleApplyGroupSelection = async () => {
    if (!selectedTasks.length || !selectedGroupId || selectionActionLoading)
      return;

    try {
      setSelectionActionLoading(true);
      for (const task of selectedTasks) {
        await updateTaskFields(task.id, { groupId: selectedGroupId });
      }
      clearSelection();
    } catch (serviceError) {
      logAppError("MesLingScreen.handleApplyGroupSelection", serviceError);
      Alert.alert(
        "Erreur",
        serviceError instanceof Error
          ? serviceError.message
          : "Grouper impossible.",
      );
    } finally {
      setSelectionActionLoading(false);
    }
  };

  const handleQuickSave = async () => {
    if (!quickSaveTask) return;

    const value = Math.max(0, Number(quickSaveValue) || 0);
    const basePayload = {
      date: todayKey(),
      note: quickSaveNote.trim(),
      value,
      status: value > 0 ? ("done" as const) : ("not_done" as const),
      trackingType: quickSaveTask.trackingType,
    };

    const payload =
      quickSaveTask.trackingType === "simple"
        ? { ...basePayload, simpleValue: value }
        : quickSaveTask.trackingType === "counter"
          ? { ...basePayload, counterValue: value }
          : basePayload;

    try {
      await saveExecution(quickSaveTask.id, payload);
      setQuickSaveTask(null);
      setQuickSaveValue("1");
      setQuickSaveNote("");
    } catch (serviceError) {
      logAppError("MesLingScreen.handleQuickSave", serviceError);
      Alert.alert(
        "Erreur",
        serviceError instanceof Error
          ? serviceError.message
          : "Enregistrement impossible.",
      );
    }
  };

  const handleConfirmDeleteTask = async () => {
    if (!tasksToDelete?.length || deletingSelection) return;

    try {
      setDeletingSelection(true);
      for (const task of tasksToDelete) {
        await deleteTask(task.id);
      }
      clearSelection();
    } catch (serviceError) {
      logAppError("MesLingScreen.handleConfirmDeleteTask", serviceError);
      Alert.alert(
        "Erreur",
        serviceError instanceof Error
          ? serviceError.message
          : "Suppression impossible.",
      );
    } finally {
      setDeletingSelection(false);
    }
  };

  const lateCount = useMemo(
    () =>
      tasks.filter((task) => {
        const totalDone = executionTotalsByTask[task.id] ?? 0;
        const achieved =
          task.trackingType === "simple"
            ? (task.valueConfig.simpleStartValue ?? 0) + totalDone
            : totalDone;
        return (
          task.status !== "completed" &&
          achieved < getElapsedRhythmTarget(task)
        );
      }).length,
    [tasks, executionTotalsByTask],
  );
  const inProgressCount = tasks.filter(
    (task) => task.status === "in_progress",
  ).length;
  const visibleTasks = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase("fr");
    return tasks.filter((task) => {
      if (
        query &&
        !`${task.title} ${task.description ?? ""}`
          .toLocaleLowerCase("fr")
          .includes(query)
      ) {
        return false;
      }
      const totalDone = executionTotalsByTask[task.id] ?? 0;
      const achieved =
        task.trackingType === "simple"
          ? (task.valueConfig.simpleStartValue ?? 0) + totalDone
          : totalDone;
      if (statusFilter === "progress") return task.status === "in_progress";
      if (statusFilter === "late") {
        return (
          task.status !== "completed" &&
          achieved < getElapsedRhythmTarget(task)
        );
      }
      return true;
    });
  }, [tasks, searchQuery, statusFilter, executionTotalsByTask]);

  useEffect(() => {
    if (!summaryTask) {
      setSummaryChanges([]);
      return undefined;
    }
    return subscribeTaskChangeLog(summaryTask.id, setSummaryChanges);
  }, [summaryTask]);

  return (
    <ScreenContainer scrollable={false} includeBottomInset={false}>
      <View style={[styles.fixedHero, { paddingTop: insets.top + spacing.sm }]}>
        <View style={styles.heroHeader}>
          <View style={styles.heroHeaderCopy}>
            <Pressable
              accessibilityLabel="Changer la photo de profil"
              disabled={avatarUploading}
              onPress={handleChangeAvatar}
              style={[
                styles.heroAvatarButton,
                avatarUploading && styles.heroAvatarButtonDisabled,
              ]}
            >
              <View style={styles.heroAvatar}>
                {localAvatarUri ? (
                  <Image
                    source={{ uri: localAvatarUri }}
                    style={styles.heroAvatarImage}
                  />
                ) : (
                  <Text style={styles.heroAvatarText}>{userAvatarLabel}</Text>
                )}
              </View>
              <View style={styles.heroAvatarCamera}>
                <Ionicons
                  name={
                    avatarUploading ? "cloud-upload-outline" : "camera-outline"
                  }
                  size={10}
                  color={activePalette.background}
                />
              </View>
            </Pressable>
            <View style={styles.heroGreeting}>
              <Text style={styles.heroBrand}>LING</Text>
              <Text style={styles.heroGreetingLabel}>{user?.displayName ? "Bienvenue" : "Bonjour"}</Text>
              {user?.displayName ? (
                <Text style={styles.heroGreetingName} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{userDisplayName}</Text>
              ) : null}
            </View>
          </View>
          <View style={styles.heroHeaderActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Créer une Ling"
              onPress={() => router.push('/LingWizardScreen' as never)}
              style={({ pressed }) => [
                styles.heroSettings,
                { backgroundColor: colors.primary, borderColor: colors.primary },
                pressed && { opacity: 0.8 },
              ]}
            >
              <Ionicons name="add" size={20} color={activePalette.background} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Ouvrir les paramètres"
              onPress={() => router.push("/settings" as never)}
              style={({ pressed }) => [styles.heroSettings, pressed && { opacity: 0.75 }]}
            >
              <Ionicons name="settings-outline" size={18} color={activePalette.textSecondary} />
            </Pressable>
            <LogoutIconButton onPress={handleLogout} />
          </View>
        </View>
        <View style={styles.searchRow}>
          <Ionicons name="search-outline" size={18} color={activePalette.textMuted} />
          <TextInput
            accessibilityLabel="Rechercher une Ling"
            placeholder="Rechercher une Ling"
            placeholderTextColor={activePalette.textMuted}
            value={searchQuery}
            onChangeText={setSearchQuery}
            style={styles.searchInput}
            autoCorrect={false}
            returnKeyType="search"
          />
          {searchQuery ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Effacer la recherche"
              onPress={() => setSearchQuery("")}
              hitSlop={8}
            >
              <Ionicons name="close-circle" size={18} color={activePalette.textMuted} />
            </Pressable>
          ) : null}
        </View>
      </View>

      <ScrollView
        bounces={false}
        overScrollMode="never"
        style={{ flex: 1 }}
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={[
          styles.content,
          { paddingTop: spacing.xs, paddingBottom: 140 },
          selectionMode && styles.contentWithSelectionBar,
        ]}
        showsVerticalScrollIndicator={false}
      >

        {/*   {nextActionTask ? (
          <View style={styles.nextActionCard}>
            <View style={styles.nextActionIconWrap}>
              <Ionicons name="arrow-up-outline" size={18} color={colors.primary} />
            </View>
            <View style={styles.nextActionCopy}>
              <Text style={styles.nextActionEyebrow}>Prochaine action</Text>
              <Text style={styles.nextActionTitle} numberOfLines={1}>
                {nextActionTask.title}
              </Text>
              <Text style={styles.nextActionMeta} numberOfLines={1}>
                {buildTaskObjectiveLabel(nextActionTask)}
              </Text>
            </View>
          </View>
        ) : null} */}

        {showWeeklyChart && !searchQuery.trim() ? (
        <View style={styles.weekChartCard}>
          <View style={styles.filterRow}>
            <Pressable
              style={[
                styles.filterChip,
                chartMode === "week" && styles.filterChipActive,
              ]}
              onPress={() => setChartMode("week")}
            >
              <Text
                style={[
                  styles.filterChipText,
                  chartMode === "week" && styles.filterChipTextActive,
                ]}
              >
                Semaine
              </Text>
            </Pressable>
            <Pressable
              style={[
                styles.filterChip,
                chartMode === "day" && styles.filterChipActive,
              ]}
              onPress={() => setChartMode("day")}
            >
              <Text
                style={[
                  styles.filterChipText,
                  chartMode === "day" && styles.filterChipTextActive,
                ]}
              >
                Jour
              </Text>
            </Pressable>
          </View>
          <Text style={styles.chartEyebrow}>
            {chartMode === "week" ? "Cette semaine" : "Aujourd'hui"}
          </Text>
          <Text style={styles.chartSubtle}>
            {chartMode === "week"
              ? "Progression globale"
              : "Progression du jour"}
          </Text>
          <View style={styles.chartSummaryRow}>
            <View style={styles.progressRing}>
              <Text style={styles.progressRingValue}>{chartPercent}%</Text>
            </View>
            <View style={styles.chartDeltaWrap}>
              <Text style={styles.chartDeltaPercent}>
                {chartDeltaPercent >= 0 ? "+" : ""}
                {chartDeltaPercent}%
              </Text>
              <Text style={styles.chartDeltaText}>{chartDeltaLabel}</Text>
            </View>
          </View>
          <View style={styles.chartGuideRow}>
            <View style={styles.chartGuideLeft}>
              <View style={styles.chartGuideLine} />
              <Text style={styles.chartGuideText}>
                moy. {formatCompactNumber(chartAverageValue)}
              </Text>
            </View>
            <Text style={styles.chartTopPercent}>{chartPercent}%</Text>
          </View>
          <View style={styles.weekChartGrid}>
            {chartSeries.map((item) => (
              <View key={item.date} style={styles.weekChartColumnWrap}>
                <View style={styles.weekChartTrack}>
                  <Svg width={22} height={78} viewBox="0 0 22 78">
                    <Rect
                      x={0}
                      y={0}
                      width={22}
                      height={78}
                      rx={9}
                      fill={activePalette.surfaceSecondary}
                    />
                    <Rect
                      x={0}
                      y={Math.max(
                        0,
                        78 -
                          Math.max(
                            10,
                            Math.round((item.value / chartMax) * 66),
                          ),
                      )}
                      width={22}
                      height={Math.max(
                        10,
                        Math.round((item.value / chartMax) * 66),
                      )}
                      rx={8}
                      fill={
                        item.value === 0
                          ? activePalette.border
                          : item.active
                            ? activePalette.gold
                            : activePalette.primary
                      }
                    />
                  </Svg>
                </View>
                <Text
                  style={[
                    styles.weekChartLabel,
                    item.active && styles.weekChartLabelActive,
                  ]}
                >
                  {item.label}
                </Text>
              </View>
            ))}
          </View>
        </View>
        ) : null}

        <View style={styles.overviewCard}>
          <View>
            <Text style={styles.overviewTitle}>{tasks.length} Lings</Text>
            <Text style={styles.overviewMeta}>
              {inProgressCount} en cours · {lateCount} en retard
            </Text>
          </View>
          <View style={styles.overviewSpark}>
            {[14, 22, 30, 18, 26, 34, 24].map((height, index) => (
              <View
                key={index}
                style={[
                  styles.overviewSparkBar,
                  { height, opacity: index % 2 === 0 ? 1 : 0.45 },
                ]}
              />
            ))}
          </View>
        </View>

        <View style={styles.statusChips}>
          {[
            { key: "all", label: "Toutes" },
            { key: "progress", label: "En cours" },
            { key: "late", label: "En retard" },
          ].map((item) => (
            <Pressable
              key={item.key}
              onPress={() => setStatusFilter(item.key as typeof statusFilter)}
              style={[
                styles.statusChip,
                statusFilter === item.key && styles.statusChipActive,
              ]}
            >
              <Text
                style={[
                  styles.statusChipText,
                  statusFilter === item.key && styles.statusChipTextActive,
                ]}
              >
                {item.label}
              </Text>
            </Pressable>
          ))}
        </View>

        <Pressable
          onPress={() => router.push('/CombinationsScreen' as never)}
          style={styles.combinationsEntry}
        >
          <View style={styles.combinationsIcon}>
            <Ionicons name="layers-outline" size={19} color={activePalette.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.combinationsTitle}>Combinaisons</Text>
            <Text style={styles.combinationsText}>
              Regrouper des Ling pour un rapport commun
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={17} color={activePalette.textMuted} />
        </Pressable>

        <Pressable onPress={() => setSelectionArmed(true)} style={styles.selectLink}>
          <Ionicons name="checkbox-outline" size={14} color={activePalette.primary} />
          <Text style={styles.selectLinkText}>Sélectionner des Ling</Text>
        </Pressable>

        {error ? (
          <ErrorState
            title="Impossible de charger les taches"
            description={error}
          />
        ) : loading ? (
          <LoadingState label="Chargement des taches..." />
        ) : tasks.length === 0 ? (
          <EmptyState
            title="Aucune tache pour cette date"
            description="Creez une tache ou choisissez un autre jour dans le calendrier."
          />
        ) : visibleTasks.length === 0 ? (
          <EmptyState
            title="Aucune Ling trouvée"
            description={`Aucun résultat pour « ${searchQuery.trim()} ».`}
          />
        ) : (
          <View style={styles.list}>
            {visibleTasks.map((task) => (
              <LingRow
                key={task.id}
                task={task}
                totalDone={executionTotalsByTask[task.id] ?? 0}
                onQuickSave={openTaskExecution}
                onToggleSelection={toggleTaskSelection}
                selected={selectedTaskSet.has(task.id)}
                selectionMode={selectionMode}
                onOpenSummary={setSummaryTask}
                onPress={() =>
                  task.trackingType === "rechute"
                    ? router.push({ pathname: "/RechuteScreen", params: { taskId: task.id } })
                    : task.trackingType === "valeur_simple"
                      ? router.push({ pathname: "/ValeurSimpleScreen", params: { taskId: task.id } })
                      : task.trackingType === "combination" && task.combinationId
                        ? router.push({ pathname: "/CombinationDetailScreen", params: { combinationId: task.combinationId } })
                        : router.push({
                        pathname: "/TaskDetailParamScreen",
                        params: { taskId: task.id, tab: "graphs" },
                      })
                }
              />
            ))}
          </View>
        )}
      </ScrollView>

      {selectionMode ? (
        <View style={styles.selectionBar}>
          <View style={styles.selectionBarHeader}>
            <Text style={styles.selectionBarTitle}>
              {selectedTasks.length} ling{selectedTasks.length > 1 ? "s" : ""}{" "}
              selectionne{selectedTasks.length > 1 ? "s" : ""}
            </Text>
            <Pressable
              accessibilityLabel="Annuler la selection"
              disabled={selectionActionLoading || deletingSelection}
              onPress={clearSelection}
              style={[
                styles.selectionCancelButton,
                (selectionActionLoading || deletingSelection) &&
                  styles.selectionActionDisabled,
              ]}
            >
              <Ionicons name="close" size={14} color={activePalette.text} />
            </Pressable>
          </View>
          <View style={styles.selectionActions}>
            <Pressable
              accessibilityLabel="Epingler"
              disabled={selectionActionLoading}
              onPress={togglePinnedSelectedTasks}
              style={[
                styles.selectionAction,
                selectedTasksPinned && styles.selectionActionActive,
                selectionActionLoading && styles.selectionActionDisabled,
              ]}
            >
              <Ionicons
                name={selectedTasksPinned ? "bookmark" : "bookmark-outline"}
                size={16}
                color={selectedTasksPinned ? activePalette.background : activePalette.text}
              />
              <Text
                style={[
                  styles.selectionActionLabel,
                  selectedTasksPinned && styles.selectionActionLabelDark,
                ]}
              >
                Epingler
              </Text>
            </Pressable>
            <Pressable
              accessibilityLabel="Grouper"
              disabled={selectionActionLoading}
              onPress={openGroupPicker}
              style={[
                styles.selectionAction,
                styles.selectionActionGroup,
                selectionActionLoading && styles.selectionActionDisabled,
              ]}
            >
              <Ionicons name="people-outline" size={16} color={activePalette.text} />
              <Text style={styles.selectionActionLabel}>Grouper</Text>
            </Pressable>
            <Pressable
              accessibilityLabel="Supprimer"
              disabled={deletingSelection}
              onPress={openDeleteConfirmation}
              style={[
                styles.selectionAction,
                styles.selectionActionDanger,
                deletingSelection && styles.selectionActionDisabled,
              ]}
            >
              <Ionicons name="trash-outline" size={16} color={activePalette.background} />
              <Text
                style={[
                  styles.selectionActionLabel,
                  styles.selectionActionLabelDark,
                ]}
              >
                Supprimer
              </Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      <Modal
        animationType="slide"
        transparent
        visible={Boolean(summaryTask)}
        onRequestClose={() => setSummaryTask(null)}
      >
        <View style={styles.summaryOverlay}>
          <Pressable style={styles.summaryBackdrop} onPress={() => setSummaryTask(null)} />
          <View style={styles.summarySheet}>
            <View style={styles.summaryHandle} />
            {summaryTask ? (
              <>
                <Text style={styles.summaryEyebrow}>{getTrackingTypeLabel(summaryTask.trackingType)}</Text>
                <Text style={styles.summaryTitle}>{summaryTask.title}</Text>
                <Text style={styles.summarySubtitle}>{summaryTask.description || 'Aucune description'}</Text>
                <View style={styles.summaryRows}>
                  <View style={styles.summaryRow}><Text style={styles.summaryLabel}>Objectif</Text><Text style={styles.summaryValue}>{summaryTask.targetValue || 'Non défini'}</Text></View>
                  <View style={styles.summaryRow}><Text style={styles.summaryLabel}>Planning</Text><Text style={styles.summaryValue}>{summaryTask.startDate} → {summaryTask.endDate}</Text></View>
                  <View style={styles.summaryRow}><Text style={styles.summaryLabel}>Reporting</Text><Text style={styles.summaryValue}>{summaryTask.reporting?.frequency ?? '—'} · {summaryTask.executionTime ?? '08:00'}</Text></View>
                  <View style={styles.summaryRow}><Text style={styles.summaryLabel}>Accès</Text><Text style={styles.summaryValue}>{summaryTask.sharedWithEmails?.length ? `${summaryTask.sharedWithEmails.length} invité(s)` : 'Privé'}</Text></View>
                  <View style={styles.summaryRow}><Text style={styles.summaryLabel}>Combinaison</Text><Text style={styles.summaryValue}>{summaryTask.combinationId ? 'Oui, Ling combinée' : 'Non'}</Text></View>
                </View>
                {summaryChanges.length > 0 ? (
                  <View style={styles.summaryJournal}>
                    <Text style={styles.summaryJournalTitle}>Dernières modifications</Text>
                    {summaryChanges.slice(0, 3).map((change) => (
                      <Text key={change.id} style={styles.summaryJournalLine} numberOfLines={1}>
                        {change.field} : {change.before || '—'} → {change.after || '—'}
                      </Text>
                    ))}
                  </View>
                ) : null}
                <View style={styles.summaryActions}>
                  <Pressable
                    onPress={() => {
                      const task = summaryTask;
                      setSummaryTask(null);
                      if (task.trackingType === 'combination' && task.combinationId) {
                        router.push({ pathname: '/CombinationDetailScreen', params: { combinationId: task.combinationId } });
                      } else {
                        router.push({ pathname: '/LingWizardScreen', params: { taskId: task.id } });
                      }
                    }}
                    style={styles.summaryPrimary}
                  >
                    <Ionicons name="create-outline" size={16} color={activePalette.primaryText} />
                    <Text style={styles.summaryPrimaryText}>Modifier</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      const task = summaryTask;
                      setSummaryTask(null);
                      if (task.trackingType === 'combination' && task.combinationId) {
                        router.push({ pathname: '/CombinationDetailScreen', params: { combinationId: task.combinationId } });
                      } else {
                        router.push({ pathname: '/LingReportsScreen', params: { taskId: task.id } });
                      }
                    }}
                    style={styles.summarySecondary}
                  >
                    <Ionicons name="document-text-outline" size={16} color={activePalette.text} />
                    <Text style={styles.summarySecondaryText}>Rapports</Text>
                  </Pressable>
                </View>
                <Pressable onPress={() => setSummaryTask(null)} style={styles.summaryClose}>
                  <Text style={styles.summaryCloseText}>Fermer</Text>
                </Pressable>
              </>
            ) : null}
          </View>
        </View>
      </Modal>

      <CreateTaskBottomSheet
        visible={sheetVisible}
        initialDate={selectedDate}
        onClose={() => setSheetVisible(false)}
        onCreated={() => setSheetVisible(false)}
      />

      <Modal
        animationType="slide"
        transparent
        visible={Boolean(quickSaveTask)}
        onRequestClose={() => setQuickSaveTask(null)}
      >
        <KeyboardAvoidingView
          style={styles.quickSaveOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <Pressable
            style={styles.quickSaveBackdrop}
            onPress={() => setQuickSaveTask(null)}
          />
          <View style={styles.quickSaveCard}>
            <Text style={styles.quickSaveTitle}>Enregistrer rapidement</Text>
            <Text style={styles.quickSaveHint}>
              {quickSaveTask ? quickSaveTask.title : ""}
            </Text>
            <TextInput
              value={quickSaveValue}
              onChangeText={setQuickSaveValue}
              keyboardType="numeric"
              placeholder="Valeur"
              placeholderTextColor={activePalette.textMuted}
              style={styles.quickSaveInput}
            />
            <TextInput
              value={quickSaveNote}
              onChangeText={setQuickSaveNote}
              multiline
              placeholder="Ajouter une note..."
              placeholderTextColor={activePalette.textMuted}
              style={styles.quickSaveTextarea}
            />
            <View style={styles.quickSaveActions}>
              <Pressable
                style={[styles.quickSaveButton, styles.quickSaveButtonMuted]}
                onPress={() => setQuickSaveTask(null)}
              >
                <Text style={styles.quickSaveButtonText}>Annuler</Text>
              </Pressable>
              <Pressable
                style={[styles.quickSaveButton, styles.quickSaveButtonAccent]}
                onPress={handleQuickSave}
              >
                <Text
                  style={[
                    styles.quickSaveButtonText,
                    styles.quickSaveButtonTextDark,
                  ]}
                >
                  Valider
                </Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        animationType="fade"
        transparent
        visible={Boolean(tasksToDelete?.length)}
        onRequestClose={() => setTasksToDelete(null)}
      >
        <View style={styles.deleteOverlay}>
          <Pressable
            style={styles.deleteBackdrop}
            onPress={() => setTasksToDelete(null)}
          />
          <View style={styles.deleteCard}>
            <View style={styles.deleteHeader}>
              <View style={styles.deleteIconWrap}>
                <Ionicons name="trash-outline" size={22} color="#FF6B6B" />
              </View>
              <Text style={styles.deleteTitle}>Supprimer le ling</Text>
              <Text style={styles.deleteMessage}>
                {tasksToDelete && tasksToDelete.length === 1
                  ? `Voulez-vous vraiment supprimer "${tasksToDelete[0].title}" ? Toutes ses executions seront aussi supprimees.`
                  : tasksToDelete && tasksToDelete.length > 1
                    ? `Voulez-vous vraiment supprimer ${tasksToDelete.length} lings selectionnes ? Toutes leurs executions seront aussi supprimees.`
                    : ""}
              </Text>
            </View>

            <View style={styles.deleteActions}>
              <Pressable
                style={[styles.deleteButton, styles.deleteButtonMuted]}
                onPress={() => setTasksToDelete(null)}
                disabled={deletingSelection}
              >
                <Text style={styles.deleteButtonText}>Annuler</Text>
              </Pressable>
              <Pressable
                style={[
                  styles.deleteButton,
                  styles.deleteButtonDanger,
                  deletingSelection && styles.deleteButtonDisabled,
                ]}
                onPress={handleConfirmDeleteTask}
                disabled={deletingSelection}
              >
                <Text
                  style={[styles.deleteButtonText, styles.deleteButtonTextDark]}
                >
                  {deletingSelection ? "Suppression..." : "Supprimer"}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        animationType="fade"
        transparent
        visible={groupPickerVisible}
        onRequestClose={() => setGroupPickerVisible(false)}
      >
        <View style={styles.groupOverlay}>
          <Pressable
            style={styles.groupBackdrop}
            onPress={() => setGroupPickerVisible(false)}
          />
          <View style={styles.groupCard}>
            <Text style={styles.groupTitle}>Grouper les lings</Text>
            <Text style={styles.groupSubtitle}>
              {selectedTasks.length} ling{selectedTasks.length > 1 ? "s" : ""}{" "}
              selectionne{selectedTasks.length > 1 ? "s" : ""}
            </Text>
            <View style={styles.groupList}>
              {groups.map((group) => {
                const selected = selectedGroupId === group.id;
                return (
                  <Pressable
                    key={group.id}
                    onPress={() => setSelectedGroupId(group.id)}
                    style={[
                      styles.groupOption,
                      selected && styles.groupOptionSelected,
                    ]}
                  >
                    <View style={styles.groupOptionCopy}>
                      <Text style={styles.groupOptionTitle}>{group.name}</Text>
                      <Text style={styles.groupOptionMeta}>
                        {group.membersCount} membre(s)
                      </Text>
                    </View>
                    <Ionicons
                      name={selected ? "radio-button-on" : "radio-button-off"}
                      size={20}
                      color={selected ? colors.primary : activePalette.textMuted}
                    />
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.groupActions}>
              <Pressable
                style={[styles.groupButton, styles.groupButtonMuted]}
                onPress={() => setGroupPickerVisible(false)}
              >
                <Text style={styles.groupButtonText}>Annuler</Text>
              </Pressable>
              <Pressable
                style={[
                  styles.groupButton,
                  styles.groupButtonAccent,
                  !selectedGroupId && styles.selectionActionDisabled,
                ]}
                disabled={!selectedGroupId || selectionActionLoading}
                onPress={handleApplyGroupSelection}
              >
                <Text
                  style={[styles.groupButtonText, styles.groupButtonTextDark]}
                >
                  {selectionActionLoading ? "Grouper..." : "Grouper"}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </ScreenContainer>
  );
}

function LingRow({
  task,
  totalDone,
  onQuickSave,
  onToggleSelection,
  selected,
  selectionMode,
  onOpenSummary,
  onPress,
}: {
  task: Task;
  totalDone: number;
  onQuickSave: (task: Task) => void;
  onToggleSelection: (task: Task) => void;
  selected: boolean;
  selectionMode: boolean;
  onOpenSummary: (task: Task) => void;
  onPress: () => void;
}) {
  const longPressTriggered = useRef(false);
  useEffect(() => {
    longPressTriggered.current = false;
  }, [selectionMode, task.id]);
  const startValue = task.valueConfig.simpleStartValue ?? 0;
  const absoluteTotal =
    task.trackingType === "simple" ? startValue + totalDone : totalDone;
  const achievedValue =
    task.trackingType === "simple" ? totalDone : absoluteTotal;
  const rhythmTarget = getElapsedRhythmTarget(task);
  const cadenceOk =
    achievedValue >= rhythmTarget || absoluteTotal >= task.targetValue;
  const targetValue = Math.max(0, task.targetValue || 0);
  const progressPercent =
    targetValue > 0
      ? Math.min(100, Math.round((Math.max(0, achievedValue) / targetValue) * 100))
      : 0;
  const statusLabel =
    task.status === "completed"
      ? "Terminé"
      : task.status === "in_progress"
        ? "En cours"
        : "À venir";
  const statusColor =
    task.status === "completed"
      ? activePalette.primary
      : task.status === "in_progress"
        ? "#E3B64D"
        : activePalette.textSecondary;
  const subtitle = `${getTrackingTypeLabel(
    task.trackingType,
  )} · fin le ${formatHumanDate(task.endDate)}`;
  const appearance = task.appearance ?? { mode: "auto" as const };
  const cardBackground =
    appearance.mode === "auto"
      ? activePalette.surface
      : appearance.color || activePalette.primaryContainer;

  return (
    <View
      style={[
        styles.row,
        { backgroundColor: cardBackground, borderColor: appearance.mode === "auto" ? activePalette.border : cardBackground },
        selected && styles.rowSelected,
      ]}
    >
      {appearance.mode === "illustrated" && appearance.illustrationUri ? (
        <>
          <Image
            source={{ uri: appearance.illustrationUri }}
            style={styles.rowIllustration}
            resizeMode="cover"
          />
          <View pointerEvents="none" style={styles.rowIllustrationScrim} />
        </>
      ) : null}
      <Pressable
        delayLongPress={350}
        onLongPress={() => {
          longPressTriggered.current = true;
          if (selectionMode) {
            onToggleSelection(task);
          } else {
            onOpenSummary(task);
          }
        }}
        onPress={() => {
          if (longPressTriggered.current) {
            longPressTriggered.current = false;
            return;
          }
          if (selectionMode) {
            onToggleSelection(task);
            return;
          }
          onPress();
        }}
        style={styles.rowLead}
      >
        <View style={[styles.rowIconWrap, { backgroundColor: getLingIcon(task).background }]}>
          <Ionicons
            name={
              selectionMode
                ? selected
                  ? "checkmark-circle"
                  : "ellipse-outline"
                : task.status === "completed"
                  ? "checkmark-outline"
                  : getLingIcon(task).icon
            }
            size={17}
            color={
              selectionMode
                ? selected
                  ? colors.primary
                  : activePalette.textSecondary
                : getLingIcon(task).color
            }
          />
        </View>
        <View style={styles.rowCopy}>
          <View style={styles.rowTitleLine}>
            <Text style={styles.rowTitle}>{task.title}</Text>
            {task.pinned ? (
              <Ionicons name="bookmark" size={13} color={colors.primary} />
            ) : null}
          </View>
          <Text style={styles.rowMeta}>{subtitle}</Text>
          <View style={styles.rowProgressHeader}>
            <View
              style={[
                styles.rowStatusPill,
                { borderColor: statusColor, backgroundColor: `${statusColor}1A` },
              ]}
            >
              <View style={[styles.rowStatusDot, { backgroundColor: statusColor }]} />
              <Text style={[styles.rowStatusText, { color: statusColor }]}>
                {statusLabel}
              </Text>
            </View>
            <Text style={styles.rowProgressPercent}>{progressPercent}%</Text>
          </View>
          <View style={styles.rowProgressTrack}>
            <View
              style={[
                styles.rowProgressFill,
                { width: `${progressPercent}%`, backgroundColor: statusColor },
              ]}
            />
          </View>
        </View>
      </Pressable>

      {selectionMode ? (
        <View style={styles.rowRight}>
          <Text style={styles.rowValue}>{formatCompactNumber(absoluteTotal)}</Text>
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          style={styles.rowRight}
          onPress={() => onQuickSave(task)}
        >
          <Text style={styles.rowValue}>{formatCompactNumber(absoluteTotal)}</Text>
        </Pressable>
      )}
    </View>
  );
}

function formatCompactNumber(value: number) {
  const safeValue = Number.isFinite(value) ? value : 0;
  const rounded = Math.round(safeValue * 100) / 100;
  return rounded.toLocaleString("fr-FR", {
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  });
}

function buildTaskObjectiveLabel(task: Task) {
  return `Objectif : ${formatCompactNumber(task.targetValue)} avant le ${formatHumanDate(task.endDate)}`;
}

function getWeekStart(dateKey: string) {
  const date = dateKeyToDate(dateKey);
  const day = (date.getDay() + 6) % 7;
  return addDays(dateKey, -day);
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.md,
    paddingBottom: 140,
  },
  contentWithSelectionBar: {
    paddingBottom: spacing.xxl + 172,
  },
  searchRow: {
    alignItems: "center",
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    gap: 8,
    marginTop: 8,
    minHeight: 44,
    paddingHorizontal: 12,
  },
  searchInput: {
    color: activePalette.text,
    flex: 1,
    fontSize: 15,
    paddingVertical: 0,
  },
  fixedHero: {
    backgroundColor: colors.background,
    borderBottomColor: "rgba(255, 255, 255, 0.06)",
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingBottom: 4,
    zIndex: 10,
  },
  overviewCard: {
    alignItems: "center",
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 10,
    padding: 14,
  },
  overviewTitle: {
    color: activePalette.text,
    fontSize: 15,
    fontWeight: "800",
  },
  overviewMeta: {
    color: activePalette.textSecondary,
    fontSize: 11,
    marginTop: 2,
  },
  overviewSpark: {
    alignItems: "flex-end",
    flexDirection: "row",
    gap: 3,
    height: 34,
  },
  overviewSparkBar: {
    backgroundColor: activePalette.primary,
    borderRadius: 3,
    width: 5,
  },
  statusChips: {
    flexDirection: "row",
    gap: 7,
    marginBottom: 10,
  },
  statusChip: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  statusChipActive: {
    backgroundColor: activePalette.primaryContainer,
    borderColor: activePalette.primary,
  },
  statusChipText: {
    color: activePalette.textSecondary,
    fontSize: 11,
    fontWeight: "700",
  },
  statusChipTextActive: {
    color: activePalette.primary,
  },
  heroHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: spacing.xs,
    marginBottom: spacing.xs,
  },
  heroHeaderCopy: {
    alignItems: "center",
    flex: 1,
    flexDirection: "row",
    gap: 12,
    minWidth: 0,
  },
  heroAvatarButton: {
    height: 56,
    justifyContent: "center",
    position: "relative",
    width: 56,
  },
  heroAvatarButtonDisabled: {
    opacity: 0.85,
  },
  heroAvatar: {
    alignItems: "center",
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 999,
    borderWidth: 1,
    height: 54,
    justifyContent: "center",
    overflow: "hidden",
    width: 54,
  },
  heroAvatarCamera: {
    alignItems: "center",
    backgroundColor: activePalette.primary,
    borderColor: "#15181E",
    borderRadius: 999,
    borderWidth: 2,
    bottom: 0,
    height: 20,
    justifyContent: "center",
    position: "absolute",
    right: 0,
    width: 20,
    elevation: 2,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  heroAvatarImage: {
    borderRadius: 999,
    height: "100%",
    width: "100%",
  },
  heroAvatarText: {
    color: colors.text,
    fontSize: 19,
    fontWeight: "800",
  },
  heroGreeting: {
    flex: 1,
    gap: 1,
    minWidth: 0,
  },
  heroBrand: {
    color: activePalette.primary,
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 2,
    lineHeight: 11,
  },
  heroGreetingLabel: {
    color: colors.subtleText,
    fontSize: 15,
    fontWeight: "700",
    lineHeight: 18,
  },
  heroGreetingName: {
    color: colors.text,
    fontSize: 24,
    fontWeight: "800",
    lineHeight: 28,
  },
  heroHeaderActions: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
  },
  heroSettings: {
    alignItems: "center",
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 16,
    borderWidth: 1,
    height: 44,
    justifyContent: "center",
    width: 44,
  },
  heroLogout: {
    alignItems: "center",
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 16,
    borderWidth: 1,
    height: 38,
    justifyContent: "center",
    width: 38,
  },
  nextActionCard: {
    alignItems: "center",
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: "#262D38",
    borderRadius: 20,
    borderWidth: 1,
    flexDirection: "row",
    gap: 12,
    padding: 14,
    elevation: 2,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
  },
  nextActionIconWrap: {
    alignItems: "center",
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 14,
    borderWidth: 1,
    height: 44,
    justifyContent: "center",
    width: 44,
  },
  nextActionCopy: {
    flex: 1,
    gap: 2,
    minWidth: 0,
  },
  nextActionEyebrow: {
    color: "#9AA3B2",
    fontSize: 13,
    fontWeight: "500",
  },
  nextActionTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "800",
    lineHeight: 20,
  },
  nextActionMeta: {
    color: "#C6CDD7",
    fontSize: 13,
    lineHeight: 18,
  },
  weekChartCard: {
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: "#262D38",
    borderRadius: 22,
    borderWidth: 1,
    gap: 12,
    paddingHorizontal: 15,
    paddingTop: 14,
    paddingBottom: 14,
    elevation: 2,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
  },
  filterRow: {
    backgroundColor: activePalette.surface,
    borderRadius: 999,
    borderColor: activePalette.border,
    borderWidth: 1,
    flexDirection: "row",
    padding: 4,
  },
  filterChip: {
    alignItems: "center",
    borderRadius: 999,
    flex: 1,
    justifyContent: "center",
    minHeight: 40,
  },
  filterChipActive: {
    backgroundColor: "#17301F",
    borderColor: "rgba(52, 208, 125, 0.45)",
    borderWidth: 1,
  },
  filterChipText: {
    color: "#AFC0DA",
    fontSize: 13,
    fontWeight: "700",
  },
  filterChipTextActive: {
    color: activePalette.primary,
  },
  chartEyebrow: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "700",
    lineHeight: 20,
  },
  chartSubtle: {
    color: "#A4ADBC",
    fontSize: 13,
    lineHeight: 18,
  },
  chartSummaryRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 2,
  },
  progressRing: {
    alignItems: "center",
    backgroundColor: activePalette.background,
    borderColor: "rgba(32, 192, 111, 0.9)",
    borderRadius: 48,
    borderWidth: 5,
    height: 96,
    justifyContent: "center",
    width: 96,
  },
  progressRingValue: {
    color: colors.text,
    fontSize: 22,
    fontWeight: "800",
    lineHeight: 26,
  },
  chartDeltaWrap: {
    alignItems: "flex-start",
    flex: 1,
    gap: 2,
    marginLeft: 14,
  },
  chartDeltaPercent: {
    color: "#62D98A",
    fontSize: 22,
    fontWeight: "800",
    lineHeight: 26,
  },
  chartDeltaText: {
    color: "#A4ADBC",
    fontSize: 13,
    lineHeight: 16,
  },
  chartGuideRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: -2,
    marginBottom: 2,
  },
  chartGuideLeft: {
    alignItems: "center",
    flexDirection: "row",
  },
  chartGuideLine: {
    backgroundColor: activePalette.primary,
    borderRadius: 999,
    height: 2,
    marginRight: 6,
    width: 18,
  },
  chartGuideText: {
    color: activePalette.primary,
    fontSize: 13,
    fontWeight: "700",
  },
  chartTopPercent: {
    color: activePalette.primary,
    fontSize: 13,
    fontWeight: "700",
  },
  weekChartGrid: {
    alignItems: "flex-end",
    flexDirection: "row",
    gap: 8,
    height: 100,
  },
  weekChartColumnWrap: {
    flex: 1,
    gap: 5,
  },
  weekChartTrack: {
    alignItems: "flex-end",
    backgroundColor: activePalette.surfaceSecondary,
    borderRadius: 12,
    height: 78,
    justifyContent: "flex-end",
    overflow: "hidden",
    paddingHorizontal: 0,
    position: "relative",
    width: 22,
    alignSelf: "center",
  },
  weekChartFill: {
    borderRadius: 10,
    minHeight: 10,
    width: "100%",
  },
  weekChartLabel: {
    color: "#929BAA",
    fontSize: 12,
    fontWeight: "700",
    textAlign: "center",
  },
  weekChartLabelActive: {
    color: colors.text,
  },
  selectLink: {
    alignItems: "center",
    alignSelf: "flex-start",
    flexDirection: "row",
    gap: 4,
    paddingVertical: 2,
  },
  selectLinkText: { color: activePalette.primary, fontSize: 10.5, fontWeight: "700" },
  summaryOverlay: { flex: 1, justifyContent: 'flex-end' },
  summaryBackdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.58)" },
  summarySheet: {
    backgroundColor: activePalette.surface,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 16,
    paddingBottom: 24,
  },
  summaryHandle: { alignSelf: "center", backgroundColor: activePalette.textMuted, borderRadius: 99, height: 4, marginBottom: 12, width: 38 },
  summaryEyebrow: { color: activePalette.primary, fontSize: 9, fontWeight: "800", letterSpacing: 1.5 },
  summaryTitle: { color: activePalette.text, fontSize: 23, fontWeight: "800", marginTop: 2 },
  summarySubtitle: { color: activePalette.textSecondary, fontSize: 11.5, marginTop: 2 },
  summaryRows: { gap: 6, marginTop: 12 },
  summaryRow: { alignItems: "center", borderBottomColor: activePalette.borderLight, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: "row", justifyContent: "space-between", minHeight: 34 },
  summaryLabel: { color: activePalette.textSecondary, fontSize: 11 },
  summaryValue: { color: activePalette.text, fontSize: 11, fontWeight: "700", maxWidth: "62%", textAlign: "right" },
  summaryJournal: {
    borderTopColor: activePalette.border,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 2,
    marginTop: 10,
    paddingTop: 8,
  },
  summaryJournalTitle: { color: activePalette.textMuted, fontSize: 9, fontWeight: "700", letterSpacing: 0.8 },
  summaryJournalLine: { color: activePalette.textSecondary, fontSize: 9.5, lineHeight: 14 },
  summaryActions: { flexDirection: "row", gap: 8, marginTop: 14 },
  summaryPrimary: { alignItems: "center", backgroundColor: activePalette.primary, borderRadius: 11, flex: 1, flexDirection: "row", gap: 6, height: 46, justifyContent: "center" },
  summaryPrimaryText: { color: activePalette.primaryText, fontSize: 12, fontWeight: "800" },
  summarySecondary: { alignItems: "center", borderColor: activePalette.border, borderRadius: 11, borderWidth: 1, flex: 1, flexDirection: "row", gap: 6, height: 46, justifyContent: "center" },
  summarySecondaryText: { color: activePalette.text, fontSize: 12, fontWeight: "700" },
  summaryClose: { alignItems: "center", paddingVertical: 10 },
  summaryCloseText: { color: activePalette.textMuted, fontSize: 11 },
  combinationsEntry: {
    alignItems: "center",
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    gap: 10,
    marginBottom: 12,
    minHeight: 60,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  combinationsIcon: {
    alignItems: "center",
    backgroundColor: activePalette.primaryContainer,
    borderRadius: 999,
    height: 36,
    justifyContent: "center",
    width: 36,
  },
  combinationsTitle: { color: activePalette.text, fontSize: 13, fontWeight: "800" },
  combinationsText: { color: activePalette.textSecondary, fontSize: 10.5, marginTop: 1 },
  list: {
    gap: 12,
  },
  row: {
    alignItems: "center",
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: "#252D38",
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 14,
    elevation: 1,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
  },
  rowSelected: {
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: colors.primary,
  },
  rowIllustration: {
    borderRadius: 18,
    bottom: 0,
    left: 0,
    opacity: 0.34,
    position: 'absolute',
    top: 0,
    width: 96,
  },
  rowIllustrationScrim: {
    backgroundColor: 'rgba(3,17,31,0.55)',
    borderRadius: 18,
    bottom: 0,
    left: 0,
    position: 'absolute',
    top: 0,
    width: 112,
  },
  rowLead: {
    alignItems: "center",
    zIndex: 2,
    flex: 1,
    flexDirection: "row",
    gap: 12,
    minWidth: 0,
    alignSelf: "stretch",
    paddingRight: 12,
  },
  rowIconWrap: {
    alignItems: "center",
    borderColor: "#4C5564",
    borderRadius: 999,
    borderWidth: 1,
    height: 32,
    justifyContent: "center",
    width: 32,
  },
  rowCopy: {
    flex: 1,
    gap: 4,
    minWidth: 0,
  },
  rowTitleLine: {
    alignItems: "center",
    flexDirection: "row",
    gap: 6,
  },
  rowTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "700",
  },
  rowMeta: {
    color: activePalette.textSecondary,
    fontSize: 13,
    lineHeight: 17,
  },
  rowRight: {
    zIndex: 2,
    alignItems: "flex-end",
    alignSelf: "stretch",
    justifyContent: "center",
    minWidth: 92,
  },
  rowValue: {
    color: colors.text,
    fontSize: 21,
    fontWeight: "800",
    lineHeight: 24,
  },
  rowValuePercent: {
    letterSpacing: 0.2,
  },
  rowRhythm: {
    fontSize: 13,
    marginTop: 4,
  },
  rowRhythmGood: {
    color: activePalette.primary,
  },
  rowRhythmAlert: {
    color: "#FF5E57",
  },
  rowProgressHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 6,
  },
  rowStatusPill: {
    alignItems: "center",
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: "row",
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  rowStatusDot: {
    borderRadius: 999,
    height: 5,
    width: 5,
  },
  rowStatusText: {
    fontSize: 11,
    fontWeight: "700",
  },
  rowProgressPercent: {
    color: activePalette.textSecondary,
    fontSize: 11,
    fontWeight: "700",
  },
  rowProgressTrack: {
    backgroundColor: activePalette.border,
    borderRadius: 999,
    height: 4,
    marginTop: 5,
    overflow: "hidden",
  },
  rowProgressFill: {
    borderRadius: 999,
    height: 4,
  },
  quickSaveOverlay: {
    backgroundColor: "rgba(7, 10, 14, 0.48)",
    flex: 1,
    justifyContent: "flex-end",
  },
  quickSaveBackdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  quickSaveCard: {
    backgroundColor: "#202530",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    gap: 14,
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 22,
  },
  quickSaveTitle: {
    color: activePalette.text,
    fontSize: 18,
    fontWeight: "700",
  },
  quickSaveHint: {
    color: "#9DA8B8",
    fontSize: 14,
    lineHeight: 20,
  },
  quickSaveInput: {
    backgroundColor: activePalette.surface,
    borderColor: "#2D3441",
    borderRadius: 14,
    borderWidth: 1,
    color: activePalette.text,
    fontSize: 17,
    minHeight: 52,
    paddingHorizontal: 14,
  },
  quickSaveTextarea: {
    backgroundColor: activePalette.surface,
    borderColor: "#2D3441",
    borderRadius: 14,
    borderWidth: 1,
    color: activePalette.text,
    fontSize: 16,
    minHeight: 100,
    paddingHorizontal: 14,
    paddingTop: 14,
    textAlignVertical: "top",
  },
  quickSaveActions: {
    flexDirection: "row",
    gap: 10,
  },
  quickSaveButton: {
    alignItems: "center",
    borderRadius: 14,
    flex: 1,
    justifyContent: "center",
    minHeight: 46,
  },
  quickSaveButtonMuted: {
    backgroundColor: activePalette.surface,
    borderColor: "#2D3441",
    borderWidth: 1,
  },
  quickSaveButtonAccent: {
    backgroundColor: activePalette.primary,
  },
  quickSaveButtonText: {
    color: "#EFF3F8",
    fontSize: 16,
    fontWeight: "700",
  },
  quickSaveButtonTextDark: {
    color: activePalette.background,
  },
  selectionBar: {
    backgroundColor: activePalette.surface,
    borderColor: "#2B313B",
    borderRadius: 14,
    borderWidth: 1,
    elevation: 8,
    left: spacing.lg,
    bottom: 0,
    padding: 8,
    position: "absolute",
    right: spacing.lg,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.24,
    shadowRadius: 20,
  },
  selectionBarHeader: {
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 6,
    minHeight: 20,
    position: "relative",
  },
  selectionBarTitle: {
    color: activePalette.text,
    fontSize: 12,
    fontWeight: "700",
    marginBottom: 0,
    paddingHorizontal: 26,
    textAlign: "center",
  },
  selectionCancelButton: {
    alignItems: "center",
    backgroundColor: activePalette.surface,
    borderColor: "#2D3441",
    borderRadius: 999,
    borderWidth: 1,
    height: 24,
    justifyContent: "center",
    position: "absolute",
    right: 0,
    top: -2,
    width: 24,
  },
  selectionActions: {
    flexDirection: "row",
    gap: 6,
  },
  selectionAction: {
    alignItems: "center",
    backgroundColor: "#242A33",
    borderRadius: 12,
    flex: 1,
    gap: 2,
    minHeight: 50,
    justifyContent: "center",
    paddingHorizontal: 6,
    paddingVertical: 6,
  },
  selectionActionGroup: {
    backgroundColor: "#24313A",
  },
  selectionActionDanger: {
    backgroundColor: "#FFD0D0",
  },
  selectionActionActive: {
    backgroundColor: colors.primary,
  },
  selectionActionDisabled: {
    opacity: 0.6,
  },
  selectionActionLabel: {
    color: activePalette.text,
    fontSize: 12,
    fontWeight: "600",
    lineHeight: 12,
    textAlign: "center",
  },
  selectionActionLabelDark: {
    color: activePalette.background,
  },
  deleteOverlay: {
    backgroundColor: "rgba(7, 10, 14, 0.56)",
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: 18,
  },
  deleteBackdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  deleteCard: {
    backgroundColor: "#202530",
    borderColor: "#313847",
    borderRadius: 22,
    borderWidth: 1,
    gap: 18,
    padding: 18,
  },
  deleteHeader: {
    alignItems: "center",
    gap: 12,
  },
  deleteIconWrap: {
    alignItems: "center",
    backgroundColor: "rgba(255, 120, 120, 0.12)",
    borderRadius: 999,
    height: 52,
    justifyContent: "center",
    width: 52,
  },
  deleteTitle: {
    color: activePalette.text,
    fontSize: 20,
    fontWeight: "800",
    textAlign: "center",
  },
  deleteMessage: {
    color: "#9DA8B8",
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
  },
  deleteActions: {
    flexDirection: "row",
    gap: 10,
  },
  deleteButton: {
    alignItems: "center",
    borderRadius: 14,
    flex: 1,
    justifyContent: "center",
    minHeight: 46,
  },
  deleteButtonMuted: {
    backgroundColor: activePalette.surface,
    borderColor: "#2D3441",
    borderWidth: 1,
  },
  deleteButtonDanger: {
    backgroundColor: "#FF5A5F",
  },
  deleteButtonDisabled: {
    opacity: 0.75,
  },
  deleteButtonText: {
    color: "#EFF3F8",
    fontSize: 16,
    fontWeight: "700",
  },
  deleteButtonTextDark: {
    color: activePalette.background,
  },
  groupOverlay: {
    backgroundColor: "rgba(7, 10, 14, 0.56)",
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: 18,
  },
  groupBackdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  groupCard: {
    backgroundColor: "#202530",
    borderColor: "#313847",
    borderRadius: 22,
    borderWidth: 1,
    gap: 16,
    padding: 18,
  },
  groupTitle: {
    color: activePalette.text,
    fontSize: 20,
    fontWeight: "800",
    textAlign: "center",
  },
  groupSubtitle: {
    color: "#9DA8B8",
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
  },
  groupList: {
    gap: 10,
    maxHeight: 280,
  },
  groupOption: {
    alignItems: "center",
    backgroundColor: activePalette.surface,
    borderColor: "#2D3441",
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  groupOptionSelected: {
    borderColor: colors.primary,
  },
  groupOptionCopy: {
    flex: 1,
    gap: 4,
    paddingRight: 12,
  },
  groupOptionTitle: {
    color: activePalette.text,
    fontSize: 15,
    fontWeight: "700",
  },
  groupOptionMeta: {
    color: "#9DA8B8",
    fontSize: 13,
  },
  groupActions: {
    flexDirection: "row",
    gap: 10,
  },
  groupButton: {
    alignItems: "center",
    borderRadius: 14,
    flex: 1,
    justifyContent: "center",
    minHeight: 46,
  },
  groupButtonMuted: {
    backgroundColor: activePalette.surface,
    borderColor: "#2D3441",
    borderWidth: 1,
  },
  groupButtonAccent: {
    backgroundColor: colors.primary,
  },
  groupButtonText: {
    color: "#EFF3F8",
    fontSize: 16,
    fontWeight: "700",
  },
  groupButtonTextDark: {
    color: activePalette.background,
  },
});
