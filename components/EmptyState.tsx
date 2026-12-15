import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import type { ComponentProps } from 'react';

import { colors, radii, shadow, spacing } from '@/utils/theme';

export function EmptyState({
  title,
  description,
  icon = 'leaf-outline',
}: {
  title: string;
  description: string;
  icon?: ComponentProps<typeof Ionicons>['name'];
}) {
  return (
    <View style={styles.card}>
      <View style={styles.iconWrap}>
        <Ionicons name={icon} size={24} color={colors.primary} />
      </View>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.description}>{description}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  iconWrap: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(32, 192, 111, 0.12)',
    borderRadius: 14,
    height: 44,
    justifyContent: 'center',
    marginBottom: 4,
    width: 44,
  },
  card: { backgroundColor: colors.surface, borderRadius: radii.lg, gap: spacing.xs, padding: spacing.xl, ...shadow.card },
  title: { color: colors.text, fontSize: 19, fontWeight: '800' },
  description: { color: colors.subtleText, fontSize: 15, lineHeight: 22 },
});
