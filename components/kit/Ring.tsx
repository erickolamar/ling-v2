import { useEffect, useRef } from 'react';
import { Animated, Platform, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { activePalette as p } from '@/utils/activePalette';
import { motion, prefersReducedMotion, useCountUp } from './motion';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

type RingProps = { value: number; size?: number; stroke?: number; color?: string; track?: string; label?: string; caption?: string; showValue?: boolean };

/** Anneau de progression animé (0–100). */
export function Ring({ value, size = 96, stroke = 9, color = p.primary, track = p.surfaceSecondary, label, caption, showValue = true }: RingProps) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, value));
  const progress = useRef(new Animated.Value(prefersReducedMotion() ? clamped : 0)).current;
  useEffect(() => {
    if (prefersReducedMotion()) { progress.setValue(clamped); return undefined; }
    const anim = Animated.timing(progress, { toValue: clamped, duration: motion.ring, easing: motion.easeOut, useNativeDriver: false });
    anim.start();
    return () => anim.stop();
  }, [clamped, progress]);
  const shown = useCountUp(Math.round(clamped), motion.ring);
  const dash = progress.interpolate({ inputRange: [0, 100], outputRange: [c, 0] });
  return (
    <View style={{ width: size, height: size }} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped) }} accessibilityLabel={label}>
      <Svg width={size} height={size} style={Platform.OS === 'web' ? undefined : undefined}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        <AnimatedCircle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round"
          strokeDasharray={`${c} ${c}`} strokeDashoffset={dash as unknown as number} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </Svg>
      {showValue ? <View style={[StyleSheet.absoluteFill, styles.center]}>
        <Text style={[styles.value, { color: p.text, fontSize: size * 0.26 }]}>{shown}<Text style={{ fontSize: size * 0.14 }}>%</Text></Text>
        {caption ? <Text style={[styles.caption, { color: p.textMuted, fontSize: Math.max(9, size * 0.11) }]}>{caption}</Text> : null}
      </View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  value: { fontWeight: '800', letterSpacing: -0.5 },
  caption: { fontWeight: '600' },
});
