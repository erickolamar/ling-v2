import { supervisorSees } from '@/utils/followReport';
import { FocusButton, FocusDetails } from '@/components/FocusLayout';
import { useAuth } from '@/providers/AuthProvider';
import { consolidateSources } from '@/utils/collectiveReport';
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

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { subscribeCombinationById } from '@/services/combinationsService';
import { subscribeGroupById, subscribeGroupMembers, subscribeGroupReportReviews, validateGroupExecutionReport, type GroupReportReview } from '@/services/groupsService';
import {
  subscribeExecutionsForTask,
  subscribeTasks,
} from '@/services/tasksService';
import { activePalette } from '@/utils/activePalette';
import { isTaskPlannedOnDate } from '@/utils/dailyProgress';
import { formatHumanDate, todayKey } from '@/utils/date';
import {
  getExecutionEffectiveValue,
  getTrackingTypeLabel,
  type Combination,
  type Execution,
  type Group,
  type GroupMember,
  type Task,
} from '@/utils/types';

export default function GroupReportsScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const { groupId } = useLocalSearchParams<{ groupId?: string }>();
  const [group, setGroup] = useState<Group | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [combination, setCombination] = useState<Combination | null>(null);
  const [byTask, setByTask] = useState<Record<string, Execution[]>>({});
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [reviews, setReviews] = useState<GroupReportReview[]>([]);
  const [reviewItem, setReviewItem] = useState<Execution>();
  const [reviewComment, setReviewComment] = useState('');
  const [acting, setActing] = useState(false);
  const [message, setMessage] = useState('');
  const [person, setPerson] = useState('');
  const [reportGaps, setReportGaps] = useState(false);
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
    const stopTasks = subscribeTasks(setTasks);
    const stopMembers = subscribeGroupMembers(groupId, setMembers);
    return () => {
      stopGroup();
      stopTasks();
      stopMembers();
    };
  }, [groupId]);

  useEffect(() => {
    if (!group?.combinationId) {
      setCombination(null);
      return undefined;
    }
    return subscribeCombinationById(group.combinationId, setCombination);
  }, [group?.combinationId]);

  const linkedTaskIds = useMemo(() => {
    return [...new Set([...(group?.sharedTaskId ? [group.sharedTaskId] : []), ...(combination?.memberIds ?? [])])];
  }, [combination, group?.sharedTaskId]);

  const supervisor = !!user && (user.uid === group?.ownerId || members.some((member) => member.status === 'active' && member.role === 'supervisor' && member.userId === user.uid));
  const admitted = supervisor || (!!user && members.some((member) => member.status === 'active' && member.userId === user.uid));
  const sourceIds = JSON.stringify(linkedTaskIds.slice().sort());
  useEffect(() => {
    setByTask({});
    if (!admitted) return;
    const stops = (JSON.parse(sourceIds) as string[]).map((source) => subscribeExecutionsForTask(source,
      (rows) => setByTask((previous) => ({ ...previous, [source]: rows })), () => setMessage('Certaines sources sont indisponibles.')));
    return () => stops.forEach((stop) => stop());
  }, [admitted, sourceIds]);
  useEffect(() => {
    if (!groupId || !supervisor) return;
    return subscribeGroupReportReviews(groupId, setReviews, () => setMessage('Le registre de validation est indisponible.'));
  }, [groupId, supervisor]);
  const rows = useMemo(
    () =>
      Object.values(byTask).flat()
        .filter((execution) => {
          if (!group || !admitted || !linkedTaskIds.includes(execution.taskId) || execution.date < group.startDate || execution.date > group.endDate ||
            !supervisorSees(tasks.find((item) => item.id === execution.taskId), execution).data) return false;
          const member = members.find((item) => item.userId === execution.ownerId || item.email === execution.ownerEmail);
          if (execution.ownerId !== group.ownerId && (!member || member.status === 'invited' || member.status === 'declined' ||
            !!member.joinedAt && execution.date < member.joinedAt.slice(0,10))) return false;
          return supervisor || group.mode !== 'supervision' || execution.ownerId === user?.uid;
        })
        .sort((left, right) =>
          `${right.date}${right.createdAt ?? ''}`.localeCompare(
            `${left.date}${left.createdAt ?? ''}`,
          ),
        ),
    [byTask, linkedTaskIds, admitted, group, members, supervisor, user?.uid, tasks],
  );

  const contributions = useMemo(() => {
    const map = new Map<string, { id: string; label: string; count: number }>();
    rows.forEach((execution) => {
      const key = execution.ownerId === 'group-member' ? execution.ownerEmail || execution.ownerId : execution.ownerId || execution.ownerEmail || 'inconnu';
      const current = map.get(key) ?? {
        id: key,
        label: execution.ownerDisplayName || execution.ownerEmail || 'Membre',
        count: 0,
      };
      current.count += 1;
      map.set(key, current);
    });
    return Array.from(map.values());
  }, [rows]);

  const filteredRows = person ? rows.filter((row) => row.ownerId === person || row.ownerId === 'group-member' && row.ownerEmail === person) : rows;
  const cells = consolidateSources(tasks.filter((task) => linkedTaskIds.includes(task.id)), filteredRows);
  const today = todayKey();
  const scheduled = tasks.filter((item) => linkedTaskIds.includes(item.id) && isTaskPlannedOnDate(item, today));
  const missingReports = group && group.startDate <= today && today <= group.endDate ? members.filter((member) => member.status === 'active' &&
    member.role !== 'observer' && (!member.joinedAt || member.joinedAt.slice(0,10) <= today) && scheduled.some((task) =>
      !rows.some((row) => row.date === today && row.taskId === task.id && (row.ownerId === member.userId || row.ownerEmail === member.email)))) : [];

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={activePalette.primary} />
      </View>
    );
  }
  if (!group || !admitted) {
    return (
      <View style={styles.center}>
        <Text style={{ color: activePalette.textSecondary }}>Ce groupe ou ses rapports ne sont pas accessibles à ce compte.</Text>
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
          <Text style={styles.headerTitle}>Rapports du groupe</Text>
          <Text style={styles.headerMeta}>{group.name}</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <Text style={styles.eyebrow}>CONTRIBUTIONS</Text>
          <Text style={styles.heroValue}>{rows.length}</Text>
          <Text style={styles.heroLabel}>
            rapport{rows.length > 1 ? 's' : ''} · {contributions.length} contributeur{contributions.length > 1 ? 's' : ''}
          </Text>
          <Text style={styles.heroHint}>{group.mode === 'supervision' && !supervisor ? 'Vos rapports transmis' : 'Rapports transmis au groupe'}</Text>
        </View>

        {message ? <Text accessibilityRole="alert" style={styles.heroHint}>{message}</Text> : null}
        {supervisor ? <FocusButton label="Qui doit encore transmettre un rapport ?" onPress={() => setReportGaps(true)} /> : null}
        {cells.map((cell) => <View style={styles.memberRow} key={cell.taskId}>
          <Text style={[styles.memberName, {flex:1}]}>{cell.title}</Text>
          <Text style={styles.memberValue}>{cell.value == null ? '—' : (Math.round(cell.value * 100) / 100) + ' ' + cell.unit}</Text>
        </View>)}
        <Text style={styles.sectionTitle}>Contributeurs</Text>
        {person ? <FocusButton label="Tous les contributeurs" onPress={() => setPerson('')} /> : null}
        {contributions.length === 0 ? (
          <Text style={styles.emptyText}>Aucune contribution pour le moment.</Text>
        ) : (
          contributions.map((item) => (
            <Pressable key={item.id} accessibilityRole="button" style={styles.memberRow} onPress={() => setPerson(item.id)}>
              <View style={styles.avatar}><Text style={styles.avatarText}>{item.label.slice(0, 1).toUpperCase()}</Text></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.memberName} numberOfLines={1}>{item.label}</Text>
                <Text style={styles.memberMeta}>{item.count} rapport{item.count > 1 ? 's' : ''}</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={activePalette.textMuted} />
            </Pressable>
          ))
        )}

        <Text style={styles.sectionTitle}>Rapports</Text>
        {rows.length === 0 ? (
          <Text style={styles.emptyText}>Aucun rapport lié à la ressource du groupe.</Text>
        ) : (
          filteredRows.map((execution) => {
            const task = tasks.find((item) => item.id === execution.taskId);
            const validated = reviews.some((review) => review.taskId === execution.taskId && review.executionId === execution.id);
            return (
              <View key={execution.taskId + ':' + execution.id}>
              <Pressable
                disabled={execution.ownerId !== user?.uid && !supervisorSees(task, execution).reportText}
                onPress={() =>
                  router.push({
                    pathname: '/reportDetail',
                    params: { taskId: execution.taskId, executionId: execution.id },
                  })
                }
                style={styles.row}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle} numberOfLines={1}>{task?.title ?? 'Ling'}</Text>
                  <Text style={styles.rowMeta}>
                    {formatHumanDate(execution.date)} · {getTrackingTypeLabel(execution.trackingType)}
                    {execution.ownerEmail ? ` · ${execution.ownerDisplayName || execution.ownerEmail}` : ''}
                    {execution.enteredByName && execution.enteredById !== execution.ownerId ? ' · Saisi par ' + execution.enteredByName : ''}
                  </Text>
                </View>
                <Text style={styles.rowValue}>{Math.round(getExecutionEffectiveValue(execution) * 100) / 100}</Text>
                <Ionicons name="chevron-forward" size={14} color={activePalette.textMuted} />
              </Pressable>
              {supervisor ? validated ? <Text style={styles.memberMeta}>Rapport validé</Text> : <FocusButton label="Vérifier et valider" onPress={() => {
                setReviewItem(execution); setReviewComment(''); setMessage('');
              }} /> : null}
              </View>
            );
          })
        )}
      </ScrollView>
      <FocusDetails visible={reportGaps && supervisor} title="Rapports attendus aujourd’hui" onClose={() => setReportGaps(false)}>
        {scheduled.length === 0 ? <Text style={styles.heroHint}>Aucun rapport n’est prévu aujourd’hui pour les Ling de ce groupe.</Text> :
          missingReports.length === 0 ? <Text style={styles.heroHint}>Tous les rapports attendus ont été transmis.</Text> :
            missingReports.map((member) => <Text key={member.id} style={styles.memberName}>{member.displayName || member.email} · rapport attendu</Text>)}
      </FocusDetails>
      <FocusDetails visible={!!reviewItem} title="Validation du rapport" onClose={() => setReviewItem(undefined)}>
        {reviewItem ? <>
          <Text style={styles.memberName}>{tasks.find((item) => item.id === reviewItem.taskId)?.title ?? 'Ling'} · {formatHumanDate(reviewItem.date)}</Text>
          <TextInput accessibilityLabel="Commentaire du superviseur" value={reviewComment} onChangeText={setReviewComment}
            style={{padding:10, color:activePalette.text, backgroundColor:activePalette.surface, fontSize: 20, minHeight:50}} multiline />
          <FocusButton primary label="Confirmer la validation du rapport" disabled={acting} onPress={async () => {
            if (!groupId) return;
            setActing(true);
            try { await validateGroupExecutionReport(groupId, reviewItem.id, reviewItem.taskId, reviewComment); setReviewItem(undefined); }
            catch (error) { setMessage(error instanceof Error ? error.message : 'Validation impossible.'); }
            finally {setActing(false);}
          }} />
          {message ? <Text style={styles.heroHint}>{message}</Text> : null}
        </> : null}
      </FocusDetails>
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
  eyebrow: { color: activePalette.primary, fontSize: 12, fontWeight: '800', letterSpacing: 1.6 },
  heroValue: { color: activePalette.text, fontSize: 38, fontWeight: '900', marginTop: 2 },
  heroLabel: { color: activePalette.textSecondary, fontSize: 12 },
  heroHint: { color: activePalette.textMuted, fontSize: 12, marginTop: 6 },
  sectionTitle: { color: activePalette.text, fontSize: 16, fontWeight: '800', marginTop: 10 },
  emptyText: { color: activePalette.textMuted, fontSize: 12 },
  memberRow: { alignItems: 'center', backgroundColor: activePalette.surface, borderColor: activePalette.border, borderRadius: 12, borderWidth: 1, flexDirection: 'row', gap: 8, minHeight: 48, paddingHorizontal: 9 },
  avatar: { alignItems: 'center', backgroundColor: activePalette.primaryContainer, borderRadius: 999, height: 30, justifyContent: 'center', width: 30 },
  avatarText: { color: activePalette.primary, fontSize: 12, fontWeight: '800' },
  memberName: { color: activePalette.text, fontSize: 12, fontWeight: '700' },
  memberMeta: { color: activePalette.textMuted, fontSize: 12 },
  memberValue: { color: activePalette.primary, fontSize: 12, fontWeight: '800' },
  row: { alignItems: 'center', backgroundColor: activePalette.surface, borderColor: activePalette.border, borderRadius: 12, borderWidth: 1, flexDirection: 'row', gap: 8, minHeight: 50, paddingHorizontal: 9, paddingVertical: 6 },
  rowTitle: { color: activePalette.text, fontSize: 12, fontWeight: '700' },
  rowMeta: { color: activePalette.textMuted, fontSize: 12, marginTop: 1 },
  rowValue: { color: activePalette.primary, fontSize: 12, fontWeight: '800' },
});
