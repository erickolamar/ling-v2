import { type PropsWithChildren, useRef } from 'react';
import { Animated, Pressable, StyleSheet, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { haptic, motion, prefersReducedMotion, type HapticKind } from './motion';

type Props = PropsWithChildren<Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle>;
  scale?: number;
  feedback?: HapticKind | false;
}>;

/** Pressable avec effet d'appui (réduction d'échelle) et retour tactile. */
const OUTER = ['flex', 'flexGrow', 'flexShrink', 'flexBasis', 'width', 'minWidth', 'maxWidth', 'alignSelf', 'margin', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight', 'marginHorizontal', 'marginVertical', 'position', 'top', 'left', 'right', 'bottom'];

export function Press({ children, style, scale = 0.97, feedback = 'tap', onPress, onPressIn, onPressOut, ...rest }: Props) {
  const value = useRef(new Animated.Value(1)).current;
  const to = (target: number) => {
    if (prefersReducedMotion()) return;
    Animated.timing(value, { toValue: target, duration: motion.press, easing: motion.easeOut, useNativeDriver: true }).start();
  };
  const flat = (StyleSheet.flatten(style) ?? {}) as Record<string, unknown>;
  const outer: Record<string, unknown> = {};
  const inner: Record<string, unknown> = { ...flat };
  for (const key of OUTER) if (key in flat) { outer[key] = flat[key]; delete inner[key]; }
  if ('flex' in outer || 'flexGrow' in outer) inner.flexGrow = 1;
  return (
    <Pressable
      {...rest}
      style={outer as ViewStyle}
      onPressIn={(event) => { to(scale); onPressIn?.(event); }}
      onPressOut={(event) => { to(1); onPressOut?.(event); }}
      onPress={(event) => { if (feedback) haptic(feedback); onPress?.(event); }}
    >
      <Animated.View style={[{ transform: [{ scale: value }] }, inner as ViewStyle]}>{children}</Animated.View>
    </Pressable>
  );
}
