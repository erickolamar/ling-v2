import { Ionicons } from '@expo/vector-icons';
import { dashboardRoute } from '@/utils/lingActions';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable, GoldSweep } from '@/components/kit/Alive';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryValueChart, type ChartPoint } from '@/components/reports/PrimaryValueChart';
import { InfoValue } from '@/components/values/InfoValue';
import { subscribeExecutionsForTask, subscribeTaskById } from '@/services/tasksService';
import { activePalette as p } from '@/utils/activePalette';
import { formatHumanDate, todayKey } from '@/utils/date';
import { useLingOutcomeModel } from '@/components/useLingOutcome';
import { ClosureReport } from '@/components/closure/ClosureReport';
import { hasClosureReport, lingOutcome } from '@/utils/lingOutcome';
import { taskValueInfo } from '@/utils/valueInfo';
import { cardLook } from '@/components/kit/elevation';
import {
  getElapsedRhythmTarget,
  getExecutionEffectiveValue,
  getTrackingTypeLabel,
  type Execution,
  type Task,
} from '@/utils/types';

function unitFor(task: Task) {
  if (task.trackingType === 'chronometer') return 'minutes';
  if (task.trackingType === 'chronocompta') return 'paliers';
  if (task.trackingType === 'pointage') return 'points';
  if (task.trackingType === 'list_calculated' || task.trackingType === 'pointage_calculation') return task.valueConfig.listeDevise || 'FCFA';
  if (task.trackingType === 'counting_list') return 'éléments';
  if (task.trackingType === 'rechute') return 'jours';
  if (task.trackingType === 'evolution') return 'étapes';
  return task.valueConfig.valueUnit || 'unités';
}

function targetFor(task: Task) {
  if (task.trackingType === 'chronometer') return Math.max(0, task.targetValue / 60);
  if (task.trackingType === 'chronocompta' || task.trackingType === 'pointage') return Math.max(0, task.valueConfig.pointageTarget || task.targetValue);
  if (task.trackingType === 'list_calculated') return Math.max(0, task.valueConfig.listeReferenceActuelle || task.targetValue);
  if (task.trackingType === 'evolution') return Math.max(0, task.valueConfig.evolutionSteps?.length || task.targetValue);
  return Math.max(0, task.targetValue);
}

function pointValue(task: Task, execution: Execution) {
  if (task.trackingType === 'valeur_simple' || task.trackingType === 'simple') return execution.simpleValue ?? execution.value;
  if (task.trackingType === 'counter') return execution.counterValue ?? execution.value;
  if (task.trackingType === 'chronometer') return Math.round((execution.durationSeconds ?? execution.value * 60) / 60);
  if (task.trackingType === 'chronocompta') return execution.chronocomptaHits ?? execution.value;
  if (task.trackingType === 'pointage') return execution.pointedCount ?? execution.value;
  if (task.trackingType === 'counting_list') return execution.countedRows?.length ?? execution.value;
  if (task.trackingType === 'evolution') return (execution.evolutionStepIndex ?? 0) + 1;
  return execution.value;
}

function fmt(value: number, unit: string) {
  const rounded = Math.round(value * 100) / 100;
  return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: rounded < 10 ? 2 : 0 }).format(rounded)} ${unit}`;
}

/** Programme et outils gardent ce résultat final ; les autres types ont le rapport de clôture. */
function LegacyFinalReport() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { taskId } = useLocalSearchParams<{ taskId?: string }>();
  const [task, setTask] = useState<Task | null>(null);
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!taskId) return undefined;
    const stopTask = subscribeTaskById(taskId, (next) => {
      setTask(next ?? null);
      setLoading(false);
    }, () => setLoading(false));
    const stopExecutions = subscribeExecutionsForTask(taskId, setExecutions, () => undefined);
    return () => {
      stopTask();
      stopExecutions();
    };
  }, [taskId]);

  const model = useLingOutcomeModel(task);
  const outcome = task ? lingOutcome(task, model?.percent) : undefined;
  const ordered = useMemo(() => executions.slice().sort((left, right) => left.date.localeCompare(right.date)), [executions]);
  const unit = task ? unitFor(task) : 'unités';
  const target = task ? targetFor(task) : 0;
  const total = task
    ? ordered.reduce((sum, execution) => sum + getExecutionEffectiveValue(execution), 0)
    : 0;
  const isProgram = task?.trackingType === 'program';
  const progress = isProgram ? (model?.mother ?? null) : target > 0 ? Math.min(100, Math.round((total / target) * 100)) : null;
  const reference = task && task.endDate < todayKey() ? new Date(`${task.endDate}T12:00:00`) : new Date();
  const expected = task ? getElapsedRhythmTarget(task, reference) : 0;
  const gap = total - expected;
  const points: ChartPoint[] = ordered.map((execution) => ({ date: execution.date, value: pointValue(task!, execution) }));
  const periodDays = task ? Math.max(1, Math.round((new Date(`${task.endDate}T12:00:00`).getTime() - new Date(`${task.startDate}T12:00:00`).getTime()) / 86400000) + 1) : 1;
  const chartTarget = target > 0 && !['pointage', 'evolution', 'rechute'].includes(task?.trackingType ?? '') ? target / periodDays : target;

  if (loading || !task) {
    return <View style={styles.root}><ActivityIndicator color={p.primary} style={{ marginTop: 80 }} /></View>;
  }

  const latest = ordered[ordered.length - 1];
  const totalText = isProgram && model?.summary ? `${model.summary.result.value} séances` : fmt(total, unit);
  const targetText = isProgram && model?.summary ? String(model.summary.target.value) : fmt(target, unit);
  const progressText = progress !== null ? `${progress} %` : 'Libre';
  const rhythmText = gap >= 0 ? 'Dans les temps' : 'En retard';

  return (
    <View style={[styles.root, { paddingTop: Math.max(insets.top, 10) }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.back}><Ionicons name="chevron-back" size={22} color={p.text} /></Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle} numberOfLines={1}>{task.title}</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {outcome ? (
          <View style={[styles.outcomePill, { backgroundColor: outcome.color }]}>
            <Ionicons name={outcome.icon} size={13} color="#fff" />
            <Text style={styles.outcomeText}>Terminée · {outcome.label} · {outcome.percent} %</Text>
          </View>
        ) : null}
        <View style={styles.hero}>
          <GoldSweep play={!!outcome} />
          <Text style={styles.heroType}>{getTrackingTypeLabel(task.trackingType)}</Text>
          <InfoValue info={taskValueInfo(task, ordered, totalText, 'Résultat final', 'Cumul final de la Ling.', { formula: 'Somme des exécutions retenues.' })}>
            <Text style={styles.heroValue}>{totalText}</Text>
          </InfoValue>
          <Text style={styles.heroHint}>sur un objectif de {targetText} · {progressText}</Text>
          <View style={styles.track}><View style={[styles.fill, { width: `${progress ?? 0}%` }]} /></View>
          <Text style={styles.heroHint}>{formatHumanDate(task.startDate)} → {formatHumanDate(task.endDate)}</Text>
        </View>

        <View style={styles.metricRow}>
          <InfoValue style={styles.metricButton} info={taskValueInfo(task, ordered, `${ordered.length}`, 'Occurrences', 'Nombre d’exécutions enregistrées.', { formula: 'Comptage des exécutions.' })}>
            <View style={styles.metric}><Text style={styles.metricValue}>{ordered.length}</Text><Text style={styles.metricLabel}>Occurrences</Text></View>
          </InfoValue>
          <InfoValue style={styles.metricButton} info={taskValueInfo(task, ordered, progressText, 'Progression', 'Part de l’objectif réalisée.', { formula: 'Cumul ÷ objectif × 100.' })}>
            <View style={styles.metric}><Text style={styles.metricValue}>{progressText}</Text><Text style={styles.metricLabel}>Progression</Text></View>
          </InfoValue>
          <InfoValue style={styles.metricButton} info={taskValueInfo(task, ordered, rhythmText, 'Rythme final', 'Position du résultat final par rapport à l’attendu.', { formula: 'Cumul − objectif attendu.' })}>
            <View style={styles.metric}><Text style={[styles.metricValue, { color: gap >= 0 ? p.primary : p.danger }]}>{rhythmText}</Text><Text style={styles.metricLabel}>Rythme</Text></View>
          </InfoValue>
        </View>

        <View style={styles.chartCard}>
          <Text style={styles.sectionLabel}>HISTORIQUE DE LA VALEUR SUIVIE</Text>
          <PrimaryValueChart points={points} target={chartTarget > 0 ? chartTarget : undefined} unit={unit} variant={['counter', 'pointage', 'list_calculated', 'pointage_calculation', 'counting_list'].includes(task.trackingType) ? 'bar' : task.trackingType === 'evolution' || task.trackingType === 'rechute' ? 'step' : 'line'} />
          <Text style={styles.chartHint}>Chaque point correspond à une exécution. La ligne pointillée indique l’objectif quotidien.</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionLabel}>DERNIÈRES EXÉCUTIONS</Text>
          {ordered.slice(-5).reverse().map((execution) => (
            <View key={execution.id} style={styles.historyRow}>
              <Text style={styles.historyDate}>{formatHumanDate(execution.date)}</Text>
              <Text style={styles.historyValue}>{fmt(pointValue(task, execution), unit)}</Text>
            </View>
          ))}
          {!ordered.length ? <Text style={styles.empty}>Aucune exécution enregistrée.</Text> : null}
        </View>

        {model?.linked.length ? (
          <View style={styles.card}>
            <Text style={styles.sectionLabel}>LING LIÉES</Text>
            {model.linked.filter((item) => item.target > 0 || item.fused).map((item) => {
              const ratio = item.target > 0 ? Math.round(item.value / item.target * 100) : null;
              const minutes = item.unit === 'min';
              const hm = (m: number) => `${Math.floor(m / 60)}h${String(Math.round(m % 60)).padStart(2, '0')}`;
              return (
                <View key={item.key} style={styles.historyRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.historyValue}>{item.title}</Text>
                    <Text style={styles.historyDate}>{item.fused ? 'Fusionnée · déjà comptée dans la séance' : item.linkedLing ? 'Ling liée · valeur propre' : 'Activité'}</Text>
                  </View>
                  <Text style={styles.historyValue}>{minutes ? `${hm(item.value)} / ${hm(item.target)}` : ratio != null ? `${ratio} %` : '—'}</Text>
                </View>
              );
            })}
            <Text style={styles.chartHint}>Note = moyenne à poids égaux entre la Ling mère et ses Ling liées non fusionnées.</Text>
          </View>
        ) : null}

        {latest?.note?.trim() ? <Text style={styles.note}>« {latest.note} »</Text> : null}

        <Pressable
          onPress={() => latest
            ? router.push({ pathname: '/reportDetail', params: { taskId: task.id, executionId: latest.id } } as never)
            : router.push(dashboardRoute(task) as never)}
          style={styles.secondary}
        >
          <Ionicons name="document-text-outline" size={16} color={p.text} />
          <Text style={styles.secondaryText}>{latest ? 'Ouvrir le dernier rapport étagé' : 'Ouvrir la Ling'}</Text>
        </Pressable>
        {task.programId ? (
          <Pressable onPress={() => router.push({ pathname: '/ProgramScreen', params: { programId: task.programId } } as never)} style={styles.secondary}>
            <Ionicons name="repeat-outline" size={16} color={p.text} />
            <Text style={styles.secondaryText}>Voir le programme et les éditions</Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </View>
  );
}

export default function LingFinalReportScreen() {
  const router = useRouter();
  const { taskId } = useLocalSearchParams<{ taskId?: string }>();
  const [task, setTask] = useState<Task | null | undefined>(undefined);
  const [rows, setRows] = useState<Execution[]>([]);
  useEffect(() => {
    if (!taskId) return undefined;
    const a = subscribeTaskById(taskId, (next) => setTask(next ?? null), () => setTask(null));
    const b = subscribeExecutionsForTask(taskId, setRows, () => undefined);
    return () => { a(); b(); };
  }, [taskId]);
  if (task === undefined) return <View style={styles.root}><ActivityIndicator color={p.primary} style={{ marginTop: 80 }} /></View>;
  if (!task || !hasClosureReport(task)) return <LegacyFinalReport />;
  return <ClosureReport task={task} rows={rows} onBack={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/mesling' as never))} />;
}

const styles = StyleSheet.create({
  root: { backgroundColor: p.background, flex: 1 },
  header: { alignItems: 'center', flexDirection: 'row', gap: 6, paddingHorizontal: 12, paddingBottom: 8 },
  back: { alignItems: 'center', height: 38, justifyContent: 'center', width: 38 },
  outcomePill: { alignItems: 'center', alignSelf: 'flex-start', borderRadius: 99, flexDirection: 'row', gap: 6, paddingHorizontal: 11, paddingVertical: 5 },
  outcomeText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  headerTitle: { color: p.text, fontSize: 19, fontWeight: '900', marginTop: 1 },
  content: { gap: 10, padding: 16, paddingBottom: 30 },
  hero: { overflow: 'hidden', backgroundColor: p.surface, borderColor: p.border, borderRadius: 14, borderWidth: 1, padding: 13, ...cardLook(1) },
  heroType: { color: p.primary, fontSize: 12, fontWeight: '900', textTransform: 'uppercase' },
  heroValue: { color: p.text, fontSize: 28, fontWeight: '900', marginTop: 3 },
  heroHint: { color: p.textMuted, fontSize: 12, marginTop: 3 },
  track: { backgroundColor: p.surfaceSecondary, borderRadius: 99, height: 6, marginTop: 9, overflow: 'hidden' },
  fill: { backgroundColor: p.primary, borderRadius: 99, height: 6 },
  metricRow: { flexDirection: 'row', gap: 6 },
  metricButton: { flex: 1 },
  metric: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 10, borderWidth: 1, padding: 9 },
  metricValue: { color: p.text, fontSize: 14, fontWeight: '900' },
  metricLabel: { color: p.textMuted, fontSize: 12, marginTop: 2, textTransform: 'uppercase' },
  chartCard: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 12, borderWidth: 1, padding: 8, ...cardLook(1) },
  sectionLabel: { color: p.primary, fontSize: 12, fontWeight: '900', letterSpacing: 0.8, marginBottom: 4 },
  chartHint: { color: p.textMuted, fontSize: 12, lineHeight: 16, paddingHorizontal: 4 },
  card: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 10, borderWidth: 1, padding: 10 },
  historyRow: { borderTopColor: p.borderLight, borderTopWidth: 1, flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5 },
  historyDate: { color: p.textSecondary, fontSize: 12 },
  historyValue: { color: p.text, fontSize: 12, fontWeight: '900' },
  empty: { color: p.textMuted, fontSize: 12, paddingVertical: 5 },
  note: { color: p.textSecondary, fontSize: 12, fontStyle: 'italic', lineHeight: 16 },
  secondary: { alignItems: 'center', borderColor: p.border, borderRadius: 9, borderWidth: 1, flexDirection: 'row', gap: 5, justifyContent: 'center', paddingVertical: 11 },
  secondaryText: { color: p.text, fontSize: 12, fontWeight: '700' },
});
