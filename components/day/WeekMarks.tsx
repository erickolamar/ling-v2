import { Ionicons } from '@expo/vector-icons';
import { AliveCheck } from '@/components/kit/Alive';
import { StyleSheet, Text, View } from 'react-native';

import { Press } from '@/components/kit/Press';
import { activePalette as p } from '@/utils/activePalette';
import type { DayMark } from '@/utils/simpleWeek';

const LETTERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

/** La semaine en ✓ ✗ : une pastille par jour, du lundi au dimanche. */
export function WeekMarks({ marks, dates, onDay }: { marks: DayMark[]; dates?: string[]; onDay?: (date: string) => void }) {
  return (
    <View accessibilityLabel="Ma semaine" style={styles.row}>
      {LETTERS.map((letter, i) => {
        const mark = marks[i] ?? '';
        const date = dates?.[i];
        const Wrap = onDay && date ? Press : View;
        const wrapProps = onDay && date ? { accessibilityRole: 'button' as const, accessibilityLabel: `Jour ${letter} ${date.slice(8)}`, onPress: () => onDay(date) } : {};
        return (
          <Wrap key={i} style={styles.cell} {...(wrapProps as object)}>
            <Text style={styles.letter}>{letter}</Text>
            <View style={[styles.dot, mark === 'y' && styles.yes, mark === 'n' && styles.no, mark === 'o' && styles.mid, mark === 't' && styles.today]}>
              {mark === 'y' ? <AliveCheck size={15} color="#fff" /> : mark === 'n' ? <Ionicons name="close" size={15} color={p.danger} /> : mark === 'o' ? <Ionicons name="remove" size={16} color="#B45F06" /> : null}
            </View>
          </Wrap>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 6 },
  cell: { flex: 1, alignItems: 'center', gap: 4 },
  letter: { color: p.textMuted, fontSize: 12, fontWeight: '700' },
  dot: { width: '100%', maxWidth: 38, aspectRatio: 1, borderRadius: 999, borderWidth: 2, borderColor: p.border, alignItems: 'center', justifyContent: 'center' },
  yes: { backgroundColor: p.success, borderColor: p.success },
  no: { backgroundColor: p.dangerContainer ?? '#FBE3E6', borderColor: p.dangerContainer ?? '#FBE3E6' },
  mid: { backgroundColor: '#FCEBD3', borderColor: '#FCEBD3' },
  today: { borderColor: p.primary },
});
