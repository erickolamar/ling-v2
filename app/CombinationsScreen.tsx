import { Ionicons } from '@expo/vector-icons';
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

import {
  createCombination,
  subscribeCombinations,
} from '@/services/combinationsService';
import { subscribeTasks } from '@/services/tasksService';
import { activePalette } from '@/utils/activePalette';
import {
  getTrackingTypeLabel,
  type Combination,
  type CombinationReading,
  type Task,
} from '@/utils/types';

function readingOf(tasks: Task[]): CombinationReading {
  if (tasks.length < 2) return 'heterogeneous';
  const types = new Set(tasks.map((task) => task.trackingType));
  if (types.size > 1) return 'heterogeneous';
  const units = new Set(
    tasks.map((task) =>
      task.trackingType === 'valeur_simple'
        ? (task.valueConfig.valueUnit || 'unités').trim().toLowerCase()
        : task.trackingType,
    ),
  );
  return units.size > 1 ? 'heterogeneous' : 'homogeneous';
}

export default function CombinationsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { primaryTaskId, smartCreate, smartName, smartDescription, smartTaskIds } = useLocalSearchParams<{
    primaryTaskId?: string;
    smartCreate?: string;
    smartName?: string;
    smartDescription?: string;
    smartTaskIds?: string;
  }>();
  const [combinations, setCombinations] = useState<Combination[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [relationMode, setRelationMode] = useState<'independence' | 'contribution' | 'performance'>('independence');
  const [sessionMode, setSessionMode] = useState<'none' | 'together' | 'successive'>('none');

  useEffect(() => {
    const stopCombinations = subscribeCombinations(
      (rows) => {
        setCombinations(rows);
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
    return () => {
      stopCombinations();
      stopTasks();
    };
  }, []);

  useEffect(() => {
    if (!smartCreate || !tasks.length) return;
    let ids: string[] = [];
    try {
      const parsed = JSON.parse(smartTaskIds ?? '[]');
      if (Array.isArray(parsed)) ids = parsed.filter((id): id is string => typeof id === 'string');
    } catch {
      ids = [];
    }
    setSelected(ids);
    if (smartName) setName(smartName);
    if (smartDescription) setDescription(smartDescription);
    setCreateOpen(true);
  }, [smartCreate, smartDescription, smartName, smartTaskIds, tasks.length]);

  useEffect(() => {
    if (!primaryTaskId || !tasks.length) return;
    setSelected((current) => (current.includes(primaryTaskId) ? current : [primaryTaskId, ...current]));
    setCreateOpen(true);
  }, [primaryTaskId, tasks.length]);

  const tasksById = useMemo(
    () => new Map(tasks.map((task) => [task.id, task])),
    [tasks],
  );
  const selectedTasks = selected
    .map((id) => tasksById.get(id))
    .filter((task): task is Task => Boolean(task));
  const detectedReading = readingOf(selectedTasks);
  const filteredTasks = tasks.filter((task) =>
    `${task.title} ${getTrackingTypeLabel(task.trackingType)}`
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );

  const toggle = (taskId: string) => {
    setSelected((current) =>
      current.includes(taskId)
        ? current.filter((id) => id !== taskId)
        : [...current, taskId],
    );
  };

  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const id = await createCombination({
        name,
        description,
        memberIds: selected,
        primaryTaskId: primaryTaskId || (relationMode==='independence'&&sessionMode==='none'?undefined:selected[0]),
        relationMode,
        sessionMode,
      });
      setCreateOpen(false);
      setName('');
      setDescription('');
      setSelected([]);
      router.push({ pathname: '/CombinationDetailScreen', params: { combinationId: id } });
    } catch (serviceError) {
      Alert.alert(
        'Création impossible',
        serviceError instanceof Error ? serviceError.message : 'Réessayez.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={[styles.root, { paddingTop: Math.max(insets.top, 8) }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.headerButton}>
          <Ionicons name="chevron-back" size={22} color={activePalette.text} />
        </Pressable>
        <Text style={styles.headerTitle}>Combinaisons</Text>
        <Pressable onPress={() => setCreateOpen(true)} style={styles.addButton}>
          <Ionicons name="add" size={21} color={activePalette.primaryText} />
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 28 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.hero}>
          <Text style={styles.heroEyebrow}>LECTURE COMMUNE</Text>
          <Text style={styles.heroValue}>{combinations.length}</Text>
          <Text style={styles.heroLabel}>
            combinaison{combinations.length > 1 ? 's' : ''} · aucune Ling modifiée
          </Text>
          <Text style={styles.heroHint}>
            Regroupez des Ling pour lire ensemble leurs historiques et résultats.
          </Text>
        </View>

        {loading ? (
          <ActivityIndicator color={activePalette.primary} style={{ marginTop: 24 }} />
        ) : error ? (
          <Text style={styles.errorText}>{error}</Text>
        ) : combinations.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="layers-outline" size={28} color={activePalette.primary} />
            <Text style={styles.emptyTitle}>Aucune combinaison</Text>
            <Text style={styles.emptyText}>
              Sélectionnez au moins deux Ling existantes. Elles gardent leurs données et leurs droits.
            </Text>
            <Pressable onPress={() => setCreateOpen(true)} style={styles.primaryButton}>
              <Text style={styles.primaryButtonText}>Créer une combinaison</Text>
            </Pressable>
          </View>
        ) : (
          combinations.map((combination) => {
            const members = combination.memberIds
              .map((id) => tasksById.get(id))
              .filter((task): task is Task => Boolean(task));
            const reading = readingOf(members);
            return (
              <Pressable
                key={combination.id}
                onPress={() =>
                  router.push({
                    pathname: '/CombinationDetailScreen',
                    params: { combinationId: combination.id },
                  })
                }
                style={styles.card}
              >
                <View style={styles.cardTop}>
                  <View style={styles.cardIcon}>
                    <Ionicons name="layers-outline" size={20} color={activePalette.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>{combination.name}</Text>
                    <Text style={styles.cardMeta}>
                      {members.length} Ling ·{' '}
                      {reading === 'homogeneous' ? 'homogène' : 'hétérogène'}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={activePalette.textMuted} />
                </View>
                {combination.description ? (
                  <Text style={styles.cardDescription}>{combination.description}</Text>
                ) : null}
                <View style={styles.memberChips}>
                  {members.slice(0, 4).map((task) => (
                    <View key={task.id} style={styles.memberChip}>
                      <Text numberOfLines={1} style={styles.memberChipText}>
                        {task.title}
                      </Text>
                    </View>
                  ))}
                  {members.length > 4 ? (
                    <Text style={styles.memberMore}>+{members.length - 4}</Text>
                  ) : null}
                </View>
              </Pressable>
            );
          })
        )}
      </ScrollView>

      <Modal visible={createOpen} transparent animationType="slide" onRequestClose={() => setCreateOpen(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.overlay}
        >
          <Pressable style={styles.backdrop} onPress={() => setCreateOpen(false)} />
          <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetTitle}>Nouvelle combinaison</Text>
                <Text style={styles.sheetSubtitle}>Nommer, choisir, vérifier.</Text>
              </View>
              <Pressable onPress={() => setCreateOpen(false)}>
                <Ionicons name="close" size={22} color={activePalette.textSecondary} />
              </Pressable>
            </View>

            <Text style={styles.fieldLabel}>Nom</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Ma vie de prière"
              placeholderTextColor={activePalette.textMuted}
              style={styles.input}
            />
            <Text style={styles.fieldLabel}>Description facultative</Text>
            <TextInput
              value={description}
              onChangeText={setDescription}
              placeholder="Ce que cette combinaison rassemble"
              placeholderTextColor={activePalette.textMuted}
              style={[styles.input, styles.descriptionInput]}
              multiline
            />

            <View style={styles.pickerHeader}>
              <Text style={styles.fieldLabel}>Ling à regrouper</Text>
              <Text style={styles.selectionCount}>{selected.length} sélectionnée{selected.length > 1 ? 's' : ''}</Text>
            </View>
            <View style={styles.searchRow}>
              <Ionicons name="search-outline" size={16} color={activePalette.textMuted} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Rechercher une Ling"
                placeholderTextColor={activePalette.textMuted}
                style={styles.searchInput}
              />
            </View>
            <ScrollView style={styles.taskList} nestedScrollEnabled>
              {filteredTasks.map((task) => {
                const checked = selected.includes(task.id);
                return (
                  <Pressable
                    key={task.id}
                    onPress={() => {
                      if (task.id === primaryTaskId) return;
                      toggle(task.id);
                    }}
                    style={[styles.taskRow, checked && styles.taskRowChecked]}
                  >
                    <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
                      {checked ? (
                        <AliveCheck size={13} color={activePalette.primaryText} />
                      ) : null}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.taskTitle} numberOfLines={1}>{task.title}</Text>
                      <Text style={styles.taskMeta}>
                        {getTrackingTypeLabel(task.trackingType)}
                        {task.id === primaryTaskId ? ' · Ling de référence' : ''}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
            <View style={styles.readingNote}>
              <Ionicons
                name={detectedReading === 'homogeneous' ? 'git-merge-outline' : 'git-branch-outline'}
                size={16}
                color={activePalette.primary}
              />
              <Text style={styles.readingText}>
                {selected.length < 2
                  ? 'Sélectionnez au moins deux Ling.'
                  : detectedReading === 'homogeneous'
                    ? 'Lecture homogène : les historiques peuvent être empilés.'
                    : 'Lecture hétérogène : les valeurs restent séparées, aucun total inventé.'}
              </Text>
            </View>
            <Text style={styles.optionLabel}>Relation des valeurs</Text>
            <View style={styles.optionRow}>
              {([
                ['independence', 'Indépendantes'],
                ['contribution', 'Contribution'],
                ['performance', 'Performance'],
              ] as const).map(([value, label]) => (
                <Pressable key={value} onPress={() => setRelationMode(value)} style={[styles.optionChip, relationMode === value && styles.optionChipActive]}>
                  <Text style={[styles.optionChipText, relationMode === value && styles.optionChipTextActive]}>{label}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.optionLabel}>Session commune</Text>
            <View style={styles.optionRow}>
              {([
                ['none', 'Aucune'],
                ['together', 'Ensemble'],
                ['successive', 'Successive'],
              ] as const).map(([value, label]) => (
                <Pressable key={value} onPress={() => setSessionMode(value)} style={[styles.optionChip, sessionMode === value && styles.optionChipActive]}>
                  <Text style={[styles.optionChipText, sessionMode === value && styles.optionChipTextActive]}>{label}</Text>
                </Pressable>
              ))}
            </View>

            <Pressable
              onPress={save}
              disabled={saving || selected.length < 2 || !name.trim()}
              style={[
                styles.primaryButton,
                (saving || selected.length < 2 || !name.trim()) && { opacity: 0.5 },
              ]}
            >
              {saving ? (
                <ActivityIndicator color={activePalette.primaryText} />
              ) : (
                <Text style={styles.primaryButtonText}>Créer la combinaison</Text>
              )}
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: activePalette.background, flex: 1 },
  header: { alignItems: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 10 },
  headerButton: { alignItems: 'center', height: 42, justifyContent: 'center', width: 42 },
  headerTitle: { color: activePalette.text, flex: 1, fontSize: 19, fontWeight: '800' },
  addButton: {
    alignItems: 'center',
    backgroundColor: activePalette.primary,
    borderRadius: 999,
    height: 38,
    justifyContent: 'center',
    width: 38,
  },
  content: { gap: 10, paddingHorizontal: 16, paddingTop: 6 },
  hero: {
    backgroundColor: activePalette.primaryContainer,
    borderColor: activePalette.border,
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
  },
  heroEyebrow: { color: activePalette.primary, fontSize: 12, fontWeight: '800', letterSpacing: 1.8 },
  heroValue: { color: activePalette.text, fontSize: 44, fontWeight: '900', marginTop: 4 },
  heroLabel: { color: activePalette.textSecondary, fontSize: 12 },
  heroHint: { color: activePalette.textMuted, fontSize: 12, lineHeight: 16, marginTop: 8 },
  card: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 16,
    borderWidth: 1,
    gap: 8,
    padding: 13,
  },
  cardTop: { alignItems: 'center', flexDirection: 'row', gap: 9 },
  cardIcon: {
    alignItems: 'center',
    backgroundColor: activePalette.primaryContainer,
    borderRadius: 999,
    height: 38,
    justifyContent: 'center',
    width: 38,
  },
  cardTitle: { color: activePalette.text, fontSize: 15, fontWeight: '800' },
  cardMeta: { color: activePalette.textSecondary, fontSize: 12, marginTop: 1 },
  cardDescription: { color: activePalette.textSecondary, fontSize: 12, lineHeight: 17 },
  memberChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  memberChip: {
    backgroundColor: activePalette.surfaceSecondary,
    borderRadius: 99,
    maxWidth: '48%',
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  memberChipText: { color: activePalette.textSecondary, fontSize: 12 },
  memberMore: { color: activePalette.textMuted, fontSize: 12, paddingVertical: 4 },
  emptyCard: {
    alignItems: 'center',
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 16,
    borderWidth: 1,
    gap: 8,
    padding: 22,
  },
  emptyTitle: { color: activePalette.text, fontSize: 17, fontWeight: '800' },
  emptyText: { color: activePalette.textSecondary, fontSize: 12, lineHeight: 18, textAlign: 'center' },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: activePalette.primary,
    borderRadius: 12,
    height: 48,
    justifyContent: 'center',
    marginTop: 4,
    paddingHorizontal: 16,
  },
  primaryButtonText: { color: activePalette.primaryText, fontSize: 13, fontWeight: '800' },
  errorText: { color: activePalette.danger, fontSize: 12, marginTop: 20 },
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.58)' },
  sheet: {
    backgroundColor: activePalette.surface,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    maxHeight: '92%',
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  sheetHandle: { alignSelf: 'center', backgroundColor: activePalette.textMuted, borderRadius: 99, height: 4, marginBottom: 10, width: 38 },
  sheetHeader: { alignItems: 'center', flexDirection: 'row', gap: 8, marginBottom: 4 },
  sheetTitle: { color: activePalette.text, fontSize: 20, fontWeight: '800' },
  sheetSubtitle: { color: activePalette.textSecondary, fontSize: 12, marginTop: 1 },
  fieldLabel: { color: activePalette.textSecondary, fontSize: 12, marginBottom: 4, marginTop: 10 },
  input: {
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 11,
    borderWidth: 1,
    color: activePalette.text,
    minHeight: 60,
    paddingHorizontal: 11,
    paddingVertical: 9, fontSize: 20, fontWeight: '700', },
  descriptionInput: { minHeight: 60, textAlignVertical: 'top', fontSize: 20, fontWeight: '700', },
  pickerHeader: { alignItems: 'baseline', flexDirection: 'row', justifyContent: 'space-between' },
  selectionCount: { color: activePalette.primary, fontSize: 12, fontWeight: '700' },
  searchRow: {
    alignItems: 'center',
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: activePalette.border,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 6,
    marginBottom: 6,
    minHeight: 38,
    paddingHorizontal: 9,
  },
  searchInput: { color: activePalette.text, flex: 1, fontSize: 20, paddingVertical: 0, fontWeight: '700', minHeight: 60, },
  taskList: { maxHeight: 230 },
  taskRow: {
    alignItems: 'center',
    borderBottomColor: activePalette.borderLight,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    gap: 9,
    minHeight: 44,
    paddingHorizontal: 4,
  },
  taskRowChecked: { backgroundColor: activePalette.primaryContainer },
  checkbox: {
    alignItems: 'center',
    borderColor: activePalette.border,
    borderRadius: 6,
    borderWidth: 1,
    height: 20,
    justifyContent: 'center',
    width: 20,
  },
  checkboxChecked: { backgroundColor: activePalette.primary, borderColor: activePalette.primary },
  taskTitle: { color: activePalette.text, fontSize: 12, fontWeight: '700' },
  taskMeta: { color: activePalette.textMuted, fontSize: 12 },
  readingNote: { alignItems: 'flex-start', flexDirection: 'row', gap: 7, marginTop: 8 },
  readingText: { color: activePalette.textSecondary, flex: 1, fontSize: 12, lineHeight: 16 },
  optionLabel: { color: activePalette.textSecondary, fontSize: 12, fontWeight: '700', marginTop: 10 },
  optionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  optionChip: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  optionChipActive: { backgroundColor: activePalette.primaryContainer, borderColor: activePalette.primary },
  optionChipText: { color: activePalette.textSecondary, fontSize: 12, fontWeight: '700' },
  optionChipTextActive: { color: activePalette.primary },
});
