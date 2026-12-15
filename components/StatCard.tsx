import { StyleSheet, Text, View } from 'react-native';

import { colors, spacing } from '@/utils/theme';
import { elevation, shape } from '@/components/kit/elevation';
import { Enter } from '@/components/kit/Enter';

export function StatCard({ label, value, accent }: { label: string; value: string; accent: string }) {
  return (
    <Enter style={styles.wrap}>
      <View style={[styles.card, elevation(1)]}>
        <View style={[styles.dot, { backgroundColor: accent }]} />
        <Text style={styles.label}>{label}</Text>
        <Text style={[styles.value, { color: colors.text }]}>{value}</Text>
      </View>
    </Enter>
  );
}

const styles = StyleSheet.create({
  wrap: { flexBasis: '47%', flexGrow: 1 },
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: shape.card, borderWidth: StyleSheet.hairlineWidth, gap: spacing.xs, minHeight: 104, padding: spacing.lg },
  dot: { borderRadius: 99, height: 8, width: 8 },
  label: { color: colors.subtleText, fontSize: 13, fontWeight: '600' },
  value: { fontSize: 30, fontWeight: '800', letterSpacing: -0.8 },
});
