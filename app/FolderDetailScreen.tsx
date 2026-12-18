import { Ionicons } from '@expo/vector-icons';
import { openLingFiche } from '@/components/LingFicheSheet';
import { dashboardRoute } from '@/utils/lingActions';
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

import { activePalette as p } from '@/utils/activePalette';
import { formatHumanDate, todayKey } from '@/utils/date';
import { getLingIcon } from '@/utils/lingIcons';
import { assignTaskToFolder, renameFolder, subscribeFolders } from '@/services/foldersService';
import { subscribeTasks } from '@/services/tasksService';
import {
  getExecutionEffectiveValue,
  getTrackingTypeLabel,
  type Execution,
  type LingFolder,
  type Task,
} from '@/utils/types';

export default function FolderDetailScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { folderId } = useLocalSearchParams<{ folderId?: string }>();
  const [folders, setFolders] = useState<LingFolder[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [loading, setLoading] = useState(true);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [renameVisible, setRenameVisible] = useState(false);
  const [renameDraft, setRenameDraft] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const stopFolders = subscribeFolders(
      (next) => {
        setFolders(next);
        setLoading(false);
      },
      () => setLoading(false),
    );
    const stopTasks = subscribeTasks(setTasks, () => setLoading(false));
    return () => {
      stopFolders();
      stopTasks();
    };
  }, []);

  const folder = folders.find((item) => item.id === folderId) ?? null;
  const folderTasks = useMemo(
    () => tasks.filter((task) => task.folderId === folderId),
    [folderId, tasks],
  );

  const progressFor = (task: Task) => {
    const total = executions
      .filter((execution) => execution.taskId === task.id)
      .reduce((sum, execution) => sum + getExecutionEffectiveValue(execution), 0);
    const target = task.valueConfig.pointageTarget || task.targetValue || 0;
    return target > 0 ? Math.max(0, Math.min(100, Math.round((total / target) * 100))) : 0;
  };

  const averageProgress = folderTasks.length
    ? Math.round(folderTasks.reduce((sum, task) => sum + progressFor(task), 0) / folderTasks.length)
    : 0;
  const activeCount = folderTasks.filter((task) => task.status !== 'completed' && task.engagementState !== 'ended').length;
  const nextDeadline = folderTasks
    .filter((task) => task.status !== 'completed' && task.engagementState !== 'ended')
    .sort((left, right) => left.endDate.localeCompare(right.endDate))[0]?.endDate;

  const availableTasks = tasks.filter((task) => task.folderId !== folderId);

  const toggleSelected = (taskId: string) => {
    setSelected((current) => current.includes(taskId) ? current.filter((id) => id !== taskId) : [...current, taskId]);
  };

  const addSelected = async () => {
    if (!folderId || !selected.length || saving) return;
    setSaving(true);
    try {
      await Promise.all(selected.map((taskId) => assignTaskToFolder(taskId, folderId)));
      setSelected([]);
      setPickerVisible(false);
    } catch (error) {
      Alert.alert('Ajout impossible', error instanceof Error ? error.message : 'Réessayez.');
    } finally {
      setSaving(false);
    }
  };

  const removeTask = (task: Task) => {
    Alert.alert('Retirer du dossier', `Retirer « ${task.title} » de ce dossier ?`, [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Retirer',
        style: 'destructive',
        onPress: () => {
          void assignTaskToFolder(task.id, null).catch((error) => {
            Alert.alert('Retrait impossible', error instanceof Error ? error.message : 'Réessayez.');
          });
        },
      },
    ]);
  };

  const saveRename = async () => {
    if (!folder) return;
    try {
      await renameFolder(folder.id, renameDraft);
      setRenameVisible(false);
    } catch (error) {
      Alert.alert('Renommage impossible', error instanceof Error ? error.message : 'Réessayez.');
    }
  };

  if (loading) {
    return (
      <View style={styles.root}>
        <ActivityIndicator color={p.primary} style={{ marginTop: 80 }} />
      </View>
    );
  }

  if (!folder) {
    return (
      <View style={[styles.root, { paddingTop: Math.max(insets.top, 10) }]}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.back}><Ionicons name="chevron-back" size={22} color={p.text} /></Pressable>
          <Text style={styles.headerTitle}>Dossier introuvable</Text>
          <View style={styles.back} />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.root, { paddingTop: Math.max(insets.top, 10) }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.back}><Ionicons name="chevron-back" size={22} color={p.text} /></Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.eyebrow}>DOSSIER</Text>
          <Text style={styles.headerTitle} numberOfLines={1}>{folder.name}</Text>
        </View>
        <Pressable
          onPress={() => { setRenameDraft(folder.name); setRenameVisible(true); }}
          style={styles.back}
        >
          <Ionicons name="ellipsis-horizontal" size={20} color={p.text} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <View style={styles.heroIcon}><Ionicons name="folder-open" size={26} color={p.primary} /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroTitle}>{folderTasks.length} Ling</Text>
            <Text style={styles.heroText}>{activeCount} active{activeCount > 1 ? 's' : ''} · progression moyenne {averageProgress} %</Text>
            <Text style={styles.heroHint}>{nextDeadline ? `Prochaine échéance : ${formatHumanDate(nextDeadline)}` : 'Aucune échéance à venir'}</Text>
          </View>
        </View>

        <View style={styles.statsRow}>
          <Stat label="Ling" value={`${folderTasks.length}`} />
          <Stat label="Actives" value={`${activeCount}`} />
          <Stat label="Progression" value={`${averageProgress} %`} />
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionLabel}>LING DU DOSSIER</Text>
          <Pressable onPress={() => setPickerVisible(true)} style={styles.addButton}>
            <Ionicons name="add" size={15} color={p.background} />
            <Text style={styles.addButtonText}>Ajouter</Text>
          </Pressable>
        </View>

        {folderTasks.length ? folderTasks.map((task) => {
          const icon = getLingIcon(task);
          const progress = progressFor(task);
          return (
            <Pressable
              key={task.id}
              onPress={() => openLingFiche(task.id)}
              onLongPress={() => removeTask(task)}
              style={styles.taskRow}
            >
              <View style={[styles.taskIcon, { backgroundColor: icon.background }]}>
                <Ionicons name={icon.icon} size={18} color={icon.color} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.taskTitle} numberOfLines={1}>{task.title}</Text>
                <Text style={styles.taskMeta}>{getTrackingTypeLabel(task.trackingType)} · {progress} %</Text>
                <View style={styles.taskTrack}><View style={[styles.taskFill, { width: `${progress}%` }]} /></View>
              </View>
              <Ionicons name="chevron-forward" size={15} color={p.textMuted} />
            </Pressable>
          );
        }) : (
          <View style={styles.empty}>
            <Ionicons name="folder-outline" size={30} color={p.textMuted} />
            <Text style={styles.emptyTitle}>Dossier vide</Text>
            <Text style={styles.emptyText}>Ajoutez des Ling pour les ranger sans les modifier.</Text>
            <Pressable onPress={() => setPickerVisible(true)} style={styles.emptyButton}>
              <Text style={styles.emptyButtonText}>Ajouter une Ling</Text>
            </Pressable>
          </View>
        )}

        <Text style={styles.footnote}>Un dossier range les Ling. Il ne modifie ni leur objectif, ni leurs exécutions.</Text>
      </ScrollView>

      <Modal visible={pickerVisible} transparent animationType="slide" onRequestClose={() => setPickerVisible(false)}>
        <View style={styles.modalOverlay}>
          <Pressable style={styles.modalBackdrop} onPress={() => setPickerVisible(false)} />
          <View style={styles.sheet}>
            <View style={styles.handle} />
            <Text style={styles.sheetTitle}>Ajouter des Ling</Text>
            <Text style={styles.sheetText}>Choisissez les Ling à ranger dans « {folder.name} ».</Text>
            <ScrollView style={{ maxHeight: 360 }} showsVerticalScrollIndicator={false}>
              {availableTasks.length ? availableTasks.map((task) => {
                const checked = selected.includes(task.id);
                return (
                  <Pressable key={task.id} onPress={() => toggleSelected(task.id)} style={styles.pickerRow}>
                    <Ionicons name={checked ? 'checkbox' : 'square-outline'} size={20} color={checked ? p.primary : p.textMuted} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.pickerTitle} numberOfLines={1}>{task.title}</Text>
                      <Text style={styles.pickerMeta}>{getTrackingTypeLabel(task.trackingType)}{task.folderId ? ' · déjà dans un dossier' : ''}</Text>
                    </View>
                  </Pressable>
                );
              }) : <Text style={styles.emptyText}>Toutes les Ling sont déjà dans ce dossier.</Text>}
            </ScrollView>
            <Pressable onPress={() => void addSelected()} disabled={!selected.length || saving} style={[styles.primary, (!selected.length || saving) && styles.disabled]}>
              {saving ? <ActivityIndicator color={p.background} /> : <Text style={styles.primaryText}>Ajouter {selected.length ? `(${selected.length})` : ''}</Text>}
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal visible={renameVisible} transparent animationType="slide" onRequestClose={() => setRenameVisible(false)}>
        <View style={styles.modalOverlay}>
          <Pressable style={styles.modalBackdrop} onPress={() => setRenameVisible(false)} />
          <View style={styles.sheet}>
            <View style={styles.handle} />
            <Text style={styles.sheetTitle}>Renommer le dossier</Text>
            <TextInput value={renameDraft} onChangeText={setRenameDraft} placeholder="Nom du dossier" placeholderTextColor={p.textMuted} style={styles.input} />
            <Pressable onPress={() => void saveRename()} style={styles.primary}><Text style={styles.primaryText}>Enregistrer</Text></Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: p.background, flex: 1 },
  header: { alignItems: 'center', flexDirection: 'row', gap: 6, paddingHorizontal: 12, paddingBottom: 8 },
  back: { alignItems: 'center', height: 38, justifyContent: 'center', width: 38 },
  eyebrow: { color: p.primary, fontSize: 12, fontWeight: '900', letterSpacing: 1 },
  headerTitle: { color: p.text, fontSize: 19, fontWeight: '900', marginTop: 1 },
  content: { gap: 10, padding: 16, paddingBottom: 30 },
  hero: { alignItems: 'center', backgroundColor: p.surface, borderColor: p.border, borderRadius: 14, borderWidth: 1, flexDirection: 'row', gap: 10, padding: 12 },
  heroIcon: { alignItems: 'center', backgroundColor: p.primaryContainer, borderRadius: 12, height: 48, justifyContent: 'center', width: 48 },
  heroTitle: { color: p.text, fontSize: 15, fontWeight: '900' },
  heroText: { color: p.textSecondary, fontSize: 12, marginTop: 2 },
  heroHint: { color: p.textMuted, fontSize: 12, marginTop: 3 },
  statsRow: { flexDirection: 'row', gap: 6 },
  stat: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 10, borderWidth: 1, flex: 1, padding: 9 },
  statValue: { color: p.text, fontSize: 16, fontWeight: '900' },
  statLabel: { color: p.textMuted, fontSize: 12, marginTop: 1, textTransform: 'uppercase' },
  sectionHeader: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  sectionLabel: { color: p.primary, fontSize: 12, fontWeight: '900', letterSpacing: 0.9 },
  addButton: { alignItems: 'center', backgroundColor: p.primary, borderRadius: 7, flexDirection: 'row', gap: 3, paddingHorizontal: 8, paddingVertical: 5 },
  addButtonText: { color: p.background, fontSize: 12, fontWeight: '900' },
  taskRow: { alignItems: 'center', backgroundColor: p.surface, borderColor: p.border, borderRadius: 10, borderWidth: 1, flexDirection: 'row', gap: 8, padding: 9 },
  taskIcon: { alignItems: 'center', borderRadius: 9, height: 34, justifyContent: 'center', width: 34 },
  taskTitle: { color: p.text, fontSize: 12, fontWeight: '800' },
  taskMeta: { color: p.textMuted, fontSize: 12, marginTop: 1 },
  taskTrack: { backgroundColor: p.surfaceSecondary, borderRadius: 99, height: 3, marginTop: 5, overflow: 'hidden' },
  taskFill: { backgroundColor: p.primary, borderRadius: 99, height: 3 },
  empty: { alignItems: 'center', gap: 5, padding: 24 },
  emptyTitle: { color: p.text, fontSize: 12, fontWeight: '900' },
  emptyText: { color: p.textMuted, fontSize: 12, textAlign: 'center' },
  emptyButton: { backgroundColor: p.primary, borderRadius: 7, marginTop: 4, paddingHorizontal: 10, paddingVertical: 6 },
  emptyButtonText: { color: p.background, fontSize: 12, fontWeight: '900' },
  footnote: { color: p.textMuted, fontSize: 12, lineHeight: 16, textAlign: 'center' },
  modalOverlay: { flex: 1, justifyContent: 'flex-end' },
  modalBackdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.65)' },
  sheet: { backgroundColor: p.background, borderTopLeftRadius: 20, borderTopRightRadius: 20, gap: 8, padding: 16, paddingBottom: 26 },
  handle: { alignSelf: 'center', backgroundColor: p.border, borderRadius: 99, height: 4, marginBottom: 2, width: 36 },
  sheetTitle: { color: p.text, fontSize: 17, fontWeight: '900' },
  sheetText: { color: p.textSecondary, fontSize: 12, lineHeight: 16 },
  pickerRow: { alignItems: 'center', borderTopColor: p.borderLight, borderTopWidth: 1, flexDirection: 'row', gap: 8, paddingVertical: 9 },
  pickerTitle: { color: p.text, fontSize: 12, fontWeight: '700' },
  pickerMeta: { color: p.textMuted, fontSize: 12, marginTop: 1 },
  primary: { alignItems: 'center', backgroundColor: p.primary, borderRadius: 9, height: 42, justifyContent: 'center', marginTop: 3 },
  disabled: { opacity: 0.5 },
  primaryText: { color: p.background, fontSize: 12, fontWeight: '900' },
  input: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 9, borderWidth: 1, color: p.text, fontSize: 20, height: 60, paddingHorizontal: 10, fontWeight: '700', },
});
