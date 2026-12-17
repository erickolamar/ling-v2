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

import { subscribeCombinations } from '@/services/combinationsService';
import { subscribeGroupById, subscribeGroupMembers } from '@/services/groupsService';
import { subscribeAllExecutions, subscribeTasks } from '@/services/tasksService';
import { activePalette } from '@/utils/activePalette';
import { computeGroupDiscipline } from '@/utils/groupDiscipline';
import type { Combination, Execution, Group, GroupMember, Task } from '@/utils/types';

type Metric = 'performance' | 'punctuality' | 'reports' | 'value';

const METRICS: { value: Metric; label: string }[] = [
  { value: 'performance', label: 'Performance' },
  { value: 'punctuality', label: 'Ponctualité' },
  { value: 'reports', label: 'Rapports' },
  { value: 'value', label: 'Valeur' },
];

export default function GroupRankingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { groupId } = useLocalSearchParams<{ groupId?: string }>();
  const [group, setGroup] = useState<Group | null>(null);
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [combinations, setCombinations] = useState<Combination[]>([]);
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [loading, setLoading] = useState(true);
  const [metric, setMetric] = useState<Metric>('performance');

  useEffect(() => {
    if (!groupId) {
      setLoading(false);
      return undefined;
    }
    const stopGroup = subscribeGroupById(groupId, (row) => {
      setGroup(row);
      setLoading(false);
    });
    const stopMembers = subscribeGroupMembers(groupId, setMembers);
    const stopTasks = subscribeTasks(setTasks);
    const stopCombinations = subscribeCombinations(setCombinations);
    const stopExecutions = subscribeAllExecutions(setExecutions);
    return () => {
      stopGroup();
      stopMembers();
      stopTasks();
      stopCombinations();
      stopExecutions();
    };
  }, [groupId]);

  const discipline = useMemo(
    () =>
      group
        ? computeGroupDiscipline({
            group,
            members,
            tasks,
            combination: combinations.find((item) => item.id === group.combinationId),
            executions,
          })
        : null,
    [combinations, executions, group, members, tasks],
  );

  const ranked = useMemo(() => {
    if (!discipline) return [];
    const value = (item: (typeof discipline.perMember)[number]) => {
      if (metric === 'performance') return item.performance ?? -1;
      if (metric === 'punctuality') return item.punctuality ?? -1;
      if (metric === 'reports') return item.received;
      return item.value;
    };
    return [...discipline.perMember].sort((left, right) => value(right) - value(left));
  }, [discipline, metric]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={activePalette.primary} />
      </View>
    );
  }
  if (!group || !discipline) {
    return (
      <View style={styles.center}>
        <Text style={{ color: activePalette.textSecondary }}>Groupe introuvable.</Text>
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
          <Text style={styles.headerTitle}>Classement</Text>
          <Text style={styles.headerMeta}>{group.name}</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <Text style={styles.eyebrow}>COMPARAISON</Text>
          <Text style={styles.heroTitle}>Scores par membre</Text>
          <Text style={styles.heroHint}>
            {group.rankingEnabled
              ? 'Classement activé par le superviseur.'
              : 'Classement désactivé par défaut. La comparaison reste indicative.'}
          </Text>
        </View>

        <View style={styles.metrics}>
          {METRICS.map((item) => (
            <Pressable key={item.value} onPress={() => setMetric(item.value)} style={[styles.metricChip, metric === item.value && styles.metricChipActive]}>
              <Text style={[styles.metricText, metric === item.value && styles.metricTextActive]}>{item.label}</Text>
            </Pressable>
          ))}
        </View>

        {ranked.map((item, index) => {
          const score =
            metric === 'performance'
              ? item.performance
              : metric === 'punctuality'
                ? item.punctuality
                : metric === 'reports'
                  ? item.received
                  : item.value;
          return (
            <View key={item.member.id} style={styles.row}>
              <Text style={[styles.rank, index === 0 && { color: activePalette.primary }]}>{index + 1}</Text>
              <View style={styles.avatar}><Text style={styles.avatarText}>{(item.member.displayName || item.member.email).slice(0, 1).toUpperCase()}</Text></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.name} numberOfLines={1}>{item.member.displayName || item.member.email}</Text>
                <Text style={styles.meta}>{item.member.role} · {item.received} rapport{item.received > 1 ? 's' : ''}</Text>
              </View>
              <Text style={styles.score}>
                {score != null
                  ? `${Math.round(Number(score) * 100) / 100}${metric === 'performance' || metric === 'punctuality' ? ' %' : ''}`
                  : '—'}
              </Text>
            </View>
          );
        })}
        <Text style={styles.note}>
          Aucun score global inventé. Chaque indicateur reste séparé et comparable uniquement sur la même période.
        </Text>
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
  hero: { backgroundColor: activePalette.primaryContainer, borderColor: activePalette.border, borderRadius: 16, borderWidth: 1, padding: 14 },
  eyebrow: { color: activePalette.primary, fontSize: 12, fontWeight: '800', letterSpacing: 1.5 },
  heroTitle: { color: activePalette.text, fontSize: 24, fontWeight: '800', marginTop: 3 },
  heroHint: { color: activePalette.textMuted, fontSize: 12, lineHeight: 16, marginTop: 6 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  metricChip: { borderColor: activePalette.border, borderRadius: 99, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 6 },
  metricChipActive: { backgroundColor: activePalette.primaryContainer, borderColor: activePalette.primary },
  metricText: { color: activePalette.textSecondary, fontSize: 12 },
  metricTextActive: { color: activePalette.primary, fontWeight: '800' },
  row: { alignItems: 'center', backgroundColor: activePalette.surface, borderColor: activePalette.border, borderRadius: 12, borderWidth: 1, flexDirection: 'row', gap: 8, minHeight: 58, paddingHorizontal: 10 },
  rank: { color: activePalette.textMuted, fontSize: 15, fontWeight: '900', width: 18 },
  avatar: { alignItems: 'center', backgroundColor: activePalette.primaryContainer, borderRadius: 999, height: 32, justifyContent: 'center', width: 32 },
  avatarText: { color: activePalette.primary, fontSize: 12, fontWeight: '800' },
  name: { color: activePalette.text, fontSize: 12, fontWeight: '700' },
  meta: { color: activePalette.textMuted, fontSize: 12, marginTop: 1 },
  score: { color: activePalette.primary, fontSize: 13, fontWeight: '900' },
  note: { color: activePalette.textMuted, fontSize: 12, lineHeight: 16, marginTop: 8, textAlign: 'center' },
});
