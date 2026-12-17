import { useState } from 'react';
import { cardLook } from '@/components/kit/elevation';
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
  const [open, setOpen] = useState(false);
  const detail = open || selected !== 'all';
  return (
    <View style={styles.card}>
      <Press accessibilityRole="button" accessibilityLabel={`Progression du jour ${percent} %`} onPress={onPress} style={styles.top}>
        <View style={{ flex: 1 }}>
          <Text style={styles.date}>{dateLabel}</Text>
          <Text style={styles.big}>{done} faits sur {total}</Text>
        </View>
        <Ring value={percent} size={44} stroke={5} />
      </Press>
      <Press accessibilityRole="button" accessibilityState={{ expanded: detail }} onPress={() => setOpen((v) => !v)} style={{ alignSelf: 'flex-start', minHeight: 28, justifyContent: 'center' }}>
        <Text style={styles.date}>{detail ? 'Masquer le détail ▴' : 'Détail du jour ▾'}</Text>
      </Press>
      {detail ? <View style={styles.counts}>
        {items.map((i) => (
          <Press key={i.key} accessibilityRole="button" accessibilityLabel={`${i.label} : ${counts[i.key]}`} onPress={() => onCounter(i.key)} style={styles.count}>
            <Text style={styles.cl}><Text style={[styles.cv, { color: i.color }]}>{counts[i.key]}</Text> {i.label}</Text>
          </Press>
        ))}
      </View> : null}
      {detail ? <View style={styles.periods}>
        {periods.map((pr) => {
          const active = selected === pr.key;
          return (
            <Press key={pr.key} accessibilityRole="button" accessibilityState={{ selected: active }} feedback="select"
              onPress={() => onSelect(active ? 'all' : pr.key)} style={[styles.period, active && styles.periodOn]}>
              <Text style={[styles.pl, active && styles.plOn]}>{pr.label} <Text style={styles.pv}>{pr.percent}%</Text></Text>
            </Press>
          );
        })}
        <Press accessibilityRole="button" onPress={() => onSelect('all')} feedback="select" style={[styles.period, selected === 'all' && styles.periodOn]}>
          <Text style={[styles.pl, selected === 'all' && styles.plOn]}>Global <Text style={styles.pv}>{percent}%</Text></Text>
        </Press>
      </View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: p.surface, borderColor: p.border, borderWidth: StyleSheet.hairlineWidth, borderRadius: shape.card + 2, paddingHorizontal: 12, paddingVertical: 9, marginTop: 2, gap: 6, ...cardLook(1) },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  date: { color: p.textMuted, fontSize: 12.5, fontWeight: '600' },
  big: { color: p.text, fontSize: 18, fontWeight: '800', letterSpacing: -0.5, marginTop: 1 },
  counts: { flexDirection: 'row' },
  count: { flex: 1, alignItems: 'center', minHeight: 24, justifyContent: 'center' },
  cv: { fontSize: 15, fontWeight: '800' },
  cl: { color: p.textMuted, fontSize: 12, fontWeight: '600' },
  periods: { flexDirection: 'row', gap: 6 },
  period: { flex: 1, backgroundColor: p.surfaceSecondary, borderRadius: 10, paddingVertical: 5, alignItems: 'center' },
  periodOn: { backgroundColor: p.primary },
  pl: { color: p.textSecondary, fontSize: 12, fontWeight: '700' },
  pv: { fontWeight: '800' },
  plOn: { color: p.primaryText },
});
