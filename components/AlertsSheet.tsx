import { Ionicons } from '@expo/vector-icons';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';
import { Modal } from 'react-native';

import { activePalette as p } from '@/utils/activePalette';

export type AlertItem = { id: string; title: string; subtitle?: string; tone: 'bad' | 'warn' | 'info'; onPress?: () => void };

const toneColor = { bad: p.danger, warn: p.gold, info: p.info } as const;

/** Panneau des alertes (cloche) : ce qui demande une action, du plus urgent au moins urgent. */
export function AlertsSheet({ visible, items, onClose, title = 'Alertes' }: { visible: boolean; items: AlertItem[]; onClose: () => void; title?: string }) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.head}>
            <Text style={styles.title}>{title}</Text>
            <Pressable accessibilityRole="button" onPress={onClose} hitSlop={8}><Text style={styles.close}>Fermer</Text></Pressable>
          </View>
          <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false}>
            {items.length === 0 ? <Text style={styles.empty}>Rien d’urgent. Tout est à jour.</Text> : items.map((item) => (
              <Pressable key={item.id} accessibilityRole="button" onPress={() => { onClose(); item.onPress?.(); }} style={styles.row}>
                <View style={[styles.dot, { backgroundColor: toneColor[item.tone] }]} />
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={2} style={styles.rowTitle}>{item.title}</Text>
                  {item.subtitle ? <Text numberOfLines={2} style={styles.rowSub}>{item.subtitle}</Text> : null}
                </View>
                <Ionicons name="chevron-forward" size={15} color={p.textSecondary} />
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(20,33,61,0.5)' },
  sheet: { backgroundColor: p.surface, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 14, gap: 8 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { color: p.text, fontSize: 17, fontWeight: '800' },
  close: { color: p.textSecondary, fontSize: 13, fontWeight: '700' },
  empty: { color: p.textSecondary, textAlign: 'center', paddingVertical: 24 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, borderTopWidth: 1, borderTopColor: p.border },
  dot: { width: 9, height: 9, borderRadius: 5 },
  rowTitle: { color: p.text, fontWeight: '800', fontSize: 14 },
  rowSub: { color: p.textSecondary, fontSize: 12, marginTop: 1 },
});
