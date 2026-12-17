import { Ionicons } from '@expo/vector-icons';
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

import { AliveCheck, AlivePressable as Pressable } from '@/components/kit/Alive';

import { saveExecution } from '@/services/tasksService';
import { activePalette } from '@/utils/activePalette';
import { formatHumanDate } from '@/utils/date';
import { getLingIcon } from '@/utils/lingIcons';
import type { SmartParse } from '@/utils/smartInput';
import type { Execution, Task } from '@/utils/types';

const QUICK_SAVE_TYPES = new Set(['simple', 'valeur_simple', 'counter']);

export function MultiExecutionSheet({
  visible,
  parses,
  tasks,
  executions,
  onClose,
  onOpenTask,
  onOpenReport,
  onSaved,
}: {
  visible: boolean;
  parses: SmartParse[];
  tasks: Task[];
  executions: Execution[];
  onClose: () => void;
  onOpenTask: (task: Task, parse: SmartParse) => void;
  onOpenReport: (taskId: string, executionId: string) => void;
  onSaved: () => void;
}) {
  const rows = useMemo(
    () =>
      parses.map((parse, index) => ({
        key: `${index}-${parse.raw}`,
        parse,
        task: parse.suggestions.find((suggestion) => suggestion.task)?.task,
      })),
    [parses],
  );
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [overrides, setOverrides] = useState<Record<string, Task>>({});
  const [pickerKey, setPickerKey] = useState<string | null>(null);
  const [savedItems, setSavedItems] = useState<{ title: string; taskId: string; executionId: string }[]>([]);

  const resolveTask = (row: (typeof rows)[number]) => overrides[row.key] ?? row.task;

  useEffect(() => {
    if (!visible) return;
    setSavedItems([]);
    const next: Record<string, boolean> = {};
    rows.forEach((row) => {
      if (row.task && QUICK_SAVE_TYPES.has(row.task.trackingType)) {
        next[row.key] = true;
      }
    });
    setSelected(next);
  }, [rows, visible]);

  const selectedRows = rows
    .map((row) => ({ ...row, task: resolveTask(row) }))
    .filter((row) => selected[row.key] && row.task);
  const unsupportedCount = rows.filter((row) => {
    const task = resolveTask(row);
    return Boolean(task && !QUICK_SAVE_TYPES.has(task.trackingType));
  }).length;
  const missingCount = rows.filter((row) => !resolveTask(row)).length;

  const save = async () => {
    if (!selectedRows.length || saving) return;
    setSaving(true);
    let saved = 0;
    let skipped = 0;
    const nextSaved: { title: string; taskId: string; executionId: string }[] = [];
    try {
      for (const row of selectedRows) {
        const task = row.task;
        if (!task) continue;
        const value = Math.max(0, Number(row.parse.value) || 0);
        const duplicate = executions.some(
          (execution) =>
            execution.taskId === task.id &&
            execution.date === row.parse.date &&
            Math.abs((Number(execution.value) || 0) - value) < 0.0001,
        );
        if (duplicate) {
          skipped += 1;
          continue;
        }
        const created = await saveExecution(task.id, {
          date: row.parse.date,
          note: '',
          value,
          simpleValue: value,
          counterValue: value,
          status: value > 0 ? 'done' : 'not_done',
          trackingType: task.trackingType,
          source: 'batch',
          reportStatus: 'awaiting',
        });
        nextSaved.push({ title: task.title, taskId: task.id, executionId: created.id });
        saved += 1;
      }
      setSavedItems(nextSaved);
      if (!saved) Alert.alert(
        'Exécutions enregistrées',
        `${saved} exécution${saved > 1 ? 's' : ''} enregistrée${saved > 1 ? 's' : ''}.${skipped ? ` ${skipped} doublon${skipped > 1 ? 's' : ''} ignoré${skipped > 1 ? 's' : ''}.` : ''} Les rapports restent en attente.`,
      );
    } catch (error) {
      Alert.alert('Enregistrement partiel', error instanceof Error ? error.message : 'Certaines exécutions n’ont pas été enregistrées.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.eyebrow}>SAISIE MULTIPLE</Text>
              <Text style={styles.title}>{rows.length} exécutions détectées</Text>
            </View>
            <Pressable onPress={onClose} style={styles.close}><Ionicons name="close" size={18} color={activePalette.text} /></Pressable>
          </View>
          <Text style={styles.subtitle}>
            Chaque ligne garde sa Ling, son unité, sa date et son propre rapport. Aucune addition entre unités.
          </Text>

          {pickerKey ? (
            <View style={styles.picker}>
              <Text style={styles.pickerTitle}>Choisir la Ling de cette ligne</Text>
              <ScrollView style={{ maxHeight: 300 }} showsVerticalScrollIndicator={false}>
                {tasks.map((candidate) => (
                  <Pressable
                    key={candidate.id}
                    onPress={() => {
                      setOverrides((current) => ({ ...current, [pickerKey]: candidate }));
                      if (QUICK_SAVE_TYPES.has(candidate.trackingType)) {
                        setSelected((current) => ({ ...current, [pickerKey]: true }));
                      }
                      setPickerKey(null);
                    }}
                    style={styles.pickerRow}
                  >
                    <Ionicons name={getLingIcon(candidate).icon} size={15} color={getLingIcon(candidate).color} />
                    <Text style={styles.pickerLabel} numberOfLines={1}>{candidate.title}</Text>
                    <Text style={styles.pickerType}>{candidate.trackingType}</Text>
                  </Pressable>
                ))}
              </ScrollView>
              <Pressable onPress={() => setPickerKey(null)} style={styles.pickerCancel}><Text style={styles.pickerCancelText}>Annuler</Text></Pressable>
            </View>
          ) : (
          <ScrollView style={{ maxHeight: 360 }} showsVerticalScrollIndicator={false}>
            {rows.map((row) => {
              const task = resolveTask(row);
              const icon = task ? getLingIcon(task) : null;
              const isQuick = Boolean(task && QUICK_SAVE_TYPES.has(task.trackingType));
              const isSelected = Boolean(selected[row.key]);
              return (
                <View key={row.key} style={styles.row}>
                  <Pressable
                    onPress={() => {
                      if (!isQuick) return;
                      setSelected((current) => ({ ...current, [row.key]: !current[row.key] }));
                    }}
                    style={[styles.check, isSelected && styles.checkActive, !isQuick && { opacity: 0.35 }]}
                  >
                    {isSelected ? <AliveCheck size={12} color={activePalette.background} /> : null}
                  </Pressable>
                  <View style={[styles.icon, { backgroundColor: icon?.background ?? 'rgba(255,255,255,0.06)' }]}>
                    <Ionicons name={icon?.icon ?? 'help-outline'} size={17} color={icon?.color ?? activePalette.textMuted} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle} numberOfLines={1}>{task?.title ?? 'Ling à identifier'}</Text>
                    <Text style={styles.rowMeta}>
                      {row.parse.value ?? '—'} {row.parse.unit ?? ''} · {formatHumanDate(row.parse.date)}
                    </Text>
                    {task && !isQuick ? <Text style={styles.rowWarning}>Écran existant requis</Text> : null}
                  </View>
                  {task && !isQuick ? (
                    <Pressable onPress={() => onOpenTask(task, row.parse)} style={styles.openButton}>
                      <Text style={styles.openText}>Ouvrir</Text>
                    </Pressable>
                  ) : null}
                  <Pressable onPress={() => setPickerKey(row.key)} style={styles.editButton}>
                    <Ionicons name="pencil-outline" size={12} color={activePalette.textMuted} />
                  </Pressable>
                </View>
              );
            })}
          </ScrollView>
          )}

          <View style={styles.impact}>
            <Ionicons name="information-circle-outline" size={14} color={activePalette.primary} />
            <Text style={styles.impactText}>
              {selectedRows.length} enregistrement{selectedRows.length > 1 ? 's' : ''} direct{selectedRows.length > 1 ? 's' : ''}
              {unsupportedCount ? ` · ${unsupportedCount} à ouvrir` : ''}
              {missingCount ? ` · ${missingCount} Ling manquante${missingCount > 1 ? 's' : ''}` : ''}
              {'\n'}Rapports en attente après validation.
            </Text>
          </View>

          <Pressable
            onPress={() => void save()}
            disabled={!selectedRows.length || saving}
            style={[styles.primary, (!selectedRows.length || saving) && { opacity: 0.45 }]}
          >
            {saving ? (
              <ActivityIndicator size="small" color={activePalette.background} />
            ) : (
              <>
                <Ionicons name="checkmark-done" size={16} color={activePalette.background} />
                <Text style={styles.primaryText}>Enregistrer {selectedRows.length || ''}</Text>
              </>
            )}
          </Pressable>
          <Text style={styles.caption}>Vous pourrez compléter chaque rapport séparément.</Text>
          {savedItems.length ? (
            <View style={styles.savedBox}>
              <Text style={styles.savedTitle}>Rapports en attente</Text>
              {savedItems.map((item) => (
                <View key={item.executionId} style={styles.savedRow}>
                  <Ionicons name="document-text-outline" size={14} color={activePalette.primary} />
                  <Text style={styles.savedLabel} numberOfLines={1}>{item.title}</Text>
                  <Pressable onPress={() => onOpenReport(item.taskId, item.executionId)} style={styles.savedButton}>
                    <Text style={styles.savedButtonText}>Compléter</Text>
                  </Pressable>
                </View>
              ))}
              <Pressable onPress={onClose} style={styles.savedClose}><Text style={styles.savedCloseText}>Fermer</Text></Pressable>
            </View>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.66)' },
  sheet: { backgroundColor: activePalette.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, gap: 8, maxHeight: '88%', padding: 16, paddingTop: 9 },
  handle: { alignSelf: 'center', backgroundColor: activePalette.textMuted, borderRadius: 99, height: 4, marginBottom: 3, width: 38 },
  header: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  eyebrow: { color: activePalette.primary, fontSize: 12, fontWeight: '900', letterSpacing: 1.1 },
  title: { color: activePalette.text, fontSize: 20, fontWeight: '900' },
  close: { alignItems: 'center', backgroundColor: activePalette.surfaceSecondary, borderRadius: 999, height: 30, justifyContent: 'center', width: 30 },
  subtitle: { color: activePalette.textMuted, fontSize: 12, lineHeight: 16 },
  row: { alignItems: 'center', borderBottomColor: activePalette.border, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', gap: 7, minHeight: 58 },
  check: { alignItems: 'center', borderColor: activePalette.primary, borderRadius: 7, borderWidth: 1, height: 21, justifyContent: 'center', width: 21 },
  checkActive: { backgroundColor: activePalette.primary },
  icon: { alignItems: 'center', borderRadius: 999, height: 34, justifyContent: 'center', width: 34 },
  rowTitle: { color: activePalette.text, fontSize: 12, fontWeight: '700' },
  rowMeta: { color: activePalette.textMuted, fontSize: 12, marginTop: 1 },
  rowWarning: { color: activePalette.primary, fontSize: 12, marginTop: 1 },
  openButton: { borderColor: activePalette.border, borderRadius: 8, borderWidth: 1, paddingHorizontal: 8, paddingVertical: 5 },
  openText: { color: activePalette.text, fontSize: 12, fontWeight: '700' },
  editButton: { alignItems: 'center', backgroundColor: activePalette.surfaceSecondary, borderRadius: 7, height: 26, justifyContent: 'center', width: 26 },
  picker: { backgroundColor: activePalette.surfaceSecondary, borderColor: activePalette.border, borderRadius: 12, borderWidth: 1, gap: 5, padding: 9 },
  pickerTitle: { color: activePalette.text, fontSize: 12, fontWeight: '800' },
  pickerRow: { alignItems: 'center', borderBottomColor: activePalette.border, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', gap: 7, minHeight: 40 },
  pickerLabel: { color: activePalette.text, flex: 1, fontSize: 12, fontWeight: '600' },
  pickerType: { color: activePalette.textMuted, fontSize: 12 },
  pickerCancel: { alignItems: 'center', borderColor: activePalette.border, borderRadius: 8, borderWidth: 1, height: 34, justifyContent: 'center' },
  pickerCancelText: { color: activePalette.text, fontSize: 12, fontWeight: '700' },
  impact: { alignItems: 'flex-start', backgroundColor: activePalette.surfaceSecondary, borderRadius: 10, flexDirection: 'row', gap: 6, padding: 8 },
  impactText: { color: activePalette.textMuted, flex: 1, fontSize: 12, lineHeight: 16 },
  primary: { alignItems: 'center', backgroundColor: activePalette.primary, borderRadius: 10, flexDirection: 'row', gap: 6, height: 46, justifyContent: 'center' },
  primaryText: { color: activePalette.background, fontSize: 12, fontWeight: '900' },
  caption: { color: activePalette.textMuted, fontSize: 12, textAlign: 'center' },
  savedBox: { backgroundColor: activePalette.surfaceSecondary, borderColor: activePalette.primary, borderRadius: 12, borderWidth: 1, gap: 5, padding: 9 },
  savedTitle: { color: activePalette.text, fontSize: 12, fontWeight: '900' },
  savedRow: { alignItems: 'center', flexDirection: 'row', gap: 6, minHeight: 34 },
  savedLabel: { color: activePalette.textSecondary, flex: 1, fontSize: 12 },
  savedButton: { backgroundColor: activePalette.primary, borderRadius: 7, paddingHorizontal: 7, paddingVertical: 4 },
  savedButtonText: { color: activePalette.background, fontSize: 12, fontWeight: '900' },
  savedClose: { alignItems: 'center', borderColor: activePalette.border, borderRadius: 8, borderWidth: 1, height: 32, justifyContent: 'center', marginTop: 2 },
  savedCloseText: { color: activePalette.text, fontSize: 12, fontWeight: '700' },
});
