import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { EmptyState } from '@/components/EmptyState';
import { ScreenContainer } from '@/components/ScreenContainer';
import { SectionHeader } from '@/components/SectionHeader';
import { getTaskProgressItems } from '@/services/reportingService';
import { colors, radii, shadow, spacing } from '@/utils/theme';
import type { TaskProgressItem } from '@/utils/types';

export default function ProgressListScreen() {
  const [items, setItems] = useState<TaskProgressItem[]>([]);

  useEffect(() => {
    getTaskProgressItems().then(setItems);
  }, []);

  return (
    <ScreenContainer scrollable={false}>
      <ScrollView
        style={{ flex: 1 }}
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <SectionHeader title="Progression par tache" subtitle="Lecture rapide des volumes realises versus les objectifs cibles." />
        {items.length === 0 ? (
          <EmptyState title="Aucune progression" description="Creez une tache ou ajoutez des executions pour alimenter le reporting." />
        ) : (
          items.map((item) => (
            <View key={item.taskId} style={styles.card}>
              <View style={styles.row}>
                <View style={styles.titleBlock}>
                  <Text style={styles.title}>{item.title}</Text>
                  <Text style={styles.meta}>{item.trackingTypeLabel}</Text>
                </View>
                <Text style={styles.percent}>{item.progressPercent}%</Text>
              </View>
              <View style={styles.barTrack}>
                <View style={[styles.barFill, { width: `${Math.min(item.progressPercent, 100)}%` }]} />
              </View>
              <Text style={styles.caption}>{item.currentValue} / {item.targetValue} realises</Text>
            </View>
          ))
        )}
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.md, paddingBottom: spacing.xxl },
  card: { backgroundColor: colors.surface, borderRadius: radii.lg, gap: spacing.sm, padding: spacing.lg, ...shadow.card },
  row: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  titleBlock: { flex: 1, gap: 4, paddingRight: spacing.md },
  title: { color: colors.text, fontSize: 16, fontWeight: '700' },
  meta: { color: colors.subtleText, fontSize: 13 },
  percent: { color: colors.primary, fontSize: 18, fontWeight: '800' },
  barTrack: { backgroundColor: colors.muted, borderRadius: 999, height: 10, overflow: 'hidden' },
  barFill: { backgroundColor: colors.primary, borderRadius: 999, height: '100%' },
  caption: { color: colors.subtleText, fontSize: 13 },
});
