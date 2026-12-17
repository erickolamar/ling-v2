import { Ionicons } from '@expo/vector-icons';
import { DateInput } from '@/components/kit/DateTimeInput';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { startProgramEdition } from '@/services/programsService';
import { EditionComparisonChart, EditionTrendChart } from '@/components/reports/EditionCharts';
import { subscribeAllExecutions, subscribeTasks } from '@/services/tasksService';
import { activePalette as p } from '@/utils/activePalette';
import { formatHumanDate, todayKey } from '@/utils/date';
import { getExecutionEffectiveValue, getTrackingTypeLabel, type Execution, type Task } from '@/utils/types';

import { cardLook } from '@/components/kit/elevation';
export default function ProgramScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { programId, taskId } = useLocalSearchParams<{ programId?: string; taskId?: string }>();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [loading, setLoading] = useState(true);
  const [editionVisible, setEditionVisible] = useState(false);
  const [startDate, setStartDate] = useState(todayKey());
  const [starting, setStarting] = useState(false);
  const [bilanVisible, setBilanVisible] = useState(false);

  useEffect(() => {
    const stopTasks = subscribeTasks((next) => {
      setTasks(next);
      setLoading(false);
    }, () => setLoading(false));
    const stopExecutions = subscribeAllExecutions(setExecutions);
    return () => {
      stopTasks();
      stopExecutions();
    };
  }, []);

  const editions = useMemo(() => {
    const rows = tasks.filter((task) => (programId ? task.programId === programId : task.id === taskId || task.programId === (taskId ?? '')));
    return rows.sort((left, right) => left.startDate.localeCompare(right.startDate));
  }, [programId, taskId, tasks]);

  const template = editions[0] ?? null;
  const programName = template?.programName || template?.title || 'Programme';

  const progressFor = (task: Task) => {
    const target = task.valueConfig.pointageTarget || task.targetValue || 0;
    const total = executions.filter((item) => item.taskId === task.id).reduce((sum, item) => sum + getExecutionEffectiveValue(item), 0);
    return target > 0 ? Math.max(0, Math.min(100, Math.round((total / target) * 100))) : 0;
  };

  const completed = editions.filter((task) => task.status === 'completed' || task.engagementState === 'ended');
  const average = editions.length ? Math.round(editions.reduce((sum, task) => sum + progressFor(task), 0) / editions.length) : 0;
  const best = editions.reduce<{ task: Task | null; progress: number }>((current, task) => {
    const value = progressFor(task);
    return value > current.progress ? { task, progress: value } : current;
  }, { task: null, progress: -1 });

  const latestExecution = (task: Task) => executions
    .filter((item) => item.taskId === task.id)
    .sort((left, right) => right.date.localeCompare(left.date))[0] ?? null;

  const comparisonBars = editions.map((task) => ({ run: task.programRunNumber ?? 1, progress: progressFor(task) }));
  const comparisonSeries = editions.map((task) => {
    const target = task.valueConfig.pointageTarget || task.targetValue || 0;
    const rows = executions
      .filter((item) => item.taskId === task.id)
      .slice()
      .sort((left, right) => left.date.localeCompare(right.date));
    const start = new Date(`${task.startDate}T12:00:00`).getTime();
    let cumulative = 0;
    const points = [{ x: 0, y: 0 }];
    rows.forEach((item) => {
      cumulative += getExecutionEffectiveValue(item);
      const day = Math.max(1, Math.round((new Date(`${item.date}T12:00:00`).getTime() - start) / 86400000) + 1);
      points.push({ x: day, y: target > 0 ? Math.min(100, Math.round((cumulative / target) * 100)) : 0 });
    });
    return { label: `#${task.programRunNumber ?? 1}`, points };
  });

  const startEdition = async () => {
    if (!template || starting) return;
    setStarting(true);
    try {
      await startProgramEdition(template, startDate);
      setEditionVisible(false);
    } catch (error) {
      Alert.alert('Programme impossible', error instanceof Error ? error.message : 'Réessayez.');
    } finally {
      setStarting(false);
    }
  };

  if (loading) {
    return <View style={styles.root}><ActivityIndicator color={p.primary} style={{ marginTop: 80 }} /></View>;
  }

  if (!template) {
    return (
      <View style={[styles.root, { paddingTop: Math.max(insets.top, 10) }]}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.back}><Ionicons name="chevron-back" size={22} color={p.text} /></Pressable>
          <Text style={styles.headerTitle}>Programme introuvable</Text>
          <View style={styles.back} />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.root, { paddingTop: Math.max(insets.top, 10) }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.back}><Ionicons name="chevron-back" size={22} color={p.text} /></Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.eyebrow}>PROGRAMME</Text>
          <Text style={styles.headerTitle} numberOfLines={1}>{programName}</Text>
        </View>
        <Pressable onPress={() => setEditionVisible(true)} style={styles.newButton}><Ionicons name="add" size={17} color={p.background} /></Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <View style={styles.heroIcon}><Ionicons name="repeat" size={25} color={p.primary} /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroTitle}>{editions.length} édition{editions.length > 1 ? 's' : ''}</Text>
            <Text style={styles.heroText}>{completed.length} terminée{completed.length > 1 ? 's' : ''} · progression moyenne {average} %</Text>
            <Text style={styles.heroHint}>Un programme est une famille d’engagements répétés.</Text>
          </View>
        </View>

        <View style={styles.statsRow}>
          <Stat label="Éditions" value={`${editions.length}`} />
          <Stat label="Terminées" value={`${completed.length}`} />
          <Stat label="Moyenne" value={`${average} %`} />
        </View>

        <Pressable onPress={() => setBilanVisible(true)} style={styles.bilanButton}>
          <Ionicons name="document-text-outline" size={16} color={p.primary} />
          <Text style={styles.bilanButtonText}>Bilan de fin et comparaison</Text>
          <Ionicons name="chevron-forward" size={14} color={p.textMuted} />
        </Pressable>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionLabel}>ÉDITIONS</Text>
          <Pressable onPress={() => setEditionVisible(true)} style={styles.addEdition}><Text style={styles.addEditionText}>Nouvelle édition</Text></Pressable>
        </View>

        {editions.slice().reverse().map((task) => {
          const progress = progressFor(task);
          const latest = latestExecution(task);
          const run = task.programRunNumber ?? 1;
          return (
            <View key={task.id} style={styles.editionCard}>
              <View style={styles.editionTop}>
                <View style={styles.runBadge}><Text style={styles.runText}>#{run}</Text></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.editionTitle}>{task.title}</Text>
                  <Text style={styles.editionMeta}>{formatHumanDate(task.startDate)} → {formatHumanDate(task.endDate)}</Text>
                </View>
                <Text style={styles.editionPercent}>{progress} %</Text>
              </View>
              <View style={styles.track}><View style={[styles.fill, { width: `${progress}%` }]} /></View>
              <Text style={styles.editionMeta}>{getTrackingTypeLabel(task.trackingType)} · {task.status === 'planned' ? 'À venir' : task.status === 'completed' ? 'Terminée' : 'En cours'}</Text>
              <View style={styles.editionActions}>
                <Pressable onPress={() => router.push({ pathname: '/TaskDetailParamScreen', params: { taskId: task.id, tab: 'graphs' } } as never)} style={styles.editionAction}>
                  <Text style={styles.editionActionText}>Ouvrir</Text>
                </Pressable>
                {latest ? (
                  <Pressable onPress={() => router.push({ pathname: '/reportDetail', params: { taskId: task.id, executionId: latest.id } } as never)} style={styles.editionAction}>
                    <Text style={styles.editionActionText}>Dernier bilan</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          );
        })}

        <View style={styles.compareCard}>
          <Text style={styles.sectionLabel}>COMPARAISON</Text>
          <Text style={styles.compareText}>
            {best.task ? `Meilleure édition : #${best.task.programRunNumber ?? 1} · ${best.progress} %` : 'Aucune édition terminée.'}
          </Text>
          <Text style={styles.compareHint}>Les éditions partagent le même programme sans modifier les Ling sources.</Text>
          <View style={styles.chartBlock}>
            <Text style={styles.chartTitle}>Progression par édition</Text>
            <EditionComparisonChart editions={comparisonBars} />
          </View>
          <View style={styles.chartBlock}>
            <Text style={styles.chartTitle}>Trajectoires comparées</Text>
            <EditionTrendChart series={comparisonSeries} />
            <Text style={styles.chartLegend}>Chaque ligne représente une édition. Axe vertical : % de l’objectif.</Text>
          </View>
        </View>
      </ScrollView>

      <Modal visible={bilanVisible} transparent animationType="slide" onRequestClose={() => setBilanVisible(false)}>
        <View style={styles.overlay}>
          <Pressable style={styles.backdrop} onPress={() => setBilanVisible(false)} />
          <ScrollView style={styles.bilanSheet} contentContainerStyle={{ gap: 8 }} showsVerticalScrollIndicator={false}>
            <View style={styles.handle} />
            <Text style={styles.sheetTitle}>Bilan du programme</Text>
            <Text style={styles.sheetText}>{programName} · {editions.length} édition{editions.length > 1 ? 's' : ''} réalisée{editions.length > 1 ? 's' : ''}</Text>
            <View style={styles.statsRow}>
              <Stat label="Éditions" value={`${editions.length}`} />
              <Stat label="Terminées" value={`${completed.length}`} />
              <Stat label="Réussite" value={`${editions.length ? Math.round((completed.length / editions.length) * 100) : 0} %`} />
            </View>
            {editions.slice().reverse().map((task) => {
              const progress = progressFor(task);
              return (
                <View key={`bilan-${task.id}`} style={styles.bilanRow}>
                  <Text style={styles.bilanRun}>#{task.programRunNumber ?? 1}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.bilanDate}>{formatHumanDate(task.startDate)} → {formatHumanDate(task.endDate)}</Text>
                    <View style={styles.track}><View style={[styles.fill, { width: `${progress}%` }]} /></View>
                  </View>
                  <Text style={styles.bilanPercent}>{progress} %</Text>
                </View>
              );
            })}
            <Text style={styles.compareHint}>Le bilan compare les éditions. Chaque édition conserve ses propres exécutions.</Text>
            <Pressable onPress={() => { setBilanVisible(false); setEditionVisible(true); }} style={styles.primary}>
              <Text style={styles.primaryText}>Programmer une nouvelle édition</Text>
            </Pressable>
          </ScrollView>
        </View>
      </Modal>

      <Modal visible={editionVisible} transparent animationType="slide" onRequestClose={() => setEditionVisible(false)}>
        <View style={styles.overlay}>
          <Pressable style={styles.backdrop} onPress={() => setEditionVisible(false)} />
          <View style={styles.sheet}>
            <View style={styles.handle} />
            <Text style={styles.sheetTitle}>Nouvelle édition</Text>
            <Text style={styles.sheetText}>Le programme sera relancé avec les mêmes paramètres. Les dates changent, l’historique est conservé.</Text>
            <Text style={styles.inputLabel}>Date de début</Text>
            <DateInput value={startDate} onChangeText={setStartDate} placeholderTextColor={p.textMuted} style={styles.input} />
            <View style={styles.sheetActions}>
              <Pressable onPress={() => setEditionVisible(false)} style={styles.cancel}><Text style={styles.cancelText}>Annuler</Text></Pressable>
              <Pressable onPress={() => void startEdition()} disabled={starting} style={styles.primary}>
                {starting ? <ActivityIndicator color={p.background} /> : <Text style={styles.primaryText}>Lancer l’édition</Text>}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return <View style={styles.stat}><Text style={styles.statValue}>{value}</Text><Text style={styles.statLabel}>{label}</Text></View>;
}

const styles = StyleSheet.create({
  bilanButton: { alignItems: 'center', backgroundColor: p.surface, borderColor: p.border, borderRadius: 10, borderWidth: 1, flexDirection: 'row', gap: 7, padding: 10 },
  bilanButtonText: { color: p.text, flex: 1, fontSize: 9, fontWeight: '700' },
  bilanSheet: { backgroundColor: p.background, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '82%', padding: 16, paddingBottom: 26 },
  bilanRow: { alignItems: 'center', borderTopColor: p.borderLight, borderTopWidth: 1, flexDirection: 'row', gap: 8, paddingTop: 7 },
  bilanRun: { color: p.primary, fontSize: 9, fontWeight: '900', width: 26 },
  bilanDate: { color: p.textSecondary, fontSize: 8.5, marginBottom: 3 },
  bilanPercent: { color: p.primary, fontSize: 10, fontWeight: '900' },

  root: { backgroundColor: p.background, flex: 1 },
  header: { alignItems: 'center', flexDirection: 'row', gap: 6, paddingHorizontal: 12, paddingBottom: 8 },
  back: { alignItems: 'center', height: 38, justifyContent: 'center', width: 38 },
  eyebrow: { color: p.primary, fontSize: 7.5, fontWeight: '900', letterSpacing: 1 },
  headerTitle: { color: p.text, fontSize: 19, fontWeight: '900', marginTop: 1 },
  newButton: { alignItems: 'center', backgroundColor: p.primary, borderRadius: 99, height: 32, justifyContent: 'center', width: 32 },
  content: { gap: 10, padding: 16, paddingBottom: 30 },
  hero: { alignItems: 'center', backgroundColor: p.surface, borderColor: p.border, borderRadius: 14, borderWidth: 1, flexDirection: 'row', gap: 10, padding: 12 },
  heroIcon: { alignItems: 'center', backgroundColor: p.primaryContainer, borderRadius: 12, height: 48, justifyContent: 'center', width: 48 },
  heroTitle: { color: p.text, fontSize: 15, fontWeight: '900' },
  heroText: { color: p.textSecondary, fontSize: 9, marginTop: 2 },
  heroHint: { color: p.textMuted, fontSize: 8, marginTop: 3 },
  statsRow: { flexDirection: 'row', gap: 6 },
  stat: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 10, borderWidth: 1, flex: 1, padding: 9 },
  statValue: { color: p.text, fontSize: 16, fontWeight: '900' },
  statLabel: { color: p.textMuted, fontSize: 7.5, marginTop: 1, textTransform: 'uppercase' },
  sectionHeader: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginTop: 3 },
  sectionLabel: { color: p.primary, fontSize: 7.5, fontWeight: '900', letterSpacing: 0.8 },
  addEdition: { backgroundColor: p.surfaceSecondary, borderRadius: 7, paddingHorizontal: 8, paddingVertical: 5 },
  addEditionText: { color: p.primary, fontSize: 8, fontWeight: '800' },
  editionCard: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 12, borderWidth: 1, gap: 5, padding: 10, ...cardLook(1) },
  editionTop: { alignItems: 'center', flexDirection: 'row', gap: 7 },
  runBadge: { alignItems: 'center', backgroundColor: p.primaryContainer, borderRadius: 7, height: 28, justifyContent: 'center', width: 32 },
  runText: { color: p.primary, fontSize: 9, fontWeight: '900' },
  editionTitle: { color: p.text, fontSize: 10.5, fontWeight: '800' },
  editionMeta: { color: p.textMuted, fontSize: 7.8, marginTop: 1 },
  editionPercent: { color: p.primary, fontSize: 12, fontWeight: '900' },
  track: { backgroundColor: p.surfaceSecondary, borderRadius: 99, height: 4, overflow: 'hidden' },
  fill: { backgroundColor: p.primary, borderRadius: 99, height: 4 },
  editionActions: { flexDirection: 'row', gap: 12, marginTop: 2 },
  editionAction: { paddingVertical: 2 },
  editionActionText: { color: p.textSecondary, fontSize: 8, fontWeight: '700' },
  compareCard: { backgroundColor: p.surfaceSecondary, borderColor: p.border, borderRadius: 11, borderWidth: 1, gap: 4, marginTop: 3, padding: 10 },
  compareText: { color: p.text, fontSize: 10, fontWeight: '800' },
  chartBlock: { backgroundColor: p.background, borderColor: p.border, borderRadius: 9, borderWidth: 1, marginTop: 5, padding: 6 },
  chartTitle: { color: p.textSecondary, fontSize: 8, fontWeight: '800', marginBottom: 3 },
  chartLegend: { color: p.textMuted, fontSize: 7.5, lineHeight: 11 },
  compareHint: { color: p.textMuted, fontSize: 8, lineHeight: 12 },
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.65)' },
  sheet: { backgroundColor: p.background, borderTopLeftRadius: 20, borderTopRightRadius: 20, gap: 8, padding: 16, paddingBottom: 26 },
  handle: { alignSelf: 'center', backgroundColor: p.border, borderRadius: 99, height: 4, marginBottom: 2, width: 36 },
  sheetTitle: { color: p.text, fontSize: 17, fontWeight: '900' },
  sheetText: { color: p.textSecondary, fontSize: 9, lineHeight: 14 },
  inputLabel: { color: p.textMuted, fontSize: 8, fontWeight: '800', marginTop: 4 },
  input: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 8, borderWidth: 1, color: p.text, fontSize: 11, height: 42, paddingHorizontal: 10 },
  sheetActions: { flexDirection: 'row', gap: 7, marginTop: 4 },
  cancel: { alignItems: 'center', borderColor: p.border, borderRadius: 9, borderWidth: 1, flex: 1, height: 42, justifyContent: 'center' },
  cancelText: { color: p.textSecondary, fontSize: 9, fontWeight: '700' },
  primary: { alignItems: 'center', backgroundColor: p.primary, borderRadius: 9, flex: 1, height: 42, justifyContent: 'center' },
  primaryText: { color: p.background, fontSize: 9, fontWeight: '900' },
});
