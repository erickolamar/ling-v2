import { Ionicons } from '@expo/vector-icons';
import { openLingFiche } from '@/components/LingFicheSheet';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { subscribeCombinationById } from '@/services/combinationsService';
import { subscribeAllExecutions, subscribeTasks } from '@/services/tasksService';
import { activePalette as p } from '@/utils/activePalette';
import { buildHistory, formatCell, withLegacy, type HistoryColumn } from '@/utils/combinationHistory';
import { dashboardRoute } from '@/utils/lingActions';
import type { Combination, Execution, Task } from '@/utils/types';
import { PeriodTabs } from '@/components/kit/PeriodTabs';

import { cardLook } from '@/components/kit/elevation';
const PERIODS = [['day', 'Jour'], ['month', 'Mois'], ['year', 'Année']] as const;

/** Historique d'une combinaison : une colonne par Ling, valeurs indépendantes, tiret si absent, totaux par colonne. */
export default function CombinationHistoryScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { combinationId } = useLocalSearchParams<{ combinationId?: string }>();
  const [combination, setCombination] = useState<Combination | null | undefined>(undefined);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [by, setBy] = useState<'day' | 'month' | 'year'>('month');

  useEffect(() => {
    if (!combinationId) return undefined;
    const a = subscribeCombinationById(combinationId, setCombination);
    const b = subscribeTasks(setTasks, undefined, true, true);
    const c = subscribeAllExecutions(setExecutions);
    return () => { a(); b(); c(); };
  }, [combinationId]);

  const members = useMemo(() => (combination ? combination.memberIds.map((id) => tasks.find((t) => t.id === id)).filter((t): t is Task => !!t) : []), [combination, tasks]);
  const baseColumns: HistoryColumn[] = useMemo(() => members.map((t) => ({
    id: t.id, title: t.title, unit: t.valueConfig.valueUnit,
    isTime: t.trackingType === 'chronometer' || t.trackingType === 'chronocompta' || (t.trackingType === 'simple' && t.valueConfig.intervalMode === 'time'),
  })), [members]);
  const legacy = useMemo(() => withLegacy(baseColumns, executions, combination?.transformedFromId && combination.transformedAt ? { taskId: combination.transformedFromId, before: combination.transformedAt } : undefined), [baseColumns, executions, combination]);
  const columns = legacy.columns;
  const groups = useMemo(() => buildHistory(legacy.columns, legacy.execs, by), [legacy, by]);

  if (combination === undefined) return <View style={[s.root, s.center]}><ActivityIndicator color={p.primary} /></View>;
  if (!combination) return <View style={[s.root, s.center]}><Text style={s.title}>Combinaison introuvable</Text></View>;

  return (
    <View style={[s.root, { paddingTop: Math.max(insets.top, 8) }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={s.bar}>
        <Pressable accessibilityRole="button" accessibilityLabel="Retour" onPress={() => router.back()} style={s.ib}><Ionicons name="chevron-back" size={22} color={p.text} /></Pressable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={s.title}>Historique</Text>
          <Text numberOfLines={1} style={s.sub}>{combination.name}</Text>
        </View>
      </View>
      <View style={{ paddingHorizontal: 16, paddingBottom: 4 }}>
        <PeriodTabs value={by} onChange={setBy} items={PERIODS.map(([id, label]) => ({ id, label }))} />
      </View>
      <ScrollView contentContainerStyle={s.content}>
        {!groups.length ? <Text style={s.sub}>Aucune exécution pour le moment.</Text> : null}
        {groups.map((g) => (
          <View key={g.key} style={s.card}>
            <Text style={s.group}>{g.label} · {g.rows.length} séance{g.rows.length > 1 ? 's' : ''}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View>
                <View style={s.line}>
                  <Text style={[s.cellH, s.first]}>Date</Text>
                  {columns.map((c) => (
                    <Pressable key={c.id} accessibilityRole="button" onPress={() => { const t = members.find((m) => m.id === c.id); if (t) openLingFiche(t.id); }}>
                      <Text numberOfLines={1} style={[s.cellH, s.col]}>{c.title}</Text>
                    </Pressable>
                  ))}
                </View>
                {g.rows.map((r) => (
                  <View key={r.key} style={s.line}>
                    <Text style={[s.cell, s.first]}>{r.date.slice(8)}/{r.date.slice(5, 7)}{r.time ? ` ${r.time}` : ''}</Text>
                    {columns.map((c) => <Text key={c.id} style={[s.cell, s.col, r.cells[c.id] == null && { color: p.textMuted }]}>{formatCell(c, r.cells[c.id])}</Text>)}
                  </View>
                ))}
                <View style={[s.line, s.total]}>
                  <Text style={[s.cell, s.first, { fontWeight: '800' }]}>Total</Text>
                  {columns.map((c) => <Text key={c.id} style={[s.cell, s.col, { fontWeight: '800' }]}>{formatCell(c, g.totals[c.id])}</Text>)}
                </View>
              </View>
            </ScrollView>
          </View>
        ))}
        <Text style={s.sub}>Chaque colonne garde son unité : aucun total n’est fait entre Ling différentes.</Text>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  root: { backgroundColor: p.background, flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  bar: { alignItems: 'center', backgroundColor: p.surface, borderBottomColor: p.border, borderBottomWidth: 1, flexDirection: 'row', gap: 8, padding: 10 },
  ib: { alignItems: 'center', height: 36, justifyContent: 'center', width: 36 },
  title: { color: p.text, fontSize: 17, fontWeight: '800' },
  sub: { color: p.textMuted, fontSize: 12.5 },
  tabs: { backgroundColor: p.surface, flexDirection: 'row' },
  tab: { alignItems: 'center', flex: 1, paddingVertical: 10 },
  tabOn: { borderBottomColor: p.primary, borderBottomWidth: 3 },
  tabText: { color: p.textMuted, fontSize: 13, fontWeight: '700' },
  content: { gap: 10, padding: 12 },
  card: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 16, borderWidth: 1, gap: 6, padding: 12, ...cardLook(1) },
  group: { color: p.primary, fontSize: 14, fontWeight: '800' },
  line: { alignItems: 'center', borderBottomColor: p.border, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', paddingVertical: 7 },
  total: { borderBottomWidth: 0 },
  first: { width: 92 },
  col: { textAlign: 'center', width: 84 },
  cellH: { color: p.textMuted, fontSize: 12, fontWeight: '800', textTransform: 'uppercase' },
  cell: { color: p.text, fontSize: 13 },
});
