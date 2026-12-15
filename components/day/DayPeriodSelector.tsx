import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';

import { dayColors } from '@/utils/dayTheme';
import { activePalette } from '@/utils/activePalette';
import { elevation, shape } from '@/components/kit/elevation';
import { Press } from '@/components/kit/Press';

export type DayPeriodSummary = {
  key: 'morning' | 'noon' | 'evening';
  label: string;
  icon: 'sunny-outline' | 'sunny' | 'moon-outline';
  total: number;
  done: number;
  percent: number;
};

export function DayPeriodSelector({ periods, selected, onSelect }: {
  periods: DayPeriodSummary[];
  selected: 'all' | 'morning' | 'noon' | 'evening';
  onSelect: (period: 'all' | 'morning' | 'noon' | 'evening') => void;
}) {
  return (
    <View style={styles.row}>
      {periods.map((period) => {
        const active = selected === period.key;
        return (
          <Press key={period.key} accessibilityRole="button" accessibilityState={{ selected: active }} feedback="select"
            onPress={() => onSelect(active ? 'all' : period.key)} style={[styles.card, !active && elevation(1), active && styles.cardActive]}>
            <View style={styles.top}>
              <Ionicons name={period.icon} size={16} color={active ? activePalette.primaryText : dayColors.textMuted} />
              <Text style={[styles.title, active && styles.titleActive]}>{period.label} ({period.done}/{period.total})</Text>
            </View>
            <Text style={[styles.percent, active && styles.percentActive]}>{period.percent} %</Text>
          </Press>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, marginTop: 12 },
  card: { backgroundColor: dayColors.card, borderColor: dayColors.border, borderRadius: shape.control + 2, borderWidth: StyleSheet.hairlineWidth, flex: 1, gap: 4, paddingHorizontal: 11, paddingVertical: 11, minHeight: 64 },
  cardActive: { backgroundColor: dayColors.gold, borderColor: dayColors.gold },
  top: { alignItems: 'center', flexDirection: 'row', gap: 5 },
  title: { color: dayColors.textSoft, fontSize: 11.5, fontWeight: '700' },
  titleActive: { color: activePalette.primaryText },
  percent: { color: dayColors.text, fontSize: 19, fontWeight: '800', letterSpacing: -0.4 },
  percentActive: { color: activePalette.primaryText },
});
