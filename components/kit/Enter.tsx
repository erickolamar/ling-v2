import type { PropsWithChildren } from 'react';
import { Animated, type StyleProp, type ViewStyle } from 'react-native';
import { useEnter } from './motion';

/** Entrée en fondu + légère montée ; `index` décale les éléments d'une liste. */
export function Enter({ children, index = 0, style }: PropsWithChildren<{ index?: number; style?: StyleProp<ViewStyle> }>) {
  const value = useEnter(Math.min(index, 8) * 45);
  return (
    <Animated.View style={[{ opacity: value, transform: [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }, style]}>
      {children}
    </Animated.View>
  );
}
