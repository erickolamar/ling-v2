import { StyleSheet, Text, View } from 'react-native';

import { Skeleton } from '@/components/kit/Skeleton';
import { colors, spacing } from '@/utils/theme';

/** Chargement d'un bloc : squelette doux + phrase rassurante (pas de roue qui tourne). */
export function LoadingState({ label = 'Chargement…' }: { label?: string }) {
  return (
    <View style={styles.container} accessibilityRole="progressbar" accessibilityLabel={label}>
      <Skeleton height={20} width="55%" />
      <Skeleton height={86} radius={22} />
      <Skeleton height={70} radius={22} />
      <Skeleton height={70} radius={22} />
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.sm, paddingVertical: spacing.lg },
  label: { color: colors.subtleText, fontSize: 14, marginTop: spacing.xs, textAlign: 'center' },
});
