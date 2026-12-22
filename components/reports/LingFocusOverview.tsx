import { useEffect, useMemo, useState } from 'react';
import { DateInput } from '@/components/kit/DateTimeInput';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Alert, Animated, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable, AliveValue } from '@/components/kit/Alive';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Line, Path, Rect } from 'react-native-svg';

import { FocusButton, FocusDetails, FocusGrid } from '@/components/FocusLayout';
import { AnimatedResult, useCurveReveal } from '@/components/reports/AnimatedResult';
import { useAuth } from '@/providers/AuthProvider';
import { sendPointageReport, updateExecutionJustification } from '@/services/tasksService';
import { activePalette as p } from '@/utils/activePalette';
import { dateKeyToDate, dateToKey, formatHumanDate, todayKey } from '@/utils/date';
import type { ProgramSessionV2 } from '@/utils/reformV2';
import { buildFocusSummary, focusPeriodRange, type FocusPeriod, type FocusPoint, type FocusSummary, type FocusValue } from '@/utils/trackingFocus';
import type { Execution, Task } from '@/utils/types';
import { selectPointageRevision } from '@/utils/pointageOccurrence';
import { fmtMin, fmtSignedMin } from '@/utils/chronoStats';
import { HourReportBlock } from '@/components/reports/HourBlocks';
import { PointageCalcReport } from '@/components/reports/PointageCalcReport';
import { PeriodTabs } from '@/components/kit/PeriodTabs';

type Props = {
  task: Task;
  executions: readonly Execution[];
  sessions?: readonly ProgramSessionV2[];
  report?: Execution;
  reportSession?: ProgramSessionV2;
};

function metricChildren(data: FocusSummary) {
  return [...(data.movement ? [data.movement] : []), data.result, data.target, data.rhythm, ...data.highlights];
}

const ranges: { value: FocusPeriod; label: string }[] = [
  { value: 'day', label: 'Jour' }, { value: 'week', label: 'Semaine' },
  { value: 'month', label: 'Mois' }, { value: 'all', label: 'Période' },
];

export function LingFocusOverview({ task, executions, sessions, report, reportSession }: Props) {
  const router = useRouter();
  const [period, setPeriod] = useState<FocusPeriod>('month');
  const [from, setFrom] = useState('');
  const [through, setThrough] = useState('');
  const [rangeMessage, setRangeMessage] = useState('');
  const [customRange, setCustomRange] = useState<[string, string]>();
  const [stack, setStack] = useState<FocusValue[]>([]);
  const [selected, setSelected] = useState<FocusValue>();
  const [lineHistory, setLineHistory] = useState(false);
  const [lineName, setLineName] = useState('');
  const day = report?.date ?? reportSession?.date ?? todayKey();
  const data = useMemo(() => buildFocusSummary(task, executions, day, report, sessions, reportSession),
    [task, executions, day, report, sessions, reportSession]);
  if (!data) return null;
  const isReport = !!(report || reportSession);
  const contributions = metricChildren(data);
  const main = isReport && data.movement ? data.movement : data.result;
  const [start, end] = period === 'all' && customRange ? customRange : focusPeriodRange(day, period);
  const visible = data.points.filter((point) => (!start || point.date >= start) && point.date <= end);
  const groups: FocusValue = { id: 'group', label: 'Comprendre les valeurs', children: contributions };
  const periodPoint: FocusValue = { id: 'history', label: data.historyTitle,
    value: String(visible.length) + ' observations', children: visible.slice().reverse().map((point) => point.source) };
  const current = stack.at(-1);
  const lineEntries = task.trackingType === 'pointage' && lineHistory ? visible.flatMap((point) => {
    const row = executions.find((execution) => execution.id === point.id);
    if (!row || !row.pointageItemsSnapshot?.includes(lineName)) return [];
    const answer = row.pointageResponses?.[lineName];
    const value = row.pointageResponseMode === 'three' ? row.pointageOptionsSnapshot?.find((option) => option.id === answer)?.label ?? 'Sans réponse'
      : row.pointageCheckedItems ? (row.pointageCheckedItems.includes(lineName) ? 'Fait' : 'Non coché') : 'Détail indisponible';
    return [{ id: row.id, date: row.date, value, note: row.pointageLineComments?.[lineName] }];
  }).reverse() : [];
  const open = (value: FocusValue) => {
    setSelected(value);
    setStack([{ ...groups, children: [...contributions, ...(!contributions.includes(value) ? [value] : [])] }]);
  };
  const proceed = (value: FocusValue) => setStack((old) => [...old, value]);

  function applyRange() {
    const valid = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && dateToKey(dateKeyToDate(value)) === value;
    if (!valid(from) || !valid(through) || from > through) {
      setRangeMessage('Indiquez deux dates valides, dans l’ordre (AAAA-MM-JJ).');
      return;
    }
    setRangeMessage('');
    setCustomRange([from, through]);
  }

  return (
    <View style={styles.overview}>
      <Pressable accessibilityRole="button" onPress={() => open(main)} style={({ pressed }) => [styles.hero, pressed && styles.pressed]}>
        <Text style={styles.eyebrow}>{main.label}</Text>
        <AnimatedResult value={main.value ?? ''} style={styles.heroValue} onEntry />
        <Text style={styles.heroContext}>{isReport ? main.explanation : task.title}</Text>
      </Pressable>
      {isReport && task.trackingType === 'chronometer' ? <ChronoReportBlock task={task} executions={executions} day={day} /> : (
        <View style={styles.pair}>
          <ValueButton metric={isReport ? data.result : data.target} onPress={() => open(isReport ? data.result : data.target)} />
          <ValueButton metric={data.rhythm} onPress={() => open(data.rhythm)} />
        </View>
      )}
      {data.progress != null && !isReport ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Expliquer la progression" onPress={() => open(data.target)} style={styles.trackControl}>
          <View style={styles.track}><View style={[styles.fill, { width: `${data.progress}%` }]} /></View>
          <Text style={styles.secondary}>{data.kind === 'program' ? `${Math.round(data.progress)} %` : data.progress >= 100 ? 'Atteint' : `sur ${data.target.value}`}</Text>
        </Pressable>
      ) : null}
      {isReport ? (
        <>
          {data.movement?.children?.length ? <FocusButton label="Voir le détail de cette exécution" onPress={() => open(data.movement!)} /> : null}
          {data.observation ? <Pressable accessibilityRole="button" onPress={() => open({ id: 'note', label: 'Observation', explanation: data.observation })} style={styles.note}>
            <Text style={styles.eyebrow}>Observation</Text><Text style={styles.text}>{data.observation}</Text>
          </Pressable> : null}
        </>
      ) : (
        <>
          {data.highlights.length ? <View style={styles.highlights}>
            <Text style={styles.heading}>{detailTitle[data.kind]}</Text>
            <FocusGrid items={data.highlights} itemKey={(item) => item.id} label={detailTitle[data.kind]} renderItem={(item) =>
              <ValueButton metric={item} onPress={() => open(item)} />} />
          </View> : null}
          <View style={styles.highlights}>
            <Text style={styles.heading}>{data.historyTitle}</Text>
            <PeriodTabs value={period} onChange={setPeriod} items={ranges.map((range) => ({ id: range.value, label: range.label }))} />
            {period === 'all' ? <View style={styles.highlights}>
              <View style={styles.pair}>
                <DateInput accessibilityLabel="Date de début" placeholder="Du" placeholderTextColor={p.textMuted} value={from} onChangeText={setFrom} style={styles.input} />
                <DateInput accessibilityLabel="Date de fin" placeholder="Au" placeholderTextColor={p.textMuted} value={through} onChangeText={setThrough} style={styles.input} />
              </View>
              <FocusButton label="Appliquer les dates" onPress={applyRange} />
              {customRange ? <FocusButton label="Toute la période" onPress={() => { setCustomRange(undefined); setRangeMessage(''); }} /> : null}
              {rangeMessage ? <Text accessibilityRole="alert" style={styles.secondary}>{rangeMessage}</Text> : null}
            </View> : null}
            <Trend data={data} points={visible} onExplain={() => open(periodPoint)} />
            {task.trackingType === 'pointage' && visible.length ? <FocusButton label="Historique par point" onPress={() => { setLineName(''); setLineHistory(true); }} /> : null}
            <FocusGrid items={visible.slice(-4).reverse()} itemKey={(point) => point.id} label="Dernières occurrences" renderItem={(point) =>
              <ValueButton metric={point.source} onPress={() => open(point.source)} />} />
            {visible.length > 4 ? <FocusButton label="Voir les occurrences de la période" onPress={() => open(periodPoint)} /> : null}
          </View>
        </>
      )}
      <FocusButton label="Comprendre les valeurs" onPress={() => open(main)} />
      <FocusDetails title={lineName || 'Historique par point'} visible={lineHistory} onClose={() => setLineHistory(false)}>
        {lineName ? <>
          <FocusButton label="Choisir un autre point" onPress={() => setLineName('')} />
          {lineEntries.map((entry) => <Pressable key={entry.id} accessibilityRole="button" style={styles.note} onPress={() => {
            setLineHistory(false);
            router.push({ pathname: '/reportDetail', params: { taskId: task.id, executionId: entry.id } });
          }}>
            <Text style={styles.secondary}>{formatHumanDate(entry.date)}</Text>
            <Text style={styles.text}>{entry.value}</Text>
            {entry.note ? <Text style={styles.secondary}>{entry.note}</Text> : null}
          </Pressable>)}
        </> : [...new Set(visible.flatMap((point) => executions.find((item) => item.id === point.id)?.pointageItemsSnapshot ?? []))].map((name) =>
          <FocusButton key={name} label={name} onPress={() => setLineName(name)} />)}
      </FocusDetails>
      <FocusDetails title={current?.label ?? 'Comprendre les valeurs'} visible={!!current} onClose={() => setStack([])}>
        {current ? <>
          {stack.length > 1 ? <FocusButton label="‹ Retour à l’explication" onPress={() => setStack((old) => old.slice(0, -1))} /> :
            <Text style={styles.secondary}>Sélection · {selected?.label}</Text>}
          {current.value ? <Text style={styles.detailValue}>{current.value}</Text> : null}
          {current.explanation ? <Text style={styles.text}>{current.explanation}</Text> : null}
          {current.children?.length ? <FocusGrid key={current.id} items={current.children} itemKey={(item) => item.id}
            label={current.label} renderItem={(item) => <ValueButton metric={item} onPress={() => proceed(item)} />} /> : null}
          {current.executionId && current.executionId !== report?.id ? (
            <FocusButton label="Ouvrir le rapport source" onPress={() => {
              setStack([]);
              router.push({ pathname: '/reportDetail', params: { taskId: task.id, executionId: current.executionId } });
            }} />
          ) : null}
        </> : null}
      </FocusDetails>
    </View>
  );
}

const detailTitle: Record<FocusSummary['kind'], string> = {
  curve: 'Dernier relevé', calendar: 'État du planning', budget: 'Postes de la liste',
  checklist: 'Points à vérifier', register: 'Dernières entrées', counter: 'Dernier mouvement',
  program: 'Séances à suivre', score: 'Contributions du contrôle', interval: 'Bornes de l’intervalle',
  time: 'Sessions', steps: 'Jalons',
};

function Trend({ data, points, onExplain }: { data: FocusSummary; points: FocusPoint[]; onExplain: () => void }) {
  const opacity = useCurveReveal(points.slice(-24).map((point) => point.id + ':' + point.value).join('|'));
  if (!points.length) return <Text style={styles.secondary}>Aucune occurrence sur cette période.</Text>;
  if (data.kind === 'calendar' || data.kind === 'program') return null;
  const displayed = points.slice(-24);
  const max = Math.max(0, ...displayed.map((point) => point.value));
  const min = Math.min(0, ...displayed.map((point) => point.value));
  const offset = displayed.length > 1 ? 284 / (displayed.length - 1) : 0;
  const ordinate = (value: number) => 91 - (value - min) / Math.max(1, max - min) * 72;
  const y0 = ordinate(0);
  const line = ['curve', 'steps', 'counter', 'checklist'].includes(data.kind);
  const coords = displayed.map((point, index) => ({ x: 8 + index * offset, y: ordinate(point.value) }));
  const strokes = coords.map(({ x, y }, index) => index === 0 ? `M${x} ${y}` : ['curve', 'checklist'].includes(data.kind) ? `L${x} ${y}` : `H${x}V${y}`).join(' ');
  const barWidth = Math.min(26, 180 / displayed.length);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Expliquer la courbe et ses occurrences" onPress={onExplain}>
      <Animated.View style={{ opacity }}>
      <Svg width="100%" height={105} viewBox="0 0 300 105" accessible={false}>
        <Line x1={0} x2={300} y1={y0} y2={y0} stroke={p.border} />
        {line ? <Path d={strokes} stroke={p.primary} strokeWidth={3} fill="none" /> : coords.map(({ x, y }, index) =>
          <Rect key={displayed[index].id} x={Math.max(0, Math.min(300 - barWidth, x - barWidth / 2))}
            y={Math.min(y, y0)} width={barWidth} height={Math.max(1, Math.abs(y - y0))} rx={3} fill={p.primary} />)}
      </Svg>
      <Text style={styles.secondary}>{formatHumanDate(displayed[0].date)} · {formatHumanDate(displayed.at(-1)!.date)}</Text>
      </Animated.View>
    </Pressable>
  );
}

function ValueButton({ metric, onPress }: { metric: FocusValue; onPress: () => void }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!metric.startsAt || !Number.isFinite(Date.parse(metric.startsAt))) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, [metric.startsAt]);
  const start = metric.startsAt ? Date.parse(metric.startsAt) : NaN;
  const remaining = Math.ceil((start - now) / 60_000);
  const countdown = remaining > 1440 ? `Dans ${Math.ceil(remaining / 1440)} j` : remaining > 60 ?
    `Dans ${Math.floor(remaining / 60)} h ${remaining % 60} min` : remaining > 0 ? `Dans ${remaining} min` : 'Heure prévue passée';
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.tile, pressed && styles.pressed]}>
      <Text style={styles.secondary}>{metric.label}</Text>
      {metric.value ? <Text style={styles.tileValue}>{metric.value}</Text> : null}
      {Number.isFinite(start) ? <Text style={styles.secondary}>{countdown}</Text> : null}
    </Pressable>
  );
}

export function LingFocusExecutionReport({ task, report: latestReport, executions, justSaved, onBack }: Props & { report: Execution; justSaved?: boolean; onBack: () => void }) {
  const router = useRouter();
  const [sent, setSent] = useState(false);
  const [actionError, setActionError] = useState('');
  const [sourceOpen, setSourceOpen] = useState(false);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [version, setVersion] = useState<string>();
  const report = selectPointageRevision(latestReport, version);
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const [details, setDetails] = useState(false);
  const [reason, setReason] = useState(report.justification ?? '');
  const [confirmed, setConfirmed] = useState(report.justification ?? '');
  const [busy, setBusy] = useState(false);
  const canWrite = !version && !!user && (task.ownerId === user.uid || task.sharedWithWriteEmails?.includes(user.email?.toLowerCase() ?? ''));
  const summary = buildFocusSummary(task, executions, report.date, report);
  const adverse = ['En retard', 'Sous le minimum', 'Au-dessus du maximum', 'Sous le seuil', 'Budget dépassé'].includes(summary?.rhythm.value ?? '') ||
    (task.trackingType === 'execution' && report.status === 'not_done') ||
    (task.trackingType === 'pointage' && report.pointedTotal != null && (report.pointedCount ?? 0) < report.pointedTotal);
  const isPointage = report.trackingType === 'pointage';
  const requiresReason = report.justificationRequired ?? (!isPointage && task.requireJustificationOnLate && adverse);
  const reportSent = report.reportStatus === 'sent' || (!version && sent);
  const reportDate = report.pointageEventDate || report.date;

  async function send() {
    if (!canWrite || busy || reportSent) return;
    setBusy(true);
    setActionError('');
    try {
      await sendPointageReport(task, report);
      setSent(true);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Envoi impossible. Réessayez.');
    } finally {
      setBusy(false);
    }
  }

  async function writeReason() {
    if (!canWrite || busy || !reason.trim()) return;
    setBusy(true);
    try {
      await updateExecutionJustification(task.id, report.id, reason.trim());
      setConfirmed(reason.trim());
    } catch (error) {
      Alert.alert('Justification non enregistrée', error instanceof Error ? error.message : 'Réessayez.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={[styles.reportRoot, { paddingTop: insets.top + 10, paddingBottom: insets.bottom + 8 }]}>
      <View style={styles.reportHeader}>
        <FocusButton label="‹ Retour" onPress={onBack} />
        <View style={styles.titleArea}>
          <Text accessibilityRole="header" style={styles.heading}>{task.title}</Text>
          <Text style={styles.secondary}>{formatHumanDate(reportDate)}</Text>
          {isPointage && (report.pointageAuthor || report.ownerDisplayName || report.ownerEmail) ? <Text style={styles.secondary}>Pointé par {report.pointageAuthor || report.ownerDisplayName || report.ownerEmail}</Text> : null}
        </View>
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.reportContent}>
        {version ? <Text style={styles.secondary}>Validation du {new Date(version).toLocaleString('fr-FR')}</Text> :
          justSaved ? <Text accessibilityLiveRegion="polite" style={styles.saved}>✓ Saisie enregistrée</Text> : null}
        {report.trackingType === 'pointage_calculation' && (report.cashierItems?.length ?? 0) > 0 ? <PointageCalcReport report={report} /> : <LingFocusOverview task={task} executions={executions} report={report} />}
        <HourReportBlock task={task} report={report} />
        {report.quickSource ? <FocusButton label="Voir les données de la saisie" onPress={() => setSourceOpen(true)} /> : null}
        {isPointage && reportSent ? <Text accessibilityLiveRegion="polite" style={styles.saved}>✓ Rapport envoyé</Text> : null}
        {isPointage && canWrite && !reportSent ? <>
          <FocusButton primary label={busy ? 'Envoi…' : 'Envoyer le rapport'} disabled={busy || (!!requiresReason && !report.justification?.trim() && !confirmed)} onPress={() => void send()} />
          {reportDate === todayKey() ? <FocusButton label="Corriger le pointage" onPress={() => router.replace({ pathname: '/PointageScreen', params: { taskId: task.id } })} /> : null}
          {actionError ? <Text accessibilityRole="alert" style={styles.warning}>{actionError}</Text> : null}
        </> : null}
        {!version && requiresReason && !confirmed ? <Text style={styles.warning}>Une justification est attendue pour ce résultat.</Text> : null}
        {version ? report.justification && <Text style={styles.text}>Justification · {report.justification}</Text> :
          confirmed ? <Text style={styles.text}>Justification · {confirmed}</Text> : null}
        <FocusButton label={!version && requiresReason && !confirmed ? 'Ajouter la justification' : 'Plus · preuve et compléments'} onPress={() => setDetails(true)} />
        {latestReport.pointageRevisions?.length ? <FocusButton label="Versions du pointage" onPress={() => setVersionsOpen(true)} /> : null}
      </ScrollView>
      <FocusDetails title="Données de la saisie" visible={sourceOpen} onClose={() => setSourceOpen(false)}>
        {report.quickSource?.rows.map((row) => <View style={styles.note} key={row.id}>
          <Text style={styles.heading}>{row.cells[0]}</Text>
          {row.cells.slice(1).map((text,index) => text ? <Text key={index} style={styles.text}>{text}</Text> : null)}
        </View>)}
      </FocusDetails>
      <FocusDetails title="Versions du pointage" visible={versionsOpen} onClose={() => setVersionsOpen(false)}>
        <FocusButton label="Version actuelle" primary={!version} onPress={() => { setVersion(undefined); setVersionsOpen(false); }} />
        {[...(latestReport.pointageRevisions ?? [])].sort((a, b) => b.validatedAt.localeCompare(a.validatedAt)).map((entry) =>
          <FocusButton key={entry.validatedAt} label={new Date(entry.validatedAt).toLocaleString('fr-FR')} primary={entry.validatedAt === version}
            onPress={() => { setVersion(entry.validatedAt); setVersionsOpen(false); }} />)}
      </FocusDetails>
      <FocusDetails visible={details} title="Compléments du rapport" onClose={() => setDetails(false)}>
        {report.proofImageUri ? <Image source={{ uri: report.proofImageUri }} style={styles.proof} contentFit="contain" /> : null}
        {Object.entries(report.extraReportValues ?? {}).map(([key, value]) => <View key={key}>
          <Text style={styles.secondary}>{task.reporting.extraFields?.find((field) => field.id === key)?.title ?? key}</Text>
          <Text style={styles.text}>{value}</Text>
        </View>)}
        {canWrite ? <>
          <Text style={styles.secondary}>Justification</Text>
          <TextInput accessibilityLabel="Justification" value={reason} onChangeText={setReason} multiline style={styles.input} />
          <FocusButton primary label={busy ? 'Enregistrement…' : 'Enregistrer la justification'} disabled={busy || !reason.trim()} onPress={() => void writeReason()} />
        </> : null}
      </FocusDetails>
    </View>
  );
}

/** Rapport Chrono : même contenu que le rapport d'envoi (objectif, écart, cumulé, sessions avec horaires, pauses). */
function ChronoReportBlock({ task, executions, day }: { task: Task; executions: readonly Execution[]; day: string }) {
  const read = (e: Execution) => (e.durationSeconds ?? e.value ?? 0) / 60;
  const chrono = executions.filter((e) => e.trackingType === 'chronometer' && e.status !== 'pending');
  const dayRows = chrono.filter((e) => e.date === day).sort((a, b) => (a.actualStartAt ?? a.createdAt ?? '').localeCompare(b.actualStartAt ?? b.createdAt ?? ''));
  const dayMin = dayRows.reduce((n, e) => n + read(e), 0);
  const cumulMin = chrono.filter((e) => e.date <= day).reduce((n, e) => n + read(e), 0);
  const pauseMin = dayRows.reduce((n, e) => n + (e.pauseSeconds ?? 0), 0) / 60;
  const objective = Math.max(0, (task.targetValue ?? 0) / 60);
  const reached = objective > 0 && dayMin >= objective;
  const gap = dayMin - objective;
  const hm = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '—');
  const Tile = ({ label, value, warn, ok }: { label: string; value: string; warn?: boolean; ok?: boolean }) => (
    <View style={styles.tile}><Text style={styles.secondary}>{label}</Text><AliveValue value={value} style={[styles.tileValue, warn && { color: p.warning }, ok && { color: p.success }]} /></View>
  );
  return (
    <View style={styles.highlights}>
      {objective > 0 ? (
        <Text style={{ alignSelf: 'flex-start', backgroundColor: reached ? p.successContainer : p.warningContainer, color: reached ? p.success : p.warning, borderRadius: 999, fontSize: 13, fontWeight: '800', overflow: 'hidden', paddingHorizontal: 12, paddingVertical: 4 }}>
          {reached ? 'Objectif du jour atteint' : `Il a manqué ${fmtMin(-gap)} ce jour-là`}
        </Text>
      ) : null}
      <View style={styles.pair}>
        <Tile label="Objectif du jour" value={objective > 0 ? fmtMin(objective) : '—'} />
        <Tile label="Écart" value={objective > 0 ? fmtSignedMin(gap) : '—'} warn={objective > 0 && gap < 0} ok={objective > 0 && gap >= 0} />
      </View>
      <View style={styles.pair}>
        <Tile label="Temps passé en tout" value={fmtMin(cumulMin)} />
        <Tile label="Sessions" value={String(dayRows.length)} />
      </View>
      {dayRows.length ? (
        <View style={styles.note}>
          {dayRows.map((e, i) => (
            <View key={e.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.text}>{i + 1}) Session {i + 1}</Text>
                <Text style={styles.secondary}>{hm(e.actualStartAt)} → {hm(e.actualEndAt)}</Text>
              </View>
              <Text style={styles.tileValue}>{fmtMin(read(e))}</Text>
            </View>
          ))}
        </View>
      ) : null}
      <Text style={styles.secondary}>{pauseMin >= 1 ? `Tes pauses (${fmtMin(pauseMin)}) ne sont pas comptées.` : 'Les pauses ne sont pas comptées.'}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.78 },
  saved: { color: p.primary, fontSize: 15, fontWeight: '800' },
  overview: { gap: 11, minWidth: 0 },
  hero: { backgroundColor: p.surfaceSecondary, borderColor: p.primary, borderWidth: 1, borderRadius: 16, padding: 16, gap: 4 },
  eyebrow: { color: p.primary, fontSize: 14, fontWeight: '800' },
  heroValue: { color: p.primary, fontSize: 36, fontWeight: '800' },
  heroContext: { color: p.textSecondary, fontSize: 15 },
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { flex: 1, minWidth: 0, minHeight: 60, borderWidth: 1, borderColor: p.border, backgroundColor: p.surfaceSecondary, borderRadius: 12, padding: 10, gap: 4 },
  secondary: { color: p.textSecondary, fontSize: 14, lineHeight: 19 },
  text: { color: p.text, fontSize: 16, lineHeight: 22 },
  tileValue: { color: p.text, fontSize: 16, fontWeight: '700' },
  detailValue: { color: p.primary, fontSize: 27, fontWeight: '800' },
  heading: { color: p.text, fontSize: 20, fontWeight: '800' },
  trackControl: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  track: { flex: 1, height: 9, borderRadius: 8, backgroundColor: p.border, overflow: 'hidden' },
  fill: { height: 9, backgroundColor: p.primary },
  highlights: { gap: 8, minWidth: 0 },
  period: { flexBasis: '46%', flexGrow: 1 },
  input: { color: p.text, fontSize: 20, flexGrow: 1, flexBasis: '45%', minWidth: 0, minHeight: 60, borderWidth: 1, borderColor: p.border, borderRadius: 10, padding: 8, fontWeight: '700', },
  note: { gap: 5, backgroundColor: p.surfaceSecondary, padding: 11, borderRadius: 12 },
  reportRoot: { flex: 1, backgroundColor: p.background },
  reportHeader: { flexDirection: 'row', paddingHorizontal: 14, paddingBottom: 8, gap: 10, alignItems: 'center' },
  titleArea: { minWidth: 0, flex: 1 },
  reportContent: { padding: 14, gap: 12 },
  warning: { color: p.danger, fontSize: 15, fontWeight: '700' },
  proof: { width: '100%', height: 220 },
});
