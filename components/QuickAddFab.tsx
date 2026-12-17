import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';
import { usePathname, useRouter } from 'expo-router';
import type { ComponentProps } from 'react';

import { unpinWindow, usePinnedWindows, windowTarget } from '@/utils/pinnedWindows';

import { elevation } from '@/components/kit/elevation';
import { activePalette as p } from '@/utils/activePalette';

/**
 * Bouton flottant « + » (bas à droite) : ouvre un petit panneau avec la saisie intelligente
 * (clavier ouvert) et un bouton « Outils » pour accéder directement aux outils.
 */
export function QuickAddFab({ children, onTools, bottom = 92 }: { children: ReactNode; onTools: () => void; bottom?: number }) {
  const [open, setOpen] = useState(false);
  const [quick, setQuick] = useState(false);
  const [edit, setEdit] = useState(false);
  const router = useRouter();
  const pathname = usePathname();
  // Une fenêtre s'ouvre (Ling créée, outil…) : la feuille du « + » se referme d'elle-même.
  useEffect(() => { setOpen(false); setQuick(false); setEdit(false); }, [pathname]);
  const pins = usePinnedWindows();
  const go = (fn: () => void) => { setQuick(false); setEdit(false); fn(); };
  const actions: { icon: ComponentProps<typeof Ionicons>['name']; label: string; run: () => void }[] = [
    { icon: 'add-circle-outline', label: 'Nouvelle Ling', run: () => router.push('/NouvelleLing' as never) },
    { icon: 'create-outline', label: 'Saisie rapide', run: () => setOpen(true) },
    { icon: 'stopwatch-outline', label: 'Chrono', run: onTools },
    { icon: 'checkmark-circle-outline', label: 'Réalisation', run: () => router.push('/(tabs)/journee' as never) },
    { icon: 'construct-outline', label: 'Outils', run: onTools },
  ];
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel="Ajouter" onPress={() => setOpen(true)} onLongPress={() => setQuick(true)} delayLongPress={350}
        style={({ pressed }) => [styles.fab, { bottom }, pressed && { opacity: 0.85 }]}>
        <Ionicons name="add" size={30} color={p.background} />
      </Pressable>
      <Modal visible={quick} transparent animationType="slide" onRequestClose={() => setQuick(false)}>
        <View style={styles.overlay}>
          <Pressable style={styles.backdrop} onPress={() => { setQuick(false); setEdit(false); }} />
          <View style={styles.sheet}>
            <View style={styles.head}>
              <Text style={styles.title}>Accès rapide</Text>
              <Pressable accessibilityRole="button" onPress={() => { setQuick(false); setEdit(false); }} hitSlop={8}><Text style={styles.close}>Fermer</Text></Pressable>
            </View>
            <View style={styles.grid}>
              {actions.map((a) => (
                <Pressable key={a.label} accessibilityRole="button" onPress={() => go(a.run)} style={styles.tile}>
                  <View style={styles.tileIcon}><Ionicons name={a.icon} size={20} color={p.primary} /></View>
                  <Text numberOfLines={1} style={styles.tileText}>{a.label}</Text>
                </Pressable>
              ))}
            </View>
            {pins.length ? (
              <>
                <View style={styles.head}>
                  <Text style={styles.section}>Épinglés</Text>
                  <Pressable accessibilityRole="button" onPress={() => setEdit((v) => !v)} hitSlop={8}><Text style={styles.close}>{edit ? 'Terminé' : 'Modifier'}</Text></Pressable>
                </View>
                <View style={styles.grid}>
                  {pins.slice(0, 6).map((w) => (
                    <Pressable key={w.key} accessibilityRole="button" onPress={() => (edit ? unpinWindow(w.key) : go(() => router.push(windowTarget(w) as never)))} style={[styles.tile, styles.pinTile]}>
                      <Ionicons name={(edit ? 'close-circle' : (w.icon as ComponentProps<typeof Ionicons>['name'])) ?? 'pin-outline'} size={18} color={edit ? '#C23B4E' : p.text} />
                      <Text numberOfLines={1} style={styles.tileText}>{w.title}</Text>
                      <Text numberOfLines={1} style={styles.tileSub}>{w.follow ? 'en cours' : w.subtitle ?? ' '}</Text>
                    </Pressable>
                  ))}
                </View>
              </>
            ) : <Text style={styles.empty}>Épinglez une fenêtre avec la punaise en haut : elle apparaîtra ici.</Text>}
          </View>
        </View>
      </Modal>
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
  fab: { position: 'absolute', right: 16, width: 56, height: 56, borderRadius: 28, backgroundColor: p.primary, alignItems: 'center', justifyContent: 'center', ...elevation(2), zIndex: 20 },
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(20,33,61,0.5)' },
  sheet: { backgroundColor: p.surface, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 14, gap: 10 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { color: p.text, fontSize: 16, fontWeight: '800' },
  close: { color: p.textSecondary, fontSize: 13, fontWeight: '700' },
  tools: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1.5, borderColor: p.border, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 11 },
  section: { color: p.textMuted, fontSize: 12, fontWeight: '800', letterSpacing: 0.4, textTransform: 'uppercase' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { width: '31.5%', backgroundColor: p.surfaceSecondary, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 8, alignItems: 'center', gap: 5 },
  pinTile: { backgroundColor: p.surface, borderWidth: 1, borderColor: p.border },
  tileIcon: { width: 34, height: 34, borderRadius: 11, backgroundColor: p.primaryContainer, alignItems: 'center', justifyContent: 'center' },
  tileText: { color: p.text, fontSize: 12, fontWeight: '800', textAlign: 'center' },
  tileSub: { color: p.textMuted, fontSize: 12, fontWeight: '600' },
  empty: { color: p.textMuted, fontSize: 12 },
  toolsText: { color: p.text, fontWeight: '800', fontSize: 14 },
  toolsHint: { flex: 1, textAlign: 'right', color: p.textSecondary, fontSize: 12 },
});
