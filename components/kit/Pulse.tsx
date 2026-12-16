import { useEffect, useRef, type PropsWithChildren } from 'react';
import { Animated, type StyleProp, type ViewStyle } from 'react-native';
import { prefersReducedMotion } from './motion';

/** Petit « pop » discret quand la valeur suivie change (pas au premier affichage). */
export function Pulse({ trigger, children, style, strength = 1.08 }: PropsWithChildren<{ trigger: string | number; style?: StyleProp<ViewStyle>; strength?: number }>) {
  const scale = useRef(new Animated.Value(1)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (prefersReducedMotion()) return;
    Animated.sequence([
      Animated.timing(scale, { toValue: strength, duration: 120, useNativeDriver: true }),
      Animated.spring(scale, { toValue: 1, friction: 5, tension: 160, useNativeDriver: true }),
    ]).start();
  }, [trigger, scale, strength]);
  return <Animated.View style={[style, { transform: [{ scale }] }]}>{children}</Animated.View>;
}
