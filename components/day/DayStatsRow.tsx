import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';

import { dayColors } from '@/utils/dayTheme';
import { elevation, shape } from '@/components/kit/elevation';
import { Press } from '@/components/kit/Press';
import { useCountUp } from '@/components/kit/motion';

const stats = [
  { key: 'done', label: 'Réalisées', icon: 'checkmark' as const, color: dayColors.green, background: dayColors.greenSoft },
  { key: 'progress', label: 'En cours', icon: 'play' as const, color: dayColors.blue, background: dayColors.blueSoft },
  { key: 'upcoming', label: 'À venir', icon: 'calendar-outline' as const, color: dayColors.gold, background: dayColors.goldSoft },
  { key: 'late', label: 'En retard', icon: 'alert' as const, color: dayColors.red, background: dayColors.redSoft },
] as const;

type Kind = 'done' | 'progress' | 'upcoming' | 'late';

function StatValue({ value }: { value: number }) {
  const shown = useCountUp(value, 500);
  return <Text style={styles.value}>{shown}</Text>;
}

export function DayStatsRow({ completed, inProgress, upcoming, late, onPress }: {
  completed: number; inProgress: number; upcoming: number; late: number; onPress: (kind: Kind) => void;
}) {
  const values = { done: completed, progress: inProgress, upcoming, late };
  return (
    <View style={[styles.row, elevation(1)]}>
      {stats.map((stat, index) => (
        <View key={stat.key} style={styles.itemWrap}>
          {index > 0 ? <View style={styles.separator} /> : null}
          <Press accessibilityRole="button" accessibilityLabel={`${stat.label} : ${values[stat.key]}`} onPress={() => onPress(stat.key)} style={styles.item} feedback="select">
            <View style={[styles.icon, { backgroundColor: stat.background }]}><Ionicons name={stat.icon} size={16} color={stat.color} /></View>
            <StatValue value={values[stat.key]} />
            <Text style={styles.label}>{stat.label}</Text>
          </Press>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'stretch', backgroundColor: dayColors.card, borderColor: dayColors.border, borderRadius: shape.card, borderWidth: StyleSheet.hairlineWidth, flexDirection: 'row', marginTop: 12, paddingVertical: 14 },
  itemWrap: { flex: 1, flexDirection: 'row' },
  separator: { backgroundColor: dayColors.border, marginVertical: 6, width: StyleSheet.hairlineWidth },
  item: { alignItems: 'center', flex: 1, gap: 4, justifyContent: 'center', minHeight: 44 },
  icon: { alignItems: 'center', borderRadius: 999, height: 30, justifyContent: 'center', width: 30 },
  value: { color: dayColors.text, fontSize: 22, fontWeight: '800', lineHeight: 26, letterSpacing: -0.5 },
  label: { color: dayColors.textMuted, fontSize: 11.5, fontWeight: '600' },
});
