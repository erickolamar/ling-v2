import { useRouter } from 'expo-router';
import { TimeInput } from '@/components/kit/DateTimeInput';
import { DateInput } from '@/components/kit/DateTimeInput';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, ScrollView, Share, StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FocusButton, FocusDetails } from '@/components/FocusLayout';
import { saveDayBaseline, saveDayDraft, saveDayScoreSettings, subscribeDayReportRange, subscribeDailyReport, subscribeDayScoreSettings,
  validateDailyReport, type DailyReport, type DayDecision, type DayCloseStats } from '@/services/dailyReportService';
import { subscribeProgramSessions } from '@/services/programSessionsService';
import { updateExecution, sendPointageReport } from '@/services/tasksService';
import { executionRoute } from '@/utils/executionNavigation';
import { executionReportDisplay } from '@/utils/trackingFocus';
import { scheduledOccurrences } from '@/utils/lingCalendar';
import { activePalette as p } from '@/utils/activePalette';
import { calculateDayScore, consolidateDayScores, dayScorePercent, dayScoreRange, defaultDayScoreSettings,
  type DayContribution, type DayScore, type DayScoreSettings } from '@/utils/dayScore';
import { addDays, dateKeyToDate, dateToKey, formatHumanDate, todayKey } from '@/utils/date';
import type { ProgramSessionV2 } from '@/utils/reformV2';
import type { Execution, Task } from '@/utils/types';

import { cardLook } from '@/components/kit/elevation';
import { renderDayReportImage, type ReportCardModel } from '@/utils/reportCard';
const labels = ['Bilan', 'Écarts et vérification', 'Commentaire', 'Confirmation', 'Rapport'];
const number = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
const qty = (n: number) => number.format(n);
const decisions: { action: DayDecision['action']; label: string }[] = [
  { action: 'reporter', label: 'À reporter' }, { action: 'annuler', label: 'Annulé' },
  { action: 'justifier', label: 'Justifier' }, { action: 'confirmer', label: 'Confirmer non réalisé' },
];

function reportLines(score: DayScore, comment: string) {
  return ['Bilan Ling · ' + formatHumanDate(score.date), dayScorePercent(score.progress) + ' · ' +
    qty(score.obtained) + ' / ' + qty(score.possible) + ' points',
  score.closed ? 'Journée clôturée' : 'Bilan provisoire',
  ...score.entries.map((entry) => entry.title + ' · ' + qty(entry.actual) + '/' + qty(entry.target) +
    (entry.unit ? ' ' + entry.unit : '') + (entry.impact ? ' · −' + qty(entry.impact) + ' pt' : '')),
    ...(comment ? [comment] : [])];
}

export function DayReportFlow({ tasks, executions, date, onDate }: {
  tasks: readonly Task[]; executions: readonly Execution[]; date: string; onDate: (date: string) => void;
}) {
  const router = useRouter();
  const [now, setNow] = useState(() => new Date());
  const [settings, setSettings] = useState(defaultDayScoreSettings);
  const [editSettings, setEditSettings] = useState<DayScoreSettings>();
  const [stored, setStored] = useState<DailyReport>();
  const [step, setStep] = useState(0);
  const [comment, setComment] = useState('');
  const [resolutions, setResolutions] = useState<Record<string, DayDecision>>({});
  const [correction, setCorrection] = useState<string>();
  const [openEntry, setOpenEntry] = useState<DayContribution>();
  const [queue, setQueue] = useState<'remaining'|'fixed'|'reports'|'collective'>();
  const [reportRow,setReportRow]=useState<Execution>();
  const [reportNote,setReportNote]=useState('');
  const [baseline,setBaseline]=useState<DayCloseStats>();
  const [reportError,setReportError]=useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [reportOptions,setReportOptions]=useState(false);
  const [rangeOpen, setRangeOpen] = useState(false);
  const [rangeStart, setRangeStart] = useState(date);
  const [rangeEnd, setRangeEnd] = useState(date);
  const [activeRange, setActiveRange] = useState<[string, string]>([date, date]);
  const [rangeReports, setRangeReports] = useState<Record<string, DailyReport>>({});
  const [category, setCategory] = useState('');
  const [programs, setPrograms] = useState<Record<string, ProgramSessionV2[]>>({});
  const restored = useRef(false);
  const days = useMemo(() => dayScoreRange(...activeRange), [activeRange]);
  const programIds = JSON.stringify(tasks.filter((task) => task.trackingType === 'program' && !task.archived).map((task) => task.id).sort());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => subscribeDayScoreSettings(setSettings, () => setMessage('Les réglages de Ma journée sont indisponibles.')), []);
  useEffect(() => {
    restored.current = false;
    setStored(undefined);
    setCorrection(undefined);
    setMessage('');
    return subscribeDailyReport(date, (report) => {
      setStored(report);
      if (restored.current) return;
      restored.current = true;
      const last = report.versions?.at(-1);
      setStep(report.validated || last ? 4 : report.step ?? 0);
      setComment(report.comment);
      setResolutions(report.decisions ?? {});
      setBaseline(report.baseline);
    }, () => setMessage('Impossible de lire le rapport enregistré.'));
  }, [date]);
  useEffect(() => {
    if (!rangeOpen || !days.length) return;
    return subscribeDayReportRange(days[0], days.at(-1)!, setRangeReports, () => setMessage('Historique des confirmations indisponible.'));
  }, [rangeOpen, days]);
  useEffect(() => {
    setPrograms({});
    const stops = (JSON.parse(programIds) as string[]).map((id) => subscribeProgramSessions(id,
      (rows) => setPrograms((previous) => ({ ...previous, [id]: rows }))));
    return () => stops.forEach((stop) => stop());
  }, [programIds]);

  const live = useMemo(() => calculateDayScore(tasks, executions, date, settings, now, programs),
    [tasks, executions, date, settings, now, programs]);
  const last = stored?.versions?.at(-1);
  const snapshot = correction === undefined && last && (last.score.closed || !live.closed) ? last.score : undefined;
  const score = snapshot ?? live;
  const frozen = !!snapshot && score.closed;
  const gaps = [...score.entries].filter((entry) => entry.impact > 0 && (score.closed || entry.status !== 'upcoming'))
    .sort((a, b) => b.impact - a.impact);
  const occurrences = useMemo(()=>scheduledOccurrences(tasks,executions,programs,date,date).filter((item)=>item.state!=='cancelled' &&
    !settings.excluded.includes(item.task.id)),[tasks,executions,programs,date,settings.excluded]);
  const dayRows=executions.filter((row)=>row.date===date && row.status!=='pending' && !!row.reportStatus && tasks.some((task)=>task.id===row.taskId));
  const sessionReports=tasks.flatMap((task)=>(programs[task.id]??[]).filter((session)=>session.date===date&&
    ['done','reported','pending_review'].includes(session.status)).map((session)=>({task,session})));
  const pendingReports=dayRows.filter((row)=>row.reportStatus!=='sent');
  const awaitingSessions=sessionReports.filter(({session})=>session.status!=='reported');
  const knownFixed=occurrences.filter((item)=>item.schedule==='fixed'&&item.state==='done'&&
    (item.sessionId||executions.some((row)=>row.id===item.executionId&&row.executionDelayMinutes!=null)));
  const punctual=(item:typeof knownFixed[number])=>item.sessionId
    ? (programs[item.task.id]?.find((session)=>session.id===item.sessionId)?.lateMinutes??0) <=
      (programs[item.task.id]?.find((session)=>session.id===item.sessionId)?.toleranceMinutes??15)
    : (executions.find((row)=>row.id===item.executionId)?.executionDelayMinutes??0)===0;
  const collective=occurrences.filter((item)=>item.task.groupId||item.task.sharedWithEmails?.length);
  const currentStats:DayCloseStats={planned:occurrences.length,done:occurrences.filter((row)=>row.state==='done').length,
    fixed:knownFixed.length,onTime:knownFixed.filter(punctual).length,reports:dayRows.length+sessionReports.length,
    sent:dayRows.length-pendingReports.length+sessionReports.length-awaitingSessions.length,collective:collective.length,
    collectiveDone:collective.filter((row)=>row.state==='done').length};
  const stats=frozen&&last?.stats ? last.stats : currentStats;
  const before=baseline??currentStats;
  const baselineCapture=useRef(false);
  function captureBaseline() {
    if(baselineCapture.current||baseline||!stored||frozen)return;
    baselineCapture.current=true;
    setBaseline(currentStats);
    void saveDayBaseline(date,currentStats).catch(()=>{baselineCapture.current=false;});
  }
  function openQueue(kind:NonNullable<typeof queue>) {
    captureBaseline();
    setQueue(kind);
  }
  const statsLine=(done:number,total:number)=>total?done+' / '+total+' · '+dayScorePercent(done/total*100):'—';
  const rangeScores = rangeOpen ? days.map((day) => {
    const saved = rangeReports[day]?.versions?.at(-1)?.score;
    const source = saved?.closed ? saved : calculateDayScore(tasks, executions, day, settings, now, programs);
    const entries = category ? source.entries.filter((entry) => entry.category === category) : source.entries;
    const result = entries.reduce((values, entry) => ({ obtained: values.obtained + entry.points, possible: values.possible + entry.weight }),
      { obtained: 0, possible: 0 });
    return { ...source, ...result, progress: result.possible > 0 ? result.obtained / result.possible * 100 : null };
  }) : [];
  const rangeTotals = consolidateDayScores(rangeScores);

  async function move(next: number) {
    if (lock.current || !stored) return;
    const target = next === 1 && !gaps.length ? 2 : next;
    setStep(target);
    if (frozen) return;
    try { setBaseline(before); await saveDayDraft(date, { step: target, comment, decisions: resolutions, baseline:before }); }
    catch { setMessage('Le brouillon est encore ouvert. Réessayez pour le sauvegarder.'); }
  }

  async function publish() {
    if (lock.current || !stored || (correction !== undefined && !correction.trim())) return;
    lock.current = true;
    setBusy(true);
    setMessage('');
    try {
      await validateDailyReport(date, comment, { score: live, decisions: resolutions, correction: correction?.trim() ?? '', stats:currentStats });
      setCorrection(undefined);
      setStep(4);
    } catch { setMessage('Le rapport n’a pas pu être enregistré. Réessayez.'); }
    finally { setBusy(false); lock.current = false; }
  }

  /** Modèle de l'image du bilan : même contenu que le texte partagé, mis en page. */
  function reportCard(): ReportCardModel {
    const pct = (done: number, total: number) => (total ? done / total * 100 : null);
    const tile = (label: string, done: number, total: number, hint: string) => ({
      label, value: total ? `${qty(done)} / ${qty(total)}` : '—',
      hint: total ? dayScorePercent(pct(done, total)) : hint,
    });
    const rows = score.entries.map((entry) => ({
      title: entry.title,
      value: `${qty(entry.actual)} / ${qty(entry.target)}${entry.unit ? ' ' + entry.unit : ''}`,
      impact: entry.impact ? `−${qty(entry.impact)}` : '',
      ok: !entry.impact,
    }));
    return {
      date: formatHumanDate(score.date),
      percentLabel: dayScorePercent(score.progress),
      pointsLabel: `${qty(score.obtained)} / ${qty(score.possible)} points`,
      ratio: score.progress ?? 0,
      closed: score.closed,
      tiles: [
        tile('Exécution', stats.done, stats.planned, 'rien de prévu'),
        tile('Rapports', stats.sent, stats.reports, 'aucun'),
        tile('Ponctualité', stats.onTime, stats.fixed, 'sans horaire'),
        tile('Collectif', stats.collectiveDone, stats.collective, 'aucun groupe'),
      ],
      done: rows.filter((row) => row.ok).map(({ title, value }) => ({ title, value })),
      late: rows.filter((row) => !row.ok).map(({ title, value, impact }) => ({ title, value, impact })),
      comment: snapshot ? last?.comment ?? '' : comment,
    };
  }

  async function shareReport(download: boolean) {
    const lines=reportLines(score,snapshot?last?.comment??'':comment);
    lines.splice(3,0,'Exécution · '+statsLine(stats.done,stats.planned),'Ponctualité · '+statsLine(stats.onTime,stats.fixed),
      'Rapports transmis · '+statsLine(stats.sent,stats.reports),'Collectif · '+statsLine(stats.collectiveDone,stats.collective));
    try {
      if (Platform.OS !== 'web') { await Share.share({ message: lines.join('\n') }); return; }
      const image = await renderDayReportImage(reportCard());
      const file = new File([image], 'ling-bilan-' + score.date + '.png', { type: 'image/png' });
      if (!download && navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: lines[0] }); return; }
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = file.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (error) { if (!(error instanceof Error) || error.name !== 'AbortError') setMessage('L’image du bilan est indisponible.'); }
  }

  async function sendPending() {
    if(!reportRow||lock.current)return;
    const task=tasks.find((item)=>item.id===reportRow.taskId);
    if(!task)return;
    if(reportRow.justificationRequired&&!reportRow.justification?.trim()){setReportError('Le motif du retard est requis dans la Ling source.');return;}
    lock.current=true;setBusy(true);setReportError('');
    try {
      const note=reportNote.trim();
      if(note!==(reportRow.note??''))await updateExecution(task.id,reportRow.id,{note});
      const updated={...reportRow,note};
      if(reportRow.trackingType==='pointage')await sendPointageReport(task,updated);
      else await updateExecution(task.id,reportRow.id,{reportStatus:'saved'});
      setReportRow(undefined);
    }catch{setReportError('Le rapport reste à traiter. Réessayez.');}
    finally{setBusy(false);lock.current=false;}
  }
  function openCalendar(taskId:string) {
    setOpenEntry(undefined);setQueue(undefined);
    router.push({pathname:'/LingCalendarScreen',params:{initialDate:date,taskId}});
  }
  function showEntry(entry: DayContribution) {
    setOpenEntry(entry);
  }

  const metric = (title: string, value: string) => <View style={styles.metric}>
    <Text style={styles.muted}>{title}</Text><Text style={styles.value}>{value}</Text>
  </View>;
  const row = (entry: DayContribution) => <Pressable key={entry.taskId} accessibilityRole="button"
    onPress={() => showEntry(entry)} style={styles.card}>
    <Text style={styles.rowTitle}>{entry.title}</Text>
    <Text style={styles.muted}>{qty(entry.actual)} / {qty(entry.target)} {entry.unit}
      {entry.status === 'upcoming' ? ' · À venir' : entry.late ? ' · Réalisé en retard' : ''}</Text>
    {entry.impact > 0 && entry.status !== 'upcoming' ? <Text style={styles.gap}>−{qty(entry.impact)} points de %</Text> : null}
    {resolutions[entry.taskId] ? <Text style={styles.muted}>{decisions.find((item) => item.action === resolutions[entry.taskId].action)?.label}</Text> : null}
  </Pressable>;

  return <SafeAreaView edges={['top', 'left', 'right', 'bottom']} style={styles.root}>
    <View style={styles.header}>
      <FocusButton label="‹ Retour" onPress={() => router.back()} />
      <View style={{ flex: 1 }}><Text accessibilityRole="header" style={styles.title}>Bilan de Ma journée</Text>
        <Text style={styles.muted}>{formatHumanDate(date)}</Text></View>
    </View>
    <ScrollView style={{ flex: 1 }} nestedScrollEnabled keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
      <FocusDetails visible={reportOptions} title="Options du bilan" onClose={()=>setReportOptions(false)}>
        <FocusButton label="Jour précédent" onPress={() => {setReportOptions(false);onDate(addDays(date, -1));}} />
        <FocusButton label="Jour suivant" disabled={date >= todayKey()} onPress={() => {setReportOptions(false);onDate(addDays(date, 1));}} />
        <FocusButton label="Comparer une période" onPress={() => {
          setReportOptions(false);setRangeStart(addDays(date, -6)); setRangeEnd(date); setActiveRange([addDays(date, -6), date]); setRangeOpen(true);
        }} />
        <FocusButton label="Réglages du score" onPress={() => {setReportOptions(false);setEditSettings(settings);}} />
      </FocusDetails>
      <View style={styles.hero}>
        <Text style={styles.muted}>{score.closed ? frozen&&step===4 ? 'Rapport confirmé' : 'Prêt à clôturer' : 'Bilan provisoire'}</Text>
        <Text style={styles.heroNumber}>{dayScorePercent(score.closed ? score.progress : score.rhythm)}</Text>
        <Text style={styles.muted}>{score.closed ? 'Performance finale' : 'Rythme à cette heure'}</Text>
        <View style={styles.actions}>
          {!score.closed?metric('Avancement du jour', dayScorePercent(score.progress)):null}
          {metric('Points obtenus', qty(score.obtained) + ' / ' + qty(score.possible))}
        </View>
      </View>
      <FocusButton label="Options du bilan" onPress={()=>setReportOptions(true)} />
      {stored && (stats.planned > 0 || stats.reports > 0) ? <View style={styles.card}>
        <Text style={styles.rowTitle}>{frozen?'Indicateurs de clôture':'À vérifier avant de clôturer'}</Text>
        <View style={styles.actions}>
          <FocusButton label={(stats.planned-stats.done)+' non réalisée'+(stats.planned-stats.done===1?'':'s')} onPress={()=>openQueue('remaining')} />
          <FocusButton label={stats.reports-stats.sent+' rapports à traiter'} onPress={()=>openQueue('reports')} />
          <FocusButton label="Ponctualité" onPress={()=>openQueue('fixed')} />
          {stats.collective?<FocusButton label="Collectif" onPress={()=>openQueue('collective')} />:null}
        </View>
        <Text style={styles.muted}>Réalisées · {statsLine(stats.done,stats.planned)}</Text>
        {(step>=3 && baseline)?<Text style={styles.muted}>Avant · {statsLine(baseline.done,baseline.planned)}   Après · {statsLine(stats.done,stats.planned)}</Text>:null}
      </View>:null}
      {message ? <Text accessibilityRole="alert" style={styles.gap}>{message}</Text> : null}
      {!score.entries.length ? <Text style={styles.muted}>Aucun engagement prévu pour cette journée.</Text> : null}
      {(score.entries.length > 0 || stats.planned>0 || stats.reports>0 || stored?.validated) && stored ? <>
        <Text style={styles.step}>Étape {step + 1} sur 5 · {labels[step]}</Text>
        {step === 0 ? <>
          {score.entries.slice(0,3).map(row)}
          {score.entries.length>3?<FocusButton label="Toutes les Ling du bilan" onPress={()=>setQueue('remaining')} />:null}
        </> : null}
        {step === 1 ? <>
          {gaps.map(row)}
          <Text style={styles.muted}>Les décisions sont conservées dans le rapport. Le score dépend des réalisations saisies.</Text>
        </> : null}
        {step === 2 ? <>
          <TextInput accessibilityLabel="Commentaire de la journée" style={[styles.input, styles.area]}
            multiline value={comment} editable={!frozen} onChangeText={setComment} placeholder="Observations facultatives" placeholderTextColor={p.textMuted}
            onBlur={() => { if (!frozen && stored) void saveDayDraft(date, { step, comment, decisions: resolutions, baseline:before }).catch(() => {}); }} />
        </> : null}
        {step === 3 ? <>
          <View style={styles.card}>{reportLines(live, comment).slice(1).map((line, index) => <Text key={index} style={styles.text}>{line}</Text>)}</View>
          {correction !== undefined ? <TextInput accessibilityLabel="Motif de la correction" style={[styles.input, styles.area]}
            value={correction} onChangeText={setCorrection} multiline placeholder="Expliquer la correction factuelle" placeholderTextColor={p.textMuted} /> : null}
        </> : null}
        {step === 4 ? <>
          {score.entries.map(row)}
          {(snapshot ? last?.comment : comment) ? <Text style={styles.text}>{snapshot ? last?.comment : comment}</Text> : null}
          {last?.score.closed ? <>
            <FocusButton label="Ouvrir une correction" onPress={() => { setCorrection(''); setStep(3); }} />
            {(stored.versions?.length ?? 0) > 1 ? <View style={styles.card}>
              <Text style={styles.rowTitle}>Versions du rapport</Text>
              {stored.versions?.slice().reverse().map((version) => <Text style={styles.muted} key={version.id}>
                {new Date(version.at).toLocaleString('fr-FR')} · {dayScorePercent(version.score.progress)}{version.correction ? ' · ' + version.correction : ''}
              </Text>)}
            </View> : null}
          </> : live.closed ? <FocusButton primary label="Reprendre pour confirmer" onPress={() => void move(0)} /> : null}
          <View style={styles.actions}>
            <FocusButton label="Partager le bilan" onPress={() => void shareReport(false)} />
            {Platform.OS === 'web' ? <FocusButton label="Télécharger en 9:16" onPress={() => void shareReport(true)} /> : null}
          </View>
        </> : null}
        {step > 0 && step < 4 ? <FocusButton label="Étape précédente" onPress={() => void move(step === 2 && !gaps.length ? 0 : step - 1)} /> : null}
      </> : null}
    </ScrollView>
    {stored&&step<4&&(score.entries.length||stats.planned||stats.reports) ? <View style={styles.footer}>
      {step===0?<FocusButton primary label={gaps.length?'Analyser les écarts':'Continuer vers le commentaire'} onPress={()=>void move(1)} />:null}
      {step===1?<FocusButton primary label="Continuer vers le commentaire" onPress={()=>void move(2)} />:null}
      {step===2?<FocusButton primary label="Prévisualiser le rapport" onPress={()=>void move(3)} />:null}
      {step===3?<FocusButton primary label={busy?'Enregistrement…':live.closed?'Clôturer et confirmer le rapport':'Enregistrer le bilan provisoire'}
        disabled={busy||correction!==undefined&&!correction.trim()} onPress={()=>void publish()} />:null}
    </View>:null}
    <FocusDetails visible={!!openEntry} title={openEntry?.title ?? 'Engagement'} onClose={() => setOpenEntry(undefined)}>
      {openEntry ? <>
        <Text style={styles.text}>{qty(openEntry.actual)} réalisés · {qty(openEntry.expected)} attendus à date · cible {qty(openEntry.target)} {openEntry.unit}</Text>
        <Text style={styles.muted}>Poids {qty(openEntry.weight)} · contribution {qty(openEntry.points)} points</Text>
        <FocusButton label="Ouvrir la Ling source" onPress={() => {
          setOpenEntry(undefined);
          router.push({ pathname: '/TaskDetailParamScreen', params: { taskId: openEntry.taskId } });
        }} />
        {!frozen ? <FocusButton label="Reprogrammer depuis le calendrier" onPress={()=>openCalendar(openEntry.taskId)} />:null}
        {step === 1 && !frozen ? <>
          {decisions.map((entry) => <FocusButton key={entry.action} primary={resolutions[openEntry.taskId]?.action === entry.action}
            label={entry.label} onPress={() => setResolutions((current) => ({ ...current, [openEntry.taskId]: { action: entry.action, note: current[openEntry.taskId]?.note ?? '' } }))} />)}
          {resolutions[openEntry.taskId] ? <TextInput style={[styles.input, styles.area]} accessibilityLabel="Détail de la décision"
            multiline value={resolutions[openEntry.taskId].note} onChangeText={(note) => setResolutions((current) => ({
              ...current, [openEntry.taskId]: { ...current[openEntry.taskId], note },
            }))} /> : null}
          <FocusButton label="Enregistrer la décision" disabled={!resolutions[openEntry.taskId]||
            resolutions[openEntry.taskId].action==='justifier'&&!resolutions[openEntry.taskId].note.trim()} onPress={() => { setOpenEntry(undefined); void move(step); }} />
        </> : null}
        {openEntry.sources.length ? <Text style={styles.muted}>{openEntry.sources.length} source(s) enregistrée(s)</Text> : null}
      </> : null}
    </FocusDetails>
    <FocusDetails visible={!!queue&&!reportRow} title={queue==='reports'?'Rapports à traiter':queue==='fixed'?'Ponctualité':queue==='collective'?'Engagements collectifs':'Engagements de la journée'}
      onClose={()=>setQueue(undefined)}>
      {queue==='reports'?<>
        <Text style={styles.muted}>{pendingReports.length+awaitingSessions.length} rapport(s) à traiter · {statsLine(currentStats.sent,currentStats.reports)} transmis</Text>
        {pendingReports.map((item)=><View key={item.taskId+item.id} style={styles.card}>
          <Text style={styles.rowTitle}>{tasks.find((task)=>task.id===item.taskId)?.title}</Text>
          <Text style={styles.muted}>{item.reportStatus==='draft'?'Brouillon':'En attente d’envoi'}{item.plannedTime?' · '+item.plannedTime:''}</Text>
          <FocusButton label="Ouvrir le rapport préparé" onPress={()=>{setReportRow(item);setReportNote(item.note??'');setReportError('');}} />
        </View>)}
        {awaitingSessions.map(({task,session})=><View key={task.id+session.id} style={styles.card}>
          <Text style={styles.rowTitle}>{session.title}</Text>
          <Text style={styles.muted}>{session.status==='pending_review'?'En attente de validation':'Prêt à envoyer'}</Text>
          <FocusButton label="Ouvrir le rapport de séance" onPress={()=>router.push({pathname:'/ProgramSessionsScreen',params:{taskId:task.id,reportSessionId:session.id}})} />
        </View>)}
      </>:null}
      {queue==='fixed'?<Text style={styles.muted}>Occurrences à l’heure parmi celles dont l’écart est connu · {statsLine(currentStats.onTime,currentStats.fixed)}</Text>:null}
      {queue==='collective'?<Text style={styles.muted}>Réalisées · {statsLine(currentStats.collectiveDone,currentStats.collective)}</Text>:null}
      {queue&&queue!=='reports'?(queue==='fixed'?occurrences.filter((item)=>item.schedule==='fixed'):queue==='collective'?collective:occurrences).map((item)=>
        <View key={item.id} style={styles.card}>
          <Text style={styles.rowTitle}>{item.task.title}</Text>
          <Text style={styles.muted}>{item.time||'Sans heure'} · {item.state==='done'?'Réalisée':item.state==='not_done'?'Déclarée non réalisée':'À traiter'}</Text>
          {item.state==='done'&&item.executionId?<FocusButton label="Voir le rapport" onPress={()=>router.push({pathname:'/reportDetail',params:{taskId:item.task.id,executionId:item.executionId}})} />:
            item.sessionId?<FocusButton label="Ouvrir la séance" onPress={()=>router.push({pathname:'/ProgramSessionsScreen',params:{taskId:item.task.id,sessionId:item.sessionId}})} />:
            item.state!=='done'?<><FocusButton label={date===todayKey()?'Déclarer ou exécuter':'Déclarer une réalisation passée'} onPress={()=>{
              router.push(item.task.trackingType==='execution'?{pathname:'/TaskDetailParamScreen',params:{taskId:item.task.id,tab:'graphs',
                openExecution:'1',smartDate:date,plannedTime:item.plannedTime}}:executionRoute(item.task,{openExecution:true,smartDate:date}) as never);
            }} /><FocusButton label="Voir dans le calendrier" onPress={()=>openCalendar(item.task.id)} /></>:null}
        </View>):null}
    </FocusDetails>
    <FocusDetails visible={!!reportRow} title="Rapport préparé" onClose={()=>{if(!busy)setReportRow(undefined);}}>
      {reportRow?<>
        <Text style={styles.rowTitle}>{tasks.find((task)=>task.id===reportRow.taskId)?.title}</Text>
        <Text style={styles.muted}>{formatHumanDate(reportRow.date)}{reportRow.plannedTime?' · '+reportRow.plannedTime:''}</Text>
        <Text style={styles.text}>{tasks.find((task)=>task.id===reportRow.taskId)
          ? executionReportDisplay(tasks.find((task)=>task.id===reportRow.taskId)!,reportRow) : qty(reportRow.value)}</Text>
        <TextInput accessibilityLabel="Commentaire du rapport" style={[styles.input,styles.area]} value={reportNote} onChangeText={setReportNote} multiline />
        {reportError?<Text accessibilityRole="alert" style={styles.gap}>{reportError}</Text>:null}
        <FocusButton primary label="Envoyer le rapport et revenir" disabled={busy} onPress={()=>void sendPending()} />
      </>:null}
    </FocusDetails>
    <FocusDetails visible={rangeOpen} title="Performance sur une période" onClose={() => setRangeOpen(false)}>
      <View style={styles.actions}>
        <FocusButton label="7 jours" onPress={() => { const from = addDays(date, -6); setRangeStart(from); setRangeEnd(date); setActiveRange([from, date]); }} />
        <FocusButton label="Ce mois" onPress={() => { const from = date.slice(0, 7) + '-01'; setRangeStart(from); setRangeEnd(date); setActiveRange([from, date]); }} />
      </View>
      <View style={styles.actions}>
        <DateInput accessibilityLabel="Début de la période" style={styles.input} value={rangeStart} onChangeText={setRangeStart} />
        <DateInput accessibilityLabel="Fin de la période" style={styles.input} value={rangeEnd} onChangeText={setRangeEnd} />
      </View>
      <FocusButton label="Voir la période" onPress={() => {
        if (dayScoreRange(rangeStart, rangeEnd).length && rangeEnd <= todayKey()) { setActiveRange([rangeStart, rangeEnd]); setMessage(''); }
        else setMessage('Choisissez une période passée ou en cours de 366 jours au maximum.');
      }} />
      {message ? <Text style={styles.gap}>{message}</Text> : null}
      <View style={styles.actions}>
        <FocusButton label="Toutes les catégories" primary={!category} onPress={() => setCategory('')} />
        {[...new Set(tasks.map((task) => task.category?.trim()).filter(Boolean))].map((name) => <FocusButton key={name} label={name!}
          primary={category === name} onPress={() => setCategory(name!)} />)}
      </View>
      {metric('Score pondéré de la période', dayScorePercent(rangeTotals.percent))}
      <Text style={styles.muted}>{qty(rangeTotals.points)} / {qty(rangeTotals.weights)} points · {rangeScores.filter((row) => !row.possible).length} sans objectif
        {' · '}{rangeScores.filter((row) => row.possible && !rangeReports[row.date]?.validated).length} à confirmer</Text>
      {rangeScores.map((item) => <Pressable key={item.date} accessibilityRole="button" style={styles.card}
        onPress={() => { setRangeOpen(false); onDate(item.date); }}>
        <Text style={styles.rowTitle}>{formatHumanDate(item.date)} · {dayScorePercent(item.progress)}</Text>
        <Text style={styles.muted}>{rangeReports[item.date]?.validated ? 'Confirmé' : item.possible ? 'À confirmer' : 'Sans objectif'}</Text>
      </Pressable>)}
    </FocusDetails>
    <FocusDetails visible={!!editSettings} title="Réglages de Ma journée" onClose={() => setEditSettings(undefined)}>
      {editSettings ? <>
        <Text style={styles.muted}>Heure de clôture · 24:00 pour la fin de journée</Text>
        <TimeInput accessibilityLabel="Heure de clôture" style={styles.input} value={editSettings.closingTime}
          onChangeText={(closingTime) => setEditSettings({ ...editSettings, closingTime })} />
        <View style={styles.actions}>{['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'].map((label, i) =>
          <FocusButton label={label} key={label} primary={editSettings.restDays.includes(i)} onPress={() => setEditSettings({
            ...editSettings, restDays: editSettings.restDays.includes(i) ? editSettings.restDays.filter((day) => day !== i) : [...editSettings.restDays, i],
          })} />)}</View>
        <Text style={styles.muted}>Jours sélectionnés · repos</Text>
        {tasks.filter((entry) => !entry.archived).map((entry) => <View key={entry.id} style={styles.card}>
          <Text style={styles.rowTitle}>{entry.title}</Text>
          <View style={styles.actions}>
            <FocusButton label={editSettings.excluded.includes(entry.id) ? 'Inclure' : 'Exclure'} onPress={() => setEditSettings({
              ...editSettings, excluded: editSettings.excluded.includes(entry.id) ? editSettings.excluded.filter((id) => id !== entry.id) : [...editSettings.excluded, entry.id],
            })} />
            <TextInput accessibilityLabel={'Poids ' + entry.title} keyboardType="decimal-pad" style={styles.input}
              value={String(editSettings.weights[entry.id] ?? 1)} onChangeText={(input) => {
                const weight = Number(input.replace(',', '.'));
                if (Number.isFinite(weight)) setEditSettings({ ...editSettings, weights: { ...editSettings.weights, [entry.id]: weight } });
              }} />
          </View>
        </View>)}
        {message ? <Text style={styles.gap}>{message}</Text> : null}
        <FocusButton primary label="Enregistrer les réglages" onPress={async () => {
          if (!/^(?:(?:[01]\d|2[0-3]):[0-5]\d|24:00)$/.test(editSettings.closingTime)) { setMessage('Indiquez l’heure au format HH:MM.'); return; }
          try { await saveDayScoreSettings(editSettings); setEditSettings(undefined); setMessage(''); }
          catch { setMessage('Les réglages n’ont pas pu être enregistrés.'); }
        }} />
      </> : null}
    </FocusDetails>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: p.background },
  footer: { padding:10,borderTopWidth:1,borderColor:p.border,backgroundColor:p.background },
  header: { flexDirection: 'row', gap: 12, alignItems: 'center', padding: 14, borderBottomWidth: 1, borderColor: p.border },
  title: { color: p.text, fontSize: 19, fontWeight: '900' },
  content: { width: '100%', maxWidth: 660, alignSelf: 'center', padding: 14, paddingBottom: 25, gap: 10 },
  hero: { backgroundColor: p.surfaceSecondary, borderRadius: 15, borderColor: p.primary, borderWidth: 1, padding: 14, gap: 8 },
  heroNumber: { color: p.primary, fontSize: 43, fontWeight: '900', fontVariant: ['tabular-nums'] },
  value: { color: p.text, fontSize: 19, fontWeight: '800' },
  step: { color: p.primary, fontSize: 15, fontWeight: '800' },
  rowTitle: { color: p.text, fontSize: 16, fontWeight: '800' },
  muted: { color: p.textSecondary, fontSize: 14, lineHeight: 19 },
  text: { color: p.text, fontSize: 15, lineHeight: 21 },
  gap: { color: p.gold, fontSize: 14, fontWeight: '700' },
  card: { backgroundColor: p.surface, borderColor: p.border, borderWidth: 1, padding: 12, borderRadius: 12, gap: 5, ...cardLook(1) },
  actions: { flexDirection: 'row', gap: 7, flexWrap: 'wrap' },
  metric: { gap: 4, flexGrow: 1, minWidth: 0, padding: 8, borderWidth: 1, borderColor: p.border, borderRadius: 9 },
  input: { flexGrow: 1, minWidth: 84, color: p.text, fontSize: 20, borderWidth: 1, borderColor: p.border, borderRadius: 8, padding: 9, minHeight: 60, fontWeight: '700', },
  area: { minHeight: 80, textAlignVertical: 'top', fontSize: 20, fontWeight: '700', },
});
