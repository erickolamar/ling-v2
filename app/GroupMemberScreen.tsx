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

import { subscribeGroupById, subscribeGroupMembers } from '@/services/groupsService';
import { subscribeExecutionsForTask, subscribeTaskById } from '@/services/tasksService';
import { activePalette } from '@/utils/activePalette';
import { formatHumanDate } from '@/utils/date';
import {
  getExecutionEffectiveValue,
  type Execution,
  type Group,
  type GroupMember,
  type Task,
} from '@/utils/types';

export default function GroupMemberScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { groupId, taskId, memberId } = useLocalSearchParams<{
    groupId?: string;
    taskId?: string;
    memberId?: string;
  }>();
  const [group, setGroup] = useState<Group | null>(null);
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [task, setTask] = useState<Task | null>(null);
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [loading, setLoading] = useState(true);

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
    return () => {
      stopGroup();
      stopMembers();
    };
  }, [groupId]);

  useEffect(() => {
    if (!taskId) return undefined;
    return subscribeTaskById(taskId, (value) => setTask(value ?? null));
  }, [taskId]);

  useEffect(() => {
    if (!taskId) return undefined;
    return subscribeExecutionsForTask(taskId, setExecutions);
  }, [taskId]);

  const member = members.find((item) => item.id === memberId) ?? null;
  const owned = useMemo(
    () =>
      member
        ? executions
            .filter(
              (execution) =>
                execution.ownerId === member.userId ||
                execution.ownerEmail === member.email,
            )
            .sort((left, right) => right.date.localeCompare(left.date))
        : [],
    [executions, member],
  );
  const value = owned.reduce(
    (sum, execution) => sum + getExecutionEffectiveValue(execution),
    0,
  );
  const target = task?.targetValue || 0;
  const percent = target > 0 ? Math.min(100, Math.round((value / target) * 100)) : 0;

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={activePalette.primary} />
      </View>
    );
  }
  if (!group || !member || !task) {
    return (
      <View style={styles.center}>
        <Text style={{ color: activePalette.textSecondary }}>Membre introuvable.</Text>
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
          <Text style={styles.headerTitle}>{member.displayName || member.email}</Text>
          <Text style={styles.headerMeta}>{group.name} · {member.role}</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <Text style={styles.eyebrow}>PARTICIPATION</Text>
          <Text style={styles.heroValue}>{value}</Text>
          <Text style={styles.heroLabel}>sur {target} · {percent} %</Text>
          <View style={styles.track}><View style={[styles.fill, { width: `${percent}%` }]} /></View>
          <Text style={styles.heroHint}>{owned.length} rapport{owned.length > 1 ? 's' : ''} enregistré{owned.length > 1 ? 's' : ''}</Text>
        </View>

        <Text style={styles.sectionTitle}>Historique</Text>
        {owned.length === 0 ? (
          <Text style={styles.emptyText}>Aucune exécution pour ce membre.</Text>
        ) : (
          owned.map((execution) => (
            <Pressable
              key={execution.id}
              onPress={() =>
                router.push({
                  pathname: '/reportDetail',
                  params: { taskId: task.id, executionId: execution.id },
                })
              }
              style={styles.executionRow}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.executionDate}>{formatHumanDate(execution.date)}</Text>
                <Text style={styles.executionMeta}>{execution.status === 'done' ? 'Terminé' : execution.status}</Text>
              </View>
              <Text style={styles.executionValue}>{getExecutionEffectiveValue(execution)}</Text>
              <Ionicons name="chevron-forward" size={14} color={activePalette.textMuted} />
            </Pressable>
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
  hero: { backgroundColor: activePalette.primaryContainer, borderColor: activePalette.border, borderRadius: 16, borderWidth: 1, gap: 4, padding: 14 },
  eyebrow: { color: activePalette.primary, fontSize: 12, fontWeight: '800', letterSpacing: 1.5 },
  heroValue: { color: activePalette.text, fontSize: 34, fontWeight: '900', marginTop: 2 },
  heroLabel: { color: activePalette.textSecondary, fontSize: 12 },
  track: { backgroundColor: activePalette.surfaceSecondary, borderRadius: 99, height: 6, marginTop: 5, overflow: 'hidden' },
  fill: { backgroundColor: activePalette.primary, borderRadius: 99, height: '100%' },
  heroHint: { color: activePalette.textMuted, fontSize: 12, marginTop: 3 },
  sectionTitle: { color: activePalette.text, fontSize: 16, fontWeight: '800', marginTop: 8 },
  emptyText: { color: activePalette.textMuted, fontSize: 12 },
  executionRow: { alignItems: 'center', backgroundColor: activePalette.surface, borderColor: activePalette.border, borderRadius: 12, borderWidth: 1, flexDirection: 'row', gap: 8, minHeight: 50, paddingHorizontal: 10 },
  executionDate: { color: activePalette.text, fontSize: 12, fontWeight: '700' },
  executionMeta: { color: activePalette.textMuted, fontSize: 12, marginTop: 1 },
  executionValue: { color: activePalette.primary, fontSize: 12, fontWeight: '800' },
});
