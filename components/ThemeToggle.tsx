import type { ColorScale } from '@/constants/theme';
import { useThemedStyles } from '@/hooks/use-themed-styles';
import { StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';

import { useTheme } from '@/providers/ThemeProvider';
import { radii, spacing } from '@/constants/design-tokens';

export function ThemeToggle() {
  const styles = useThemedStyles(createStyles);

  const { colors, theme, setTheme } = useTheme();

  const toggleTheme = () => {
    Haptics.selectionAsync();
    if (theme === 'light') {
      setTheme('dark');
    } else if (theme === 'dark') {
      setTheme('system');
    } else {
      setTheme('light');
    }
  };

  const getIcon = () => {
    if (theme === 'light') return 'sunny';
    if (theme === 'dark') return 'moon';
    return 'phone-portrait-outline';
  };

  const getLabel = () => {
    if (theme === 'light') return 'Clair';
    if (theme === 'dark') return 'Sombre';
    return 'Système';
  };

  return (
    <Pressable
      onPress={toggleTheme}
      style={({ pressed }) => [
        styles.container,
        { backgroundColor: colors.surface, borderColor: colors.border },
        pressed && styles.pressed,
      ]}
      accessibilityLabel="Changer le thème"
    >
      <Ionicons name={getIcon() as any} size={18} color={colors.primary} />
      <Text style={[styles.label, { color: colors.text }]}>{getLabel()}</Text>
    </Pressable>
  );
}

const createStyles = (colors: ColorScale) => {

  return StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.full,
    borderWidth: 1,
  },
  pressed: {
    opacity: 0.7,
    transform: [{ scale: 0.98 }],
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
  },
});
};
