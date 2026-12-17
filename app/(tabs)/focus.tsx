import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FocusButton, FocusDetails } from '@/components/FocusLayout';
import { useAuth } from '@/providers/AuthProvider';
import { subscribeReceivedGroupInvites, type ReceivedGroupInvite } from '@/services/groupsService';
import { getLingDrafts, type LingDraft } from '@/services/lingDrafts';
import { subscribeProgramSessions } from '@/services/programSessionsService';
import { saveTask, subscribeAllExecutions, subscribeTasks } from '@/services/tasksService';
import { activePalette as palette } from '@/utils/activePalette';
import { classifyDailyTasks } from '@/utils/dailyProgress';
import { dateToKey, formatPickerDate, formatTimeLabel } from '@/utils/date';
import { taskPlanningSlots } from '@/utils/dailyProgress';
import { calculateDayScore, defaultDayScoreSettings } from '@/utils/dayScore';
import { subscribeDayScoreSettings } from '@/services/dailyReportService';
import { dayFocusActions, type DayFocusAction } from '@/utils/dayFocus';
import { executionRoute } from '@/utils/executionNavigation';
import { focusSchedule, formatFocusCountdown, nextFocusDate, parseSpontaneousLing } from '@/utils/focusInbox';
import { logAppError } from '@/utils/logger';
import { programScheduledStart, type ProgramSessionV2 } from '@/utils/reformV2';
import { createEmptyTaskForm, getTrackingTypeLabel, isTaskActiveOnDate, type Execution, type Task } from '@/utils/types';

import { cardLook } from '@/components/kit/elevation';
type AgendaAction = DayFocusAction & { date: string };

export default function FocusScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const uid = user?.uid;
  const [tasks, setTasks] = useState<Task[]>([]);
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [programs, setPrograms] = useState<Record<string, ProgramSessionV2[]>>({});
  const [invites, setInvites] = useState<ReceivedGroupInvite[]>([]);
  const [seenShares, setSeenShares] = useState<string[]>([]);
  const [drafts, setDrafts] = useState<LingDraft[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [inviteError, setInviteError] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [daySettings, setDaySettings] = useState(defaultDayScoreSettings);
  useEffect(() => uid ? subscribeDayScoreSettings(setDaySettings) : undefined, [uid]);
  const [showAllUpcoming, setShowAllUpcoming] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const saveLock = useRef(false);

  useFocusEffect(useCallback(() => {
    if (!uid) return;
    let live = true;
    const tick = () => setNow(new Date());
    tick();
    const ticker = setInterval(tick, 1000);
    void getLingDrafts(uid).then((items) => { if (live) setDrafts(items); }).catch(() => {});
    void AsyncStorage.getItem('@ling_focus_seen:' + uid).then((raw) => {
      if (live) setSeenShares(raw ? JSON.parse(raw) : []);
    }).catch(() => {});
    return () => { live = false; clearInterval(ticker); };
  }, [uid]));

  useEffect(() => {
    setTasks([]);
    setExecutions([]);
    setInvites([]);
    setLoading(true);
    setLoadError(false);
    setInviteError(false);
    if (!uid) return;
    const canLoad = () => { setLoadError(false); setLoading(false); };
    const fail = (error: Error) => {
      logAppError('FocusScreen', error);
      setLoadError(true);
      setLoading(false);
    };
    const stopTasks = subscribeTasks((items) => { setTasks(items); canLoad(); }, fail);
    const stopExecutions = subscribeAllExecutions(setExecutions, fail);
    const stopInvites = subscribeReceivedGroupInvites(setInvites, (error) => {
      logAppError('FocusScreen.invites', error);
      setInviteError(true);
    });
    return () => { stopTasks(); stopExecutions(); stopInvites(); };
  }, [uid]);

  const ownedOrWritable = useMemo(() => tasks.filter((task) => !task.archived &&
    task.status !== 'completed' && task.engagementState !== 'ended' && task.engagementState !== 'suspended' &&
    task.trackingType !== 'combination' &&
    (task.ownerId === uid || task.sharedWithWriteEmails?.includes(user?.email?.trim().toLowerCase() ?? ''))),
  [tasks, uid, user?.email]);

  const programIds = JSON.stringify(ownedOrWritable.filter((task) => task.trackingType === 'program').map((task) => task.id).sort());
  useEffect(() => {
    setPrograms({});
    if (!uid) return;
    const stops = (JSON.parse(programIds) as string[]).map((id) => subscribeProgramSessions(id,
      (items) => setPrograms((current) => ({ ...current, [id]: items })),
      (error) => logAppError('FocusScreen.program', error)));
    return () => stops.forEach((stop) => stop());
  }, [programIds, uid]);

  const today = dateToKey(now);
  const todayTasks = useMemo(() => ownedOrWritable.filter((task) => isTaskActiveOnDate(task, today)), [ownedOrWritable, today]);
  const todayActions = useMemo(() => dayFocusActions(classifyDailyTasks(todayTasks, executions, now), executions, programs, now)
    .map((item) => ({ ...item, date: today })), [todayTasks, executions, programs, now, today]);
  const futureActions = useMemo(() => ownedOrWritable.flatMap((task): AgendaAction[] => {
    if (task.trackingType === 'program') {
      return (programs[task.id] ?? []).filter((session) => session.date > today &&
        !session.actualStartAt && !['done', 'reported', 'cancelled'].includes(session.status)).map((session) => ({
        task, date: session.date, sessionId: session.id, scheduled: programScheduledStart(session), rank: 3,
        label: 'Voir la séance', reason: session.title + ' · ' + formatTimeLabel(session.startTime),
      }));
    }
    const date = nextFocusDate(task, today);
    if (!date) return [];
    const times = taskPlanningSlots(task,date).map((slot)=>slot.time);
    return (times.length ? times : ['']).map((time) => ({
      task, date, rank: 3, scheduled: focusSchedule(date, time), plannedTime: time || undefined,
      reason: time ? formatTimeLabel(time) : 'Toute la journée', label: 'Voir la Ling',
    }));
  }), [ownedOrWritable, programs, today]);
  const overdue = useMemo(() => ownedOrWritable.flatMap((task): AgendaAction[] => {
    if (task.trackingType !== 'execution' || task.reporting.frequency !== 'once' || Object.keys(task.calendarMoves??{}).length>0 ||
      !task.startDate || !task.endDate || task.endDate >= today) return [];
    if (executions.some((item) => item.taskId === task.id && (item.status === 'done' || item.status === 'not_done'))) return [];
    return [{ task, date: task.startDate, rank: 2, scheduled: focusSchedule(task.startDate),
      reason: 'Prévue le ' + formatPickerDate(task.startDate), label: 'Déclarer le résultat' }];
  }), [ownedOrWritable, executions, today]);
  const minute = Math.floor(now.getTime() / 60000);
  const impacts = useMemo(() => new Map(calculateDayScore(todayTasks, executions.filter((row) => row.ownerId === uid), today, daySettings,
    new Date(minute * 60000), programs).entries.filter((entry) => entry.expected > 0).map((entry) => [entry.taskId, entry.impact])),
    [todayTasks, executions, today, minute, programs, daySettings, uid]);
  const immediate = [...todayActions.filter((item) => item.rank !== 3), ...overdue].sort((a,b) => a.rank - b.rank ||
    (impacts.get(b.task.id) ?? 0) - (impacts.get(a.task.id) ?? 0) || a.scheduled - b.scheduled);
  const upcoming = [...todayActions.filter((item) => item.rank === 3), ...futureActions]
    .sort((a, b) => a.scheduled - b.scheduled || a.task.title.localeCompare(b.task.title));
  const unscheduled = ownedOrWritable.filter((task) => !task.startDate && !task.endDate && task.trackingType !== 'program' &&
    !(task.reporting.frequency === 'once' &&
      executions.some((item) => item.taskId === task.id && (item.status === 'done' || item.status === 'not_done'))));
  const shares = tasks.filter((task) => task.ownerId !== uid && !task.archived && !seenShares.includes(task.id) &&
    !invites.some((invite) => invite.groupId === task.groupId));
  const proposal = parseSpontaneousLing(text, today);

  const openAction = (item: AgendaAction) => {
    const { task, sessionId, plannedTime, date, rank } = item;
    if (sessionId) {
      router.push({ pathname: '/ProgramSessionsScreen', params: { taskId: task.id, sessionId,
        ...((rank === 1 || rank === 2) ? { panel: 'start' } : {}) } });
    } else if (rank === 3 && (date !== today || task.trackingType === 'execution')) {
      router.push({ pathname: '/TaskDetailParamScreen', params: { taskId: task.id } });
    } else if (task.trackingType === 'execution') {
      router.push({ pathname: '/TaskDetailParamScreen', params: { taskId: task.id, tab: 'graphs',
        openExecution: '1', smartDate: date, plannedTime } });
    } else {
      router.push(executionRoute(task, { openExecution: true, smartDate: date }) as never);
    }
  };

  const createSpontaneous = async () => {
    if (!proposal.title || saveLock.current) return;
    saveLock.current = true;
    setSaving(true);
    setSaveError('');
    try {
      await saveTask({
        ...createEmptyTaskForm(), title: proposal.title, trackingType: 'execution', targetValue: '1',
        startDate: proposal.date, endDate: proposal.date, executionTime: proposal.time,
        executionPreciseTimeEnabled: !!proposal.time, executionTimes: proposal.time,
        simpleValueMode: 'number', status: 'planned', reportingFrequency: 'once', reportingFrequencyPreset: 'custom',
      });
      setComposerOpen(false);
      setText('');
    } catch (error) {
      logAppError('FocusScreen.createSpontaneous', error);
      setSaveError('Enregistrement impossible. Réessayez.');
    } finally {
      setSaving(false);
      saveLock.current = false;
    }
  };

  const openShare = (task: Task) => {
    const next = [...seenShares, task.id];
    setSeenShares(next);
    if (uid) void AsyncStorage.setItem('@ling_focus_seen:' + uid, JSON.stringify(next)).catch(() => {});
    router.push({ pathname: '/TaskDetailParamScreen', params: { taskId: task.id } });
  };

  const renderAction = (item: AgendaAction, featured = false) => (
    <View key={[item.task.id, item.date, item.sessionId ?? item.plannedTime ?? ''].join(':')} style={[styles.card, featured && styles.featured]}>
      {item.rank === 3 ? <Text style={[styles.meta, featured && styles.countdown]}>
        {'Dans ' + formatFocusCountdown(item.scheduled, now.getTime())}
      </Text> : null}
      <Text style={styles.name}>{item.task.title}</Text>
      <Text style={styles.meta}>
        {item.date !== today && item.rank === 3 ? formatPickerDate(item.date) + ' · ' : ''}{item.reason}
      </Text>
      {item.rank !== 3 && (impacts.get(item.task.id) ?? 0) >= 1 ? <Text style={styles.meta}>
        {'Écart sur le bilan · ' + new Intl.NumberFormat('fr-FR', {maximumFractionDigits:1}).format(impacts.get(item.task.id) ?? 0) + ' points de %'}</Text> : null}
      <FocusButton primary={featured} label={item.label} onPress={() => openAction(item)} />
    </View>
  );

  return <SafeAreaView style={styles.page} edges={['top', 'left', 'right']}>
    <View style={styles.header}>
      <Text style={styles.title} accessibilityRole="header">Focus</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Ajouter une Ling" onPress={() => { setSaveError(''); setComposerOpen(true); }}
        style={({ pressed }) => [styles.addButton, pressed && styles.pressed]}>
        <Ionicons name="add" size={21} color={palette.background} />
        <Text style={styles.addText}>Ling spontanée</Text>
      </Pressable>
    </View>
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      {loading ? <Text style={styles.meta}>Chargement des actions…</Text> : null}
      {loadError ? <Text style={styles.meta}>Certaines actions n’ont pas pu être chargées.</Text> : null}
      {upcoming[0] ? <View style={styles.section}>
        <Text style={styles.sectionTitle} accessibilityRole="header">Prochaine action</Text>
        {renderAction(upcoming[0], true)}
      </View> : null}
      {immediate.length ? <View style={styles.section}>
        <Text style={styles.sectionTitle} accessibilityRole="header">À traiter maintenant</Text>
        {immediate.map((item) => renderAction(item))}
      </View> : null}
      {upcoming.length > 1 ? <View style={styles.section}>
        <Text style={styles.sectionTitle} accessibilityRole="header">Actions suivantes</Text>
        {upcoming.slice(1, showAllUpcoming ? undefined : 4).map((item) => renderAction(item))}
        {upcoming.length > 4 ? <FocusButton label={showAllUpcoming ? 'Réduire les actions suivantes' : 'Voir toutes les actions suivantes'}
          onPress={() => setShowAllUpcoming((shown) => !shown)} /> : null}
      </View> : null}
      {invites.length || shares.length || inviteError ? <View style={styles.section}>
        <Text style={styles.sectionTitle} accessibilityRole="header">Invitations et partages</Text>
        {inviteError ? <Text style={styles.meta}>Les invitations de groupe sont momentanément indisponibles.</Text> : null}
        {invites.map((invite) => <View key={invite.token} style={styles.card}>
          <Text style={styles.name}>Invitation à un groupe</Text>
          <Text style={styles.meta}>{invite.createdAt ? 'Reçue le ' + formatPickerDate(invite.createdAt.slice(0, 10)) : 'Invitation reçue'}</Text>
          <FocusButton label="Voir l’invitation" onPress={() => router.push({ pathname: '/GroupInviteScreen', params: { token: invite.token } })} />
        </View>)}
        {shares.map((task) => <View key={task.id} style={styles.card}>
          <Text style={styles.name}>{task.title}</Text>
          <Text style={styles.meta}>Ling partagée avec vous</Text>
          <FocusButton label="Voir la Ling partagée" onPress={() => openShare(task)} />
        </View>)}
      </View> : null}
      {drafts.length ? <View style={styles.section}>
        <Text style={styles.sectionTitle} accessibilityRole="header">Paramétrages à terminer</Text>
        {drafts.map((draft) => <View key={draft.id} style={styles.card}>
          <Text style={styles.name}>{draft.form.title || getTrackingTypeLabel(draft.form.trackingType)}</Text>
          <Text style={styles.meta}>Étape {draft.step} sur 6</Text>
          <FocusButton label="Reprendre la configuration" onPress={() => router.push({ pathname: '/LingWizardScreen', params: { resumeDraft: draft.id } } as never)} />
        </View>)}
      </View> : null}
      {unscheduled.length ? <View style={styles.section}>
        <Text style={styles.sectionTitle} accessibilityRole="header">Sans date</Text>
        {unscheduled.map((task) => <View key={task.id} style={styles.card}>
          <Text style={styles.name}>{task.title}</Text>
          <FocusButton label={task.trackingType === 'execution' ? 'Déclarer le résultat' : 'Ouvrir l’exécution'}
            onPress={() => router.push(executionRoute(task, { openExecution: true }) as never)} />
        </View>)}
      </View> : null}
      {!loading && !loadError && !upcoming.length && !immediate.length && !invites.length && !shares.length && !drafts.length && !unscheduled.length
        ? <Text style={styles.meta}>Vous êtes à jour.</Text> : null}
    </ScrollView>
    <FocusDetails title="Ling spontanée" visible={composerOpen} onClose={() => { if (!saving) setComposerOpen(false); }}>
      <Text style={styles.sectionTitle}>Qu’avez-vous à faire ?</Text>
      <TextInput accessibilityLabel="Action à ajouter" placeholder="Voir Marie demain" placeholderTextColor={palette.textMuted}
        value={text} onChangeText={(value) => { setText(value); setSaveError(''); }} autoFocus returnKeyType="done"
        editable={!saving} onSubmitEditing={createSpontaneous} style={styles.input} />
      {proposal.title ? <View style={styles.card}>
        <Text style={styles.name}>{proposal.title}</Text>
        <Text style={styles.meta}>{proposal.date ? formatPickerDate(proposal.date) : 'Sans date'}{proposal.time ? ' · ' + formatTimeLabel(proposal.time) : ''}</Text>
        <Text style={styles.meta}>Fait ou non fait</Text>
      </View> : null}
      {saveError ? <Text style={styles.error}>{saveError}</Text> : null}
      <FocusButton primary disabled={saving || !proposal.title} label={saving ? 'Ajout en cours…' : 'Ajouter cette Ling'} onPress={createSpontaneous} />
    </FocusDetails>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: palette.background },
  header: { width: '100%', maxWidth: 680, alignSelf: 'center', padding: 14, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', gap: 8, borderBottomWidth: 1, borderColor: palette.border },
  title: { color: palette.text, fontSize: 26, fontWeight: '900', flexShrink: 1 },
  addButton: { flexDirection: 'row', gap: 4, backgroundColor: palette.gold, paddingHorizontal: 10, minHeight: 44,
    alignItems: 'center', borderRadius: 12 },
  addText: { color: palette.background, fontWeight: '800', fontSize: 13 },
  pressed: { opacity: 0.76, transform: [{ scale: 0.98 }] },
  scroll: { flex: 1 },
  content: { width: '100%', maxWidth: 680, alignSelf: 'center', padding: 14, paddingBottom: 28, gap: 18 },
  section: { gap: 8 },
  sectionTitle: { color: palette.text, fontSize: 17, fontWeight: '800' },
  card: { gap: 7, padding: 12, minWidth: 0, borderRadius: 14, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.surface, ...cardLook(1) },
  featured: { borderColor: palette.gold },
  name: { color: palette.text, fontSize: 17, lineHeight: 22, fontWeight: '800' },
  meta: { color: palette.textSecondary, fontSize: 14, lineHeight: 19 },
  countdown: { color: palette.gold, fontSize: 23, lineHeight: 30, fontWeight: '900', fontVariant: ['tabular-nums'] },
  input: { minHeight: 60, paddingHorizontal: 12, fontSize: 20, color: palette.text,
    backgroundColor: palette.surface, borderRadius: 10, borderColor: palette.border, borderWidth: 1, fontWeight: '700', },
  error: { color: palette.danger, fontSize: 14 },
});
