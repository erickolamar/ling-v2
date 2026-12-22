import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  subscribeExecutionsForTask,
  subscribeTaskById,
} from '@/services/tasksService';
import { subscribeTaskChangeLog, type TaskChange } from '@/services/taskChangeLogService';
import { activePalette } from '@/utils/activePalette';
import { addDays, formatHumanDate, todayKey } from '@/utils/date';
import { fmtMin, fmtSignedMin } from '@/utils/chronoStats';
import { useDaySettings } from '@/components/day/useDaySettings';
import { ValueBox } from '@/components/standard/ValueBox';
import { reportVerdict } from '@/utils/appreciation';
import { realisationDays } from '@/utils/realisations';
import { cardLook } from '@/components/kit/elevation';
import {
  getExecutionEffectiveValue,
  getTrackingTypeLabel,
  type Execution,
  type Task,
} from '@/utils/types';

function valueLabel(execution: Execution, listTotal = 0) {
  if (execution.trackingType === 'chronometer' || execution.trackingType === 'chronocompta') {
    return fmtMin((execution.durationSeconds ?? 0) / 60);
  }
  if (execution.trackingType === 'execution') {
    return execution.status === 'done' ? 'Fait' : 'Non fait';
  }
  if (execution.trackingType === 'rechute') {
    if (execution.relapseEvent === 'relapse') return 'Rechute';
    if (execution.relapseEvent === 'near_miss') return 'Failli';
    return 'Continue';
  }
  if (execution.trackingType === 'pointage') {
    const total = execution.pointedTotal || listTotal;
    if (total) return `${Math.min(total, execution.pointedCount ?? execution.pointageCheckedItems?.length ?? 0)}/${total}`;
  }
  return `${Math.round(getExecutionEffectiveValue(execution) * 100) / 100}`;
}

/** L'appréciation du jour de ce rapport, à droite : « 1/2 · Incomplet ». */
function DayValue({ task, rows, row }: { task: Task; rows: Execution[]; row: Execution }) {
  const settings = useDaySettings();
  const verdict = useMemo(() => reportVerdict(task, row, rows, realisationDays(task, rows, [row.date], settings, new Date())[0]), [task, rows, row, settings]);
  return verdict ? <ValueBox value={verdict.value} label={verdict.label} tone={verdict.tone} /> : null;
}

export default function LingReportsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { taskId, period } = useLocalSearchParams<{ taskId?: string; period?: string }>();
  const [task, setTask] = useState<Task | null>(null);
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [loading, setLoading] = useState(true);
  const [changes, setChanges] = useState<TaskChange[]>([]);
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');

  useEffect(() => {
    if (!taskId) {
      setLoading(false);
      return undefined;
    }
    const stopTask = subscribeTaskById(taskId, (next) => {
      setTask(next ?? null);
      setLoading(false);
    });
    const stopExecutions = subscribeExecutionsForTask(taskId, setExecutions);
    const stopChanges = subscribeTaskChangeLog(taskId, setChanges);
    return () => {
      stopTask();
      stopExecutions();
      stopChanges();
    };
  }, [taskId]);

  // Rapport du jour / de la semaine / du mois : seulement la période en cours.
  const bounds = useMemo(() => {
    const today = todayKey();
    if (period === 'day') return { from: today, to: today, label: 'Aujourd’hui' };
    if (period === 'week') {
      const dow = (new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7;
      const from = addDays(today, -dow);
      return { from, to: addDays(from, 6), label: 'Semaine en cours' };
    }
    if (period === 'month') return { from: `${today.slice(0, 7)}-01`, to: `${today.slice(0, 7)}-31`, label: 'Mois en cours' };
    return null;
  }, [period]);
  const rows = useMemo(
    () =>
      executions
        .filter((e) => !bounds || (e.date >= bounds.from && e.date <= bounds.to))
        .slice()
        .sort((left, right) =>
          `${right.date}${right.createdAt ?? ''}`.localeCompare(
            `${left.date}${left.createdAt ?? ''}`,
          ),
        ),
    [executions],
  );

  const isChrono = task?.trackingType === 'chronometer';
  const chronoObjective = isChrono ? Math.max(0, (task?.targetValue ?? 0) / 60) : 0;
  const chronoDay = useMemo(() => {
    const map = new Map<string, { min: number; count: number }>();
    if (!isChrono) return map;
    executions.filter((e) => e.trackingType === 'chronometer' && e.status !== 'pending').forEach((e) => {
      const cur = map.get(e.date) ?? { min: 0, count: 0 };
      map.set(e.date, { min: cur.min + (e.durationSeconds ?? e.value ?? 0) / 60, count: cur.count + 1 });
    });
    return map;
  }, [executions, isChrono]);
  const reachedDays = useMemo(() => (chronoObjective > 0 ? Array.from(chronoDay.values()).filter((d) => d.min >= chronoObjective).length : 0), [chronoDay, chronoObjective]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={activePalette.primary} />
      </View>
    );
  }

  return (
    <View style={[styles.root, { paddingTop: Math.max(insets.top, 8) }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.headerButton}>
          <Ionicons name="chevron-back" size={22} color={activePalette.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Rapports</Text>
          <Text style={styles.headerMeta}>{task?.title ?? 'Ling'}{bounds ? ` · ${bounds.label}` : ''}</Text>
        </View>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        nestedScrollEnabled
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.hero}>
          <Text style={styles.eyebrow}>JOURNAL DES RAPPORTS</Text>
          <Text style={styles.heroValue}>{rows.length}</Text>
          <Text style={styles.heroLabel}>
            rapport{rows.length > 1 ? 's' : ''} d’exécution
            {task?.trackingType === 'pointage' && task.valueConfig.pointageFollowMode === 'occurrence' && rows.length > 0 ? <Text style={{ color: activePalette.success, fontWeight: '800' }}>{` · ${rows.filter((e) => e.pointedTotal && (e.pointedCount ?? 0) >= e.pointedTotal).length} complet${rows.filter((e) => e.pointedTotal && (e.pointedCount ?? 0) >= e.pointedTotal).length > 1 ? 's' : ''}`}</Text> : null}
            {isChrono && chronoObjective > 0 ? <Text style={{ color: activePalette.success, fontWeight: '800' }}>{` · ${reachedDays} objectif${reachedDays > 1 ? 's' : ''} atteint${reachedDays > 1 ? 's' : ''}`}</Text> : null}
          </Text>
          <Text style={styles.heroHint}>
            Chaque ligne ouvre le rapport exact de l’exécution.
          </Text>
        </View>

        {task?.trackingType === 'list_calculated' ? (
          <View style={styles.detailShortcutRow}>
            <Pressable
              onPress={() => router.push({ pathname: '/LingDashboardScreen', params: { taskId: task.id, page: 'history' } } as never)}
              style={styles.detailShortcut}
            >
              <Ionicons name="list-outline" size={16} color={activePalette.primary} />
              <Text style={styles.detailShortcutText}>Détail de toutes les lignes</Text>
              <Ionicons name="chevron-forward" size={14} color={activePalette.primary} />
            </Pressable>
            <Pressable
              onPress={() => rows[0] ? router.push({ pathname: '/reportDetail', params: { taskId: task.id, executionId: rows[0].id } } as never) : undefined}
              style={styles.quoteShortcut}
            >
              <Ionicons name="document-text-outline" size={15} color={activePalette.primary} />
              <Text style={styles.detailShortcutText}>Devis · partager</Text>
            </Pressable>
            <View style={styles.viewToggle}>
              <Pressable onPress={() => setViewMode('table')} style={[styles.viewToggleButton, viewMode === 'table' && styles.viewToggleActive]}>
                <Text style={[styles.viewToggleText, viewMode === 'table' && styles.viewToggleTextActive]}>Tableau</Text>
              </Pressable>
              <Pressable onPress={() => setViewMode('cards')} style={[styles.viewToggleButton, viewMode === 'cards' && styles.viewToggleActive]}>
                <Text style={[styles.viewToggleText, viewMode === 'cards' && styles.viewToggleTextActive]}>Cartes</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {rows.length === 0 ? (
          <View style={styles.empty}>
            <Ionicons name="document-text-outline" size={28} color={activePalette.primary} />
            <Text style={styles.emptyTitle}>Aucun rapport</Text>
            <Text style={styles.emptyText}>Les prochaines exécutions apparaîtront ici.</Text>
          </View>
        ) : (
          rows.map((execution) => (
            <Pressable
              key={execution.id}
              onPress={() =>
                router.push({
                  pathname: '/reportDetail',
                  params: { taskId: execution.taskId, executionId: execution.id },
                })
              }
              style={[styles.row, viewMode === 'cards' && styles.rowCard]}
            >
              <View style={styles.dateBox}>
                <Text style={styles.dateDay}>
                  {new Date(`${execution.date}T12:00:00`).getDate()}
                </Text>
                <Text style={styles.dateMonth}>
                  {new Date(`${execution.date}T12:00:00`).toLocaleDateString('fr-FR', {
                    month: 'short',
                  })}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>{formatHumanDate(execution.date)}</Text>
                <Text style={styles.rowMeta}>
                  {execution.status === 'done'
                    ? (isChrono ? `${chronoDay.get(execution.date)?.count ?? 1} session${(chronoDay.get(execution.date)?.count ?? 1) > 1 ? 's' : ''}` : execution.reportStatus === 'sent' ? 'Envoyé' : execution.reportStatus === 'saved' ? 'Enregistré' : 'À enregistrer')
                    : execution.status === 'not_done'
                      ? 'Non fait'
                      : 'En cours'}
                  {execution.note?.trim() ? ` · ${execution.note.trim()}` : ''}
                </Text>
                {Object.entries(execution.extraReportValues ?? {}).map(([fieldId, value]) => {
                  const field = (task?.reporting.extraFields ?? []).find((item) => item.id === fieldId);
                  if (!field || !String(value).trim()) return null;
                  return (
                    <Text key={fieldId} style={styles.extraAnswer}>
                      {field.title} : {value}
                    </Text>
                  );
                })}
              </View>
              {task && task.trackingType !== 'list_calculated' ? <DayValue task={task} rows={executions} row={execution} /> : (
              <View style={styles.valueBox}>
                <Text style={styles.value}>{valueLabel(execution, (task?.valueConfig.pointageItems ?? []).filter((l) => !l.startsWith('§ ')).length)}</Text>
                {isChrono && chronoObjective > 0 ? (() => {
                  const day = chronoDay.get(execution.date)?.min ?? 0;
                  return day >= chronoObjective
                    ? <Text style={[styles.valueUnit, { color: activePalette.success, fontWeight: '800' }]}>Atteint</Text>
                    : <Text style={[styles.valueUnit, { color: activePalette.warning, fontWeight: '800' }]}>{fmtSignedMin(day - chronoObjective)}</Text>;
                })() : (
                  <Text style={styles.valueUnit}>
                    {task?.trackingType === 'pointage' ? 'cochés' : task ? getTrackingTypeLabel(task.trackingType) : ''}
                  </Text>
                )}
              </View>
              )}
              <Ionicons name="chevron-forward" size={15} color={activePalette.textMuted} />
            </Pressable>
          ))
        )}

        <Text style={styles.journalTitle}>Journal des modifications</Text>
        {changes.length === 0 ? (
          <Text style={styles.journalEmpty}>Aucune modification enregistrée.</Text>
        ) : (
          changes.slice(0, 8).map((change) => (
            <View key={change.id} style={styles.journalRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.journalField}>{change.field}</Text>
                <Text style={styles.journalDelta} numberOfLines={1}>
                  {change.before || '—'} → {change.after || '—'}
                </Text>
              </View>
              <Text style={styles.journalDate}>
                {change.changedAt
                  ? new Date(change.changedAt).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })
                  : ''}
              </Text>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: activePalette.background, flex: 1 },
  center: { alignItems: 'center', backgroundColor: activePalette.background, flex: 1, justifyContent: 'center' },
  header: { alignItems: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 10 },
  headerButton: { alignItems: 'center', height: 42, justifyContent: 'center', width: 42 },
  headerTitle: { color: activePalette.text, fontSize: 18, fontWeight: '800' },
  headerMeta: { color: activePalette.textSecondary, fontSize: 12, marginTop: 1 },
  content: { gap: 8, paddingHorizontal: 16, paddingTop: 6 },
  hero: {
    backgroundColor: activePalette.primaryContainer,
    borderColor: activePalette.border,
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
  },
  eyebrow: { color: activePalette.primary, fontSize: 12, fontWeight: '800', letterSpacing: 1.6 },
  heroValue: { color: activePalette.text, fontSize: 38, fontWeight: '900', marginTop: 2 },
  heroLabel: { color: activePalette.textSecondary, fontSize: 12 },
  heroHint: { color: activePalette.textMuted, fontSize: 12, marginTop: 6 },
  empty: {
    alignItems: 'center',
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 14,
    borderWidth: 1,
    gap: 6,
    padding: 24,
  },
  emptyTitle: { color: activePalette.text, fontSize: 16, fontWeight: '800' },
  emptyText: { color: activePalette.textSecondary, fontSize: 12, textAlign: 'center' },
  journalTitle: { color: activePalette.text, fontSize: 16, fontWeight: "800", marginTop: 12 },
  journalEmpty: { color: activePalette.textMuted, fontSize: 12 },
  journalRow: { alignItems: "center", backgroundColor: activePalette.surface, borderColor: activePalette.border, borderRadius: 10, borderWidth: 1, flexDirection: "row", gap: 8, minHeight: 44, paddingHorizontal: 9, paddingVertical: 6 },
  journalField: { color: activePalette.textSecondary, fontSize: 12, textTransform: "capitalize" },
  journalDelta: { color: activePalette.text, fontSize: 12, marginTop: 1 },
  journalDate: { color: activePalette.textMuted, fontSize: 12 },
  quoteShortcut: { alignItems: 'center', alignSelf: 'flex-start', borderColor: activePalette.border, borderRadius: 9, borderWidth: 1, flexDirection: 'row', gap: 5, minHeight: 36, paddingHorizontal: 9 },
  detailShortcutRow: { gap: 6 },
  detailShortcut: { alignItems: 'center', backgroundColor: activePalette.surface, borderColor: activePalette.primary, borderRadius: 10, borderWidth: 1, flexDirection: 'row', gap: 6, minHeight: 42, paddingHorizontal: 10 },
  detailShortcutText: { color: activePalette.primary, flex: 1, fontSize: 12, fontWeight: '800' },
  viewToggle: { alignSelf: 'flex-start', backgroundColor: activePalette.surfaceSecondary, borderRadius: 99, flexDirection: 'row', padding: 3 },
  viewToggleButton: { borderRadius: 99, paddingHorizontal: 10, paddingVertical: 5 },
  viewToggleActive: { backgroundColor: activePalette.surface },
  viewToggleText: { color: activePalette.textMuted, fontSize: 12, fontWeight: '700' },
  viewToggleTextActive: { color: activePalette.text, fontWeight: '900' },
  rowCard: { borderColor: activePalette.primary, borderRadius: 14, minHeight: 74 },
  row: {
    alignItems: 'center',
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 13,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 9,
    minHeight: 60,
    paddingHorizontal: 10,
    paddingVertical: 7,
    ...cardLook(1),
  },
  dateBox: { alignItems: 'center', width: 34 },
  dateDay: { color: activePalette.text, fontSize: 17, fontWeight: '800' },
  dateMonth: { color: activePalette.textMuted, fontSize: 12, textTransform: 'uppercase' },
  rowTitle: { color: activePalette.text, fontSize: 12, fontWeight: '700' },
  extraAnswer: { color: activePalette.primary, fontSize: 12, marginTop: 2 },
  rowMeta: { color: activePalette.textMuted, fontSize: 12, marginTop: 2 },
  valueBox: { alignItems: 'flex-end' },
  value: { color: activePalette.primary, fontSize: 12, fontWeight: '800' },
  valueUnit: { color: activePalette.textMuted, fontSize: 12 },
});
