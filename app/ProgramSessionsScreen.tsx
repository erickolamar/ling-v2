import { useRouter } from 'expo-router';
import { DateInput, TimeInput } from '@/components/kit/DateTimeInput';
import { useExecutionParams } from '@/utils/embeddedExecution';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FocusDetails } from '@/components/FocusLayout';
import { ProgramActivityPanel } from '@/components/ProgramActivityPanel';
import { FinalReportView, HistoryTable, InterTable, SessionReportView } from '@/components/program-ui/ProgramReports';
import { PeriodTabs } from '@/components/kit/PeriodTabs';
import { activityTotals, finalReport, historyRows, interReport, sessionReport } from '@/utils/programReports';
import { AutoConfirmModal, LaunchProgramModal, LaunchSessionModal } from '@/components/ProgramLaunchModals';
import {
  ProgramBadge,
  ProgramButton,
  ProgramCard,
  ProgramChip,
  ProgramIcon,
  ProgramModal,
  ProgramProgressBar,
  ProgramRing,
  ProgramStat,
  gold,
  onGold,
  statusColors,
  type ProgramIconName,
  type ProgramTone,
} from '@/components/program-ui/ProgramUi';
import {
  clockOf,
  countdown,
  dateRange,
  dayDiff,
  daysInclusive,
  durationCompact,
  longDate,
  longDateWithoutYear,
  realizedMinutes,
  relativeDay,
  summarizeProgramSchedule,
  timeRange,
} from '@/components/program-ui/programUtils';
import { LingFocusOverview } from '@/components/reports/LingFocusOverview';
import { useAuth } from '@/providers/AuthProvider';
import { executionRoute } from '@/utils/executionNavigation';
import { programActivityResults, programGroupSummary, programSessionInterval } from '@/utils/programActivities';
import { LingClosureSheet } from '@/components/LingClosureSheet';
import { recordProgramSessionEvent, subscribeProgramSessions } from '@/services/programSessionsService';
import { subscribeAllExecutions, subscribeTasks, subscribeTaskById } from '@/services/tasksService';
import { activePalette as p } from '@/utils/activePalette';
import { dateToKey, todayKey } from '@/utils/date';
import {
  programDateIsValid,
  programDuration,
  programScheduledStart,
  programTimeIsValid,
  type ProgramSessionEvent,
  type ProgramSessionV2,
} from '@/utils/reformV2';
import type { Execution, Task } from '@/utils/types';

const done = (session: ProgramSessionV2) => session.status === 'done' || session.status === 'reported';
const planned = (session: ProgramSessionV2) =>
  !done(session) && session.status !== 'cancelled' && !session.actualStartAt;
const schedule = (session: ProgramSessionV2) =>
  !session.date ? 'À planifier' : `${longDate(session.date)} · ${timeRange(session.startTime, session.endTime)}`;

type SessionFilter = 'all' | 'upcoming' | 'done' | 'cancelled';
const filterOptions: readonly { id: SessionFilter; label: string }[] = [
  { id: 'all', label: 'Toutes' },
  { id: 'upcoming', label: 'À venir' },
  { id: 'done', label: 'Réalisées' },
  { id: 'cancelled', label: 'Annulées' },
];

function status(session: ProgramSessionV2, now: number) {
  if (session.status === 'cancelled') return 'Annulée';
  if (session.status === 'pending_review') return 'À valider';
  if (done(session)) return (session.lateMinutes ?? 0) > (session.toleranceMinutes ?? 15) ? 'Commencée en retard' : 'Respectée';
  if (session.actualStartAt) return 'En cours';
  if (session.launchMode === 'confirmation' && now >= programScheduledStart(session)) return 'À confirmer';
  return session.postponedFrom ? 'Reportée' : 'À venir';
}

function statusTone(session: ProgramSessionV2, now: number): ProgramTone {
  if (session.status === 'cancelled') return 'muted';
  if (session.status === 'pending_review') return 'warn';
  if (done(session)) return (session.lateMinutes ?? 0) > (session.toleranceMinutes ?? 15) ? 'warn' : 'ok';
  if (session.actualStartAt) return 'gold';
  if (session.launchMode === 'confirmation' && now >= programScheduledStart(session)) return 'gold';
  return 'muted';
}

function nodeIcon(session: ProgramSessionV2, now: number, isNext: boolean): ProgramIconName {
  if (session.status === 'cancelled') return 'close';
  if (session.status === 'pending_review') return 'document-text-outline';
  if (done(session)) return (session.lateMinutes ?? 0) > (session.toleranceMinutes ?? 15) ? 'time-outline' : 'checkmark';
  if (session.launchMode === 'confirmation' && now >= programScheduledStart(session)) return 'notifications-outline';
  if (session.postponedFrom) return 'repeat-outline';
  return isNext ? 'ellipse-outline' : 'calendar-outline';
}

function nodeBackground(tone: ProgramTone) {
  if (tone === 'ok') return 'rgba(79,209,161,0.12)';
  if (tone === 'warn') return 'rgba(255,164,91,0.12)';
  if (tone === 'gold') return 'rgba(241,199,119,0.14)';
  if (tone === 'bad') return 'rgba(255,146,158,0.12)';
  return p.surface;
}

function sessionSecondary(session: ProgramSessionV2, now: number) {
  if (session.status === 'cancelled' || session.actualStartAt && !session.actualEndAt) return '';
  if (!session.actualStartAt) return '';
  const minutes = realizedMinutes(session, now);
  if (minutes <= 0) return '';
  return `${durationCompact(minutes)} réalisée${minutes > 1 ? 's' : ''}`;
}

function currentTimeLabel() {
  return clockOf(new Date().toISOString());
}

function Meta({ icon, children }: { icon: ProgramIconName; children: ReactNode }) {
  return (
    <View style={styles.metaItem}>
      <ProgramIcon name={icon} size={13} color={gold} />
      <Text style={styles.metaText}>{children}</Text>
    </View>
  );
}

type Panel = 'details' | 'start' | 'actual' | 'finish' | 'schedule' | 'postpone' | 'cancel';
type LaunchModalState =
  | { kind: 'program' }
  | { kind: 'session'; sessionId: string }
  | { kind: 'auto'; sessionId: string };

export default function ProgramSessionsScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const {
    taskId,
    focus,
    sessionId,
    reportSessionId,
    panel: initialPanel,
  } = useExecutionParams<{
    taskId?: string;
    focus?: string;
    sessionId?: string;
    reportSessionId?: string;
    panel?: string;
  }>();
  const [task, setTask] = useState<Task>();
  const [sessions, setSessions] = useState<ProgramSessionV2[]>();
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [now, setNow] = useState(Date.now);
  const [selection, setSelection] = useState<string>();
  const [panel, setPanel] = useState<Panel>('details');
  const [reportId, setReportId] = useState<string | undefined>(reportSessionId);
  const [review, setReview] = useState(false);
  const [activityId, setActivityId] = useState<string>();
  const [editActivities, setEditActivities] = useState(false);
  const [linkedTasks, setLinkedTasks] = useState<Task[]>([]);
  const [linkedExecutions, setLinkedExecutions] = useState<Execution[]>([]);
  const [bilanTab, setBilanTab] = useState<'programme' | 'seances' | 'inter' | 'month' | 'cycle'>('programme');
  const [busy, setBusy] = useState(false);
  const [closureOpen, setClosureOpen] = useState(false);
  const pending = useRef(false);
  const opened = useRef(false);
  const [date, setDate] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [objective, setObjective] = useState('');
  const [note, setNote] = useState('');
  const [reason, setReason] = useState('');

  const [launchModal, setLaunchModal] = useState<LaunchModalState>();
  const [autoDismissed, setAutoDismissed] = useState<string>();
  const [menuOpen, setMenuOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [filter, setFilter] = useState<SessionFilter>('all');
  const [showAllSessions, setShowAllSessions] = useState(false);
  const [prepOpen, setPrepOpen] = useState(false);
  const [reportsOpen, setReportsOpen] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!taskId) return;
    const stopTask = subscribeTaskById(taskId, (value) => {
      setTask(value);
      if (!value) setError('Programme introuvable.');
    }, (failure) => setError(failure.message));
    const stopSessions = subscribeProgramSessions(taskId, setSessions, (failure) => setError(failure.message));
    return () => {
      stopTask();
      stopSessions();
    };
  }, [taskId]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 4200);
    return () => clearTimeout(timer);
  }, [notice]);

  const ordered = [...(sessions ?? [])].sort((left, right) =>
    programScheduledStart(left) - programScheduledStart(right) || left.index - right.index);
  const included = ordered.filter((session) => session.status !== 'cancelled');
  const completed = included.filter(done);
  const active = included.find((session) => session.actualStartAt && !session.actualEndAt && !done(session));
  const awaitingReview = included.find((session) => session.status === 'pending_review');
  const upcoming = included.filter(planned);
  const next = upcoming.find((session) => programScheduledStart(session) >= now) ?? upcoming.at(-1);
  const ready = upcoming.find((session) => session.launchMode === 'confirmation' && programScheduledStart(session) <= now);
  const spotlight = active ?? ready ?? next;
  const nextUp = ready ?? next;
  const selected = ordered.find((session) => session.id === selection);
  const report = ordered.find((session) => session.id === reportId);
  const ratio = included.length ? completed.length / included.length : 0;
  const inActivities = ordered.find((session) => session.id === activityId);
  const lastCompleted = completed.at(-1);
  const canWrite = !!user && !!task && (task.ownerId === user.uid ||
    Boolean(task.sharedWithWriteEmails?.includes(user.email?.trim().toLowerCase() ?? '')));
  const canApprove = !!user && user.uid === task?.ownerId;
  const usesLinked = ordered.some((session) => session.activityItems?.some((item) => item.taskId));

  useEffect(() => {
    if (!user?.uid || !editActivities) return;
    return subscribeTasks(setLinkedTasks, (failure) => setActionError(failure.message));
  }, [user?.uid, editActivities]);

  useEffect(() => {
    if (!user?.uid || !usesLinked) return;
    return subscribeAllExecutions(setLinkedExecutions, (failure) => setActionError(failure.message));
  }, [user?.uid, usesLinked]);

  useEffect(() => {
    if (!ordered.length || !ready || active || autoDismissed === ready.id) return;
    if (launchModal || selected || report || reportId || inActivities || review || menuOpen || filterOpen || prepOpen || reportsOpen) return;
    setActionError('');
    setLaunchModal({ kind: 'auto', sessionId: ready.id });
  }, [
    active, autoDismissed, filterOpen, inActivities, launchModal, menuOpen, ordered.length,
    prepOpen, ready, report, reportId, reportsOpen, review, selected,
  ]);

  useEffect(() => {
    if (!launchModal || launchModal.kind === 'program') return;
    if (!ordered.some((session) => session.id === launchModal.sessionId)) setLaunchModal(undefined);
  }, [launchModal, ordered]);

  function openActivities(session: ProgramSessionV2) {
    setSelection(undefined);
    setEditActivities(false);
    setActivityId(session.id);
  }

  function openSession(session: ProgramSessionV2, page: Panel = 'details') {
    setSelection(session.id);
    setPanel(page);
    setActionError('');
    setDate(session.date);
    setStart(session.startTime);
    setEnd(session.endTime);
    setObjective(session.objective);
    setNote('');
    setReason('');
  }

  function openActual(session: ProgramSessionV2) {
    openSession(session, 'actual');
    setDate(todayKey());
    setStart(currentTimeLabel());
  }

  useEffect(() => {
    if (!sessions || opened.current || (!sessionId && focus !== '1')) return;
    opened.current = true;
    const target = sessionId ? sessions.find((session) => session.id === sessionId) : spotlight;
    if (target) {
      openSession(target, initialPanel === 'start' && planned(target) &&
        (target.launchMode !== 'confirmation' || Date.now() >= programScheduledStart(target)) ? 'start' : 'details');
    }
  }, [focus, initialPanel, sessionId, sessions, spotlight]);

  async function apply(event: ProgramSessionEvent) {
    if (!selected || !task || pending.current) return;
    pending.current = true;
    setBusy(true);
    setActionError('');
    try {
      await recordProgramSessionEvent(task.id, selected.id, event);
      if (event.type === 'finish') {
        setSelection(undefined);
        setReportId(selected.id);
      } else if (event.type === 'start') {
        setSelection(undefined);
        setNow(Date.now());
      } else {
        setSelection(undefined);
      }
    } catch (failure) {
      setActionError(failure instanceof Error ? failure.message : 'Impossible d’enregistrer. Réessayez.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function startSession(kind: 'manual' | 'planned' | 'actual') {
    if (!selected || !planned(selected)) return;
    const current = Date.now();
    const expected = programScheduledStart(selected);
    if (selected.launchMode === 'confirmation' && current < expected) {
      setActionError('La confirmation sera disponible à l’heure prévue.');
      return;
    }
    const actual = kind === 'manual' ? current : kind === 'planned' ? expected :
      programDateIsValid(date) && programTimeIsValid(start) ? Date.parse(date + 'T' + start + ':00') : NaN;
    if (!Number.isFinite(actual) || actual > current) {
      setActionError('Indiquez une date et une heure réelles valides, au plus tard maintenant.');
      return;
    }
    void apply({ type: 'start', at: new Date(current).toISOString(), actualStartAt: new Date(actual).toISOString() });
  }

  function saveSchedule(postponed: boolean) {
    if (!selected || !planned(selected)) return;
    if (!programDateIsValid(date) || !programDuration(start, end)) {
      setActionError('Vérifiez la date et choisissez deux heures différentes.');
      return;
    }
    if (postponed && Date.parse(date + 'T' + start + ':00') <= Date.now()) {
      setActionError('Choisissez un nouveau départ dans le futur.');
      return;
    }
    void apply({ type: 'schedule', at: new Date().toISOString(), date, startTime: start, endTime: end, objective: objective.trim(), postponed });
  }

  function finishSession() {
    if (!task || !selected?.actualStartAt || done(selected)) return;
    const at = new Date().toISOString();
    const timed = Date.parse(at) >= Date.parse(selected.actualStartAt);
    if (!timed) { setActionError('La fin doit être postérieure au début confirmé.'); return; }
    const shorter = (Date.parse(at) - Date.parse(selected.actualStartAt)) < selected.durationMinutes * 60000;
    const late = (selected.lateMinutes ?? 0) > (selected.toleranceMinutes ?? 15);
    if (task.requireJustificationOnLate && (shorter || late) && !reason.trim()) {
      setActionError('Ajoutez une justification pour cet écart.');
      return;
    }
    void apply({ type: 'finish', at, observation: note.trim(), justification: reason.trim() });
  }

  function closeLaunchModal() {
    if (busy) return;
    if (launchModal?.kind === 'auto') setAutoDismissed(launchModal.sessionId);
    setLaunchModal(undefined);
    setActionError('');
  }

  async function recordStart(session: ProgramSessionV2, actualStartAt: Date) {
    if (!task || pending.current || !planned(session)) return;
    pending.current = true;
    setBusy(true);
    setActionError('');
    try {
      await recordProgramSessionEvent(task.id, session.id, {
        type: 'start',
        at: new Date().toISOString(),
        actualStartAt: actualStartAt.toISOString(),
      });
      setLaunchModal(undefined);
      setSelection(undefined);
      setAutoDismissed(session.id);
      setNow(Date.now());
      setNotice(`${session.title} lancée.`);
    } catch (failure) {
      setActionError(failure instanceof Error ? failure.message : 'Impossible de lancer la séance. Réessayez.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  if (error || !taskId) {
    return (
      <View style={[styles.root, { paddingTop: insets.top + 16, paddingHorizontal: 18 }]}>
        <Text style={styles.heroTitle}>Programme indisponible</Text>
        <Text style={styles.secondary}>{error || 'Programme introuvable.'}</Text>
        <View style={styles.errorAction}>
          <ProgramButton label="Retour" variant="line" onPress={() => router.back()} />
        </View>
      </View>
    );
  }
  if (!task || !sessions) {
    return <View style={styles.root}><ActivityIndicator color={p.primary} style={{ marginTop: 80 }} /></View>;
  }

  const taskStart = programDateIsValid(task.startDate) ? task.startDate : undefined;
  const taskEnd = programDateIsValid(task.endDate) ? task.endDate : undefined;
  const startCandidates = [taskStart, included[0]?.date].filter((value): value is string => Boolean(value)).sort();
  const programStart = startCandidates[0] ?? todayKey();
  const endCandidates = [taskEnd, included.at(-1)?.date, programStart].filter((value): value is string => Boolean(value)).sort();
  const programEnd = endCandidates[endCandidates.length - 1] ?? programStart;
  const totalDays = Math.max(1, daysInclusive(programStart, programEnd) || 1);
  const currentDay = Math.min(totalDays, Math.max(1, dayDiff(programStart, todayKey()) + 1));
  const rangeLabel = dateRange(programStart, programEnd);
  const ratioPercent = Math.round(ratio * 100);
  const allDone = included.length > 0 && completed.length === included.length;
  const isCompleted = task.status === 'completed';
  const phase: 'before' | 'running' | 'between' | 'ended' = active
    ? 'running'
    : nextUp ? (completed.length ? 'between' : 'before') : 'ended';
  const showMain = !report && ordered.length > 0 && included.length > 0;
  const showAwaiting = !!awaitingReview && !active && phase !== 'ended';
  const activeStart = active?.actualStartAt ? Date.parse(active.actualStartAt) : 0;
  const activePlanEnd = active && active.durationMinutes ? programScheduledStart(active) + active.durationMinutes * 60000 : 0;
  const activeProgress = active && activePlanEnd > activeStart
    ? Math.min(1, Math.max(0, (now - activeStart) / Math.max(60000, activePlanEnd - activeStart)))
    : 0;
  const activeRemaining = active && activePlanEnd ? activePlanEnd - now : 0;
  const activeEndReached = !!active && now >= activePlanEnd;
  const activeLate = !!active && (active.lateMinutes ?? 0) > (active.toleranceMinutes ?? 15);
  const activeMeta = active ? `${relativeDay(active.date, now)} • ${timeRange(active.startTime, active.endTime)}` : '';
  const activeConfirm = active?.actualStartAt ? clockOf(active.actualStartAt) : '';
  const nextStart = nextUp ? programScheduledStart(nextUp) : 0;
  const nextCountdown = nextUp
    ? nextStart > now
      ? { value: countdown(nextStart - now), caption: 'avant le début' }
      : { value: 'Maintenant', caption: 'départ attendu' }
    : null;
  const nextMeta = nextUp
    ? `${relativeDay(nextUp.date, now)} à ${nextUp.startTime} • Durée prévue : ${durationCompact(nextUp.durationMinutes)}`
    : '';
  const scheduleSummary = summarizeProgramSchedule(included);
  const programTarget = nextUp ?? spotlight ?? upcoming[0] ?? ordered.find(planned);
  const modalSession = launchModal && launchModal.kind !== 'program'
    ? ordered.find((session) => session.id === launchModal.sessionId)
    : undefined;
  const modalWaiting = !!modalSession && modalSession.launchMode === 'confirmation' &&
    now < programScheduledStart(modalSession);
  const upcomingReminder = !!nextUp && nextUp.reminders?.beforeStart != null && nextStart > now &&
    nextStart - now <= nextUp.reminders.beforeStart * 60000;
  const endReminder = !!active && active.reminders?.beforeEnd != null && activePlanEnd > now &&
    activePlanEnd - now <= active.reminders.beforeEnd * 60000;
  const startReminder = !!nextUp && nextUp.reminders?.atStart != null && now >= nextStart && now - nextStart <= 60000 && !active;
  const finishReminder = !!active && active.reminders?.atEnd != null && activePlanEnd > 0 && now >= activePlanEnd &&
    now - activePlanEnd <= 60000;
  const reminderMessages = [
    upcomingReminder ? 'Rappel · départ bientôt' : '',
    startReminder ? 'Rappel · c’est l’heure du départ' : '',
    endReminder ? 'Rappel · fin de séance bientôt' : '',
    finishReminder ? 'Rappel · c’est l’heure de fin' : '',
  ].filter(Boolean);
  const reportable = ordered.filter((session) => session.actualEndAt || done(session) || session.status === 'pending_review');
  const lastReport = reportable.slice().reverse()[0];
  const prepSession = nextUp ?? included[0];
  const prepBeforeActivities = prepSession?.activityItems?.filter((item) => item.phase === 'before') ?? [];
  const pathSessions = included.slice(0, 5);
  const betweenTitle = lastCompleted && nextUp
    ? `Entre séance ${lastCompleted.index} et séance ${nextUp.index}`
    : 'Inter-séance';
  const objectivesCount = included.filter((session) => session.objective?.trim()).length;
  const sessionsLabel = `${included.length} séance${included.length > 1 ? 's' : ''}\nplanifiée${included.length > 1 ? 's' : ''}`;
  const daysLabel = `${totalDays} jour${totalDays > 1 ? 's' : ''}\nde programme`;
  const objectivesLabel = `${objectivesCount} objectif${objectivesCount > 1 ? 's' : ''} clair${objectivesCount > 1 ? 's' : ''}`;

  const filteredSessions = ordered.filter((session) => {
    if (filter === 'upcoming') return planned(session);
    if (filter === 'done') return done(session);
    if (filter === 'cancelled') return session.status === 'cancelled';
    return true;
  });
  const visibleSessions = showAllSessions ? filteredSessions : filteredSessions.slice(0, 5);
  const hiddenCount = filteredSessions.length - visibleSessions.length;
  const filterLabel = filterOptions.find((option) => option.id === filter)?.label ?? 'Toutes';
  const filterCounts: Record<SessionFilter, number> = {
    all: ordered.length,
    upcoming: ordered.filter(planned).length,
    done: ordered.filter(done).length,
    cancelled: ordered.filter((session) => session.status === 'cancelled').length,
  };

  const dockOn = phase === 'before' || phase === 'between'
    ? !!ready || (nextStart > 0 && nextStart <= now)
    : true;
  const dock = showMain ? (phase === 'running'
    ? { title: 'Faire un point', subtitle: 'Évaluez votre progression et ajustez si besoin', icon: 'locate-outline' as ProgramIconName, on: true, review: true }
    : phase === 'ended'
      ? { title: 'Voir le bilan', subtitle: 'Progression, rapports et clôture', icon: 'document-text-outline' as ProgramIconName, on: true, review: true }
      : {
        title: 'Lancer',
        subtitle: ready
          ? 'L’heure prévue est atteinte. Confirmez le départ.'
          : dockOn ? 'Lancez la séance prévue maintenant.' : 'Le lancement sera possible à l’heure prévue.',
        icon: 'locate-outline' as ProgramIconName,
        on: dockOn,
        review: false,
      }) : null;

  function openProgramModal() {
    setSelection(undefined);
    setActionError('');
    setLaunchModal({ kind: 'program' });
  }

  function openAutoModal(session: ProgramSessionV2) {
    setSelection(undefined);
    setActionError('');
    setLaunchModal({ kind: 'auto', sessionId: session.id });
  }

  function openSessionLaunch(session: ProgramSessionV2) {
    if (!planned(session)) {
      openSession(session);
      return;
    }
    setSelection(undefined);
    setActionError('');
    if (session.launchMode === 'confirmation' && now >= programScheduledStart(session)) {
      setLaunchModal({ kind: 'auto', sessionId: session.id });
    } else {
      setLaunchModal({ kind: 'session', sessionId: session.id });
    }
  }

  function openDockLaunch() {
    if (phase === 'before') {
      if (ready) openAutoModal(ready);
      else openProgramModal();
    } else if (phase === 'between' && nextUp) {
      openSessionLaunch(nextUp);
    } else {
      setReview(true);
    }
  }

  function launchProgramNow() {
    if (!programTarget) return;
    void recordStart(programTarget, new Date());
  }

  function launchModalSession() {
    if (!modalSession || modalWaiting) return;
    void recordStart(modalSession, new Date());
  }

  function confirmAuto() {
    if (!modalSession) return;
    void recordStart(modalSession, new Date(programScheduledStart(modalSession)));
  }

  function editAutoTime() {
    if (!modalSession) return;
    setAutoDismissed(modalSession.id);
    setLaunchModal(undefined);
    openActual(modalSession);
  }

  function postponeAuto() {
    if (!modalSession) return;
    setAutoDismissed(modalSession.id);
    setLaunchModal(undefined);
    openSession(modalSession, 'postpone');
  }

  function cancelAuto() {
    if (!modalSession) return;
    setAutoDismissed(modalSession.id);
    setLaunchModal(undefined);
    openSession(modalSession, 'cancel');
  }

  function openDetail(tab: 'graphs' | 'history') {
    if (!task) return;
    setMenuOpen(false);
    router.push({ pathname: '/TaskDetailParamScreen', params: { taskId: task.id, tab } });
  }

  function handleBack() {
    if (reportId) {
      setReportId(undefined);
      setActionError('');
      return;
    }
    router.back();
  }

  function openSessionDetailsButton(session: ProgramSessionV2) {
    if (session.launchMode === 'confirmation') {
      if (now >= programScheduledStart(session)) {
        return <ProgramButton variant="primary" label="Confirmer le départ" icon="notifications-outline" onPress={() => openAutoModal(session)} />;
      }
      return <ProgramButton variant="primary" label="Confirmer le départ" disabled />;
    }
    return <ProgramButton variant="primary" label="Lancer la séance" icon="play" onPress={() => openSessionLaunch(session)} />;
  }

  return (
    <View style={[styles.root, { paddingTop: Math.max(insets.top, 8) }]}>
      <View style={styles.header}>
        <Pressable onPress={handleBack} style={styles.headerIcon} accessibilityRole="button" accessibilityLabel="Retour">
          <ProgramIcon name="chevron-back" size={24} color={gold} />
        </Pressable>
        <View style={styles.brand}>
          <ProgramIcon name="leaf-outline" size={20} color={gold} />
          <Text style={styles.brandText}>Ling</Text>
        </View>
        <Text accessibilityRole="header" style={styles.headerTitle} numberOfLines={1}>
          {report ? report.title : task.title}
        </Text>
        {report ? <View style={styles.headerIcon} /> : (
          <Pressable onPress={() => setMenuOpen(true)} style={styles.headerIcon} accessibilityRole="button" accessibilityLabel="Plus d’options">
            <ProgramIcon name="ellipsis-vertical" size={22} color={gold} />
          </Pressable>
        )}
      </View>

      {report ? (
        <ScrollView key={report.id} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {notice ? <View style={styles.toast}><Text style={styles.toastText}>{notice}</Text></View> : null}
          <Text style={styles.eyebrow}>RAPPORT DE SÉANCE</Text>
          <ProgramCard>
            <View style={styles.rowBetween}>
              <Text style={styles.cardTitle}>{report.title}</Text>
              <ProgramBadge label={status(report, now)} tone={statusTone(report, now)} />
            </View>
            <Text style={styles.secondary}>{schedule(report)}</Text>
            <Text style={styles.secondary}>{report.objective || 'Objectif libre'}</Text>
          </ProgramCard>
          <SessionReportView title={report.title} report={sessionReport(report, ordered, programActivityResults(report, ordered, linkedExecutions, now))} />
          {report.status === 'pending_review' ? <Text style={styles.warnText}>En attente de validation du responsable</Text> : null}
          {report.status === 'pending_review' && canApprove ? (
            <ProgramButton variant="primary" label="Valider la séance" disabled={busy} onPress={() => {
              setBusy(true);
              void recordProgramSessionEvent(task.id, report.id, { type: 'approve', at: new Date().toISOString() })
                .catch((failure) => setActionError(failure.message))
                .finally(() => setBusy(false));
            }} />
          ) : null}
          {canWrite && report.status === 'done' ? (
            <ProgramButton variant="primary" label="Envoyer le rapport de séance" disabled={busy} onPress={() => {
              setBusy(true);
              void recordProgramSessionEvent(task.id, report.id, { type: 'report', at: new Date().toISOString() })
                .catch((failure) => setActionError(failure.message))
                .finally(() => setBusy(false));
            }} />
          ) : null}
          {report.status === 'reported' ? <Text style={styles.okText}>✓ Rapport envoyé</Text> : null}
          {report.reminders?.report && report.status === 'done' ? <Text style={styles.helperText}>Rappel · compléter le rapport de séance.</Text> : null}
          {actionError ? <Text accessibilityRole="alert" style={styles.inlineError}>{actionError}</Text> : null}
          <View style={styles.footerLinks}>
            <ProgramButton variant="line" label="Faire un point" icon="pulse-outline" onPress={() => setReview(true)} style={styles.flexOne} />
            <ProgramButton variant="line" label="Vue détaillée" icon="stats-chart-outline" onPress={() => openDetail('graphs')} style={styles.flexOne} />
          </View>
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          {notice ? <View style={styles.toast}><Text style={styles.toastText}>{notice}</Text></View> : null}
          {reminderMessages.length ? (
            <View style={styles.reminderBar}>
              <ProgramIcon name="notifications-outline" size={16} color={gold} />
              <Text style={styles.reminderBarText}>{reminderMessages.join(' · ')}</Text>
            </View>
          ) : null}
          {actionError && !launchModal ? <Text accessibilityRole="alert" style={styles.inlineError}>{actionError}</Text> : null}

          {!ordered.length ? (
            <>
              <ProgramCard highlight>
                <Text style={styles.eyebrow}>PRÉPARER LE PLANNING</Text>
                <Text style={styles.heroTitle}>Votre programme n’a pas encore de séances.</Text>
                <Text style={styles.secondary}>
                  Configurez les dates, la fréquence et les horaires pour générer automatiquement les occurrences du programme.
                </Text>
                <ProgramButton variant="primary" full label="Configurer les séances" icon="options-outline"
                  onPress={() => router.push({ pathname: '/ProgramCreateScreen', params: { taskId } })} />
                <ProgramButton variant="link" label="Vue détaillée" trailingIcon="chevron-forward" onPress={() => openDetail('graphs')} />
              </ProgramCard>
              <View style={styles.footerLinks}>
                <ProgramButton variant="line" label="Faire un point" icon="pulse-outline" onPress={() => setReview(true)} style={styles.flexOne} />
                <ProgramButton variant="line" label="Vue détaillée" icon="stats-chart-outline" onPress={() => openDetail('graphs')} style={styles.flexOne} />
              </View>
            </>
          ) : !included.length ? (
            <>
              <ProgramCard highlight>
                <Text style={styles.eyebrow}>PROGRAMME SUSPENDU</Text>
                <Text style={styles.heroTitle}>Toutes les séances sont annulées.</Text>
                <Text style={styles.secondary}>Modifiez le planning ou créez une nouvelle séance pour reprendre le programme.</Text>
                <ProgramButton variant="primary" full label="Paramètres du programme" icon="options-outline"
                  onPress={() => router.push({ pathname: '/ProgramCreateScreen', params: { taskId, mode: 'settings', afterSave: 'back' } })} />
                <ProgramButton variant="link" label="Vue détaillée" trailingIcon="chevron-forward" onPress={() => openDetail('graphs')} />
              </ProgramCard>
              <View style={styles.footerLinks}>
                <ProgramButton variant="line" label="Faire un point" icon="pulse-outline" onPress={() => setReview(true)} style={styles.flexOne} />
                <ProgramButton variant="line" label="Vue détaillée" icon="stats-chart-outline" onPress={() => openDetail('graphs')} style={styles.flexOne} />
              </View>
            </>
          ) : (
            <>
              {phase === 'before' && nextUp ? (
                <>
                  <ProgramCard highlight>
                    <View style={styles.heroRow}>
                      <View style={styles.seedCircle}><ProgramIcon name="leaf-outline" size={30} color={gold} /></View>
                      <View style={styles.flex}>
                        <Text style={styles.eyebrow}>PRÊT À COMMENCER ?</Text>
                        <Text style={styles.heroTitle}>Votre programme n’a pas encore commencé.</Text>
                        <Text style={styles.secondary}>
                          {task.description?.trim() || 'Préparez-vous pour démarrer sereinement votre programme et atteindre vos objectifs.'}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.statsRow}>
                      <ProgramStat first icon="calendar-outline" label={sessionsLabel} />
                      <ProgramStat icon="time-outline" label={daysLabel} />
                      <ProgramStat icon="locate-outline" label={objectivesLabel} />
                      <ProgramStat icon="stats-chart-outline" label={'Suivi personnalisé\nde vos progrès'} />
                    </View>
                    <ProgramButton variant="primary" full label="Préparer ma première séance" icon="play" onPress={() => openSession(nextUp, 'details')} />
                    <ProgramButton variant="link" label="Voir le programme détaillé" trailingIcon="chevron-forward" onPress={() => openDetail('graphs')} />
                  </ProgramCard>

                  <ProgramCard style={styles.nextCardRow}>
                    <View style={styles.flex}>
                      <Text style={styles.eyebrow}>PROCHAINE ÉTAPE</Text>
                      <Text style={styles.cardTitle}>{nextUp.title}</Text>
                      <Text style={styles.secondary}>{nextUp.objective || 'Objectif libre'}</Text>
                      <View style={styles.metaRow}>
                        <Meta icon="calendar-outline">{longDate(nextUp.date)}</Meta>
                        <Meta icon="time-outline">{timeRange(nextUp.startTime, nextUp.endTime)}</Meta>
                      </View>
                    </View>
                    {nextCountdown ? (
                      <View style={styles.countdownBox}>
                        <Text style={styles.countdownLabel}>DANS</Text>
                        <Text style={styles.countdownValue}>{nextCountdown.value}</Text>
                        <Text style={styles.countdownCaption}>{nextCountdown.caption}</Text>
                      </View>
                    ) : null}
                  </ProgramCard>

                  {pathSessions.length ? (
                    <ProgramCard>
                      <Text style={styles.cardTitle}>Aperçu de votre parcours</Text>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pathRow}>
                        {pathSessions.map((session, index) => {
                          const icon: ProgramIconName = index === 0 ? 'leaf-outline' : index < 3 ? 'hourglass-outline' : 'calendar-outline';
                          const first = index === 0;
                          return (
                            <View key={session.id} style={styles.pathItemWrap}>
                              <Pressable accessibilityRole="button" accessibilityLabel={`${session.title} · ${longDateWithoutYear(session.date)}`}
                                onPress={() => openSession(session)} style={styles.pathItem}>
                                <View style={[styles.pathCircle, first && styles.pathCircleOn]}>
                                  <ProgramIcon name={icon} size={20} color={first ? gold : p.textMuted} />
                                </View>
                                <Text style={[styles.pathTitle, first && styles.pathTitleOn]} numberOfLines={1}>{session.title}</Text>
                                <Text style={styles.pathDate} numberOfLines={1}>{longDateWithoutYear(session.date)}</Text>
                              </Pressable>
                              {index < pathSessions.length - 1 ? <View style={styles.pathConnector} /> : null}
                            </View>
                          );
                        })}
                      </ScrollView>
                    </ProgramCard>
                  ) : null}

                  <ProgramCard>
                    <View style={styles.tipRow}>
                      <View style={styles.tipIcon}><ProgramIcon name="bulb-outline" size={22} color={gold} /></View>
                      <View style={styles.flex}>
                        <Text style={styles.eyebrow}>BIEN SE PRÉPARER</Text>
                        <Text style={styles.tipTitle}>Nos conseils pour bien démarrer</Text>
                        <Text style={styles.secondary}>Alimentation, hydratation, sommeil… Préparez votre corps et votre esprit.</Text>
                      </View>
                    </View>
                    <ProgramButton variant="line" label="Découvrir" trailingIcon="chevron-forward" onPress={() => setPrepOpen(true)} style={styles.tipButton} />
                  </ProgramCard>
                </>
              ) : null}

              {phase === 'running' && active ? (
                <>
                  <ProgramCard>
                    <View style={styles.heroRow}>
                      <View style={styles.roundIcon}><ProgramIcon name="time-outline" size={22} color={gold} /></View>
                      <View style={styles.flex}>
                        <Text style={styles.mutedStrong}>Programme en cours</Text>
                        <Text style={styles.programDay}>Jour {currentDay} sur {totalDays}</Text>
                        <View style={styles.progressRow}>
                          <ProgramProgressBar value={ratio} />
                          <Text style={styles.progressPercent}>{ratioPercent} %</Text>
                        </View>
                        <Text style={styles.secondary}>{rangeLabel}</Text>
                      </View>
                    </View>
                  </ProgramCard>

                  <ProgramCard highlight>
                    <ProgramBadge label={activeLate ? 'EN RETARD' : 'EN COURS'} tone={activeLate ? 'warn' : 'gold'} />
                    <View style={styles.activeRow}>
                      <View style={styles.flex}>
                        <Text style={styles.cardTitle}>{active.title} en cours</Text>
                        <Text style={styles.secondary}>{activeMeta}</Text>
                        <Text style={styles.bigTime}>
                          {activeEndReached ? 'Fin prévue atteinte' : <>{countdown(activeRemaining)} <Text style={styles.bigTimeSmall}>restantes</Text></>}
                        </Text>
                        <Text style={styles.secondary}>
                          {activeConfirm ? `Début confirmé à ${activeConfirm}` : 'Début non confirmé'}
                        </Text>
                      </View>
                      <ProgramRing fraction={activeProgress} size={92} big={`${Math.round(activeProgress * 100)} %`} />
                    </View>
                    <View style={styles.progressTall}>
                      <ProgramProgressBar value={activeProgress} height={8} />
                    </View>
                    <ProgramButton variant="primary" full label="Terminer la séance" icon="checkmark" onPress={() => openSession(active, 'finish')} />
                    <ProgramButton variant="line" full label="Voir les activités en cours" icon="list-outline" onPress={() => openActivities(active)} />
                  </ProgramCard>

                  {nextUp && nextUp.id !== active.id ? (
                    <ProgramCard style={styles.nextCardRow} onPress={() => openSession(nextUp)} accessibilityLabel={`Prochaine séance : ${nextUp.title}`}>
                      <View style={styles.roundIcon}><ProgramIcon name="calendar-outline" size={22} color={gold} /></View>
                      <View style={styles.flex}>
                        <Text style={styles.secondary}>Prochaine séance</Text>
                        <Text style={styles.nextTitle}>{nextUp.title}</Text>
                        <View style={styles.metaRow}>
                          <Meta icon="time-outline">{nextMeta}</Meta>
                        </View>
                      </View>
                      <ProgramIcon name="chevron-forward" size={20} color={p.textMuted} />
                    </ProgramCard>
                  ) : null}
                </>
              ) : null}

              {phase === 'between' && nextUp && lastCompleted ? (
                <>
                  <ProgramCard highlight onPress={() => setReview(true)} accessibilityLabel="Faire un point sur le programme">
                    <View style={styles.interHead}>
                      <View style={styles.roundIcon}><ProgramIcon name="hourglass-outline" size={22} color={gold} /></View>
                      <View style={styles.flex}>
                        <Text style={styles.eyebrow}>INTER-SÉANCE</Text>
                        <Text style={styles.interTitle}>{betweenTitle}</Text>
                        <ProgramChip icon="pulse-outline" label="Période d’inter-séance" />
                      </View>
                      <ProgramRing
                        fraction={ratio}
                        size={78}
                        big={`${completed.length} séance${completed.length > 1 ? 's' : ''}\nréalisée${completed.length > 1 ? 's' : ''}`}
                        small={`sur ${included.length}`}
                        bigTone="text"
                      />
                      <ProgramIcon name="chevron-forward" size={16} color={p.textMuted} />
                    </View>
                    <View style={styles.interTimeline}>
                      <View style={styles.interStep}>
                        <View style={[styles.timelineNode, { borderColor: statusColors.ok, backgroundColor: 'rgba(79,209,161,0.12)' }]}>
                          <ProgramIcon name="checkmark" size={15} color={statusColors.ok} />
                        </View>
                        <View style={styles.flex}>
                          <Text style={styles.timelineLabel}>SÉANCE {lastCompleted.index}</Text>
                          <Text style={styles.timelineDate}>{longDateWithoutYear(lastCompleted.date)}</Text>
                        </View>
                      </View>
                      <View style={styles.dashedConnector} />
                      <View style={styles.interStep}>
                        <View style={styles.timelineNode}>
                          <ProgramIcon name="ellipse-outline" size={13} color={p.textMuted} />
                        </View>
                        <View style={styles.flex}>
                          <Text style={styles.timelineLabel}>SÉANCE {nextUp.index}</Text>
                          <Text style={styles.timelineDate}>{longDateWithoutYear(nextUp.date)}</Text>
                        </View>
                      </View>
                    </View>
                    <View style={styles.progressRow}>
                      <ProgramProgressBar value={ratio} />
                      <Text style={styles.progressPercent}>{ratioPercent} %</Text>
                    </View>
                    <View style={styles.metaRow}>
                      <Meta icon="calendar-outline">{rangeLabel}</Meta>
                    </View>
                  </ProgramCard>

                  <ProgramCard highlight style={styles.nextCardRow} onPress={() => openSession(nextUp)} accessibilityLabel={`Prochaine séance : ${nextUp.title}`}>
                    <View style={styles.flex}>
                      <Text style={styles.eyebrow}>PROCHAINE SÉANCE</Text>
                      <Text style={styles.cardTitle}>{nextUp.title}</Text>
                      <Text style={styles.secondary}>{nextUp.objective || 'Objectif libre'}</Text>
                      <View style={styles.metaRow}>
                        <Meta icon="calendar-outline">{longDate(nextUp.date)}</Meta>
                        <Meta icon="time-outline">{timeRange(nextUp.startTime, nextUp.endTime)}</Meta>
                      </View>
                    </View>
                    {nextCountdown ? (
                      <View style={styles.countdownBox}>
                        <Text style={styles.countdownLabel}>DANS</Text>
                        <Text style={styles.countdownValue}>{nextCountdown.value}</Text>
                        <Text style={styles.countdownCaption}>{nextCountdown.caption}</Text>
                      </View>
                    ) : null}
                  </ProgramCard>

                  <ProgramButton variant="line" full label="Ouvrir les activités d’inter-séance" icon="list-outline"
                    onPress={() => openActivities(lastCompleted)} />
                </>
              ) : null}

              {phase === 'ended' ? (
                <ProgramCard highlight>
                  <View style={styles.heroRow}>
                    <ProgramRing fraction={ratio} size={92} big={`${ratioPercent} %`} />
                    <View style={styles.flex}>
                      <Text style={styles.eyebrow}>{isCompleted ? 'PROGRAMME CLÔTURÉ' : awaitingReview ? 'SÉANCE À VALIDER' : 'PROGRAMME TERMINÉ'}</Text>
                      <Text style={styles.heroTitle}>
                        {isCompleted
                          ? 'Toutes les séances sont closes.'
                          : awaitingReview ? 'Il reste une séance à valider.' : allDone ? 'Toutes les séances sont réalisées.' : 'Le programme est en pause.'}
                      </Text>
                      <Text style={styles.secondary}>
                        {completed.length} séance{completed.length > 1 ? 's' : ''} réalisée{completed.length > 1 ? 's' : ''} sur {included.length} · {rangeLabel}
                      </Text>
                    </View>
                  </View>
                  {awaitingReview ? (
                    <ProgramButton variant="primary" full label="Voir la séance à valider" icon="document-text-outline" onPress={() => setReportId(awaitingReview.id)} />
                  ) : null}
                  <ProgramButton variant={!awaitingReview ? 'primary' : 'line'} full label="Voir le bilan" icon="pulse-outline" onPress={() => setReview(true)} />
                  {isCompleted ? <Text style={styles.okText}>Programme clôturé et archivé dans votre suivi.</Text> : null}
                </ProgramCard>
              ) : null}

              {showAwaiting && awaitingReview ? (
                <ProgramCard highlight>
                  <View style={styles.rowBetween}>
                    <Text style={styles.eyebrow}>À VALIDER</Text>
                    <ProgramBadge label="À valider" tone="warn" />
                  </View>
                  <Text style={styles.cardTitle}>{awaitingReview.title} à valider</Text>
                  <Text style={styles.secondary}>En attente de validation du responsable.</Text>
                  <ProgramButton variant="primary" full label="Voir la séance à valider" icon="document-text-outline" onPress={() => setReportId(awaitingReview.id)} />
                </ProgramCard>
              ) : null}

              <View style={styles.listHeader}>
                <Text style={styles.sectionTitle}>Séances programmées</Text>
                <Pressable onPress={() => setFilterOpen(true)} accessibilityRole="button" accessibilityLabel="Filtrer les séances" style={styles.filterButton}>
                  <Text style={styles.filterText}>{filterLabel}</Text>
                  <ProgramIcon name="chevron-down" size={14} color={gold} />
                </Pressable>
              </View>
              <View style={styles.listCard}>
                {visibleSessions.map((session, index) => {
                  const tone = statusTone(session, now);
                  const isActive = session.id === active?.id;
                  const isNext = session.id === nextUp?.id;
                  const secondary = sessionSecondary(session, now);
                  const icon = nodeIcon(session, now, isNext);
                  const moreAfter = hiddenCount > 0 && !showAllSessions;
                  const lineColor = tone === 'ok' || tone === 'warn' ? statusColors[tone] : p.border;
                  const nodeColor = tone === 'muted' ? p.border : statusColors[tone];
                  const textColor = tone === 'muted' ? p.textMuted : statusColors[tone];
                  return (
                    <Pressable
                      key={session.id}
                      accessibilityRole="button"
                      accessibilityLabel={`${session.title} · ${status(session, now)}`}
                      onPress={() => openSession(session)}
                      style={styles.sessionRow}
                    >
                      {index < visibleSessions.length - 1 || moreAfter ? (
                        <View style={[styles.sessionLine, { backgroundColor: lineColor }]} />
                      ) : null}
                      <View style={[styles.sessionNode, { borderColor: nodeColor, backgroundColor: nodeBackground(tone) }]}>
                        {isActive
                          ? <View style={[styles.sessionDot, { backgroundColor: gold }]} />
                          : <ProgramIcon name={icon} size={15} color={textColor} />}
                      </View>
                      <View style={styles.sessionContent}>
                        <Text style={styles.sessionTitle} numberOfLines={1}>{session.title}</Text>
                        <Text style={styles.sessionMeta} numberOfLines={1}>
                          {longDateWithoutYear(session.date)} • {timeRange(session.startTime, session.endTime)}
                        </Text>
                        {session.objective ? <Text style={styles.sessionObjective} numberOfLines={2}>Objectif : {session.objective}</Text> : null}
                      </View>
                      <View style={styles.sessionRight}>
                        <Text style={[styles.sessionStatus, { color: textColor }]} numberOfLines={1}>{status(session, now)}</Text>
                        {secondary ? <Text style={styles.sessionSecondary} numberOfLines={1}>{secondary}</Text> : null}
                      </View>
                      <ProgramIcon name="chevron-forward" size={15} color={p.textMuted} />
                    </Pressable>
                  );
                })}
                {filteredSessions.length === 0 ? <Text style={[styles.secondary, styles.listEmpty]}>Aucune séance dans ce filtre.</Text> : null}
                {hiddenCount > 0 && !showAllSessions ? (
                  <Pressable onPress={() => setShowAllSessions(true)} accessibilityRole="button" style={styles.moreRow}>
                    <Text style={styles.moreText} numberOfLines={2}>
                      Séances {visibleSessions.length + 1} à {filteredSessions.length} · {dateRange(filteredSessions[visibleSessions.length].date, filteredSessions[filteredSessions.length - 1].date)}
                    </Text>
                    <ProgramIcon name="chevron-forward" size={14} color={p.textMuted} />
                  </Pressable>
                ) : null}
                {showAllSessions && filteredSessions.length > 5 ? (
                  <Pressable onPress={() => setShowAllSessions(false)} accessibilityRole="button" style={styles.moreRow}>
                    <Text style={styles.moreText}>Réduire la liste</Text>
                    <ProgramIcon name="chevron-up" size={14} color={p.textMuted} />
                  </Pressable>
                ) : null}
              </View>

              <View style={styles.footerLinks}>
                {phase === 'before' || phase === 'between' ? (
                  <ProgramButton variant="line" label="Faire un point" icon="pulse-outline" onPress={() => setReview(true)} style={styles.flexOne} />
                ) : null}
                <ProgramButton variant="line" label="Vue détaillée" icon="stats-chart-outline" onPress={() => openDetail('graphs')} style={styles.flexOne} />
              </View>
            </>
          )}
        </ScrollView>
      )}

      {showMain && dock ? (
        <View style={[styles.dockWrap, { paddingBottom: Math.max(insets.bottom, 10) + 6 }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={dock.title}
            onPress={() => {
              if (dock.review) setReview(true);
              else openDockLaunch();
            }}
            style={({ pressed }) => [styles.dock, dock.on && styles.dockOn, pressed && styles.pressed]}
          >
            <ProgramIcon name={dock.icon} size={26} color={dock.on ? onGold : p.textMuted} />
            <View style={styles.flex}>
              <Text style={[styles.dockTitle, dock.on && styles.dockTitleOn]}>{dock.title}</Text>
              <Text style={[styles.dockSubtitle, dock.on && styles.dockSubtitleOn]}>{dock.subtitle}</Text>
            </View>
            <ProgramIcon name="chevron-forward" size={20} color={dock.on ? onGold : p.textMuted} />
          </Pressable>
        </View>
      ) : null}

      {launchModal?.kind === 'program' && scheduleSummary ? (
        <LaunchProgramModal
          visible
          programTitle={task.title}
          schedule={scheduleSummary}
          launchMode={nextUp?.launchMode}
          busy={busy}
          error={actionError}
          onClose={closeLaunchModal}
          onLaunchNow={launchProgramNow}
        />
      ) : null}
      {launchModal?.kind === 'session' && modalSession ? (
        <LaunchSessionModal
          visible
          session={modalSession}
          waiting={modalWaiting}
          busy={busy}
          error={actionError}
          onClose={closeLaunchModal}
          onLaunch={launchModalSession}
        />
      ) : null}
      {launchModal?.kind === 'auto' && modalSession ? (
        <AutoConfirmModal
          visible
          session={modalSession}
          busy={busy}
          error={actionError}
          onClose={closeLaunchModal}
          onConfirm={confirmAuto}
          onEditTime={editAutoTime}
          onPostpone={postponeAuto}
          onCancel={cancelAuto}
        />
      ) : null}

      <ProgramModal
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        floatingIcon="ellipsis-horizontal"
        title="Plus d’options"
        subtitle={task.title}
      >
        <MenuItem icon="stats-chart-outline" title="Vue détaillée" subtitle="Graphiques, progression et réglages de la Ling"
          onPress={() => openDetail('graphs')} />
        <MenuItem icon="pulse-outline" title="Faire un point" subtitle="Bilan, progression et clôture du programme"
          onPress={() => { setMenuOpen(false); setReview(true); }} />
        <MenuItem icon="list-outline" title="Historique" subtitle="Journal détaillé des séances et exécutions"
          onPress={() => openDetail('history')} />
        <MenuItem icon="calendar-outline" title="Calendrier" subtitle="Voir les séances dans le calendrier Ling"
          onPress={() => {
            setMenuOpen(false);
            router.push({ pathname: '/LingCalendarScreen', params: { taskId: task.id, initialDate: todayKey() } });
          }} />
        <MenuItem icon="document-text-outline" title="Rapports de séance" subtitle={reportable.length ? `${reportable.length} rapport${reportable.length > 1 ? 's' : ''} disponible${reportable.length > 1 ? 's' : ''}` : 'Aucun rapport pour l’instant'}
          onPress={() => { setMenuOpen(false); setReportsOpen(true); }} />
        {lastReport ? (
          <MenuItem icon="reader-outline" title="Ouvrir le dernier rapport" subtitle={`${lastReport.title} · ${longDate(lastReport.date)}`}
            onPress={() => { setMenuOpen(false); setReportId(lastReport.id); }} />
        ) : null}
        <MenuItem icon="options-outline" title="Paramètres du programme" subtitle="Assistant de paramétrage en 10 étapes"
          onPress={() => {
            setMenuOpen(false);
            router.push({ pathname: '/ProgramCreateScreen', params: { taskId: task.id, mode: 'settings', afterSave: 'back' } });
          }} />
      </ProgramModal>

      <ProgramModal
        visible={filterOpen}
        onClose={() => setFilterOpen(false)}
        icon="funnel-outline"
        title="Filtrer les séances"
        subtitle="Affinez la liste des séances programmées."
      >
        {filterOptions.map((option) => (
          <Pressable
            key={option.id}
            accessibilityRole="button"
            accessibilityState={{ selected: filter === option.id }}
            onPress={() => { setFilter(option.id); setShowAllSessions(false); setFilterOpen(false); }}
            style={[styles.filterRow, filter === option.id && styles.filterRowActive]}
          >
            <Text style={[styles.filterRowText, filter === option.id && styles.filterRowTextActive]}>{option.label}</Text>
            <Text style={styles.filterRowCount}>{filterCounts[option.id]}</Text>
            {filter === option.id ? <ProgramIcon name="checkmark" size={18} color={gold} /> : null}
          </Pressable>
        ))}
      </ProgramModal>

      <ProgramModal
        visible={prepOpen}
        onClose={() => setPrepOpen(false)}
        floatingIcon="bulb-outline"
        title="Bien se préparer"
        subtitle="Alimentation, hydratation, sommeil… Préparez votre corps et votre esprit."
      >
        {prepSession ? (
          <ProgramCard>
            <Text style={styles.eyebrow}>VOTRE PREMIÈRE SÉANCE</Text>
            <Text style={styles.cardTitle}>{prepSession.title}</Text>
            <Text style={styles.secondary}>{schedule(prepSession)}</Text>
            <Text style={styles.secondary}>{prepSession.objective || 'Objectif libre'}</Text>
            {prepSession.actions?.before?.trim() ? (
              <>
                <Text style={styles.eyebrow}>AVANT LA SÉANCE</Text>
                <Text style={styles.secondary}>{prepSession.actions.before.trim()}</Text>
              </>
            ) : null}
            {prepBeforeActivities.length ? (
              <>
                <Text style={styles.eyebrow}>ACTIVITÉS DE PRÉPARATION</Text>
                {prepBeforeActivities.map((item) => (
                  <View key={item.id} style={styles.prepRow}>
                    <ProgramIcon name="ellipse-outline" size={13} color={gold} />
                    <Text style={styles.prepBullet}>{item.title}{item.required ? ' · obligatoire' : ''}</Text>
                  </View>
                ))}
              </>
            ) : null}
            <ProgramButton variant="primary" full label="Ouvrir les activités de la séance" icon="list-outline"
              onPress={() => { setPrepOpen(false); openActivities(prepSession); }} />
            <ProgramButton variant="line" full label="Voir la séance" icon="calendar-outline"
              onPress={() => { setPrepOpen(false); openSession(prepSession, 'details'); }} />
          </ProgramCard>
        ) : null}
        <View style={styles.prepTips}>
          <Text style={styles.eyebrow}>NOS CONSEILS</Text>
          <View style={styles.prepRow}>
            <ProgramIcon name="checkmark-circle-outline" size={15} color={statusColors.ok} />
            <Text style={styles.prepBullet}>Préparez votre espace, votre matériel et vos boissons avant l’heure prévue.</Text>
          </View>
          <View style={styles.prepRow}>
            <ProgramIcon name="checkmark-circle-outline" size={15} color={statusColors.ok} />
            <Text style={styles.prepBullet}>Hydratez-vous régulièrement et respectez votre sommeil.</Text>
          </View>
          <View style={styles.prepRow}>
            <ProgramIcon name="checkmark-circle-outline" size={15} color={statusColors.ok} />
            <Text style={styles.prepBullet}>Ouvrez les activités de la séance pour cocher la préparation obligatoire.</Text>
          </View>
        </View>
      </ProgramModal>

      <ProgramModal
        visible={reportsOpen}
        onClose={() => setReportsOpen(false)}
        floatingIcon="document-text-outline"
        title="Rapports de séance"
        subtitle="Séances terminées, à valider ou déjà rapportées."
      >
        {reportable.length ? reportable.slice().reverse().map((session) => (
          <Pressable
            key={session.id}
            accessibilityRole="button"
            onPress={() => { setReportsOpen(false); setReportId(session.id); }}
            style={styles.reportsRow}
          >
            <View style={styles.flex}>
              <Text style={styles.reportsRowTitle}>{session.title}</Text>
              <Text style={styles.reportsRowMeta}>{schedule(session)}</Text>
              <Text style={[styles.reportsRowMeta, { color: statusTone(session, now) === 'warn' ? statusColors.warn : statusColors.ok }]}>
                {status(session, now)}
              </Text>
            </View>
            <ProgramIcon name="chevron-forward" size={16} color={p.textMuted} />
          </Pressable>
        )) : (
          <Text style={styles.helperText}>Aucun rapport pour l’instant. Terminez une séance pour retrouver son rapport ici.</Text>
        )}
      </ProgramModal>

      <LingClosureSheet task={task} visible={closureOpen} onClose={() => setClosureOpen(false)} onDone={() => setNotice('Programme terminé.')} />
      <FocusDetails title="Bilan du programme" visible={review} onClose={() => { setReview(false); setActionError(''); }}>
        <PeriodTabs label="Vue du bilan" value={bilanTab} onChange={setBilanTab} items={[
          { id: 'programme', label: 'Programme' }, { id: 'seances', label: 'Séances' }, { id: 'inter', label: 'Inter-séance' },
          { id: 'month', label: 'Mois' }, { id: 'cycle', label: 'Cycle' }]} />
        {bilanTab === 'programme' ? (included.length > 0 && completed.length === included.length
          ? <FinalReportView name={task.title} report={finalReport(ordered, activityTotals(ordered, (item) => programActivityResults(item, ordered, linkedExecutions, now)))} />
          : <LingFocusOverview task={task} executions={[]} sessions={ordered} />) : null}
        {bilanTab === 'seances' ? <HistoryTable history={historyRows(ordered)} /> : null}
        {bilanTab === 'inter' ? <InterTable rows={included.slice(0, -1).map((item, index) => {
          const rows = programActivityResults(item, ordered, linkedExecutions, now).filter((entry) => entry.phase === 'between');
          const perf = rows.filter((entry) => entry.target > 0);
          return { label: `S${item.index} → S${included[index + 1].index}`, count: rows.length ? `${rows.filter((entry) => entry.complete).length}/${rows.length}` : '—',
            perf: perf.length ? `${Math.round(perf.reduce((sum, entry) => sum + Math.max(0, Math.min(1, entry.value / entry.target)), 0) / perf.length * 1000) / 10} %`.replace('.', ',') : '—' };
        })} /> : null}
        {bilanTab === 'month' || bilanTab === 'cycle' ? programGroupSummary(ordered, bilanTab, linkedExecutions, now).map((group) => (
          <ProgramCard key={group.label}>
            <Text style={styles.cardTitle}>{group.label}</Text>
            <Text style={styles.secondary}>{group.count} séance(s) · {Math.round(group.actual)} / {group.expected} min</Text>
            <Text style={styles.secondary}>{group.delay} min de retard cumulé</Text>
            {group.between.length ? (
              <Text style={styles.secondary}>
                Inter-séance · {group.between.filter((item) => item.complete).length} / {group.between.length} activités atteintes
              </Text>
            ) : null}
          </ProgramCard>)) : null}
        {included.length > 0 && completed.length === included.length && task.status !== 'completed' ? (
          <ProgramButton variant="primary" label="Terminer le programme" disabled={busy} onPress={() => { setReview(false); setClosureOpen(true); }} />
        ) : null}
        <ProgramButton variant="line" label="Vue détaillée" icon="stats-chart-outline" onPress={() => { setReview(false); openDetail('graphs'); }} />
        {actionError ? <Text style={styles.inlineError}>{actionError}</Text> : null}
      </FocusDetails>

      <FocusDetails title={inActivities?.title ?? 'Activités de la séance'} visible={!!inActivities} onClose={() => setActivityId(undefined)}>
        {inActivities ? (
          <ProgramActivityPanel
            key={inActivities.id}
            session={inActivities}
            computed={programActivityResults(inActivities, ordered, linkedExecutions, now)}
            tasks={linkedTasks}
            nextSession={programSessionInterval(ordered, inActivities).next}
            editable={canWrite}
            canConfigure={canWrite && inActivities.status !== 'cancelled'}
            editConfig={editActivities}
            onEditConfig={setEditActivities}
            onConfigure={(items, validationMode) => recordProgramSessionEvent(task.id, inActivities.id, {
              type: 'configure-activities', at: new Date().toISOString(), items, validationMode,
            })}
            onValue={(id, value) => recordProgramSessionEvent(task.id, inActivities.id, {
              type: 'activity-value', at: new Date().toISOString(), id, value,
            })}
            onOpenTask={(id) => {
              const source = linkedTasks.find((item) => item.id === id);
              if (source) router.push(executionRoute(source, { openExecution: true }) as never);
              else router.push({ pathname: '/TaskDetailParamScreen', params: { taskId: id } });
            }}
          />
        ) : null}
        {inActivities?.actualEndAt && programSessionInterval(ordered, inActivities).next ? (
          <Text style={styles.secondary}>Prochaine séance · {programSessionInterval(ordered, inActivities).next?.title}</Text>
        ) : null}
      </FocusDetails>

      <FocusDetails
        title={panel === 'finish' ? 'Terminer la séance' : panel === 'start' ? 'Lancer la séance' :
          panel === 'actual' ? 'Renseigner le départ réel' : panel === 'postpone' ? 'Reporter la séance' :
            panel === 'schedule' ? 'Modifier la séance' : panel === 'cancel' ? 'Annuler la séance' : selected?.title ?? 'Séance'}
        visible={!!selected}
        onClose={() => { if (!busy) setSelection(undefined); }}
      >
        {selected ? (
          <>
            <ProgramCard>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>{selected.title}</Text>
                <ProgramBadge label={status(selected, now)} tone={statusTone(selected, now)} />
              </View>
              <Text style={styles.secondary}>{schedule(selected)}</Text>
              <Text style={styles.secondary}>{selected.objective || 'Objectif libre'}</Text>
            </ProgramCard>
            {panel === 'details' ? (
              <>
                {selected.postponedFrom ? <Text style={styles.secondary}>Prévue initialement le {selected.postponedFrom}</Text> : null}
                {selected.actions ? Object.entries(selected.actions).filter(([, value]) => !!value).map(([key, value]) => (
                  <ProgramCard key={key}>
                    <Text style={styles.eyebrow}>{key === 'before' ? 'AVANT' : key === 'during' ? 'PENDANT' : 'APRÈS'}</Text>
                    <Text style={styles.secondary}>{value}</Text>
                  </ProgramCard>
                )) : null}
                {selected.sourceTaskId ? (
                  <ProgramButton label="Ouvrir la Ling associée" icon="open-outline" onPress={() => {
                    setSelection(undefined);
                    router.push({ pathname: '/TaskDetailParamScreen', params: { taskId: selected.sourceTaskId } });
                  }} />
                ) : null}
                <ProgramButton label="Activités de la séance" icon="list-outline" onPress={() => openActivities(selected)} />
                {done(selected) || selected.status === 'pending_review' ? (
                  <ProgramButton variant="primary" label="Voir le rapport de cette séance" icon="document-text-outline"
                    onPress={() => { setReportId(selected.id); setSelection(undefined); }} />
                ) : null}
                {selected.actualStartAt && !selected.actualEndAt && !done(selected) ? (
                  <ProgramButton variant="primary" label="Terminer la séance" icon="checkmark" onPress={() => setPanel('finish')} />
                ) : null}
                {planned(selected) ? (
                  <>
                    {openSessionDetailsButton(selected)}
                    {selected.launchMode === 'confirmation' && now < programScheduledStart(selected) ? (
                      <Text style={styles.helperText}>
                        La confirmation sera disponible à l’heure prévue ({timeRange(selected.startTime, selected.endTime)}).
                      </Text>
                    ) : null}
                    <View style={styles.rowWrap}>
                      <ProgramButton label="Modifier" variant="line" icon="create-outline" onPress={() => setPanel('schedule')} style={styles.flexOne} />
                      <ProgramButton label="Reporter" variant="line" icon="repeat-outline" onPress={() => setPanel('postpone')} style={styles.flexOne} />
                    </View>
                    <ProgramButton label="Annuler la séance" variant="line" icon="close" onPress={() => setPanel('cancel')} />
                  </>
                ) : null}
              </>
            ) : null}
            {panel === 'start' ? (
              <>
                {selected.activityItems?.some((item) => item.phase === 'before') ? (
                  <ProgramButton label="Voir la préparation" icon="list-outline" onPress={() => openActivities(selected)} />
                ) : null}
                <Text style={styles.secondary}>Tolérance au départ · {selected.toleranceMinutes ?? 15} min</Text>
                {selected.launchMode === 'confirmation' ? (
                  <>
                    <ProgramButton variant="primary" label="Confirmer l’heure prévue" disabled={busy} onPress={() => startSession('planned')} />
                    <ProgramButton label="Indiquer l’heure réelle" onPress={() => { setDate(dateToKey(new Date())); setPanel('actual'); }} />
                    <ProgramButton label="Reporter" onPress={() => setPanel('postpone')} />
                    <ProgramButton label="Annuler la séance" onPress={() => setPanel('cancel')} />
                  </>
                ) : (
                  <ProgramButton variant="primary" label="Lancer maintenant" icon="play" disabled={busy} onPress={() => startSession('manual')} />
                )}
              </>
            ) : null}
            {panel === 'actual' || panel === 'schedule' || panel === 'postpone' ? (
              <>
                <DateInput accessibilityLabel="Date" value={date} onChangeText={setDate} style={styles.input} placeholderTextColor={p.textMuted} />
                <TimeInput accessibilityLabel="Heure de début" value={start} onChangeText={setStart} style={styles.input} placeholderTextColor={p.textMuted} />
                {panel !== 'actual' ? (
                  <>
                    <TimeInput accessibilityLabel="Heure de fin" value={end} onChangeText={setEnd} style={styles.input} placeholderTextColor={p.textMuted} />
                    <TextInput accessibilityLabel="Objectif de la séance" placeholder="Objectif" value={objective} onChangeText={setObjective} style={styles.input} placeholderTextColor={p.textMuted} />
                  </>
                ) : null}
                <ProgramButton
                  variant="primary"
                  label={panel === 'actual' ? 'Confirmer le départ réel' : 'Enregistrer le planning'}
                  disabled={busy}
                  onPress={() => panel === 'actual' ? startSession('actual') : saveSchedule(panel === 'postpone')}
                />
              </>
            ) : null}
            {panel === 'finish' || panel === 'cancel' ? (
              <>
                {panel === 'finish' && selected.reminders?.report ? <Text style={styles.helperText}>Rappel · compléter le rapport de séance.</Text> : null}
                <TextInput accessibilityLabel="Observation" multiline placeholder="Observation" placeholderTextColor={p.textMuted} value={note} onChangeText={setNote} style={[styles.input, styles.inputMultiline]} />
                {panel === 'finish' ? (
                  <TextInput accessibilityLabel="Justification" multiline placeholder="Justification si écart" placeholderTextColor={p.textMuted}
                    style={[styles.input, styles.inputMultiline]} value={reason} onChangeText={setReason} />
                ) : null}
                <ProgramButton
                  variant="primary"
                  disabled={busy}
                  label={panel === 'finish' ? 'Enregistrer et voir le rapport' : 'Confirmer l’annulation'}
                  onPress={() => panel === 'finish' ? finishSession() : void apply({ type: 'cancel', at: new Date().toISOString(), observation: note.trim() })}
                />
              </>
            ) : null}
            {actionError ? <Text accessibilityRole="alert" style={styles.inlineError}>{actionError}</Text> : null}
          </>
        ) : null}
      </FocusDetails>
    </View>
  );
}

function MenuItem({ icon, title, subtitle, onPress }: {
  icon: ProgramIconName;
  title: string;
  subtitle: string;
  onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.menuItem, pressed && styles.pressed]}>
      <View style={styles.menuIcon}><ProgramIcon name={icon} size={18} color={gold} /></View>
      <View style={styles.menuContent}>
        <Text style={styles.menuTitle}>{title}</Text>
        <Text style={styles.menuSubtitle}>{subtitle}</Text>
      </View>
      <ProgramIcon name="chevron-forward" size={16} color={p.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, minWidth: 0, backgroundColor: p.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 6,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: p.border,
    backgroundColor: p.background,
  },
  headerIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingLeft: 2 },
  brandText: { color: gold, fontSize: 20, fontWeight: '500', letterSpacing: 0.2 },
  headerTitle: { flex: 1, minWidth: 0, color: p.text, fontSize: 17, fontWeight: '600', textAlign: 'center', marginHorizontal: 4 },
  content: { width: '100%', maxWidth: 580, alignSelf: 'center', padding: 14, paddingBottom: 28, gap: 12 },
  flex: { flex: 1, minWidth: 0 },
  flexOne: { flex: 1 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  eyebrow: { color: gold, fontSize: 12, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase', lineHeight: 16 },
  heroTitle: { color: p.text, fontSize: 21, fontWeight: '700', lineHeight: 25 },
  cardTitle: { color: p.text, fontSize: 18, fontWeight: '700', lineHeight: 22 },
  nextTitle: { color: p.text, fontSize: 18, fontWeight: '700', lineHeight: 22 },
  interTitle: { color: p.text, fontSize: 16, fontWeight: '700', lineHeight: 21 },
  secondary: { color: p.textSecondary, fontSize: 14, lineHeight: 20 },
  mutedStrong: { color: p.text, fontSize: 14, lineHeight: 19 },
  helperText: { color: p.textMuted, fontSize: 13, lineHeight: 18 },
  okText: { color: statusColors.ok, fontSize: 13.5, fontWeight: '600', lineHeight: 19 },
  warnText: { color: statusColors.warn, fontSize: 13.5, lineHeight: 19 },
  inlineError: { color: p.danger, fontSize: 13.5, lineHeight: 19 },
  bigTime: { color: gold, fontSize: 27, fontWeight: '800', lineHeight: 32, marginTop: 2 },
  bigTimeSmall: { fontSize: 15, fontWeight: '600' },
  programDay: { color: gold, fontSize: 17, fontWeight: '700', lineHeight: 22 },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4, marginBottom: 4 },
  progressPercent: { color: gold, fontSize: 13, fontWeight: '700', minWidth: 38, textAlign: 'right' },
  progressTall: { marginVertical: 4 },
  heroRow: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  seedCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: 'rgba(241,199,119,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(241,199,119,0.08)',
  },
  statsRow: { flexDirection: 'row', marginVertical: 6, alignItems: 'stretch' },
  nextCardRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  countdownBox: {
    minWidth: 88,
    borderWidth: 1,
    borderColor: 'rgba(241,199,119,0.45)',
    borderRadius: 16,
    paddingHorizontal: 8,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(241,199,119,0.06)',
  },
  countdownLabel: { color: gold, fontSize: 12, fontWeight: '800', letterSpacing: 0.5 },
  countdownValue: { color: gold, fontSize: 16, fontWeight: '800', lineHeight: 20, textAlign: 'center' },
  countdownCaption: { color: p.textMuted, fontSize: 12, lineHeight: 16, textAlign: 'center' },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginTop: 2 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaText: { color: p.textMuted, fontSize: 12.5, lineHeight: 17 },
  pathRow: { flexDirection: 'row', alignItems: 'flex-start', paddingTop: 8, paddingBottom: 2 },
  pathItemWrap: { flexDirection: 'row', alignItems: 'flex-start' },
  pathItem: { width: 58, alignItems: 'center', gap: 4 },
  pathCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 1.5,
    borderColor: p.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: p.background,
  },
  pathCircleOn: { borderColor: gold, backgroundColor: 'rgba(241,199,119,0.1)' },
  pathTitle: { color: p.text, fontSize: 12, fontWeight: '600', textAlign: 'center' },
  pathTitleOn: { color: gold },
  pathDate: { color: p.textMuted, fontSize: 12, textAlign: 'center' },
  pathConnector: { width: 14, borderTopWidth: 2, borderStyle: 'dotted', borderColor: p.border, marginTop: 22 },
  tipRow: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  tipIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: 'rgba(241,199,119,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tipTitle: { color: p.text, fontSize: 15, fontWeight: '700', lineHeight: 20, marginBottom: 2 },
  tipButton: { alignSelf: 'flex-start' },
  roundIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: 'rgba(241,199,119,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(241,199,119,0.06)',
  },
  activeRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  interHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  interTimeline: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6, marginBottom: 2 },
  interStep: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0 },
  timelineNode: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: p.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: p.surface,
  },
  timelineLabel: { color: gold, fontSize: 12, fontWeight: '800', letterSpacing: 0.5 },
  timelineDate: { color: p.textMuted, fontSize: 12.5 },
  dashedConnector: { flex: 1, minWidth: 16, borderTopWidth: 2, borderStyle: 'dashed', borderColor: 'rgba(241,199,119,0.5)', marginHorizontal: 2 },
  listHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4, marginHorizontal: 2 },
  sectionTitle: { color: p.text, fontSize: 18, fontWeight: '600' },
  filterButton: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, paddingLeft: 8 },
  filterText: { color: gold, fontSize: 14, fontWeight: '500' },
  listCard: {
    borderWidth: 1,
    borderColor: p.border,
    borderRadius: 20,
    backgroundColor: p.surface,
    paddingVertical: 4,
    overflow: 'hidden',
  },
  sessionRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 64,
    position: 'relative',
  },
  sessionLine: { position: 'absolute', left: 27, top: 42, bottom: -14, width: 2, borderRadius: 1 },
  sessionNode: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
    zIndex: 1,
  },
  sessionDot: { width: 11, height: 11, borderRadius: 5.5 },
  sessionContent: { flex: 1, minWidth: 0, gap: 2 },
  sessionTitle: { color: p.text, fontSize: 15.5, fontWeight: '700', lineHeight: 20 },
  sessionMeta: { color: p.textMuted, fontSize: 12, lineHeight: 16 },
  sessionObjective: { color: p.textMuted, fontSize: 12.5, lineHeight: 17 },
  sessionRight: { alignItems: 'flex-end', maxWidth: 104, gap: 1, paddingTop: 1 },
  sessionStatus: { fontSize: 12.5, fontWeight: '600', lineHeight: 16, textAlign: 'right' },
  sessionSecondary: { color: p.textMuted, fontSize: 12, lineHeight: 16, textAlign: 'right' },
  moreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    minHeight: 46,
    paddingHorizontal: 14,
    borderTopWidth: 1,
    borderTopColor: p.border,
  },
  moreText: { flex: 1, color: p.textMuted, fontSize: 13.5, lineHeight: 18 },
  listEmpty: { paddingHorizontal: 14, paddingVertical: 14 },
  footerLinks: { flexDirection: 'row', gap: 8, marginTop: 2 },
  dockWrap: { paddingHorizontal: 14, paddingTop: 8, backgroundColor: p.background },
  dock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: p.border,
    backgroundColor: p.surface,
  },
  dockOn: { backgroundColor: gold, borderColor: gold },
  dockTitle: { color: p.text, fontSize: 17, fontWeight: '700' },
  dockTitleOn: { color: onGold },
  dockSubtitle: { color: p.textMuted, fontSize: 12.5, lineHeight: 17 },
  dockSubtitleOn: { color: onGold, opacity: 0.82 },
  pressed: { opacity: 0.82 },
  reminderBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: 'rgba(241,199,119,0.35)',
    backgroundColor: 'rgba(241,199,119,0.08)',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  reminderBarText: { flex: 1, color: gold, fontSize: 13, fontWeight: '600', lineHeight: 18 },
  toast: { backgroundColor: gold, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12 },
  toastText: { color: onGold, fontSize: 14, fontWeight: '700', lineHeight: 19 },
  errorAction: { alignSelf: 'flex-start', marginTop: 8 },
  input: {
    borderWidth: 1,
    borderColor: p.border,
    backgroundColor: p.surfaceElevated,
    color: p.text,
    borderRadius: 12,
    minHeight: 60,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 20, fontWeight: '700', },
  inputMultiline: { minHeight: 76, textAlignVertical: 'top', fontSize: 20, fontWeight: '700', },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: p.border,
    backgroundColor: p.surface,
    marginBottom: 8,
  },
  filterRowActive: { borderColor: gold, backgroundColor: 'rgba(241,199,119,0.08)' },
  filterRowText: { flex: 1, color: p.text, fontSize: 15 },
  filterRowTextActive: { color: gold, fontWeight: '700' },
  filterRowCount: { color: p.textMuted, fontSize: 13 },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: p.border,
    backgroundColor: p.surface,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
  },
  menuIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1.5,
    borderColor: 'rgba(241,199,119,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuContent: { flex: 1, minWidth: 0, gap: 1 },
  menuTitle: { color: p.text, fontSize: 15, fontWeight: '600' },
  menuSubtitle: { color: p.textMuted, fontSize: 12.5, lineHeight: 16 },
  reportsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderWidth: 1,
    borderColor: p.border,
    backgroundColor: p.surface,
    borderRadius: 14,
    padding: 12,
    marginBottom: 8,
  },
  reportsRowTitle: { color: p.text, fontSize: 14.5, fontWeight: '600' },
  reportsRowMeta: { color: p.textMuted, fontSize: 12.5, lineHeight: 17 },
  prepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 4 },
  prepBullet: { flex: 1, color: p.textMuted, fontSize: 13.5, lineHeight: 19 },
  prepTips: { gap: 4, marginTop: 2 },
});
