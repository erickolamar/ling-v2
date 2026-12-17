import { FocusButton, FocusDetails, FocusGrid } from '@/components/FocusLayout';
import { DateInput } from '@/components/kit/DateTimeInput';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { subscribeCombinationRelationsV2 } from '@/services/combinationsV2Service';
import { classifyConsolidatedDate, consolidateRelations, consolidateSources } from '@/utils/collectiveReport';
import { programDateIsValid, type CombinationRelationV2 } from '@/utils/reformV2';
import { subscribeCombinationById } from '@/services/combinationsService';
import { subscribeAllExecutions, subscribeTasks } from '@/services/tasksService';
import { activePalette } from '@/utils/activePalette';
import { formatHumanDate } from '@/utils/date';
import {
  getExecutionEffectiveValue,
  getTrackingTypeLabel,
  type Combination,
  type Execution,
  type Task,
} from '@/utils/types';
import { PeriodTabs } from '@/components/kit/PeriodTabs';

import { cardLook } from '@/components/kit/elevation';
function unitForTask(task: Task) {
  if (task.trackingType === 'chronometer' || task.trackingType === 'chronocompta') return 'minutes';
  if (task.trackingType === 'pointage') return 'points';
  if (task.trackingType === 'list_calculated' || task.trackingType === 'pointage_calculation') return task.valueConfig.listeDevise || 'FCFA';
  if (task.trackingType === 'counting_list') return 'éléments';
  return task.valueConfig.valueUnit || 'unités';
}

function effectiveValue(execution: Execution) {
  if (execution.trackingType === 'chronometer') return Math.round((execution.durationSeconds ?? execution.value * 60) / 60);
  return getExecutionEffectiveValue(execution);
}

function number(value: number) {
  return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(value);
}

export default function CombinationReportsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { combinationId } = useLocalSearchParams<{ combinationId?: string }>();
  const [combination, setCombination] = useState<Combination | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [loading, setLoading] = useState(true);
  const [relations, setRelations] = useState<CombinationRelationV2[]>([]);
  const [groupBy, setGroupBy] = useState<'day' | 'week' | 'month' | 'quarter' | 'year'>('month');
  const [from, setFrom] = useState('');
  const [through, setThrough] = useState('');
  const [filter, setFilter] = useState<[string,string]>();
  const [filterMessage, setFilterMessage] = useState('');

  useEffect(() => {
    if (!combinationId) {
      setLoading(false);
      return undefined;
    }
    const stopCombination = subscribeCombinationById(combinationId, (row) => {
      setCombination(row);
      setLoading(false);
    });
    const stopTasks = subscribeTasks(setTasks, undefined, false, true);
    const stopRelations = subscribeCombinationRelationsV2(combinationId, setRelations);
    const stopExecutions = subscribeAllExecutions(setExecutions);
    return () => {
      stopCombination();
      stopTasks();
      stopRelations();
      stopExecutions();
    };
  }, [combinationId]);

  const members = useMemo(
    () =>
      combination
        ? combination.memberIds
            .map((id) => tasks.find((task) => task.id === id))
            .filter((task): task is Task => Boolean(task))
        : [],
    [combination, tasks],
  );
  const memberIds = useMemo(() => new Set(members.map((task) => task.id)), [members]);
  const rows = useMemo(
    () =>
      executions
        .filter((execution) => memberIds.has(execution.taskId) && (!filter || (filter[0] <= execution.date && execution.date <= filter[1])))
        .sort((left, right) =>
          `${right.date}${right.createdAt ?? ''}`.localeCompare(
            `${left.date}${left.createdAt ?? ''}`,
          ),
        ),
    [executions, memberIds, filter],
  );

  const legacyExecutions = useMemo(
    () => combination?.taskId
      ? executions.filter((execution) => execution.taskId === combination.taskId)
      : [],
    [combination?.taskId, executions],
  );
  const units = new Set(members.map(unitForTask));
  const homogeneous = units.size === 1;
  const unitLabel = homogeneous ? [...units][0] : 'unités séparées';
  const memberTotals = members.map((task) => ({
    task,
    total: rows.filter((row) => row.taskId === task.id).reduce((sum, row) => sum + effectiveValue(row), 0),
    unit: unitForTask(task),
  }));
  const legacyTotal = legacyExecutions.reduce((sum, row) => sum + effectiveValue(row), 0);
  const months = [...new Set(rows.map((row) => classifyConsolidatedDate(row.date, groupBy)))].sort().reverse();
  const [matrixPeriod, setMatrixPeriod] = useState<string>();
  const scopedRows = matrixPeriod && matrixPeriod !== 'Cumul' ? rows.filter((row) => classifyConsolidatedDate(row.date, groupBy) === matrixPeriod) : rows;
  const cells = consolidateSources(members, scopedRows);
  const summaries = consolidateRelations(cells, relations);
  const shownLegacy = legacyExecutions.filter((row) => (!filter || (filter[0] <= row.date && row.date <= filter[1])) &&
    (!matrixPeriod || matrixPeriod === 'Cumul' || classifyConsolidatedDate(row.date, groupBy) === matrixPeriod));
  const totalAllowed = cells.length > 0 && cells.every((cell) => cell.additive && cell.unit === cells[0].unit) &&
    (combination?.relationMode === 'contribution' || relations.some((relation) => relation.type === 'contribution'));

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
          <Text style={styles.headerTitle}>Rapports consolidés</Text>
          <Text style={styles.headerMeta}>{combination?.name ?? 'Combinaison'}</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.hero}>
          <Text style={styles.eyebrow}>VUE TRANSVERSALE</Text>
          <Text style={styles.heroValue}>{rows.length}</Text>
          <Text style={styles.heroLabel}>
            rapport{rows.length > 1 ? 's' : ''} · {members.length} Ling
          </Text>
          <Text style={styles.heroHint}>
            Une seule liste, chaque rapport reste rattaché à sa Ling source.
          </Text>
        </View>

        {members.length ? (
          <View style={styles.matrixCard}>
            <View style={styles.matrixHeaderRow}>
              <Text style={styles.matrixTitle}>CONSOLIDATION PAR VALEUR</Text>
              <Text style={styles.matrixUnit}>{unitLabel}</Text>
            </View>
            <PeriodTabs value={groupBy} onChange={(id) => {setGroupBy(id); setMatrixPeriod(undefined);}}
              items={[{id:'day',label:'Jour'},{id:'week',label:'Semaine'},{id:'month',label:'Mois'},{id:'quarter',label:'Trimestre'},{id:'year',label:'Année'}]} />
            <View style={styles.filters}><DateInput accessibilityLabel="Du" style={styles.dateInput} placeholder="Du" value={from} onChangeText={setFrom} />
            <DateInput accessibilityLabel="Au" style={styles.dateInput} placeholder="Au" value={through} onChangeText={setThrough} /></View>
            <FocusButton label="Appliquer la période" onPress={() => {
              if (!programDateIsValid(from) || !programDateIsValid(through) || from > through) {setFilterMessage('Indiquez les deux dates dans l’ordre.'); return;}
              setFilter([from,through]); setFilterMessage('');
            }} />
            {filter ? <FocusButton label="Retirer le filtre" onPress={() => {setFilter(undefined); setFilterMessage('');}} /> : null}
            {filterMessage ? <Text style={styles.emptyText}>{filterMessage}</Text> : null}
            <FocusGrid
              items={['Cumul', ...months]}
              itemKey={(period) => period}
              label="Pages des périodes du rapport"
              renderItem={(period) => <Pressable accessibilityRole="button" style={styles.periodTile} onPress={() => setMatrixPeriod(period)}>
                <Text style={styles.periodTitle}>{period}</Text>
                <Text style={styles.periodValue}>Voir les valeurs</Text>
              </Pressable>}
            />
            <Text style={styles.matrixHint}>
              {totalAllowed ? 'Total des contributions compatibles.' : 'Valeurs par Ling et indicateurs configurés.'}
              {legacyExecutions.length ? ' Les anciennes valeurs de la Ling mère sont conservées dans « Non détaillé ».' : ''}
            </Text>
          </View>
        ) : null}

        {rows.length === 0 ? (
          <View style={styles.empty}>
            <Ionicons name="document-text-outline" size={28} color={activePalette.primary} />
            <Text style={styles.emptyTitle}>Aucun rapport</Text>
            <Text style={styles.emptyText}>Les rapports des Ling membres apparaîtront ici.</Text>
          </View>
        ) : (
          rows.map((execution) => {
            const task = members.find((item) => item.id === execution.taskId);
            return (
              <Pressable
                key={execution.id}
                onPress={() =>
                  router.push({
                    pathname: '/reportDetail',
                    params: { taskId: execution.taskId, executionId: execution.id },
                  })
                }
                style={styles.row}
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
                  <Text style={styles.rowTitle} numberOfLines={1}>
                    {task?.title ?? 'Ling'}
                  </Text>
                  <Text style={styles.rowMeta}>
                    {formatHumanDate(execution.date)} · {getTrackingTypeLabel(execution.trackingType)}
                    {execution.note?.trim() ? ` · ${execution.note.trim()}` : ''}
                  </Text>
                </View>
                <Text style={styles.value}>
                  {['chronometer', 'chronocompta'].includes(execution.trackingType)
                    ? `${Math.round((execution.durationSeconds ?? 0) / 60)} min`
                    : Math.round(getExecutionEffectiveValue(execution) * 100) / 100}
                </Text>
                <Ionicons name="chevron-forward" size={14} color={activePalette.textMuted} />
              </Pressable>
            );
          })
        )}
      </ScrollView>
      <FocusDetails visible={!!matrixPeriod} title={matrixPeriod || 'Valeurs'} onClose={() => setMatrixPeriod(undefined)}>
        <FocusGrid
          items={[
            ...cells.map((cell) => ({ id: cell.taskId, title: cell.title, value: cell.value, unit: cell.unit })),
            ...summaries,
            ...(shownLegacy.length ? [{ id: 'legacy', title: 'Non détaillé', value: shownLegacy.reduce((sum, row) => sum + effectiveValue(row), 0), unit: '' }] : []),
            ...(totalAllowed ? [{ id: 'total', title: 'Total des contributions', value: cells.reduce((sum, row) => sum + (row.value ?? 0), 0), unit: cells[0].unit }] : []),
          ]}
          itemKey={(item) => item.id}
          label="Pages des valeurs consolidées"
          renderItem={(item) => <View style={styles.periodTile}>
            <Text style={styles.periodTitle}>{item.title}</Text>
            <Text style={styles.periodValue}>{item.value == null ? '—' : number(item.value) + (item.unit ? ' ' + item.unit : '')}</Text>
          </View>}
        />
      </FocusDetails>
    </View>
  );
}

const styles = StyleSheet.create({
  filters: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginVertical: 5 },
  dateInput: { flex: 1, minWidth: 110, height: 44, fontSize: 16, paddingHorizontal: 8, color: activePalette.text, backgroundColor: activePalette.surfaceSecondary },
  matrixCard: { backgroundColor: activePalette.surface, borderColor: activePalette.border, borderRadius: 12, borderWidth: 1, marginBottom: 10, padding: 9, ...cardLook(1) },
  matrixHeaderRow: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  matrixTitle: { color: activePalette.primary, fontSize: 12, fontWeight: '900', letterSpacing: 0.7 },
  matrixUnit: { color: activePalette.textMuted, fontSize: 12 },
  matrixScroll: { paddingTop: 5 },
  periodTile: { flex: 1, minWidth: 0, minHeight: 60, gap: 4, borderRadius: 11, padding: 10, backgroundColor: activePalette.surfaceSecondary },
  periodTitle: { color: activePalette.text, fontSize: 15, fontWeight: '700' },
  periodValue: { color: activePalette.textSecondary, fontSize: 14 },
  matrixRow: { flexDirection: 'row' },
  matrixCell: { color: activePalette.textSecondary, fontSize: 12, minWidth: 70, paddingHorizontal: 4, paddingVertical: 5, textAlign: 'right' },
  matrixLabelCell: { color: activePalette.textMuted, fontWeight: '700', minWidth: 62, textAlign: 'left' },
  matrixHeadCell: { color: activePalette.text, fontSize: 12, fontWeight: '800', maxWidth: 90 },
  matrixTotalCell: { color: activePalette.primary, fontWeight: '900' },
  matrixGrandCell: { color: activePalette.primary, fontSize: 12, fontWeight: '900' },
  matrixHint: { color: activePalette.textMuted, fontSize: 12, lineHeight: 16, marginTop: 4 },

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
  },
  dateBox: { alignItems: 'center', width: 34 },
  dateDay: { color: activePalette.text, fontSize: 17, fontWeight: '800' },
  dateMonth: { color: activePalette.textMuted, fontSize: 12, textTransform: 'uppercase' },
  rowTitle: { color: activePalette.text, fontSize: 12, fontWeight: '700' },
  rowMeta: { color: activePalette.textMuted, fontSize: 12, marginTop: 2 },
  value: { color: activePalette.primary, fontSize: 12, fontWeight: '800' },
});
