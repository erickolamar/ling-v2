import type { PropsWithChildren } from 'react';
import { useEffect, useRef, useState } from 'react';
import { Animated, KeyboardAvoidingView, Modal, Platform, StyleSheet, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { activePalette as p } from '@/utils/activePalette';
import { motion, prefersReducedMotion } from './motion';

/**
 * Demi-écran Ling : voile qui s'estompe, feuille qui monte. Même mouvement que la feuille d'options,
 * sans titre ni bouton imposés — c'est le contenu qui compose l'en-tête et les actions.
 */
export function ModalSheet({ visible, onClose, children, maxHeight = '88%' }: PropsWithChildren<{ visible: boolean; onClose: () => void; maxHeight?: `${number}%` | number }>) {
  const [mounted, setMounted] = useState(visible);
  const t = useRef(new Animated.Value(visible ? 1 : 0)).current;
  useEffect(() => {
    if (visible) setMounted(true);
    if (prefersReducedMotion()) { t.setValue(visible ? 1 : 0); if (!visible) setMounted(false); return undefined; }
    const anim = Animated.timing(t, { toValue: visible ? 1 : 0, duration: visible ? motion.base + 60 : motion.quick + 40, easing: motion.easeOut, useNativeDriver: true });
    anim.start(({ finished }) => { if (finished && !visible) setMounted(false); });
    return () => anim.stop();
  }, [visible, t]);
  return (
    <Modal animationType="none" onRequestClose={onClose} transparent visible={mounted}>
      <Animated.View style={[styles.scrim, { opacity: t }]}>
        <Pressable accessibilityLabel="Fermer" onPress={onClose} style={StyleSheet.absoluteFill} />
      </Animated.View>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} pointerEvents="box-none" style={styles.layer}>
        <Animated.View style={[styles.sheet, { maxHeight, transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [480, 0] }) }] }]}>
          <View style={styles.grab} />
          {children}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(20,33,61,0.45)' },
  layer: { flex: 1, justifyContent: 'flex-end' },
  sheet: { backgroundColor: p.background, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 14, paddingTop: 9, paddingBottom: 18, gap: 9 },
  grab: { alignSelf: 'center', width: 40, height: 5, borderRadius: 5, backgroundColor: p.border },
});
