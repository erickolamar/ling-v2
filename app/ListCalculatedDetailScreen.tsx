import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { subscribeExecutionsForTask, subscribeTaskById } from '@/services/tasksService';
import { activePalette as p } from '@/utils/activePalette';
import { formatCashierAmount } from '@/utils/cashier';
import { formatHumanDate } from '@/utils/date';
import type { Execution, Task } from '@/utils/types';

type Row = {
  id: string;
  date: string;
  executionId: string;
  product: string;
  quantity: number;
  unitPrice: number;
  total: number;
  currency: string;
  listTitle?: string;
};

export default function ListCalculatedDetailScreen() {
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
    });
    const stopExecutions = subscribeExecutionsForTask(taskId, setExecutions);
    return () => { stopTask(); stopExecutions(); };
  }, [taskId]);

  const rows = useMemo<Row[]>(() => {
    return executions
      .flatMap((execution) =>
        (execution.cashierItems ?? []).map((line, index) => ({
          id: `${execution.id}-${line.id ?? index}`,
          date: line.dateExecution ?? execution.date,
          executionId: execution.id,
          product: line.product,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          total: line.total,
          currency: line.currency,
          listTitle: execution.listeTitre ?? execution.listTitle,
        })),
      )
      .sort((left, right) => `${right.date}${right.id}`.localeCompare(`${left.date}${left.id}`));
  }, [executions]);

  const total = rows.reduce((sum, row) => sum + row.total, 0);

  if (loading) {
    return <View style={styles.center}><ActivityIndicator color={p.primary} /></View>;
  }

  return (
    <View style={[styles.root, { paddingTop: Math.max(insets.top, 8) }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.headerButton}>
          <Ionicons name="chevron-back" size={22} color={p.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerEyebrow}>LISTE CALCULÉE</Text>
          <Text style={styles.headerTitle} numberOfLines={1}>{task?.title ?? 'Détail des lignes'}</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <Text style={styles.heroLabel}>Toutes les lignes enregistrées</Text>
          <Text style={styles.heroValue}>{formatCashierAmount(total, 'FCFA')}</Text>
          <Text style={styles.heroMeta}>{rows.length} ligne{rows.length > 1 ? 's' : ''} · {executions.length} occurrence{executions.length > 1 ? 's' : ''}</Text>
        </View>

        {rows.length === 0 ? (
          <View style={styles.empty}>
            <Ionicons name="document-text-outline" size={26} color={p.primary} />
            <Text style={styles.emptyText}>Aucune ligne enregistrée.</Text>
          </View>
        ) : rows.map((row) => (
          <Pressable
            key={row.id}
            onPress={() => router.push({ pathname: '/reportDetail', params: { taskId: taskId ?? '', executionId: row.executionId } })}
            style={styles.row}
          >
            <View style={styles.datePill}>
              <Text style={styles.dateDay}>{new Date(`${row.date}T12:00:00`).getDate()}</Text>
              <Text style={styles.dateMonth}>{new Date(`${row.date}T12:00:00`).toLocaleDateString('fr-FR', { month: 'short' })}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.product} numberOfLines={2}>{row.product}</Text>
              <Text style={styles.meta}>
                {row.listTitle ? `${row.listTitle} · ` : ''}
                {row.quantity > 1 ? `${row.quantity} × ${formatCashierAmount(row.unitPrice, row.currency)}` : 'Montant direct'}
              </Text>
              <Text style={styles.meta}>{formatHumanDate(row.date)}</Text>
            </View>
            <Text style={styles.amount}>{formatCashierAmount(row.total, row.currency)}</Text>
            <Ionicons name="chevron-forward" size={15} color={p.textMuted} />
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: p.background, flex: 1 },
  center: { alignItems: 'center', backgroundColor: p.background, flex: 1, justifyContent: 'center' },
  header: { alignItems: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 10, paddingBottom: 8 },
  headerButton: { alignItems: 'center', height: 42, justifyContent: 'center', width: 42 },
  headerEyebrow: { color: p.primary, fontSize: 12, fontWeight: '900', letterSpacing: 1 },
  headerTitle: { color: p.text, fontSize: 18, fontWeight: '900', marginTop: 1 },
  content: { gap: 7, padding: 16, paddingTop: 4, paddingBottom: 30 },
  hero: { backgroundColor: p.primaryContainer, borderColor: p.border, borderRadius: 15, borderWidth: 1, gap: 3, padding: 13 },
  heroLabel: { color: p.textSecondary, fontSize: 12 },
  heroValue: { color: p.text, fontSize: 30, fontWeight: '900' },
  heroMeta: { color: p.textMuted, fontSize: 12 },
  empty: { alignItems: 'center', backgroundColor: p.surface, borderColor: p.border, borderRadius: 14, borderWidth: 1, gap: 6, padding: 24 },
  emptyText: { color: p.textSecondary, fontSize: 12 },
  row: { alignItems: 'center', backgroundColor: p.surface, borderColor: p.border, borderRadius: 11, borderWidth: 1, flexDirection: 'row', gap: 8, minHeight: 62, padding: 8 },
  datePill: { alignItems: 'center', backgroundColor: p.primaryContainer, borderRadius: 9, height: 42, justifyContent: 'center', width: 38 },
  dateDay: { color: p.primary, fontSize: 14, fontWeight: '900' },
  dateMonth: { color: p.primary, fontSize: 12, textTransform: 'uppercase' },
  product: { color: p.text, fontSize: 12, fontWeight: '800' },
  meta: { color: p.textMuted, fontSize: 12, marginTop: 1 },
  amount: { color: p.text, fontSize: 12, fontWeight: '900' },
});
