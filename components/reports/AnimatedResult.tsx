import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, type TextStyle } from 'react-native';
import { useReducedMotion } from '@/hooks/useReducedMotion';

const numeric = /^([+−-]?)(\d(?:[\d \u00A0\u202F]*\d)?)(?:,(\d+))?(.*)$/;

function readCounter(value: string) {
  const match = numeric.exec(value);
  if (!match || /[\/:]|\d/.test(match[4])) return undefined;
  const [, sign, digits, decimals, unit] = match;
  const amount = Number(digits.replace(/\s/g, '') + (decimals ? '.' + decimals : ''));
  if (!Number.isFinite(amount)) return undefined;
  return { amount: (sign === '-' || sign === '−' ? -1 : 1) * amount, plus: sign === '+', decimals: decimals?.length ?? 0, unit };
}

export function AnimatedResult({ value, style, onEntry = false }: { value: string; style: TextStyle; onEntry?: boolean }) {
  const reduced = useReducedMotion();
  const prior = useRef(onEntry ? '' : value);
  const [display, setDisplay] = useState(value);
  const emphasis = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (prior.current === value || reduced) {
      prior.current = value;
      setDisplay(value);
      return;
    }
    const previous = readCounter(prior.current);
    const next = readCounter(value);
    const initial = prior.current === '';
    prior.current = value;
    emphasis.setValue(1);
    const accent = Animated.timing(emphasis, { toValue: 0, duration: 240, useNativeDriver: true });
    accent.start();
    if (!next || (!previous && !initial) || (previous && previous.unit !== next.unit)) {
      setDisplay(value);
      return () => accent.stop();
    }
    const start = previous?.amount ?? 0;
    if (start === next.amount) { setDisplay(value); return () => accent.stop(); }
    const formatter = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: next.decimals });
    let frame = 0;
    const startAt = Date.now();
    function draw() {
      if (!next) return;
      const progress = Math.min(1, (Date.now() - startAt) / 300);
      const amount = start + (next.amount - start) * (1 - (1 - progress) ** 3);
      setDisplay(progress >= 1 ? value : (next.plus && amount > 0 ? '+' : '') + formatter.format(amount) + next.unit);
      if (progress < 1) frame = requestAnimationFrame(draw);
    }
    frame = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(frame); accent.stop(); };
  }, [emphasis, reduced, value]);

  return <Animated.View accessibilityLabel={value} style={[styles.result, { transform: [{ translateY: emphasis.interpolate({ inputRange: [0, 1], outputRange: [0, 2] }) }] }]}>
    <Text style={style} importantForAccessibility="no">{reduced ? value : display}</Text>
  </Animated.View>;
}

export function useCurveReveal(identity: string) {
  const reduced = useReducedMotion();
  const opacity = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (reduced) { opacity.setValue(1); return; }
    opacity.setValue(0.55);
    const animation = Animated.timing(opacity, { toValue: 1, duration: 250, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [identity, opacity, reduced]);
  return opacity;
}

const styles = StyleSheet.create({ result: { minWidth: 0 } });
