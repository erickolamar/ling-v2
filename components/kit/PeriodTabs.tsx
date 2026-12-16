import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { activePalette as p } from '@/utils/activePalette';
import { Press } from './Press';

export type PeriodTabItem<T extends string> = { id: T; label: string };

/**
 * Filtre de période discret : une ligne de petits textes, le choix actif en doré avec un fin soulignement.
 * Remplace les gros boutons Jour / Semaine / Mois / Période / Année.
 */
export function PeriodTabs<T extends string>({ items, value, onChange, label = 'Période' }: {
  items: readonly PeriodTabItem<T>[];
  value: T;
  onChange: (id: T) => void;
  label?: string;
}) {
  return (
    <ScrollView accessibilityLabel={label} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} style={styles.scroll}>
      {items.map((item) => {
        const on = item.id === value;
        return (
          <Press key={item.id} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={item.label} feedback="select" hitSlop={8}
            onPress={() => onChange(item.id)} style={styles.item}>
            <Text style={[styles.text, on && styles.textOn]}>{item.label}</Text>
            <View style={[styles.bar, on && styles.barOn]} />
          </Press>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0 },
  row: { alignItems: 'flex-end', gap: 18, paddingHorizontal: 2 },
  item: { alignItems: 'center', gap: 3, paddingVertical: 4 },
  text: { color: p.textMuted, fontSize: 13, fontWeight: '600' },
  textOn: { color: p.primary, fontWeight: '800' },
  bar: { backgroundColor: 'transparent', borderRadius: 1, height: 2, width: '100%' },
  barOn: { backgroundColor: p.primary },
});
