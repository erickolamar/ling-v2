import { useDaySettings } from '@/components/day/useDaySettings';
import { thresholdOf } from '@/utils/dayValidation';
import { ProfileAvatar } from '@/components/ProfileAvatar';
import { FocusButton, FocusDetails, FocusGrid } from '@/components/FocusLayout';
import { hasClosureReport, isLingClosed } from '@/utils/lingOutcome';
import { WidgetTiles } from '@/components/widgets/Widgets';
import { showsWidgets } from '@/utils/homeLayout';
import { LingWidget, useLingWidgetSummary, WidgetProgress } from '@/components/LingWidget';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';
import { Ring } from '@/components/kit/Ring';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/providers/AuthProvider';
import { createFolder, subscribeFolders } from '@/services/foldersService';
import { getCombinationByTaskId } from '@/services/combinationsService';
import {
  detachLingFromProgram,
  duplicateLing,
  inviteTaskMember,
  subscribeAllExecutions,
  subscribeTasks,
  updateTaskEngagement,
  updateTaskFields,
} from '@/services/tasksService';
import { dayColors } from '@/utils/dayTheme';
import { addDays, formatDuration, formatHumanDate, todayKey } from '@/utils/date';
import { isTaskPlannedOnDate } from '@/utils/dailyProgress';
import { focusExecutionTimes } from '@/utils/trackingFocus';
import { executionRoute } from '@/utils/executionNavigation';
import { dashboardRoute, usesStandardPath, settingsRoute, type LingPage } from '@/utils/lingActions';
import { ficheProgress } from '@/utils/lingFiche';
import { openLingFiche } from '@/components/LingFicheSheet';
import { createLingShareLink, type ShareRight } from '@/services/lingShareService';
import { isEngagementPlanPilotType } from '@/utils/engagementPlanModel';
import { InfoValue } from '@/components/values/InfoValue';
import { taskValueInfo } from '@/utils/valueInfo';
import { getLingIcon } from '@/utils/lingIcons';
import { SmartInput } from '@/components/intelligence/SmartInput';
import { PinButton } from '@/components/PinButton';
import { QuickAddFab } from '@/components/QuickAddFab';
import { SimpleLing } from '@/components/day/SimpleLing';
import { useTrackingLevel } from '@/utils/trackingLevel';
import { weekDates, weekMarks } from '@/utils/simpleWeek';
import { DateSheet } from '@/components/DateSheet';
import { todayKey as todayKeyForWeek } from '@/utils/date';
import { AlertsSheet, type AlertItem } from '@/components/AlertsSheet';
import { rhythmBadge, urgencyOf } from '@/components/LingWidget';
import { buildFocusSummary } from '@/utils/trackingFocus';
import { getTaskProgress } from '@/utils/taskProgress';
import {
  getElapsedRhythmTarget,
  getExecutionEffectiveValue,
  getTrackingTypeLabel,
  type Execution,
  type LingFolder,
  type Task,
} from '@/utils/types';

import { activePalette } from '@/utils/activePalette';
type LibraryFilter = 'all' | 'active' | 'completed' | 'archived';
type SortMode = 'name' | 'deadline' | 'recent';

const CATEGORY_DEFS = [
  { key: 'spiritual', label: 'Vie spirituelle', icon: 'book-outline' as const, color: activePalette.gold, bg: 'rgba(244,197,66,0.14)', icons: ['prayer', 'book', 'nature'] },
  { key: 'work', label: 'Travail & projets', icon: 'briefcase-outline' as const, color: activePalette.info, bg: 'rgba(85,183,255,0.14)', icons: ['work', 'tech', 'goal'] },
  { key: 'finance', label: 'Finances', icon: 'wallet-outline' as const, color: activePalette.gold, bg: 'rgba(244,197,66,0.14)', icons: ['finance', 'shopping'] },
  { key: 'learning', label: 'Apprentissage', icon: 'school-outline' as const, color: activePalette.violet, bg: 'rgba(181,140,255,0.14)', icons: ['study', 'art'] },
  { key: 'health', label: 'Santé', icon: 'heart-outline' as const, color: activePalette.success, bg: 'rgba(93,227,154,0.14)', icons: ['health', 'sport'] },
  { key: 'family', label: 'Famille', icon: 'people-outline' as const, color: activePalette.danger, bg: 'rgba(255,155,114,0.14)', icons: ['people', 'home', 'food'] },
  { key: 'personal', label: 'Vie personnelle', icon: 'sparkles-outline' as const, color: activePalette.gold, bg: 'rgba(244,197,66,0.14)', icons: ['drink', 'music', 'travel'] },
];

/** Une Ling créée depuis moins de 24 h porte le badge « Nouveau ». */
function isNewLing(task: Task) {
  const created = Date.parse(task.createdAt);
  return Number.isFinite(created) && Date.now() - created < 24 * 3600 * 1000;
}

function categoryFor(task: Task) {
  if (task.category?.trim()) {
    const label = task.category.trim();
    const known = CATEGORY_DEFS.find((category) => category.label === label);
    return known ?? {
      key: `custom:${label}`,
      label,
      icon: 'pricetag-outline' as const,
      color: activePalette.gold,
      bg: 'rgba(244,197,66,0.14)',
      icons: [] as string[],
    };
  }
  const key = getLingIcon(task).key;
  return CATEGORY_DEFS.find((category) => category.icons.includes(key)) ?? CATEGORY_DEFS[6];
}

function statusFor(task: Task) {
  if (task.archived || isLingClosed(task)) {
    return { label: 'Terminée', color: dayColors.green, bg: dayColors.greenSoft };
  }
  if (task.engagementState === 'suspended') {
    return { label: 'Suspendue', color: dayColors.gold, bg: dayColors.goldSoft };
  }
  if (task.status === 'planned' && task.startDate > todayKey()) {
    return { label: 'À venir', color: dayColors.textMuted, bg: activePalette.surfaceSecondary};
  }
  return { label: 'En cours', color: dayColors.gold, bg: dayColors.goldSoft };
}

function compact(value: number) {
  return Math.round(value * 100) / 100;
}

export default function MesLingScreen() {
  const { level: displayLevel } = useTrackingLevel();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width: winW } = useWindowDimensions();
  const [pagerPage, setPagerPage] = useState(0);
  const daySettings = useDaySettings();
  const [dateTarget, setDateTarget] = useState<{ task: Task; date: string } | null>(null);
  const pagerRef = useRef<ScrollView | null>(null);
  useEffect(() => { pagerRef.current?.scrollTo({ x: pagerPage * winW, animated: true }); }, [pagerPage, winW]);
  const { loading: authLoading, user } = useAuth();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [alertsOpen, setAlertsOpen] = useState(false);
  const { filter: filterParam, summary: summaryParam } = useLocalSearchParams<{ filter?: string; summary?: string }>();
  const [filter, setFilter] = useState<LibraryFilter>('all');
  useEffect(() => { if (filterParam === 'archived') setFilter('archived'); }, [filterParam]);
  const [sortMode, setSortMode] = useState<SortMode>('recent');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  useEffect(() => { AsyncStorage.getItem('ling.meslingView.v1').then((v) => { if (v === 'grid' || v === 'list') setViewMode(v); }).catch(() => undefined); }, []);
  const chooseView = (mode: 'grid' | 'list') => { setViewMode(mode); AsyncStorage.setItem('ling.meslingView.v1', mode).catch(() => undefined); };
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [organizeOpen, setOrganizeOpen] = useState(false);
  const [summaryTask, setSummaryTask] = useState<Task | null>(null);
  const [filterVisible, setFilterVisible] = useState(false);
  const [calendarVisible, setCalendarVisible] = useState(false);
  const [actionsVisible, setActionsVisible] = useState(false);
  const [categoryPickerVisible, setCategoryPickerVisible] = useState(false);
  const [folders, setFolders] = useState<LingFolder[]>([]);
  const [folderModalVisible, setFolderModalVisible] = useState(false);
  const [folderName, setFolderName] = useState('');
  const [creatingFolder, setCreatingFolder] = useState(false);

  useEffect(() => {
    if (authLoading) return undefined;
    setLoading(true);
    const stopTasks = subscribeTasks((next) => {
      setTasks(next);
      setLoading(false);
    });
    const stopExecutions = subscribeAllExecutions(setExecutions);
    const stopFolders = subscribeFolders(setFolders, () => setFolders([]));
    return () => {
      stopTasks();
      stopExecutions();
      stopFolders();
    };
  }, [authLoading]);

  const totalByTask = useMemo(() => {
    const map = new Map<string, number>();
    executions.forEach((execution) => {
      map.set(execution.taskId, (map.get(execution.taskId) ?? 0) + getExecutionEffectiveValue(execution));
    });
    return map;
  }, [executions]);

  const executionsByTask = useMemo(() => {
    const byTask = new Map<string, Execution[]>();
    for (const row of executions) {
      const group = byTask.get(row.taskId);
      if (group) group.push(row);
      else byTask.set(row.taskId, [row]);
    }
    return byTask;
  }, [executions]);

  const folderStats = (folderId: string) => {
    const rows = tasks.filter((task) => task.folderId === folderId);
    const percents = rows.map((task) => {
      const target = task.valueConfig.pointageTarget || task.targetValue || 0;
      const total = totalByTask.get(task.id) ?? 0;
      return target > 0 ? Math.min(100, Math.round((total / target) * 100)) : 0;
    });
    const average = percents.length ? Math.round(percents.reduce((sum, value) => sum + value, 0) / percents.length) : 0;
    const active = rows.filter((task) => task.status !== 'completed' && task.engagementState !== 'ended').length;
    return { count: rows.length, active, average };
  };

  const createNewFolder = async () => {
    if (!folderName.trim() || creatingFolder) return;
    setCreatingFolder(true);
    try {
      await createFolder(folderName);
      setFolderName('');
      setFolderModalVisible(false);
    } catch (error) {
      Alert.alert('Création impossible', error instanceof Error ? error.message : 'Réessayez.');
    } finally {
      setCreatingFolder(false);
    }
  };

  const counts = useMemo(
    () => ({
      all: tasks.filter((task) => !task.archived).length,
      active: tasks.filter((task) => !task.archived && !isLingClosed(task)).length,
      completed: tasks.filter((task) => !task.archived && isLingClosed(task)).length,
      archived: tasks.filter((task) => task.archived).length,
    }),
    [tasks],
  );

  const categories = useMemo(
    () =>
      CATEGORY_DEFS.map((category) => ({
        ...category,
        count: tasks.filter((task) => categoryFor(task).key === category.key).length,
      })).filter((category) => category.count > 0),
    [tasks],
  );

  const visibleTasks = useMemo(() => {
    const query = search.trim().toLowerCase();
    let rows = tasks.filter((task) => {
      const status = statusFor(task);

      const matchesFilter =
        (filter === 'all' && !task.archived) ||
        (filter === 'active' && status.label === 'En cours') ||
        (filter === 'completed' && !task.archived && status.label === 'Terminée') ||
        (filter === 'archived' && task.archived);
      if (!matchesFilter) return false;
      if (categoryFilter && categoryFor(task).key !== categoryFilter) return false;
      if (!query) return true;
      return [
        task.title,
        task.description,
        categoryFor(task).label,
        getTrackingTypeLabel(task.trackingType),
        status.label,
      ].some((value) => value.toLowerCase().includes(query));
    });
    rows = rows.sort((left, right) => {
      if (sortMode === 'name') return left.title.localeCompare(right.title, 'fr');
      if (sortMode === 'deadline') return left.endDate.localeCompare(right.endDate);
      return right.createdAt.localeCompare(left.createdAt);
    });
    return rows;
  }, [categoryFilter, filter, search, sortMode, tasks]);

  // Synthèse des Ling actives pour l'affichage « Widgets » : combien tiennent leur rythme.
  const rhythmCounts = useMemo(() => {
    const today = todayKey();
    let late = 0;
    let onTrack = 0;
    tasks.filter((task) => !task.archived && task.engagementState !== 'ended' && task.status !== 'completed').forEach((task) => {
      try {
        const summary = buildFocusSummary(task, executionsByTask.get(task.id) ?? [], today);
        if (!summary) return;
        if (rhythmBadge(summary.rhythm.value)?.tone === 'bad') late += 1; else onTrack += 1;
      } catch { /* Ling ignorée */ }
    });
    return { late, onTrack };
  }, [tasks, executionsByTask]);

  const alertItems: AlertItem[] = useMemo(() => {
    const today = todayKey();
    const out: (AlertItem & { rank: number })[] = [];
    // Ling qui vient de finir : son rapport de clôture attend.
    tasks.filter((task) => !task.archived && hasClosureReport(task) && task.endDate < today && task.endDate >= addDays(today, -14)).forEach((task) =>
      out.push({ id: `c${task.id}`, title: task.title, subtitle: 'Terminée : voir le rapport de clôture', tone: 'info', rank: 2, onPress: () => openSummary(task) }));
    tasks.filter((task) => !task.archived && !isLingClosed(task)).forEach((task) => {
      try {
        const summary = buildFocusSummary(task, executionsByTask.get(task.id) ?? [], today);
        if (!summary) return;
        const badge = rhythmBadge(summary.rhythm.value);
        const level = urgencyOf(task, badge, summary.progress);
        if (level === 'red') out.push({ id: task.id, title: task.title, subtitle: 'En retard sur le rythme', tone: 'bad', rank: 0, onPress: () => openSummary(task) });
        else if (level === 'orange') out.push({ id: task.id, title: task.title, subtitle: 'Échéance proche : ' + formatHumanDate(task.endDate), tone: 'warn', rank: 1, onPress: () => openSummary(task) });
      } catch { /* Ling ignorée */ }
    });
    return out.sort((a, b) => a.rank - b.rank);
  }, [tasks, executionsByTask]);

  const renderCell = (task: Task) => {
              const status = statusFor(task);
              const ids = task.trackingType === 'combination' ? task.combinationMemberIds ?? [] : [];
              const kids = ids.map((id) => tasks.find((item) => item.id === id)).filter((item): item is Task => !!item);
              const hiddenKids = ids.length - kids.length;
              return (
                <View style={{ gap: 6 }}>
                  <LingWidget task={task} isNew={isNewLing(task)} rows={executionsByTask.get(task.id) ?? []} status={status.label} onPress={() => openSummary(task)} onLongPress={() => openLingFiche(task.id)} onNamePress={() => (usesStandardPath(task) ? openSummary(task) : openLingFiche(task.id))} onValuePress={() => router.push(executionRoute(task, { openExecution: true }) as never)} />
                  {ids.length ? (
                    <View style={styles.comboKids}>
                      {kids.map((kid) => (
                        <Pressable key={kid.id} accessibilityRole="button" accessibilityLabel={`Ouvrir ${kid.title}`} onPress={() => openSummary(kid)} style={styles.comboKid}>
                          <Text numberOfLines={1} style={styles.comboKidText}>{kid.title}</Text>
                        </Pressable>
                      ))}
                      {hiddenKids > 0 ? <Text style={styles.comboHidden}>+ {hiddenKids} caché{hiddenKids > 1 ? 's' : ''}</Text> : null}
                    </View>
                  ) : null}
                </View>
              );
            };

  const summaryStats = useMemo(() => {
    if (!summaryTask) return null;
    const progress = getTaskProgress(summaryTask, executions);
    const checklistItems = summaryTask.valueConfig.pointageItems?.length ?? 0;
    const checklistLatest = checklistItems
      ? executions
          .filter((execution) => execution.taskId === summaryTask.id && execution.trackingType === 'pointage')
          .sort((left, right) => `${right.date}${right.createdAt ?? ''}`.localeCompare(`${left.date}${left.createdAt ?? ''}`))[0]
      : undefined;
    const total = checklistItems ? (checklistLatest?.pointedCount ?? 0) : progress.value;
    const target = Math.max(1, checklistItems || progress.target || 1);
    const percent = checklistItems ? Math.min(100, Math.round((total / target) * 100)) : progress.percent;
    const expected = getElapsedRhythmTarget(summaryTask);
    const gap = total - expected;
    const rhythm = expected <= 0 ? 'Sans rythme' : gap > 0 ? 'En avance' : gap < 0 ? 'En retard' : 'Dans le rythme';
    const remainingDays = Math.ceil((new Date(`${summaryTask.endDate}T12:00:00`).getTime() - Date.now()) / 86400000);
    return { total, target, percent, rhythm, gap, remainingDays };
  }, [executions, summaryTask, totalByTask]);

  /* « Résumé et actions », demandé depuis le tableau de bord. */
  useEffect(() => {
    if (!summaryParam) return;
    const found = tasks.find((item) => item.id === summaryParam);
    if (!found) return;
    setSummaryTask(found);
    router.setParams({ summary: undefined } as never);
  }, [summaryParam, tasks, router]);

  const openSummary = (task: Task) => {
    // Ling terminée : on ouvre directement son résultat final.
    if (isLingClosed(task)) { router.push({ pathname: '/LingFinalReportScreen', params: { taskId: task.id } } as never); return; }
    // Parcours standard : toucher la Ling ouvre directement son tableau de bord, sans fenêtre intermédiaire.
    if (usesStandardPath(task)) { router.push(dashboardRoute(task) as never); return; }
    // Un appui sur la carte ouvre l'ancienne fiche ; la nouvelle (carte d'identité) : appui long ou clic sur le nom.
    setSummaryTask(task);
  };

  if (authLoading) {
    return <View style={styles.center}><ActivityIndicator color={dayColors.gold} /></View>;
  }

  return (
    <View style={styles.root}>
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 10) }]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Mes Ling</Text>
        </View>
        <PinButton title="Mes Ling" />
          <Pressable accessibilityRole="button" accessibilityLabel="Alertes et rappels" onPress={() => setAlertsOpen(true)} style={styles.headerButton}>
          <Ionicons name={alertItems.length ? 'notifications' : 'notifications-outline'} size={19} color={dayColors.gold} />
          {alertItems.length ? <View style={{ position: 'absolute', top: -4, right: -4, minWidth: 16, height: 16, borderRadius: 8, backgroundColor: '#C23B4E', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 }}><Text style={{ color: '#fff', fontSize: 12, fontWeight: '800' }}>{alertItems.length}</Text></View> : null}
        </Pressable>
        <ProfileAvatar />
      </View>

      <View style={styles.searchRow}>
        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={18} color={dayColors.textMuted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Rechercher une Ling…"
            placeholderTextColor={dayColors.textMuted}
            style={styles.searchInput}
            autoCorrect={false}
          />
          {search ? (
            <Pressable onPress={() => setSearch('')}>
              <Ionicons name="close-circle" size={18} color={dayColors.textMuted} />
            </Pressable>
          ) : null}
        </View>
        <Pressable onPress={() => setFilterVisible(true)} style={styles.filterButton}>
          <Ionicons name="options-outline" size={20} color={dayColors.text} />
        </Pressable>
      </View>


      <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} style={{ flex: 1 }}
        scrollEventThrottle={16} onMomentumScrollEnd={(event) => setPagerPage(Math.round(event.nativeEvent.contentOffset.x / Math.max(1, winW)))}
        ref={(node) => { pagerRef.current = node; }}>
      <ScrollView
        style={{ width: winW }}
        contentContainerStyle={[styles.content, { paddingBottom: 130 }]}
        showsVerticalScrollIndicator={false}
      >
        {showsWidgets ? (
          <View style={{ marginBottom: 10 }}>
            <WidgetTiles items={[
              { key: 'active', value: String(counts.active), label: 'Actives', onPress: () => setFilter('active') },
              { key: 'ok', value: String(rhythmCounts.onTrack), label: 'Dans le rythme', color: dayColors.green, onPress: () => setFilter('active') },
              { key: 'late', value: String(rhythmCounts.late), label: 'À rattraper', color: rhythmCounts.late ? dayColors.red : undefined, onPress: () => setAlertsOpen(true) },
            ]} />
          </View>
        ) : null}

        <View style={styles.statusRow}>
          {([
            ['all', 'Toutes', counts.all],
            ['active', 'Actives', counts.active],
            ['completed', 'Terminées', counts.completed],
            ['archived', 'Archivées', counts.archived],
          ] as const).map(([key, label, count]) => {
            const active = filter === key;
            return (
              <Pressable
                key={key}
                onPress={() => setFilter(key)}
                style={[styles.statusChip, active && styles.statusChipActive]}
              >
                <Text style={[styles.statusText, active && styles.statusTextActive]}>{label} ({count})</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Changer le tri" onPress={() => setSortMode(sortMode === 'recent' ? 'name' : sortMode === 'name' ? 'deadline' : 'recent')} hitSlop={8}>
            <Text style={{ color: dayColors.textMuted, fontSize: 12 }}>Trier : <Text style={{ color: dayColors.text, fontWeight: '800' }}>{sortMode === 'recent' ? 'Plus récentes' : sortMode === 'name' ? 'Nom' : 'Échéance'} ▾</Text></Text>
          </Pressable>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {(['grid', 'list'] as const).map((mode) => (
              <Pressable key={mode} accessibilityRole="button" accessibilityLabel={mode === 'grid' ? 'Affichage grille' : 'Affichage liste'} onPress={() => chooseView(mode)} hitSlop={6}
                style={{ width: 34, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: viewMode === mode ? dayColors.gold : dayColors.border }}>
                <Ionicons name={mode === 'grid' ? 'grid-outline' : 'list-outline'} size={16} color={viewMode === mode ? dayColors.gold : dayColors.textMuted} />
              </Pressable>
            ))}
          </View>
        </View>

        {loading ? (
          <ActivityIndicator color={dayColors.gold} style={{ marginTop: 24 }} />
        ) : visibleTasks.length === 0 ? (
          <View style={styles.empty}>
            <Ionicons name="file-tray-outline" size={30} color={dayColors.textMuted} />
            <Text style={styles.emptyTitle}>{tasks.length === 0 ? 'Créez votre première Ling' : 'Aucune Ling trouvée'}</Text>
            <Text style={styles.emptyText}>{tasks.length === 0 ? 'Un engagement, un objectif, un rythme : en quelques instants.' : 'Modifiez votre recherche ou vos filtres.'}</Text>
            {tasks.length === 0 ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Créer ma première Ling" onPress={() => router.push('/NouvelleLing' as never)}
                style={{ marginTop: 8, backgroundColor: dayColors.gold, borderRadius: 12, paddingHorizontal: 18, paddingVertical: 11 }}>
                <Text style={{ color: dayColors.card, fontWeight: '800' }}>Créer ma première Ling</Text>
              </Pressable>
            ) : null}
          </View>
        ) : (
          displayLevel === 'simple' ? (
            <View style={{ gap: 10 }}>{visibleTasks.map((task) => (
              <SimpleLing key={task.id} task={task} dates={weekDates(todayKeyForWeek())} onDay={(date) => setDateTarget({ task, date })} marks={weekMarks([task], executionsByTask.get(task.id) ?? [], todayKeyForWeek(), new Date(), todayKeyForWeek(), thresholdOf(task, daySettings))} onPress={() => openSummary(task)} onLongPress={() => openLingFiche(task.id)} onNamePress={() => (usesStandardPath(task) ? openSummary(task) : openLingFiche(task.id))} />
            ))}</View>
          ) : viewMode === 'list' ? (
            <View style={{ gap: 8 }}>{visibleTasks.map((task) => (
              <LingWidget key={task.id} layout="row" isNew={isNewLing(task)} task={task} rows={executionsByTask.get(task.id) ?? []} status={statusFor(task).label} onPress={() => openSummary(task)} onLongPress={() => openLingFiche(task.id)} onNamePress={() => (usesStandardPath(task) ? openSummary(task) : openLingFiche(task.id))} />
            ))}</View>
          ) : (
          <View style={{ gap: 10 }}>{Array.from({ length: Math.ceil(visibleTasks.length / 2) }, (_, rowIndex) => (
            <View key={rowIndex} style={{ flexDirection: 'row', gap: 10 }}>
              {visibleTasks.slice(rowIndex * 2, rowIndex * 2 + 2).map((task) => (
                <View key={task.id} style={{ flex: 1, minWidth: 0 }}>{renderCell(task)}</View>
              ))}
              {visibleTasks.slice(rowIndex * 2, rowIndex * 2 + 2).length < 2 ? <View style={{ flex: 1 }} /> : null}
            </View>
          ))}</View>
          )
        )}
        <Pressable accessibilityRole="button" onPress={() => setPagerPage(1)} style={{ alignItems: 'center', paddingVertical: 10 }}>
          <Text style={{ color: dayColors.textMuted, fontSize: 12 }}>‹ Balayez vers la gauche : Dossiers, catégories et programmes</Text>
        </Pressable>
      </ScrollView>
        <ScrollView style={{ width: winW }} contentContainerStyle={[styles.content, { paddingBottom: 130 }]} showsVerticalScrollIndicator={false}>
          <Pressable accessibilityRole="button" onPress={() => setPagerPage(0)} style={{ paddingVertical: 6 }}>
            <Text style={{ color: dayColors.textMuted, fontSize: 12 }}>Mes Ling ›</Text>
          </Pressable>
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleRow}>
            <Ionicons name="folder-outline" size={18} color={dayColors.gold} />
            <Text style={styles.sectionTitle}>Mes dossiers</Text>
            <Text style={styles.sectionCount}>({folders.length})</Text>
          </View>
          <Pressable onPress={() => { setOrganizeOpen(false); setFolderModalVisible(true); }}>
            <Text style={styles.sectionLink}>+ Nouveau</Text>
          </Pressable>
        </View>

        {folders.length ? (
          <FocusGrid items={folders} itemKey={(folder) => folder.id} label="Pages des dossiers" renderItem={(folder) => {
            const stats = folderStats(folder.id);
            return <Pressable accessibilityRole="button" onPress={() => {
              setOrganizeOpen(false);
              router.push({ pathname: '/FolderDetailScreen', params: { folderId: folder.id } } as never);
            }} style={styles.folderCard}>
              <Text style={styles.folderName} numberOfLines={3}>{folder.name}</Text>
              <Text style={styles.folderMeta}>{stats.count} Ling</Text>
              <Text style={styles.folderPercent}>{stats.average} %</Text>
            </Pressable>;
          }} />
        ) : (
          <Pressable onPress={() => { setOrganizeOpen(false); setFolderModalVisible(true); }} style={styles.folderEmpty}>
            <Ionicons name="folder-open-outline" size={24} color={dayColors.gold} />
            <View style={{ flex: 1 }}>
              <Text style={styles.folderEmptyTitle}>Créer un premier dossier</Text>
              <Text style={styles.folderEmptyText}>Rangez vos Ling sans modifier leurs objectifs.</Text>
            </View>
            <Ionicons name="chevron-forward" size={15} color={dayColors.textMuted} />
          </Pressable>
        )}

        <Pressable onPress={() => { setOrganizeOpen(false); router.push('/ProgramCreateScreen' as never); }} style={styles.programCreate}>
          <View style={styles.folderIcon}><Ionicons name="repeat" size={19} color={dayColors.gold} /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.folderEmptyTitle}>Créer un programme</Text>
            <Text style={styles.folderEmptyText}>Une Ling mère composée de séances.</Text>
          </View>
          <Ionicons name="chevron-forward" size={15} color={dayColors.textMuted} />
        </Pressable>

        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleRow}>
            <Ionicons name="grid-outline" size={18} color={dayColors.gold} />
            <Text style={styles.sectionTitle}>Mes catégories</Text>
          </View>
        </View>

        <FocusGrid items={categories} itemKey={(category) => category.key} label="Pages des catégories"
          renderItem={(category) => (
            <Pressable accessibilityRole="button" accessibilityState={{ selected: category.key === categoryFilter }}
              onPress={() => {
                setCategoryFilter(category.key === categoryFilter ? null : category.key);
                setOrganizeOpen(false);
              }}
              style={[styles.categoryCard, { backgroundColor: category.bg, borderColor: category.color }]}>
              <Text style={styles.categoryTitle} numberOfLines={3}>{category.label}</Text>
              <Text style={styles.categoryCount}>{category.count} Ling</Text>
            </Pressable>
          )}
        />

        </ScrollView>
      </ScrollView>


      <QuickAddFab onTools={() => router.push('/QuickToolsScreen' as never)}>
        <SmartInput
          tasks={tasks}
          compact
          autoFocus
          onOpenTask={(selection, mode) => {
            if (mode === "detail") {
              openSummary(selection.task);
              return;
            }
            router.push(executionRoute(selection.task, {
              openExecution: true,
              smartFlow: mode,
              smartValue: selection.parse.value ? String(selection.parse.value) : "",
              smartDate: selection.parse.date,
            }) as never);
          }}
          onCollective={(draft) => router.push({
                pathname: draft.kind === "group" ? "/GroupsScreen" : "/CombinationsScreen",
                params: draft.kind === "group"
                  ? {
                      smartCreate: "1",
                      smartName: draft.title,
                      smartTarget: draft.targetValue ? String(draft.targetValue) : "",
                      smartDurationDays: draft.durationDays ? String(draft.durationDays) : "30",
                    }
                  : {
                      smartCreate: "1",
                      smartName: draft.title,
                      smartDescription: draft.tasks.map((task) => task.title).join(" · "),
                      smartTaskIds: JSON.stringify(draft.tasks.map((task) => task.id)),
                    },
              } as never)}
          executions={executions}
          onModify={(task, draft) => router.push({ pathname: "/LingWizardScreen", params: { taskId: task.id, smartTarget: draft.value !== undefined ? String(draft.value) : "" } } as never)}
          onReports={(task) => router.push({ pathname: "/LingReportsScreen", params: { taskId: task.id } } as never)}
          onOpenReport={(taskId, executionId) => router.push({ pathname: "/reportDetail", params: { taskId, executionId } } as never)}
          onCombinationCreated={(result) => router.push({ pathname: "/CombinationDetailScreen", params: { combinationId: result.combinationId } } as never)}
          onCreate={(draft) => {
            if (draft.type === "medication_plan") {
              router.push({
                pathname: "/MedicationPlanScreen",
                params: {
                  title: draft.draftTitle || "Médicaments",
                  medications: draft.value ? String(draft.value) : "3",
                  moments: "matin,midi,soir",
                  durationDays: draft.durationDays ? String(draft.durationDays) : "30",
                },
              } as never);
              return;
            }
            router.push({
              pathname: "/LingWizardScreen",
              params: {
                smartTitle: draft.draftTitle || draft.raw,
                smartTarget: draft.value !== undefined ? String(draft.value) : "",
                smartUnit: draft.unit || "",
                smartFrequency: draft.frequency || "",
                smartDurationDays: draft.durationDays ? String(draft.durationDays) : "",
                smartType: draft.type || "",
                smartStepMinutes: draft.stepMinutes ? String(draft.stepMinutes) : "",
                smartTargetMinutes: draft.targetMinutes ? String(draft.targetMinutes) : "",
                smartStartDate: draft.date || "",
                smartReference: /budget/i.test(draft.raw) ? "budget" : "",
              },
            } as never);
          }}
        />
      </QuickAddFab>

      <AlertsSheet visible={alertsOpen} items={alertItems} onClose={() => setAlertsOpen(false)} />

      <QuickLingModal
        task={summaryTask}
        stats={summaryStats}
        folder={folders.find((item) => item.id === summaryTask?.folderId) ?? null}
        executions={summaryTask ? executionsByTask.get(summaryTask.id) ?? [] : []}
        latestExecution={summaryTask ? executions.filter((item) => item.taskId === summaryTask.id).sort((a, b) => b.date.localeCompare(a.date))[0] ?? null : null}
        onReports={() => { if (!summaryTask) return; const task = summaryTask; setSummaryTask(null); router.push({ pathname: '/LingReportsScreen', params: { taskId: task.id } } as never); }}
        onAnalysis={() => { if (!summaryTask) return; const task = summaryTask; const latest = executions.filter((item) => item.taskId === task.id).sort((a, b) => b.date.localeCompare(a.date))[0]; setSummaryTask(null); if (latest) router.push({ pathname: '/reportDetail', params: { taskId: task.id, executionId: latest.id } } as never); }}
        onFolder={() => { if (!summaryTask?.folderId) return; const folderId = summaryTask.folderId; setSummaryTask(null); router.push({ pathname: '/FolderDetailScreen', params: { folderId } } as never); }}
        onProgram={() => { if (!summaryTask) return; const task = summaryTask; setSummaryTask(null); router.push({ pathname: task.trackingType === 'program' ? '/ProgramSessionsScreen' : '/ProgramScreen', params: { taskId: task.id } } as never); }}
        onCombination={async () => { if (!summaryTask) return; const task = summaryTask; setSummaryTask(null); try { const combination = await getCombinationByTaskId(task.id); if (combination) router.push({ pathname: '/CombinationStructureScreen', params: { combinationId: combination.id } } as never); } catch (error) { Alert.alert('Combinaison introuvable', error instanceof Error ? error.message : 'Réessayez.'); } }}
        onPlan={() => { if (!summaryTask) return; const taskId = summaryTask.id; setSummaryTask(null); router.push({ pathname: '/EngagementPlanScreen', params: { taskId } } as never); }}
        onSpecific={() => {
          if (!summaryTask) return;
          const task = summaryTask;
          setSummaryTask(null);
          if (task.trackingType === 'program') {
            router.push({ pathname: '/ProgramCreateScreen', params: { taskId: task.id, afterSave: 'back' } } as never);
          } else if (task.trackingType === 'counter') {
            router.push({ pathname: '/LingWizardScreen', params: { taskId: task.id, mode: 'settings' } } as never);
          } else if (task.trackingType === 'counting_list') {
            router.push({ pathname: '/LingWizardScreen', params: { taskId: task.id, mode: 'settings' } } as never);
          } else if (task.trackingType === 'list_calculated') {
            router.push({ pathname: '/LingDashboardScreen', params: { taskId: task.id, page: 'settings' } } as never);
          } else {
            router.push(settingsRoute(task) as never);
          }
        }}
        onFinalReport={() => { if (!summaryTask) return; const taskId = summaryTask.id; setSummaryTask(null); router.push({ pathname: '/LingFinalReportScreen', params: { taskId } } as never); }}
        onDuplicate={async () => { if (!summaryTask) return; const source = summaryTask; setSummaryTask(null); try { const copy = await duplicateLing(source); router.push({ pathname: '/TaskDetailParamScreen', params: { taskId: copy.id } } as never); } catch (error) { Alert.alert('Duplication impossible', error instanceof Error ? error.message : 'Réessayez.'); } }}
        isOwner={summaryTask?.ownerId === user?.uid}
        onShare={async () => { if (!summaryTask) return; try { await Share.share({ message: `${summaryTask.title} — Ling · ${summaryTask.description || 'Suivi personnel'}` }); } catch { /* annulation */ } }}
        onDetach={summaryTask?.lingRole === 'sub' && summaryTask.parentTaskId && tasks.find((item) => item.id === summaryTask.parentTaskId)?.trackingType === 'program' ? async () => { const source = summaryTask; setSummaryTask(null); try { await detachLingFromProgram(source.id); } catch (error) { Alert.alert('Détachement impossible', error instanceof Error ? error.message : 'Réessayez.'); } } : undefined}
        onClose={() => setSummaryTask(null)}
        onDashboard={() => {
          if (!summaryTask) return;
          const task = summaryTask;
          setSummaryTask(null);
          router.push(dashboardRoute(task) as never);
        }}
        onPage={(page) => {
          if (!summaryTask) return;
          const task = summaryTask;
          setSummaryTask(null);
          router.push(dashboardRoute(task, page) as never);
        }}
        onExecute={() => {
          if (!summaryTask) return;
          const task = summaryTask;
          setSummaryTask(null);
          router.push(executionRoute(task, { openExecution: true }) as never);
        }}
        onActions={() => setActionsVisible(true)}
      />

      <Modal visible={actionsVisible} transparent animationType="slide" onRequestClose={() => setActionsVisible(false)}>
        <View style={styles.sheetOverlay}>
          <Pressable style={styles.backdrop} onPress={() => setActionsVisible(false)} />
          <View style={styles.sheet}>
            <View style={styles.handle} />
            <Text style={styles.sheetTitle}>Autres actions</Text>
            <SheetAction icon="create-outline" label="Modifier" onPress={() => {
              if (!summaryTask) return;
              const id = summaryTask.id;
              setActionsVisible(false);
              setSummaryTask(null);
              router.push({ pathname: '/LingWizardScreen', params: { taskId: id } });
            }} />
            <SheetAction icon="document-text-outline" label="Rapports" onPress={() => {
              if (!summaryTask) return;
              const id = summaryTask.id;
              setActionsVisible(false);
              setSummaryTask(null);
              router.push({ pathname: '/LingReportsScreen', params: { taskId: id } });
            }} />
            <SheetAction icon="pause-circle-outline" label="Suspendre / reprendre" onPress={async () => {
              if (!summaryTask) return;
              await updateTaskEngagement(summaryTask.id, {
                engagementState: summaryTask.engagementState === 'suspended' ? 'active' : 'suspended',
              }).catch(() => undefined);
              setActionsVisible(false);
            }} />
            <SheetAction icon="pricetag-outline" label="Changer de catégorie" onPress={() => { setActionsVisible(false); setCategoryPickerVisible(true); }} />
            <SheetAction
              icon={summaryTask?.archived ? 'arrow-undo-outline' : 'archive-outline'}
              label={summaryTask?.archived ? 'Réactiver' : 'Archiver'}
              onPress={async () => {
                if (!summaryTask) return;
                await updateTaskFields(summaryTask.id, { archived: !summaryTask.archived }).catch(() => undefined);
                setActionsVisible(false);
                setSummaryTask(null);
              }}
            />
            <Pressable onPress={() => setActionsVisible(false)} style={styles.sheetClose}><Text style={styles.sheetCloseText}>Fermer</Text></Pressable>
          </View>
        </View>
      </Modal>

      <Modal visible={categoryPickerVisible} transparent animationType="slide" onRequestClose={() => setCategoryPickerVisible(false)}>
        <View style={styles.sheetOverlay}>
          <Pressable style={styles.backdrop} onPress={() => setCategoryPickerVisible(false)} />
          <View style={styles.sheet}>
            <View style={styles.handle} />
            <Text style={styles.sheetTitle}>Changer de catégorie</Text>
            {CATEGORY_DEFS.map((category) => (
              <Pressable
                key={category.key}
                onPress={async () => {
                  if (!summaryTask) return;
                  await updateTaskFields(summaryTask.id, { category: category.label }).catch(() => undefined);
                  setCategoryPickerVisible(false);
                  setSummaryTask(null);
                }}
                style={styles.calendarRow}
              >
                <View style={[styles.categoryIconSmall, { backgroundColor: category.bg }]}>
                  <Ionicons name={category.icon} size={16} color={category.color} />
                </View>
                <Text style={styles.calendarTitle}>{category.label}</Text>
                <Ionicons name="chevron-forward" size={14} color={dayColors.textMuted} />
              </Pressable>
            ))}
            <Pressable onPress={() => setCategoryPickerVisible(false)} style={styles.sheetClose}><Text style={styles.sheetCloseText}>Fermer</Text></Pressable>
          </View>
        </View>
      </Modal>

      <Modal visible={filterVisible} transparent animationType="slide" onRequestClose={() => setFilterVisible(false)}>
        <View style={styles.sheetOverlay}>
          <Pressable style={styles.backdrop} onPress={() => setFilterVisible(false)} />
          <View style={styles.sheet}>
            <View style={styles.handle} />
            <Text style={styles.sheetTitle}>Filtrer et organiser</Text>
            <Text style={styles.sheetLabel}>Statut</Text>
            <View style={styles.chips}>
              {([
                ['all', 'Toutes'],
                ['active', 'Actives'],
                ['completed', 'Terminées'],
                ['archived', 'Archivées'],
              ] as const).map(([key, label]) => (
                <Pressable key={key} onPress={() => setFilter(key)} style={[styles.chip, filter === key && styles.chipActive]}>
                  <Text style={[styles.chipText, filter === key && styles.chipTextActive]}>{label}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.sheetLabel}>Trier par</Text>
            <View style={styles.chips}>
              {([
                ['recent', 'Dernière activité'],
                ['name', 'Nom'],
                ['deadline', 'Échéance'],
              ] as const).map(([key, label]) => (
                <Pressable key={key} onPress={() => setSortMode(key)} style={[styles.chip, sortMode === key && styles.chipActive]}>
                  <Text style={[styles.chipText, sortMode === key && styles.chipTextActive]}>{label}</Text>
                </Pressable>
              ))}
            </View>
            <Pressable onPress={() => { setFilter('all'); setSortMode('recent'); setCategoryFilter(null); setSearch(''); }} style={styles.resetButton}>
              <Text style={styles.resetText}>Réinitialiser</Text>
            </Pressable>
            <Pressable onPress={() => setFilterVisible(false)} style={styles.sheetClose}><Text style={styles.sheetCloseText}>Appliquer</Text></Pressable>
          </View>
        </View>
      </Modal>

      {dateTarget ? <DateSheet task={dateTarget.task} date={dateTarget.date} rows={executionsByTask.get(dateTarget.task.id) ?? []} onClose={() => setDateTarget(null)} /> : null}
      <Modal visible={calendarVisible} transparent animationType="slide" onRequestClose={() => setCalendarVisible(false)}>
        <View style={styles.sheetOverlay}>
          <Pressable style={styles.backdrop} onPress={() => setCalendarVisible(false)} />
          <View style={[styles.sheet, { maxHeight: '80%' }]}>
            <View style={styles.handle} />
            <Text style={styles.sheetTitle}>Calendrier des Ling</Text>
            <ScrollView showsVerticalScrollIndicator={false}>
              {[...tasks].sort((a, b) => a.endDate.localeCompare(b.endDate)).map((task) => (
                <Pressable key={task.id} onPress={() => { setCalendarVisible(false); openSummary(task); }} style={styles.calendarRow}>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Échéance du ${formatHumanDate(task.endDate)}, voir le jour`} hitSlop={6} onPress={() => { setCalendarVisible(false); setDateTarget({ task, date: task.endDate }); }}>
                    <Text style={[styles.calendarDate, { textDecorationLine: 'underline' }]}>{formatHumanDate(task.endDate)}</Text>
                  </Pressable>
                  <Text style={styles.calendarTitle} numberOfLines={1}>{task.title}</Text>
                  <Ionicons name="chevron-forward" size={14} color={dayColors.textMuted} />
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal visible={folderModalVisible} transparent animationType="slide" onRequestClose={() => setFolderModalVisible(false)}>
        <View style={styles.sheetOverlay}>
          <Pressable style={styles.backdrop} onPress={() => setFolderModalVisible(false)} />
          <View style={styles.sheet}>
            <View style={styles.handle} />
            <Text style={styles.sheetTitle}>Nouveau dossier</Text>
            <Text style={styles.sheetHint}>Un dossier range les Ling. Il ne crée pas une nouvelle Ling.</Text>
            <TextInput
              value={folderName}
              onChangeText={setFolderName}
              placeholder="Ex. Santé, Finances, Projets"
              placeholderTextColor={dayColors.textMuted}
              style={styles.folderInput}
              autoFocus
              onSubmitEditing={() => void createNewFolder()}
            />
            <Pressable onPress={() => void createNewFolder()} disabled={!folderName.trim() || creatingFolder} style={[styles.folderCreateButton, (!folderName.trim() || creatingFolder) && { opacity: 0.5 }]}>
              {creatingFolder ? <ActivityIndicator color={dayColors.background} /> : <Text style={styles.folderCreateText}>Créer le dossier</Text>}
            </Pressable>
          </View>
        </View>
      </Modal>


    </View>
  );
}

function SheetAction({ icon, label, onPress }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={styles.sheetAction}>
      <Ionicons name={icon} size={18} color={dayColors.text} />
      <Text style={styles.sheetActionText}>{label}</Text>
      <Ionicons name="chevron-forward" size={15} color={dayColors.textMuted} />
    </Pressable>
  );
}

function QuickLingModal({ task, stats, executions, folder, latestExecution, onClose, onDashboard, onExecute, onActions, onReports, onAnalysis, onFolder, onProgram, onFinalReport, onDuplicate, onDetach, isOwner, onShare, onCombination, onPlan, onSpecific, onPage }: {
  task: Task | null;
  stats: { total: number; target: number; percent: number; rhythm: string; gap: number; remainingDays: number } | null;
  folder: LingFolder | null;
  executions: Execution[];
  latestExecution: Execution | null;
  onClose: () => void;
  onDashboard: () => void;
  onExecute: () => void;
  onActions: () => void;
  onReports: () => void;
  onAnalysis: () => void;
  onFolder: () => void;
  onProgram: () => void;
  onFinalReport: () => void;
  onDuplicate: () => void;
  onDetach?: () => void;
  isOwner: boolean;
  onShare: () => void;
  onCombination: () => void;
  onPlan?: () => void;
  onSpecific?: () => void;
  onPage: (page: LingPage) => void;
}) {
  const [sub, setSub] = useState<null | 'plus'>(null);
  const [tab, setTab] = useState<'ess' | 'suivi' | 'acc'>('ess');
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [shareRight, setShareRight] = useState<ShareRight>('participate');
  const [shareUrl, setShareUrl] = useState('');
  const [shareBusy, setShareBusy] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [localInvites, setLocalInvites] = useState<string[]>([]);
  const model = useLingWidgetSummary(task, executions);
  useEffect(() => { setSub(null); setTab('ess'); setLocalInvites([]); }, [task?.id]);
  if (!task || !stats) return null;
  const sharedEmails = Array.from(new Set([...(task.sharedWithEmails ?? []), ...localInvites]));
  const icon = getLingIcon(task);
  const category = categoryFor(task);
  const status = statusFor(task);
  const mainLabel = task.trackingType === 'execution'
    ? 'Exécutions confirmées'
    : task.trackingType === 'pointage'
      ? 'Progression de la liste'
      : task.trackingType === 'program'
        ? 'Séances réalisées'
        : ['chronometer', 'chronocompta'].includes(task.trackingType)
          ? 'Durée réalisée'
          : 'Progression globale';
  const rhythmLabel = task.trackingType === 'pointage'
    ? 'Rythme du jour'
    : task.trackingType === 'program'
      ? 'Rythme des séances'
      : 'Rythme';
  const deadlineLabel = task.trackingType === 'program'
    ? 'Prochaine séance'
    : task.trackingType === 'execution'
      ? 'Prochaine occurrence'
      : 'Prochaine échéance';
  const listBudget = task.valueConfig.listeReferenceActuelle ?? task.targetValue ?? 0;
  const value = model?.result.value ?? (task.trackingType === 'program' ? 'Séances à consulter' : String(compact(stats.total)));
  const rhythm = model?.rhythm.value ?? (task.trackingType === 'program' ? 'Voir le programme' : stats.rhythm);
  const nextSession = model?.highlights.find((highlight) => highlight.id === 'next');
  const closed = isLingClosed(task);
  let nextOccurrence: string | undefined;
  if (task.trackingType === 'execution' && !closed) {
    const today = todayKey();
    const slots = focusExecutionTimes(task);
    const projectedSlots = slots.length ? slots : [''];
    const first = task.startDate > today ? task.startDate : today;
    for (let offset = 0; offset < 367; offset++) {
      const day = addDays(first, offset);
      if (day > task.endDate) break;
      if (!isTaskPlannedOnDate(task, day)) continue;
      const slot = projectedSlots.find((time) => !executions.some((row) => row.trackingType === 'execution' && row.date === day &&
        row.status !== 'pending' && (!time || row.plannedTime === time || (slots.length === 1 && !row.plannedTime))));
      if (slot === undefined) continue;
      nextOccurrence = formatHumanDate(day) + (slot ? ' · ' + slot : '');
      break;
    }
  }
  const deadline = task.trackingType === 'program' ? nextSession?.value ?? (closed ? 'Programme terminé' : 'Aucune séance à venir') :
    task.trackingType === 'execution' && nextOccurrence ? nextOccurrence :
    task.endDate ? formatHumanDate(task.endDate) : 'Non planifiée';
  const deadlineContext = task.trackingType === 'program' ? nextSession?.children?.[0]?.children?.find((field) => field.id === 'scheduled')?.value :
    !nextOccurrence && task.endDate && !closed ? (stats.remainingDays < 0 ? 'Échéance dépassée' : stats.remainingDays === 0 ? 'Aujourd’hui' : stats.remainingDays + ' j restants') : undefined;
  const doneRows = executions.filter((e) => e.status !== 'pending');
  const doneCount = doneRows.length;
  const toSendCount = executions.filter((e) => e.status === 'done' && e.reportStatus === 'saved').length;
  const lastDone = doneRows.slice().sort((x, y) => `${y.date}${y.createdAt ?? ''}`.localeCompare(`${x.date}${x.createdAt ?? ''}`))[0];
  const prog = ficheProgress(task, executions.map((e) => ({ id: e.id, date: e.date, value: getExecutionEffectiveValue(e), status: e.status, reportStatus: e.reportStatus, plannedTime: e.plannedTime })), todayKey());
  const miniBars = Array.from({ length: 12 }, (_, i) => { const d = addDays(todayKey(), i - 11); return doneRows.filter((e) => e.date === d).reduce((n, e) => n + getExecutionEffectiveValue(e), 0); });
  const miniMax = Math.max(1, ...miniBars);
  const fmtN = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',');
  /* Calcul list : le total, son repère, l'anneau et le rythme comme dans la maquette. */
  const isListCalc = task.trackingType === 'list_calculated';
  const lcMoney = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const lcCurrency = task.valueConfig.listeDevise?.trim() ?? '';
  const lcTarget = Math.max(0, task.targetValue || 0);
  const lcSaved = task.valueConfig.listeReference;
  const lcReference = lcSaved && lcSaved !== 'aucune' ? lcSaved : (lcTarget > 0 ? 'objectif' : 'aucune');
  const lcTotal = doneRows.filter((e) => e.status === 'done').reduce((n, e) => n + getExecutionEffectiveValue(e), 0);
  const lcPercent = lcTarget > 0 ? Math.min(100, Math.round((lcTotal / lcTarget) * 100)) : 0;
  const lcRhythmBehind = prog.gap < 0;
  const totalInfo = taskValueInfo(task, executions, value, model?.result.label ?? mainLabel, model?.result.explanation ?? 'Résultat de cette Ling.');
  const rhythmInfo = taskValueInfo(task, executions, rhythm, model?.rhythm.label ?? rhythmLabel, model?.rhythm.explanation ?? 'Situation du suivi à la date du jour.');
  const deadlineInfo = taskValueInfo(task, executions, deadline, deadlineLabel, deadlineContext ?? 'Échéance de ce suivi.');
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.sheetOverlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={[styles.quickSheet, { paddingBottom: 20 }]}>
          <View style={styles.handle} />
          <Pressable onPress={onClose} style={styles.quickClose}><Ionicons name="close" size={20} color={dayColors.text} /></Pressable>
          <View style={styles.quickIdentity}>
            <View style={[styles.quickIcon, { backgroundColor: icon.background }]}><Ionicons name={icon.icon} size={28} color={icon.color} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.quickTitle}>{task.title}</Text>
              <Text style={styles.quickMeta}>{category.label} · {getTrackingTypeLabel(task.trackingType)}</Text>
              <View style={[styles.rowStatus, { alignSelf: 'flex-start', backgroundColor: status.bg, borderColor: `${status.color}66`, marginTop: 5 }]}>
                <Text style={[styles.rowStatusText, { color: status.color }]}>{status.label}</Text>
              </View>
            </View>
          </View>
          <View style={[styles.quickProgressCard, isListCalc && { alignItems: 'center', flexDirection: 'row', gap: 10 }]}>
            {isListCalc ? (
              <>
                <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                  <Text style={styles.quickTotalLabel}>{lcReference === 'budget' ? 'BUDGET CONSOMMÉ' : 'TOTAL DE LA LISTE'}</Text>
                  <InfoValue info={totalInfo}><Text style={styles.quickTotal}>{lcMoney(lcTotal)}{lcCurrency ? ` ${lcCurrency}` : ''}</Text></InfoValue>
                  <Text style={styles.quickSmallLabel}>
                    {lcReference === 'aucune' ? `${doneCount} exécution${doneCount > 1 ? 's' : ''}` : `${lcReference === 'budget' ? 'Budget' : 'Objectif'} ${lcMoney(lcTarget)} · reste ${lcMoney(Math.max(0, lcTarget - lcTotal))}`}
                  </Text>
                </View>
                {lcReference !== 'aucune' && lcTarget > 0 ? <Ring value={lcPercent} size={68} stroke={8} /> : null}
              </>
            ) : (
              <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
                <InfoValue info={totalInfo}><Text style={styles.quickTotal}>{value}</Text></InfoValue>
                <Text style={styles.quickTotalLabel}>{model?.result.label ?? mainLabel}</Text>
                <WidgetProgress progress={model?.progress} />
              </View>
            )}
          </View>
          <View style={styles.quickGrid}>
            <View style={styles.quickSmallCard}>
              <Ionicons name="trending-up-outline" size={18} color={stats.rhythm === 'En retard' ? dayColors.red : dayColors.green} />
              <Text style={styles.quickSmallLabel}>{isListCalc ? 'Rythme' : model?.rhythm.label ?? rhythmLabel}</Text>
              <InfoValue info={rhythmInfo}><Text style={[styles.quickSmallValue, { color: (isListCalc ? lcRhythmBehind : stats.rhythm === 'En retard') ? dayColors.red : dayColors.green }]}>{isListCalc ? (lcTarget <= 0 ? 'Sans cible' : lcRhythmBehind ? 'En retard' : 'Dans le rythme') : rhythm}</Text></InfoValue>
              {isListCalc && lcTarget > 0 ? <Text style={styles.quickSmallMeta}>{lcRhythmBehind ? `retard ${lcMoney(Math.abs(prog.gap))}` : `avance ${lcMoney(prog.gap)}`}</Text> : null}
            </View>
            <View style={styles.quickSmallCard}>
              <Ionicons name="calendar-outline" size={18} color={dayColors.gold} />
              <Text style={styles.quickSmallLabel}>{nextSession?.label ?? (task.trackingType === 'execution' && !nextOccurrence ? 'Échéance du suivi' : deadlineLabel)}</Text>
              <InfoValue info={deadlineInfo}><Text style={styles.quickSmallValue}>{deadline}</Text></InfoValue>
              <Text style={styles.quickSmallMeta}>{deadlineContext}</Text>
            </View>
          </View>
          <View accessibilityRole="tablist" style={styles.quickTabs}>
            {([['ess', 'Essentiel'], ['suivi', 'Suivi'], ['acc', 'Accès']] as const).map(([id, label]) => (
              <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: tab === id }} onPress={() => setTab(id)} style={[styles.quickTab, tab === id && styles.quickTabActive]}>
                <Text style={[styles.quickTabText, tab === id && styles.quickTabTextActive]}>{label}</Text>
              </Pressable>
            ))}
          </View>
          {tab === 'ess' ? (
            <View style={styles.quickSituation}>
              <Text style={styles.quickSituationTitle}>Ma situation</Text>
              <View style={styles.quickSituationRow}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.quickSmallLabel}>Dernière exécution</Text>
                  <Text numberOfLines={1} style={styles.quickSituationValue}>{lastDone ? formatHumanDate(lastDone.date) : 'Aucune pour le moment'}</Text>
                </View>
                {lastDone ? <Text style={[styles.quickSituationChip, { color: lastDone.reportStatus === 'sent' ? dayColors.green : dayColors.gold }]}>{lastDone.reportStatus === 'sent' ? 'Envoyé' : 'À envoyer'}</Text> : null}
              </View>
              <View style={styles.quickSituationRow}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.quickSmallLabel}>{nextSession?.label ?? deadlineLabel}</Text>
                  <Text numberOfLines={1} style={styles.quickSituationValue}>{deadline}</Text>
                </View>
              </View>
              {isListCalc && onSpecific ? (
                <Pressable accessibilityRole="button" onPress={onSpecific} style={styles.quickSituationRow}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.quickSituationValue}>Paramètres de cette Ling</Text>
                    <Text numberOfLines={1} style={styles.quickSmallLabel}>Budget, devise, organisation</Text>
                  </View>
                  <Text style={[styles.quickSituationChip, { color: dayColors.textMuted ?? dayColors.gold }]}>Ouvrir ›</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
          {tab === 'suivi' ? (
            <View style={{ gap: 8 }}>
              <View style={styles.quickSituation}>
                <Text style={styles.quickSituationTitle}>Progression</Text>
                <View style={styles.quickSituationRow}><Text style={[styles.quickSmallLabel, { flex: 1 }]}>Réalisé / attendu</Text><Text style={styles.quickSituationValue}>{fmtN(prog.done)} / {fmtN(prog.expected)}</Text></View>
                <View style={styles.quickSituationRow}><Text style={[styles.quickSmallLabel, { flex: 1 }]}>Écart</Text><Text style={[styles.quickSituationValue, { color: prog.gap < 0 ? dayColors.red : dayColors.green }]}>{prog.gap >= 0 ? '+' : '−'}{fmtN(Math.abs(prog.gap))}</Text></View>
              </View>
              <View style={styles.quickSituation}>
                <Text style={styles.quickSituationTitle}>Évolution · 12 derniers jours</Text>
                <View style={styles.quickBars}>
                  {miniBars.map((v, i) => <View key={i} style={[styles.quickBar, { height: Math.max(4, (v / miniMax) * 40), backgroundColor: i === miniBars.length - 1 ? dayColors.gold : dayColors.surfaceSecondary }]} />)}
                </View>
              </View>
              <View style={styles.quickGridButtons}>
                {([
                  { page: 'history' as const, icon: 'time-outline' as const, label: 'Historique', hint: `${doneCount} exécution${doneCount > 1 ? 's' : ''}` },
                  { page: 'calendar' as const, icon: 'calendar-outline' as const, label: 'Calendrier', hint: deadlineContext ?? 'Occurrences' },
                  { page: 'reports' as const, icon: 'document-text-outline' as const, label: 'Rapports', hint: `${toSendCount} à envoyer` },
                  { page: 'settings' as const, icon: 'options-outline' as const, label: 'Paramétrage', hint: 'Règles et exceptions' },
                ]).map((row) => (
                  <Pressable key={row.page} accessibilityRole="button" onPress={() => onPage(row.page)} style={styles.quickGridButton}>
                    <Ionicons name={row.icon} size={19} color={dayColors.gold} />
                    <Text style={styles.quickGridLabel}>{row.label}</Text>
                    <Text numberOfLines={1} style={styles.quickSmallLabel}>{row.hint}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}
          {tab === 'acc' ? (
            <View style={{ gap: 8 }}>
              <View style={styles.quickSituation}>
                <Text style={styles.quickSituationTitle}>Membres</Text>
                <View style={styles.quickSituationRow}>
                  <Ionicons name="people-outline" size={18} color={dayColors.gold} />
                  <Text style={[styles.quickSituationValue, { flex: 1 }]}>{sharedEmails.length ? `${1 + sharedEmails.length} personnes` : 'Vous uniquement'}</Text>
                  <Text style={styles.quickSmallLabel}>{isOwner ? 'Propriétaire' : 'Partagé'}</Text>
                </View>
                {sharedEmails.slice(0, 3).map((email) => <Text key={email} numberOfLines={1} style={styles.quickAccessEmail}>{email}</Text>)}
                {sharedEmails.length > 3 ? <Text style={styles.quickAccessEmail}>+ {sharedEmails.length - 3} autres</Text> : null}
              </View>
              <View style={styles.quickGridButtons}>
                <Pressable accessibilityRole="button" onPress={onShare} style={styles.quickGridButton}>
                  <Ionicons name="share-outline" size={19} color={dayColors.gold} />
                  <Text style={styles.quickGridLabel}>Partager la fiche</Text>
                  <Text numberOfLines={1} style={styles.quickSmallLabel}>Lien ou message</Text>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={() => setInviteOpen(true)} style={styles.quickGridButton}>
                  <Ionicons name="mail-outline" size={19} color={dayColors.gold} />
                  <Text style={styles.quickGridLabel}>Inviter</Text>
                  <Text numberOfLines={1} style={styles.quickSmallLabel}>Participer ou suivre</Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          <View style={styles.quickActionsStack}>
            <Pressable accessibilityRole="button" onPress={onExecute} style={styles.quickExecute}><Ionicons name="play" size={16} color={activePalette.primaryText}/><Text style={styles.quickExecuteText}>Exécuter</Text></Pressable>
            <View style={styles.quickActions}>
              <Pressable accessibilityRole="button" onPress={onDashboard} style={styles.quickDashboard}><Ionicons name="bar-chart-outline" size={16} color={dayColors.text} /><Text style={styles.quickDashboardText}>Tableau de bord</Text></Pressable>
              <Pressable accessibilityRole="button" onPress={() => setSub('plus')} style={styles.quickDashboard}><Ionicons name="ellipsis-horizontal" size={16} color={dayColors.text} /><Text style={styles.quickDashboardText}>Autres actions</Text></Pressable>
            </View>
          </View>

          <Modal visible={sub === 'plus'} transparent animationType="slide" onRequestClose={() => setSub(null)}>
            <View style={styles.sheetOverlay}>
              <Pressable style={styles.backdrop} onPress={() => setSub(null)} />
              <View style={[styles.quickSheet, { paddingBottom: 20 }]}>
                <View style={styles.handle} />
                <Pressable accessibilityRole="button" accessibilityLabel="Retour à la fiche" onPress={() => setSub(null)} style={styles.quickBack}>
                  <Ionicons name="chevron-back" size={16} color={dayColors.text} />
                  <Text style={styles.quickBackText}>Retour à la fiche</Text>
                </Pressable>
                <Text style={[styles.quickTitle, { marginVertical: 8 }]}>Autres actions</Text>
                <View style={styles.quickGridButtons}>
                  {[
                    ...(task.trackingType === 'program' ? [{ icon: 'play-circle-outline' as const, label: 'Séances et bilan', hint: '', onPress: onProgram }] : task.trackingType === 'combination' ? [{ icon: 'git-branch-outline' as const, label: 'Sous-Ling', hint: 'Relations', onPress: onCombination }] : [{ icon: 'repeat-outline' as const, label: 'Programme et éditions', hint: '', onPress: onProgram }]),
                    { icon: 'analytics-outline' as const, label: 'Dernier bilan', hint: latestExecution ? '' : 'Aucune exécution', onPress: onAnalysis, disabled: !latestExecution },
                    { icon: 'flag-outline' as const, label: 'Bilan de fin', hint: '', onPress: onFinalReport },
                    { icon: 'copy-outline' as const, label: 'Dupliquer', hint: '', onPress: onDuplicate },
                    { icon: 'folder-outline' as const, label: 'Dossier', hint: folder ? folder.name : 'Aucun', onPress: onFolder, disabled: !folder },
                    ...(onDetach ? [{ icon: 'unlink-outline' as const, label: 'Détacher', hint: 'Ling mère', onPress: onDetach, danger: true }] : []),
                  ].map((m) => (
                    <Pressable key={m.label} accessibilityRole="button" disabled={'disabled' in m ? m.disabled : false} onPress={m.onPress} style={[styles.quickGridButton, 'disabled' in m && m.disabled ? { opacity: 0.45 } : null]}>
                      <Ionicons name={m.icon} size={19} color={'danger' in m && m.danger ? dayColors.red : dayColors.gold} />
                      <Text style={styles.quickGridLabel}>{m.label}</Text>
                      {m.hint ? <Text numberOfLines={1} style={styles.quickSmallLabel}>{m.hint}</Text> : null}
                    </Pressable>
                  ))}
                </View>
              </View>
            </View>
          </Modal>

          <Modal visible={inviteOpen} transparent animationType="slide" onRequestClose={() => setInviteOpen(false)}>
            <View style={styles.sheetOverlay}>
              <Pressable style={styles.backdrop} onPress={() => setInviteOpen(false)} />
              <View style={styles.inviteSheet}>
                <Text style={styles.quickTitle}>Inviter à cette Ling</Text>
                <Text style={styles.sheetHint}>La personne pourra consulter cette Ling avec l’accès choisi.</Text>
                <View style={styles.inviteActions}>
                  {(['participate', 'follow'] as ShareRight[]).map((right) => (
                    <Pressable key={right} onPress={() => { setShareRight(right); setShareUrl(''); }} style={[styles.inviteCancel, shareRight === right && { borderColor: dayColors.gold }]}>
                      <Text style={styles.inviteCancelText}>{right === 'participate' ? 'Participer' : 'Suivre seulement'}</Text>
                    </Pressable>
                  ))}
                </View>
                <Pressable
                  disabled={shareBusy}
                  onPress={async () => {
                    setShareBusy(true);
                    try {
                      const { url } = await createLingShareLink(task, shareRight);
                      setShareUrl(url);
                    } catch (error) {
                      Alert.alert('Lien impossible', error instanceof Error ? error.message : 'Réessayez.');
                    } finally {
                      setShareBusy(false);
                    }
                  }}
                  style={[styles.inviteConfirm, { flex: 0, marginTop: 6, opacity: shareBusy ? 0.5 : 1 }]}
                >
                  <Text style={styles.inviteConfirmText}>Créer un lien d’invitation</Text>
                </Pressable>
                {shareUrl ? <Text selectable style={styles.sheetHint}>{shareUrl}</Text> : null}
                <Text style={styles.sheetHint}>Ou invitez par adresse e-mail :</Text>
                <TextInput
                  value={inviteEmail}
                  onChangeText={setInviteEmail}
                  placeholder="adresse@exemple.com"
                  placeholderTextColor={dayColors.textMuted}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  style={styles.inviteInput}
                />
                <View style={styles.inviteActions}>
                  <Pressable onPress={() => setInviteOpen(false)} style={styles.inviteCancel}><Text style={styles.inviteCancelText}>Annuler</Text></Pressable>
                  <Pressable
                    onPress={async () => {
                      if (inviting) return;
                      setInviting(true);
                      try {
                        await inviteTaskMember(task.id, inviteEmail);
                        setLocalInvites((current) => [...current, inviteEmail.trim().toLowerCase()]);
                        setInviteOpen(false);
                        setInviteEmail('');
                        Alert.alert('Invitation enregistrée', 'La personne apparaît maintenant dans les membres.');
                      } catch (error) {
                        Alert.alert('Invitation impossible', error instanceof Error ? error.message : 'Réessayez.');
                      } finally {
                        setInviting(false);
                      }
                    }}
                    disabled={inviting || !inviteEmail.trim()}
                    style={[styles.inviteConfirm, (inviting || !inviteEmail.trim()) && { opacity: 0.5 }]}
                  >
                    {inviting ? <ActivityIndicator color={dayColors.background} /> : <Text style={styles.inviteConfirmText}>Inviter</Text>}
                  </Pressable>
                </View>
              </View>
            </View>
          </Modal>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  inviteSheet: { backgroundColor: dayColors.card, borderTopLeftRadius: 20, borderTopRightRadius: 20, gap: 6, padding: 16, paddingBottom: 24 },

  inviteInput: { backgroundColor: dayColors.surfaceSecondary, borderColor: dayColors.border, borderRadius: 9, borderWidth: 1, color: dayColors.text, fontSize: 20, height: 60, paddingHorizontal: 10, fontWeight: '700', },
  inviteActions: { flexDirection: 'row', gap: 7, marginTop: 4 },
  inviteCancel: { alignItems: 'center', borderColor: dayColors.border, borderRadius: 9, borderWidth: 1, flex: 1, height: 40, justifyContent: 'center' },
  inviteCancelText: { color: dayColors.textSecondary, fontSize: 12, fontWeight: '700' },
  inviteConfirm: { alignItems: 'center', backgroundColor: dayColors.gold, borderRadius: 9, flex: 1, height: 40, justifyContent: 'center' },
  inviteConfirmText: { color: dayColors.background, fontSize: 12, fontWeight: '900' },

  quickAccessEmail: { color: dayColors.textMuted, fontSize: 12, marginBottom: 3, marginLeft: 26 },

  comboKids: { borderLeftColor: dayColors.gold, borderLeftWidth: 3, flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginLeft: 18, paddingLeft: 10 },
  comboKid: { backgroundColor: activePalette.surfaceSecondary, borderColor: dayColors.border, borderRadius: 99, borderWidth: 1, justifyContent: 'center', maxWidth: 180, minHeight: 36, paddingHorizontal: 12 },
  comboKidText: { color: dayColors.text, fontSize: 12.5, fontWeight: '700' },
  comboHidden: { alignSelf: 'center', color: dayColors.textMuted, fontSize: 12 },
  quickTabs: { backgroundColor: dayColors.surfaceSecondary, borderRadius: 14, flexDirection: 'row', gap: 4, marginTop: 8, padding: 4 },
  quickTab: { alignItems: 'center', borderRadius: 11, flex: 1, justifyContent: 'center', minHeight: 40 },
  quickTabActive: { backgroundColor: dayColors.card, borderColor: dayColors.border, borderWidth: 1 },
  quickTabText: { color: dayColors.textMuted, fontSize: 13.5, fontWeight: '800' },
  quickTabTextActive: { color: dayColors.gold },
  quickAccessValue: { color: dayColors.textSecondary, fontSize: 12, marginLeft: 'auto' },

  programCreate: { alignItems: 'center', backgroundColor: dayColors.surface, borderColor: dayColors.border, borderRadius: 12, borderWidth: 1, flexDirection: 'row', gap: 8, marginBottom: 4, padding: 10 },

  rowProgressTrack: { backgroundColor: dayColors.surfaceSecondary, borderRadius: 99, height: 3, marginTop: 5, overflow: 'hidden' },
  rowProgressFill: { backgroundColor: dayColors.gold, borderRadius: 99, height: 3 },
  rowResult: { color: dayColors.textMuted, fontSize: 12, marginTop: 3 },
  rowPercent: { color: dayColors.gold, fontSize: 12, fontWeight: '900' },

  libraryTile: { flex: 1, minHeight: 98, minWidth: 0, borderRadius: 14, borderWidth: 1, borderColor: dayColors.border, backgroundColor: dayColors.surface, padding: 12, gap: 5 },
  libraryStatus: { fontSize: 14, fontWeight: '700' },
  folderStrip: { gap: 7, paddingBottom: 2 },
  folderCard: { backgroundColor: dayColors.surface, borderColor: dayColors.border, borderRadius: 12, borderWidth: 1, padding: 10, flex: 1, minHeight: 90, gap: 4 },
  folderIcon: { alignItems: 'center', backgroundColor: 'rgba(241,199,119,0.15)', borderRadius: 9, height: 34, justifyContent: 'center', width: 34 },
  folderName: { color: dayColors.text, fontSize: 12, fontWeight: '900', marginTop: 7 },
  folderMeta: { color: dayColors.textMuted, fontSize: 12, marginTop: 2 },
  folderTrack: { backgroundColor: dayColors.surfaceSecondary, borderRadius: 99, height: 4, marginTop: 7, overflow: 'hidden' },
  folderFill: { backgroundColor: dayColors.gold, borderRadius: 99, height: 4 },
  folderPercent: { color: dayColors.gold, fontSize: 12, fontWeight: '800', marginTop: 4 },
  folderEmpty: { alignItems: 'center', backgroundColor: dayColors.surface, borderColor: dayColors.border, borderRadius: 12, borderWidth: 1, flexDirection: 'row', gap: 8, padding: 11 },
  folderEmptyTitle: { color: dayColors.text, fontSize: 12, fontWeight: '900' },
  folderEmptyText: { color: dayColors.textMuted, fontSize: 12, marginTop: 2 },
  folderInput: { backgroundColor: dayColors.surfaceSecondary, borderColor: dayColors.border, borderRadius: 9, borderWidth: 1, color: dayColors.text, fontSize: 20, height: 60, marginTop: 6, paddingHorizontal: 10, fontWeight: '700', },
  folderCreateButton: { alignItems: 'center', backgroundColor: dayColors.gold, borderRadius: 9, height: 44, justifyContent: 'center', marginTop: 4 },
  folderCreateText: { color: dayColors.background, fontSize: 12, fontWeight: '900' },
  sheetHint: { color: dayColors.textMuted, fontSize: 12, lineHeight: 16, marginBottom: 2 },

  root: { backgroundColor: dayColors.background, flex: 1 },
  center: { alignItems: 'center', backgroundColor: dayColors.background, flex: 1, justifyContent: 'center' },
  header: { alignItems: 'center', flexDirection: 'row', gap: 9, paddingBottom: 8, paddingHorizontal: 16 },
  headerIcon: { alignItems: 'center', backgroundColor: 'rgba(244,197,66,0.14)', borderColor: 'rgba(244,197,66,0.35)', borderRadius: 14, borderWidth: 1, height: 48, justifyContent: 'center', width: 48 },
  headerTitle: { color: dayColors.text, fontSize: 22, fontWeight: '800' },
  headerButton: { alignItems: 'center', backgroundColor: dayColors.card, borderColor: dayColors.border, borderRadius: 12, borderWidth: 1, height: 42, justifyContent: 'center', width: 42 },
  addButton: { alignItems: 'center', backgroundColor: dayColors.gold, borderRadius: 12, height: 42, justifyContent: 'center', width: 42 },
  searchRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 6 },
  searchBox: { alignItems: 'center', backgroundColor: dayColors.card, borderColor: dayColors.border, borderRadius: 12, borderWidth: 1, flex: 1, flexDirection: 'row', gap: 7, height: 44, paddingHorizontal: 11 },
  searchInput: { color: dayColors.text, flex: 1, fontSize: 20, paddingVertical: 0, fontWeight: '700', minHeight: 60, },
  filterButton: { alignItems: 'center', backgroundColor: dayColors.card, borderColor: dayColors.border, borderRadius: 12, borderWidth: 1, height: 44, justifyContent: 'center', width: 44 },
  content: { gap: 10, paddingHorizontal: 16, paddingTop: 12 },
  sectionHeader: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  sectionTitleRow: { alignItems: 'center', flexDirection: 'row', gap: 6 },
  sectionTitle: { color: dayColors.text, fontSize: 19, fontWeight: '900' },
  sectionCount: { color: dayColors.textMuted, fontSize: 12 },
  sectionLink: { color: dayColors.gold, fontSize: 12.5, fontWeight: '700' },
  categoryPage: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  categoryCard: { borderRadius: 16, borderWidth: 1, gap: 6, minHeight: 86, padding: 10, flex: 1 },
  categoryIcon: { alignItems: 'center', borderRadius: 999, height: 42, justifyContent: 'center', width: 42 },
  categoryTitle: { color: dayColors.text, fontSize: 12, fontWeight: '800', lineHeight: 14 },
  categoryCount: { color: dayColors.textMuted, fontSize: 12.5, marginTop: 2 },
  dots: { alignItems: 'center', flexDirection: 'row', gap: 4, justifyContent: 'center', paddingVertical: 2 },
  dot: { backgroundColor: activePalette.surfaceSecondary, borderRadius: 99, height: 4, width: 4 },
  dotActive: { backgroundColor: dayColors.gold, width: 12 },
  statusRow: { flexDirection: 'row', gap: 6, paddingVertical: 2 },
  statusChip: { borderColor: dayColors.border, borderRadius: 99, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 6 },
  statusChipActive: { backgroundColor: dayColors.gold, borderColor: dayColors.gold },
  statusText: { color: dayColors.textMuted, fontSize: 12.5, fontWeight: '700' },
  statusTextActive: { color: activePalette.primaryText, fontWeight: '900' },
  row: { alignItems: 'center', backgroundColor: dayColors.card, borderColor: dayColors.border, borderRadius: 13, borderWidth: 1, flexDirection: 'row', gap: 8, minHeight: 68, paddingHorizontal: 9 },
  rowIcon: { alignItems: 'center', borderRadius: 999, height: 38, justifyContent: 'center', width: 38 },
  rowTitle: { color: dayColors.text, fontSize: 12.5, fontWeight: '700' },
  rowMeta: { color: dayColors.textMuted, fontSize: 12.5, marginTop: 2 },
  rowStatus: { alignItems: 'center', borderRadius: 99, borderWidth: 1, paddingHorizontal: 7, paddingVertical: 4 },
  rowStatusText: { fontSize: 12, fontWeight: '800' },
  empty: { alignItems: 'center', backgroundColor: dayColors.card, borderColor: dayColors.border, borderRadius: 14, borderWidth: 1, gap: 6, padding: 22 },
  emptyTitle: { color: dayColors.text, fontSize: 14, fontWeight: '800' },
  emptyText: { color: dayColors.textMuted, fontSize: 12.5, textAlign: 'center' },
  sheetOverlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.64)' },
  sheet: { backgroundColor: dayColors.card, borderColor: dayColors.border, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, gap: 7, padding: 16, paddingTop: 10 },
  handle: { alignSelf: 'center', backgroundColor: dayColors.textMuted, borderRadius: 99, height: 4, marginBottom: 7, width: 38 },
  sheetTitle: { color: dayColors.text, fontSize: 20, fontWeight: '900' },
  sheetLabel: { color: dayColors.textMuted, fontSize: 12.5, fontWeight: '700', marginTop: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderColor: dayColors.border, borderRadius: 99, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 6 },
  chipActive: { backgroundColor: dayColors.gold, borderColor: dayColors.gold },
  chipText: { color: dayColors.textMuted, fontSize: 12.5, fontWeight: '700' },
  chipTextActive: { color: activePalette.primaryText, fontWeight: '900' },
  resetButton: { alignItems: 'center', borderColor: dayColors.border, borderRadius: 10, borderWidth: 1, height: 42, justifyContent: 'center', marginTop: 7 },
  resetText: { color: dayColors.text, fontSize: 12, fontWeight: '700' },
  sheetClose: { alignItems: 'center', backgroundColor: dayColors.gold, borderRadius: 10, height: 44, justifyContent: 'center', marginTop: 5 },
  sheetCloseText: { color: activePalette.primaryText, fontSize: 12.5, fontWeight: '900' },
  sheetAction: { alignItems: 'center', borderBottomColor: dayColors.border, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', gap: 9, minHeight: 48 },
  sheetActionText: { color: dayColors.text, flex: 1, fontSize: 12, fontWeight: '700' },
  calendarRow: { alignItems: 'center', borderBottomColor: dayColors.border, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', gap: 8, minHeight: 46, paddingHorizontal: 2 },
  calendarDate: { color: dayColors.gold, fontSize: 12.5, fontWeight: '800', width: 82 },
  calendarTitle: { color: dayColors.text, flex: 1, fontSize: 12.5, fontWeight: '600' },
  calendarCount: { color: dayColors.textMuted, fontSize: 12.5 },
  categoryIconSmall: { alignItems: 'center', borderRadius: 999, height: 30, justifyContent: 'center', width: 30 },
  quickSheet: { backgroundColor: dayColors.card, borderColor: dayColors.border, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, gap: 10, padding: 16, paddingTop: 10 },
  quickClose: { alignItems: 'center', backgroundColor: activePalette.surfaceSecondary, borderRadius: 999, height: 32, justifyContent: 'center', position: 'absolute', right: 14, top: 14, width: 32 },
  quickIdentity: { alignItems: 'center', flexDirection: 'row', gap: 10, paddingTop: 8 },
  quickIcon: { alignItems: 'center', borderRadius: 16, height: 58, justifyContent: 'center', width: 58 },
  quickTitle: { color: dayColors.text, fontSize: 18, fontWeight: '900', lineHeight: 22 },
  quickMeta: { color: dayColors.textMuted, fontSize: 12, marginTop: 2 },
  quickProgressCard: { alignItems: 'center', backgroundColor: activePalette.surfaceSecondary, borderColor: dayColors.border, borderRadius: 16, borderWidth: 1, flexDirection: 'row', gap: 12, padding: 11 },
  quickPercent: { color: dayColors.text, fontSize: 23, fontWeight: '900', position: 'absolute' },
  quickTotal: { color: dayColors.text, fontSize: 22, fontWeight: '900' },
  quickTotalLabel: { color: dayColors.textMuted, fontSize: 12, marginTop: 1 },
  quickTrack: { backgroundColor: activePalette.surfaceSecondary, borderRadius: 99, height: 8, marginTop: 9, overflow: 'hidden' },
  quickFill: { backgroundColor: dayColors.gold, borderRadius: 99, height: '100%' },
  quickGrid: { flexDirection: 'row', gap: 8 },
  quickSmallCard: { backgroundColor: activePalette.surfaceSecondary, borderColor: dayColors.border, borderRadius: 13, borderWidth: 1, flex: 1, gap: 2, padding: 10 },
  quickSmallLabel: { color: dayColors.textMuted, fontSize: 12.5 },
  quickSmallValue: { color: dayColors.text, fontSize: 13, fontWeight: '900' },
  quickSmallMeta: { color: dayColors.textMuted, fontSize: 12 },
  quickLinks: { borderColor: dayColors.border, borderRadius: 10, borderWidth: 1, marginTop: 7, overflow: 'hidden' },
  quickLinkRow: { alignItems: 'center', borderTopColor: dayColors.borderLight, borderTopWidth: 1, flexDirection: 'row', gap: 7, paddingHorizontal: 10, paddingVertical: 9 },
  quickLinkText: { color: dayColors.text, flex: 1, fontSize: 12, fontWeight: '700' },
  quickActions: { flexDirection: 'row', gap: 7 },
  quickActionsStack: { gap: 7, marginTop: 8 },
  quickSituation: { backgroundColor: activePalette.surfaceSecondary, borderColor: dayColors.border, borderRadius: 14, borderWidth: 1, gap: 4, marginTop: 8, padding: 11 },
  quickSituationTitle: { color: dayColors.text, fontSize: 14, fontWeight: '800' },
  quickSituationRow: { alignItems: 'center', flexDirection: 'row', gap: 8, minHeight: 40 },
  quickSituationValue: { color: dayColors.text, fontSize: 14, fontWeight: '800' },
  quickSituationChip: { fontSize: 12, fontWeight: '800' },
  quickBars: { alignItems: 'flex-end', flexDirection: 'row', gap: 5, height: 44 },
  quickBar: { borderRadius: 4, flex: 1 },
  quickGridButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  quickGridButton: { backgroundColor: activePalette.surfaceSecondary, borderColor: dayColors.border, borderRadius: 16, borderWidth: 1, flexBasis: '48%', flexGrow: 1, gap: 3, minHeight: 78, padding: 12 },
  quickGridLabel: { color: dayColors.text, fontSize: 14, fontWeight: '800' },
  quickBack: { alignItems: 'center', alignSelf: 'flex-start', borderColor: dayColors.border, borderRadius: 99, borderWidth: 1, flexDirection: 'row', gap: 4, minHeight: 40, paddingHorizontal: 12 },
  quickBackText: { color: dayColors.text, fontSize: 13.5, fontWeight: '700' },
  quickExecute: { alignItems: 'center', backgroundColor: dayColors.gold, borderRadius: 14, flexDirection: 'row', gap: 6, height: 52, justifyContent: 'center' },
  quickExecuteText: { color: activePalette.primaryText, fontSize: 16, fontWeight: '900' },
  quickDashboard: { alignItems: 'center', borderColor: dayColors.border, borderRadius: 11, borderWidth: 1, flex: 1, flexDirection: 'row', gap: 5, height: 48, justifyContent: 'center' },
  quickDashboardText: { color: dayColors.text, fontSize: 12.5, fontWeight: '700' },
  quickMore: { alignItems: 'center', borderColor: dayColors.border, borderRadius: 11, borderWidth: 1, height: 48, justifyContent: 'center', width: 44 },
  planPilotBanner: { alignItems: 'center', backgroundColor: dayColors.gold, borderRadius: 12, flexDirection: 'row', gap: 8, marginTop: 8, paddingHorizontal: 12, paddingVertical: 9 },
  planPilotTitle: { color: dayColors.background, fontSize: 12, fontWeight: '900' },
  planPilotHint: { color: 'rgba(3,17,31,0.72)', fontSize: 12, marginTop: 1 },

});
