import { StyleSheet, Text, ViewStyle } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { activePalette } from '@/utils/activePalette';
import { colors, radii, spacing } from '@/utils/theme';

type TaskActionButtonProps = {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  active?: boolean;
  style?: ViewStyle;
};

function ButtonBase({
  title,
  onPress,
  disabled,
  active,
  style,
  variant,
}: TaskActionButtonProps & { variant: 'primary' | 'secondary' }) {
  const primary = variant === 'primary';

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={[
        styles.button,
        primary ? styles.primary : styles.secondary,
        active && (primary ? styles.primaryActive : styles.secondaryActive),
        disabled && styles.disabled,
        style,
      ]}>
      <Text style={[styles.text, primary ? styles.primaryText : styles.secondaryText]}>{title}</Text>
    </Pressable>
  );
}

export function PrimaryButton(props: TaskActionButtonProps) {
  return <ButtonBase {...props} variant="primary" />;
}

export function SecondaryButton(props: TaskActionButtonProps) {
  return <ButtonBase {...props} variant="secondary" />;
}

const styles = StyleSheet.create({
  button: { alignItems: 'center', borderRadius: radii.md, flex: 1, justifyContent: 'center', minHeight: 48, paddingHorizontal: spacing.md },
  primary: { backgroundColor: colors.primary },
  secondary: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 },
  primaryActive: { backgroundColor: activePalette.gold, opacity: 0.88 },
  secondaryActive: { borderColor: colors.primary, borderWidth: 1.5 },
  disabled: { opacity: 0.6 },
  text: { fontSize: 15, fontWeight: '700' },
  primaryText: { color: activePalette.primaryText },
  secondaryText: { color: colors.text },
});
