import { Ionicons } from '@expo/vector-icons';
import { Modal, StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { activePalette } from '@/utils/activePalette';
import { formatHumanDate } from '@/utils/date';
import { getLingIcon } from '@/utils/lingIcons';
import { getTaskProgress } from '@/utils/taskProgress';
import { getElapsedRhythmTarget, type Execution, type Task } from '@/utils/types';
import type { SmartParse } from '@/utils/smartInput';

export function ConsultationSheet({
  visible,
  task,
  executions,
  onClose,
  onDashboard,
  onReports,
}: {
  visible: boolean;
  task: Task | null;
  executions: Execution[];
  onClose: () => void;
  onDashboard: (task: Task) => void;
  onReports: (task: Task) => void;
}) {
  if (!task) return null;
  const icon = getLingIcon(task);
  const progress = getTaskProgress(task, executions);
  const expected = getElapsedRhythmTarget(task);
  const gap = progress.value - expected;
  const rhythm = expected <= 0 ? 'Non calculable' : gap > 0 ? 'En avance' : gap < 0 ? 'En retard' : 'Dans le rythme';
  const days = Math.ceil((new Date(`${task.endDate}T12:00:00`).getTime() - Date.now()) / 86400000);
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={[styles.icon, { backgroundColor: icon.background }]}><Ionicons name={icon.icon} size={20} color={icon.color} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.eyebrow}>CONSULTATION</Text>
              <Text style={styles.title} numberOfLines={2}>{task.title}</Text>
            </View>
            <Pressable onPress={onClose} style={styles.close}><Ionicons name="close" size={18} color={activePalette.text} /></Pressable>
          </View>
          <View style={styles.answer}>
            <Text style={styles.answerTitle}>Voici les données calculées par Ling.</Text>
            <View style={styles.metrics}>
              <Metric label="Progression" value={`${progress.percent} %`} />
              <Metric label="Réalisé" value={`${Math.round(progress.value * 100) / 100} / ${progress.target}`} />
              <Metric label="Rythme" value={rhythm} tone={rhythm === 'En retard' ? 'danger' : 'good'} />
              <Metric label="Échéance" value={days >= 0 ? `${formatHumanDate(task.endDate)} · ${days} j` : formatHumanDate(task.endDate)} />
            </View>
          </View>
          <View style={styles.impact}>
            <Ionicons name="shield-checkmark-outline" size={13} color={activePalette.primary} />
            <Text style={styles.impactText}>La réponse reprend le moteur de progression et de rythme existant. Aucun calcul libre.</Text>
          </View>
          <Pressable onPress={() => onDashboard(task)} style={styles.primary}><Ionicons name="bar-chart-outline" size={16} color={activePalette.background} /><Text style={styles.primaryText}>Ouvrir le tableau de bord</Text></Pressable>
          <Pressable onPress={() => onReports(task)} style={styles.secondary}><Ionicons name="document-text-outline" size={15} color={activePalette.text} /><Text style={styles.secondaryText}>Voir les rapports</Text></Pressable>
        </View>
      </View>
    </Modal>
  );
}

export function ModificationPreviewSheet({
  visible,
  task,
  parse,
  onClose,
  onConfirm,
}: {
  visible: boolean;
  task: Task | null;
  parse: SmartParse | null;
  onClose: () => void;
  onConfirm: (task: Task) => void;
}) {
  if (!task || !parse) return null;
  const before = task.targetValue;
  const after = parse.value ?? before;
  const delta = after - before;
  const beforeUnit = task.valueConfig.valueUnit?.trim();
  const afterUnit = parse.unit?.trim();
  const unitChanged = Boolean(beforeUnit && afterUnit && beforeUnit.toLowerCase() !== afterUnit.toLowerCase());
  const unitUndefined = Boolean(afterUnit && !beforeUnit);
  const impactUnsafe = unitChanged || unitUndefined;
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <Text style={styles.eyebrow}>MODIFICATION GUIDÉE</Text>
          <Text style={styles.title} numberOfLines={2}>{task.title}</Text>
          <View style={styles.answer}>
            <View style={styles.diffRow}><Text style={styles.diffLabel}>Avant</Text><Text style={styles.diffBefore}>{before} {task.valueConfig.valueUnit ?? ''}</Text></View>
            <View style={styles.diffRow}><Text style={styles.diffLabel}>Après</Text><Text style={styles.diffAfter}>{after} {parse.unit ?? task.valueConfig.valueUnit ?? ''}</Text></View>
            <View style={styles.diffRow}><Text style={styles.diffLabel}>Impact</Text><Text style={styles.diffImpact}>{impactUnsafe ? 'Recalcul requis — unité à confirmer' : `${delta >= 0 ? '+' : ''}${delta} ${parse.unit ?? task.valueConfig.valueUnit ?? ''} sur l’objectif`}</Text></View>
            {impactUnsafe ? (
              <Text style={styles.unitWarning}>{unitUndefined ? `Unité actuelle absente → ${afterUnit}.` : `Unité différente : ${beforeUnit} → ${afterUnit}.`} Vérifiez la Ling et l’unité avant de continuer.</Text>
            ) : null}
          </View>
          {task.reporting.extraFields?.length ? (
            <Text style={styles.note}>Les champs de rapport existants restent inchangés et devront toujours être remplis.</Text>
          ) : null}
          <Pressable onPress={() => onConfirm(task)} style={styles.primary}><Ionicons name="create-outline" size={16} color={activePalette.background} /><Text style={styles.primaryText}>Ouvrir le paramétrage</Text></Pressable>
          <Pressable onPress={onClose} style={styles.secondary}><Text style={styles.secondaryText}>Annuler</Text></Pressable>
          <Text style={styles.caption}>Aucune modification n’est enregistrée avant la validation du wizard.</Text>
        </View>
      </View>
    </Modal>
  );
}

function Metric({ label, value, tone }: { label: string; value: string; tone?: 'good' | 'danger' }) {
  return (
    <View style={styles.metric}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={[styles.metricValue, tone === 'danger' && { color: activePalette.danger }, tone === 'good' && { color: activePalette.primary }]} numberOfLines={1}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.66)' },
  sheet: { backgroundColor: activePalette.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, gap: 9, maxHeight: '86%', padding: 16, paddingTop: 9 },
  handle: { alignSelf: 'center', backgroundColor: activePalette.textMuted, borderRadius: 99, height: 4, marginBottom: 2, width: 38 },
  header: { alignItems: 'center', flexDirection: 'row', gap: 9 },
  icon: { alignItems: 'center', borderRadius: 12, height: 42, justifyContent: 'center', width: 42 },
  eyebrow: { color: activePalette.primary, fontSize: 12, fontWeight: '900', letterSpacing: 1.1 },
  title: { color: activePalette.text, fontSize: 19, fontWeight: '900' },
  close: { alignItems: 'center', backgroundColor: activePalette.surfaceSecondary, borderRadius: 999, height: 30, justifyContent: 'center', width: 30 },
  answer: { backgroundColor: activePalette.surfaceSecondary, borderColor: activePalette.border, borderRadius: 14, borderWidth: 1, gap: 7, padding: 10 },
  answerTitle: { color: activePalette.textSecondary, fontSize: 12, fontWeight: '700' },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  metric: { backgroundColor: 'rgba(0,0,0,0.14)', borderRadius: 9, padding: 7, width: '48.5%' },
  metricLabel: { color: activePalette.textMuted, fontSize: 12 },
  metricValue: { color: activePalette.text, fontSize: 13, fontWeight: '900', marginTop: 1 },
  impact: { alignItems: 'flex-start', flexDirection: 'row', gap: 6 },
  impactText: { color: activePalette.textMuted, flex: 1, fontSize: 12, lineHeight: 16 },
  primary: { alignItems: 'center', backgroundColor: activePalette.primary, borderRadius: 10, flexDirection: 'row', gap: 6, height: 46, justifyContent: 'center' },
  primaryText: { color: activePalette.background, fontSize: 12, fontWeight: '900' },
  secondary: { alignItems: 'center', borderColor: activePalette.border, borderRadius: 10, borderWidth: 1, flexDirection: 'row', gap: 6, height: 40, justifyContent: 'center' },
  secondaryText: { color: activePalette.text, fontSize: 12, fontWeight: '700' },
  caption: { color: activePalette.textMuted, fontSize: 12, textAlign: 'center' },
  diffRow: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', minHeight: 28 },
  diffLabel: { color: activePalette.textMuted, fontSize: 12 },
  diffBefore: { color: activePalette.textSecondary, fontSize: 14, fontWeight: '800', textDecorationLine: 'line-through' },
  diffAfter: { color: activePalette.primary, fontSize: 16, fontWeight: '900' },
  diffImpact: { color: activePalette.gold, fontSize: 12, fontWeight: '800' },
  note: { color: activePalette.textMuted, fontSize: 12, lineHeight: 16 },
  unitWarning: { color: activePalette.gold, fontSize: 12, fontWeight: '700', lineHeight: 16 },
});
