import { PropsWithChildren } from 'react';
import { StyleSheet, Text, ActivityIndicator, ViewStyle } from 'react-native';
import { Press } from '@/components/kit/Press';
import { elevation, shape } from '@/components/kit/elevation';

import { useTheme } from '@/providers/ThemeProvider';
import { radii, spacing } from '@/constants/design-tokens';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';
type ButtonSize = 'sm' | 'md' | 'lg';

type ButtonProps = PropsWithChildren<{
  onPress: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  disabled?: boolean;
  loading?: boolean;
  style?: ViewStyle;
  haptic?: boolean;
}>;

export function Button({
  children,
  onPress,
  variant = 'primary',
  size = 'md',
  disabled = false,
  loading = false,
  style,
  haptic = true,
}: ButtonProps) {
  const { colors } = useTheme();

  const handlePress = () => {
    if (disabled || loading) return;
    onPress();
  };

  const getVariantStyle = () => {
    if (disabled) {
      return {
        backgroundColor: colors.surfaceSecondary,
        borderColor: colors.border,
      };
    }
    switch (variant) {
      case 'primary':
        return {
          backgroundColor: colors.primary,
          borderColor: colors.primary,
        };
      case 'secondary':
        return {
          backgroundColor: colors.surface,
          borderColor: colors.border,
        };
      case 'ghost':
        return {
          backgroundColor: 'transparent',
          borderColor: 'transparent',
        };
      case 'danger':
        return {
          backgroundColor: colors.danger,
          borderColor: colors.danger,
        };
      case 'success':
        return {
          backgroundColor: colors.primary,
          borderColor: colors.primary,
        };
      default:
        return {
          backgroundColor: colors.primary,
          borderColor: colors.primary,
        };
    }
  };

  const getTextColor = () => {
    if (disabled) return colors.textMuted;
    switch (variant) {
      case 'primary':
        return colors.primaryText;
      case 'secondary':
        return colors.text;
      case 'ghost':
        return colors.primary;
      case 'danger':
        return colors.primaryText;
      case 'success':
        return colors.primaryText;
      default:
        return colors.primaryText;
    }
  };

  const getSizeStyle = () => {
    switch (size) {
      case 'sm':
        return { paddingHorizontal: spacing.md, paddingVertical: 8, minHeight: 44 };
      case 'lg':
        return { paddingHorizontal: spacing.xl, paddingVertical: 14, minHeight: 52 };
      default:
        return { paddingHorizontal: spacing.lg, paddingVertical: 12, minHeight: 44 };
    }
  };

  const getTextSize = () => {
    switch (size) {
      case 'sm':
        return 14;
      case 'lg':
        return 17;
      default:
        return 16;
    }
  };

  return (
    <Press
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      onPress={handlePress}
      disabled={disabled || loading}
      feedback={haptic && !disabled ? 'tap' : false}
      style={[
        styles.button,
        variant === 'primary' && !disabled ? elevation(2) : null,
        getVariantStyle(),
        getSizeStyle(),
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={getTextColor()} size="small" />
      ) : (
        <Text style={[styles.text, { color: getTextColor(), fontSize: getTextSize() }]}>
          {children}
        </Text>
      )}
    </Press>
  );
}

const styles = StyleSheet.create({
  button: {
    borderRadius: shape.control,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  pressed: {
    opacity: 0.8,
    transform: [{ scale: 0.98 }],
  },
  text: {
    fontWeight: '600',
    letterSpacing: 0.2,
  },
});
