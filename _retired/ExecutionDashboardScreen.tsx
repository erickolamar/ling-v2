import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';

import { InfoValue } from '@/components/values/InfoValue';
import { saveExecution, subscribeExecutionsForTask, subscribeTaskById } from '@/services/tasksService';
import { activePalette as p } from '@/utils/activePalette';
import { addDays, formatHumanDate, todayKey } from '@/utils/date';
import { taskValueInfo } from '@/utils/valueInfo';
import type { Execution, Task } from '@/utils/types';

const WEEKDAYS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

function monthKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function dateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function isOccurrence(task: Task, key: string) {
  if (key < task.startDate || key > task.endDate) return false;
  const frequency = task.reporting?.frequency ?? 'daily';
  if (frequency === 'weekly') {
    const diff = Math.round((new Date(`${key}T12:00:00`).getTime() - new Date(`${task.startDate}T12:00:00`).getTime()) / 86400000);
    return diff % 7 === 0;
  }
  if (frequency === 'monthly') {
    return new Date(`${key}T12:00:00`).getDate() === new Date(`${task.startDate}T12:00:00`).getDate();
  }
  return true;
}

function monthCells(month: Date) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const offset = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells: (string | null)[] = Array.from({ length: offset }, () => null);
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push(dateKey(new Date(month.getFullYear(), month.getMonth(), day)));
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

function timeOf(iso?: string) {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

function isLate(task: Task, execution: Execution) {
  if (!task.valueConfig.executionPreciseTimeEnabled) return false;
  const times = (task.valueConfig.executionTimes ?? []).filter(Boolean).sort();
  if (!times.length) return false;
  const actual = timeOf(execution.createdAt);
  if (!actual) return false;
  return actual > times[0];
}

export default function ExecutionDashboardScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { taskId } = useLocalSearchParams<{ taskId?: string }>();
  const [task, setTask] = useState<Task | null>(null);
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [loading, setLoading] = useState(true);
  const [month, setMonth] = useState(() => new Date());
  const [occurrenceOnly, setOccurrenceOnly] = useState(false);
  const [saving, setSaving] = useState(false);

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

  const byDate = useMemo(() => {
    const map = new Map<string, Execution[]>();
    executions.forEach((execution) => {
      map.set(execution.date, [...(map.get(execution.date) ?? []), execution]);
    });
    return map;
  }, [executions]);

  const today = todayKey();
  const todayRows = byDate.get(today) ?? [];
  const todayDone = todayRows.filter((execution) => execution.status === 'done').length;
  const times = task?.valueConfig.executionPreciseTimeEnabled ? (task.valueConfig.executionTimes ?? []).filter(Boolean) : [];
  const expectedToday = Math.max(1, times.length || 1);
  const target = Math.max(1, task?.targetValue ?? 1);
  const doneDays = new Set(executions.filter((execution) => execution.status === 'done').map((execution) => execution.date)).size;
  const progress = task ? Math.min(100, Math.round((doneDays / target) * 100)) : 0;
  const missed = Math.max(0, Math.min(target, Math.round(((new Date(`${today}T12:00:00`).getTime() - new Date(`${task?.startDate ?? today}T12:00:00`).getTime()) / 86400000) + 1)) - doneDays);

  const currentStreak = (() => {
    let cursor = today;
    let count = 0;
    while (byDate.get(cursor)?.some((execution) => execution.status === 'done')) {
      count += 1;
      cursor = addDays(cursor, -1);
    }
    return count;
  })();

  const bestStreak = useMemo(() => {
    const doneDates = [...byDate.entries()]
      .filter(([, rows]) => rows.some((execution) => execution.status === 'done'))
      .map(([date]) => date)
      .sort();
    let best = 0;
    let current = 0;
    let previous: string | null = null;
    doneDates.forEach((date) => {
      current = previous && addDays(previous, 1) === date ? current + 1 : 1;
      best = Math.max(best, current);
      previous = date;
    });
    return best;
  }, [byDate]);

  const markDone = async () => {
    if (!task || saving) return;
    setSaving(true);
    try {
      const late = task.valueConfig.executionPreciseTimeEnabled && times.length > 0 && (timeOf(new Date().toISOString()) ?? '') > times[0];
      await saveExecution(task.id, {
        date: today,
        value: todayDone + 1,
        executionValue: todayDone + 1,
        status: 'done',
        trackingType: 'execution',
        source: 'tap',
        note: late ? 'Exécution tardive' : undefined,
      });
    } catch (error) {
      Alert.alert('Enregistrement impossible', error instanceof Error ? error.message : 'Réessayez.');
    } finally {
      setSaving(false);
    }
  };

  if (loading || !task) {
    return <View style={styles.root}><ActivityIndicator color={p.primary} style={{ marginTop: 80 }} /></View>;
  }

  const doneInfo = taskValueInfo(task, executions, `${doneDays} / ${target}`, 'Jours faits', 'Nombre de jours avec une exécution validée.', { formula: 'Jours distincts avec une exécution Fait.' });
  const progressInfo = taskValueInfo(task, executions, `${progress} %`, 'Progression', 'Part de l’objectif réalisée.', { formula: 'Jours faits ÷ objectif × 100.' });
  const streakInfo = taskValueInfo(task, executions, `${currentStreak} jours`, 'Série actuelle', 'Nombre de jours consécutifs validés jusqu’à aujourd’hui.', { formula: 'Comptage des jours consécutifs avec une exécution Fait.' });
  const bestInfo = taskValueInfo(task, executions, `${bestStreak} jours`, 'Meilleure série', 'Plus longue suite de jours consécutifs validés.', { formula: 'Plus longue suite de dates Fait.' });

  const cells = monthCells(month);
  const monthLabel = month.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });

  return (
    <View style={[styles.root, { paddingTop: Math.max(insets.top, 10) }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.back}><Ionicons name="chevron-back" size={22} color={p.text} /></Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.eyebrow}>FAIT OU NON FAIT</Text>
          <Text style={styles.headerTitle} numberOfLines={1}>{task.title}</Text>
        </View>
        <Pressable onPress={() => router.push({ pathname: '/TaskDetailParamScreen', params: { taskId: task.id, tab: 'settings' } } as never)} style={styles.edit}><Ionicons name="create-outline" size={19} color={p.text} /></Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <View style={[styles.heroCheck, todayDone > 0 && styles.heroCheckDone]}>
            <Ionicons name={todayDone > 0 ? 'checkmark' : 'ellipse-outline'} size={30} color={todayDone > 0 ? p.background : p.textMuted} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroTitle}>{todayDone > 0 ? 'Fait aujourd’hui' : 'À faire aujourd’hui'}</Text>
            <Text style={styles.heroText}>Objectif : {target} jours avant le {formatHumanDate(task.endDate)}</Text>
            {times.length ? <Text style={styles.heroHint}>Heures prévues : {times.join(' · ')}</Text> : <Text style={styles.heroHint}>Heure précise désactivée</Text>}
          </View>
        </View>

        <View style={styles.programCard}>
          <Text style={styles.sectionLabel}>PROGRAMME DU JOUR</Text>
          <View style={styles.programRow}>
            <View style={styles.programCell}>
              <Ionicons name="time-outline" size={16} color={p.primary} />
              <Text style={styles.programLabel}>Créneau</Text>
              <Text style={styles.programValue}>{times[0] ?? task.executionTime ?? '08:00'}</Text>
            </View>
            <View style={styles.programDivider} />
            <View style={styles.programCell}>
              <Ionicons name="checkmark-done-outline" size={16} color={p.primary} />
              <Text style={styles.programLabel}>Fait</Text>
              <Text style={styles.programValue}>{todayDone} / {expectedToday}</Text>
            </View>
            <View style={styles.programDivider} />
            <View style={styles.programCell}>
              <Ionicons name="calendar-outline" size={16} color={p.primary} />
              <Text style={styles.programLabel}>Journée</Text>
              <Text style={styles.programValue}>{formatHumanDate(today)}</Text>
            </View>
          </View>
        </View>

        <View style={styles.progressCard}>
          <View style={{ flex: 1 }}>
            <Text style={styles.sectionLabel}>PROGRESSION</Text>
            <InfoValue info={progressInfo}><Text style={styles.progressValue}>{progress} %</Text></InfoValue>
            <InfoValue info={doneInfo}><Text style={styles.progressSub}>{doneDays} / {target} jours</Text></InfoValue>
            <Text style={styles.encouragement}>{progress >= 70 ? 'Vous êtes sur la bonne voie.' : 'Chaque jour compte.'}</Text>
          </View>
          <View style={styles.ringWrap}>
            <Svg width={98} height={98}>
              <Circle cx={49} cy={49} r={40} stroke={p.surfaceSecondary} strokeWidth={8} fill="none" />
              <Circle cx={49} cy={49} r={40} stroke={p.primary} strokeWidth={8} fill="none" strokeDasharray={`${2 * Math.PI * 40} ${2 * Math.PI * 40}`} strokeDashoffset={(1 - progress / 100) * 2 * Math.PI * 40} strokeLinecap="round" rotation="-90" origin="49,49" />
            </Svg>
            <View style={styles.ringText}><Text style={styles.ringValue}>{doneDays}</Text><Text style={styles.ringSub}>jours</Text></View>
          </View>
        </View>

        <View style={styles.calendarCard}>
          <View style={styles.calendarHeader}>
            <Pressable onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><Ionicons name="chevron-back" size={17} color={p.textMuted} /></Pressable>
            <Text style={styles.calendarTitle}>{monthLabel.charAt(0).toUpperCase() + monthLabel.slice(1)}</Text>
            <Pressable onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><Ionicons name="chevron-forward" size={17} color={p.textMuted} /></Pressable>
          </View>
          <View style={styles.weekRow}>{WEEKDAYS.map((day) => <Text key={day} style={styles.weekDay}>{day}</Text>)}</View>
          <View style={styles.daysGrid}>
            {cells.map((key, index) => {
              if (!key) return <View key={`empty-${index}`} style={styles.dayCell} />;
              const rows = byDate.get(key) ?? [];
              const done = rows.some((execution) => execution.status === 'done');
              const late = rows.some((execution) => isLate(task, execution));
              const occurrence = isOccurrence(task, key);
              if (occurrenceOnly && !occurrence) return <View key={key} style={styles.dayCell} />;
              return (
                <View
                  key={key}
                  style={[
                    styles.dayCell,
                    !occurrence && styles.dayNonOccurrence,
                    done && styles.dayDone,
                    late && styles.dayLate,
                    !done && occurrence && key < today && styles.dayMissed,
                  ]}
                >
                  <Text style={[styles.dayText, done && styles.dayTextDone, !occurrence && styles.dayTextMuted]}>{Number(key.slice(-2))}</Text>
                  {done ? <Ionicons name={late ? 'alert' : 'checkmark'} size={9} color={late ? p.background : p.background} /> : null}
                </View>
              );
            })}
          </View>
          <View style={styles.legendRow}>
            <Legend color={p.primary} label="Fait" />
            <Legend color="#FFB05C" label="En retard" />
            <Legend color={p.border} label="Non occurrence" />
            <Pressable onPress={() => setOccurrenceOnly((current) => !current)} style={styles.filterToggle}>
              <Ionicons name={occurrenceOnly ? 'checkbox' : 'square-outline'} size={13} color={p.primary} />
              <Text style={styles.filterText}>Jours d’occurrence</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.streakRow}>
          <InfoValue style={styles.streakCard} info={bestInfo}>
            <View><Text style={styles.streakValue}>{bestStreak}</Text><Text style={styles.streakLabel}>Meilleure série</Text></View>
          </InfoValue>
          <InfoValue style={styles.streakCard} info={streakInfo}>
            <View><Text style={styles.streakValue}>{currentStreak}</Text><Text style={styles.streakLabel}>Série actuelle</Text></View>
          </InfoValue>
          <View style={styles.streakCard}><Text style={styles.streakValue}>{target}</Text><Text style={styles.streakLabel}>Objectif</Text></View>
        </View>

        <View style={styles.recentCard}>
          <Text style={styles.sectionLabel}>ACTIVITÉS RÉCENTES</Text>
          {executions.slice().sort((left, right) => right.date.localeCompare(left.date)).slice(0, 4).map((execution) => (
            <View key={execution.id} style={styles.recentRow}>
              <Ionicons name={execution.status === 'done' ? 'checkmark-circle' : 'close-circle'} size={17} color={execution.status === 'done' ? p.primary : p.danger} />
              <View style={{ flex: 1 }}><Text style={styles.recentDate}>{formatHumanDate(execution.date)}</Text><Text style={styles.recentMeta}>{execution.note || (isLate(task, execution) ? 'En retard' : 'Exécution')}</Text></View>
              <Text style={[styles.recentStatus, { color: execution.status === 'done' ? p.primary : p.danger }]}>{execution.status === 'done' ? 'Fait' : 'Non fait'}</Text>
            </View>
          ))}
          {!executions.length ? <Text style={styles.empty}>Aucune activité.</Text> : null}
        </View>

        <Pressable onPress={() => void markDone()} disabled={saving} style={styles.primary}>
          {saving ? <ActivityIndicator color={p.background} /> : <><Ionicons name="checkmark" size={17} color={p.background} /><Text style={styles.primaryText}>Marquer fait aujourd’hui</Text></>}
        </Pressable>
      </ScrollView>
    </View>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return <View style={styles.legend}><View style={[styles.legendDot, { backgroundColor: color }]} /><Text style={styles.legendText}>{label}</Text></View>;
}

const styles = StyleSheet.create({
  root: { backgroundColor: p.background, flex: 1 },
  header: { alignItems: 'center', flexDirection: 'row', gap: 6, paddingHorizontal: 12, paddingBottom: 8 },
  back: { alignItems: 'center', height: 38, justifyContent: 'center', width: 38 },
  edit: { alignItems: 'center', height: 38, justifyContent: 'center', width: 38 },
  eyebrow: { color: p.primary, fontSize: 7.5, fontWeight: '900', letterSpacing: 1 },
  headerTitle: { color: p.text, fontSize: 19, fontWeight: '900', marginTop: 1 },
  content: { gap: 9, padding: 16, paddingBottom: 30 },
  hero: { alignItems: 'center', backgroundColor: p.surface, borderColor: p.border, borderRadius: 14, borderWidth: 1, flexDirection: 'row', gap: 10, padding: 12 },
  heroCheck: { alignItems: 'center', backgroundColor: p.surfaceSecondary, borderRadius: 99, height: 52, justifyContent: 'center', width: 52 },
  heroCheckDone: { backgroundColor: p.primary },
  heroTitle: { color: p.text, fontSize: 16, fontWeight: '900' },
  heroText: { color: p.textSecondary, fontSize: 8.5, marginTop: 2 },
  heroHint: { color: p.textMuted, fontSize: 8, marginTop: 3 },
  programCard: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 12, borderWidth: 1, padding: 10 },
  sectionLabel: { color: p.primary, fontSize: 7.5, fontWeight: '900', letterSpacing: 0.8, marginBottom: 5 },
  programRow: { alignItems: 'center', flexDirection: 'row' },
  programCell: { alignItems: 'center', flex: 1, gap: 2 },
  programDivider: { backgroundColor: p.border, height: 30, width: 1 },
  programLabel: { color: p.textMuted, fontSize: 7.5 },
  programValue: { color: p.text, fontSize: 10, fontWeight: '900' },
  progressCard: { alignItems: 'center', backgroundColor: p.surface, borderColor: p.border, borderRadius: 12, borderWidth: 1, flexDirection: 'row', padding: 12 },
  progressValue: { color: p.text, fontSize: 28, fontWeight: '900' },
  progressSub: { color: p.primary, fontSize: 9, fontWeight: '800', marginTop: 2 },
  encouragement: { color: p.textMuted, fontSize: 8, marginTop: 6 },
  ringWrap: { alignItems: 'center', height: 98, justifyContent: 'center', width: 98 },
  ringText: { alignItems: 'center', position: 'absolute' },
  ringValue: { color: p.text, fontSize: 20, fontWeight: '900' },
  ringSub: { color: p.textMuted, fontSize: 7 },
  calendarCard: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 12, borderWidth: 1, padding: 9 },
  calendarHeader: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4, paddingVertical: 4 },
  calendarTitle: { color: p.text, fontSize: 11, fontWeight: '900' },
  weekRow: { flexDirection: 'row', marginTop: 3 },
  weekDay: { color: p.textMuted, flex: 1, fontSize: 7, textAlign: 'center' },
  daysGrid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 3 },
  dayCell: { alignItems: 'center', aspectRatio: 1, borderRadius: 99, justifyContent: 'center', marginVertical: 2, width: '14.28%' },
  dayNonOccurrence: { opacity: 0.35 },
  dayDone: { backgroundColor: p.primary },
  dayLate: { backgroundColor: '#FFB05C' },
  dayMissed: { borderColor: p.border, borderWidth: 1 },
  dayText: { color: p.text, fontSize: 8 },
  dayTextDone: { color: p.background, fontWeight: '900' },
  dayTextMuted: { color: p.textMuted },
  legendRow: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 5 },
  legend: { alignItems: 'center', flexDirection: 'row', gap: 3 },
  legendDot: { borderRadius: 99, height: 6, width: 6 },
  legendText: { color: p.textMuted, fontSize: 7 },
  filterToggle: { alignItems: 'center', flexDirection: 'row', gap: 3, marginLeft: 'auto' },
  filterText: { color: p.textMuted, fontSize: 7 },
  streakRow: { flexDirection: 'row', gap: 6 },
  streakCard: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 10, borderWidth: 1, flex: 1, padding: 9 },
  streakValue: { color: p.text, fontSize: 18, fontWeight: '900' },
  streakLabel: { color: p.textMuted, fontSize: 7, marginTop: 1 },
  recentCard: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 10, borderWidth: 1, padding: 10 },
  recentRow: { alignItems: 'center', borderTopColor: p.borderLight, borderTopWidth: 1, flexDirection: 'row', gap: 7, paddingVertical: 7 },
  recentDate: { color: p.text, fontSize: 8.5, fontWeight: '700' },
  recentMeta: { color: p.textMuted, fontSize: 7.5, marginTop: 1 },
  recentStatus: { fontSize: 8, fontWeight: '800' },
  empty: { color: p.textMuted, fontSize: 8.5 },
  primary: { alignItems: 'center', backgroundColor: p.primary, borderRadius: 9, flexDirection: 'row', gap: 5, height: 44, justifyContent: 'center' },
  primaryText: { color: p.background, fontSize: 9.5, fontWeight: '900' },
});
