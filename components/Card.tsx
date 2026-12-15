import type { ColorScale } from '@/constants/theme';
import { useThemedStyles } from '@/hooks/use-themed-styles';
import { PropsWithChildren } from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { spacing } from '@/constants/design-tokens';
import { elevation, shape } from '@/components/kit/elevation';

type CardProps = PropsWithChildren<{
  style?: ViewStyle;
  padding?: number;
  variant?: 'default' | 'elevated' | 'outlined';
}>;

export function Card({ children, style, padding = spacing.lg, variant = 'default' }: CardProps) {
  const styles = useThemedStyles(createStyles);

  const { colors } = useTheme();
  
  const getCardStyle = () => {
    switch (variant) {
      case 'elevated':
        return {
          backgroundColor: colors.surfaceElevated,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: colors.border,
          ...elevation(2),
        };
      case 'outlined':
        return {
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.border,
        };
      default:
        return {
          backgroundColor: colors.surface,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: colors.border,
          ...elevation(1),
        };
    }
  };

  return (
    <View style={[styles.card, getCardStyle(), { padding }, style]}>
      {children}
    </View>
  );
}

const createStyles = (colors: ColorScale) => {

  return StyleSheet.create({
  card: {
    borderRadius: shape.card,
    gap: spacing.md,
  },
});
};
