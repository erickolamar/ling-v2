import { FocusGrid } from '@/components/FocusLayout';
import { Ionicons } from '@expo/vector-icons';
import { Modal, StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { activePalette } from '@/utils/activePalette';
import type { CollectiveDraft } from '@/utils/collectiveDraft';
import { getLingIcon } from '@/utils/lingIcons';

export function CollectiveDraftSheet({
  visible,
  draft,
  onClose,
  onContinue,
}: {
  visible: boolean;
  draft: CollectiveDraft | null;
  onClose: () => void;
  onContinue: (draft: CollectiveDraft) => void;
}) {
  if (!draft) return null;
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.eyebrow}>BROUILLON COLLECTIF</Text>
              <Text style={styles.title}>{draft.title}</Text>
            </View>
            <Pressable onPress={onClose} style={styles.close}><Ionicons name="close" size={18} color={activePalette.text} /></Pressable>
          </View>

          <View style={styles.facts}>
            {draft.kind === 'group' ? (
              <Fact label="Membres" value={draft.memberCount ? `${draft.memberCount} à identifier` : 'À identifier'} />
            ) : (
              <Fact label="Ling" value={`${draft.tasks.length} source${draft.tasks.length > 1 ? 's' : ''}`} />
            )}
            <Fact label="Objectif" value={draft.targetValue ? `${draft.targetValue} ${draft.unit ?? ''}` : 'À compléter'} />
            <Fact label="Fréquence" value={draft.frequency ?? 'À compléter'} />
            <Fact label="Période" value={draft.durationDays ? `${draft.durationDays} jours` : 'À compléter'} />
          </View>

          {draft.tasks.length ? (
            <FocusGrid items={draft.tasks} itemKey={(task) => task.id} label="Pages des Ling de la proposition"
              renderItem={(task) => {
                const icon = getLingIcon(task);
                return (
                  <View key={task.id} style={styles.taskChip}>
                    <Ionicons name={icon.icon} size={12} color={icon.color} />
                    <Text style={styles.taskText} numberOfLines={1}>{task.title}</Text>
                  </View>
                );
              }}
            />
          ) : null}

          <View style={styles.impact}>
            <Text style={styles.impactTitle}>Impact de la préparation</Text>
            {draft.impact.map((line) => (
              <View key={line} style={styles.impactLine}>
                <Ionicons name="arrow-forward" size={11} color={activePalette.primary} />
                <Text style={styles.impactText}>{line}</Text>
              </View>
            ))}
          </View>

          {draft.warnings.length ? (
            <View style={styles.warnings}>
              {draft.warnings.map((line) => (
                <View key={line} style={styles.warningLine}>
                  <Ionicons name="alert-circle-outline" size={12} color={activePalette.gold}/>
                  <Text style={styles.warningText}>{line}</Text>
                </View>
              ))}
            </View>
          ) : null}

          <Pressable onPress={() => onContinue(draft)} style={styles.primary}>
            <Ionicons name={draft.kind === 'group' ? 'people-outline' : 'git-merge-outline'} size={16} color={activePalette.background} />
            <Text style={styles.primaryText}>{draft.kind === 'group' ? 'Continuer vers Groupes' : 'Continuer vers Combinaisons'}</Text>
          </Pressable>
          <Pressable onPress={onClose} style={styles.secondary}><Text style={styles.secondaryText}>Modifier la phrase</Text></Pressable>
          <Text style={styles.caption}>Rien ne sera créé avant la validation finale dans l’écran existant.</Text>
        </View>
      </View>
    </Modal>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.fact}>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={styles.factValue} numberOfLines={2}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.66)' },
  sheet: { backgroundColor: activePalette.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, gap: 9, maxHeight: '88%', padding: 16, paddingTop: 9 },
  handle: { alignSelf: 'center', backgroundColor: activePalette.textMuted, borderRadius: 99, height: 4, marginBottom: 2, width: 38 },
  header: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  eyebrow: { color: activePalette.primary, fontSize: 12, fontWeight: '900', letterSpacing: 1.1 },
  title: { color: activePalette.text, fontSize: 21, fontWeight: '900' },
  close: { alignItems: 'center', backgroundColor: activePalette.surfaceSecondary, borderRadius: 999, height: 30, justifyContent: 'center', width: 30 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  fact: { backgroundColor: activePalette.surfaceSecondary, borderColor: activePalette.border, borderRadius: 10, borderWidth: 1, gap: 2, padding: 8, width: '48.5%' },
  factLabel: { color: activePalette.textMuted, fontSize: 12 },
  factValue: { color: activePalette.text, fontSize: 12, fontWeight: '800' },
  taskRow: { gap: 5, paddingVertical: 2 },
  taskChip: { alignItems: 'center', backgroundColor: activePalette.surfaceSecondary, borderColor: activePalette.border, borderRadius: 99, borderWidth: 1, flexDirection: 'row', gap: 4, maxWidth: 180, paddingHorizontal: 8, paddingVertical: 5 },
  taskText: { color: activePalette.textSecondary, fontSize: 12 },
  impact: { backgroundColor: activePalette.surfaceSecondary, borderColor: activePalette.border, borderRadius: 12, borderWidth: 1, gap: 5, padding: 10 },
  impactTitle: { color: activePalette.text, fontSize: 12, fontWeight: '900' },
  impactLine: { alignItems: 'center', flexDirection: 'row', gap: 6 },
  impactText: { color: activePalette.textSecondary, flex: 1, fontSize: 12 },
  warnings: { gap: 4 },
  warningLine: { alignItems: 'flex-start', flexDirection: 'row', gap: 5 },
  warningText: { color: activePalette.gold, flex: 1, fontSize: 12, lineHeight: 16 },
  primary: { alignItems: 'center', backgroundColor: activePalette.primary, borderRadius: 10, flexDirection: 'row', gap: 6, height: 46, justifyContent: 'center' },
  primaryText: { color: activePalette.background, fontSize: 12, fontWeight: '900' },
  secondary: { alignItems: 'center', borderColor: activePalette.border, borderRadius: 10, borderWidth: 1, height: 40, justifyContent: 'center' },
  secondaryText: { color: activePalette.text, fontSize: 12, fontWeight: '700' },
  caption: { color: activePalette.textMuted, fontSize: 12, textAlign: 'center' },
});
