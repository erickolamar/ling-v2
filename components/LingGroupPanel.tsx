import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MemberSheet } from '@/components/MemberSheet';
import { getCurrentUser } from '@/services/authService';
import { dashboardRoute } from '@/utils/lingActions';
import { ChronoGroupDashboard } from '@/components/ChronoGroupDashboard';
import { GroupFollowDashboard } from '@/components/GroupFollowDashboard';
import { subscribeGroupMembers, subscribeGroups } from '@/services/groupsService';
import { subscribeExecutionsForTask, subscribeTaskById } from '@/services/tasksService';
import { activePalette } from '@/utils/activePalette';
import { todayKey } from '@/utils/date';
import { buildFollowInput } from '@/utils/groupFollowAdapter';
import type { Execution, Group, GroupMember, Task } from '@/utils/types';

/**
 * Vue groupe d'une Ling partagée : utilisée en écran plein (LingGroupScreen)
 * et comme seconde page du tableau de bord, accessible par balayage vers la gauche.
 */
export function LingGroupPanel({ taskId, level, onBack }: { taskId?: string; level?: string; onBack?: () => void }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [task, setTask] = useState<Task | null>(null);
  const [groups, setGroups] = useState<Group[]>([]);
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [loading, setLoading] = useState(true);
  const [sheetMember, setSheetMember] = useState<GroupMember | null>(null);

  useEffect(() => {
    if (!taskId) {
      setLoading(false);
      return undefined;
    }
    const stopTask = subscribeTaskById(taskId, (row) => {
      setTask(row ?? null);
      setLoading(false);
    });
    const stopGroups = subscribeGroups(setGroups);
    const stopExecutions = subscribeExecutionsForTask(taskId, setExecutions);
    return () => {
      stopTask();
      stopGroups();
      stopExecutions();
    };
  }, [taskId]);

  const group = useMemo(
    () =>
      groups.find(
        (item) => item.sharedTaskId === taskId || item.id === task?.groupId,
      ) ?? null,
    [groups, task?.groupId, taskId],
  );

  useEffect(() => {
    if (!group) {
      setMembers([]);
      return undefined;
    }
    return subscribeGroupMembers(group.id, setMembers);
  }, [group?.id]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={activePalette.primary} />
      </View>
    );
  }

  if (task && group && task.trackingType === 'chronocompta') {
    return (
      <View style={[styles.root, onBack ? { paddingTop: Math.max(insets.top, 8) } : null]}>
        <ChronoGroupDashboard
          task={task}
          group={group}
          members={members}
          executions={executions}
          onBack={onBack ?? (() => undefined)}
          onOpenGroup={() =>
            router.push({ pathname: '/GroupDetailScreen', params: { groupId: group.id } })
          }
          onOpenMember={(member) => setSheetMember(member)}
        />
        {task && group ? (
          <MemberSheet
            visible={sheetMember !== null}
            member={sheetMember}
            group={group}
            members={members}
            linkedTasks={[task]}
            executions={executions}
            viewer={{ uid: getCurrentUser()?.uid, email: getCurrentUser()?.email }}
            onClose={() => setSheetMember(null)}
            onOpenLing={(linked) => router.push(dashboardRoute(linked))}
            onOpenFull={(member) => router.push({ pathname: '/GroupMemberScreen', params: { groupId: group.id, taskId: task.id, memberId: member.id } })}
          />
        ) : null}
      </View>
    );
  }

  return (
    <View style={[styles.root, onBack ? { paddingTop: Math.max(insets.top, 8) } : null]}>
      {onBack ? (
        <View style={styles.header}>
          <Pressable accessibilityRole="button" accessibilityLabel="Retour" onPress={onBack} style={styles.back}>
            <Ionicons name="chevron-back" size={22} color={activePalette.text} />
          </Pressable>
          <Text style={styles.headerTitle}>Vue groupe</Text>
          <View style={{ width: 42 }} />
        </View>
      ) : null}
      {!task || !group ? (
        <View style={styles.center}>
          <Ionicons name="people-outline" size={28} color={activePalette.primary} />
          <Text style={styles.emptyTitle}>Aucun groupe lié</Text>
          <Text style={styles.emptyText}>
            Liez cette Ling à un groupe dans ses paramètres pour voir les participants.
          </Text>
        </View>
      ) : (
        <GroupFollowDashboard
          title={task.title}
          subtitle={group.name}
          unit={(task as { unit?: string }).unit ?? ''}
          data={buildFollowInput(
            task,
            group,
            members,
            executions,
            todayKey(),
            level === 'libre' || level === 'rigoureux' ? level : 'vigilant',
          )}
          level={level === 'libre' || level === 'rigoureux' ? level : 'vigilant'}
          onBack={onBack}
          onOpenGroup={() =>
            router.push({ pathname: '/GroupDetailScreen', params: { groupId: group.id } })
          }
          onOpenMember={(memberId) => setSheetMember(members.find((item) => item.id === memberId) ?? null)}
          onExecute={() =>
            router.push({
              pathname: '/TaskDetailParamScreen',
              params: { taskId: task.id, tab: 'graphs' },
            })
          }
        />
      )}
        {task && group ? (
          <MemberSheet
            visible={sheetMember !== null}
            member={sheetMember}
            group={group}
            members={members}
            linkedTasks={[task]}
            executions={executions}
            viewer={{ uid: getCurrentUser()?.uid, email: getCurrentUser()?.email }}
            onClose={() => setSheetMember(null)}
            onOpenLing={(linked) => router.push(dashboardRoute(linked))}
            onOpenFull={(member) => router.push({ pathname: '/GroupMemberScreen', params: { groupId: group.id, taskId: task.id, memberId: member.id } })}
          />
        ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: activePalette.background, flex: 1 },
  center: { alignItems: 'center', backgroundColor: activePalette.background, flex: 1, gap: 8, justifyContent: 'center', padding: 24 },
  header: { alignItems: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 10, paddingBottom: 4 },
  back: { alignItems: 'center', height: 42, justifyContent: 'center', width: 42 },
  headerTitle: { color: activePalette.text, flex: 1, fontSize: 18, fontWeight: '800' },
  emptyTitle: { color: activePalette.text, fontSize: 16, fontWeight: '800' },
  emptyText: { color: activePalette.textMuted, fontSize: 12, lineHeight: 16, textAlign: 'center' },
});
