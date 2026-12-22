import { StyleSheet, Text, View } from 'react-native';

import { Press } from '@/components/kit/Press';
import { activePalette as p } from '@/utils/activePalette';
import { TIME_TOLERANCES } from '@/utils/followLevel';

/** « Retard permis » : placé avec les heures, car c'est lui qui dit si une heure est tenue. */
export function ToleranceChips({ value, onChange }: { value: number; onChange: (minutes: number) => void }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={st.label}>Retard permis</Text>
      <View style={st.row}>
        {TIME_TOLERANCES.map((minutes) => (
          <Press key={minutes} accessibilityRole="button" accessibilityState={{ selected: value === minutes }} onPress={() => onChange(minutes)} style={[st.chip, value === minutes && st.on]}>
            <Text style={[st.text, value === minutes && { color: p.primaryText }]}>{minutes === 0 ? 'Aucun' : `${minutes} min`}</Text>
          </Press>
        ))}
      </View>
      <Text style={st.hint}>{value ? `Fait dans les ${value} min après l’heure, c’est encore à l’heure.` : 'Après l’heure, c’est fait en retard.'}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  label: { color: p.text, fontSize: 15, fontWeight: '800' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { backgroundColor: p.surfaceSecondary, borderRadius: 999, justifyContent: 'center', minHeight: 44, paddingHorizontal: 14 },
  on: { backgroundColor: p.primary },
  text: { color: p.text, fontSize: 14, fontWeight: '800' },
  hint: { color: p.textMuted, fontSize: 12.5, fontWeight: '600', lineHeight: 17 },
});
