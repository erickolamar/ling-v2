import { useEffect, useRef } from 'react';
import { Animated, type StyleProp, type ViewStyle } from 'react-native';
import { motion, prefersReducedMotion } from './motion';

/** Remplissage de barre : se remplit au premier affichage et glisse à chaque mise à jour. */
export function AnimatedFill({ percent, style }: { percent: number; style?: StyleProp<ViewStyle> }) {
  const target = Math.max(0, Math.min(100, percent));
  const value = useRef(new Animated.Value(prefersReducedMotion() ? target : 0)).current;
  useEffect(() => {
    if (prefersReducedMotion()) { value.setValue(target); return undefined; }
    const anim = Animated.timing(value, { toValue: target, duration: motion.ring, easing: motion.easeOut, useNativeDriver: false });
    anim.start();
    return () => anim.stop();
  }, [target, value]);
  return <Animated.View style={[style, { width: value.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }) }]} />;
}
