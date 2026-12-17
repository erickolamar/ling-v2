import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { dayColors } from '@/utils/dayTheme';
import { getLingIcon } from '@/utils/lingIcons';
import type { Task } from '@/utils/types';

import { activePalette } from '@/utils/activePalette';
export type DayTaskCardItem = {
  task: Task;
  title: string;
  metaLabel: string;
  statusKind: 'done' | 'progress' | 'upcoming' | 'late';
  statusLabel: string;
  progressPercent: number;
  totalDone: number;
  dailyTarget: number;
};

const statusTheme = {
  done: { color: dayColors.green, background: dayColors.greenSoft, icon: 'checkmark-circle' as const },
  progress: { color: dayColors.blue, background: dayColors.blueSoft, icon: 'play-circle' as const },
  upcoming: { color: dayColors.gold, background: dayColors.goldSoft, icon: 'time-outline' as const },
  late: { color: dayColors.red, background: dayColors.redSoft, icon: 'alert-circle' as const },
};

export function DayTaskCard({
  item,
  onPress,
}: {
  item: DayTaskCardItem;
  onPress: () => void;
}) {
  const icon = getLingIcon(item.task);
  const status = statusTheme[item.statusKind];
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.card, pressed && { opacity: 0.82 }]}>
      <View style={styles.mainRow}>
        <View style={[styles.iconTile, { backgroundColor: icon.background }]}>
          <Ionicons name={icon.icon} size={21} color={icon.color} />
        </View>
        <View style={styles.copy}>
          <Text style={styles.title} numberOfLines={1}>{item.title}</Text>
          <Text style={styles.meta} numberOfLines={1}>{item.metaLabel}</Text>
        </View>
        <View style={[styles.status, { backgroundColor: status.background, borderColor: status.color }]}>
          <Ionicons name={status.icon} size={11} color={status.color} />
          <Text style={[styles.statusText, { color: status.color }]}>{item.statusLabel}</Text>
        </View>
      </View>
      <View style={styles.progressRow}>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${item.progressPercent}%`, backgroundColor: status.color }]} />
        </View>
        <Text style={styles.value}>
          {Math.round(Math.min(item.totalDone, item.dailyTarget))}/{Math.round(item.dailyTarget)} · {item.progressPercent}%
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: dayColors.card,
    borderColor: dayColors.border,
    borderRadius: 16,
    borderWidth: 1,
    gap: 8,
    paddingHorizontal: 11,
    paddingVertical: 10,
  },
  mainRow: { alignItems: 'center', flexDirection: 'row', gap: 9 },
  iconTile: { alignItems: 'center', borderRadius: 999, height: 40, justifyContent: 'center', width: 40 },
  copy: { flex: 1, minWidth: 0 },
  title: { color: dayColors.text, fontSize: 14.5, fontWeight: '800' },
  meta: { color: dayColors.textMuted, fontSize: 12, marginTop: 2 },
  status: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 4,
  },
  statusText: { fontSize: 12, fontWeight: '800' },
  progressRow: { alignItems: 'center', flexDirection: 'row', gap: 8, paddingLeft: 49 },
  track: { backgroundColor: activePalette.surfaceSecondary, borderRadius: 99, flex: 1, height: 5, overflow: 'hidden' },
  fill: { borderRadius: 99, height: '100%' },
  value: { color: dayColors.textSoft, fontSize: 12, fontWeight: '700', minWidth: 62, textAlign: 'right' },
});
