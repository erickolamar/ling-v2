import { useEffect, useRef } from 'react';
import { Animated, Easing } from 'react-native';

import { haptic as kitHaptic, prefersReducedMotion, useCountUp as kitCountUp } from '@/components/kit/motion';
import { useEffectsReduced } from '@/utils/effects';

/**
 * Socle du mouvement de Ling : des durées et des courbes uniques pour toute
 * l'application, et un seul interrupteur pour tout couper (« Effets réduits »
 * du réglage, ou le réglage du téléphone « moins d'animations »).
 */
export const MOTION = {
  /** Champ de saisie : bordure, fond, léger soulèvement. */
  field: 220,
  /** Trait doré qui se dessine sous un champ. */
  stroke: 320,
  /** Coche qui se dessine. */
  check: 280,
  /** Carte que l'on enfonce à l'appui. */
  press: 120,
  /** Nombre qui monte en comptant. */
  count: 520,
  /** Anneau ou barre qui se remplit. */
  fill: 700,
  /** Balayage doré de la clôture. */
  sweep: 900,
  /** Respiration du halo (un cycle complet). */
  breathe: 2400,
  /** Flamme de la série (un cycle complet). */
  flame: 1600,
  /** Voile du chargement (un passage). */
  shimmer: 1300,
  /** Message de confirmation qui glisse. */
  toast: 300,
  /** Temps d'affichage d'un message de confirmation. */
  toastHold: 2200,
} as const;

export const EASE = {
  /** Sortie franche : la valeur par défaut de Ling. */
  out: Easing.bezier(0.2, 0, 0, 1),
  inOut: Easing.inOut(Easing.ease),
  linear: Easing.linear,
};

/** Vrai quand aucune animation ne doit jouer (« Effets réduits » ou réglage du téléphone). */
export const motionOff = prefersReducedMotion;

/** Durée réelle d'une animation : 0 si les effets sont coupés. */
export function dur(ms: number): number {
  return motionOff() ? 0 : ms;
}

type TimingOptions = {
  easing?: (value: number) => number;
  delay?: number;
  useNativeDriver?: boolean;
};

/** Animation de base : même courbe partout, durée 0 si les effets sont coupés. */
export function timing(value: Animated.Value, toValue: number, ms: number, options: TimingOptions = {}) {
  return Animated.timing(value, {
    toValue,
    duration: dur(ms),
    easing: options.easing ?? EASE.out,
    delay: options.delay ? dur(options.delay) : 0,
    useNativeDriver: options.useNativeDriver ?? true,
  });
}

/** Lance une animation sans attendre sa fin. */
export function run(value: Animated.Value, toValue: number, ms: number, options: TimingOptions = {}) {
  timing(value, toValue, ms, options).start();
}

/** Petit rebond (coche, nombre) : 1 → 1,18 → 1. */
export function pop(value: Animated.Value, peak = 1.18) {
  if (motionOff()) return;
  value.setValue(1);
  Animated.sequence([
    timing(value, peak, MOTION.check * 0.4),
    timing(value, 1, MOTION.check * 0.6),
  ]).start();
}

/** Valeur qui respire entre 0 et 1 tant que `active` est vrai (halo, flamme). */
export function useBreathe(active: boolean, cycle: number = MOTION.breathe) {
  const reduced = useEffectsReduced();
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!active || reduced || motionOff()) {
      value.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(value, { toValue: 1, duration: cycle / 2, easing: EASE.inOut, useNativeDriver: true }),
        Animated.timing(value, { toValue: 0, duration: cycle / 2, easing: EASE.inOut, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => { loop.stop(); value.setValue(0); };
  }, [active, cycle, reduced, value]);
  return value;
}

/** Valeur qui tourne sans fin de 0 à 1 (voile du chargement). */
export function useSweepLoop(active: boolean, cycle: number = MOTION.shimmer) {
  const reduced = useEffectsReduced();
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!active || reduced || motionOff()) { value.setValue(0); return; }
    const loop = Animated.loop(Animated.timing(value, { toValue: 1, duration: cycle, easing: EASE.linear, useNativeDriver: true }));
    loop.start();
    return () => { loop.stop(); value.setValue(0); };
  }, [active, cycle, reduced, value]);
  return value;
}

/** Valeur qui va de 0 à 1 une fois, à l'apparition (anneau, barre qui se remplit). */
export function useReveal(ready = true, ms: number = MOTION.fill) {
  const value = useRef(new Animated.Value(motionOff() ? 1 : 0)).current;
  useEffect(() => {
    if (!ready) return;
    if (motionOff()) { value.setValue(1); return; }
    run(value, 1, ms, { useNativeDriver: false });
  }, [ms, ready, value]);
  return value;
}

/** Nombre qui monte en comptant jusqu'à sa valeur. */
export const useCountUp = kitCountUp;

type HapticKind = 'tick' | 'done' | 'close' | 'warn';

/** Vibration courte à la coche, plus longue à la clôture. Sans effet sur le web. */
export function haptic(kind: HapticKind = 'tick') {
  if (motionOff()) return;
  kitHaptic(kind === 'tick' ? 'tap' : kind === 'done' ? 'success' : kind === 'warn' ? 'warning' : 'select');
}
