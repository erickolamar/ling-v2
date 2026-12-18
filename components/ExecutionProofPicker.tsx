import { useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { Alert, Modal, Pressable as RNPressable, StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { activePalette as p } from '@/utils/activePalette';

type Props = {
  value: string | null;
  onChange: (value: string | null) => void;
  disabled?: boolean;
  /** Affiche seulement une petite pastille ; le choix de la photo s'ouvre au clic. */
  collapsed?: boolean;
  /** Une icône discrète (◉) dans la barre ; le choix de la photo s'ouvre en feuille. */
  icon?: boolean;
};

export function ExecutionProofPicker({ value, onChange, disabled, collapsed, icon }: Props) {
  const [open, setOpen] = useState(false);
  const pick = async (camera: boolean) => {
    if (disabled) return;
    try {
      const permission = camera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Permission requise', 'Autorisez l’accès aux photos pour ajouter une preuve.');
        return;
      }
      const result = camera
        ? await ImagePicker.launchCameraAsync({ allowsEditing: true, quality: 0.7 })
        : await ImagePicker.launchImageLibraryAsync({ allowsEditing: true, quality: 0.7, mediaTypes: ['images'] });
      if (!result.canceled && result.assets[0]?.uri) {
        onChange(result.assets[0].uri);
      }
    } catch (error) {
      Alert.alert('Photo impossible', error instanceof Error ? error.message : 'Réessayez.');
    }
  };

  const iconButton = icon ? (
    <Pressable accessibilityRole="button" accessibilityLabel={value ? 'Photo preuve jointe' : 'Ajouter une preuve'} disabled={disabled} onPress={() => setOpen(true)}
      style={{ alignItems: 'center', borderColor: value ? p.primary : p.border, borderRadius: 8, borderWidth: 1, height: 26, justifyContent: 'center', width: 26 }}>
      <Ionicons name={value ? 'camera' : 'camera-outline'} size={14} color={value ? p.primary : p.textMuted} />
    </Pressable>
  ) : null;
  if (icon && !open) return iconButton;

  if (collapsed && !open && !value && !icon) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Ajouter une preuve"
        onPress={() => setOpen(true)}
        disabled={disabled}
        style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: p.border, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 }}
      >
        <Ionicons name="camera-outline" size={16} color={p.primary} />
        <Text style={{ color: p.text, fontSize: 13, fontWeight: '600' }}>Preuve</Text>
      </Pressable>
    );
  }

  const card = (
    <View style={styles.card}>
      <View style={styles.header}>
        <Ionicons name="camera-outline" size={16} color={p.primary} />
        <Text style={styles.title}>Photo preuve</Text>
        <Text style={styles.optional}>facultatif</Text>
      </View>
      {value ? (
        <View style={styles.previewRow}>
          <Image source={{ uri: value }} style={styles.preview} contentFit="cover" />
          <View style={{ flex: 1 }}>
            <Text style={styles.selected}>Photo sélectionnée</Text>
            <Text style={styles.hint}>Elle sera jointe au rapport d’exécution.</Text>
          </View>
          <Pressable onPress={() => onChange(null)} style={styles.remove} disabled={disabled}>
            <Ionicons name="trash-outline" size={16} color={p.danger} />
          </Pressable>
        </View>
      ) : (
        <View style={styles.actions}>
          <Pressable onPress={() => void pick(true)} style={styles.action} disabled={disabled}>
            <Ionicons name="camera" size={16} color={p.text} />
            <Text style={styles.actionText}>Prendre</Text>
          </Pressable>
          <Pressable onPress={() => void pick(false)} style={styles.action} disabled={disabled}>
            <Ionicons name="images-outline" size={16} color={p.text} />
            <Text style={styles.actionText}>Choisir</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
  if (icon) {
    return (
      <>
        {iconButton}
        <Modal transparent animationType="fade" visible onRequestClose={() => setOpen(false)}>
          <View style={{ backgroundColor: 'rgba(4,7,14,0.55)', flex: 1, justifyContent: 'flex-end' }}>
            <RNPressable style={{ flex: 1 }} onPress={() => setOpen(false)} />
            <View style={{ backgroundColor: p.surface, borderTopLeftRadius: 22, borderTopRightRadius: 22, gap: 10, padding: 14, paddingBottom: 22 }}>
              {card}
            </View>
          </View>
        </Modal>
      </>
    );
  }
  return card;
}

const styles = StyleSheet.create({
  card: { width: '100%', backgroundColor: p.surfaceSecondary, borderColor: p.border, borderRadius: 10, borderWidth: 1, gap: 6, padding: 9 },
  header: { alignItems: 'center', flexDirection: 'row', gap: 5 },
  title: { color: p.text, fontSize: 12, fontWeight: '800', flex: 1 },
  optional: { color: p.textMuted, fontSize: 12 },
  actions: { flexDirection: 'row', gap: 6 },
  action: { alignItems: 'center', backgroundColor: p.surface, borderColor: p.border, borderRadius: 8, borderWidth: 1, flexDirection: 'row', gap: 4, height: 36, justifyContent: 'center', paddingHorizontal: 10 },
  actionText: { color: p.text, fontSize: 12, fontWeight: '700' },
  previewRow: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  preview: { borderRadius: 7, height: 48, width: 48 },
  selected: { color: p.text, fontSize: 12, fontWeight: '700' },
  hint: { color: p.textMuted, fontSize: 12, marginTop: 1 },
  remove: { alignItems: 'center', height: 30, justifyContent: 'center', width: 28 },
});
