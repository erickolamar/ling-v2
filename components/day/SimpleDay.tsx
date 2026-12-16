import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';

import { Press } from '@/components/kit/Press';
import { cardLook } from '@/components/kit/elevation';
import { activePalette as p } from '@/utils/activePalette';

export type SimpleDayItem = {
  id: string;
  title: string;
  timeLabel: string;
  kind: 'done' | 'late' | 'progress' | 'upcoming';
};

/**
 * Ma journée au niveau « Simple » : « ai-je fait ce que j'avais dit ? ».
 * De grandes lignes avec un rond, sans pourcentage, rythme ni compteur ; un retard reste doux.
 */
export function SimpleDay({ items, onToggle, onOpen }: { items: SimpleDayItem[]; onToggle: (id: string) => void; onOpen: (id: string) => void }) {
  const done = items.filter((i) => i.kind === 'done').length;
  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <Text accessibilityRole="header" style={styles.title}>Ma journée</Text>
        <View style={styles.chip}><Text style={styles.chipText}>{done} / {items.length} tenus</Text></View>
      </View>
      {items.map((item) => {
        const isDone = item.kind === 'done';
        const late = item.kind === 'late';
        return (
          <Press key={item.id} accessibilityRole="button" accessibilityLabel={`${item.title}, ${isDone ? 'fait' : 'pas encore fait'}`} onPress={() => onOpen(item.id)}
            style={[styles.row, cardLook(1), late && styles.rowLate, isDone && styles.rowDone]}>
            <Press accessibilityRole="checkbox" accessibilityState={{ checked: isDone }} accessibilityLabel={`Déclarer ${item.title}`} onPress={() => onToggle(item.id)} hitSlop={10}
              style={[styles.circle, isDone && styles.circleOn]}>
              {isDone ? <Ionicons name="checkmark" size={20} color={p.background} /> : null}
            </Press>
            <View style={styles.copy}>
              <Text numberOfLines={2} style={[styles.name, isDone && styles.nameDone]}>{item.title}</Text>
              <Text style={[styles.sub, late && styles.subLate]}>{late ? `Pas encore fait · prévu ${item.timeLabel.toLowerCase()}` : item.timeLabel.toLowerCase()}</Text>
            </View>
          </Press>
        );
      })}
      {!items.length ? <Text style={styles.sub}>Rien de prévu aujourd’hui.</Text> : null}
      <Text style={styles.hint}>Touchez le rond pour déclarer. Touchez la ligne pour ouvrir.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: p.text, fontSize: 22, fontWeight: '800' },
  chip: { backgroundColor: p.primaryContainer, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 },
  chipText: { color: p.primary, fontSize: 13, fontWeight: '800' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: p.surface, borderRadius: 18, borderWidth: 1, borderColor: p.border, paddingVertical: 14, paddingHorizontal: 14 },
  rowLate: { borderColor: '#B45F06' },
  rowDone: { opacity: 0.65 },
  circle: { width: 34, height: 34, borderRadius: 17, borderWidth: 2.5, borderColor: p.textMuted, alignItems: 'center', justifyContent: 'center' },
  circleOn: { backgroundColor: p.success, borderColor: p.success },
  copy: { flex: 1, gap: 2 },
  name: { color: p.text, fontSize: 16, fontWeight: '800', lineHeight: 20 },
  nameDone: { textDecorationLine: 'line-through' },
  sub: { color: p.textSecondary, fontSize: 12.5, fontWeight: '500' },
  subLate: { color: '#B45F06', fontWeight: '700' },
  hint: { color: p.textMuted, fontSize: 12, textAlign: 'center', marginTop: 4 },
});
