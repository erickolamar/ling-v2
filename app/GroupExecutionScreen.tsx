import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { requireCurrentUser } from '@/services/authService';
import { subscribeCombinationById } from '@/services/combinationsService';
import { subscribeGroupById, subscribeGroupMembers } from '@/services/groupsService';
import { closeCombinationSession, startCombinationSession } from '@/services/combinationsV2Service';
import {
  saveExecutionForMember,
  subscribeExecutionsForTask,
  subscribeTaskById,
} from '@/services/tasksService';
import { activePalette } from '@/utils/activePalette';
import { formatHumanDate } from '@/utils/date';
import type { Combination, Execution, Group, GroupMember, Task } from '@/utils/types';

export default function GroupExecutionScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { groupId } = useLocalSearchParams<{ groupId?: string }>();
  const [group, setGroup] = useState<Group | null>(null);
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [task, setTask] = useState<Task | null>(null);
  const [combination, setCombination] = useState<Combination | null>(null);
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const today = new Date().toISOString().slice(0, 10);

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
    if (!group?.combinationId) {
      setCombination(null);
      return undefined;
    }
    return subscribeCombinationById(group.combinationId, setCombination);
  }, [group?.combinationId]);

  const linkedTaskId = group?.sharedTaskId ?? combination?.memberIds[0];

  useEffect(() => {
    if (!linkedTaskId) {
      setTask(null);
      return undefined;
    }
    return subscribeTaskById(linkedTaskId, (value) => setTask(value ?? null));
  }, [linkedTaskId]);

  useEffect(() => {
    if (!linkedTaskId) return undefined;
    return subscribeExecutionsForTask(linkedTaskId, setExecutions);
  }, [linkedTaskId]);

  const activeMembers = useMemo(
    () => members.filter((member) => member.status === 'active'),
    [members],
  );

  const alreadyDone = useMemo(() => {
    const done = new Set<string>();
    executions
      .filter((execution) => execution.date === today)
      .forEach((execution) => {
        if (execution.ownerEmail) done.add(execution.ownerEmail.toLowerCase());
        if (execution.ownerId) done.add(execution.ownerId);
      });
    return done;
  }, [executions, today]);

  const save = async () => {
    if (!linkedTaskId || !task || !group || saving) return;
    const entries = activeMembers
      .map((member) => ({
        member,
        raw: values[member.id]?.replace(',', '.').trim() ?? '',
      }))
      .filter((entry) => entry.raw !== '');
    if (!entries.length) {
      Alert.alert('Aucune participation', 'Saisissez au moins une valeur.');
      return;
    }
    setSaving(true);
    let combinationSessionId: string | undefined;
    try {
      if (group.combinationId) {
        const session = await startCombinationSession(group.combinationId, requireCurrentUser().uid);
        combinationSessionId = session.id;
      }
      for (const entry of entries) {
        await saveExecutionForMember(linkedTaskId, entry.member, {
          date: today,
          value: Number(entry.raw) || 0,
          status: 'done',
          trackingType: task.trackingType,
          createdAt: new Date().toISOString(),
          ...(combinationSessionId ? { sessionId: combinationSessionId } : {}),
        });
      }
      if (group.combinationId && combinationSessionId) {
        await closeCombinationSession(group.combinationId, combinationSessionId);
      }
      Alert.alert(
        'Participation enregistrée',
        `${entries.length} membre(s) enregistré(s) pour ${formatHumanDate(today)}.`,
      );
      setValues({});
      router.back();
    } catch (error) {
      Alert.alert(
        'Enregistrement impossible',
        error instanceof Error ? error.message : 'Réessayez.',
      );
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
  if (!group) {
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
          <Text style={styles.headerTitle}>Exécuter en groupe</Text>
          <Text style={styles.headerMeta}>{group.name}</Text>
        </View>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.hero}>
            <Text style={styles.eyebrow}>SESSION COLLECTIVE</Text>
            <Text style={styles.heroTitle}>{task?.title ?? 'Aucune Ling liée'}</Text>
            {group.combinationId ? <Text style={styles.heroHint}>Combinaison V2 · première Ling membre de la session</Text> : null}
            <Text style={styles.heroHint}>
              {formatHumanDate(today)} · Saisissez la participation de chaque membre.
            </Text>
          </View>

          {!linkedTaskId ? (
            <View style={styles.empty}>
              <Ionicons name="link-outline" size={24} color={activePalette.primary} />
              <Text style={styles.emptyText}>
                Liez d’abord une Ling au groupe dans les paramètres.
              </Text>
            </View>
          ) : (
            <>
              {activeMembers.map((member) => {
                const done =
                  (member.userId && alreadyDone.has(member.userId)) ||
                  alreadyDone.has(member.email.toLowerCase());
                return (
                  <View key={member.id} style={styles.memberRow}>
                    <View style={styles.avatar}>
                      <Text style={styles.avatarText}>
                        {(member.displayName || member.email).slice(0, 1).toUpperCase()}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.name} numberOfLines={1}>
                        {member.displayName || member.email}
                      </Text>
                      <Text style={styles.meta}>
                        {done ? 'Déjà pointé aujourd’hui' : 'Participation à saisir'}
                      </Text>
                    </View>
                    <TextInput
                      value={values[member.id] ?? ''}
                      onChangeText={(value) =>
                        setValues((current) => ({ ...current, [member.id]: value }))
                      }
                      placeholder={done ? '—' : `${task?.targetValue ?? 1}`}
                      placeholderTextColor={activePalette.textMuted}
                      keyboardType="decimal-pad"
                      editable={!done}
                      style={[styles.input, done && { opacity: 0.45 }]}
                    />
                  </View>
                );
              })}

              <Pressable
                onPress={save}
                disabled={saving}
                style={[styles.saveButton, saving && { opacity: 0.6 }]}
              >
                {saving ? (
                  <ActivityIndicator color={activePalette.primaryText} />
                ) : (
                  <>
                    <Ionicons name="checkmark-circle-outline" size={18} color={activePalette.primaryText} />
                    <Text style={styles.saveText}>Enregistrer la participation</Text>
                  </>
                )}
              </Pressable>
              <Text style={styles.hint}>
                Une exécution est créée dans la Ling source pour chaque membre. Le dashboard du groupe les agrège.
              </Text>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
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
  heroTitle: { color: activePalette.text, fontSize: 22, fontWeight: '800', marginTop: 3 },
  heroHint: { color: activePalette.textMuted, fontSize: 12, marginTop: 6 },
  memberRow: { alignItems: 'center', backgroundColor: activePalette.surface, borderColor: activePalette.border, borderRadius: 12, borderWidth: 1, flexDirection: 'row', gap: 8, minHeight: 58, paddingHorizontal: 10 },
  avatar: { alignItems: 'center', backgroundColor: activePalette.primaryContainer, borderRadius: 999, height: 32, justifyContent: 'center', width: 32 },
  avatarText: { color: activePalette.primary, fontSize: 12, fontWeight: '800' },
  name: { color: activePalette.text, fontSize: 12, fontWeight: '700' },
  meta: { color: activePalette.textMuted, fontSize: 12, marginTop: 1 },
  input: { backgroundColor: activePalette.surfaceSecondary, borderColor: activePalette.border, borderRadius: 9, borderWidth: 1, color: activePalette.text, fontSize: 20, fontWeight: '800', height: 60, minWidth: 64, paddingHorizontal: 9, textAlign: 'center' },
  saveButton: { alignItems: 'center', backgroundColor: activePalette.primary, borderRadius: 12, flexDirection: 'row', gap: 7, height: 50, justifyContent: 'center', marginTop: 8 },
  saveText: { color: activePalette.primaryText, fontSize: 12.5, fontWeight: '800' },
  hint: { color: activePalette.textMuted, fontSize: 12, lineHeight: 16, textAlign: 'center' },
  empty: { alignItems: 'center', backgroundColor: activePalette.surface, borderColor: activePalette.border, borderRadius: 12, borderWidth: 1, gap: 8, padding: 18 },
  emptyText: { color: activePalette.textSecondary, fontSize: 12, textAlign: 'center' },
});
