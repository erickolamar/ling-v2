import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { activePalette as p } from '@/utils/activePalette';
import { getTrackingTypeLabel } from '@/utils/types';
import type { SmartParse } from '@/utils/smartInput';

import { cardLook } from '@/components/kit/elevation';
type Props = {
  visible: boolean;
  parse: SmartParse | null;
  onClose: () => void;
  onContinue: (parse: SmartParse) => void;
};

export function SmartDraftReviewSheet({ visible, parse, onClose, onContinue }: Props) {
  const [duration, setDuration] = useState(30);

  useEffect(() => {
    if (parse?.durationDays) setDuration(parse.durationDays);
  }, [parse]);

  if (!parse) return null;

  const type = parse.type ?? 'valeur_simple';
  const label = getTrackingTypeLabel(type);
  const missingDuration = !parse.durationDays;
  const valueLabel = parse.value !== undefined
    ? `${parse.value}${parse.unit ? ` ${parse.unit}` : ''}`
    : null;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={styles.headerIcon}><Ionicons name="sparkles" size={18} color={p.background} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.eyebrow}>LING A COMPRIS</Text>
              <Text style={styles.title}>Vérifions ensemble</Text>
            </View>
            <Pressable onPress={onClose} style={styles.close}><Ionicons name="close" size={19} color={p.text} /></Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
            <View style={styles.summary}>
              <Text style={styles.summaryTitle}>{parse.draftTitle || parse.raw}</Text>
              <View style={styles.chips}>
                <Chip label={label} icon="layers-outline" />
                {parse.frequency ? <Chip label={parse.frequency} icon="repeat-outline" /> : null}
                {valueLabel ? <Chip label={valueLabel} icon="speedometer-outline" /> : null}
                {parse.durationDays ? <Chip label={`${parse.durationDays} jours`} icon="calendar-outline" /> : null}
              </View>
            </View>

            {missingDuration ? (
              <View style={styles.questionCard}>
                <Text style={styles.questionEyebrow}>IL ME MANQUE UNE INFORMATION</Text>
                <Text style={styles.question}>Pendant combien de temps voulez-vous suivre cette Ling ?</Text>
                <View style={styles.whyRow}>
                  <Ionicons name="information-circle-outline" size={14} color={p.primary} />
                  <Text style={styles.why}>Sans date de fin, je ne peux pas calculer votre rythme ni votre progression.</Text>
                </View>
                <View style={styles.choices}>
                  {[30, 90, 180].map((days) => (
                    <Pressable key={days} onPress={() => setDuration(days)} style={[styles.choice, duration === days && styles.choiceActive]}>
                      <Text style={[styles.choiceValue, duration === days && styles.choiceValueActive]}>{days}</Text>
                      <Text style={[styles.choiceLabel, duration === days && styles.choiceLabelActive]}>jours</Text>
                    </Pressable>
                  ))}
                </View>
                <Text style={styles.defaultHint}>Proposition Ling : {duration} jours. Vous pourrez modifier plus tard.</Text>
              </View>
            ) : (
              <View style={styles.okCard}>
                <Ionicons name="checkmark-circle" size={18} color={p.primary} />
                <Text style={styles.okText}>Toutes les informations essentielles sont présentes.</Text>
              </View>
            )}

            {type === 'chronocompta' ? (
              <View style={styles.noteCard}>
                <Text style={styles.noteTitle}>Chronocompta détecté</Text>
                <Text style={styles.noteText}>Objectif en heures et paliers seront vérifiés dans l’étape suivante.</Text>
              </View>
            ) : null}

            <View style={styles.actions}>
              <Pressable onPress={onClose} style={styles.secondary}><Text style={styles.secondaryText}>Modifier la phrase</Text></Pressable>
              <Pressable onPress={() => onContinue({ ...parse, durationDays: duration })} style={styles.primary}>
                <Text style={styles.primaryText}>Continuer</Text>
                <Ionicons name="arrow-forward" size={16} color={p.background} />
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function Chip({ label, icon }: { label: string; icon: React.ComponentProps<typeof Ionicons>['name'] }) {
  return (
    <View style={styles.chip}>
      <Ionicons name={icon} size={11} color={p.primary} />
      <Text style={styles.chipText}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.62)' },
  sheet: { backgroundColor: p.background, borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '88%', padding: 16, paddingBottom: 24 },
  handle: { alignSelf: 'center', backgroundColor: p.border, borderRadius: 99, height: 4, marginBottom: 12, width: 38 },
  header: { alignItems: 'center', flexDirection: 'row', gap: 9 },
  headerIcon: { alignItems: 'center', backgroundColor: p.primary, borderRadius: 10, height: 38, justifyContent: 'center', width: 38 },
  eyebrow: { color: p.primary, fontSize: 12, fontWeight: '900', letterSpacing: 1 },
  title: { color: p.text, fontSize: 20, fontWeight: '900', marginTop: 1 },
  close: { alignItems: 'center', height: 34, justifyContent: 'center', width: 34 },
  content: { gap: 10, paddingTop: 12 },
  summary: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 13, borderWidth: 1, gap: 7, padding: 12, ...cardLook(1) },
  summaryTitle: { color: p.text, fontSize: 16, fontWeight: '900' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  chip: { alignItems: 'center', backgroundColor: p.primaryContainer, borderRadius: 99, flexDirection: 'row', gap: 4, paddingHorizontal: 8, paddingVertical: 5 },
  chipText: { color: p.primary, fontSize: 12, fontWeight: '800' },
  questionCard: { backgroundColor: p.surface, borderColor: p.primary, borderRadius: 13, borderWidth: 1, gap: 8, padding: 12, ...cardLook(1) },
  questionEyebrow: { color: p.primary, fontSize: 12, fontWeight: '900', letterSpacing: 0.8 },
  question: { color: p.text, fontSize: 14, fontWeight: '900', lineHeight: 19 },
  whyRow: { flexDirection: 'row', gap: 5 },
  why: { color: p.textSecondary, flex: 1, fontSize: 12, lineHeight: 16 },
  choices: { flexDirection: 'row', gap: 6 },
  choice: { alignItems: 'center', backgroundColor: p.surfaceSecondary, borderColor: p.border, borderRadius: 10, borderWidth: 1, flex: 1, paddingVertical: 9 },
  choiceActive: { backgroundColor: p.primary, borderColor: p.primary },
  choiceValue: { color: p.text, fontSize: 18, fontWeight: '900' },
  choiceValueActive: { color: p.background },
  choiceLabel: { color: p.textMuted, fontSize: 12 },
  choiceLabelActive: { color: p.background, fontWeight: '800' },
  defaultHint: { color: p.textMuted, fontSize: 12 },
  okCard: { alignItems: 'center', backgroundColor: p.primaryContainer, borderRadius: 10, flexDirection: 'row', gap: 6, padding: 10 },
  okText: { color: p.text, flex: 1, fontSize: 12, fontWeight: '700' },
  noteCard: { backgroundColor: p.surfaceSecondary, borderColor: p.border, borderRadius: 10, borderWidth: 1, gap: 3, padding: 10 },
  noteTitle: { color: p.text, fontSize: 12, fontWeight: '900' },
  noteText: { color: p.textMuted, fontSize: 12, lineHeight: 16 },
  actions: { flexDirection: 'row', gap: 7, marginTop: 3 },
  secondary: { alignItems: 'center', borderColor: p.border, borderRadius: 10, borderWidth: 1, flex: 1, height: 46, justifyContent: 'center' },
  secondaryText: { color: p.textSecondary, fontSize: 12, fontWeight: '700' },
  primary: { alignItems: 'center', backgroundColor: p.primary, borderRadius: 10, flex: 1, flexDirection: 'row', gap: 5, height: 46, justifyContent: 'center' },
  primaryText: { color: p.background, fontSize: 12, fontWeight: '900' },
});
