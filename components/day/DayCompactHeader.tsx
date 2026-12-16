import { StyleSheet, Text, View } from 'react-native';

import { Ring } from '@/components/kit/Ring';
import { Press } from '@/components/kit/Press';
import { activePalette as p } from '@/utils/activePalette';
import { shape } from '@/components/kit/elevation';

type Kind = 'done' | 'progress' | 'upcoming' | 'late';
type Period = { key: 'morning' | 'noon' | 'evening'; label: string; done: number; total: number; percent: number };

/** En-tête compact de Ma journée : date, bilan, anneau, 4 compteurs, Matin/Midi/Soir/Global. */
export function DayCompactHeader({ dateLabel, done, total, percent, counts, periods, selected, onSelect, onCounter, onPress }: {
  dateLabel: string; done: number; total: number; percent: number;
  counts: Record<Kind, number>; periods: Period[];
  selected: 'all' | 'morning' | 'noon' | 'evening'; onSelect: (v: 'all' | 'morning' | 'noon' | 'evening') => void;
  onCounter: (k: Kind) => void; onPress: () => void;
}) {
  const items: { key: Kind; label: string; color: string }[] = [
    { key: 'done', label: 'Réalisées', color: p.success }, { key: 'progress', label: 'En cours', color: p.info },
    { key: 'upcoming', label: 'À venir', color: p.primary }, { key: 'late', label: 'En retard', color: p.danger },
  ];
  return (
    <View style={styles.card}>
      <Press accessibilityRole="button" accessibilityLabel={`Progression du jour ${percent} %`} onPress={onPress} style={styles.top}>
        <View style={{ flex: 1 }}>
          <Text style={styles.date}>{dateLabel}</Text>
          <Text style={styles.big}>{done} faits sur {total}</Text>
        </View>
        <Ring value={percent} size={56} stroke={6} />
      </Press>
      <View style={styles.counts}>
        {items.map((i) => (
          <Press key={i.key} accessibilityRole="button" accessibilityLabel={`${i.label} : ${counts[i.key]}`} onPress={() => onCounter(i.key)} style={styles.count}>
            <Text style={[styles.cv, { color: i.color }]}>{counts[i.key]}</Text>
            <Text style={styles.cl}>{i.label}</Text>
          </Press>
        ))}
      </View>
      <View style={styles.periods}>
        {periods.map((pr) => {
          const active = selected === pr.key;
          return (
            <Press key={pr.key} accessibilityRole="button" accessibilityState={{ selected: active }} feedback="select"
              onPress={() => onSelect(active ? 'all' : pr.key)} style={[styles.period, active && styles.periodOn]}>
              <Text style={[styles.pl, active && styles.plOn]}>{pr.label}</Text>
              <Text style={[styles.pv, active && styles.plOn]}>{pr.percent} %</Text>
            </Press>
          );
        })}
        <Press accessibilityRole="button" onPress={() => onSelect('all')} feedback="select" style={[styles.period, selected === 'all' && styles.periodOn]}>
          <Text style={[styles.pl, selected === 'all' && styles.plOn]}>Global</Text>
          <Text style={[styles.pv, selected === 'all' && styles.plOn]}>{percent} %</Text>
        </Press>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: p.surface, borderColor: p.border, borderWidth: StyleSheet.hairlineWidth, borderRadius: shape.card + 2, padding: 14, marginTop: 4, gap: 12 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  date: { color: p.textMuted, fontSize: 12.5, fontWeight: '600' },
  big: { color: p.text, fontSize: 22, fontWeight: '800', letterSpacing: -0.5, marginTop: 1 },
  counts: { flexDirection: 'row' },
  count: { flex: 1, alignItems: 'center', minHeight: 40, justifyContent: 'center' },
  cv: { fontSize: 20, fontWeight: '800', lineHeight: 24 },
  cl: { color: p.textMuted, fontSize: 11, fontWeight: '600' },
  periods: { flexDirection: 'row', gap: 6 },
  period: { flex: 1, backgroundColor: p.surfaceSecondary, borderRadius: 10, paddingVertical: 7, alignItems: 'center' },
  periodOn: { backgroundColor: p.primary },
  pl: { color: p.textSecondary, fontSize: 11, fontWeight: '700' },
  pv: { color: p.text, fontSize: 14, fontWeight: '800' },
  plOn: { color: p.primaryText },
});
