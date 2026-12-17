import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { subscribeCombinations } from '@/services/combinationsService';
import {
  logGroupIntervention,
  subscribeGroupById,
  subscribeGroupInterventions,
  subscribeGroupMembers,
} from '@/services/groupsService';
import { subscribeAllExecutions, subscribeTasks } from '@/services/tasksService';
import { activePalette } from '@/utils/activePalette';
import { computeGroupDiscipline } from '@/utils/groupDiscipline';
import type { Combination, Execution, Group, GroupIntervention, GroupMember, Task } from '@/utils/types';

export default function GroupAttentionScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { groupId } = useLocalSearchParams<{ groupId?: string }>();
  const [group, setGroup] = useState<Group | null>(null);
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [combinations, setCombinations] = useState<Combination[]>([]);
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [interventions, setInterventions] = useState<GroupIntervention[]>([]);
  const [loading, setLoading] = useState(true);
  const [target, setTarget] = useState<GroupMember | null>(null);
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);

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
    const stopInterventions = subscribeGroupInterventions(groupId, setInterventions);
    return () => {
      stopGroup();
      stopMembers();
      stopTasks();
      stopCombinations();
      stopExecutions();
      stopInterventions();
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

  const send = async (type: GroupIntervention['type']) => {
    if (!group || !target || saving) return;
    setSaving(true);
    try {
      await logGroupIntervention({
        groupId: group.id,
        memberId: target.id,
        memberLabel: target.displayName || target.email,
        type,
        message: message.trim() || (type === 'reminder' ? 'Relance envoyée.' : 'Intervention enregistrée.'),
      });
      setTarget(null);
      setMessage('');
    } catch (error) {
      Alert.alert('Intervention impossible', error instanceof Error ? error.message : 'Réessayez.');
    } finally {
      setSaving(false);
    }
  };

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
          <Text style={styles.headerTitle}>Mon attention</Text>
          <Text style={styles.headerMeta}>{group.name}</Text>
        </View>
      </View>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <Text style={styles.eyebrow}>SUPERVISION PAR EXCEPTION</Text>
          <Text style={styles.heroValue}>{discipline.attention.length}</Text>
          <Text style={styles.heroLabel}>situation{discipline.attention.length > 1 ? 's' : ''} à traiter</Text>
          <Text style={styles.heroHint}>
            Des rapports sont manquants ou en retard. Une alerte ne signifie pas un manquement tant que l’échéance et la tolérance ne sont pas dépassées.
          </Text>
        </View>

        {discipline.attention.length === 0 ? (
          <View style={styles.empty}>
            <Ionicons name="checkmark-circle-outline" size={28} color={activePalette.primary} />
            <Text style={styles.emptyTitle}>Aucune situation critique</Text>
            <Text style={styles.emptyText}>Tous les membres actifs ont au moins un rapport sur la période.</Text>
          </View>
        ) : (
          discipline.attention.map((item) => (
            <View key={item.member.id} style={styles.attentionCard}>
              <View style={styles.avatar}><Text style={styles.avatarText}>{(item.member.displayName || item.member.email).slice(0, 1).toUpperCase()}</Text></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{item.member.displayName || item.member.email}</Text>
                <Text style={styles.meta}>
                  {item.member.role} ·{' '}
                  {item.received === 0
                    ? 'aucun rapport'
                    : item.missing > 0
                      ? `${item.missing} manquant${item.missing > 1 ? 's' : ''}`
                      : `${item.late} en retard`}
                </Text>
              </View>
              <Pressable onPress={() => { setTarget(item.member); setMessage(''); }} style={styles.action}>
                <Ionicons name="chatbubble-outline" size={16} color={activePalette.primary} />
              </Pressable>
              <Pressable onPress={() => { setTarget(item.member); setMessage('Relance envoyée.'); }} style={styles.action}>
                <Ionicons name="notifications-outline" size={16} color={activePalette.primary} />
              </Pressable>
            </View>
          ))
        )}

        <Text style={styles.sectionTitle}>Historique des interventions</Text>
        {interventions.length === 0 ? (
          <Text style={styles.emptyText}>Aucune intervention enregistrée.</Text>
        ) : (
          interventions.slice(0, 12).map((item) => (
            <View key={item.id} style={styles.historyRow}>
              <Ionicons name="time-outline" size={15} color={activePalette.textMuted} />
              <View style={{ flex: 1 }}>
                <Text style={styles.historyTitle}>{item.memberLabel} · {item.type}</Text>
                <Text style={styles.historyMeta}>{item.message}</Text>
              </View>
              <Text style={styles.historyDate}>{item.createdAt ? new Date(item.createdAt).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }) : ''}</Text>
            </View>
          ))
        )}
      </ScrollView>

      <Modal visible={Boolean(target)} transparent animationType="slide" onRequestClose={() => setTarget(null)}>
        <View style={styles.overlay}>
          <Pressable style={styles.backdrop} onPress={() => setTarget(null)} />
          <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Intervenir</Text>
            <Text style={styles.sheetMeta}>{target?.displayName || target?.email}</Text>
            <TextInput value={message} onChangeText={setMessage} placeholder="Commentaire ou motif de relance" placeholderTextColor={activePalette.textMuted} multiline style={styles.input} />
            <View style={styles.sheetActions}>
              <Pressable onPress={() => send('reminder')} style={styles.secondaryButton}><Text style={styles.secondaryText}>Relancer</Text></Pressable>
              <Pressable onPress={() => send('comment')} style={styles.primaryButton}><Text style={styles.primaryText}>Commenter</Text></Pressable>
            </View>
          </View>
        </View>
      </Modal>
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
  heroValue: { color: activePalette.text, fontSize: 38, fontWeight: '900', marginTop: 2 },
  heroLabel: { color: activePalette.textSecondary, fontSize: 12 },
  heroHint: { color: activePalette.textMuted, fontSize: 12, lineHeight: 16, marginTop: 6 },
  attentionCard: { alignItems: 'center', backgroundColor: activePalette.surface, borderColor: activePalette.border, borderRadius: 12, borderWidth: 1, flexDirection: 'row', gap: 8, minHeight: 58, paddingHorizontal: 9, paddingVertical: 7 },
  avatar: { alignItems: 'center', backgroundColor: activePalette.primaryContainer, borderRadius: 999, height: 34, justifyContent: 'center', width: 34 },
  avatarText: { color: activePalette.primary, fontSize: 13, fontWeight: '800' },
  name: { color: activePalette.text, fontSize: 12, fontWeight: '700' },
  meta: { color: activePalette.textMuted, fontSize: 12, marginTop: 1 },
  action: { alignItems: 'center', borderColor: activePalette.border, borderRadius: 99, borderWidth: 1, height: 30, justifyContent: 'center', width: 30 },
  sectionTitle: { color: activePalette.text, fontSize: 16, fontWeight: '800', marginTop: 10 },
  empty: { alignItems: 'center', backgroundColor: activePalette.surface, borderColor: activePalette.border, borderRadius: 14, borderWidth: 1, gap: 6, padding: 22 },
  emptyTitle: { color: activePalette.text, fontSize: 15, fontWeight: '800' },
  emptyText: { color: activePalette.textMuted, fontSize: 12, lineHeight: 16 },
  historyRow: { alignItems: 'center', backgroundColor: activePalette.surface, borderColor: activePalette.border, borderRadius: 11, borderWidth: 1, flexDirection: 'row', gap: 7, minHeight: 48, paddingHorizontal: 9, paddingVertical: 6 },
  historyTitle: { color: activePalette.text, fontSize: 12, fontWeight: '700' },
  historyMeta: { color: activePalette.textMuted, fontSize: 12, marginTop: 1 },
  historyDate: { color: activePalette.textMuted, fontSize: 12 },
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.58)' },
  sheet: { backgroundColor: activePalette.surface, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 16, paddingTop: 10 },
  sheetHandle: { alignSelf: 'center', backgroundColor: activePalette.textMuted, borderRadius: 99, height: 4, marginBottom: 10, width: 38 },
  sheetTitle: { color: activePalette.text, fontSize: 20, fontWeight: '800' },
  sheetMeta: { color: activePalette.textSecondary, fontSize: 12, marginTop: 2 },
  input: { backgroundColor: activePalette.surfaceSecondary, borderColor: activePalette.border, borderRadius: 11, borderWidth: 1, color: activePalette.text, marginTop: 10, minHeight: 70, padding: 10, textAlignVertical: 'top', fontSize: 20, fontWeight: '700', },
  sheetActions: { flexDirection: 'row', gap: 8, marginTop: 12 },
  secondaryButton: { alignItems: 'center', borderColor: activePalette.border, borderRadius: 11, borderWidth: 1, flex: 1, height: 45, justifyContent: 'center' },
  secondaryText: { color: activePalette.text, fontSize: 12, fontWeight: '700' },
  primaryButton: { alignItems: 'center', backgroundColor: activePalette.primary, borderRadius: 11, flex: 1, height: 45, justifyContent: 'center' },
  primaryText: { color: activePalette.primaryText, fontSize: 12, fontWeight: '800' },
});
