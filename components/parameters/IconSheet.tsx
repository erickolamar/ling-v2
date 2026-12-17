import { Ionicons } from '@expo/vector-icons';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { activePalette } from '@/utils/activePalette';
import { lingIconKeys, lingIcons, type LingIconKey } from '@/utils/lingIcons';

export function IconSheet({
  visible,
  value,
  onSelect,
  onClose,
}: {
  visible: boolean;
  value?: string;
  onSelect: (key: LingIconKey) => void;
  onClose: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <Text style={styles.title}>Choisir une icône</Text>
          <ScrollView contentContainerStyle={styles.grid} showsVerticalScrollIndicator={false}>
            {lingIconKeys.map((key) => {
              const icon = lingIcons[key];
              const selected = value === key;
              return (
                <Pressable
                  key={key}
                  onPress={() => {
                    onSelect(key);
                    onClose();
                  }}
                  style={[styles.choice, selected && styles.choiceActive]}
                >
                  <Ionicons name={icon.icon} size={20} color={icon.color} />
                  <Text style={[styles.label, selected && styles.labelActive]} numberOfLines={1}>{icon.label}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
          <Pressable onPress={onClose} style={styles.close}><Text style={styles.closeText}>Annuler</Text></Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.62)' },
  sheet: { backgroundColor: activePalette.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '78%', padding: 16, paddingTop: 10 },
  handle: { alignSelf: 'center', backgroundColor: activePalette.textMuted, borderRadius: 99, height: 4, marginBottom: 8, width: 38 },
  title: { color: activePalette.text, fontSize: 19, fontWeight: '800', marginBottom: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  choice: { alignItems: 'center', backgroundColor: activePalette.surfaceSecondary, borderColor: activePalette.border, borderRadius: 10, borderWidth: 1, gap: 3, paddingVertical: 8, width: '31.8%' },
  choiceActive: { backgroundColor: activePalette.primaryContainer, borderColor: activePalette.primary },
  label: { color: activePalette.textSecondary, fontSize: 12 },
  labelActive: { color: activePalette.primary, fontWeight: '800' },
  close: { alignItems: 'center', borderColor: activePalette.border, borderRadius: 10, borderWidth: 1, height: 42, justifyContent: 'center', marginTop: 8 },
  closeText: { color: activePalette.text, fontSize: 12, fontWeight: '700' },
});
