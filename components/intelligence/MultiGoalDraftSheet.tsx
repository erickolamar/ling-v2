import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { ActivityIndicator, Alert, Modal, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { createMultiGoalCombination, type MultiGoal, type MultiGoalResult } from '@/services/intelligence/multiGoalService';
import { activePalette } from '@/utils/activePalette';

export function MultiGoalDraftSheet({
  visible,
  goals,
  onClose,
  onCreated,
}: {
  visible: boolean;
  goals: MultiGoal[];
  onClose: () => void;
  onCreated?: (result: MultiGoalResult) => void;
}) {
  const [saving, setSaving] = useState(false);
  const units = Array.from(new Set(goals.map((goal) => (goal.unit || '').toLowerCase()).filter(Boolean)));
  const incompatible = units.length > 1;

  const create = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const result = await createMultiGoalCombination(goals);
      Alert.alert('Combinaison créée', `${goals.length} Ling et une combinaison ont été créées.`);
      onCreated?.(result);
      onClose();
    } catch (error) {
      Alert.alert('Création impossible', error instanceof Error ? error.message : 'Réessayez.');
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
              <Text style={styles.eyebrow}>COMBINAISON D’OBJECTIFS</Text>
              <Text style={styles.title}>Créer plusieurs Ling</Text>
            </View>
            <Pressable onPress={onClose} style={styles.close}><Ionicons name="close" size={18} color={activePalette.text} /></Pressable>
          </View>
          <Text style={styles.subtitle}>
            La phrase contient plusieurs objectifs. Ling va créer chaque Ling séparément, puis une combinaison.
          </Text>
          <ScrollView style={{ maxHeight: 300 }} showsVerticalScrollIndicator={false}>
            {goals.map((goal, index) => (
              <View key={`${goal.title}-${index}`} style={styles.goalRow}>
                <View style={styles.index}><Text style={styles.indexText}>{index + 1}</Text></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.goalTitle} numberOfLines={1}>{goal.title}</Text>
                  <Text style={styles.goalMeta}>
                    {goal.value} {goal.unit ?? ''} · {goal.frequency ?? 'fréquence à confirmer'}
                    {goal.durationDays ? ` · ${goal.durationDays} jours` : ''}
                  </Text>
                </View>
                <Ionicons name="checkmark-circle" size={16} color={activePalette.primary} />
              </View>
            ))}
          </ScrollView>
          <View style={styles.impact}>
            <Text style={styles.impactTitle}>Impact de la validation</Text>
            <Text style={styles.impactText}>• {goals.length} Ling indépendantes seront créées.</Text>
            <Text style={styles.impactText}>• 1 combinaison technique sera ajoutée.</Text>
            {incompatible ? (
              <Text style={styles.warning}>• Unités incompatibles : aucune somme brute ne sera faite.</Text>
            ) : (
              <Text style={styles.impactText}>• Les historiques resteront rattachés à chaque Ling.</Text>
            )}
          </View>
          <Pressable disabled={saving} onPress={() => void create()} style={[styles.primary, saving && { opacity: 0.5 }]}>
            {saving ? <ActivityIndicator size="small" color={activePalette.background} /> : <Ionicons name="git-merge-outline" size={16} color={activePalette.background} />}
            <Text style={styles.primaryText}>{saving ? 'Création…' : 'Créer les Ling et la combinaison'}</Text>
          </Pressable>
          <Text style={styles.caption}>Rien n’est créé avant ce bouton. Les Ling restent personnalisables ensuite.</Text>
        </View>
      </View>
    </Modal>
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
  subtitle: { color: activePalette.textMuted, fontSize: 12, lineHeight: 16 },
  goalRow: { alignItems: 'center', borderBottomColor: activePalette.border, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', gap: 8, minHeight: 56 },
  index: { alignItems: 'center', backgroundColor: activePalette.primaryContainer, borderRadius: 999, height: 24, justifyContent: 'center', width: 24 },
  indexText: { color: activePalette.primary, fontSize: 12, fontWeight: '900' },
  goalTitle: { color: activePalette.text, fontSize: 12, fontWeight: '700' },
  goalMeta: { color: activePalette.textMuted, fontSize: 12, marginTop: 2 },
  impact: { backgroundColor: activePalette.surfaceSecondary, borderColor: activePalette.border, borderRadius: 12, borderWidth: 1, gap: 4, padding: 10 },
  impactTitle: { color: activePalette.text, fontSize: 12, fontWeight: '900', marginBottom: 1 },
  impactText: { color: activePalette.textSecondary, fontSize: 12, lineHeight: 16 },
  warning: { color: activePalette.gold, fontSize: 12, lineHeight: 16 },
  primary: { alignItems: 'center', backgroundColor: activePalette.primary, borderRadius: 10, flexDirection: 'row', gap: 6, height: 46, justifyContent: 'center' },
  primaryText: { color: activePalette.background, fontSize: 12, fontWeight: '900' },
  caption: { color: activePalette.textMuted, fontSize: 12, textAlign: 'center' },
});
