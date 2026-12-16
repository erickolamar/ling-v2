import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import { effectsReduced } from '@/utils/effects';

/** Durées et courbes uniques pour toute l'application (150–320 ms). */
export const motion = {
  press: 100,
  quick: 140,
  base: 220,
  slow: 420,
  ring: 900,
  easeOut: Easing.out(Easing.cubic),
  easeInOut: Easing.inOut(Easing.cubic),
  spring: { friction: 7, tension: 140 },
} as const;

let reduced = false;
if (Platform.OS !== 'web') {
  AccessibilityInfo.isReduceMotionEnabled().then((value) => { reduced = value; }).catch(() => {});
}
export const prefersReducedMotion = () => reduced || effectsReduced() ||
  (Platform.OS === 'web' && typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

export type HapticKind = 'tap' | 'select' | 'success' | 'warning';
/** Retour tactile discret ; sans effet sur le web ou si indisponible. */
export function haptic(kind: HapticKind = 'tap') {
  if (Platform.OS === 'web') return;
  try {
    if (kind === 'tap') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    else if (kind === 'select') void Haptics.selectionAsync();
    else if (kind === 'success') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    else void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
  } catch {
    // ignore
  }
}

/** Valeur animée 0→1 déclenchée au montage (entrées de cartes, anneaux). */
export function useEnter(delay = 0, duration: number = motion.base) {
  const value = useRef(new Animated.Value(prefersReducedMotion() ? 1 : 0)).current;
  useEffect(() => {
    if (prefersReducedMotion()) { value.setValue(1); return undefined; }
    const anim = Animated.timing(value, { toValue: 1, duration, delay, easing: motion.easeOut, useNativeDriver: Platform.OS !== 'web' });
    anim.start();
    return () => anim.stop();
  }, [delay, duration, value]);
  return value;
}

/** Compteur animé : 13 → 42 avec une courbe douce. */
export function useCountUp(target: number, duration: number = motion.slow) {
  const [shown, setShown] = useState(prefersReducedMotion() ? target : 0);
  const from = useRef(prefersReducedMotion() ? target : 0);
  useEffect(() => {
    if (prefersReducedMotion()) { setShown(target); from.current = target; return undefined; }
    const start = Date.now();
    const origin = from.current;
    let frame: ReturnType<typeof setTimeout>;
    const tick = () => {
      const t = Math.min(1, (Date.now() - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = origin + (target - origin) * eased;
      setShown(next);
      if (t < 1) frame = setTimeout(tick, 16); else from.current = target;
    };
    tick();
    return () => clearTimeout(frame);
  }, [target, duration]);
  return Math.round(shown);
}
