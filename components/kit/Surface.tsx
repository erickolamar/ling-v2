import type { PropsWithChildren } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { activePalette as p } from '@/utils/activePalette';
import { elevation, shape, type Elevation } from './elevation';

/** Surface de base : carte à rayon 22, bordure fine et ombre propre au thème. */
export function Surface({ children, level = 1, padding = 14, style }: PropsWithChildren<{ level?: Elevation; padding?: number; style?: StyleProp<ViewStyle> }>) {
  return <View style={[styles.base, elevation(level), { padding }, style]}>{children}</View>;
}
const styles = StyleSheet.create({ base: { backgroundColor: p.surface, borderColor: p.border, borderWidth: StyleSheet.hairlineWidth, borderRadius: shape.card } });
