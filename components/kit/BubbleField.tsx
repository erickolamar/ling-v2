import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { Press } from '@/components/kit/Press';
import { activePalette as p } from '@/utils/activePalette';
import { parseClockRange, parseClocks, sortClocks } from '@/utils/clockEntry';
import type { ScheduleWindow } from '@/utils/types';

type Item = { key: string; label: string; selected?: boolean; onPress?: () => void; onRemove: () => void };

/** On tape, Entrée crée la bulle, et on continue. Toucher la croix retire la bulle. */
export function BubbleField({ label, items, placeholder, hint, error, onSubmit }: {
  label: string; items: Item[]; placeholder: string; hint: string; error: string;
  /** Renvoie vrai si le texte a été compris (le champ se vide). */
  onSubmit: (text: string) => boolean;
}) {
  const [text, setText] = useState('');
  const [bad, setBad] = useState(false);
  const submit = () => {
    if (!text.trim()) return;
    if (onSubmit(text)) { setText(''); setBad(false); } else setBad(true);
  };
  return (
    <View style={st.wrap}>
      <Text style={st.label}>{label}</Text>
      {items.length ? (
        <View style={st.bubbles}>
          {items.map((item) => (
            <View key={item.key} style={[st.bubble, item.selected === false && st.bubbleOff]}>
              <Press accessibilityRole="button" accessibilityLabel={item.label} disabled={!item.onPress} onPress={item.onPress} style={st.bubbleBody}>
                <Text style={[st.bubbleT, item.selected === false && { color: p.text }]}>{item.label}</Text>
              </Press>
              <Press accessibilityRole="button" accessibilityLabel={`Retirer ${item.label}`} hitSlop={6} onPress={item.onRemove} style={st.cross}>
                <Text style={[st.crossT, item.selected === false && { color: p.text }]}>×</Text>
              </Press>
            </View>
          ))}
        </View>
      ) : null}
      <View style={st.row}>
        <TextInput
          accessibilityLabel={label} autoCapitalize="none" autoCorrect={false} blurOnSubmit={false} enterKeyHint="done" returnKeyType="done"
          onChangeText={(value) => { setText(value); setBad(false); }} onSubmitEditing={submit} onBlur={submit}
          placeholder={placeholder} placeholderTextColor={p.textMuted} style={[st.input, bad && { borderColor: p.danger }]} value={text}
        />
        <Press accessibilityRole="button" accessibilityLabel={`Ajouter à ${label}`} onPress={submit} style={st.add}><Text style={st.addT}>Ajouter</Text></Press>
      </View>
      <Text style={[st.hint, bad && { color: p.danger }]}>{bad ? error : hint}</Text>
    </View>
  );
}

/** Heures d'exécution en bulles, toujours triées et sans doublon. */
export function TimeBubbles({ value, onChange, label = 'Heures d’exécution' }: { value: readonly string[]; onChange: (times: string[]) => void; label?: string }) {
  return (
    <BubbleField label={label} placeholder="Ex. : 6h, 12h30"
      items={value.map((time) => ({ key: time, label: time, onRemove: () => onChange(value.filter((x) => x !== time)) }))}
      hint={value.length ? 'Tape une autre heure, puis Entrée.' : 'Tape une heure, puis Entrée. Sans heure, la Ling se fait à tout moment de la journée.'}
      error="Heure non comprise. Écris par exemple 6h, 6h30 ou 06:30."
      onSubmit={(text) => { const { times, bad } = parseClocks(text); if (bad) return false; onChange(sortClocks([...value, ...times])); return true; }} />
  );
}

/** Plages horaires en bulles. `selected` met une plage en avant pour régler ses jours. */
export function RangeBubbles({ value, onChange, selected, onSelect }: {
  value: readonly ScheduleWindow[]; onChange: (windows: ScheduleWindow[]) => void; selected?: string | null; onSelect?: (id: string) => void;
}) {
  return (
    <BubbleField label="Plages horaires" placeholder="Ex. : 6h - 8h"
      items={value.map((w) => ({ key: w.id, label: `${w.startTime} – ${w.endTime}`, selected: onSelect ? selected === w.id : undefined, onPress: onSelect ? () => onSelect(w.id) : undefined, onRemove: () => onChange(value.filter((x) => x.id !== w.id)) }))}
      hint={value.length ? 'Tape une autre plage, puis Entrée.' : 'Facultatif. Sans plage, toute la journée est ouverte.'}
      error="Plage non comprise. Écris par exemple 6h - 8h."
      onSubmit={(text) => {
        const range = parseClockRange(text);
        if (!range) return false;
        if (value.some((w) => w.startTime === range.startTime && w.endTime === range.endTime)) return true;
        const id = `w${Date.now()}`;
        onChange([...value, { id, ...range, days: [] }].sort((a, b) => (a.startTime + a.endTime).localeCompare(b.startTime + b.endTime)));
        onSelect?.(id);
        return true;
      }} />
  );
}

const st = StyleSheet.create({
  wrap: { gap: 8 },
  label: { color: p.text, fontSize: 15, fontWeight: '800' },
  bubbles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  bubble: { alignItems: 'center', backgroundColor: p.primary, borderColor: p.primary, borderRadius: 999, borderWidth: 1, flexDirection: 'row', minHeight: 44, paddingLeft: 15 },
  bubbleOff: { backgroundColor: p.surfaceSecondary, borderColor: p.border },
  bubbleBody: { justifyContent: 'center', minHeight: 42 },
  bubbleT: { color: p.primaryText, fontSize: 16, fontWeight: '800' },
  cross: { alignItems: 'center', justifyContent: 'center', minHeight: 42, width: 38 },
  crossT: { color: p.primaryText, fontSize: 20, fontWeight: '800' },
  row: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  input: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 12, borderWidth: 1.5, color: p.text, flex: 1, fontSize: 16, fontWeight: '700', minHeight: 48, minWidth: 0, paddingHorizontal: 12 },
  add: { alignItems: 'center', borderColor: p.border, borderRadius: 12, borderWidth: 1.5, justifyContent: 'center', minHeight: 48, paddingHorizontal: 14 },
  addT: { color: p.primary, fontSize: 14.5, fontWeight: '800' },
  hint: { color: p.textMuted, fontSize: 12.5, fontWeight: '600', lineHeight: 17 },
});
