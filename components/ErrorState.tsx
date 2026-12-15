import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { logAppError } from '@/utils/logger';
import { colors, radii, shadow, spacing } from '@/utils/theme';

import { activePalette } from '@/utils/activePalette';
export function ErrorState({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  useEffect(() => {
    logAppError(title, new Error(description));
  }, [description, title]);

  return (
    <View style={styles.card}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.description}>{description}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: activePalette.surface,
    borderColor: '#F5C2C7',
    borderRadius: radii.lg,
    borderWidth: 1,
    gap: spacing.xs,
    padding: spacing.lg,
    ...shadow.card,
  },
  title: {
    color: activePalette.danger,
    fontSize: 17,
    fontWeight: '800',
  },
  description: {
    color: colors.text,
    fontSize: 15,
    lineHeight: 22,
  },
});
