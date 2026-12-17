import { FocusGrid } from '@/components/FocusLayout';
import { StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { formatDayLabel, formatDayNumber, formatMonthLabel } from '@/utils/date';
import { colors, radii, spacing } from '@/utils/theme';

import { activePalette } from '@/utils/activePalette';
type CalendarStripProps = {
  dates: string[];
  selectedDate: string;
  onSelectDate: (date: string) => void;
};

export function CalendarStrip({ dates, selectedDate, onSelectDate }: CalendarStripProps) {
  return (
    <View style={styles.wrapper}>
      <Text style={styles.month}>{formatMonthLabel(selectedDate)}</Text>
      <FocusGrid columns={3} items={dates} itemKey={(date) => date} label="Pages du calendrier"
        renderItem={(date) => {
          const active = date === selectedDate;
          return (
            <Pressable key={date} onPress={() => onSelectDate(date)} style={[styles.day, active && styles.dayActive]}>
              <Text style={[styles.dayLabel, active && styles.dayLabelActive]}>{formatDayLabel(date)}</Text>
              <Text style={[styles.dayNumber, active && styles.dayLabelActive]}>{formatDayNumber(date)}</Text>
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: spacing.sm },
  month: { color: colors.text, fontSize: 17, fontWeight: '700' },
  content: { gap: spacing.sm },
  day: { alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radii.lg, borderWidth: 1, gap: 4, minWidth: 0, paddingHorizontal: spacing.xs, paddingVertical: spacing.md },
  dayActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  dayLabel: { color: colors.subtleText, fontSize: 13, textTransform: 'uppercase' },
  dayLabelActive: { color: activePalette.onAccent},
  dayNumber: { color: colors.text, fontSize: 22, fontWeight: '800' },
});
