import { StyleSheet, Text, View } from 'react-native';

import { formatHumanDate } from '@/utils/date';
import { colors, radii, shadow, spacing } from '@/utils/theme';
import type { Group } from '@/utils/types';

export function GroupCard({ group }: { group: Group }) {
  return (
    <View style={styles.card}>
      <Text style={styles.title}>{group.name}</Text>
      <Text style={styles.description}>{group.description || 'Sans description.'}</Text>
      <View style={styles.footer}>
        <Text style={styles.meta}>{group.membersCount} membre(s)</Text>
        <Text style={styles.meta}>Cree le {formatHumanDate(group.createdAt)}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radii.lg, gap: spacing.sm, padding: spacing.lg, ...shadow.card },
  title: { color: colors.text, fontSize: 17, fontWeight: '800' },
  description: { color: colors.subtleText, fontSize: 15, lineHeight: 22 },
  footer: { flexDirection: 'row', justifyContent: 'space-between' },
  meta: { color: colors.subtleText, fontSize: 13 },
});
