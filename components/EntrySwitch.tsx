import { StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';
import { activePalette as p } from '@/utils/activePalette';

/** Choix de la saisie, discret, dans la fenêtre d'exécution : le dernier choix est mémorisé. */
export function EntrySwitch<T extends string>({ options, active, onChange }: { options: { id: T; label: string }[]; active: T; onChange: (id: T) => void }) {
  return (
    <View accessibilityRole="tablist" style={st.row}>
      {options.map((o) => (
        <Pressable key={o.id} accessibilityRole="tab" accessibilityState={{ selected: o.id === active }} onPress={() => onChange(o.id)} style={[st.chip, o.id === active && st.on]}>
          <Text style={[st.text, o.id === active && { color: p.primary }]}>{o.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}
const st = StyleSheet.create({
  row: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center', paddingTop: 4 },
  chip: { borderColor: 'transparent', borderRadius: 99, borderWidth: 1, minHeight: 32, justifyContent: 'center', paddingHorizontal: 11 },
  on: { borderColor: p.border },
  text: { color: p.textMuted, fontSize: 12, fontWeight: '700' },
});
