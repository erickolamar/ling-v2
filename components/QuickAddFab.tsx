import { Ionicons } from '@expo/vector-icons';
import { useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { activePalette as p } from '@/utils/activePalette';

/**
 * Bouton flottant « + » (bas à droite) : ouvre un petit panneau avec la saisie intelligente
 * (clavier ouvert) et un bouton « Outils » pour accéder directement aux outils.
 */
export function QuickAddFab({ children, onTools, bottom = 92 }: { children: ReactNode; onTools: () => void; bottom?: number }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel="Ajouter" onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.fab, { bottom }, pressed && { opacity: 0.85 }]}>
        <Ionicons name="add" size={30} color={p.background} />
      </Pressable>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.overlay}>
          <Pressable style={styles.backdrop} onPress={() => setOpen(false)} />
          <View style={styles.sheet}>
            <View style={styles.head}>
              <Text style={styles.title}>Nouvelle Ling</Text>
              <Pressable accessibilityRole="button" onPress={() => setOpen(false)} hitSlop={8}><Text style={styles.close}>Fermer</Text></Pressable>
            </View>
            <View onTouchEnd={undefined}>{children}</View>
            <Pressable accessibilityRole="button" onPress={() => { setOpen(false); onTools(); }} style={styles.tools}>
              <Ionicons name="construct-outline" size={17} color={p.text} />
              <Text style={styles.toolsText}>Outils</Text>
              <Text style={styles.toolsHint}>Accès direct aux outils</Text>
              <Ionicons name="chevron-forward" size={15} color={p.textSecondary} />
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  fab: { position: 'absolute', right: 16, width: 56, height: 56, borderRadius: 28, backgroundColor: p.primary, alignItems: 'center', justifyContent: 'center', elevation: 6, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, zIndex: 20 },
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(20,33,61,0.5)' },
  sheet: { backgroundColor: p.surface, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 14, gap: 10 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { color: p.text, fontSize: 16, fontWeight: '800' },
  close: { color: p.textSecondary, fontSize: 13, fontWeight: '700' },
  tools: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1.5, borderColor: p.border, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 11 },
  toolsText: { color: p.text, fontWeight: '800', fontSize: 14 },
  toolsHint: { flex: 1, textAlign: 'right', color: p.textSecondary, fontSize: 11.5 },
});
