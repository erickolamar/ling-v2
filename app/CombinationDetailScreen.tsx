import { Ionicons } from '@expo/vector-icons';
import { openLingFiche } from '@/components/LingFicheSheet';
import { dashboardRoute } from '@/utils/lingActions';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { AliveCheck, AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { detachCombinationMember } from '@/services/combinationsService';
import { duplicateLing } from '@/services/tasksService';
import {
  deleteCombination,
  subscribeCombinationById,
  updateCombination,
} from '@/services/combinationsService';
import { subscribeAllExecutions, subscribeTasks } from '@/services/tasksService';
import { activePalette } from '@/utils/activePalette';
import { formatDuration, formatHumanDate } from '@/utils/date';
import {
  getExecutionEffectiveValue,
  getTrackingTypeLabel,
  type Combination,
  type CombinationReading,
  type Execution,
  type Task,
} from '@/utils/types';

function readingOf(tasks: Task[]): CombinationReading {
  if (tasks.length < 2) return 'heterogeneous';
  if (new Set(tasks.map((task) => task.trackingType)).size > 1) {
    return 'heterogeneous';
  }
  const units = new Set(
    tasks.map((task) =>
      task.trackingType === 'valeur_simple'
        ? (task.valueConfig.valueUnit || 'unités').trim().toLowerCase()
        : task.trackingType,
    ),
  );
  return units.size > 1 ? 'heterogeneous' : 'homogeneous';
}

function compact(value: number) {
  if (Math.abs(value) >= 1_000_000) return `${Math.round(value / 100_000) / 10}M`;
  if (Math.abs(value) >= 1_000) return `${Math.round(value / 100) / 10}k`;
  return `${Math.round(value * 100) / 100}`;
}

function openLing(router: ReturnType<typeof useRouter>, task: Task) {
  if (task.trackingType === 'rechute') {
    router.push({ pathname: '/RechuteScreen', params: { taskId: task.id } });
    return;
  }
  if (task.trackingType === 'valeur_simple') {
    router.push({ pathname: '/ValeurSimpleScreen', params: { taskId: task.id } });
    return;
  }
  openLingFiche(task.id);
}

export default function CombinationDetailScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { combinationId } = useLocalSearchParams<{ combinationId?: string }>();
  const [combination, setCombination] = useState<Combination | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [period, setPeriod] = useState<'all' | '7' | '30' | '90'>('all');
  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editMembers, setEditMembers] = useState<string[]>([]);
  const [editSaving, setEditSaving] = useState(false);
  const [memberAction, setMemberAction] = useState<Task | null>(null);
  const [memberBusy, setMemberBusy] = useState(false);

  useEffect(() => {
    if (!combinationId) {
      setLoading(false);
      return undefined;
    }
    const stopCombination = subscribeCombinationById(
      combinationId,
      (row) => {
        setCombination(row);
        setLoading(false);
      },
      (serviceError) => {
        setError(serviceError.message);
        setLoading(false);
      },
    );
    const stopTasks = subscribeTasks(setTasks, (serviceError) =>
      setError(serviceError.message), false, true,
    );
    const stopExecutions = subscribeAllExecutions(setExecutions, (serviceError) =>
      setError(serviceError.message),
    );
    return () => {
      stopCombination();
      stopTasks();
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
  const reading = readingOf(members);
  const memberIds = useMemo(() => new Set(members.map((task) => task.id)), [members]);
  const memberExecutions = useMemo(
    () =>
      executions
        .filter((execution) => memberIds.has(execution.taskId))
        .filter((execution) => {
          if (period === 'all') return true;
          const limit = new Date();
          limit.setDate(limit.getDate() - Number(period));
          return execution.date >= limit.toISOString().slice(0, 10);
        })
        .sort((left, right) =>
          `${right.date}${right.createdAt ?? ''}`.localeCompare(
            `${left.date}${left.createdAt ?? ''}`,
          ),
        ),
    [executions, memberIds, period],
  );

  const homogeneous = useMemo(() => {
    if (reading !== 'homogeneous') return null;
    const durationBased = members.every((task) =>
      ['chronometer', 'chronocompta'].includes(task.trackingType),
    );
    const valueOf = (execution: Execution) =>
      durationBased
        ? Math.max(0, execution.durationSeconds ?? 0)
        : getExecutionEffectiveValue(execution);
    const total = memberExecutions.reduce(
      (sum, execution) => sum + valueOf(execution),
      0,
    );
    const target = members.reduce(
      (sum, task) => sum + Math.max(0, task.targetValue ?? 0),
      0,
    );
    const sessions = memberExecutions.length;
    const contributions = members.map((task) => {
      const rows = memberExecutions.filter((execution) => execution.taskId === task.id);
      const value = rows.reduce((sum, execution) => sum + valueOf(execution), 0);
      return { task, value, sessions: rows.length };
    });
    const unit = durationBased
      ? 'temps'
      : members[0]?.trackingType === 'valeur_simple'
        ? members[0].valueConfig.valueUnit || 'unités'
        : members[0]?.trackingType === 'pointage'
          ? 'points'
          : members[0]?.trackingType === 'chronocompta'
            ? 'paliers'
            : 'unités';
    return {
      total,
      target,
      sessions,
      percent: target > 0 ? Math.min(100, Math.round((total / target) * 100)) : null,
      contributions,
      unit,
      durationBased,
      valueOf,
    };
  }, [memberExecutions, members, reading]);

  const legacyExecutions = combination?.taskId
    ? executions.filter((execution) => execution.taskId === combination.taskId)
    : [];
  const legacyTotal = legacyExecutions.reduce((sum, execution) => sum + getExecutionEffectiveValue(execution), 0);

  const openEdit = () => {
    if (!combination) return;
    setEditName(combination.name);
    setEditDescription(combination.description);
    setEditMembers(combination.memberIds);
    setEditOpen(true);
  };

  const saveEdit = async () => {
    if (!combination || editSaving) return;
    setEditSaving(true);
    try {
      await updateCombination(combination.id, {
        name: editName,
        description: editDescription,
        memberIds: editMembers,
      });
      setEditOpen(false);
    } catch (serviceError) {
      Alert.alert(
        'Modification impossible',
        serviceError instanceof Error ? serviceError.message : 'Réessayez.',
      );
    } finally {
      setEditSaving(false);
    }
  };

  const remove = () => {
    if (!combination) return;
    Alert.alert(
      'Supprimer la combinaison ?',
      'Les Ling sources et leurs exécutions seront conservées.',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteCombination(combination.id);
              router.back();
            } catch (serviceError) {
              Alert.alert(
                'Suppression impossible',
                serviceError instanceof Error ? serviceError.message : 'Réessayez.',
              );
            }
          },
        },
      ],
    );
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={activePalette.primary} />
      </View>
    );
  }
  if (!combination) {
    return (
      <View style={styles.center}>
        <Text style={{ color: activePalette.textSecondary }}>
          {error ?? 'Combinaison introuvable.'}
        </Text>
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
          <Text style={styles.headerTitle} numberOfLines={1}>{combination.name}</Text>
          <Text style={styles.headerSubtitle}>
            {members.length} Ling · {reading === 'homogeneous' ? 'homogène' : 'hétérogène'}
          </Text>
        </View>
        <Pressable
          onPress={() =>
            router.push({
              pathname: '/CombinationStructureScreen',
              params: { combinationId: combination.id },
            } as never)
          }
          style={styles.headerButton}
        >
          <Ionicons name="git-branch-outline" size={19} color={activePalette.primary} />
        </Pressable>
        <Pressable
          onPress={() =>
            router.push({
              pathname: '/CombinationReportsScreen',
              params: { combinationId: combination.id },
            })
          }
          style={styles.headerButton}
        >
          <Ionicons name="document-text-outline" size={19} color={activePalette.textSecondary} />
        </Pressable>
        <Pressable onPress={openEdit} style={styles.headerButton}>
          <Ionicons name="create-outline" size={19} color={activePalette.textSecondary} />
        </Pressable>
        <Pressable onPress={remove} style={styles.headerButton}>
          <Ionicons name="trash-outline" size={19} color={activePalette.textSecondary} />
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 28 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.periodRow}>
          {([
            ['all', 'Tout'],
            ['7', '7 j'],
            ['30', '30 j'],
            ['90', '90 j'],
          ] as const).map(([value, label]) => (
            <Pressable
              key={value}
              onPress={() => setPeriod(value)}
              style={[styles.periodChip, period === value && styles.periodChipActive]}
            >
              <Text style={[styles.periodChipText, period === value && styles.periodChipTextActive]}>
                {label}
              </Text>
            </Pressable>
          ))}
        </View>

        {homogeneous ? (
          <View style={styles.hero}>
            <Text style={styles.heroEyebrow}>VALEUR CONSOLIDÉE</Text>
            <View style={styles.heroValueRow}>
              <Text style={styles.heroValue}>
                {homogeneous.durationBased
                  ? formatDuration(homogeneous.total)
                  : compact(homogeneous.total)}
              </Text>
              {!homogeneous.durationBased ? (
                <Text style={styles.heroUnit}>{homogeneous.unit}</Text>
              ) : null}
            </View>
            <Text style={styles.heroMeta}>
              {homogeneous.sessions} séance{homogeneous.sessions > 1 ? 's' : ''} ·{' '}
              {members.length} Ling contributrices
            </Text>
            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  { width: `${homogeneous.percent ?? 0}%` },
                ]}
              />
            </View>
            <View style={styles.heroFooter}>
              <Text style={styles.heroFooterText}>
                Objectif {homogeneous.durationBased ? formatDuration(homogeneous.target) : `${compact(homogeneous.target)} ${homogeneous.unit}`}
              </Text>
              <Text style={styles.heroPercent}>
                {homogeneous.percent != null ? `${homogeneous.percent} %` : 'Non applicable'}
              </Text>
            </View>
          </View>
        ) : (
          <View style={styles.hero}>
            <Text style={styles.heroEyebrow}>LECTURE TRANSVERSALE</Text>
            <Text style={styles.heroValue}>{members.length} Ling</Text>
            <Text style={styles.heroMeta}>
              {memberExecutions.length} exécution{memberExecutions.length > 1 ? 's' : ''} · unités séparées
            </Text>
            <Text style={styles.heteroHint}>
              Aucun total global n’est calculé. Chaque Ling garde sa valeur, son unité et son rythme.
            </Text>
          </View>
        )}

        {legacyExecutions.length ? (
          <View style={styles.legacyCard}>
            <Ionicons name="archive-outline" size={16} color={activePalette.primary} />
            <View style={{ flex: 1 }}>
              <Text style={styles.legacyTitle}>Non détaillé · {legacyExecutions.length} valeur(s)</Text>
              <Text style={styles.legacyText}>Anciennes valeurs de la Ling mère, conservées sans répartition inventée.</Text>
            </View>
            <Text style={styles.legacyValue}>{compact(legacyTotal)}</Text>
          </View>
        ) : null}

        <Text style={styles.sectionTitle}>Contributions</Text>
        <View style={styles.memberList}>
          {members.map((task) => {
            const rows = memberExecutions.filter((execution) => execution.taskId === task.id);
            const durationBased = ['chronometer', 'chronocompta'].includes(task.trackingType);
            const value = rows.reduce(
              (sum, execution) =>
                sum + (durationBased
                  ? Math.max(0, execution.durationSeconds ?? 0)
                  : getExecutionEffectiveValue(execution)),
              0,
            );
            const percent =
              task.targetValue > 0
                ? Math.min(100, Math.round((value / task.targetValue) * 100))
                : null;
            return (
              <Pressable key={task.id} onPress={() => openLing(router, task)} style={styles.memberRow}>
                <View style={styles.memberIcon}>
                  <Ionicons name="pulse-outline" size={17} color={activePalette.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.memberTitle} numberOfLines={1}>{task.title}</Text>
                  <Text style={styles.memberMeta}>
                    {getTrackingTypeLabel(task.trackingType)} · {rows.length} séance{rows.length > 1 ? 's' : ''}
                  </Text>
                </View>
                <View style={styles.memberValueWrap}>
                  <Text style={styles.memberValue}>
                    {durationBased ? formatDuration(value) : compact(value)}
                    {!durationBased && task.trackingType === 'valeur_simple'
                      ? ` ${task.valueConfig.valueUnit || ''}`
                      : ''}
                  </Text>
                  <Text style={styles.memberPercent}>{percent != null ? `${percent} %` : '—'}</Text>
                </View>
                <Pressable
                  onPress={(event) => {
                    event.stopPropagation?.();
                    setMemberAction(task);
                  }}
                  hitSlop={8}
                  accessibilityLabel={`Actions ${task.title}`}
                  style={styles.memberMenu}
                >
                  <Ionicons name="ellipsis-horizontal" size={15} color={activePalette.textMuted} />
                </Pressable>
                <Ionicons name="chevron-forward" size={15} color={activePalette.textMuted} />
              </Pressable>
            );
          })}
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Historique consolidé</Text>
          <Text style={styles.sectionMeta}>{memberExecutions.length} entrées</Text>
        </View>
        <View style={styles.history}>
          {memberExecutions.length === 0 ? (
            <Text style={styles.emptyText}>Aucune exécution dans les Ling sources.</Text>
          ) : (
            memberExecutions.slice(0, 30).map((execution) => {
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
                  style={styles.historyRow}
                >
                  <View style={styles.historyDate}>
                    <Text style={styles.historyDay}>
                      {new Date(`${execution.date}T12:00:00`).getDate()}
                    </Text>
                    <Text style={styles.historyMonth}>
                      {new Date(`${execution.date}T12:00:00`).toLocaleDateString('fr-FR', {
                        month: 'short',
                      })}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.historyTitle} numberOfLines={1}>
                      {task?.title ?? 'Ling'}
                    </Text>
                    <Text style={styles.historyMeta}>
                      {formatHumanDate(execution.date)} · {getTrackingTypeLabel(execution.trackingType)}
                    </Text>
                  </View>
                  <Text style={styles.historyValue}>
                    {['chronometer', 'chronocompta'].includes(execution.trackingType)
                      ? formatDuration(execution.durationSeconds ?? 0)
                      : compact(getExecutionEffectiveValue(execution))}
                  </Text>
                  <Ionicons name="chevron-forward" size={14} color={activePalette.textMuted} />
                </Pressable>
              );
            })
          )}
        </View>

        <Text style={styles.footerNote}>
          Données calculées à la lecture. Aucune Ling source n’est modifiée.
        </Text>
      </ScrollView>

      <Modal visible={editOpen} transparent animationType="slide" onRequestClose={() => setEditOpen(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.overlay}>
          <Pressable style={styles.backdrop} onPress={() => setEditOpen(false)} />
          <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Modifier la combinaison</Text>
            <Text style={styles.fieldLabel}>Nom</Text>
            <TextInput value={editName} onChangeText={setEditName} style={styles.input} placeholderTextColor={activePalette.textMuted} />
            <Text style={styles.fieldLabel}>Description</Text>
            <TextInput
              value={editDescription}
              onChangeText={setEditDescription}
              style={[styles.input, { minHeight: 56, textAlignVertical: 'top' }]}
              multiline
              placeholderTextColor={activePalette.textMuted}
            />
            <Text style={styles.fieldLabel}>Ling membres</Text>
            <ScrollView style={{ maxHeight: 230 }} nestedScrollEnabled>
              {tasks.map((task) => {
                const checked = editMembers.includes(task.id);
                return (
                  <Pressable
                    key={task.id}
                    onPress={() =>
                      setEditMembers((current) =>
                        current.includes(task.id)
                          ? current.filter((id) => id !== task.id)
                          : [...current, task.id],
                      )
                    }
                    style={styles.taskRow}
                  >
                    <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
                      {checked ? <AliveCheck size={13} color={activePalette.primaryText} /> : null}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.taskTitle} numberOfLines={1}>{task.title}</Text>
                      <Text style={styles.taskMeta}>{getTrackingTypeLabel(task.trackingType)}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
            <View style={styles.sheetActions}>
              <Pressable onPress={() => setEditOpen(false)} style={styles.cancelButton}>
                <Text style={styles.cancelText}>Annuler</Text>
              </Pressable>
              <Pressable onPress={saveEdit} disabled={editSaving} style={styles.saveButton}>
                {editSaving ? <ActivityIndicator color={activePalette.primaryText} /> : <Text style={styles.saveText}>Enregistrer</Text>}
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal visible={Boolean(memberAction)} transparent animationType="slide" onRequestClose={() => setMemberAction(null)}>
        <View style={styles.overlay}>
          <Pressable style={styles.backdrop} onPress={() => setMemberAction(null)} />
          <View style={styles.sheet}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>{memberAction?.title}</Text>
            <Text style={styles.sheetSubtitle}>Sous-Ling · {memberAction ? getTrackingTypeLabel(memberAction.trackingType) : ''}</Text>
            <Pressable
              onPress={() => {
                if (!memberAction) return;
                setMemberAction(null);
                openLing(router, memberAction);
              }}
              style={styles.memberActionRow}
            >
              <Ionicons name="open-outline" size={17} color={activePalette.primary} />
              <Text style={styles.memberActionText}>Ouvrir la Ling</Text>
            </Pressable>
            <Pressable
              onPress={async () => {
                if (!memberAction || memberBusy) return;
                setMemberBusy(true);
                try {
                  const copy = await duplicateLing(memberAction);
                  setMemberAction(null);
                  Alert.alert('Ling dupliquée', `« ${copy.title} » a été créée sans copier l’historique.`);
                } catch (error) {
                  Alert.alert('Duplication impossible', error instanceof Error ? error.message : 'Réessayez.');
                } finally {
                  setMemberBusy(false);
                }
              }}
              style={styles.memberActionRow}
            >
              <Ionicons name="copy-outline" size={17} color={activePalette.primary} />
              <Text style={styles.memberActionText}>Dupliquer cette Ling</Text>
            </Pressable>
            <Pressable
              onPress={async () => {
                if (!memberAction || !combination || memberBusy) return;
                setMemberBusy(true);
                try {
                  await detachCombinationMember(combination.id, memberAction.id);
                  setMemberAction(null);
                  Alert.alert('Ling détachée', 'La Ling existe toujours indépendamment de la combinaison.');
                } catch (error) {
                  Alert.alert('Détachement impossible', error instanceof Error ? error.message : 'Réessayez.');
                } finally {
                  setMemberBusy(false);
                }
              }}
              style={styles.memberActionRow}
            >
              <Ionicons name="unlink-outline" size={17} color={activePalette.danger} />
              <Text style={[styles.memberActionText, { color: activePalette.danger }]}>Détacher de la combinaison</Text>
            </Pressable>
            <Pressable onPress={() => setMemberAction(null)} style={styles.memberCancel}><Text style={styles.memberCancelText}>Annuler</Text></Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  legacyCard: { alignItems: 'center', backgroundColor: activePalette.surface, borderColor: activePalette.border, borderRadius: 11, borderWidth: 1, flexDirection: 'row', gap: 8, padding: 10 },
  legacyTitle: { color: activePalette.text, fontSize: 12, fontWeight: '800' },
  legacyText: { color: activePalette.textMuted, fontSize: 12, lineHeight: 16, marginTop: 1 },
  legacyValue: { color: activePalette.primary, fontSize: 12, fontWeight: '900' },

  memberMenu: { alignItems: 'center', height: 28, justifyContent: 'center', width: 24 },
  sheetSubtitle: { color: activePalette.textMuted, fontSize: 12, marginBottom: 8 },
  memberActionRow: { alignItems: 'center', borderTopColor: activePalette.borderLight, borderTopWidth: 1, flexDirection: 'row', gap: 8, paddingVertical: 11 },
  memberActionText: { color: activePalette.text, flex: 1, fontSize: 12, fontWeight: '700' },
  memberCancel: { alignItems: 'center', borderColor: activePalette.border, borderRadius: 9, borderWidth: 1, marginTop: 4, paddingVertical: 10 },
  memberCancelText: { color: activePalette.textSecondary, fontSize: 12, fontWeight: '700' },

  root: { backgroundColor: activePalette.background, flex: 1 },
  center: { alignItems: 'center', backgroundColor: activePalette.background, flex: 1, justifyContent: 'center' },
  header: { alignItems: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 10, paddingBottom: 6 },
  headerButton: { alignItems: 'center', height: 42, justifyContent: 'center', width: 42 },
  headerTitle: { color: activePalette.text, fontSize: 18, fontWeight: '800' },
  headerSubtitle: { color: activePalette.textSecondary, fontSize: 12, marginTop: 1 },
  content: { gap: 10, paddingHorizontal: 16, paddingTop: 4 },
  hero: {
    backgroundColor: activePalette.primaryContainer,
    borderColor: activePalette.border,
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
  },
  heroEyebrow: { color: activePalette.primary, fontSize: 12, fontWeight: '800', letterSpacing: 1.8 },
  heroValueRow: { alignItems: 'baseline', flexDirection: 'row', gap: 6, marginTop: 4 },
  heroValue: { color: activePalette.text, fontSize: 40, fontWeight: '900', letterSpacing: -1, marginTop: 4 },
  heroUnit: { color: activePalette.textSecondary, fontSize: 13 },
  heroMeta: { color: activePalette.textSecondary, fontSize: 12, marginTop: 2 },
  heteroHint: { color: activePalette.textMuted, fontSize: 12, lineHeight: 16, marginTop: 8 },
  progressTrack: {
    backgroundColor: activePalette.surfaceSecondary,
    borderRadius: 99,
    height: 7,
    marginTop: 12,
    overflow: 'hidden',
  },
  progressFill: { backgroundColor: activePalette.primary, borderRadius: 99, height: 7 },
  heroFooter: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 7 },
  heroFooterText: { color: activePalette.textSecondary, fontSize: 12 },
  heroPercent: { color: activePalette.primary, fontSize: 12, fontWeight: '800' },
  periodRow: { flexDirection: "row", gap: 6, paddingVertical: 2 },
  periodChip: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 99,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  periodChipActive: { backgroundColor: activePalette.primaryContainer, borderColor: activePalette.primary },
  periodChipText: { color: activePalette.textSecondary, fontSize: 12, fontWeight: "600" },
  periodChipTextActive: { color: activePalette.primary, fontWeight: "800" },
  overlay: { flex: 1, justifyContent: "flex-end" },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.58)" },
  sheet: {
    backgroundColor: activePalette.surface,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    maxHeight: "92%",
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  sheetHandle: { alignSelf: "center", backgroundColor: activePalette.textMuted, borderRadius: 99, height: 4, marginBottom: 10, width: 38 },
  sheetTitle: { color: activePalette.text, fontSize: 20, fontWeight: "800", marginBottom: 4 },
  fieldLabel: { color: activePalette.textSecondary, fontSize: 12, marginBottom: 4, marginTop: 10 },
  input: {
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 11,
    borderWidth: 1,
    color: activePalette.text,
    minHeight: 60,
    paddingHorizontal: 11,
    paddingVertical: 8, fontSize: 20, fontWeight: '700', },
  taskRow: {
    alignItems: "center",
    borderBottomColor: activePalette.borderLight,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    gap: 8,
    minHeight: 42,
    paddingHorizontal: 4,
  },
  taskTitle: { color: activePalette.text, fontSize: 12, fontWeight: "700" },
  taskMeta: { color: activePalette.textMuted, fontSize: 12 },
  checkbox: {
    alignItems: "center",
    borderColor: activePalette.border,
    borderRadius: 6,
    borderWidth: 1,
    height: 20,
    justifyContent: "center",
    width: 20,
  },
  checkboxChecked: { backgroundColor: activePalette.primary, borderColor: activePalette.primary },
  sheetActions: { flexDirection: "row", gap: 8, marginTop: 12 },
  cancelButton: {
    alignItems: "center",
    borderColor: activePalette.border,
    borderRadius: 11,
    borderWidth: 1,
    flex: 1,
    height: 46,
    justifyContent: "center",
  },
  cancelText: { color: activePalette.text, fontSize: 12, fontWeight: "700" },
  saveButton: {
    alignItems: "center",
    backgroundColor: activePalette.primary,
    borderRadius: 11,
    flex: 1,
    height: 46,
    justifyContent: "center",
  },
  saveText: { color: activePalette.primaryText, fontSize: 12, fontWeight: "800" },
  sectionTitle: { color: activePalette.text, fontSize: 18, fontWeight: '800', marginTop: 10 },
  sectionHeader: { alignItems: 'baseline', flexDirection: 'row', justifyContent: 'space-between' },
  sectionMeta: { color: activePalette.textMuted, fontSize: 12 },
  memberList: { gap: 7 },
  memberRow: {
    alignItems: 'center',
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    minHeight: 58,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  memberIcon: {
    alignItems: 'center',
    backgroundColor: activePalette.primaryContainer,
    borderRadius: 999,
    height: 34,
    justifyContent: 'center',
    width: 34,
  },
  memberTitle: { color: activePalette.text, fontSize: 12.5, fontWeight: '700' },
  memberMeta: { color: activePalette.textMuted, fontSize: 12, marginTop: 1 },
  memberValueWrap: { alignItems: 'flex-end' },
  memberValue: { color: activePalette.text, fontSize: 12.5, fontWeight: '800' },
  memberPercent: { color: activePalette.primary, fontSize: 12, marginTop: 1 },
  history: { gap: 6 },
  historyRow: {
    alignItems: 'center',
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 9,
    minHeight: 52,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  historyDate: { alignItems: 'center', width: 30 },
  historyDay: { color: activePalette.text, fontSize: 16, fontWeight: '800' },
  historyMonth: { color: activePalette.textMuted, fontSize: 12, textTransform: 'uppercase' },
  historyTitle: { color: activePalette.text, fontSize: 12, fontWeight: '700' },
  historyMeta: { color: activePalette.textMuted, fontSize: 12, marginTop: 1 },
  historyValue: { color: activePalette.primary, fontSize: 12, fontWeight: '800' },
  emptyText: { color: activePalette.textSecondary, fontSize: 12 },
  footerNote: { color: activePalette.textMuted, fontSize: 12, lineHeight: 16, marginTop: 8, textAlign: 'center' },
});
