import { StyleSheet, Text, View } from 'react-native';

import { activePalette as p } from '@/utils/activePalette';
import type { WhereTone } from '@/utils/whereIAm';

export const TONES: Record<WhereTone, { fg: string; bg: string }> = {
  ok: { fg: p.success, bg: p.successContainer }, warn: { fg: p.warning, bg: p.warningContainer },
  bad: { fg: p.danger, bg: p.dangerContainer }, plain: { fg: p.text, bg: p.surfaceSecondary },
};

/** La valeur ou l'appréciation, toujours à droite : « 1/2 · Incomplet ». */
export function ValueBox({ value, label, tone, big }: { value: string; label: string; tone: WhereTone; big?: boolean }) {
  const long = value.length > 6;
  return (
    <View accessible accessibilityLabel={`${value}, ${label}`} style={[st.box, big && st.boxBig, long && { width: big ? 124 : 112 }, { backgroundColor: TONES[tone].bg, borderColor: TONES[tone].fg }]}>
      <Text numberOfLines={1} adjustsFontSizeToFit style={[st.value, big && { fontSize: 27, lineHeight: 32 }, long && { fontSize: value.length > 10 ? 14 : 17 }, { color: TONES[tone].fg }]}>{value}</Text>
      <Text numberOfLines={1} adjustsFontSizeToFit style={st.label}>{label}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  box: { alignItems: 'center', borderRadius: 14, borderWidth: 1.5, justifyContent: 'center', minHeight: 54, paddingHorizontal: 5, paddingVertical: 5, width: 86 },
  boxBig: { minHeight: 68, width: 98 },
  value: { fontSize: 21, fontWeight: '800', lineHeight: 26 },
  label: { color: p.text, fontSize: 12, fontWeight: '700', lineHeight: 15 },
});
