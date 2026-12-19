import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { ActivityIndicator, Modal, ScrollView, StyleSheet, Switch, Text, View, useWindowDimensions } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AddLingSheet } from '@/components/AddLingSheet';
import { OptionLink, OptionsSheet } from '@/components/kit/OptionsSheet';
import ChronocomptaScreenV2 from '@/app/ChronocomptaScreenV2';
import ChronometerScreen from '@/app/ChronometerScreen';
import CountingListScreen from '@/app/CountingListScreen';
import CounterExecutionScreen from '@/app/CounterExecutionScreen';
import IntervalExecutionScreen from '@/app/IntervalExecutionScreen';
import PointageScreen from '@/app/PointageScreen';
import ProgramSessionsScreen from '@/app/ProgramSessionsScreen';
import RechuteScreen from '@/app/RechuteScreen';
import ValeurSimpleScreen from '@/app/ValeurSimpleScreen';
import { createCombination, subscribeCombinations, updateCombination } from '@/services/combinationsService';
import { todayKey } from '@/utils/date';
import { saveTask, subscribeExecutionsForTask, subscribeTasks, updateExecution, updateExecutionJustification } from '@/services/tasksService';
import { activePalette as p } from '@/utils/activePalette';
import { formatDuration, buildCommit, combinationsOf, type SessionAddition } from '@/utils/combinationModel';
import { EmbeddedExecution } from '@/utils/embeddedExecution';
import { emitFusion } from '@/utils/fusionClock';
import QuickDeclareScreen from '@/app/QuickDeclareScreen';
import { executionRoute } from '@/utils/executionNavigation';
import { quickLingForm, type QuickLingType } from '@/utils/quickLing';
import { getExecutionEffectiveValue, type Combination, type Execution, type Task } from '@/utils/types';

const PAGES: Record<string, ComponentType> = {
  '/CounterExecutionScreen': CounterExecutionScreen,
  '/ValeurSimpleScreen': ValeurSimpleScreen,
  '/ChronometerScreen': ChronometerScreen,
  '/IntervalExecutionScreen': IntervalExecutionScreen,
  '/PointageScreen': PointageScreen,
  '/CountingListScreen': CountingListScreen,
  '/ProgramSessionsScreen': ProgramSessionsScreen,
  '/RechuteScreen': RechuteScreen,
  '/ChronocomptaScreenV2': ChronocomptaScreenV2,
};

/** Page d'exécution d'une Ling : types légers (Exécution, Calcul List) ou fenêtre propre au type. */
function pageFor(task: Task): ComponentType | undefined {
  if (task.trackingType === 'execution' || task.trackingType === 'list_calculated') return QuickDeclareScreen;
  return PAGES[executionRoute(task).pathname];
}

/**
 * Exécution commune : chaque Ling garde sa vraie fenêtre d'exécution, on balaie de l'une à l'autre.
 * Paramètres : `ids` (Ling, le premier est l'origine), `combinationId` (optionnel), `add=1` (ouvre l'ajout).
 */
export default function CombinedExecutionScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { ids, combinationId, add } = useLocalSearchParams<{ ids?: string; combinationId?: string; add?: string }>();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [combos, setCombos] = useState<Combination[]>([]);
  const [baseIds, setBaseIds] = useState<string[]>([]);
  const [additions, setAdditions] = useState<SessionAddition[]>([]);
  const [index, setIndex] = useState(0);
  const [addOpen, setAddOpen] = useState(add === '1');
  const [saveOpen, setSaveOpen] = useState(false);
  const [reportsOpen, setReportsOpen] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [toast, setToast] = useState('');
  const lastTap = useRef(0);
  const [started, setStarted] = useState(false);
  const [firstIdx, setFirstIdx] = useState(0);
  const [doneToday, setDoneToday] = useState<Record<string, number>>({});
  const scroller = useRef<ScrollView>(null);
  const startedAt = useRef(new Date().toISOString());

  useEffect(() => {
    const stopTasks = subscribeTasks(setTasks, undefined, true, true);
    const stopCombos = subscribeCombinations(setCombos);
    return () => { stopTasks(); stopCombos(); };
  }, []);

  const combination = useMemo(() => combos.find((c) => c.id === combinationId) ?? null, [combos, combinationId]);
  useEffect(() => {
    const fromParam = (ids ?? '').split(',').filter(Boolean);
    const fromCombo = combination ? combination.memberIds : [];
    const next = Array.from(new Set([...fromParam, ...fromCombo]));
    setBaseIds((prev) => (prev.join() === next.join() ? prev : next));
  }, [ids, combination]);

  const orderedIds = useMemo(() => [...baseIds, ...additions.map((a) => a.taskId).filter((id) => !baseIds.includes(id))], [baseIds, additions]);
  const pages = useMemo(() => orderedIds.map((id) => tasks.find((t) => t.id === id)).filter((t): t is Task => !!t), [orderedIds, tasks]);
  const pageKey = pages.map((t) => t.id).join(',');
  useEffect(() => {
    const today = todayKey();
    const stops = pages.map((t) => subscribeExecutionsForTask(t.id, (rows) => {
      const n = rows.filter((e) => e.status === 'done' && e.date === today).length;
      setDoneToday((prev) => (prev[t.id] === n ? prev : { ...prev, [t.id]: n }));
    }));
    return () => stops.forEach((stop) => stop());
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageKey]);
  const sequential = (combination?.launchMode ?? 'simultaneous') === 'sequential';
  const timerLink = combination?.timerLink ?? ((combination?.timerMode ?? 'fusion') === 'fusion' ? 'auto' : 'none');
  const firstUndone = pages.findIndex((t) => !doneToday[t.id]);
  const maxIndex = sequential ? (firstUndone === -1 ? pages.length - 1 : firstUndone) : pages.length - 1;
  const goTo = useCallback((i: number) => { setIndex(i); scroller.current?.scrollTo({ x: width * i, animated: true }); }, [width]);
  // L'un après l'autre : quand la Ling en cours est faite, la suivante s'ouvre.
  useEffect(() => { if (sequential && firstUndone > index) goTo(firstUndone); }, [sequential, firstUndone]); // eslint-disable-line react-hooks/exhaustive-deps
  const originId = baseIds[0] ?? '';
  const origin = tasks.find((t) => t.id === originId);

  const candidates = useMemo(() => tasks.filter((t) => !orderedIds.includes(t.id) && !t.hidden && t.trackingType !== 'combination' && pageFor(t)), [tasks, orderedIds]);

  const addExisting = useCallback((task: Task) => {
    setAdditions((prev) => (prev.some((a) => a.taskId === task.id) ? prev : [...prev, { taskId: task.id, title: task.title, isNew: false }]));
    setAddOpen(false);
    setTimeout(() => scroller.current?.scrollTo({ x: width * orderedIds.length, animated: true }), 120);
  }, [orderedIds.length, width]);

  const createNew = useCallback(async (title: string, type: QuickLingType) => {
    const task = await saveTask(quickLingForm(title, type));
    setAdditions((prev) => [...prev, { taskId: task.id, title: task.title, isNew: true }]);
    setAddOpen(false);
    setTimeout(() => scroller.current?.scrollTo({ x: width * orderedIds.length, animated: true }), 300);
  }, [orderedIds.length, width]);

  const afterReports = () => { setReportsOpen(false); if (additions.length) setSaveOpen(true); else router.back(); };
  const finish = () => setReportsOpen(true);
  // Information passagère : « 2/3 · titre » apparaît puis disparaît seule (superposée, sans décaler la fenêtre).
  useEffect(() => {
    if (pages.length < 2) return undefined;
    setToast(`${index + 1}/${pages.length} · ${pages[index]?.title ?? ''}`);
    const t = setTimeout(() => setToast(''), 1800);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, pages.length]);
  const autoStarted = useRef(false);
  const hasTimersEarly = pages.some((t) => t.trackingType === 'chronometer' || t.trackingType === 'chronocompta' || (t.trackingType === 'simple' && t.valueConfig.intervalMode === 'time'));
  // Lancement d'une combinaison à chronos fusionnels : ils démarrent d'eux-mêmes (relancé une fois, le démarrage est idempotent).
  useEffect(() => {
    if (autoStarted.current || !combination || timerLink !== 'auto' || !hasTimersEarly) return undefined;
    autoStarted.current = true;
    setTimeout(() => emitFusion('start'), 1000);
    setTimeout(() => emitFusion('start'), 2500);
    return undefined;
  }, [combination, hasTimersEarly, timerLink]);
  const hasTimers = hasTimersEarly;

  if (!pages.length) {
    return <View style={[s.root, s.center]}><ActivityIndicator color={p.primary} /></View>;
  }

  const isDuration = (t: Task) => t.trackingType === 'chronometer' || t.trackingType === 'chronocompta' || t.trackingType === 'execution' || (t.trackingType === 'simple' && t.valueConfig.intervalMode === 'time');
  const durationPages = pages.filter(isDuration);
  const showHome = !!combination && timerLink === 'manual' && hasTimers && !started;
  const doneCount = pages.filter((t) => doneToday[t.id]).length;

  const head = (
    <View style={[s.bar, { paddingTop: Math.max(insets.top, 8) }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Terminer" onPress={finish} style={s.ib}><Ionicons name="close" size={22} color={p.text} /></Pressable>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={s.title}>{combination?.name ?? (pages.length > 1 ? 'Exécution commune' : origin?.title ?? 'Exécution')}</Text>
        <Text numberOfLines={1} style={s.sub}>{showHome ? `Combinaison · ${pages.length} Ling` : `${pages[index]?.title ?? ''}${pages.length > 1 ? ` · ${index + 1}/${pages.length}` : ''}`}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Options" onPress={() => setOptionsOpen(true)} style={s.ib}><Ionicons name="ellipsis-horizontal" size={22} color={p.text} /></Pressable>
    </View>
  );
  const band = pages.length > 1 ? (
    <View style={s.band}>
      <Text style={s.bandT}>Aujourd’hui</Text>
      <Text style={s.sub}>{doneCount} / {pages.length} faites</Text>
    </View>
  ) : null;

  if (showHome) {
    return (
      <View style={s.root}>
        {head}{band}
        <ScrollView contentContainerStyle={{ gap: 8, padding: 14 }}>
          <Text style={s.label}>Ling durée · démarrage automatique</Text>
          {durationPages.map((t) => {
            const on = pages.indexOf(t) === firstIdx;
            return (
              <Pressable key={t.id} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => setFirstIdx(pages.indexOf(t))} style={[s.homeRow, on && s.homeRowOn]}>
                <View style={[s.radio, on && s.radioOn]} />
                <View style={{ flex: 1, minWidth: 0 }}><Text style={s.rowT} numberOfLines={1}>{t.title}</Text></View>
                <Text style={s.auto}>Automatique</Text>
              </Pressable>
            );
          })}
          <Text style={s.sub}>Touchez une Ling pour commencer par elle. « Commencer » déclenche les chronos liés.</Text>
          {pages.filter((t) => !isDuration(t)).length ? <Text style={[s.label, { marginTop: 8 }]}>Autres Ling</Text> : null}
          {pages.filter((t) => !isDuration(t)).map((t) => (
            <Pressable key={t.id} accessibilityRole="button" onPress={() => { setStarted(true); goTo(pages.indexOf(t)); }} style={s.homeRow}>
              <View style={{ flex: 1, minWidth: 0 }}><Text style={s.rowT} numberOfLines={1}>{t.title}</Text></View>
              <Ionicons name="chevron-forward" size={16} color={p.textMuted} />
            </Pressable>
          ))}
        </ScrollView>
        <View style={[s.homeCta, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          <Pressable accessibilityRole="button" onPress={() => { setStarted(true); setTimeout(() => goTo(firstIdx), 50); setTimeout(() => emitFusion('start'), 900); setTimeout(() => emitFusion('start'), 2400); }} style={s.cta}><Text style={s.ctaText}>Commencer</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={() => setStarted(true)} style={s.ghost}><Text style={s.ghostText}>Lancer à la main</Text></Pressable>
        </View>
        <AddLingSheet visible={addOpen} candidates={candidates} onClose={() => setAddOpen(false)} onPickExisting={addExisting} onCreate={createNew} />
        <OptionsSheet visible={optionsOpen} onClose={() => setOptionsOpen(false)} title="Options">
          <OptionLink icon="add-circle-outline" label="Ajouter une Ling" onPress={() => { setOptionsOpen(false); setAddOpen(true); }} />
        </OptionsSheet>
      </View>
    );
  }

  return (
    <View style={s.root}>
      <ScrollView ref={scroller} horizontal pagingEnabled scrollEnabled={!sequential} showsHorizontalScrollIndicator={false} scrollEventThrottle={32} onScroll={(e) => { const next = Math.round(e.nativeEvent.contentOffset.x / width); if (next !== index) setIndex(next); }} style={{ flex: 1 }}>
        {pages.map((task) => {
          const Page = pageFor(task);
          return (
            <View key={task.id} style={{ width, flex: 1 }}>
              {Page ? (
                <EmbeddedExecution params={{ taskId: task.id }}><Page /></EmbeddedExecution>
              ) : (
                <View style={s.center}>
                  <Text style={s.title}>{task.title}</Text>
                  <Text style={s.sub}>Ce type de Ling s’exécute dans sa propre fenêtre.</Text>
                  <Pressable accessibilityRole="button" onPress={() => router.push(executionRoute(task, { openExecution: true }) as never)} style={s.open}><Text style={s.openText}>Ouvrir</Text></Pressable>
                </View>
              )}
            </View>
          );
        })}
      </ScrollView>
      {/* Zone haute : double appui (ou poignée) → panneau flottant de la combinaison. Rien ne décale la fenêtre. */}
      <Pressable accessibilityLabel="Afficher la combinaison (double appui)" onPress={() => { const now = Date.now(); if (now - lastTap.current < 350) setPanelOpen(true); lastTap.current = now; }}
        style={{ height: Math.max(insets.top, 6), left: 0, position: 'absolute', right: 0, top: 0 }} />
      <Pressable accessibilityRole="button" accessibilityLabel="Combinaison : afficher le panneau" hitSlop={10} onPress={() => setPanelOpen(true)}
        style={{ alignSelf: 'center', backgroundColor: p.border, borderRadius: 3, height: 5, position: 'absolute', top: Math.max(insets.top, 6) - 4 > 0 ? Math.max(insets.top, 6) - 4 : 1, width: 36 }} />
      {toast && !panelOpen ? (
        <View pointerEvents="none" style={[s.toast, { top: Math.max(insets.top, 8) + 6 }]}><Text style={s.toastT} numberOfLines={1}>{toast}</Text></View>
      ) : null}
      {panelOpen ? (
        <View style={s.panelLayer}>
          <Pressable accessibilityLabel="Fermer le panneau" onPress={() => setPanelOpen(false)} style={s.panelDim} />
          <View style={[s.panel, { paddingTop: Math.max(insets.top, 8) + 6 }]}>
            <View style={{ alignItems: 'center', flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={s.title}>{combination?.name ?? (pages.length > 1 ? 'Exécution commune' : origin?.title ?? 'Exécution')}</Text>
                <Text numberOfLines={1} style={s.sub}>{pages.length > 1 ? `${index + 1}/${pages.length} · ` : ''}{doneCount} / {pages.length} faite{doneCount > 1 ? 's' : ''} aujourd’hui</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Options" onPress={() => { setPanelOpen(false); setOptionsOpen(true); }} style={s.ib}><Ionicons name="ellipsis-horizontal" size={22} color={p.text} /></Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Terminer la séance" onPress={() => { setPanelOpen(false); finish(); }} style={s.ib}><Ionicons name="checkmark-done" size={22} color={p.primary} /></Pressable>
            </View>
            {hasTimers && timerLink !== 'none' ? (
              <View style={s.timers}>
                <Text style={s.timersLabel}>⏱ Chronos</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Lancer tous les chronos" onPress={() => emitFusion('start')} style={s.timerBtn}><Text style={s.timerText}>▶ Tout lancer</Text></Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel="Arrêter tous les chronos" onPress={() => emitFusion('stop')} style={s.timerBtn}><Text style={s.timerText}>■ Tout arrêter</Text></Pressable>
              </View>
            ) : null}
            {pages.length > 1 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips} style={{ flexGrow: 0 }}>
                {pages.map((t, i) => {
                  const locked = i > maxIndex;
                  const done = !!doneToday[t.id];
                  return (
                    <Pressable key={t.id} accessibilityRole="tab" accessibilityState={{ selected: i === index, disabled: locked }} disabled={locked} onPress={() => { goTo(i); setPanelOpen(false); }} style={[s.chip, i === index && s.chipOn, done && s.chipDone, locked && { opacity: 0.5 }]}>
                      <Text style={[s.chipText, i === index && { color: p.primary }, done && { color: p.success }]} numberOfLines={1}>{locked ? '🔒 ' : done ? '✓ ' : ''}{t.title}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}
          </View>
        </View>
      ) : null}
      <OptionsSheet visible={optionsOpen} onClose={() => setOptionsOpen(false)} title="Options">
        <OptionLink icon="add-circle-outline" label="Ajouter une Ling" onPress={() => { setOptionsOpen(false); setAddOpen(true); }} />
      </OptionsSheet>
      <AddLingSheet visible={addOpen} candidates={candidates} onClose={() => setAddOpen(false)} onPickExisting={addExisting} onCreate={createNew} />
      {reportsOpen ? <ReportsSheet tasks={pages} onDone={afterReports} onClose={() => setReportsOpen(false)} /> : null}
      {saveOpen && origin ? (
        <SaveSheet
          sessionStartedAt={startedAt.current}
          origin={origin}
          additions={additions}
          combination={combination}
          existingCombos={combinationsOf(origin.id, combos)}
          onClose={() => setSaveOpen(false)}
          onDone={() => { setSaveOpen(false); router.back(); }}
        />
      ) : null}
    </View>
  );
}

type ReportRow = { task: Task; unsent: Execution[]; added: number };

/** Fin de séance : résumé, puis processus de rapports pas à pas (1/3, 2/3…). Rien à envoyer : on passe à la suite. */
function ReportsSheet({ tasks, onDone, onClose }: { tasks: Task[]; onDone: () => void; onClose: () => void }) {
  const [byTask, setByTask] = useState<Record<string, Execution[]>>({});
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<number | null>(null); // null = résumé ; nombre = rapport en cours ; -1 = terminé
  const [sent, setSent] = useState<Record<string, boolean>>({});
  const [comment, setComment] = useState('');
  const [stars, setStars] = useState(0);
  const [lateReason, setLateReason] = useState('');

  useEffect(() => {
    const stops = tasks.map((t) => subscribeExecutionsForTask(t.id, (rows) => setByTask((prev) => ({ ...prev, [t.id]: rows }))));
    const timer = setTimeout(() => setReady(true), 700);
    return () => { stops.forEach((stop) => stop()); clearTimeout(timer); };
  }, [tasks]);

  const rowsRef = useRef<ReportRow[] | null>(null);
  const live: ReportRow[] = tasks.map((task) => {
    const unsent = (byTask[task.id] ?? []).filter((e) => e.status === 'done' && e.reportStatus !== 'sent');
    return { task, unsent, added: unsent.reduce((n, e) => n + getExecutionEffectiveValue(e), 0) };
  }).filter((row) => row.unsent.length > 0);
  if (ready && !rowsRef.current) rowsRef.current = live;
  const rows = rowsRef.current ?? live;

  const finished = useRef(false);
  useEffect(() => { if (ready && rows.length === 0 && !finished.current) { finished.current = true; onDone(); } }, [ready, rows.length, onDone]);
  if (!ready || rows.length === 0) return null;

  const total = rows.length;
  const fmt = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',');
  const resetFields = () => { setComment(''); setStars(0); setLateReason(''); };
  const next = (from: number) => { resetFields(); setStep(from + 1 >= total ? -1 : from + 1); };

  const sendRow = async (row: ReportRow) => {
    setBusy(true); setError(null);
    try {
      for (const e of row.unsent) await updateExecution(row.task.id, e.id, { reportStatus: 'sent' });
      const last = row.unsent[row.unsent.length - 1];
      if (last && (comment.trim() || stars > 0)) await updateExecution(row.task.id, last.id, {
        ...(comment.trim() ? { note: [last.note, comment.trim()].filter(Boolean).join('\n') } : {}),
        ...(stars > 0 ? { extraReportValues: { ...(last.extraReportValues ?? {}), appreciation: String(stars) } } : {}),
      });
      if (last && lateReason.trim()) await updateExecutionJustification(row.task.id, last.id, lateReason);
      setSent((prev) => ({ ...prev, [row.task.id]: true }));
      return true;
    } catch (e) { setError(e instanceof Error ? e.message : 'Envoi impossible.'); return false; } finally { setBusy(false); }
  };

  const sentCount = Object.values(sent).filter(Boolean).length;
  const bar = (current: number) => (
    <View style={s.stepper}>{rows.map((r, i) => <View key={r.task.id} style={[s.stepSeg, (sent[r.task.id] || (current === -1)) && { backgroundColor: p.success }, i === current && !sent[r.task.id] && { backgroundColor: p.primary }]} />)}</View>
  );

  const body = (() => {
    if (step === null) {
      return (
        <>
          <Text style={s.title}>Séance terminée</Text>
          <Text style={s.sub}>Voici ce qui a été fait.</Text>
          <ScrollView style={{ maxHeight: 280 }} contentContainerStyle={{ gap: 8 }}>
            {rows.map((row) => (
              <View key={row.task.id} style={s.row}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text numberOfLines={1} style={s.rowT}>{row.task.title}</Text>
                  <Text style={s.sub}>{row.unsent.length} exécution{row.unsent.length > 1 ? 's' : ''} à envoyer</Text>
                </View>
                <Text style={s.rowT}>+{fmt(row.added)}</Text>
              </View>
            ))}
          </ScrollView>
          <View style={s.row}><Text style={[s.sub, { flex: 1 }]}>Rapports à envoyer</Text><Text style={s.rowT}>{sentCount} / {total} envoyés</Text></View>
          <Pressable accessibilityRole="button" onPress={() => setStep(0)} style={s.cta}><Text style={s.ctaText}>Commencer les rapports</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={onDone} style={s.ghost}><Text style={s.ghostText}>Plus tard</Text></Pressable>
        </>
      );
    }
    if (step === -1) {
      return (
        <>
          {bar(-1)}
          <Text style={[s.title, { textAlign: 'center', marginTop: 8 }]}>{sentCount === total ? 'Tous les rapports sont envoyés' : 'Rapports terminés'}</Text>
          <Text style={[s.sub, { textAlign: 'center' }]}>{sentCount} / {total} envoyé{sentCount > 1 ? 's' : ''}{sentCount < total ? ' · les autres restent à envoyer' : ''}</Text>
          <Pressable accessibilityRole="button" onPress={onDone} style={s.cta}><Text style={s.ctaText}>Fermer</Text></Pressable>
        </>
      );
    }
    const row = rows[step];
    const last = step === total - 1;
    return (
      <>
        <Text style={s.title}>Rapport {step + 1}/{total}</Text>
        {bar(step)}
        <View style={s.row}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={s.rowT}>{row.task.title}</Text>
            <Text style={s.sub}>{row.unsent.length} exécution{row.unsent.length > 1 ? 's' : ''} · cumul {fmt((byTask[row.task.id] ?? []).filter((e) => e.status === 'done').reduce((n, e) => n + getExecutionEffectiveValue(e), 0))}</Text>
          </View>
          <Text style={s.rowT}>+{fmt(row.added)}</Text>
        </View>
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: 6 }}>
          <Text style={s.sub}>Appréciation</Text>
          {[1, 2, 3, 4, 5].map((n) => (
            <Pressable key={n} accessibilityRole="button" accessibilityLabel={`${n} étoile${n > 1 ? 's' : ''}`} onPress={() => setStars(stars === n ? 0 : n)} hitSlop={6}>
              <Text style={{ color: n <= stars ? p.primary : p.border, fontSize: 24 }}>★</Text>
            </Pressable>
          ))}
        </View>
        <TextInput accessibilityLabel="Justification du retard" value={lateReason} onChangeText={setLateReason} placeholder="Justification d’un retard (facultatif)" placeholderTextColor={p.textMuted} style={s.input} />
        <TextInput accessibilityLabel="Commentaire" value={comment} onChangeText={setComment} placeholder="Commentaire (facultatif)" placeholderTextColor={p.textMuted} multiline style={[s.input, { minHeight: 64, paddingTop: 10 }]} />
        {error ? <Text style={s.error}>{error}</Text> : null}
        <Pressable accessibilityRole="button" disabled={busy} onPress={() => void sendRow(row).then((ok) => { if (ok) next(step); })} style={[s.cta, busy && { opacity: 0.5 }]}>
          {busy ? <ActivityIndicator color={p.primaryText} /> : <Text style={s.ctaText}>{last ? 'Envoyer et terminer' : 'Envoyer et passer au suivant'}</Text>}
        </Pressable>
        <Pressable accessibilityRole="button" disabled={busy} onPress={() => next(step)} style={s.ghost}><Text style={s.ghostText}>Passer ce rapport</Text></Pressable>
      </>
    );
  })();

  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <View style={s.overlay}>
        <Pressable style={s.backdrop} onPress={onClose} />
        <View style={s.sheet}>
          <View style={s.handle} />
          {body}
        </View>
      </View>
    </Modal>
  );
}

function SaveSheet({ sessionStartedAt, origin, additions, combination, existingCombos, onClose, onDone }: { origin: Task; additions: SessionAddition[]; combination: Combination | null; existingCombos: Combination[]; sessionStartedAt: string; onClose: () => void; onDone: () => void }) {
  const [keep, setKeep] = useState(true);
  const [name, setName] = useState(combination?.name ?? '');
  const [hidden, setHidden] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  void existingCombos;

  const save = async () => {
    const result = buildCommit({ originId: origin.id, originTitle: origin.title, additions, keep, name: combination ? combination.name : name, hiddenIds: hidden, sessionStartedAt });
    if (!result.ok) { setError(result.error); return; }
    setBusy(true); setError(null);
    try {
      if (result.payload) {
        if (combination) {
          await updateCombination(combination.id, { memberIds: result.payload.memberIds, hiddenIds: Array.from(new Set([...(combination.hiddenIds ?? []), ...result.payload.hiddenIds])) });
        } else {
          await createCombination(result.payload);
        }
      }
      onDone();
    } catch (e) { setError(e instanceof Error ? e.message : 'Enregistrement impossible.'); } finally { setBusy(false); }
  };

  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <View style={s.overlay}>
        <Pressable style={s.backdrop} onPress={onClose} />
        <View style={s.sheet}>
          <View style={s.handle} />
          <Text style={s.title}>Valider ces ajouts ?</Text>
          <Text style={s.sub}>Vous avez ajouté {additions.length} Ling à cette exécution.</Text>
          <View style={s.tabs}>
            {([[true, 'Garder en combinaison'], [false, 'Juste cette fois']] as const).map(([val, label]) => (
              <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: keep === val }} onPress={() => setKeep(val)} style={[s.tab, keep === val && s.tabOn]}>
                <Text style={[s.tabText, keep === val && { color: p.primaryText }]}>{label}</Text>
              </Pressable>
            ))}
          </View>
          {keep ? (
            <ScrollView style={{ maxHeight: 300 }} contentContainerStyle={{ gap: 8 }}>
              {combination ? null : (
                <>
                  <Text style={s.label}>Nom de la combinaison</Text>
                  <TextInput accessibilityLabel="Nom de la combinaison" value={name} onChangeText={setName} placeholder="ex. Séance de sport" placeholderTextColor={p.textMuted} style={s.input} />
                </>
              )}
              {combination ? null : <Text style={s.sub}>L’historique de « {origin.title} » d’avant aujourd’hui reste conservé, sous « Non détaillé ».</Text>}
              <Text style={s.label}>Les Ling ajoutés</Text>
              {additions.map((a) => {
                const on = hidden.includes(a.taskId);
                return (
                  <View key={a.taskId} style={s.row}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text numberOfLines={1} style={s.rowT}>{a.title}</Text>
                      <Text style={s.sub}>{on ? 'Caché : seulement dans cette combinaison' : 'Visible dans Mes Ling, Ling à part entière'}</Text>
                    </View>
                    <Switch accessibilityLabel={`Cacher ${a.title}`} value={on} onValueChange={(v) => setHidden(v ? [...hidden, a.taskId] : hidden.filter((x) => x !== a.taskId))} trackColor={{ true: p.primary, false: p.border }} />
                  </View>
                );
              })}
            </ScrollView>
          ) : <Text style={s.sub}>Les Ling ajoutés restent créés ou liés pour cette fois, sans former de combinaison.</Text>}
          {error ? <Text style={s.error}>{error}</Text> : null}
          <Pressable accessibilityRole="button" disabled={busy} onPress={() => void save()} style={[s.cta, busy && { opacity: 0.5 }]}>
            {busy ? <ActivityIndicator color={p.primaryText} /> : <Text style={s.ctaText}>Enregistrer</Text>}
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  stepper: { flexDirection: 'row', gap: 5 },
  stepSeg: { backgroundColor: p.surfaceSecondary, borderRadius: 4, flex: 1, height: 7 },
  toast: { alignSelf: 'center', backgroundColor: p.surface, borderColor: p.border, borderRadius: 99, borderWidth: 1, maxWidth: '70%', paddingHorizontal: 12, paddingVertical: 5, position: 'absolute' },
  toastT: { color: p.text, fontSize: 12, fontWeight: '800' },
  panelLayer: { ...StyleSheet.absoluteFillObject, zIndex: 60 },
  panelDim: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(10,12,20,0.45)' },
  panel: { backgroundColor: p.background, borderBottomLeftRadius: 20, borderBottomRightRadius: 20, borderColor: p.border, borderWidth: 1, gap: 8, paddingBottom: 12, paddingHorizontal: 12 },
  band: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6, marginHorizontal: 12, backgroundColor: p.surface, borderColor: p.border, borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 7 },
  bandT: { color: p.text, fontSize: 13.5, fontWeight: '800' },
  chips: { gap: 6, paddingBottom: 8, paddingHorizontal: 12 },
  chip: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 99, borderWidth: 1.5, justifyContent: 'center', maxWidth: 190, minHeight: 36, paddingHorizontal: 12 },
  chipOn: { backgroundColor: p.primaryContainer, borderColor: p.primary },
  chipDone: { borderColor: p.success },
  chipText: { color: p.text, fontSize: 12.5, fontWeight: '800' },
  homeRow: { alignItems: 'center', backgroundColor: p.surface, borderColor: p.border, borderRadius: 14, borderWidth: 1.5, flexDirection: 'row', gap: 10, minHeight: 56, padding: 12 },
  homeRowOn: { backgroundColor: p.primaryContainer, borderColor: p.primary },
  radio: { borderColor: p.border, borderRadius: 10, borderWidth: 2, height: 20, width: 20 },
  radioOn: { backgroundColor: p.primary, borderColor: p.primary },
  auto: { backgroundColor: p.surfaceSecondary, borderRadius: 99, color: p.success, fontSize: 12, fontWeight: '800', overflow: 'hidden', paddingHorizontal: 9, paddingVertical: 3 },
  homeCta: { gap: 8, paddingHorizontal: 14, paddingTop: 8 },
  root: { backgroundColor: p.background, flex: 1 },
  center: { alignItems: 'center', flex: 1, gap: 8, justifyContent: 'center', padding: 24 },
  bar: { alignItems: 'center', flexDirection: 'row', gap: 8, paddingBottom: 4, paddingHorizontal: 10 },
  ib: { alignItems: 'center', height: 44, justifyContent: 'center', width: 44 },
  title: { color: p.text, fontSize: 18, fontWeight: '800' },
  sub: { color: p.textMuted, fontSize: 12.5 },
  plus: { alignItems: 'center', backgroundColor: p.primaryContainer, borderColor: p.primary, borderRadius: 22, borderStyle: 'dashed', borderWidth: 1.5, height: 44, justifyContent: 'center', width: 44 },
  plusText: { color: p.primary, fontSize: 24, fontWeight: '800', lineHeight: 26 },
  timers: { alignItems: 'center', flexDirection: 'row', gap: 8, paddingBottom: 6, paddingHorizontal: 14 },
  timersLabel: { color: p.textMuted, flex: 1, fontSize: 13, fontWeight: '800' },
  timerBtn: { alignItems: 'center', backgroundColor: p.surfaceSecondary, borderColor: p.border, borderRadius: 14, borderWidth: 1, justifyContent: 'center', minHeight: 40, paddingHorizontal: 12 },
  timerText: { color: p.text, fontSize: 13, fontWeight: '800' },
  ghost: { alignItems: 'center', borderColor: p.border, borderRadius: 16, borderWidth: 1, justifyContent: 'center', minHeight: 48 },
  ghostText: { color: p.primary, fontSize: 14, fontWeight: '800' },
  dots: { flexDirection: 'row', gap: 6, justifyContent: 'center', paddingBottom: 4 },
  dot: { backgroundColor: p.border, borderRadius: 4, height: 8, width: 8 },
  dotOn: { backgroundColor: p.primary, width: 22 },
  open: { alignItems: 'center', backgroundColor: p.primary, borderRadius: 14, justifyContent: 'center', minHeight: 48, paddingHorizontal: 24 },
  openText: { color: p.primaryText, fontSize: 15, fontWeight: '800' },
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { backgroundColor: 'rgba(7,13,26,0.45)', bottom: 0, left: 0, position: 'absolute', right: 0, top: 0 },
  sheet: { backgroundColor: p.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, gap: 8, maxHeight: '88%', padding: 16, paddingBottom: 24 },
  handle: { alignSelf: 'center', backgroundColor: p.border, borderRadius: 3, height: 5, width: 40 },
  tabs: { backgroundColor: p.surfaceSecondary, borderRadius: 14, flexDirection: 'row', gap: 4, padding: 4 },
  tab: { alignItems: 'center', borderRadius: 11, flex: 1, justifyContent: 'center', minHeight: 44, paddingHorizontal: 6 },
  tabOn: { backgroundColor: p.primary },
  tabText: { color: p.textMuted, fontSize: 13, fontWeight: '800', textAlign: 'center' },
  label: { color: p.textMuted, fontSize: 12.5, fontWeight: '700' },
  input: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 14, borderWidth: 1.5, color: p.text, fontSize: 16, fontWeight: '600', minHeight: 50, paddingHorizontal: 14 },
  row: { alignItems: 'center', borderColor: p.border, borderRadius: 16, borderWidth: 1, flexDirection: 'row', gap: 8, minHeight: 56, padding: 11 },
  rowT: { color: p.text, fontSize: 14.5, fontWeight: '800' },
  cta: { alignItems: 'center', backgroundColor: p.primary, borderRadius: 16, justifyContent: 'center', minHeight: 52 },
  ctaText: { color: p.primaryText, fontSize: 16, fontWeight: '800' },
  error: { color: p.danger, fontSize: 13, fontWeight: '700' },
});
