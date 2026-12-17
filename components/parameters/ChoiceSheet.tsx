import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { AliveCheck, AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';

import { activePalette } from '@/utils/activePalette';

export type ChoiceOption = { label: string; value: string; hint?: string };

export function ChoiceSheet({
  visible,
  title,
  options,
  value,
  onSelect,
  onClose,
}: {
  visible: boolean;
  title: string;
  options: ChoiceOption[];
  value: string;
  onSelect: (value: string) => void;
  onClose: () => void;
}) {
  const [search, setSearch] = useState('');
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return options;
    return options.filter(
      (option) =>
        option.label.toLowerCase().includes(query) ||
        option.hint?.toLowerCase().includes(query),
    );
  }, [options, search]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <Text style={styles.title}>{title}</Text>
          {options.length > 6 ? (
            <TextInput
              effect="trait"
              value={search}
              onChangeText={setSearch}
              placeholder="Rechercher…"
              placeholderTextColor={activePalette.textMuted}
              style={styles.search}
            />
          ) : null}
          <ScrollView style={{ maxHeight: 380 }} keyboardShouldPersistTaps="handled">
            {filtered.map((option) => {
              const selected = option.value === value;
              return (
                <Pressable
                  key={option.value}
                  onPress={() => {
                    onSelect(option.value);
                    onClose();
                  }}
                  style={[styles.row, selected && styles.rowSelected]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.rowLabel, selected && styles.rowLabelSelected]}>{option.label}</Text>
                    {option.hint ? <Text style={styles.rowHint}>{option.hint}</Text> : null}
                  </View>
                  {selected ? <AliveCheck size={18} color={activePalette.primary} /> : null}
                </Pressable>
              );
            })}
          </ScrollView>
          <Pressable onPress={onClose} style={styles.close}>
            <Text style={styles.closeText}>Annuler</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.62)' },
  sheet: { backgroundColor: activePalette.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, gap: 8, padding: 16, paddingTop: 10 },
  handle: { alignSelf: 'center', backgroundColor: activePalette.textMuted, borderRadius: 99, height: 4, marginBottom: 6, width: 38 },
  title: { color: activePalette.text, fontSize: 20, fontWeight: '800' },
  search: { backgroundColor: activePalette.surfaceSecondary, borderColor: activePalette.border, borderRadius: 10, borderWidth: 1, color: activePalette.text, minHeight: 60, paddingHorizontal: 10, fontSize: 20, fontWeight: '700', },
  row: { alignItems: 'center', borderBottomColor: activePalette.border, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', minHeight: 50, paddingHorizontal: 6 },
  rowSelected: { backgroundColor: activePalette.primaryContainer },
  rowLabel: { color: activePalette.text, fontSize: 13, fontWeight: '600' },
  rowLabelSelected: { color: activePalette.primary, fontWeight: '800' },
  rowHint: { color: activePalette.textMuted, fontSize: 12, marginTop: 1 },
  close: { alignItems: 'center', borderColor: activePalette.border, borderRadius: 10, borderWidth: 1, height: 44, justifyContent: 'center', marginTop: 4 },
  closeText: { color: activePalette.text, fontSize: 12, fontWeight: '700' },
});
