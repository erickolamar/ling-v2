import { StyleSheet, Text, View } from 'react-native';

import { formatHumanDate } from '@/utils/date';
import { colors, spacing } from '@/utils/theme';
import { Press } from '@/components/kit/Press';
import { elevation, shape } from '@/components/kit/elevation';
import { getTrackingTypeLabel, getValueConfigSummary, type Task } from '@/utils/types';

export function TaskCard({ task, onPress }: { task: Task; onPress: () => void }) {
  return (
    <Press accessibilityRole="button" onPress={onPress} style={[styles.card, elevation(1)]}>
      <View style={styles.header}>
        <View style={styles.titleBlock}>
          <Text style={styles.title}>{task.title}</Text>
          <Text style={styles.date}>{formatHumanDate(task.startDate)}</Text>
        </View>
        <Text style={styles.status}>{task.status}</Text>
      </View>
      <View style={styles.footer}>
        <Text style={styles.tag}>{getTrackingTypeLabel(task.trackingType)}</Text>
        <Text style={styles.meta}>{getValueConfigSummary(task)}</Text>
      </View>
    </Press>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: StyleSheet.hairlineWidth, borderRadius: shape.card, gap: spacing.md, padding: spacing.lg },
  header: { alignItems: 'flex-start', flexDirection: 'row', justifyContent: 'space-between' },
  titleBlock: { flex: 1, gap: 4, paddingRight: spacing.md },
  title: { color: colors.text, fontSize: 17, fontWeight: '800', letterSpacing: -0.3 },
  date: { color: colors.subtleText, fontSize: 14 },
  status: { backgroundColor: colors.muted, borderRadius: 999, color: colors.text, overflow: 'hidden', paddingHorizontal: spacing.sm, paddingVertical: 6, textTransform: 'capitalize' },
  footer: { flexDirection: 'row', justifyContent: 'space-between' },
  tag: { color: colors.primary, fontSize: 14, fontWeight: '700' },
  meta: { color: colors.subtleText, fontSize: 14 },
});
