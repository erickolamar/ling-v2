import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { activePalette } from '@/utils/activePalette';
import {
  getExecutionEffectiveValue,
  type Execution,
  type Task,
} from '@/utils/types';

function money(value: number) {
  return Math.round(value).toLocaleString('fr-FR');
}

function compact(value: number) {
  if (Math.abs(value) >= 1_000_000) return `${Math.round(value / 100_000) / 10}M`;
  if (Math.abs(value) >= 1_000) return `${Math.round(value / 100) / 10}k`;
  return money(value);
}

export function ListCalculatedDashboard({
  task,
  executions,
  totalValue,
  plannedOccurrences,
}: {
  task: Task;
  executions: Execution[];
  totalValue: number;
  plannedOccurrences: number;
}) {
  const data = useMemo(() => {
    const budget = Math.max(0, task.targetValue ?? 0);
    const done = executions.filter((item) => item.status === 'done');
    const started = executions.filter((item) => item.status === 'pending');
    const doneValue = done.reduce(
      (sum, item) => sum + getExecutionEffectiveValue(item),
      0,
    );
    const startedValue = started.reduce(
      (sum, item) => sum + getExecutionEffectiveValue(item),
      0,
    );
    const waitingValue = Math.max(0, budget - doneValue - startedValue);
    const lines = executions.flatMap((item) => item.cashierItems ?? []);
    const planned = Math.max(
      lines.length,
      (task.valueConfig.listItems ?? []).length,
      executions.length,
      done.length + started.length,
    );
    const waiting = Math.max(0, planned - done.length - started.length);
    const positive = lines
      .filter((line) => line.total >= 0)
      .reduce((sum, line) => sum + line.total, 0);
    const negative = Math.abs(
      lines
        .filter((line) => line.total < 0)
        .reduce((sum, line) => sum + line.total, 0),
    );
    const total = budget;
    const percent = total > 0 ? Math.min(100, Math.round((totalValue / total) * 100)) : 0;
    return {
      budget,
      total,
      planned,
      percent,
      done,
      started,
      waiting,
      doneValue,
      startedValue,
      waitingValue,
      positive: lines.length ? positive : totalValue,
      negative,
      net: (lines.length ? positive : totalValue) - negative,
      added: lines.length,
      removed: executions.filter((item) => item.listIncomplete).length,
    };
  }, [executions, plannedOccurrences, task.targetValue, task.valueConfig.listItems, totalValue]);

  return (
    <View style={styles.root}>
      <View style={styles.card}>
        <View style={styles.topRow}>
          <Text style={styles.label}>Total des exécutions</Text>
          <View style={styles.countPill}>
            <Ionicons name="bar-chart-outline" size={13} color={activePalette.textSecondary} />
            <Text style={styles.countText}>
              {data.done.length}/{data.planned}
            </Text>
          </View>
        </View>
        <View style={styles.amountRow}>
          <Text style={styles.amount}>{money(totalValue)}</Text>
          <Text style={styles.amountMuted}> / {money(data.budget)}</Text>
        </View>
        <View style={styles.progressRow}>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${data.percent}%` }]} />
          </View>
          <Text style={styles.percent}>{data.percent}%</Text>
        </View>
      </View>

      <View style={styles.pointsHeader}>
        <Text style={styles.pointsTitle}>Points effectués</Text>
        <Text style={styles.label}>{data.planned} points</Text>
      </View>
      <View style={styles.segmentBar}>
        <View style={[styles.segment, { flex: Math.max(1, data.done.length), backgroundColor: activePalette.success}]} />
        <View style={[styles.segment, { flex: Math.max(1, data.started.length), backgroundColor: activePalette.info}]} />
        <View style={[styles.segment, { flex: Math.max(1, data.waiting), backgroundColor: activePalette.warning}]} />
      </View>

      <View style={styles.trio}>
        <StatusCard
          label="Terminé"
          color={activePalette.success}icon="checkmark"
          count={data.done.length}
          percent={data.planned > 0 ? Math.round((data.done.length / data.planned) * 100) : 0}
          value={data.doneValue}
        />
        <StatusCard
          label="Commencé"
          color={activePalette.info}icon="play"
          count={data.started.length}
          percent={data.planned > 0 ? Math.round((data.started.length / data.planned) * 100) : 0}
          value={data.startedValue}
        />
        <StatusCard
          label="En attente"
          color={activePalette.warning}icon="hourglass-outline"
          count={data.waiting}
          percent={data.planned > 0 ? Math.round((data.waiting / data.planned) * 100) : 0}
          value={data.waitingValue}
        />
      </View>

      <View style={styles.card}>
        <View style={styles.sectionTitleRow}>
          <Ionicons name="pulse-outline" size={17} color={activePalette.primary} />
          <Text style={styles.sectionTitle}>Écart</Text>
        </View>
        <View style={styles.twoCols}>
          <View style={[styles.miniCard, { backgroundColor: activePalette.surface}]}>
            <Text style={[styles.miniLabel, { color: activePalette.success}]}>↑ Positif</Text>
            <Text style={styles.miniValue}>{money(data.positive)}</Text>
          </View>
          <View style={[styles.miniCard, { backgroundColor: activePalette.surface}]}>
            <Text style={[styles.miniLabel, { color: activePalette.danger}]}>↓ Négatif</Text>
            <Text style={styles.miniValue}>{money(data.negative)}</Text>
          </View>
        </View>
        <View style={styles.footerRow}>
          <Text style={styles.label}>Solde net</Text>
          <Text style={[styles.net, { color: data.net >= 0 ? '#6EE7A0' : '#FCA5A5' }]}>
            {data.net >= 0 ? '+ ' : '- '}
            {money(Math.abs(data.net))}
          </Text>
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.sectionTitleRow}>
          <Ionicons name="list-outline" size={17} color={activePalette.primary} />
          <Text style={styles.sectionTitle}>Lignes</Text>
        </View>
        <View style={styles.twoCols}>
          <View style={styles.lineMini}>
            <View style={[styles.lineIcon, { backgroundColor: activePalette.surface}]}>
              <Ionicons name="add" size={15} color={activePalette.success}/>
            </View>
            <View>
              <Text style={styles.lineValue}>{data.added}</Text>
              <Text style={styles.label}>Ajoutées</Text>
            </View>
          </View>
          <View style={styles.lineMini}>
            <View style={[styles.lineIcon, { backgroundColor: activePalette.surface}]}>
              <Ionicons name="remove" size={15} color={activePalette.danger}/>
            </View>
            <View>
              <Text style={styles.lineValue}>{data.removed}</Text>
              <Text style={styles.label}>Supprimées</Text>
            </View>
          </View>
        </View>
        <View style={styles.cumul}>
          <View style={styles.footerRow}>
            <Text style={styles.label}>Cumul</Text>
            <Text style={styles.cumulValue}>
              <Text style={{ color: activePalette.primary }}>{compact(totalValue)}</Text>
              {' / '}
              {compact(data.total)}
            </Text>
          </View>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${data.percent}%` }]} />
          </View>
        </View>
      </View>
    </View>
  );
}

function StatusCard({
  label,
  color,
  icon,
  count,
  percent,
  value,
}: {
  label: string;
  color: string;
  icon: keyof typeof Ionicons.glyphMap;
  count: number;
  percent: number;
  value: number;
}) {
  return (
    <View style={styles.statusCard}>
      <View style={styles.statusLabelRow}>
        <Ionicons name={icon} size={12} color={color} />
        <Text style={[styles.statusLabel, { color }]}>{label}</Text>
      </View>
      <Text style={styles.statusValue}>{count}</Text>
      <Text style={styles.label}>{percent} %</Text>
      <View style={styles.divider} />
      <Text style={styles.statusAmount}>{money(value)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 10, paddingBottom: 8 },
  card: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 18,
    borderWidth: 1,
    gap: 10,
    padding: 14,
  },
  topRow: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  label: { color: activePalette.textSecondary, fontSize: 11 },
  countPill: {
    alignItems: 'center',
    backgroundColor: activePalette.surfaceSecondary,
    borderRadius: 99,
    flexDirection: 'row',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  countText: { color: activePalette.text, fontSize: 11, fontWeight: '700' },
  amountRow: { alignItems: 'baseline', flexDirection: 'row', flexWrap: 'wrap' },
  amount: { color: activePalette.primary, fontSize: 26, fontWeight: '900', letterSpacing: -0.5 },
  amountMuted: { color: activePalette.textSecondary, fontSize: 14, fontWeight: '700' },
  progressRow: { alignItems: 'center', flexDirection: 'row', gap: 10 },
  track: {
    backgroundColor: activePalette.surfaceSecondary,
    borderRadius: 99,
    flex: 1,
    height: 8,
    overflow: 'hidden',
  },
  fill: { backgroundColor: activePalette.primary, borderRadius: 99, height: 8 },
  percent: { color: activePalette.primary, fontSize: 14, fontWeight: '800' },
  pointsHeader: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 2 },
  pointsTitle: { color: activePalette.text, fontSize: 14, fontWeight: '800' },
  segmentBar: { flexDirection: 'row', gap: 3, height: 10 },
  segment: { borderRadius: 99, height: 10 },
  trio: { flexDirection: 'row', gap: 7 },
  statusCard: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 14,
    borderWidth: 1,
    flex: 1,
    gap: 3,
    padding: 10,
  },
  statusLabelRow: { alignItems: 'center', flexDirection: 'row', gap: 3 },
  statusLabel: { fontSize: 10, fontWeight: '700' },
  statusValue: { color: activePalette.text, fontSize: 23, fontWeight: '900' },
  divider: { backgroundColor: activePalette.border, height: 1, marginVertical: 3 },
  statusAmount: { color: activePalette.text, fontSize: 10.5, fontWeight: '700' },
  sectionTitleRow: { alignItems: 'center', flexDirection: 'row', gap: 6 },
  sectionTitle: { color: activePalette.text, fontSize: 14, fontWeight: '800' },
  twoCols: { flexDirection: 'row', gap: 8 },
  miniCard: { borderRadius: 12, flex: 1, gap: 4, padding: 10 },
  miniLabel: { fontSize: 10, fontWeight: '700' },
  miniValue: { color: activePalette.text, fontSize: 15, fontWeight: '800' },
  footerRow: { alignItems: 'baseline', flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 },
  net: { fontSize: 13, fontWeight: '800' },
  lineMini: { alignItems: 'center', backgroundColor: activePalette.surfaceSecondary, borderRadius: 12, flex: 1, flexDirection: 'row', gap: 8, padding: 9 },
  lineIcon: { alignItems: 'center', borderRadius: 99, height: 28, justifyContent: 'center', width: 28 },
  lineValue: { color: activePalette.text, fontSize: 18, fontWeight: '900' },
  cumul: { borderTopColor: activePalette.border, borderTopWidth: 1, gap: 7, paddingTop: 10 },
  cumulValue: { color: activePalette.text, fontSize: 12, fontWeight: '700' },
});
