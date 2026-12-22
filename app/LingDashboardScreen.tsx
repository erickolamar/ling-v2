import { Ionicons } from '@expo/vector-icons';
import { formatCashierAmount } from '@/utils/cashier';
import { isTaskPlannedOnDate, plannedExecutionTimesOnDate } from '@/utils/dailyProgress';
import { currentPoint, doneTimesOn, entryToleranceOf, openMinOf, pointStates } from '@/utils/programmedEntry';
import { remembered } from '@/utils/lingMemory';
import { DateInput } from '@/components/kit/DateTimeInput';
import { SimpleGate } from '@/components/day/SimpleDashboards';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { NumberOriginSheet, type NumberOrigin } from '@/components/NumberOriginSheet';
import { DateSheet } from '@/components/DateSheet';
import { ClosedDashboardPage } from '@/components/closure/ClosedDashboardPage';
import { ExecutionFocusDashboard } from '@/components/reports/ExecutionFocusDashboard';
import { hasClosureReport, isLingClosed } from '@/utils/lingOutcome';
import { StandardDashboardPage } from '@/components/standard/StandardDashboardPage';
import { StandardHistory } from '@/components/standard/StandardHistory';
import { StandardReports } from '@/components/standard/StandardReports';
import { isIncompleteList } from '@/utils/lingClosure';
import { unitOfTask } from '@/utils/appreciation';
import { rhythmScale } from '@/utils/dayScore';
import { isDown, isInterval, isQuantity, withUnit } from '@/utils/quantityFacts';
import { DaysValidatedCard, MonthSummary, useLingDays, useLingLevel } from '@/components/day/DaysValidated';
import { StatusCurve } from '@/components/day/StatusCurve';
import { followLevelOf } from '@/utils/followLevel';
import { useDaySettings } from '@/components/day/useDaySettings';
import { hasDayScore } from '@/utils/dayValidation';
import { ObjectiveSheet } from '@/components/ObjectiveSheet';
import { ActivityIndicator, Alert, Modal, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { AlivePressable as Pressable, AliveValue } from '@/components/kit/Alive';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CoachCard } from '@/components/kit/CoachCard';
import { Enter } from '@/components/kit/Enter';
import { OptionLink, OptionsSheet } from '@/components/kit/OptionsSheet';
import { Pill } from '@/components/kit/Pill';
import { Press } from '@/components/kit/Press';
import { Ring } from '@/components/kit/Ring';
import { ScreenBar } from '@/components/kit/ScreenBar';
import { cardLook, shape } from '@/components/kit/elevation';
import { subscribeCombinations } from '@/services/combinationsService';
import { combinationsOf } from '@/utils/combinationModel';
import { subscribeExecutionsForTask, subscribeTaskById, updateTaskFields, updateTaskScheduleRules } from '@/services/tasksService';
import { activePalette as p } from '@/utils/activePalette';
import { addDays, formatHumanDate, todayKey } from '@/utils/date';
import { executionRoute } from '@/utils/executionNavigation';
import { actionLabel, LING_PAGES, settingsRoute, usesStandardPath, type LingPage } from '@/utils/lingActions';
import { ficheReporting } from '@/utils/lingFiche';
import { reportPillOf } from '@/utils/followReport';
import {
  addRule, describeRule, findOverlaps, moveRule, resolveDay, validateRule,
  type RuleLogEntry, type ScheduleRule,
} from '@/utils/scheduleRules';
import { HourDashboardBlock } from '@/components/reports/HourBlocks';
import { hourStatus, hourTrackedOn, hourTrackingOf, delayMinutes, firstOfDay, hourLabel } from '@/utils/hourTracking';
import { getCashierExecutionTotal } from '@/utils/cashier';
import { appearanceWithColor, LING_COLORS, lingAccent } from '@/utils/lingAccent';
import { computePace, minutesLabel, splitCatchUp } from '@/utils/rhythmPace';
import { RHYTHM_CHOICES } from '@/components/intelligence/EngagementProgram';
import { LingInviteSheet } from '@/components/LingInviteSheet';
import { LingGroupPanel } from '@/components/LingGroupPanel';
import { subscribeQuotesForTask } from '@/services/quotesService';
import { listDeltas } from '@/utils/listDeltas';
import { reportingWindow } from '@/utils/reportChanges';
import { QUOTE_STATUS_LABEL, type Quote } from '@/utils/quote';
import { subscribeGroups } from '@/services/groupsService';
import { useWindowDimensions } from 'react-native';
import { chronoStats, fmtMin, fmtSignedMin } from '@/utils/chronoStats';
import { getElapsedRhythmTarget, getExecutionEffectiveValue, getRhythmDailyTarget, getTrackingTypeLabel, type Combination, type Execution, type Task } from '@/utils/types';

const fmt = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',');
const hhmm = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '');
const DAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const DAY_IDX = [1, 2, 3, 4, 5, 6, 0]; // L→lundi=1 … D→dimanche=0
const isDone = (e: Execution) => e.status !== 'pending';

function unitOf(task: Task) {
  return unitOfTask(task);
}
function valueOf(task: Task, e: Execution) {
  const v = getExecutionEffectiveValue(e);
  return task.trackingType === 'chronometer' ? (e.durationSeconds ?? v) / 60 : v;
}

function LingDashboardScreenOriginal() {
  const { taskId, page: pageParam } = useLocalSearchParams<{ taskId: string; page?: LingPage }>();
  const router = useRouter();
  const [task, setTask] = useState<Task | undefined>();
  const [rows, setRows] = useState<Execution[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [combos, setCombos] = useState<{ id: string; name: string; count: number }[]>([]);
  const page: LingPage = pageParam && LING_PAGES.some((x) => x.id === pageParam) ? pageParam : 'dashboard';

  useEffect(() => {
    if (!taskId) return;
    const a = subscribeTaskById(taskId, (t) => { setTask(t); setLoaded(true); }, () => setLoaded(true));
    const b = subscribeExecutionsForTask(taskId, setRows);
    const c = subscribeCombinations((all) => setCombos(combinationsOf(taskId, all).map((x) => ({ id: x.id, name: x.name, count: x.memberIds.length }))), () => undefined);
    return () => { a(); b(); c(); };
  }, [taskId]);

  if (!loaded) return <View style={[styles.root, styles.center]}><ActivityIndicator color={p.primary} /></View>;
  if (!task) return <View style={[styles.root, styles.center]}><Text style={styles.muted}>Ling introuvable.</Text></View>;
  return <LingDashboardView task={task} rows={rows} initialPage={page} combos={combos} onBack={() => router.back()} />;
}

/** Vue complète des cinq pages d'une Ling (séparée de l'accès aux données, pour les aperçus). */
/** « Tout chemin mène à Rome » : toucher un chiffre du tableau de bord en montre la provenance. */
const OriginCtx = createContext<((o: NumberOrigin) => void) | null>(null);
const OriginRows = createContext(0);

export function LingDashboardView({ task, rows: rawRows, initialPage = 'dashboard', combos = [], onBack }: { task: Task; rows: Execution[]; initialPage?: LingPage; combos?: { id: string; name: string; count: number }[]; onBack: () => void }) {
  /* Calcul list : chaque exécution ne compte que ce qu'elle ajoute (jamais la liste entière recomptée). */
  const rows = useMemo(() => {
    if (task.trackingType !== 'list_calculated') return rawRows;
    const deltas = listDeltas(task, rawRows.filter((e) => e.status !== 'pending' || e.listIncomplete));
    return rawRows.map((e) => (deltas.has(e.id) ? { ...e, value: deltas.get(e.id)?.value ?? e.value } : e));
  }, [rawRows, task]);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [page, setPage] = useState<LingPage>(initialPage);
  const [menu, setMenu] = useState(false);
  const [rhythmMenu, setRhythmMenu] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [colorMenu, setColorMenu] = useState(false);
  // Groupe lié : seconde page du tableau de bord, atteinte par balayage vers la gauche.
  const { width: screenWidth } = useWindowDimensions();
  const [group, setGroup] = useState<{ id: string; membersCount: number } | null>(null);
  const [pager, setPager] = useState(0);
  const [origin, setOrigin] = useState<NumberOrigin | null>(null);
  const [objOpen, setObjOpen] = useState(false);
  useEffect(() => subscribeGroups((groups) => {
    const found = groups.find((item) => item.sharedTaskId === task.id || item.id === task.groupId);
    setGroup(found ? { id: found.id, membersCount: found.membersCount } : null);
  }), [task.id, task.groupId]);
  const current = LING_PAGES.find((x) => x.id === page)!;
  const closed = hasClosureReport(task) && isLingClosed(task);
  const standard = closed || usesStandardPath(task);
  const daySettings = useDaySettings();
  const { days: lingDays } = useLingDays(task, rows, daySettings);
  /* Prochaine heure à faire aujourd'hui : le bouton l'annonce et l'exécution s'ouvre dessus. */
  const nextTime = useMemo(() => {
    if (!standard || closed) return undefined;
    const today = todayKey();
    const times = plannedExecutionTimesOnDate(task, today);
    const point = times.length && isTaskPlannedOnDate(task, today) ? currentPoint(pointStates(times, doneTimesOn(rows, today), new Date(), { openMin: openMinOf(task), toleranceMin: entryToleranceOf(task) })) : undefined;
    return point?.time ?? lingDays[lingDays.length - 1]?.items.find((item) => item.status === 'todo' && item.time)?.time ?? undefined;
  }, [standard, closed, task, rows, lingDays]);
  /* Compteur : le bouton dit ce qu'il reste à faire aujourd'hui. */
  const todayDay = lingDays[lingDays.length - 1];
  const counts = (isQuantity(task) && !isDown(task)) || ['chronometer', 'chronocompta', 'counting_list', 'simple'].includes(task.trackingType) || (task.trackingType === 'pointage' && todayDay?.unit === 'points');
  const leftRaw = standard && !closed && counts && todayDay?.target ? Math.max(0, todayDay.target - todayDay.actual) : 0;
  const left = isQuantity(task) ? leftRaw : Math.ceil(leftRaw - 1e-6);
  const cta = closed ? 'Voir le rapport de clôture' : `${actionLabel(task)}${nextTime ? ` · ${nextTime}` : left > 0 ? ` · encore ${withUnit(left, unitOfTask(task))}` : ''}`;
  const execute = () => { if (closed) { router.push({ pathname: '/LingFinalReportScreen', params: { taskId: task.id } } as never); return; } const route = executionRoute(task, { openExecution: true, keyboard: true }); router.push({ ...route, params: { ...route.params, ...(nextTime ? { plannedTime: nextTime } : {}) } } as never); };
  return (
    <OriginCtx.Provider value={setOrigin}><OriginRows.Provider value={rows.length}>
    <View style={[styles.root, { paddingTop: Math.max(insets.top, 8) }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={{ paddingHorizontal: 14 }}>
        <ScreenBar title={task.title} subtitle={getTrackingTypeLabel(task.trackingType)} onBack={onBack}
          pill={task.trackingType === 'list_calculated' || standard ? undefined : current.short} onPill={() => setMenu(true)} onOptions={() => setMenu(true)} />
        {task.trackingType === 'list_calculated' || standard ? <PagesStrip page={page} onPage={setPage} /> : null}
      </View>
      {group && page === 'dashboard' ? (
        <View style={styles.pagerDots}>
          {['Ma Ling', 'Le groupe'].map((label, index) => (
            <Text key={label} style={[styles.pagerDot, pager === index && styles.pagerDotOn]}>{label}</Text>
          ))}
          <Text style={styles.pagerHint}>balayez →</Text>
        </View>
      ) : null}
      <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} scrollEnabled={!!group && page === 'dashboard'}
        onMomentumScrollEnd={(event) => setPager(Math.round(event.nativeEvent.contentOffset.x / Math.max(1, screenWidth)))}
        style={{ flex: 1 }}>
      <ScrollView style={{ width: screenWidth }} contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 110 }]} showsVerticalScrollIndicator={false}>
        {page === 'dashboard' && !standard ? <DaysValidatedCard task={task} rows={rows} onHistory={() => setPage('history')} /> : null}
        {page === 'dashboard' && closed ? <ClosedDashboardPage task={task} rows={rawRows} go={setPage}
          details={task.trackingType === 'execution' ? () => <ExecutionFocusDashboard task={task} executions={rows} canDeclare={false} onDeclare={() => undefined} onReport={(executionId) => router.push({ pathname: '/reportDetail', params: { taskId: task.id, executionId } } as never)} /> : undefined} /> : null}
        {page === 'dashboard' && standard && !closed ? <StandardDashboardPage task={task} rows={rows} onDetails={task.trackingType === 'valeur_simple' ? () => router.push({ pathname: '/ValeurSimpleScreen', params: { taskId: task.id, view: 'detail' } } as never) : task.trackingType === 'rechute' ? () => router.push({ pathname: '/RechuteScreen', params: { taskId: task.id } } as never) : task.trackingType === 'chronocompta' ? () => router.push({ pathname: '/TaskDetailParamScreen', params: { taskId: task.id, tab: 'graphs', view: 'detail' } } as never) : undefined}
          details={task.trackingType === 'execution' ? undefined : (close) => <DetailedDashboard task={task} rows={rows} combos={combos} go={(next) => { close(); setPage(next); }} />} onInvite={() => setInviteOpen(true)} onColor={() => setColorMenu(true)}
          onCombine={() => router.push({ pathname: '/CombinedExecutionScreen', params: { ids: task.id, add: '1' } } as never)} /> : null}
        {page === 'dashboard' && !standard ? <OwnDashboard task={task} rows={rows} go={setPage} combos={combos} /> : null}
        {page === 'history' ? (task.trackingType === 'list_calculated' ? <ListCalcHistoryPage task={task} rows={rows} /> : task.trackingType !== 'program' && !task.toolOnly ? <StandardHistory task={task} rows={rows} /> : <HistoryPage task={task} rows={rows} />) : null}
        {page === 'calendar' ? (task.trackingType === 'list_calculated' ? <ListCalcCalendarPage task={task} rows={rows} /> : <CalendarPage task={task} rows={rows} />) : null}
        {page === 'reports' ? (task.trackingType !== 'program' && !task.toolOnly ? <>{task.trackingType === 'list_calculated' ? <SinceReportCard task={task} rows={rows} cta /> : null}<StandardReports task={task} rows={rows} /></> : <ReportsPage task={task} rows={rows} />) : null}
        {page === 'settings' ? <SettingsPage task={task} /> : null}
      </ScrollView>
      {group && page === 'dashboard' ? (
        <View style={{ width: screenWidth }}><LingGroupPanel taskId={task.id} /></View>
      ) : null}
      </ScrollView>
      {page === 'dashboard' && pager === 0 ? (
        <View style={[styles.cta, { paddingBottom: insets.bottom + 12 }]}>
          <Press accessibilityRole="button" accessibilityLabel={`${cta} · ${task.title}`} onPress={execute} style={styles.ctaBtn}>
            <Ionicons name={closed ? 'ribbon-outline' : 'add'} size={20} color={p.primaryText} />
            <Text style={styles.ctaText}>{cta}</Text>
          </Press>
        </View>
      ) : null}
      <OptionsSheet visible={menu} onClose={() => setMenu(false)} title="Cette Ling">
        {/* La page affichée n'est pas reproposée : sa tuile laisse la place à « Inviter ». */}
        {LING_PAGES.filter((x) => x.id !== page).map((x) => (
          <OptionLink key={x.id} icon={x.icon} label={x.label} onPress={() => { setPage(x.id); setMenu(false); }} />
        ))}
        <OptionLink icon="person-add-outline" label="Inviter" hint="Lien ou e-mail" onPress={() => { setMenu(false); setInviteOpen(true); }} />
        {group ? (
          <OptionLink icon="people-outline" label="Vue groupe" hint={`${group.membersCount} participant${group.membersCount > 1 ? 's' : ''}`}
            onPress={() => { setMenu(false); router.push({ pathname: '/LingGroupScreen', params: { taskId: task.id } } as never); }} />
        ) : null}
        {closed ? <OptionLink icon="ribbon-outline" label="Rapport de clôture" onPress={() => { setMenu(false); execute(); }} /> : null}
        <OptionLink icon="link-outline" label="Combiner avec d’autres Ling" onPress={() => { setMenu(false); router.push({ pathname: '/CombinedExecutionScreen', params: { ids: task.id, add: '1' } } as never); }} />
        {combos.map((c) => <OptionLink key={c.id} icon="git-network-outline" label={c.name} hint={`Combinaison · ${c.count} Ling`} onPress={() => { setMenu(false); router.push({ pathname: '/CombinationWindowScreen', params: { combinationId: c.id } } as never); }} />)}
        {task.trackingType === 'valeur_simple' || task.trackingType === 'counter' || task.trackingType === 'chronometer' ? (
          <OptionLink icon="repeat-outline" label="Rattrapage" hint={task.rhythmCarry === undefined ? 'Rythme du suivi' : task.rhythmCarry ? 'Oui · cumul' : 'Non · jour par jour'} onPress={() => { setMenu(false); setRhythmMenu(true); }} />
        ) : null}
        <OptionLink icon="color-palette-outline" label="Couleur" hint={LING_COLORS.find((c) => c.hex === lingAccent(task))?.label ?? 'Automatique'} onPress={() => { setMenu(false); setColorMenu(true); }} />
        <OptionLink icon="create-outline" label="Modifier le paramétrage" onPress={() => { setMenu(false); router.push(settingsRoute(task) as never); }} />
      </OptionsSheet>
      <LingInviteSheet task={task} visible={inviteOpen} onClose={() => setInviteOpen(false)} />
      <OptionsSheet visible={colorMenu} onClose={() => setColorMenu(false)} title="Couleur de cette Ling">
        <Text style={styles.muted}>Elle remplace la couleur automatique sur la carte, Ma journée et ce tableau de bord.</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, paddingVertical: 12 }}>
          {[null, ...LING_COLORS.map((c) => c.hex)].map((hex) => {
            const on = (lingAccent(task) ?? null) === hex;
            return (
              <Press key={hex ?? 'auto'} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={hex ? `Couleur ${LING_COLORS.find((c) => c.hex === hex)?.label}` : 'Couleur automatique'}
                onPress={() => { setColorMenu(false); updateTaskFields(task.id, { appearance: appearanceWithColor(task, hex) }).catch((e) => Alert.alert('Enregistrement impossible', e instanceof Error ? e.message : 'Réessayez.')); }}
                style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: hex ?? p.surfaceSecondary, borderWidth: on ? 3 : 1.5, borderColor: on ? p.text : p.border, alignItems: 'center', justifyContent: 'center' }}>
                {hex ? (on ? <Ionicons name="checkmark" size={20} color="#fff" /> : null) : <Text style={{ color: p.text, fontWeight: '800', fontSize: 13 }}>Auto</Text>}
              </Press>
            );
          })}
        </View>
      </OptionsSheet>
      <OptionsSheet visible={rhythmMenu} onClose={() => setRhythmMenu(false)} title="Rattrapage">
        {RHYTHM_CHOICES.map((o) => (
          <OptionLink key={String(o.carry)} icon={task.rhythmCarry === o.carry ? 'radio-button-on' : 'radio-button-off'} label={o.title} hint={o.sub}
            onPress={() => { setRhythmMenu(false); updateTaskFields(task.id, { rhythmCarry: o.carry }).catch((e) => Alert.alert('Enregistrement impossible', e instanceof Error ? e.message : 'Réessayez.')); }} />
        ))}
      </OptionsSheet>
    <ObjectiveSheet task={task} rows={rows} visible={objOpen} onClose={() => setObjOpen(false)} />
    <NumberOriginSheet data={origin} onClose={() => setOrigin(null)} onObjective={task.targetValue > 0 ? () => setObjOpen(true) : undefined}
      onSettings={() => router.push(settingsRoute(task) as never)}
      onReports={() => setPage('history')} />
    </View>
    </OriginRows.Provider></OriginCtx.Provider>
  );
}

const accentStyle = (t: Task) => (lingAccent(t) ? { borderLeftColor: lingAccent(t), borderLeftWidth: 5 } : null);

/* ── Rythme selon le réglage « Rattrapage » : l'avance se cumule (oui) ou chaque jour est indépendant (non) ── */
function RhythmCard({ task, doneByDay, scale, unit, minutesUnit }: { task: Task; doneByDay: Map<string, number>; scale: number; unit: string; minutesUnit?: boolean }) {
  const [open, setOpen] = useState(false);
  const daySettings = useDaySettings();
  if (task.rhythmCarry === undefined) return null;
  // Suivi libre : « sans reproche en route », donc ni retard ni compteur de retards.
  if (followLevelOf(task, daySettings.defaultFollowLevel) === 'libre') return null;
  const carry = task.rhythmCarry;
  const now = new Date();
  const pace = computePace({ expectedAt: (d) => getElapsedRhythmTarget(task, d) * scale, doneByDay, startKey: task.startDate || todayKey(), now, carry });
  if (pace.state === 'none') return null;
  const u = unit ? ` ${unit}` : '';
  const show = (n: number) => (minutesUnit ? minutesLabel(n) : `${fmt(n)}${u}`);
  const behind = pace.state === 'behind';
  const line = behind
    ? `Faites ${show(-pace.gap)} maintenant pour revenir dans le rythme`
    : pace.minutesLeft != null
      ? `Il vous reste ${minutesLabel(pace.minutesLeft)} avant de passer en retard`
      : carry ? 'Vous êtes en avance sur le rythme' : 'Objectif du jour atteint';
  const split = behind ? splitCatchUp(-pace.gap, now) : null;
  const badge = behind ? `Retard de ${show(-pace.gap)}` : pace.state === 'ahead' ? `En avance · +${show(pace.gap)}` : 'Dans le rythme';
  return (
    <Enter index={1}><View style={styles.card} accessibilityLabel={`Mon rythme. ${badge}. ${line}`}>
      <Text style={styles.k}>{`MON RYTHME · ${carry ? 'AVEC CUMUL' : 'JOUR PAR JOUR'}`}</Text>
      <Text style={styles.big}>{show(pace.done)}<Text style={styles.bigSub}> / {show(pace.expected)}</Text></Text>
      <View style={{ flexDirection: 'row', marginTop: 6 }}><Pill label={badge} tone={behind ? 'warn' : 'ok'} /></View>
      <Text style={[styles.strong, { marginTop: 8 }]}>{line}</Text>
      {split ? <Text style={[styles.muted, { marginTop: 4 }]}>{`Ou ${split.count} séances de ${show(split.each)} · à ${split.times.join(', ')}`}</Text> : null}
      <Press accessibilityRole="button" accessibilityState={{ expanded: open }} disabled={pace.lateCount === 0} onPress={() => setOpen((v) => !v)} style={{ marginTop: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={styles.muted}>{pace.lateCount === 0 ? 'Jamais tombé en retard' : `${pace.lateCount} fois tombé en retard`}</Text>
        {pace.lateCount > 0 ? <Text style={styles.link}>{open ? 'Masquer' : 'Voir les dates'}</Text> : null}
      </Press>
      {open ? pace.lateDays.slice().reverse().slice(0, 12).map((k) => (
        <Text key={k} style={[styles.muted, { marginTop: 4 }]}>{`${formatHumanDate(k)}${k === todayKey() ? ' · en cours' : ''}`}</Text>
      )) : null}
    </View></Enter>
  );
}

/** Le tableau complet propre à chaque type. */
function OwnDashboard({ task, rows, combos, go }: { task: Task; rows: Execution[]; combos: { id: string; name: string; count: number }[]; go: (p: LingPage) => void }) {
  if (task.trackingType === 'chronometer') return <ChronoDashboardPage task={task} rows={rows} go={go} combos={combos} />;
  if (task.trackingType === 'pointage_calculation') return <PointageCalcDashboardPage task={task} rows={rows} />;
  if (task.trackingType === 'list_calculated') return <ListCalcDashboardPage task={task} rows={rows} go={go} />;
  if (task.trackingType === 'pointage' && (task.valueConfig.pointageItems ?? []).length > 0 && task.valueConfig.pointageResponseMode !== 'three') return <ChecklistDashboardPage task={task} rows={rows} go={go} />;
  return <DashboardPage task={task} rows={rows} go={go} combos={combos} />;
}

/** Le tableau complet d'avant, gardé tel quel dans « Tableau détaillé » ; l'origine des chiffres s'ouvre par-dessus. */
function DetailedDashboard({ task, rows, combos, go }: { task: Task; rows: Execution[]; combos: { id: string; name: string; count: number }[]; go: (p: LingPage) => void }) {
  const router = useRouter();
  const [origin, setOrigin] = useState<NumberOrigin | null>(null);
  return (
    <OriginCtx.Provider value={setOrigin}>
      <OwnDashboard task={task} rows={rows} go={go} combos={combos} />
      <NumberOriginSheet data={origin} onClose={() => setOrigin(null)} onSettings={() => { go('dashboard'); router.push(settingsRoute(task) as never); }} onReports={() => go('history')} />
    </OriginCtx.Provider>
  );
}

/* ── Tableau de bord ── */
function DashboardPage({ task, rows, go, combos }: { task: Task; rows: Execution[]; go: (p: LingPage) => void; combos: { id: string; name: string; count: number }[] }) {
  const unit = unitOf(task);
  const u = unit ? ` ${unit}` : '';
  const now = new Date();
  const today = todayKey();
  const done = rows.filter(isDone);
  const total = done.reduce((n, e) => n + valueOf(task, e), 0);
  const scale = rhythmScale(task);
  /* « Début et fin » : l'objectif est par jour, on le compte sur toute la période. */
  const target = Math.max(0, (task.targetValue || 0) * (isInterval(task) ? scale : 1));
  const percent = target > 0 ? Math.min(100, Math.round((total / target) * 100)) : 0;
  const expectedGlobal = getElapsedRhythmTarget(task, now) * scale;
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
  const expectedDay = Math.max(0, expectedGlobal - getElapsedRhythmTarget(task, startOfToday) * scale);
  const doneToday = done.filter((e) => e.date === today).reduce((n, e) => n + valueOf(task, e), 0);
  const gap = total - expectedGlobal;
  const rhythmGlobal = expectedGlobal > 0 ? Math.round((total / expectedGlobal) * 100) : null;
  const rhythmDay = expectedDay > 0 ? Math.round((doneToday / expectedDay) * 100) : null;
  const sorted = useMemo(() => done.slice().sort((a, b) => `${b.date}${b.createdAt ?? ''}`.localeCompare(`${a.date}${a.createdAt ?? ''}`)), [done]);
  const dayTotals = useMemo(() => {
    const map = new Map<string, number>();
    done.forEach((e) => map.set(e.date, (map.get(e.date) ?? 0) + valueOf(task, e)));
    return map;
  }, [done, task]);
  const days = Array.from(dayTotals.values());
  const activeDays = Math.max(1, dayTotals.size);
  const startKey = task.startDate || today;
  const elapsedDays = Math.max(1, Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${startKey}T12:00:00Z`)) / 86400000) + 1);
  const totalDays = Math.max(1, Math.round((Date.parse(`${task.endDate || today}T12:00:00Z`) - Date.parse(`${startKey}T12:00:00Z`)) / 86400000) + 1);
  const projection = target > 0 ? Math.round((total / elapsedDays) * totalDays) : null;
  const advice = {
    tone: gap >= 0 ? ('win' as const) : ('push' as const),
    title: rhythmGlobal == null ? 'Commencez par une première valeur' : gap >= 0 ? 'Vous êtes dans le rythme' : `Encore ${fmt(Math.abs(gap))}${u} pour revenir dans le rythme`,
    body: gap >= 0 ? 'Gardez la régularité : un petit pas chaque jour suffit.' : 'Un effort aujourd’hui suffit à réduire l’écart. Ling vous accompagne.',
    actionLabel: actionLabel(task),
    action: 'create' as never,
  };
  const router = useRouter();
  const level = useLingLevel(task);
  const daySettings = useDaySettings();
  return (
    <>
      <Enter><HeroHit label={String(task.trackingType === 'chronometer' ? 'Durée réalisée' : 'Réalisé')} value={`${fmt(total)}${target > 0 ? ` / ${fmt(target)}` : ''}${u}`} tone={target > 0 ? (expectedGlobal > 0 && total < expectedGlobal ? 'warn' : 'ok') : 'plain'} status={target > 0 ? `${fmt(total)} sur ${fmt(target)}${u}${expectedGlobal > 0 ? (total >= expectedGlobal ? ' · tu es dans le rythme' : ` · il te manque ${fmt(expectedGlobal - total)}${u} pour être dans le rythme`) : ''}` : `${rows.length} exécution${rows.length > 1 ? 's' : ''}, sans objectif`} tips={target === 0 ? ['Fixe un objectif pour mesurer ton respect.'] : expectedGlobal > 0 && total < expectedGlobal ? ['Une exécution aujourd’hui te remet dans le rythme.'] : []} settingsHint="l’objectif" style={[styles.card, styles.hero, accentStyle(task)]}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.k}>{task.trackingType === 'chronometer' ? 'Durée réalisée' : 'Réalisé'}</Text>
          <Text style={styles.big}>{fmt(total)}{target > 0 ? <Text style={styles.bigSub}> / {fmt(target)}{u}</Text> : u}</Text>
          {expectedGlobal > 0 ? <Text style={styles.k}>Attendu à ce jour : {fmt(expectedGlobal)}{u}</Text> : null}
        </View>
        {target > 0 ? <Ring value={percent} size={84} showValue={false} /> : null}
      </HeroHit></Enter>
      <HourDashboardBlock task={task} rows={rows} today={today} />
      <RhythmCard task={task} doneByDay={dayTotals} scale={scale} unit={task.trackingType === 'chronometer' ? '' : unit} minutesUnit={task.trackingType === 'chronometer'} />
      <Enter index={1}><View style={styles.tiles}>
        <Tile label="Rythme du jour" value={rhythmDay == null ? '—' : `${fmt(doneToday)}/${fmt(expectedDay)}`} sub={rhythmDay == null ? 'Aucun attendu' : rhythmDay >= 100 ? 'Au rythme' : followLevelOf(task, daySettings.defaultFollowLevel) === 'libre' ? 'Indicatif' : `Retard ${fmt(expectedDay - doneToday)}`} ok={rhythmDay != null && rhythmDay >= 100} />
        {task.rhythmCarry !== undefined ? null : <Tile label={gap >= 0 ? 'Avance' : 'Retard'} value={rhythmGlobal == null ? '—' : fmt(Math.abs(gap))} sub={rhythmGlobal == null ? 'Aucun attendu' : `${fmt(total)} sur ${fmt(expectedGlobal)} prévus`} ok={rhythmGlobal != null && gap >= 0} />}
        <Tile label="Aujourd’hui" value={fmt(doneToday)} sub={u.trim() || 'en tout'} ok />
      </View></Enter>
      {/* La carte « Mon rythme » dit déjà l'état : le conseil ne reste que s'il y a quelque chose à rattraper. */}
      {task.rhythmCarry !== undefined && rhythmGlobal != null && gap >= 0 ? null : <CoachCard advice={advice as never} onAction={() => router.push(executionRoute(task, { openExecution: true }) as never)} />}
      {level === 'complet'
        ? <StatusCurve task={task} rows={rows} curve={<Curve task={task} dayTotals={dayTotals} scale={scale} />} />
        : <Card title="Évolution · réel et attendu"><Curve task={task} dayTotals={dayTotals} scale={scale} /></Card>}
      <View style={styles.sec}><Text style={styles.h3}>Dernières exécutions</Text>
        {sorted.length > 5 ? <Press onPress={() => go('history')}><Text style={styles.link}>Voir tout ({sorted.length})</Text></Press> : null}</View>
      <View style={[styles.card, { paddingVertical: 4 }]}>
        {sorted.length === 0 ? <Text style={[styles.muted, { paddingVertical: 14 }]}>Aucune exécution pour le moment.</Text> : sorted.slice(0, 5).map((e) => (
          <Press key={e.id} onPress={() => router.push({ pathname: '/reportDetail', params: { taskId: task.id, executionId: e.id } } as never)} style={styles.line}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.strong}>{formatHumanDate(e.date)}{e.createdAt ? ` · ${hhmm(e.createdAt)}` : ''}</Text>
              {e.note ? <Text numberOfLines={1} style={styles.muted}>{e.note}</Text> : null}
            </View>
            <Text style={styles.strong}>{fmt(valueOf(task, e))}{u}</Text>
            <Pill label={reportPillOf(e).label} tone={reportPillOf(e).ok ? 'ok' : 'warn'} />
          </Press>
        ))}
      </View>
      {days.length ? <>
        <View style={styles.sec}><Text style={styles.h3}>Par jour</Text><Text style={styles.muted}>12 derniers jours</Text></View>
        <Card><Bars task={task} dayTotals={dayTotals} /></Card>
        <View style={styles.sec}><Text style={styles.h3}>Pour aller plus loin</Text></View>
        <View style={styles.tiles}>
          <Tile label="Moyenne / jour" value={fmt(total / activeDays)} sub={u.trim() || 'en tout'} ok />
          <Tile label="Meilleur jour" value={fmt(Math.max(...days))} sub={u.trim() || 'en tout'} ok />
          <Tile label="À la fin, à ce rythme" value={projection == null ? '—' : fmt(projection)} sub={target > 0 ? `sur ${fmt(target)}` : 'sans objectif'} ok={projection != null && projection >= target} />
        </View>
      </> : null}
    </>
  );
}

/* ── Tableau de bord Check List : objectif selon le mode ── */
function ChecklistDashboardPage({ task, rows, go }: { task: Task; rows: Execution[]; go: (p: LingPage) => void }) {
  const router = useRouter();
  const today = todayKey();
  const items = (task.valueConfig.pointageItems ?? []).filter((l) => !l.startsWith('§ '));
  const total = items.length;
  const occurrence = task.valueConfig.pointageFollowMode === 'occurrence';
  const done = rows.filter(isDone);
  const sorted = useMemo(() => done.slice().sort((a, b) => `${b.date}${b.createdAt ?? ''}`.localeCompare(`${a.date}${a.createdAt ?? ''}`)), [done]);
  const countOf = (e: Execution) => Math.min(total || Infinity, e.pointageCheckedItems?.length ?? e.pointedCount ?? 0);
  const last = sorted[0];
  const checkedNow = last ? countOf(last) : 0;
  const checkedSet = new Set(last?.pointageCheckedItems ?? []);
  const remaining = items.filter((i) => !checkedSet.has(i));
  const startKey = task.startDate || today;
  const day = (k: string) => Date.parse(`${k}T12:00:00Z`);
  const totalDays = Math.max(1, Math.round((day(task.endDate || today) - day(startKey)) / 86400000) + 1);
  const elapsed = Math.min(totalDays, Math.max(1, Math.round((day(today) - day(startKey)) / 86400000) + 1));
  const daysLeft = task.endDate ? Math.max(0, totalDays - elapsed) : null;
  const expected = task.endDate ? Math.round((total * elapsed) / totalDays) : 0;
  const completeOcc = done.filter((e) => total > 0 && countOf(e) >= total).length;
  const pct = occurrence ? (done.length ? Math.round((completeOcc / done.length) * 100) : 0) : total ? Math.round((checkedNow / total) * 100) : 0;
  const advice = {
    tone: (occurrence ? pct >= 100 : checkedNow >= expected) ? ('win' as const) : ('push' as const),
    title: occurrence ? (last && countOf(last) >= total ? 'Dernière occurrence complète' : 'Terminez la liste de cette occurrence') : checkedNow >= expected ? 'Vous êtes dans le rythme' : `Encore ${expected - checkedNow} point${expected - checkedNow > 1 ? 's' : ''} pour revenir dans le rythme`,
    body: occurrence ? 'Objectif : tout coché dans chaque occurrence.' : 'Objectif : tout coché avant la fin de l’engagement.',
    actionLabel: actionLabel(task),
    action: 'create' as never,
  };
  return (
    <>
      <Enter><HeroHit label={String(occurrence ? 'Occurrences complètes' : 'Progression de la période')} value={occurrence ? `${completeOcc} / ${done.length}` : `${checkedNow} / ${total}`} tone={pct >= 100 ? 'ok' : 'warn'} status={pct >= 100 ? 'Tout est coché, bravo' : `Il reste ${Math.max(0, total - checkedNow)} point${total - checkedNow > 1 ? 's' : ''} à cocher`} tips={pct >= 100 ? [] : ['Reprends ta liste et coche ce qui est déjà fait.', 'Un point qui ne sert plus ? Retire-le dans les réglages.']} settingsHint="la liste" style={[styles.card, styles.hero, accentStyle(task)]}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.k}>{occurrence ? 'Occurrences complètes' : 'Progression de la période'}</Text>
          <Text style={styles.big}>{occurrence ? completeOcc : checkedNow}<Text style={styles.bigSub}> / {occurrence ? done.length : total}</Text></Text>
          <Text style={styles.k}>{occurrence ? 'Objectif : tout coché à chaque occurrence' : daysLeft == null ? 'Sans échéance' : `Échéance ${formatHumanDate(task.endDate as string)} · ${daysLeft} j restants`}</Text>
        </View>
        <Ring value={pct} size={84} showValue={false} />
      </HeroHit></Enter>
      <Enter index={1}><View style={styles.tiles}>
        {occurrence ? <>
          <Tile label="Dernière occurrence" value={last ? `${countOf(last)}/${total}` : '—'} sub={last && countOf(last) >= total ? 'Complète' : 'Incomplète'} ok={!!last && countOf(last) >= total} />
          <Tile label="Listes complètes" value={`${completeOcc}/${done.length}`} sub="fois où tout est coché" ok={pct >= 80} />
          <Tile label="À traiter" value={String(Math.max(0, total - checkedNow))} sub="dans la liste" ok={checkedNow >= total} />
        </> : <>
          <Tile label="Attendu à ce jour" value={task.endDate ? `${expected}/${total}` : '—'} sub={task.endDate ? (checkedNow >= expected ? 'En avance' : `Retard ${expected - checkedNow}`) : 'Aucune échéance'} ok={checkedNow >= expected} />
          <Tile label="Reste à cocher" value={String(Math.max(0, total - checkedNow))} sub="points" ok={checkedNow >= total} />
          <Tile label="Rythme requis" value={daysLeft && total - checkedNow > 0 ? `1 pt / ${Math.max(1, Math.round(daysLeft / (total - checkedNow)))} j` : '—'} sub="pour finir à temps" ok />
        </>}
      </View></Enter>
      <CoachCard advice={advice as never} onAction={() => router.push(executionRoute(task, { openExecution: true }) as never)} />
      {!occurrence && remaining.length ? <>
        <View style={styles.sec}><Text style={styles.h3}>Points restants</Text></View>
        <View style={[styles.card, { paddingVertical: 4 }]}>
          {remaining.slice(0, 6).map((i) => <View key={i} style={styles.line}><View style={{ flex: 1, minWidth: 0 }}><Text style={styles.strong} numberOfLines={1}>{i}</Text></View><Pill label="à cocher" tone="warn" /></View>)}
        </View>
      </> : null}
      <View style={styles.sec}><Text style={styles.h3}>Dernières exécutions</Text>
        {sorted.length > 5 ? <Press onPress={() => go('history')}><Text style={styles.link}>Voir tout ({sorted.length})</Text></Press> : null}</View>
      <View style={[styles.card, { paddingVertical: 4 }]}>
        {sorted.length === 0 ? <Text style={[styles.muted, { paddingVertical: 14 }]}>Aucune exécution pour le moment.</Text> : sorted.slice(0, 5).map((e) => (
          <Press key={e.id} onPress={() => router.push({ pathname: '/reportDetail', params: { taskId: task.id, executionId: e.id } } as never)} style={styles.line}>
            <View style={{ flex: 1, minWidth: 0 }}><Text style={styles.strong}>{formatHumanDate(e.date)}{e.createdAt ? ` · ${hhmm(e.createdAt)}` : ''}</Text></View>
            <Text style={styles.strong}>{countOf(e)}/{total}</Text>
            <Pill label={reportPillOf(e).label} tone={reportPillOf(e).ok ? 'ok' : 'warn'} />
          </Press>
        ))}
      </View>
    </>
  );
}

/* ── Tableau de bord du Chrono : objectif PAR JOUR, durées lisibles ── */
function ChronoDashboardPage({ task, rows, go, combos }: { task: Task; rows: Execution[]; go: (p: LingPage) => void; combos: { id: string; name: string; count: number }[] }) {
  const router = useRouter();
  const now = new Date();
  const today = todayKey();
  const done = rows.filter(isDone);
  const st = useMemo(() => chronoStats({
    objectiveSeconds: task.targetValue || 0,
    startDate: task.startDate,
    endDate: task.endDate,
    today,
    secondsOfDay: now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds(),
    execs: done.map((e) => ({ date: e.date, seconds: e.durationSeconds ?? getExecutionEffectiveValue(e), startIso: e.actualStartAt ?? e.createdAt })),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [done, task.targetValue, task.startDate, task.endDate, today]);
  const sorted = useMemo(() => done.slice().sort((a, b) => `${b.date}${b.createdAt ?? ''}`.localeCompare(`${a.date}${a.createdAt ?? ''}`)), [done]);
  const hasObj = st.objectiveMin > 0;
  const pct = hasObj ? Math.min(100, Math.round((st.doneTodayMin / st.objectiveMin) * 100)) : 0;
  const late = hasObj && st.gapDayMin < 0 && st.doneTodayMin < st.objectiveMin;
  const advice = {
    tone: st.gapGlobalMin >= 0 ? ('win' as const) : ('push' as const),
    title: !hasObj ? 'Fixez un objectif par jour pour suivre votre rythme' : st.gapGlobalMin >= 0 ? 'Vous êtes dans le rythme' : `Encore ${fmtMin(Math.abs(st.gapGlobalMin))} pour revenir dans le rythme`,
    body: st.gapGlobalMin >= 0 ? 'Gardez la régularité : un petit pas chaque jour suffit.' : 'Un effort aujourd’hui suffit à réduire l’écart. Ling vous accompagne.',
    actionLabel: actionLabel(task),
    action: 'create' as never,
  };
  const maxBar = Math.max(1, st.objectiveMin, ...st.last12.map((d) => d.min)) * 1.05;
  const reachedOf = (e: Execution) => hasObj && (st.dayTotalsMin.get(e.date) ?? 0) >= st.objectiveMin;
  return (
    <>
      <Enter><HeroHit label={String('Aujourd’hui')} value={`${fmtMin(st.doneTodayMin)}${hasObj ? ` / ${fmtMin(st.objectiveMin)}` : ''}`} tone={hasObj ? (st.doneTodayMin >= st.expectedTodayMin ? 'ok' : 'warn') : 'plain'} status={hasObj ? (st.doneTodayMin >= st.expectedTodayMin ? 'Tu es dans le rythme du jour' : `Il te manque ${fmtMin(st.expectedTodayMin - st.doneTodayMin)} pour être dans le rythme`) : 'Pas d’objectif du jour'} tips={!hasObj ? ['Fixe un objectif par jour pour mesurer ton respect.'] : st.doneTodayMin < st.expectedTodayMin ? ['Lance le chrono maintenant : chaque minute compte.'] : []} settingsHint="l’objectif du jour" style={[styles.card, styles.hero, accentStyle(task)]}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.k}>Aujourd’hui</Text>
          <Text style={styles.big}>{fmtMin(st.doneTodayMin)}{hasObj ? <Text style={styles.bigSub}> / {fmtMin(st.objectiveMin)}</Text> : null}</Text>
          {hasObj ? <Text style={styles.k}>Attendu à cette heure : {fmtMin(st.expectedTodayMin)}</Text> : null}
        </View>
        {hasObj ? <Ring value={pct} size={84} showValue={false} /> : null}
      </HeroHit></Enter>
      <HourDashboardBlock task={task} rows={rows} today={today} />
      <RhythmCard task={task} doneByDay={st.dayTotalsMin} scale={rhythmScale(task)} unit="" minutesUnit />
      <Enter index={1}><View style={styles.tiles}>
        <Tile label="Rythme du jour" value={hasObj ? fmtSignedMin(st.gapDayMin) : '—'} sub={!hasObj ? 'Aucun objectif' : late ? 'En retard' : 'Au rythme'} ok={!late} />
        <Tile label={st.gapGlobalMin >= 0 ? 'Avance' : 'Retard'} value={st.rhythmGlobalPct == null ? '—' : fmtMin(Math.abs(st.gapGlobalMin))} sub={st.rhythmGlobalPct == null ? 'Aucun attendu' : `${fmtMin(st.totalMin)} sur ${fmtMin(st.expectedGlobalMin)} prévus`} ok={st.gapGlobalMin >= 0} />
        <Tile label="Série" value={`${st.streak} j`} sub={st.streak > 0 ? 'objectif atteint' : 'à relancer'} ok={st.streak > 0} />
      </View></Enter>
      <CoachCard advice={advice as never} onAction={() => router.push(executionRoute(task, { openExecution: true }) as never)} />
      <Card title={`Temps par jour${hasObj ? ` · objectif ${fmtMin(st.objectiveMin)}` : ''}`}>
        <View style={[styles.bars, { height: 92 }]} accessibilityLabel={`Temps par jour, ${task.title}`}>
          {hasObj ? <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: (st.objectiveMin / maxBar) * 92, borderTopColor: p.danger, borderTopWidth: 2, borderStyle: 'dashed', opacity: 0.6 }} /> : null}
          {st.last12.map((d, i) => (
            <View key={d.date} style={[styles.bar, { height: Math.max(3, (d.min / maxBar) * 92), backgroundColor: i === 11 ? p.primary : d.reached ? p.primary : p.surfaceSecondary, opacity: i === 11 ? 1 : d.reached ? 0.5 : 1 }]} />
          ))}
        </View>
        <View style={styles.sec}><Text style={styles.muted}>12 derniers jours</Text><Text style={styles.muted}>barres dorées : objectif atteint</Text></View>
      </Card>
      <View style={styles.sec}><Text style={styles.h3}>Vos sessions</Text></View>
      <View style={styles.tiles}>
        <Tile label="Session moyenne" value={fmtMin(st.avgSessionMin)} sub="par session" ok />
        <Tile label="Plus longue" value={fmtMin(st.longestMin)} sub="une session" ok />
        <Tile label="Créneau habituel" value={st.slot ?? '—'} sub="début des sessions" ok />
      </View>
      <View style={styles.sec}><Text style={styles.h3}>Dernières exécutions</Text>
        {sorted.length > 5 ? <Press onPress={() => go('history')}><Text style={styles.link}>Voir tout ({sorted.length})</Text></Press> : null}</View>
      <View style={[styles.card, { paddingVertical: 4 }]}>
        {sorted.length === 0 ? <Text style={[styles.muted, { paddingVertical: 14 }]}>Aucune exécution pour le moment.</Text> : sorted.slice(0, 5).map((e) => (
          <Press key={e.id} onPress={() => router.push({ pathname: '/reportDetail', params: { taskId: task.id, executionId: e.id } } as never)} style={styles.line}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.strong}>{formatHumanDate(e.date)}{e.createdAt ? ` · ${hhmm(e.createdAt)}` : ''}</Text>
              {e.note ? <Text numberOfLines={1} style={styles.muted}>{e.note}</Text> : null}
            </View>
            <Text style={styles.strong}>{fmtMin(valueOf(task, e))}</Text>
            <Pill label={e.reportStatus !== 'sent' ? 'À envoyer' : reachedOf(e) ? 'Atteint' : 'Envoyé'} tone={e.reportStatus !== 'sent' ? 'warn' : 'ok'} />
          </Press>
        ))}
      </View>
      <View style={styles.sec}><Text style={styles.h3}>Pour aller plus loin</Text></View>
      <View style={styles.tiles}>
        <Tile label="Moyenne / jour" value={fmtMin(st.avgDayMin)} sub="depuis le début" ok />
        <Tile label="Meilleur jour" value={fmtMin(st.bestDayMin)} sub="un jour" ok />
        <Tile label="À la fin, à ce rythme" value={st.projectionMin == null ? '—' : fmtMin(st.projectionMin)} sub={hasObj ? `sur ${fmtMin(st.totalObjectiveMin)}` : 'sans objectif'} ok={st.projectionMin != null && st.projectionMin >= st.totalObjectiveMin} />
      </View>
    </>
  );
}

/* ── Pointage calculé : score, états, écart, courbe, régularité par critère ── */
type PcStat = { id: string; date: string; planned: number; value: number; done: number; partial: number; pending: number; doneVal: number; partialVal: number; partialPlanned: number; pendingVal: number; negative: number; positive: number; names: { name: string; state: 'done' | 'partial' | 'pending' }[]; sent: boolean };
function pcStat(e: Execution): PcStat {
  const items = e.cashierItems ?? [];
  const o: PcStat = { id: e.id, date: e.date, planned: 0, value: 0, done: 0, partial: 0, pending: 0, doneVal: 0, partialVal: 0, partialPlanned: 0, pendingVal: 0, negative: 0, positive: 0, names: [], sent: e.reportStatus === 'sent' };
  for (const it of items) {
    const planned = it.originalTotal ?? it.total;
    const actual = getCashierExecutionTotal(it);
    o.planned += planned;
    if (it.priceValidated === true) { o.done += 1; o.doneVal += planned; o.value += planned; o.positive += Math.max(0, actual - planned); o.names.push({ name: it.product, state: 'done' }); }
    else if (it.priceValidated === false) { const v = Math.min(planned, actual); o.partial += 1; o.partialVal += v; o.partialPlanned += planned; o.value += v; o.negative += Math.max(0, planned - v); o.names.push({ name: it.product, state: 'partial' }); }
    else { o.pending += 1; o.pendingVal += planned; o.names.push({ name: it.product, state: 'pending' }); }
  }
  return o;
}

/**
 * Tableau de bord d'une Ling Calcul list, d'après la maquette validée.
 * Deux lectures : on monte vers un objectif, ou on descend d'un budget.
 */
/* Les réponses reçues aux devis / listes de besoin envoyés : visibles dès le tableau de bord. */
function QuoteInbox({ taskId }: { taskId: string }) {
  const router = useRouter();
  const [quotes, setQuotes] = useState<Quote[]>([]);
  useEffect(() => {
    try { return subscribeQuotesForTask(taskId, setQuotes); } catch { return undefined; }
  }, [taskId]);
  const answered = quotes.filter((q) => q.status !== 'sent');
  if (!answered.length) return null;
  return (
    <View style={[styles.card, { gap: 6, borderColor: p.primary }]}>
      <Text style={styles.k}>RÉPONSES REÇUES</Text>
      {answered.slice(0, 3).map((q) => (
        <Pressable key={q.token} onPress={() => router.push({ pathname: '/reportDetail', params: { taskId, executionId: q.executionId } } as never)} style={{ alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={[styles.h3, { flex: 1 }]} numberOfLines={1}>{q.kind === 'besoin' ? 'Liste' : 'Devis'} {q.number}{q.recipientName ? ` · ${q.recipientName}` : ''}</Text>
          <Text style={{ color: q.status === 'validated' ? p.success : q.status === 'refused' ? p.danger : p.warning, fontSize: 13, fontWeight: '800' }}>{QUOTE_STATUS_LABEL[q.status]} ›</Text>
        </Pressable>
      ))}
    </View>
  );
}

function ListCalcDashboardPage({ task, rows, go }: { task: Task; rows: Execution[]; go: (page: LingPage) => void }) {
  const router = useRouter();
  const currency = task.valueConfig.listeDevise?.trim() ?? '';
  const u = currency ? ` ${currency}` : '';
  const today = todayKey();
  const done = rows.filter(isDone);
  /* Une liste à compléter n'est pas encore retenue dans le total. */
  const total = done.filter((e) => !isIncompleteList(e)).reduce((n, e) => n + valueOf(task, e), 0);
  const target = Math.max(0, task.targetValue || 0);
  /* Un objectif posé vaut repère, même si le réglage n'a jamais été touché. */
  const savedReference = task.valueConfig.listeReference;
  const reference = savedReference && savedReference !== 'aucune' ? savedReference : (target > 0 ? 'objectif' : 'aucune');
  const isBudget = reference === 'budget' && target > 0;
  const hasRef = reference !== 'aucune' && target > 0;
  const percent = hasRef ? Math.min(100, Math.round((total / target) * 100)) : 0;
  const remaining = target - total;
  const daysLeft = task.endDate
    ? Math.max(0, Math.round((Date.parse(`${task.endDate}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86400000))
    : 0;
  const expected = Math.round(getElapsedRhythmTarget(task, new Date()));
  const gap = total - expected;
  const sorted = useMemo(
    () => done.slice().sort((a, b) => `${b.date}${b.createdAt ?? ''}`.localeCompare(`${a.date}${a.createdAt ?? ''}`)),
    [done],
  );
  const lineCount = done.reduce((n, e) => n + (e.cashierItems?.length ?? 0), 0);
  const groups = useMemo(() => groupSummary(done), [done]);
  /* Le total de chaque jour : la courbe d'évolution du modèle minimum. */
  const dayTotals = useMemo(() => {
    const m = new Map<string, number>();
    done.forEach((e) => m.set(e.date, (m.get(e.date) ?? 0) + valueOf(task, e)));
    return m;
  }, [done, task]);
  /* Les montants s'écrivent comme dans la liste : 18.500, et non 18500. */
  const amount = (v: number) => formatCashierAmount(Math.round(v));

  /* Les lignes qui pèsent le plus, toutes exécutions confondues. */
  const topLines = useMemo(() => {
    const map = new Map<string, { label: string; times: number; sum: number; last: number }>();
    done.forEach((e) => (e.cashierItems ?? []).forEach((item) => {
      if (item.parentId) return;
      const key = (item.product ?? '').trim().toLowerCase() || '—';
      const prev = map.get(key) ?? { label: (item.product ?? '').trim() || '—', times: 0, sum: 0, last: 0 };
      map.set(key, { label: prev.label, times: prev.times + 1, sum: prev.sum + (Number(item.total) || 0), last: Number(item.total) || 0 });
    }));
    return [...map.values()].sort((a, b) => b.sum - a.sum).slice(0, 4);
  }, [done]);

  const overspent = isBudget && remaining < 0;
  const advice = {
    tone: overspent || gap < 0 ? ('push' as const) : ('win' as const),
    title: !hasRef
      ? 'Ajoutez une ligne quand la dépense arrive'
      : isBudget
        ? overspent ? `Budget dépassé de ${amount(-remaining)}${u}` : `Il reste ${amount(remaining)}${u} dans l’enveloppe`
        : gap >= 0 ? 'Vous êtes dans le rythme' : `Encore ${amount(Math.abs(gap))}${u} pour revenir dans le rythme`,
    body: isBudget
      ? 'Chaque ligne saisie se retire de l’enveloppe : on voit tout de suite ce qui reste.'
      : 'Une ligne à la fois : le total monte et la barre avance.',
    actionLabel: actionLabel(task),
    action: 'create' as never,
  };

  const openOrigin = useContext(OriginCtx);
  const openTotal = () => openOrigin?.({
    label: isBudget ? 'BUDGET CONSOMMÉ' : 'TOTAL DE LA LISTE',
    value: `${amount(total)}${isBudget ? ` sur ${amount(target)}` : ''}${u}`,
    tone: target > 0 ? (total > target && isBudget ? 'warn' : 'ok') : 'plain',
    status: target > 0
      ? (isBudget ? (total > target ? `Budget dépassé de ${amount(total - target)}${u}` : `${amount(total)} dépensés · il reste ${amount(target - total)}${u}`) : `${amount(total)} sur ${amount(target)} · il reste ${amount(Math.max(0, target - total))}${u}`)
      : `${rows.length} exécution${rows.length > 1 ? 's' : ''}, sans objectif`,
    tips: target === 0 ? ['Fixe un objectif ou un budget pour mesurer ton respect.'] : isBudget && total > target ? ['Regarde tes dernières exécutions pour repérer ce qui a fait dépasser.', 'Si la dépense est voulue, révise le budget.'] : [],
    settingsHint: isBudget ? 'le budget' : 'l’objectif',
  });
  return (
    <>
      <QuoteInbox taskId={task.id} />
      <SinceReportCard task={task} rows={rows} cta />
      <Enter><Pressable accessibilityRole="button" accessibilityHint="Voir d’où vient ce chiffre" onPress={openTotal} style={[styles.card, styles.hero, accentStyle(task)]}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.k}>{isBudget ? 'BUDGET CONSOMMÉ' : 'TOTAL DE LA LISTE'}</Text>
          <Text style={styles.big}>
            {amount(total)}
            {isBudget ? <Text style={styles.bigSub}> sur {amount(target)}{u}</Text> : u}
          </Text>
          <Text style={styles.k}>
            {!hasRef
              ? `${fmt(lineCount || done.length)} ${lineCount ? 'ligne' : 'exécution'}${(lineCount || done.length) > 1 ? 's' : ''} en tout`
              : isBudget
                ? `${overspent ? `dépassé de ${amount(-remaining)}` : `reste ${amount(remaining)}`}${task.endDate ? ` · ${daysLeft} j restants` : ''}`
                : `Objectif ${amount(target)}${u} · reste ${amount(Math.max(0, remaining))}`}
          </Text>
        </View>
        {hasRef ? <Ring value={percent} size={84} showValue={false} /> : null}
      </Pressable></Enter>

      <Enter index={1}><View style={styles.tiles}>
        {isBudget ? <>
          <Tile label="Reste par jour" value={daysLeft > 0 && remaining > 0 ? amount(Math.floor(remaining / daysLeft)) : '—'} sub="pour tenir" ok={!overspent} />
          <Tile label="Dépassement" value={overspent ? amount(-remaining) : '0'} sub={overspent ? 'à régulariser' : 'aucun'} ok={!overspent} />
          <Tile label={lineCount ? 'Lignes' : 'Exécutions'} value={fmt(lineCount || done.length)} sub={lineCount ? `${done.length} exécution${done.length > 1 ? 's' : ''}` : 'enregistrées'} ok />
        </> : <>
          <Tile label="Attendu à ce jour" value={expected > 0 ? amount(expected) : '—'} sub={expected > 0 ? (gap >= 0 ? `avance ${amount(gap)}` : `retard ${amount(-gap)}`) : 'aucun attendu'} ok={gap >= 0} />
          <Tile label="Rythme requis" value={hasRef && daysLeft > 0 && remaining > 0 ? `${amount(Math.ceil(remaining / daysLeft))} / j` : '—'} sub={task.endDate ? `${daysLeft} j restants` : 'sans échéance'} ok />
          <Tile label={lineCount ? 'Lignes' : 'Exécutions'} value={fmt(lineCount || done.length)} sub={lineCount ? `moy. ${amount(total / lineCount)}` : done.length ? `moy. ${amount(total / done.length)}` : 'aucune'} ok />
        </>}
      </View></Enter>

      <CoachCard advice={advice as never} onAction={() => router.push(executionRoute(task, { openExecution: true, keyboard: true }) as never)} />

      <Card title={isBudget ? 'Consommation de l’enveloppe' : 'Au fil de la période'}><Curve task={task} dayTotals={dayTotals} scale={1} /></Card>

      {groups.length ? <>
        <View style={styles.sec}><Text style={styles.h3}>Par sous-liste</Text><Text style={styles.muted}>solde {amount(groups.reduce((n, g) => n + g.sign * g.total, 0))}</Text></View>
        <View style={runBox}>
          {groups.map((g, i) => (
            <RunLine key={g.name} first={i === 0} tone={g.sign === -1 ? 'wa' : 'ok'} mark={g.sign === -1 ? '−' : '+'} title={g.name}
              sub={`${g.seances} séance${g.seances > 1 ? 's' : ''} · compté en ${g.sign === -1 ? 'moins' : 'plus'}`}
              right={<Text style={{ color: g.sign === -1 ? p.danger : p.success, fontSize: 14, fontWeight: '800' }}>{g.sign === -1 ? '−' : ''}{amount(g.total)}</Text>} />
          ))}
        </View>
      </> : null}

      {topLines.length ? <>
        <View style={styles.sec}><Text style={styles.h3}>Les plus grosses lignes</Text></View>
        <View style={runBox}>
          {topLines.map((line, i) => (
            <RunLine key={line.label} first={i === 0} tone="plain" mark={String(i + 1)} title={line.label}
              sub={`${line.times} fois · ${amount(line.sum)}${u} au total`}
              right={<Text style={{ color: p.text, fontSize: 14, fontWeight: '800' }}>{amount(line.last)}</Text>} />
          ))}
        </View>
      </> : null}

      {isBudget ? (
        <Press onPress={() => router.push({ pathname: '/ListBudgetRevisionsScreen', params: { taskId: task.id } } as never)}>
          <Text style={styles.link}>⇅ Révisions du budget ›</Text>
        </Press>
      ) : null}

      <View style={styles.sec}><Text style={styles.h3}>Dernières exécutions</Text>
        {sorted.length > 5 ? <Press onPress={() => go('history')}><Text style={styles.link}>Voir tout ({sorted.length})</Text></Press> : null}</View>
      <View style={runBox}>
        {sorted.length === 0 ? <Text style={[styles.muted, { padding: 14 }]}>Aucune exécution pour le moment.</Text> : sorted.slice(0, 5).map((e, i) => {
          const lines = e.cashierItems?.length ?? 0;
          return (
            <RunLine key={e.id} first={i === 0} tone="ok" mark="✓" title={shortDate(e.date)}
              sub={`${isGroupedExec(e) ? `${new Set((e.cashierItems ?? []).map((it) => it.groupeId).filter(Boolean)).size} sous-listes · solde` : `${lines} ligne${lines > 1 ? 's' : ''}`}${e.listeTitre || e.listTitle ? ` · ${e.listeTitre ?? e.listTitle}` : ''}`}
              right={<Text style={{ color: p.text, fontSize: 14, fontWeight: '800' }}>{amount(valueOf(task, e))}</Text>}
              onPress={() => router.push({ pathname: '/reportDetail', params: { taskId: task.id, executionId: e.id } } as never)} />
          );
        })}
      </View>
    </>
  );
}

function PointageCalcDashboardPage({ task, rows }: { task: Task; rows: Execution[] }) {
  const router = useRouter();
  const [more, setMore] = useState(false);
  const unit = 'points';
  const stats = useMemo(() => {
    const byDay = new Map<string, Execution>();
    rows.filter((e) => e.trackingType === 'pointage_calculation' && (e.cashierItems?.length ?? 0) > 0).sort((a, b) => `${a.date}${a.createdAt ?? ''}`.localeCompare(`${b.date}${b.createdAt ?? ''}`)).forEach((e) => byDay.set(e.date, e));
    return [...byDay.values()].map(pcStat);
  }, [rows]);
  if (!stats.length) return <Card title="Aucune exécution"><Text style={styles.muted}>Le tableau de bord apparaît après le premier pointage.</Text></Card>;
  const last = stats[stats.length - 1];
  const pct = last.planned ? Math.round((last.value / last.planned) * 100) : 0;
  const recent = stats.slice(-12);
  const crit = new Map<string, { done: number; total: number }>();
  recent.forEach((st) => st.names.forEach((n) => { const c = crit.get(n.name) ?? { done: 0, total: 0 }; c.total += 1; if (n.state === 'done') c.done += 1; crit.set(n.name, c); }));
  const critRows = [...crit.entries()].map(([name, c]) => ({ name, ...c, ratio: c.total ? c.done / c.total : 0 })).sort((a, b) => b.ratio - a.ratio);
  const worst = critRows.length > 1 ? critRows[critRows.length - 1].name : '';
  const k = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (
    <>
      <Enter><HeroHit label={String(last.date === todayKey() ? 'Aujourd’hui' : formatHumanDate(last.date))} value={`${k(last.value)} / ${k(last.planned)} ${unit}`} tone={last.partial + last.pending === 0 ? 'ok' : 'warn'} status={last.partial + last.pending === 0 ? 'Contrôle complet' : `${last.done} terminée${last.done > 1 ? 's' : ''} · ${last.partial} partielle${last.partial > 1 ? 's' : ''} · ${last.pending} en attente`} tips={last.partial + last.pending > 0 ? ['Reprends les lignes partielles ou en attente pour gagner les points restants.'] : []} settingsHint="la liste" style={[styles.card, styles.hero, accentStyle(task)]}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.k}>{last.date === todayKey() ? 'Aujourd’hui' : formatHumanDate(last.date)}</Text>
          <Text style={styles.big}>{k(last.value)}<Text style={styles.bigSub}> / {k(last.planned)} {unit}</Text></Text>
          <Text style={styles.k}>{last.done} terminée{last.done > 1 ? 's' : ''} · {last.partial} partielle{last.partial > 1 ? 's' : ''} · {last.pending} en attente</Text>
        </View>
        <Ring value={pct} size={84} showValue={false} />
      </HeroHit></Enter>
      <Enter index={1}><View style={styles.tiles}>
        <Tile label="✓ Terminé" value={String(last.done)} sub={`${k(last.doneVal)} pts`} ok />
        <Tile label="! Partiel" value={String(last.partial)} sub={last.partial ? `${k(last.partialVal)} sur ${k(last.partialPlanned)}` : '—'} ok={last.partial === 0} />
        <Tile label="○ En attente" value={String(last.pending)} sub={`${k(last.pendingVal)} pts`} ok={last.pending === 0} />
      </View></Enter>
      <Card title="Écart avec le prévu">
        <View style={styles.tiles}>
          <Tile label="Positif" value={`+${k(last.positive)}`} sub="au-dessus du prévu" ok />
          <Tile label="Négatif" value={`−${k(last.negative)}`} sub="reste à compléter" ok={last.negative === 0} />
          <Tile label="Solde net" value={`${last.positive - last.negative >= 0 ? '+' : '−'}${k(Math.abs(last.positive - last.negative))}`} sub="positif − négatif" ok={last.positive - last.negative >= 0} />
        </View>
      </Card>
      <Press accessibilityRole="button" accessibilityLabel="Plus : score par exécution et critères" onPress={() => setMore(true)} style={[styles.card, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.strong}>Plus</Text>
          <Text style={styles.muted}>Score par exécution · régularité des critères</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={p.textMuted} />
      </Press>
      <OptionsSheet visible={more} onClose={() => setMore(false)} title="Plus">
        <Card title={`Score par exécution · ${recent.length} derniers jours`}>
        <View style={[styles.bars, { height: 92 }]}>
          <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 4, borderTopColor: p.warning, borderTopWidth: 2, borderStyle: 'dashed', opacity: 0.6 }} />
          {recent.map((st, i) => { const r = st.planned ? st.value / st.planned : 0; return <View key={st.id} style={[styles.bar, { height: Math.max(3, r * 88), backgroundColor: r >= 0.7 ? p.success : p.warning, opacity: i === recent.length - 1 ? 1 : 0.8 }]} />; })}
        </View>
        <View style={styles.sec}><Text style={styles.muted}>{formatHumanDate(recent[0].date)}</Text><Text style={styles.muted}>objectif {k(last.planned)}</Text></View>
        </Card>
        <Card title={`Critères · régularité sur ${recent.length} jours`}>
        {critRows.map((c) => (
          <View key={c.name} style={{ alignItems: 'center', flexDirection: 'row', gap: 8, paddingVertical: 4 }}>
            <Text style={[styles.strong, { width: 70 }]} numberOfLines={1}>{c.name}</Text>
            <View style={{ backgroundColor: p.surfaceSecondary, borderRadius: 4, flex: 1, height: 6, overflow: 'hidden' }}><View style={{ backgroundColor: c.name === worst && c.ratio < 1 ? p.warning : p.success, height: 6, width: `${Math.round(c.ratio * 100)}%` }} /></View>
            <Text style={[styles.strong, { width: 48, textAlign: 'right' }]}>{c.done}/{c.total}</Text>
          </View>
        ))}
        {worst ? <Text style={styles.muted}>Le critère le moins pointé est en orange.</Text> : null}
        </Card>
      </OptionsSheet>
      <View style={styles.sec}><Text style={styles.h3}>Dernières exécutions</Text></View>
      <View style={[styles.card, { paddingVertical: 4 }]}>
        {stats.slice(-5).reverse().map((st) => (
          <Press key={st.id} onPress={() => router.push({ pathname: '/reportDetail', params: { taskId: task.id, executionId: st.id } } as never)} style={styles.line}>
            <View style={{ flex: 1, minWidth: 0 }}><Text style={styles.strong}>{formatHumanDate(st.date)}</Text></View>
            <Text style={styles.strong}>{k(st.value)} / {k(st.planned)}</Text>
            <Pill label={st.sent ? 'Envoyé' : 'À envoyer'} tone={st.sent ? 'ok' : 'warn'} />
          </Press>
        ))}
      </View>
    </>
  );
}

function HeroHit({ label, value, status, tone, tips, settingsHint, style, children }: { label: string; value: string; status: string; tone?: 'ok' | 'warn' | 'plain'; tips?: string[]; settingsHint?: string; style: unknown; children: React.ReactNode }) {
  const open = useContext(OriginCtx);
  return (
    <Pressable accessibilityRole={open ? 'button' : undefined} accessibilityHint="Voir d’où vient ce chiffre" disabled={!open}
      onPress={() => open?.({ label: label.toUpperCase(), value, status, tone, tips, settingsHint })} style={style as never}>
      {children}
    </Pressable>
  );
}

function useOrigin(label: string, value: string, sub: string) {
  const open = useContext(OriginCtx);
  if (!open) return undefined;
  const late = /retard|manque|dépass/i.test(sub);
  const good = /avance|rythme|atteint|complète|✓/i.test(sub);
  return () => open({
    label: label.toUpperCase(), value,
    status: sub || label,
    tone: late ? 'warn' : good ? 'ok' : 'plain',
    tips: late ? ['Fais une exécution aujourd’hui pour rattraper, ou ajuste le rythme si l’objectif est trop haut.'] : [],
  });
}

function Tile({ label, value, sub, ok }: { label: string; value: string; sub: string; ok?: boolean }) {
  const onOrigin = useOrigin(label, value, sub);
  return <Pressable accessibilityRole={onOrigin ? 'button' : undefined} accessibilityHint="Voir d’où vient ce chiffre" disabled={!onOrigin} onPress={onOrigin} style={styles.tile}><Text style={styles.k}>{label}</Text><AliveValue value={value} style={styles.tileValue} /><Text style={[styles.tileSub, { color: ok ? p.success : p.warning }]}>{sub}</Text></Pressable>;
}
function Card({ title, children }: { title?: string; children: React.ReactNode }) {
  return <View style={styles.card}>{title ? <Text style={[styles.k, { marginBottom: 6 }]}>{title}</Text> : null}{children}</View>;
}

function Curve({ task, dayTotals, scale }: { task: Task; dayTotals: Map<string, number>; scale: number }) {
  const W = 300, H = 120;
  const start = task.startDate || todayKey();
  const last = todayKey() < (task.endDate || '9999') ? todayKey() : task.endDate;
  const n = Math.max(1, Math.round((Date.parse(`${last}T12:00:00Z`) - Date.parse(`${start}T12:00:00Z`)) / 86400000) + 1);
  const real: number[] = []; const exp: number[] = [];
  let cum = 0;
  for (let i = 0; i < n; i++) {
    const d = addDays(start, i);
    cum += dayTotals.get(d) ?? 0; real.push(cum);
    exp.push(getElapsedRhythmTarget(task, new Date(`${d}T23:59:59`)) * scale);
  }
  const max = Math.max(1, ...real, ...exp);
  const x = (i: number) => (n === 1 ? W / 2 : (i / (n - 1)) * (W - 8) + 4);
  const y = (v: number) => H - 10 - (v / max) * (H - 24);
  const path = (a: number[]) => a.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
  return (
    <Svg viewBox={`0 0 ${W} ${H}`} width="100%" height={130}>
      <Line x1="0" y1={H - 10} x2={W} y2={H - 10} stroke={p.border} />
      <Path d={path(exp)} stroke={p.textMuted} strokeDasharray="4 4" strokeWidth={1.5} fill="none" />
      <Path d={path(real)} stroke={p.primary} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <Circle cx={x(n - 1)} cy={y(real[n - 1])} r={4.5} fill={p.primary} />
    </Svg>
  );
}
function Bars({ task, dayTotals }: { task: Task; dayTotals: Map<string, number> }) {
  const today = todayKey();
  const vals = Array.from({ length: 12 }, (_, i) => dayTotals.get(addDays(today, i - 11)) ?? 0);
  const max = Math.max(1, ...vals);
  return (
    <View style={styles.bars} accessibilityLabel={`Valeurs par jour, ${task.title}`}>
      {vals.map((v, i) => <View key={i} style={[styles.bar, { height: Math.max(3, (v / max) * 64), backgroundColor: i === 11 ? p.primary : p.surfaceSecondary }]} />)}
    </View>
  );
}

/* ───────────────────────── Historique ───────────────────────── */
function HistoryPage({ task, rows }: { task: Task; rows: Execution[] }) {
  const router = useRouter();
  const u = unitOf(task) ? ` ${unitOf(task)}` : '';
  const sorted = rows.filter(isDone).sort((a, b) => `${b.date}${b.createdAt ?? ''}`.localeCompare(`${a.date}${a.createdAt ?? ''}`));
  const groups = new Map<string, Execution[]>();
  sorted.forEach((e) => groups.set(e.date, [...(groups.get(e.date) ?? []), e]));
  const [dateOpen, setDateOpen] = useState<string | null>(null);
  if (!sorted.length) return <Text style={styles.muted}>Aucune exécution pour le moment.</Text>;
  return <>
  <DateSheet task={task} date={dateOpen} rows={rows} onClose={() => setDateOpen(null)} />
  {Array.from(groups.entries()).map(([date, list]) => (
    <View key={date}>
      <Press accessibilityRole="button" accessibilityLabel={`${formatHumanDate(date)}, voir le jour`} onPress={() => setDateOpen(date)}><Text style={[styles.k, { marginVertical: 6 }]}>{formatHumanDate(date)} · {list.length}  ›</Text></Press>
      <View style={[styles.card, { paddingVertical: 4 }]}>{list.map((e) => (
        <Press key={e.id} onPress={() => router.push({ pathname: '/reportDetail', params: { taskId: task.id, executionId: e.id } } as never)} style={styles.line}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.strong}>{(task.trackingType === 'execution' && e.plannedTime) || hhmm(e.createdAt) || 'Exécution'}</Text>
            {e.note ? <Text numberOfLines={1} style={styles.muted}>{e.note}</Text> : null}
          </View>
          <Text style={styles.strong}>{task.trackingType === 'execution' ? (e.status === 'not_done' ? 'Pas fait' : 'Fait') : `${fmt(valueOf(task, e))}${u}`}</Text>
          <Pill label={reportPillOf(e).label} tone={reportPillOf(e).ok ? 'ok' : 'warn'} />
        </Press>
      ))}</View>
    </View>
  ))}</>;
}

/* ───────────────────────── Calendrier ───────────────────────── */
function CalendarPage({ task, rows }: { task: Task; rows: Execution[] }) {
  const router = useRouter();
  const today = todayKey();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [sel, setSel] = useState<string | null>(null);
  const [dateOpen, setDateOpen] = useState<string | null>(null);
  const dayTotals = useMemo(() => {
    const map = new Map<string, number>();
    rows.filter(isDone).forEach((e) => map.set(e.date, (map.get(e.date) ?? 0) + valueOf(task, e)));
    return map;
  }, [rows, task]);
  const pcByDay = useMemo(() => {
    const m = new Map<string, PcStat>();
    if (task.trackingType !== 'pointage_calculation') return m;
    rows.filter((e) => e.trackingType === 'pointage_calculation' && (e.cashierItems?.length ?? 0) > 0).sort((a, b) => `${a.date}${a.createdAt ?? ''}`.localeCompare(`${b.date}${b.createdAt ?? ''}`)).forEach((e) => m.set(e.date, pcStat(e)));
    return m;
  }, [rows, task.trackingType]);
  const main = getRhythmDailyTarget(task);
  const daySettings = useDaySettings();
  const { days: lingDaysAll } = useLingDays(task, rows, daySettings);
  const scored = hasDayScore(lingDaysAll);
  const lingDayOf = useMemo(() => new Map(lingDaysAll.map((x) => [x.date, x])), [lingDaysAll]);
  const first = `${month}-01`;
  const lead = (new Date(`${first}T12:00:00Z`).getUTCDay() + 6) % 7;
  const count = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 0)).getUTCDate();
  const shift = (dir: number) => { const d = new Date(`${first}T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + dir); setMonth(d.toISOString().slice(0, 7)); };
  const label = new Date(`${first}T12:00:00Z`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const stateOf = (d: string): 'excluded' | 'done' | 'partial' | 'missed' | 'today' | 'upcoming' | 'out' => {
    if (d < task.startDate || d > task.endDate) return 'out';
    const r = resolveDay(task.scheduleRules, d, main);
    if (r.source === 'exclusion') return 'excluded';
    if (scored) {
      // Règle unique « jour validé » : ✓ au-dessus du seuil, ◐ partiel, ✗ en dessous de 20 %.
      if (d > today) return 'upcoming';
      const day = lingDayOf.get(d);
      if (day?.excluded) return 'excluded';
      const mark = day?.mark ?? '';
      return mark === 'y' ? 'done' : mark === 'o' ? 'partial' : mark === 'n' ? 'missed' : mark === 't' ? 'today' : 'out';
    }
    if (task.trackingType === 'pointage_calculation') {
      const pc = pcByDay.get(d);
      if (d > today) return 'upcoming';
      if (!pc) return d === today ? 'today' : 'missed';
      return pc.planned > 0 && pc.value >= pc.planned ? 'done' : pc.value > 0 ? 'partial' : d === today ? 'today' : 'missed';
    }
    const v = dayTotals.get(d) ?? 0;
    if (d > today) return 'upcoming';
    if (d === today) return v >= r.value && r.value > 0 ? 'done' : 'today';
    if (r.value <= 0) return v > 0 ? 'done' : 'out';
    return v >= r.value - 1e-9 ? 'done' : v > 0 ? 'partial' : 'missed';
  };
  const tone: Record<string, [string, string]> = {
    done: [p.successContainer, p.success], partial: [p.warningContainer, p.warning], missed: [p.dangerContainer ?? p.surfaceSecondary, p.danger],
    excluded: [p.surfaceSecondary, p.textMuted], upcoming: [p.surfaceSecondary, p.textSecondary], today: [p.primaryContainer, p.primary], out: ['transparent', p.textMuted],
  };
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)];
  return (
    <>
      <DateSheet task={task} date={dateOpen} rows={rows} onClose={() => setDateOpen(null)} onReport={() => router.push({ pathname: '/LingDashboardScreen', params: { taskId: task.id, page: 'history' } } as never)} />
      <View style={styles.monthBar}>
        <Press onPress={() => shift(-1)} accessibilityLabel="Mois précédent" style={styles.iconBtn}><Ionicons name="chevron-back" size={20} color={p.text} /></Press>
        <Text style={styles.h3}>{label}</Text>
        <Press onPress={() => shift(1)} accessibilityLabel="Mois suivant" style={styles.iconBtn}><Ionicons name="chevron-forward" size={20} color={p.text} /></Press>
      </View>
      <View style={styles.card}>
        <View style={styles.calGrid}>{DAYS.map((d, i) => <Text key={i} style={styles.calHead}>{d}</Text>)}
          {cells.map((d, i) => {
            if (!d) return <View key={i} style={styles.calCell} />;
            const st = stateOf(d); const [bg, fg] = tone[st];
            const ht = hourTrackingOf(task);
            const tracked = !!ht && hourTrackedOn(task, d) && d <= today && st !== 'out';
            const first = tracked ? firstOfDay(rows, d) : undefined;
            const onTime = !!(ht && first?.actualStartAt && hourStatus(delayMinutes(d, ht.time, first.actualStartAt), ht.tolerance) !== 'late');
            return <Press key={i} onPress={() => { setSel(d); if (st !== 'out') setDateOpen(d); }} accessibilityLabel={`Jour ${+d.slice(8)}`} style={[styles.calCell, { backgroundColor: bg, borderColor: d === today || d === sel ? p.primary : 'transparent', borderWidth: d === today || d === sel ? 2 : 0 }]}>
              <Text style={[styles.calNum, { color: fg, textDecorationLine: st === 'excluded' ? 'line-through' : 'none' }]}>{+d.slice(8)}</Text>
              {tracked ? <View style={{ flexDirection: 'row', gap: 3, marginTop: 2 }}>
                <View style={{ backgroundColor: (dayTotals.get(d) ?? 0) > 0 ? p.success : p.border, borderRadius: 3, height: 6, width: 6 }} />
                <View style={{ backgroundColor: onTime ? p.success : p.border, borderRadius: 3, height: 6, width: 6 }} />
              </View> : null}</Press>;
          })}</View>
      </View>
      <MonthSummary task={task} rows={rows} month={month} />
      {task.trackingType === 'pointage_calculation' ? (() => {
        const d = sel ?? today;
        const pc = pcByDay.get(d);
        if (!pc) return null;
        const kk = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
        return <View style={styles.card}>
          <Text style={styles.h3}>{formatHumanDate(d)}</Text>
          <View style={styles.line}><Text style={styles.muted}>Score</Text><Text style={styles.strong}>{kk(pc.value)} / {kk(pc.planned)}</Text></View>
          {pc.names.map((n) => <View key={n.name} style={styles.line}><Text style={styles.muted}>{n.name}</Text><Text style={[styles.strong, { color: n.state === 'done' ? p.success : n.state === 'partial' ? p.warning : p.textMuted }]}>{n.state === 'done' ? 'pointé' : n.state === 'partial' ? 'partiel' : 'non pointé'}</Text></View>)}
        </View>;
      })() : null}
      {(() => {
        const ht = hourTrackingOf(task);
        if (!ht) return null;
        const d = sel ?? today;
        if (!hourTrackedOn(task, d)) return null;
        const first = firstOfDay(rows, d);
        const delay = first?.actualStartAt ? delayMinutes(d, ht.time, first.actualStartAt) : null;
        const hm = (iso: string) => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', ' h ');
        return <View style={styles.card}>
          <Text style={styles.h3}>{formatHumanDate(d)}</Text>
          <View style={styles.line}><Text style={styles.muted}>Durée</Text><Text style={styles.strong}>{(dayTotals.get(d) ?? 0) > 0 ? `${fmtMin(dayTotals.get(d) ?? 0)} · faite` : 'pas faite'}</Text></View>
          <View style={styles.line}><Text style={styles.muted}>Exécution</Text><Text style={[styles.strong, delay != null && hourStatus(delay, ht.tolerance) === 'late' ? { color: '#B45B10' } : null]}>{first?.actualStartAt && delay != null ? `${hm(first.actualStartAt)} · ${delay <= 0 ? 'à l’heure' : `+${delay} min`}` : `prévue ${hourLabel(ht.time)}`}</Text></View>
          {first?.justification ? <View style={styles.line}><Text style={styles.muted}>Justification</Text><Text style={styles.strong}>{first.justification}</Text></View> : null}
        </View>;
      })()}
      <View style={styles.legend}>
        <Pill label={scored ? 'Validé' : 'Atteint'} tone="ok" /><Pill label="Partiel" tone="warn" /><Pill label={scored ? 'Raté' : 'Manqué'} tone="late" /><Pill label="À venir" tone="up" /><Pill label="Exclu" tone="neutral" />
      </View>
    </>
  );
}

/* ───────── Calcul list : la rangée de pages, l'historique et le calendrier de la maquette ───────── */
const SHORT_PAGES: { id: LingPage; label: string }[] = [
  { id: 'dashboard', label: 'Tableau' }, { id: 'history', label: 'Historique' }, { id: 'calendar', label: 'Calendrier' },
  { id: 'reports', label: 'Rapports' }, { id: 'settings', label: 'Réglages' },
];

function PagesStrip({ page, onPage }: { page: LingPage; onPage: (page: LingPage) => void }) {
  return (
    <View style={{ flexDirection: 'row', gap: 4, marginBottom: 6 }}>
      {SHORT_PAGES.map((x) => {
        const on = x.id === page;
        return (
          <Press key={x.id} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onPage(x.id)}
            style={{ alignItems: 'center', backgroundColor: on ? p.primaryContainer : p.surfaceSecondary, borderRadius: 8, flex: 1, paddingVertical: 6 }}>
            <Text numberOfLines={1} style={{ color: on ? p.primary : p.textMuted, fontSize: 10.5, fontWeight: '700' }}>{x.label}</Text>
          </Press>
        );
      })}
    </View>
  );
}

/** Une exécution est « à compléter » tant que sa liste n'est pas close. */
/** Séances groupées : ce que chaque sous-liste apporte (plus) ou retire (moins) sur l'ensemble. */
function groupSummary(done: Execution[]) {
  const map = new Map<string, { name: string; sign: 1 | -1; total: number; seances: number }>();
  done.forEach((e) => {
    const perExec = new Map<string, number>();
    (e.cashierItems ?? []).filter((it) => it.groupeId && !it.parentId).forEach((it) => {
      const key = it.groupeNom || it.groupeId || '—';
      const cur = map.get(key) ?? { name: it.groupeNom || 'Sous-liste', sign: (it.groupeSign ?? 1) as 1 | -1, total: 0, seances: 0 };
      cur.total += Number(it.total) || 0;
      if (!perExec.has(key)) { cur.seances += 1; perExec.set(key, 1); }
      map.set(key, cur);
    });
  });
  return [...map.values()];
}
const isGroupedExec = (e: Execution) => (e.cashierItems ?? []).some((it) => !!it.groupeId);

/** Une ligne de la maquette : pastille, titre, sous-titre, valeur, chevron — chaque ligne mène à son rapport. */
function RunLine({ tone, mark, title, sub, right, onPress, first }: { tone: 'ok' | 'wa' | 'plain'; mark: string; title: string; sub?: string; right?: React.ReactNode; onPress?: () => void; first?: boolean }) {
  const bg = tone === 'ok' ? p.success : tone === 'wa' ? p.warning : p.primaryContainer;
  const fg = tone === 'plain' ? p.primary : p.primaryText;
  return (
    <Press onPress={onPress} disabled={!onPress} style={{ alignItems: 'center', borderTopColor: p.border, borderTopWidth: first ? 0 : 1, flexDirection: 'row', gap: 10, paddingHorizontal: 12, paddingVertical: 9 }}>
      <View style={{ alignItems: 'center', backgroundColor: bg, borderRadius: 13, height: 26, justifyContent: 'center', width: 26 }}>
        <Text style={{ color: fg, fontSize: 11, fontWeight: '800' }}>{mark}</Text>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ color: p.text, fontSize: 14, fontWeight: '800' }}>{title}</Text>
        {sub ? <Text numberOfLines={1} style={{ color: p.textMuted, fontSize: 10.5, fontWeight: '600' }}>{sub}</Text> : null}
      </View>
      {right}
      {onPress ? <Text style={{ color: p.textMuted, fontSize: 15 }}>›</Text> : null}
    </Press>
  );
}

const runBox = { backgroundColor: p.surface, borderColor: p.border, borderRadius: 14, borderWidth: 1, overflow: 'hidden' as const };
const shortDate = (d: string) => formatHumanDate(d).replace(/ \d{4}$/, '');

function KpiRow({ items }: { items: { label: string; value: string; sub: string }[] }) {
  return (
    <View style={{ flexDirection: 'row', gap: 7 }}>
      {items.map((it) => (
        <KpiCell key={it.label} it={it} />
      ))}
    </View>
  );
}

function KpiCell({ it }: { it: { label: string; value: string; sub: string } }) {
  const onOrigin = useOrigin(it.label, it.value, it.sub);
  return (
        <Pressable accessibilityRole={onOrigin ? 'button' : undefined} disabled={!onOrigin} onPress={onOrigin} style={{ backgroundColor: p.surface, borderColor: p.border, borderRadius: 12, borderWidth: 1, flex: 1, paddingHorizontal: 9, paddingVertical: 8 }}>
          <Text style={{ color: p.textMuted, fontSize: 9.5, fontWeight: '700' }}>{it.label}</Text>
          <Text numberOfLines={1} style={{ color: p.text, fontSize: 16, fontWeight: '800' }}>{it.value}</Text>
          <Text numberOfLines={1} style={{ color: p.textMuted, fontSize: 9.5, fontWeight: '700' }}>{it.sub}</Text>
        </Pressable>
  );
}

function SinceReportCard({ task, rows, cta }: { task: Task; rows: Execution[]; cta?: boolean }) {
  const router = useRouter();
  const done = useMemo(() => rows.filter(isDone).filter((e) => !isIncompleteList(e)), [rows]);
  const win = useMemo(() => reportingWindow(task, done), [task, done]);
  /* Rien de « retenu » à regrouper, mais des rapports restent à envoyer (liste à compléter, brouillon…) : on propose de les ouvrir. */
  const waiting = useMemo(() => rows.filter(isDone).filter((e) => e.reportStatus !== 'sent').sort((a, b) => `${b.date}${b.createdAt ?? ''}`.localeCompare(`${a.date}${a.createdAt ?? ''}`)), [rows]);
  if (!win.covered.length) {
    if (!cta || !waiting.length) return null;
    return (
      <View style={{ backgroundColor: p.surface, borderColor: p.primary, borderRadius: 14, borderStyle: 'dashed', borderWidth: 1.5, gap: 4, padding: 12 }}>
        <Text style={{ color: p.textMuted, fontSize: 9.5, fontWeight: '800', letterSpacing: 0.7 }}>RAPPORT EN ATTENTE</Text>
        <Text style={{ color: p.text, fontSize: 14, fontWeight: '700' }}>{waiting.length} rapport{waiting.length > 1 ? 's' : ''} pas encore envoyé{waiting.length > 1 ? 's' : ''} · dernier le {shortDate(waiting[0].date)}</Text>
        <Press onPress={() => router.push({ pathname: '/reportDetail', params: { taskId: task.id, executionId: waiting[0].id } } as never)}
          style={{ alignItems: 'center', backgroundColor: p.primary, borderRadius: 12, marginTop: 6, paddingVertical: 10 }}>
          <Text style={{ color: p.primaryText, fontSize: 13, fontWeight: '800' }}>✉ Envoyer le dernier rapport</Text>
        </Press>
      </View>
    );
  }
  const n = win.covered.length;
  const u = task.valueConfig.listeDevise?.trim() ?? '';
  const latest = win.covered[win.covered.length - 1];
  return (
    <View style={{ backgroundColor: p.surface, borderColor: p.primary, borderRadius: 14, borderStyle: 'dashed', borderWidth: 1.5, gap: 4, padding: 12 }}>
      <Text style={{ color: p.textMuted, fontSize: 9.5, fontWeight: '800', letterSpacing: 0.7 }}>{win.sent ? `ENTRE LES RAPPORTS · DEPUIS LE ${shortDate(win.sent.date).toUpperCase()}` : 'DEPUIS LE DÉBUT · AUCUN RAPPORT ENVOYÉ'}</Text>
      <Text style={{ color: p.text, fontSize: 24, fontWeight: '900' }}>{win.delta >= 0 ? '+' : '−'}{formatCashierAmount(Math.abs(Math.round(win.delta)))}{u ? ` ${u}` : ''}</Text>
      <Text style={{ color: p.textMuted, fontSize: 12, fontWeight: '600' }}>{n} exécution{n > 1 ? 's' : ''} non envoyée{n > 1 ? 's' : ''}</Text>
      {cta ? (
        <Press onPress={() => router.push({ pathname: '/reportDetail', params: { taskId: task.id, executionId: latest.id, scope: 'reporting' } } as never)}
          style={{ alignItems: 'center', backgroundColor: p.primary, borderRadius: 12, marginTop: 6, paddingVertical: 10 }}>
          <Text style={{ color: p.primaryText, fontSize: 13, fontWeight: '800' }}>✉ Envoyer un rapport · {n} exécution{n > 1 ? 's' : ''}</Text>
        </Press>
      ) : null}
    </View>
  );
}

function ListCalcHistoryPage({ task, rows }: { task: Task; rows: Execution[] }) {
  const router = useRouter();
  const amount = (v: number) => formatCashierAmount(Math.round(v));
  const currency = task.valueConfig.listeDevise?.trim() ?? '';
  const sorted = useMemo(() => rows.filter(isDone).sort((a, b) => `${b.date}${b.createdAt ?? ''}`.localeCompare(`${a.date}${a.createdAt ?? ''}`)), [rows]);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const multiLists = (task.valueConfig.listeOrganisation ?? (task.valueConfig.listType === 'multiple' ? 'multiple' : 'unique')) === 'multiple';
  if (!sorted.length) return <Text style={styles.muted}>Aucune exécution pour le moment.</Text>;
  const total = sorted.reduce((n, e) => n + valueOf(task, e), 0);
  const months = new Map<string, Execution[]>();
  sorted.forEach((e) => months.set(e.date.slice(0, 7), [...(months.get(e.date.slice(0, 7)) ?? []), e]));
  const monthLabel = (key: string) => { const l = new Date(`${key}-01T12:00:00Z`).toLocaleDateString('fr-FR', { month: 'long', timeZone: 'UTC' }); return l.charAt(0).toUpperCase() + l.slice(1); };
  const current = todayKey().slice(0, 7);
  const first = sorted[sorted.length - 1].date;
  return (
    <>
      <SinceReportCard task={task} rows={rows} cta />
      <KpiRow items={[
        { label: 'Exécutions', value: String(sorted.length), sub: `depuis le ${shortDate(first)}` },
        { label: 'Total cumulé', value: amount(total), sub: currency || 'au total' },
        { label: 'Moyenne', value: amount(total / sorted.length), sub: 'par exécution' },
      ]} />
      {[...months.entries()].map(([key, list], index) => {
        const expanded = open[key] ?? (key === current || index === 0);
        return (
          <View key={key} style={{ gap: 8 }}>
            <View style={styles.sec}><Text style={styles.h3}>{monthLabel(key)}</Text>
              <Press onPress={() => setOpen((o) => ({ ...o, [key]: !expanded }))}><Text style={{ color: p.primary, fontSize: 11, fontWeight: '800' }}>{expanded ? 'Filtrer' : 'Déplier'}</Text></Press>
            </View>
            <View style={runBox}>
              {expanded ? list.map((e, i) => {
                const incomplete = isIncompleteList(e);
                const lines = e.cashierItems?.length ?? 0;
                const name = e.listeTitre ?? e.listTitle;
                const when = `${shortDate(e.date)}${e.createdAt ? ` · ${hhmm(e.createdAt)}` : ''}`;
                /* Plusieurs listes : c'est le nom de la liste qui titre la ligne. */
                return (
                  <RunLine key={e.id} first={i === 0} tone={incomplete ? 'wa' : 'ok'} mark={incomplete ? '!' : '✓'}
                    title={multiLists && name ? name : when}
                    sub={[multiLists && name ? when : name, isGroupedExec(e) ? `${new Set((e.cashierItems ?? []).map((it) => it.groupeId).filter(Boolean)).size} sous-listes · solde ${amount(valueOf(task, e))}` : lines ? `${lines} ligne${lines > 1 ? 's' : ''}` : null, incomplete ? 'Liste à compléter' : null].filter(Boolean).join(' · ') || undefined}
                    right={<Pill label={incomplete ? 'À compléter' : reportPillOf(e).label} tone={incomplete || !reportPillOf(e).ok ? 'warn' : 'ok'} />}
                    onPress={() => router.push({ pathname: '/reportDetail', params: { taskId: task.id, executionId: e.id } } as never)} />
                );
              }) : (
                <RunLine first tone="plain" mark={String(list.length)} title={`${list.length} exécution${list.length > 1 ? 's' : ''}`}
                  sub={`${amount(list.reduce((n, e) => n + valueOf(task, e), 0))}${currency ? ` ${currency}` : ''} au total`} right={<Pill label="Replié" tone="neutral" />}
                  onPress={() => setOpen((o) => ({ ...o, [key]: true }))} />
              )}
            </View>
          </View>
        );
      })}
    </>
  );
}

function ListCalcCalendarPage({ task, rows }: { task: Task; rows: Execution[] }) {
  const router = useRouter();
  const today = todayKey();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [sel, setSel] = useState<string>(today);
  const [dateOpen, setDateOpen] = useState<string | null>(null);
  const amount = (v: number) => formatCashierAmount(Math.round(v));
  const done = useMemo(() => rows.filter(isDone), [rows]);
  const byDay = useMemo(() => {
    const m = new Map<string, Execution[]>();
    done.forEach((e) => m.set(e.date, [...(m.get(e.date) ?? []), e]));
    return m;
  }, [done]);
  const first = `${month}-01`;
  const lead = (new Date(`${first}T12:00:00Z`).getUTCDay() + 6) % 7;
  const count = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 0)).getUTCDate();
  const shift = (dir: number) => { const d = new Date(`${first}T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + dir); setMonth(d.toISOString().slice(0, 7)); };
  const label = new Date(`${first}T12:00:00Z`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).toUpperCase();
  const inMonth = Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
  const kept = inMonth.filter((d) => (byDay.get(d) ?? []).some((e) => !isIncompleteList(e))).length;
  const planned = (d: string) => d > today && d >= task.startDate && d <= task.endDate && isTaskPlannedOnDate(task, d);
  const upcomingInMonth = inMonth.filter(planned).length;
  const cells: (string | null)[] = [...Array(lead).fill(null), ...inMonth];
  const upcoming = useMemo(() => {
    const out: string[] = [];
    const base = Date.parse(`${today}T12:00:00Z`);
    for (let i = 1; i <= 120 && out.length < 2; i += 1) {
      const key = new Date(base + i * 86400000).toISOString().slice(0, 10);
      if (key <= task.endDate && isTaskPlannedOnDate(task, key)) out.push(key);
    }
    return out;
  }, [task, today]);
  const naming = remembered('occurrenceNaming', task.id);
  const dayRows = byDay.get(sel) ?? [];
  const longDate = new Date(`${sel}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  return (
    <>
      <DateSheet task={task} date={dateOpen} rows={rows} onClose={() => setDateOpen(null)} onReport={() => router.push({ pathname: '/LingDashboardScreen', params: { taskId: task.id, page: 'history' } } as never)} />
      <View style={{ backgroundColor: p.surface, borderColor: p.border, borderRadius: 14, borderWidth: 1, gap: 7, paddingHorizontal: 12, paddingVertical: 10 }}>
        <View style={{ alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' }}>
          <View>
            <Text style={{ color: p.textMuted, fontSize: 9.5, fontWeight: '800', letterSpacing: 0.7 }}>{label}</Text>
            <Text style={{ color: p.textMuted, fontSize: 11.5, fontWeight: '600' }}>{kept} tenue{kept > 1 ? 's' : ''} · {upcomingInMonth} à venir</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Press onPress={() => shift(-1)} accessibilityLabel="Mois précédent"><Text style={{ color: p.textMuted, fontSize: 18 }}>‹</Text></Press>
            <Press onPress={() => shift(1)} accessibilityLabel="Mois suivant"><Text style={{ color: p.textMuted, fontSize: 18 }}>›</Text></Press>
          </View>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {DAYS.map((d, i) => <Text key={`h${i}`} style={{ color: p.textMuted, fontSize: 9.5, fontWeight: '800', textAlign: 'center', width: `${100 / 7}%` }}>{d}</Text>)}
          {cells.map((d, i) => {
            if (!d) return <View key={i} style={{ aspectRatio: 1, width: `${100 / 7}%` }} />;
            const list = byDay.get(d) ?? [];
            const incomplete = list.some(isIncompleteList);
            const held = list.length > 0 && !incomplete;
            const up = planned(d);
            const bg = held ? p.successContainer : incomplete ? p.warningContainer : p.surfaceSecondary;
            const fg = held ? p.success : incomplete ? p.warning : p.textMuted;
            return (
              <View key={i} style={{ aspectRatio: 1, padding: 2.5, width: `${100 / 7}%` }}>
                <Press onPress={() => { setSel(d); setDateOpen(d); }} accessibilityLabel={`Jour ${+d.slice(8)}`}
                  style={{ alignItems: 'center', backgroundColor: up ? 'transparent' : bg, borderColor: d === today || d === sel ? p.primary : up ? p.border : 'transparent', borderRadius: 9, borderStyle: up && d !== today && d !== sel ? 'dashed' : 'solid', borderWidth: d === today || d === sel ? 2 : 1.5, flex: 1, justifyContent: 'center' }}>
                  <Text style={{ color: fg, fontSize: 11.5, fontWeight: '700' }}>{+d.slice(8)}</Text>
                </Press>
              </View>
            );
          })}
        </View>
      </View>
      <View style={styles.sec}><Text style={styles.h3}>{longDate.charAt(0).toUpperCase() + longDate.slice(1)}</Text></View>
      <View style={runBox}>
        {dayRows.length ? dayRows.map((e, i) => {
          const incomplete = isIncompleteList(e);
          const lines = e.cashierItems?.length ?? 0;
          return (
            <RunLine key={e.id} first={i === 0} tone={incomplete ? 'wa' : 'ok'} mark={incomplete ? '!' : '✓'} title={e.listeTitre ?? e.listTitle ?? 'Exécution'}
              sub={[lines ? `${lines} ligne${lines > 1 ? 's' : ''}` : null, e.createdAt ? hhmm(e.createdAt) : null].filter(Boolean).join(' · ') || undefined}
              right={<Text style={{ color: p.text, fontSize: 14, fontWeight: '800' }}>{amount(valueOf(task, e))}</Text>}
              onPress={() => router.push({ pathname: '/reportDetail', params: { taskId: task.id, executionId: e.id } } as never)} />
          );
        }) : <View style={{ padding: 12 }}><Text style={styles.muted}>Rien ce jour-là.</Text></View>}
      </View>
      {upcoming.length ? <>
        <View style={styles.sec}><Text style={styles.h3}>À venir</Text></View>
        <View style={runBox}>
          {upcoming.map((d, i) => {
            const n = done.length + i + 1;
            const when = new Date(`${d}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' });
            return <RunLine key={d} first={i === 0} tone="plain" mark={String(+d.slice(8))} title={naming === 'date' ? when : `Séance ${n}`} sub={naming === 'date' ? undefined : when} right={<Pill label="prévue" tone="neutral" />} onPress={() => setSel(d)} />;
          })}
        </View>
      </> : null}
      <View style={{ backgroundColor: p.surface, borderColor: p.border, borderRadius: 14, borderWidth: 1, gap: 3, paddingHorizontal: 12, paddingVertical: 10 }}>
        <Text style={{ color: p.textMuted, fontSize: 9.5, fontWeight: '800', letterSpacing: 0.7 }}>LÉGENDE</Text>
        <Text style={{ color: p.textMuted, fontSize: 11.5, fontWeight: '600' }}>Vert : tenue · Orange : à compléter · Pointillé : à venir · Cerclé : aujourd’hui</Text>
      </View>
    </>
  );
}

/* ───────────────────────── Rapports ───────────────────────── */
function ReportsPage({ task, rows }: { task: Task; rows: Execution[] }) {
  const router = useRouter();
  const rep = ficheReporting(rows.map((e) => ({ id: e.id, date: e.date, value: 0, status: e.status, reportStatus: e.reportStatus, plannedTime: e.plannedTime })));
  const latest = rows.filter(isDone).sort((a, b) => `${b.date}${b.createdAt ?? ''}`.localeCompare(`${a.date}${a.createdAt ?? ''}`))[0];
  const toList = (period?: 'day' | 'week' | 'month') => router.push({ pathname: '/LingReportsScreen', params: period ? { taskId: task.id, period } : { taskId: task.id } } as never);
  const items: { icon: keyof typeof Ionicons.glyphMap; title: string; hint: string; onPress: () => void }[] = [
    { icon: 'paper-plane-outline', title: 'Rapport de suivi', hint: rep.saved ? `${rep.saved} à envoyer${task.reporting?.dueTime ? ` · exigible à ${task.reporting.dueTime}` : ''}` : 'Rien à consolider', onPress: () => router.push({ pathname: '/LingFollowReportScreen', params: { taskId: task.id } } as never) },
    { icon: 'document-text-outline', title: 'Rapport d’exécution', hint: latest ? `Dernier : ${formatHumanDate(latest.date)}` : 'Aucune exécution', onPress: () => latest ? router.push({ pathname: '/reportDetail', params: { taskId: task.id, executionId: latest.id } } as never) : toList() },
    { icon: 'sunny-outline', title: 'Rapport du jour', hint: 'Aujourd’hui', onPress: () => toList('day') },
    { icon: 'calendar-outline', title: 'Rapport de la semaine', hint: 'Semaine en cours', onPress: () => toList('week') },
    { icon: 'calendar-number-outline', title: 'Rapport du mois', hint: 'Mois en cours', onPress: () => toList('month') },
    { icon: 'flag-outline', title: 'Bilan final', hint: task.endDate ? `Fin : ${formatHumanDate(task.endDate)}` : 'À la fin du suivi', onPress: () => router.push({ pathname: '/LingFinalReportScreen', params: { taskId: task.id } } as never) },
  ];
  return (
    <>
      {task.trackingType === 'list_calculated' ? <SinceReportCard task={task} rows={rows} cta /> : null}
      <View style={styles.tiles}>
        <Tile label="Enregistrés" value={String(rep.saved)} sub="à envoyer au suivi" ok={rep.saved === 0} />
        <Tile label="Dans un suivi" value={String(rep.sent)} sub="envoyés" ok />
        <Tile label="À enregistrer" value={String(rep.awaiting + rep.draft)} sub="rapports d’exécution" ok={rep.awaiting + rep.draft === 0} />
      </View>
      <View style={[styles.card, { paddingVertical: 4 }]}>{items.map((it) => (
        <Press key={it.title} onPress={it.onPress} style={styles.line}>
          <View style={styles.rIcon}><Ionicons name={it.icon} size={19} color={p.primary} /></View>
          <View style={{ flex: 1 }}><Text style={styles.strong}>{it.title}</Text><Text style={styles.muted}>{it.hint}</Text></View>
          <Ionicons name="chevron-forward" size={16} color={p.textMuted} />
        </Press>
      ))}</View>
    </>
  );
}

/* ───────────────────────── Paramétrage ───────────────────────── */
/**
 * Les réglages propres à cette Ling, du plus utilisé au moins utilisé.
 * Deux par rangée : on voit tout sans faire défiler.
 */
/** La répétition, lue sur les sept prochains jours : c'est ce que la personne constate. */
function describeTaskFrequency(task: Task): string {
  let planned = 0;
  const base = Date.parse(`${todayKey()}T12:00:00Z`);
  for (let i = 0; i < 7; i += 1) {
    const key = new Date(base + i * 86400000).toISOString().slice(0, 10);
    if (isTaskPlannedOnDate(task, key)) planned += 1;
  }
  if (planned >= 7) return 'Tous les jours';
  if (planned === 0) return 'Aucune occurrence cette semaine';
  return `${planned} jour${planned > 1 ? 's' : ''} par semaine`;
}

function specificRows(task: Task): [string, string][] {
  const unit = unitOf(task);
  const cfg = task.valueConfig ?? {};
  const target = Math.max(0, task.targetValue || 0);
  const common: [string, string][] = [
    ['PÉRIODE', `${formatHumanDate(task.startDate)} → ${formatHumanDate(task.endDate)}`],
    ['RÉPÉTITION', describeTaskFrequency(task)],
    ['RAPPEL', task.executionTime || 'Aucun'],
    ['RAPPORT', ({ daily: 'Chaque jour', weekly: 'Chaque semaine', monthly: 'Chaque mois', none: 'Aucun' } as Record<string, string>)[task.reporting?.frequency ?? ''] ?? (task.reporting?.frequency || 'À chaque exécution')],
  ];
  if (task.trackingType === 'list_calculated') {
    const saved = cfg.listeReference;
    const reference = saved && saved !== 'aucune' ? saved : (target > 0 ? 'objectif' : 'aucune');
    const organisation = (cfg.listeOrganisation ?? (cfg.listType === 'multiple' ? 'multiple' : 'unique')) === 'multiple'
      ? 'Plusieurs listes'
      : 'Liste unique';
    return [
      ['LE REPÈRE', reference === 'aucune' ? 'Aucun' : `${reference === 'budget' ? 'Budget' : 'Objectif'} ${formatCashierAmount(target)}${cfg.listeDevise?.trim() ? ` ${cfg.listeDevise.trim()}` : ''}`],
      ['DEVISE', cfg.listeDevise?.trim() || 'Aucune'],
      ['ORGANISATION', organisation],
      ...(organisation === 'Plusieurs listes' && cfg.listeGroupesAutorises !== false ? [['GROUPAGE', 'Sous-listes autorisées'] as [string, string]] : []),
      ['LA LIGNE', 'Montant ou Qté × prix'],
      ['NOM DES OCCURRENCES', remembered('occurrenceNaming', task.id) === 'date' ? 'La date' : remembered('occurrenceNaming', task.id) === 'free' ? 'Libre' : 'Séance N'],
      ...common,
      ['AFFICHAGE DE L’EXÉCUTION', `Saisie ${remembered('entryPosition', task.id) === 'bottom' ? 'en bas' : 'en haut'} · ${remembered('zoneShows', task.id) === 'solde' ? 'solde' : remembered('zoneShows', task.id) === 'both' ? 'total et solde' : 'total'}`],
    ];
  }
  return [
    ['TYPE', getTrackingTypeLabel(task.trackingType)],
    ['OBJECTIF', `${fmt(target)}${unit ? ' ' + unit : ''}`],
    ...common,
  ];
}

function SettingsPage({ task }: { task: Task }) {
  const router = useRouter();
  const unit = unitOf(task);
  const rules = task.scheduleRules ?? [];
  const [form, setForm] = useState<null | 'exception' | 'exclusion'>(null);
  const [advanced, setAdvanced] = useState(false);
  const [busy, setBusy] = useState(false);
  const save = async (next: ScheduleRule[], log: RuleLogEntry) => {
    setBusy(true);
    try { await updateTaskScheduleRules(task.id, next, log); } catch (e) { Alert.alert('Enregistrement impossible', e instanceof Error ? e.message : 'Réessayez.'); } finally { setBusy(false); }
  };
  const summary: [string, string][] = [
    ['Type', getTrackingTypeLabel(task.trackingType)],
    ['Objectif', `${fmt(task.targetValue || 0)}${unit ? ' ' + unit : ''}`],
    ['Période', `${formatHumanDate(task.startDate)} → ${formatHumanDate(task.endDate)}`],
    ...(task.executionTime ? [['Horaire', task.executionTime] as [string, string]] : []),
    ['Rapport', task.reporting?.frequency || 'À chaque exécution'],
    ['Rappels', task.reminders?.length ? `${task.reminders.length} rappel(s)` : 'Aucun'],
  ];
  const rowsSpecific = specificRows(task);
  return (
    <>
      <View style={styles.sec}><Text style={styles.h3}>Propres à cette Ling</Text><Text style={styles.muted}>dans l’ordre du besoin</Text></View>
      <View style={styles.paramGrid}>
        {rowsSpecific.map(([k, v]) => (
          <Press key={k} accessibilityRole="button" onPress={() => router.push(settingsRoute(task) as never)} style={styles.paramCell}>
            <Text style={styles.paramLabel} numberOfLines={1}>{k}</Text>
            <Text style={styles.paramValue} numberOfLines={1}>{v}</Text>
          </Press>
        ))}
      </View>
      <View style={styles.addRow}>
        <Press accessibilityRole="button" onPress={() => setAdvanced((v) => !v)} style={[styles.addBtn, styles.addBtnAlt, { flex: 1 }]}>
          <Ionicons name="options-outline" size={17} color={p.primary} />
          <Text style={[styles.addText, { color: p.primary }]}>{advanced ? 'Masquer l’avancé' : 'Avancé'}</Text>
        </Press>
        <Press accessibilityRole="button" onPress={() => router.push(settingsRoute(task) as never)} style={[styles.addBtn, { flex: 1 }]}>
          <Ionicons name="refresh-outline" size={17} color={p.primaryText} />
          <Text style={styles.addText}>Reprendre le parcours</Text>
        </Press>
      </View>
      {!advanced ? null : <>
      <View style={styles.sec}><Text style={styles.h3}>Exceptions et exclusions</Text></View>
      <Text style={[styles.muted, { marginBottom: 8 }]}>Une exclusion retire une période du suivi. Une exception change la valeur attendue pendant une période. La règle la plus haute est prioritaire.</Text>
      <View style={styles.addRow}>
        <Press accessibilityRole="button" onPress={() => setForm('exception')} style={[styles.addBtn, { flex: 1 }]}><Ionicons name="swap-vertical-outline" size={17} color={p.primaryText} /><Text style={styles.addText}>Exception</Text></Press>
        <Press accessibilityRole="button" onPress={() => setForm('exclusion')} style={[styles.addBtn, styles.addBtnAlt, { flex: 1 }]}><Ionicons name="remove-circle-outline" size={17} color={p.primary} /><Text style={[styles.addText, { color: p.primary }]}>Exclusion</Text></Press>
      </View>
      <View style={[styles.card, { paddingVertical: 4 }]}>
        {rules.length === 0 ? <Text style={[styles.muted, { paddingVertical: 14 }]}>Aucune règle particulière : la fréquence principale s’applique tous les jours.</Text> : rules.map((r, i) => (
          <View key={r.id} style={styles.rule}>
            <View style={styles.prio}><Text style={styles.prioText}>{i + 1}</Text></View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.strong}>{describeRule(r, unit, formatHumanDate)}</Text>
              {r.label ? <Text style={styles.muted}>{r.label}</Text> : null}
              <Text style={styles.muted}>{i === 0 ? 'Priorité maximale' : i === rules.length - 1 ? 'Priorité minimale' : 'Priorité ' + (i + 1)}</Text>
            </View>
            <Press accessibilityLabel="Monter la priorité" disabled={i === 0 || busy} onPress={() => save(moveRule(rules, r.id, -1), { at: new Date().toISOString(), action: 'reorder', ruleId: r.id, summary: 'Priorité augmentée' })} style={styles.iconBtn}><Ionicons name="arrow-up" size={18} color={i === 0 ? p.border : p.text} /></Press>
            <Press accessibilityLabel="Baisser la priorité" disabled={i === rules.length - 1 || busy} onPress={() => save(moveRule(rules, r.id, 1), { at: new Date().toISOString(), action: 'reorder', ruleId: r.id, summary: 'Priorité diminuée' })} style={styles.iconBtn}><Ionicons name="arrow-down" size={18} color={i === rules.length - 1 ? p.border : p.text} /></Press>
            <Press accessibilityLabel="Supprimer la règle" disabled={busy} onPress={() => Alert.alert('Supprimer cette règle ?', 'Le passé reste inchangé. L’opération est enregistrée dans le journal.', [{ text: 'Annuler', style: 'cancel' }, { text: 'Supprimer', style: 'destructive', onPress: () => void save(rules.filter((x) => x.id !== r.id), { at: new Date().toISOString(), action: 'delete', ruleId: r.id, summary: describeRule(r, unit, formatHumanDate) }) }])} style={styles.iconBtn}><Ionicons name="trash-outline" size={18} color={p.danger} /></Press>
          </View>
        ))}
      </View>
      {task.scheduleRulesLog?.length ? <>
        <View style={styles.sec}><Text style={styles.h3}>Journal des modifications</Text></View>
        <View style={[styles.card, { paddingVertical: 4 }]}>{task.scheduleRulesLog.slice(-5).reverse().map((l, i) => (
          <View key={i} style={styles.sumRow}><Text style={[styles.muted, { flex: 1 }]} numberOfLines={2}>{({ create: 'Ajout', update: 'Modification', delete: 'Suppression', reorder: 'Priorité' } as const)[l.action]} · {l.summary}</Text><Text style={styles.muted}>{formatHumanDate(l.at.slice(0, 10))}</Text></View>
        ))}</View>
      </> : null}
      {form ? <RuleForm kind={form} task={task} rules={rules} unit={unit} onClose={() => setForm(null)}
        onSave={async (rule) => { await save(addRule(rules, rule), { at: new Date().toISOString(), action: 'create', ruleId: rule.id, summary: describeRule(rule, unit, formatHumanDate) }); setForm(null); }} /> : null}
      </>}
    </>
  );
}

function RuleForm({ kind, task, rules, unit, onClose, onSave }: { kind: 'exception' | 'exclusion'; task: Task; rules: ScheduleRule[]; unit: string; onClose: () => void; onSave: (r: ScheduleRule) => Promise<void> }) {
  const tomorrow = addDays(todayKey(), 1);
  const [start, setStart] = useState(tomorrow);
  const [end, setEnd] = useState(tomorrow);
  const [value, setValue] = useState('');
  const [days, setDays] = useState<number[]>([]);
  const [react, setReact] = useState(false);
  const [label, setLabel] = useState('');
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<'periode' | 'valeur' | 'apercu'>('periode');
  const draft: ScheduleRule = { id: `r_${Date.now().toString(36)}`, kind, startDate: start, endDate: end, weekdays: days.length ? days : undefined, value: kind === 'exception' ? Number(value.replace(',', '.')) : undefined, reactivate: kind === 'exception' ? react : undefined, label: label.trim() || undefined, createdAt: new Date().toISOString() };
  const check = validateRule({ kind, startDate: start, endDate: end, value: draft.value }, new Date(), task.startDate, task.endDate);
  const overlaps = check.ok ? findOverlaps(rules, draft) : [];
  const preview = check.ok ? Array.from({ length: Math.min(7, Math.round((Date.parse(`${end}T12:00:00Z`) - Date.parse(`${start}T12:00:00Z`)) / 86400000) + 1) }, (_, i) => {
    const d = addDays(start, i);
    const main = getRhythmDailyTarget(task);
    return { d, r: resolveDay(addRule(rules, draft), d, main), before: resolveDay(rules, d, main).value };
  }) : [];
  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.scrim} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={() => undefined}>
          <View style={styles.grab} />
          <Text style={styles.sheetTitle}>{kind === 'exception' ? 'Nouvelle exception' : 'Nouvelle exclusion'}</Text>
          <ScrollView style={{ maxHeight: 470 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 10, paddingBottom: 8 }}>
            <View accessibilityRole="tablist" style={styles.formTabs}>
              {(kind === 'exception' ? [['periode', 'Période'], ['valeur', 'Valeur'], ['apercu', 'Aperçu']] : [['periode', 'Période'], ['apercu', 'Aperçu']] as const).map(([id, l]) => (
                <Press key={id} accessibilityRole="tab" accessibilityState={{ selected: tab === id }} onPress={() => setTab(id as typeof tab)} style={[styles.formTab, tab === id && styles.formTabOn]}>
                  <Text style={[styles.formTabText, tab === id && { color: p.primaryText }]}>{l}</Text></Press>))}
            </View>
            {tab === 'periode' ? <Text style={styles.muted}>{kind === 'exception' ? 'Change la valeur attendue pendant une période. La plus récente est prioritaire.' : 'Retire cette période du suivi : aucun attendu, aucun retard.'}</Text> : null}
            {tab === 'periode' ? <><View style={styles.formRow}>
              <View style={{ flex: 1 }}><Text style={styles.label}>Début</Text><DateInput accessibilityLabel="Date de début" value={start} onChangeText={setStart} placeholderTextColor={p.textMuted} style={styles.input} /></View>
              <View style={{ flex: 1 }}><Text style={styles.label}>Fin</Text><DateInput accessibilityLabel="Date de fin" value={end} onChangeText={setEnd} placeholderTextColor={p.textMuted} style={styles.input} /></View>
            </View>
            <View><Text style={styles.label}>Jours concernés (aucun = tous)</Text>
              <View style={styles.formRow}>{DAYS.map((d, i) => { const idx = DAY_IDX[i]; const on = days.includes(idx);
                return <Press key={i} accessibilityState={{ selected: on }} onPress={() => setDays(on ? days.filter((x) => x !== idx) : [...days, idx])} style={[styles.dayChip, on && styles.dayChipOn]}><Text style={[styles.dayChipText, on && { color: p.primaryText }]}>{d}</Text></Press>; })}</View></View>
            <View><Text style={styles.label}>Libellé (facultatif)</Text><TextInput accessibilityLabel="Libellé" value={label} onChangeText={setLabel} placeholder="ex. Vacances" placeholderTextColor={p.textMuted} style={styles.input} /></View></> : null}
            {kind === 'exception' && tab === 'valeur' ? <>
              <View><Text style={styles.label}>Valeur attendue par jour{unit ? ` (${unit})` : ''}</Text>
                <TextInput accessibilityLabel="Valeur attendue par jour" value={value} onChangeText={setValue} keyboardType="decimal-pad" placeholder="ex. 10" placeholderTextColor={p.textMuted} style={styles.input} /></View>
              <View style={styles.switchRow}><View style={{ flex: 1 }}><Text style={styles.strong}>Réactive une période exclue</Text><Text style={styles.muted}>Ex. lire un dimanche exclu.</Text></View><Switch value={react} onValueChange={setReact} trackColor={{ true: p.primary, false: p.border }} /></View>
            </> : null}
            {!check.ok ? <Text style={styles.error}>{check.error}</Text> : null}
            {tab === 'apercu' && overlaps.length ? <View style={styles.warn}><Text style={styles.warnTitle}>Chevauchement détecté</Text>
              <Text style={styles.muted}>Cette règle recoupe {overlaps.length} règle{overlaps.length > 1 ? 's' : ''} existante{overlaps.length > 1 ? 's' : ''} :</Text>
              {overlaps.map((r) => <Text key={r.id} style={styles.muted}>• {describeRule(r, unit, formatHumanDate)}</Text>)}
              <Text style={styles.muted}>Elle sera prioritaire par défaut. Vous pourrez changer l’ordre ensuite.</Text></View> : null}
            {tab === 'apercu' && preview.length ? <View><Text style={styles.label}>Valeurs attendues avant de confirmer</Text>
              {preview.map(({ d, r, before }) => <View key={d} style={styles.sumRow}><Text style={styles.muted}>{formatHumanDate(d)}</Text>
                <Text style={styles.strong}>{fmt(before)} → {fmt(r.value)}{unit ? ' ' + unit : ''} · {r.source === 'exclusion' ? 'exclu' : r.source === 'exception' ? 'exception' : 'fréquence principale'}</Text></View>)}</View> : null}
          </ScrollView>
          <Press accessibilityRole="button" disabled={!check.ok || saving} onPress={async () => { setSaving(true); try { await onSave(draft); } finally { setSaving(false); } }} style={[styles.ctaBtn, (!check.ok || saving) && { opacity: 0.45 }]}>
            <Text style={styles.ctaText}>{saving ? 'Enregistrement…' : 'Confirmer'}</Text></Press>
          <Press accessibilityRole="button" onPress={onClose} style={styles.ghost}><Text style={styles.ghostText}>Annuler</Text></Press>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: p.background, flex: 1 },
  pagerDots: { alignItems: 'center', flexDirection: 'row', gap: 10, paddingHorizontal: 18, paddingBottom: 6 },
  pagerDot: { color: p.textMuted, fontSize: 12, fontWeight: '700' },
  pagerDotOn: { color: p.primary },
  pagerHint: { color: p.textMuted, fontSize: 12, marginLeft: 'auto' },
  center: { alignItems: 'center', justifyContent: 'center' },
  content: { gap: 10, paddingHorizontal: 14, paddingTop: 2 },
  card: { backgroundColor: p.surface, borderColor: p.border, borderRadius: shape.card, borderWidth: 1, padding: 14, ...cardLook(1) },
  hero: { alignItems: 'center', flexDirection: 'row', gap: 12 },
  k: { color: p.textMuted, fontSize: 12.5, fontWeight: '600' },
  muted: { color: p.textMuted, fontSize: 13 },
  big: { color: p.text, fontSize: 30, fontWeight: '800', letterSpacing: -0.6 },
  bigSub: { color: p.textMuted, fontSize: 16, fontWeight: '700' },
  tiles: { flexDirection: 'row', gap: 8 },
  tile: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 18, borderWidth: 1, flex: 1, gap: 2, minWidth: 0, padding: 10 },
  tileValue: { color: p.text, fontSize: 19, fontWeight: '800' },
  tileSub: { fontSize: 12, fontWeight: '700' },
  paramCell: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 12, borderWidth: 1, flexBasis: '48%', flexGrow: 1, gap: 2, paddingHorizontal: 10, paddingVertical: 9 },
  paramGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 8 },
  paramLabel: { color: p.textMuted, fontSize: 9.5, fontWeight: '700', letterSpacing: 0.6 },
  paramValue: { color: p.text, fontSize: 13, fontWeight: '800' },
  sec: { alignItems: 'baseline', flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  h3: { color: p.text, fontSize: 15, fontWeight: '800' },
  tabChip: { borderColor: p.border, borderRadius: 18, borderWidth: 1.5, maxWidth: 200, paddingHorizontal: 12, paddingVertical: 7 },
  tabChipOn: { backgroundColor: p.primaryContainer, borderColor: p.primary },
  tabChipText: { color: p.textMuted, fontSize: 13, fontWeight: '700' },
  link: { color: p.primary, fontSize: 13, fontWeight: '800', minHeight: 36, paddingTop: 8 },
  line: { alignItems: 'center', borderBottomColor: p.border, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', gap: 10, minHeight: 56, paddingVertical: 8 },
  strong: { color: p.text, fontSize: 14, fontWeight: '700' },
  bars: { alignItems: 'flex-end', flexDirection: 'row', gap: 6, height: 70 },
  bar: { borderRadius: 5, flex: 1 },
  cta: { backgroundColor: p.background, bottom: 0, left: 0, paddingHorizontal: 14, paddingTop: 10, position: 'absolute', right: 0 },
  ctaBtn: { alignItems: 'center', backgroundColor: p.primary, borderRadius: shape.control, flexDirection: 'row', gap: 6, justifyContent: 'center', minHeight: 54 },
  ctaText: { color: p.primaryText, fontSize: 16, fontWeight: '800' },
  monthBar: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  iconBtn: { alignItems: 'center', height: 44, justifyContent: 'center', width: 44 },
  calGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  calHead: { color: p.textMuted, fontSize: 12, fontWeight: '700', textAlign: 'center', width: '14.2857%', paddingBottom: 6 },
  calCell: { alignItems: 'center', aspectRatio: 1, borderRadius: 12, justifyContent: 'center', margin: 0, width: '14.2857%' },
  calNum: { fontSize: 13, fontWeight: '700' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  rIcon: { alignItems: 'center', backgroundColor: p.primaryContainer, borderRadius: 13, height: 40, justifyContent: 'center', width: 40 },
  sumRow: { alignItems: 'center', flexDirection: 'row', gap: 10, justifyContent: 'space-between', minHeight: 40 },
  ghost: { alignItems: 'center', borderColor: p.border, borderRadius: shape.control, borderWidth: 1, justifyContent: 'center', marginTop: 10, minHeight: 48 },
  ghostText: { color: p.primary, fontSize: 14, fontWeight: '800' },
  addRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  addBtn: { alignItems: 'center', backgroundColor: p.primary, borderRadius: shape.control, flexDirection: 'row', gap: 6, justifyContent: 'center', minHeight: 48 },
  addBtnAlt: { backgroundColor: p.primaryContainer },
  addText: { color: p.primaryText, fontSize: 14, fontWeight: '800' },
  rule: { alignItems: 'center', borderBottomColor: p.border, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', gap: 6, minHeight: 64, paddingVertical: 8 },
  prio: { alignItems: 'center', backgroundColor: p.primaryContainer, borderRadius: 12, height: 28, justifyContent: 'center', width: 28 },
  prioText: { color: p.primary, fontSize: 13, fontWeight: '800' },
  formTabs: { backgroundColor: p.surfaceSecondary ?? p.background, borderRadius: 14, flexDirection: 'row', gap: 4, padding: 4 },
  formTab: { alignItems: 'center', borderRadius: 11, flex: 1, justifyContent: 'center', minHeight: 40 },
  formTabOn: { backgroundColor: p.primary },
  formTabText: { color: p.textMuted, fontSize: 13.5, fontWeight: '800' },
  scrim: { backgroundColor: p.scrim, flex: 1, justifyContent: 'flex-end' },
  sheet: { backgroundColor: p.surface, borderTopLeftRadius: shape.sheet, borderTopRightRadius: shape.sheet, gap: 8, padding: 16, paddingBottom: 24 },
  grab: { alignSelf: 'center', backgroundColor: p.border, borderRadius: 3, height: 5, width: 40 },
  sheetTitle: { color: p.text, fontSize: 19, fontWeight: '800' },
  formRow: { flexDirection: 'row', gap: 8 },
  label: { color: p.textSecondary, fontSize: 13, fontWeight: '700', marginBottom: 5 },
  input: { backgroundColor: p.background, borderColor: p.border, borderRadius: 14, borderWidth: 1.5, color: p.text, fontSize: 20, fontWeight: '700', minHeight: 60, paddingHorizontal: 12 },
  dayChip: { alignItems: 'center', backgroundColor: p.surfaceSecondary, borderRadius: 14, flex: 1, justifyContent: 'center', minHeight: 44 },
  dayChipOn: { backgroundColor: p.primary },
  dayChipText: { color: p.textSecondary, fontSize: 14, fontWeight: '800' },
  switchRow: { alignItems: 'center', flexDirection: 'row', gap: 10 },
  error: { color: p.danger, fontSize: 13, fontWeight: '700' },
  warn: { backgroundColor: p.warningContainer, borderRadius: 14, gap: 3, padding: 12 },
  warnTitle: { color: p.warning, fontSize: 14, fontWeight: '800' },
});


export default function LingDashboardScreen() {
  const { taskId, page } = useLocalSearchParams<{ taskId: string; page?: string }>();
  return <SimpleGate kind="dashboard" taskId={taskId} enabled={!page || page === 'dashboard'}><LingDashboardScreenOriginal /></SimpleGate>;
}
