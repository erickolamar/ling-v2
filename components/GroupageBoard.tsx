import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';
import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
import { activePalette as p } from '@/utils/activePalette';
import { formatAmountStyle } from '@/utils/cashier';
import { groupStats, type Group } from '@/utils/groupage';
import type { CashierLineItem } from '@/utils/types';

/** L'occurrence groupée (maquette G) : les sous-listes avec leur signe ; un appui ouvre la sous-liste. */
export function GroupageBoard({ groups, items, onOpen, onAdd, readOnly, compact }: {
  groups: Group[]; items: CashierLineItem[]; onOpen: (id: string) => void; onAdd: (name: string) => void; readOnly?: boolean; compact?: boolean;
}) {
  const [text, setText] = useState('');
  const add = () => { const n = text.trim(); if (!n) return; onAdd(n); setText(''); };
  return (
    <View style={{ gap: 8 }}>
      {!readOnly ? (
        <View style={st.field}>
          <TextInput effect="none" value={text} onChangeText={setText} onSubmitEditing={add} blurOnSubmit={false} returnKeyType="next"
            placeholder="Nom de la sous-liste, puis Entrée" placeholderTextColor={p.textMuted} style={st.input} />
          <Pressable accessibilityRole="button" accessibilityLabel="Ajouter la sous-liste" onPress={add} style={st.plus}><Text style={st.plusT}>+</Text></Pressable>
        </View>
      ) : null}
      <View style={st.box}>
        {groups.length === 0 ? <Text style={[st.small, { padding: 14 }]}>Aucune sous-liste. Écrivez un nom (Achat, Vente…) puis Entrée.</Text> : null}
        {groups.map((g, i) => {
          const s = groupStats(items, g);
          const minus = g.sign === -1;
          return (
            <Pressable key={g.id} accessibilityRole="button" onPress={() => onOpen(g.id)} style={[st.row, i > 0 && st.sep]}>
              <View style={[st.sign, { backgroundColor: minus ? p.dangerContainer : p.successContainer }]}><Text style={[st.signT, { color: minus ? p.danger : p.success }]}>{minus ? '−' : '+'}</Text></View>
              <View style={{ flex: 1, maxWidth: '78%', minWidth: 0 }}>
                <Text numberOfLines={2} style={[st.name, g.name.length > 22 && { fontSize: 13, lineHeight: 17 }]}>{g.name}</Text>
                <Text style={st.small} numberOfLines={1}>{s.count} ligne{s.count > 1 ? 's' : ''} · compté en {minus ? 'moins' : 'plus'}</Text>
              </View>
              <View style={{ minWidth: '20%', alignItems: 'flex-end' }}>
                <Text numberOfLines={1} style={[st.amount, { color: minus ? p.danger : p.success }]}>{minus ? '−' : ''}{formatAmountStyle(s.total, compact ? 'compact' : 'full')}</Text>
              </View>
              <Text style={st.chev}>›</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  field: { flexDirection: 'row', alignItems: 'center', backgroundColor: p.surface, borderColor: p.border, borderWidth: 1, borderRadius: 14, paddingLeft: 12, paddingRight: 6, minHeight: 56 },
  input: { flex: 1, color: p.text, fontSize: 20, fontWeight: '700', paddingVertical: 8 },
  plus: { width: 36, height: 36, borderRadius: 11, backgroundColor: p.primary, alignItems: 'center', justifyContent: 'center' },
  plusT: { color: p.primaryText, fontSize: 22, fontWeight: '800', lineHeight: 24 },
  box: { backgroundColor: p.surface, borderColor: p.border, borderWidth: 1, borderRadius: 14, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10, minHeight: 66 },
  sep: { borderTopWidth: 1, borderTopColor: p.border },
  sign: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  signT: { fontSize: 18, fontWeight: '800', lineHeight: 20 },
  name: { color: p.text, fontSize: 14.5, fontWeight: '800' },
  small: { color: p.textMuted, fontSize: 11, fontWeight: '600' },
  amount: { fontSize: 14.5, fontWeight: '800', fontVariant: ['tabular-nums'] },
  chev: { color: p.textMuted, fontSize: 18 },
});
