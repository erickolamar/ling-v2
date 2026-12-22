import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Press } from '@/components/kit/Press';
import { TONES } from '@/components/standard/ValueBox';
import { activePalette as p } from '@/utils/activePalette';
import { formatHumanDate } from '@/utils/date';
import type { Closure, Line, Widget } from '@/utils/lingClosure';
import { OUTCOME_META } from '@/utils/lingOutcome';

export const NIGHT = '#14213D';
export const GOLD = '#E7B93B';
export const GOLD_SOFT = '#F3CB6E';
const MENTION_BG = { success: '#1F8A5F', average: '#A8700A', poor: '#C0392B' } as const;
export type IconName = keyof typeof Ionicons.glyphMap;

export function Mention({ kind }: { kind?: Closure['kind'] }) {
  if (!kind) return null;
  return <View style={[st.mention, { backgroundColor: MENTION_BG[kind] }]}><Ionicons name={OUTCOME_META[kind].icon} size={16} color="#fff" /><Text style={st.mentionT}>{OUTCOME_META[kind].label}</Text></View>;
}

/** La carte dorée : terminée, mention, phrase, valeur à droite. */
export function ClosureHero({ closure, closed }: { closure: Closure; closed: boolean }) {
  const long = closure.value.length > 5;
  return (
    <View style={st.hero}>
      <View style={st.between}>
        <View style={st.done}><Text style={st.doneT}>{closed ? (closure.early ? 'Arrêtée avant la fin' : 'Terminée') : 'Pas encore terminée'}</Text></View>
        {closed ? <Mention kind={closure.kind} /> : null}
      </View>
      <View style={[st.between, { gap: 12 }]}>
        <View style={{ flex: 1, gap: 5, minWidth: 0 }}>
          <Text style={st.say}>{closure.say}</Text>
          <Text style={st.period}>{formatHumanDate(closure.start)} au {formatHumanDate(closure.end)}</Text>
        </View>
        <View accessible accessibilityLabel={`${closure.value} ${closure.valueLabel}`} style={[st.value, long && { width: 118 }]}>
          <Text numberOfLines={1} adjustsFontSizeToFit style={[st.valueT, long && { fontSize: 20, lineHeight: 25 }]}>{closure.value}</Text>
          <Text numberOfLines={1} adjustsFontSizeToFit style={st.valueL}>{closure.valueLabel}</Text>
        </View>
      </View>
    </View>
  );
}

export function Card({ title, children }: { title?: string; children: ReactNode }) {
  return <View style={st.card}>{title ? <Text style={st.title}>{title}</Text> : null}{children}</View>;
}

export function Widgets({ items }: { items: Widget[] }) {
  return (
    <View style={st.wrap}>
      {items.map((item) => (
        <View key={item.label} accessible accessibilityLabel={`${item.value} ${item.label}`} style={st.widget}>
          <View style={[st.square, { backgroundColor: TONES[item.tone].bg, borderColor: TONES[item.tone].fg }]}><Text numberOfLines={1} adjustsFontSizeToFit style={[st.squareT, { color: TONES[item.tone].fg }]}>{item.value}</Text></View>
          <Text style={st.widgetL}>{item.label}</Text>
        </View>
      ))}
    </View>
  );
}

export function Lines({ title, lines }: { title: string; lines: Line[] }) {
  if (!lines.length) return null;
  return (
    <Card title={title}>
      <View>{lines.map((line, index) => <View key={`${line.label}${index}`} style={st.line}><Text style={st.lineT}>{line.label}</Text><Text style={[st.lineV, { color: TONES[line.tone].fg }]}>{line.value}</Text></View>)}</View>
    </Card>
  );
}

export function Tiles({ items }: { items: { icon: IconName; label: string; onPress: () => void }[] }) {
  return (
    <View style={st.wrap}>
      {items.map((item) => <Press key={item.label} accessibilityRole="button" onPress={item.onPress} style={st.tile}><Ionicons name={item.icon} size={20} color={p.primary} /><Text style={st.tileT}>{item.label}</Text></Press>)}
    </View>
  );
}

const st = StyleSheet.create({
  between: { alignItems: 'center', flexDirection: 'row', gap: 8, justifyContent: 'space-between' },
  hero: { backgroundColor: NIGHT, borderColor: GOLD, borderRadius: 20, borderWidth: 1.5, gap: 13, padding: 15 },
  done: { backgroundColor: GOLD, borderRadius: 99, flexShrink: 1, paddingHorizontal: 12, paddingVertical: 4 },
  doneT: { color: '#1A1405', fontSize: 13, fontWeight: '800' },
  mention: { alignItems: 'center', borderRadius: 99, flexDirection: 'row', gap: 6, paddingHorizontal: 12, paddingVertical: 5 },
  mentionT: { color: '#fff', fontSize: 14, fontWeight: '800' },
  say: { color: '#fff', fontSize: 20, fontWeight: '800', lineHeight: 25 },
  period: { color: '#D5DBE8', fontSize: 13.5, fontWeight: '600', lineHeight: 18 },
  value: { alignItems: 'center', borderColor: GOLD, borderRadius: 16, borderWidth: 1.5, justifyContent: 'center', minHeight: 66, paddingHorizontal: 7, paddingVertical: 7, width: 96 },
  valueT: { color: GOLD_SOFT, fontSize: 25, fontWeight: '800', lineHeight: 30 },
  valueL: { color: '#fff', fontSize: 12, fontWeight: '700', lineHeight: 16 },
  card: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 18, borderWidth: 1, gap: 9, padding: 14 },
  title: { color: p.text, fontSize: 16.5, fontWeight: '800' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  widget: { alignItems: 'center', backgroundColor: p.surface, borderColor: p.border, borderRadius: 18, borderWidth: 1, flexBasis: '46%', flexGrow: 1, gap: 7, minWidth: 0, padding: 12 },
  square: { alignItems: 'center', borderRadius: 15, borderWidth: 1.5, height: 56, justifyContent: 'center', maxWidth: '100%', minWidth: 72, paddingHorizontal: 10 },
  squareT: { fontSize: 23, fontWeight: '800' },
  widgetL: { color: p.text, fontSize: 14, fontWeight: '700', lineHeight: 18, textAlign: 'center' },
  line: { alignItems: 'center', borderTopColor: p.border, borderTopWidth: 1, flexDirection: 'row', gap: 10, paddingVertical: 9 },
  lineT: { color: p.text, flex: 1, fontSize: 14.5, fontWeight: '700', lineHeight: 19 },
  lineV: { fontSize: 16, fontWeight: '800', maxWidth: '55%', textAlign: 'right' },
  tile: { alignItems: 'center', backgroundColor: p.surfaceSecondary, borderRadius: 14, flexBasis: '46%', flexDirection: 'row', flexGrow: 1, gap: 9, minHeight: 50, minWidth: 0, paddingHorizontal: 12, paddingVertical: 8 },
  tileT: { color: p.text, flex: 1, fontSize: 14.5, fontWeight: '800', lineHeight: 18 },
});
