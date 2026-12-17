import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, PressableProps, StyleProp, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';

import { activePalette as p } from '@/utils/activePalette';
import { EASE, MOTION, dur, haptic, motionOff, pop, useBreathe, useCountUp, useSweepLoop } from '@/utils/motion';

/**
 * Les effets de validation de Ling, réunis ici pour que toutes les fenêtres
 * réagissent de la même façon : carte qui s'enfonce, coche qui se dessine,
 * nombre qui monte, message qui glisse, voile de chargement, flamme de série,
 * balayage doré de la clôture.
 */

/** Carte ou bouton : s'enfonce légèrement à l'appui, avec une vibration courte. */
export function AlivePressable({ style, onPressIn, children, ...rest }: PressableProps & { style?: PressableProps['style'] }) {
  const scale = rest.disabled ? 1 : 0.985;
  return (
    <Pressable
      {...rest}
      onPressIn={(e) => { haptic('tick'); onPressIn?.(e); }}
      style={(state) => [
        typeof style === 'function' ? style(state) : style,
        state.pressed && !motionOff() ? { transform: [{ scale }] } : null,
      ]}
    >
      {children as React.ReactNode}
    </Pressable>
  );
}

/** Coche qui apparaît en se dessinant, avec un petit rebond. */
export function AliveCheck({ size = 16, color, style }: { size?: number; color?: string; style?: StyleProp<ViewStyle> }) {
  const scale = useRef(new Animated.Value(motionOff() ? 1 : 0)).current;
  useEffect(() => {
    if (motionOff()) { scale.setValue(1); return; }
    scale.setValue(0.4);
    Animated.timing(scale, { toValue: 1, duration: dur(MOTION.check), easing: EASE.out, useNativeDriver: true }).start();
    haptic('tick');
  }, [scale]);
  return (
    <Animated.View style={[{ transform: [{ scale }] }, style]}>
      <Ionicons name="checkmark" size={size} color={color ?? p.primaryText} />
    </Animated.View>
  );
}

/** Nombre qui monte en comptant jusqu'à sa valeur. */
export function AliveNumber({ value, style, suffix, prefix }: { value: number; style?: StyleProp<TextStyle>; suffix?: string; prefix?: string }) {
  const shown = useCountUp(Math.round(Number.isFinite(value) ? value : 0));
  return <Text style={style}>{prefix ?? ''}{shown.toLocaleString('fr-FR')}{suffix ?? ''}</Text>;
}

/**
 * Valeur d'une carte de tableau de bord : si elle commence par un nombre, il
 * monte en comptant et l'unité reste telle quelle (« 12 j », « 85 % »).
 */
export function AliveValue({ value, style, format }: {
  value: string; style?: StyleProp<TextStyle>; format?: (n: number) => string;
}) {
  const match = /^(-?\d(?:[\d.\u00a0\u202f ]*\d)?)(\s*)(\D.*)?$/.exec(value.trim());
  const numeric = match ? Number(match[1].replace(/[^\d-]/g, '')) : NaN;
  const shown = useCountUp(Number.isFinite(numeric) ? numeric : 0, MOTION.count);
  if (!match || !Number.isFinite(numeric)) return <Text style={style}>{value}</Text>;
  return (
    <Text style={style}>
      {format ? format(shown) : shown.toLocaleString('fr-FR')}{match[2] ?? ''}{match[3] ?? ''}
    </Text>
  );
}

/** Message de confirmation qui glisse puis s'efface. */
export function AliveToast({ message, onDone, style }: { message: string | null; onDone?: () => void; style?: StyleProp<ViewStyle> }) {
  const slide = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!message) return;
    Animated.timing(slide, { toValue: 1, duration: dur(MOTION.toast), easing: EASE.out, useNativeDriver: true }).start();
    const t = setTimeout(() => {
      Animated.timing(slide, { toValue: 0, duration: dur(MOTION.toast), easing: EASE.out, useNativeDriver: true }).start(() => onDone?.());
    }, MOTION.toastHold);
    return () => clearTimeout(t);
  }, [message, onDone, slide]);
  if (!message) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.toast,
        { backgroundColor: p.surfaceSecondary, borderColor: p.gold },
        { opacity: slide, transform: [{ translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] },
        style,
      ]}
    >
      <Text style={[styles.toastText, { color: p.text }]}>{message}</Text>
    </Animated.View>
  );
}

/** Voile de chargement qui glisse, à la place d'une roue qui tourne. */
export function LoadingVeil({ lines = 3, style }: { lines?: number; style?: StyleProp<ViewStyle> }) {
  const sweep = useSweepLoop(true);
  return (
    <View style={[styles.veil, style]}>
      {Array.from({ length: lines }).map((_, i) => (
        <View key={i} style={[styles.veilLine, { backgroundColor: p.surfaceSecondary, width: i === lines - 1 ? '60%' : '100%' }]}>
          <Animated.View
            style={[
              styles.veilShine,
              { backgroundColor: p.borderLight, transform: [{ translateX: sweep.interpolate({ inputRange: [0, 1], outputRange: [-220, 220] }) }] },
            ]}
          />
        </View>
      ))}
    </View>
  );
}

/** Flamme qui respire tant que la série tient. */
export function AliveFlame({ size = 16, active = true, color }: { size?: number; active?: boolean; color?: string }) {
  const breathe = useBreathe(active, MOTION.flame);
  return (
    <Animated.View
      style={{
        transform: [
          { scale: breathe.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] }) },
          { rotate: breathe.interpolate({ inputRange: [0, 1], outputRange: ['-3deg', '3deg'] }) },
        ],
      }}
    >
      <Ionicons name="flame" size={size} color={color ?? p.gold} />
    </Animated.View>
  );
}

/** Balayage doré qui traverse un bilan à la clôture. */
export function GoldSweep({ play, style }: { play: boolean; style?: StyleProp<ViewStyle> }) {
  const x = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!play || motionOff()) return;
    x.setValue(0);
    Animated.timing(x, { toValue: 1, duration: dur(MOTION.sweep), easing: EASE.out, useNativeDriver: true }).start();
  }, [play, x]);
  if (!play || motionOff()) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.sweep,
        {
          backgroundColor: p.gold,
          opacity: x.interpolate({ inputRange: [0, 0.2, 0.8, 1], outputRange: [0, 0.18, 0.12, 0] }),
          transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [-320, 320] }) }, { rotate: '12deg' }],
        },
        style,
      ]}
    />
  );
}

/** Icône d'onglet : elle se remplit et rebondit quand l'onglet devient actif. */
export function AliveTabIcon({ name, size, color, focused }: {
  name: keyof typeof Ionicons.glyphMap; size: number; color: string; focused?: boolean;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (focused) pop(scale, 1.22);
  }, [focused, scale]);
  const filled = (focused && String(name).endsWith('-outline')
    ? String(name).replace(/-outline$/, '')
    : name) as keyof typeof Ionicons.glyphMap;
  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Ionicons name={filled} size={size} color={color} />
    </Animated.View>
  );
}

/** Anneau ou barre qui se remplit à l'ouverture : rend la part à afficher (0 → 1). */
export { useReveal } from '@/utils/motion';

/** Petit rebond à déclencher soi-même (coche déjà présente, compteur). */
export { pop };

const styles = StyleSheet.create({
  sweep: { bottom: -40, position: 'absolute', top: -40, width: 90 },
  toast: { borderRadius: 14, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 11 },
  toastText: { fontSize: 14, fontWeight: '600' },
  veil: { gap: 8, paddingVertical: 6 },
  veilLine: { borderRadius: 7, height: 14, overflow: 'hidden' },
  veilShine: { bottom: 0, opacity: 0.6, position: 'absolute', top: 0, width: 90 },
});
