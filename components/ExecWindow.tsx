import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { activePalette as p } from '@/utils/activePalette';

/**
 * Gabarit commun des fenêtres d'exécution (design V2 validé) :
 * barre pleine largeur, zone propre à la liste, champ de saisie, carte de lignes.
 * Chaque liste n'apporte que sa zone et ses lignes.
 */

const icBox = { alignItems: 'center', borderColor: p.border, borderRadius: 8, borderWidth: 1, height: 26, justifyContent: 'center' } as const;

export function ExecBar({ title, onBack, dateLabel, onDate, proof, onPaste, onOptions }: {
  title: string;
  onBack: () => void;
  dateLabel: string;
  onDate?: () => void;
  proof?: ReactNode;
  onPaste?: () => void;
  onOptions: () => void;
}) {
  return (
    <View style={st.bar}>
      <Pressable accessibilityRole="button" accessibilityLabel="Retour" hitSlop={8} onPress={onBack} style={{ alignItems: 'flex-start', width: 11 }}>
        <Ionicons name="chevron-back" size={18} color={p.textMuted} style={{ marginLeft: -2 }} />
      </Pressable>
      <Text numberOfLines={1} style={st.title}>{title}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Date de l'exécution" disabled={!onDate} onPress={onDate} style={[icBox, { paddingHorizontal: 6 }]}>
        <Text style={st.date}>{dateLabel}</Text>
      </Pressable>
      {proof}
      {onPaste ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Coller plusieurs lignes" onPress={onPaste} style={[icBox, { width: 26 }]}>
          <Ionicons name="documents-outline" size={14} color={p.textMuted} />
        </Pressable>
      ) : null}
      <Pressable accessibilityRole="button" accessibilityLabel="Options" onPress={onOptions} style={[icBox, { width: 26 }]}>
        <Ionicons name="settings-outline" size={14} color={p.textMuted} />
      </Pressable>
    </View>
  );
}

/** « 2026-12-19 » → « 19/12 » */
export const shortDay = (key: string) => `${key.slice(8, 10)}/${key.slice(5, 7)}`;

export function ExecZone({ label, big, unit, right, percent, tone, children, onPress }: {
  onPress?: () => void;
  label: string;
  big: string;
  unit?: string;
  right?: ReactNode;
  percent?: number;
  tone?: string;
  children?: ReactNode;
}) {
  return (
    <Pressable accessibilityRole={onPress ? 'button' : undefined} accessibilityHint={onPress ? 'Voir d’où vient ce chiffre' : undefined} disabled={!onPress} onPress={onPress} style={st.zone}>
      <Text style={st.zk}>{label}</Text>
      <View style={st.zt}>
        <Text numberOfLines={1} style={{ flexShrink: 1 }}>
          <Text style={st.zv}>{big}</Text>
          {unit ? <Text style={st.zu}>{` ${unit}`}</Text> : null}
        </Text>
        {right ? <Text numberOfLines={1} style={st.zr}>{right}</Text> : null}
      </View>
      {percent !== undefined ? (
        <View style={st.track}><View style={{ backgroundColor: tone ?? p.primary, height: 5, width: `${Math.max(0, Math.min(100, percent))}%` as `${number}%` }} /></View>
      ) : null}
      {children}
    </Pressable>
  );
}

export function ExecField({ children, plus, onPlus, style }: { children: ReactNode; plus?: boolean; onPlus?: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[st.field, style]}>
      {children}
      {plus ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Ajouter" onPress={onPlus} style={st.plus}>
          <Text style={st.plusT}>+</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function ExecLines({ children }: { children: ReactNode }) {
  return <View style={st.lines}>{children}</View>;
}

export function ExecLine({ first, circle, circleTone, name, sub, subTone, amount, amountTone, right, onPress, onLongPress }: {
  first?: boolean;
  circle?: string;
  circleTone?: 'nb' | 'ok' | 'wa' | 'none';
  name: string;
  sub?: string;
  subTone?: string;
  amount?: string;
  amountTone?: string;
  right?: ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
}) {
  const tone = circleTone ?? 'nb';
  const bg = tone === 'ok' ? p.success : tone === 'wa' ? p.warning : tone === 'none' ? 'transparent' : p.primaryContainer;
  const bd = tone === 'ok' ? p.success : tone === 'wa' ? p.warning : tone === 'none' ? p.border : p.primaryContainer;
  const fg = tone === 'ok' || tone === 'wa' ? '#FFFFFF' : p.primary;
  return (
    <Pressable accessibilityRole="button" disabled={!onPress && !onLongPress} onPress={onPress} onLongPress={onLongPress}
      style={[st.line, first && { borderTopWidth: 0 }]}>
      <View style={[st.circle, { backgroundColor: bg, borderColor: bd }]}><Text style={[st.circleT, { color: fg }]}>{circle ?? ''}</Text></View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={2} style={st.name}>{name}</Text>
        {sub ? <Text numberOfLines={1} style={[st.small, subTone ? { color: subTone, fontWeight: '700' } : null]}>{sub}</Text> : null}
      </View>
      {right}
      {amount ? <Text numberOfLines={1} style={[st.amount, amountTone ? { color: amountTone } : null]}>{amount}</Text> : null}
    </Pressable>
  );
}

export function ExecChip({ label, tone }: { label: string; tone: 'ok' | 'mo' | 'ko' }) {
  const bg = tone === 'ok' ? p.success : tone === 'mo' ? p.warning : p.danger;
  return <View style={{ backgroundColor: bg, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 }}><Text style={{ color: '#FFFFFF', fontSize: 10.5, fontWeight: '800' }}>{label}</Text></View>;
}

/** Pied de fenêtre : ✕ et ✓ dans une barre, comme la maquette. */
export function ExecFoot({ onCancel, onOk, busy, disabled, bottomInset = 0 }: { onCancel: () => void; onOk: () => void; busy?: boolean; disabled?: boolean; bottomInset?: number }) {
  return (
    <View style={[st.foot, { paddingBottom: Math.max(bottomInset, 9) }]}>
      <Pressable accessibilityLabel="Annuler" hitSlop={12} onPress={onCancel} style={st.fx}>
        <Ionicons name="close" size={16} color={p.textMuted} />
      </Pressable>
      <Pressable accessibilityLabel="Valider" hitSlop={12} disabled={busy || disabled} onPress={onOk} style={[st.fv, (busy || disabled) && { opacity: 0.5 }]}>
        <Ionicons name="checkmark" size={20} color={p.primaryText} />
      </Pressable>
    </View>
  );
}

const st = StyleSheet.create({
  foot: { backgroundColor: p.background, borderTopColor: p.border, borderTopWidth: 1, bottom: 0, flexDirection: 'row', gap: 9, justifyContent: 'flex-end', left: 0, paddingHorizontal: 13, paddingTop: 9, position: 'absolute', right: 0 },
  fx: { alignItems: 'center', borderColor: p.border, borderRadius: 20, borderWidth: 1, height: 40, justifyContent: 'center', width: 40 },
  fv: { alignItems: 'center', backgroundColor: p.primary, borderRadius: 20, height: 40, justifyContent: 'center', width: 40 },
  bar: { alignItems: 'center', borderBottomColor: p.border, borderBottomWidth: 1, flexDirection: 'row', gap: 5, marginBottom: 10, marginHorizontal: -12, paddingBottom: 9, paddingHorizontal: 10, paddingTop: 9 },
  title: { color: p.text, flex: 1, fontSize: 16.5, fontWeight: '800', lineHeight: 22, minWidth: 0 },
  date: { color: p.textMuted, fontSize: 11, fontWeight: '700' },
  zone: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 13, borderWidth: 1, paddingHorizontal: 11, paddingVertical: 8 },
  zk: { color: p.textMuted, fontSize: 9.5, fontWeight: '800', letterSpacing: 0.7, lineHeight: 14 },
  zt: { alignItems: 'baseline', flexDirection: 'row', gap: 7, justifyContent: 'space-between' },
  zv: { color: p.text, fontSize: 19, fontVariant: ['tabular-nums'], fontWeight: '800', lineHeight: 29 },
  zu: { color: p.textMuted, fontSize: 12, fontWeight: '700' },
  zr: { color: p.textMuted, fontSize: 11, fontWeight: '700' },
  track: { backgroundColor: p.surfaceSecondary, borderRadius: 4, height: 5, marginTop: 6, overflow: 'hidden' },
  field: { alignItems: 'center', backgroundColor: p.surface, borderColor: p.border, borderRadius: 13, borderWidth: 1.5, flexDirection: 'row', gap: 8, minHeight: 52, paddingHorizontal: 12, paddingVertical: 10.5 },
  plus: { alignItems: 'center', backgroundColor: p.primary, borderRadius: 9, height: 28, justifyContent: 'center', width: 28 },
  plusT: { color: p.primaryText, fontSize: 17, fontWeight: '700', lineHeight: 20 },
  lines: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 14, borderWidth: 1, overflow: 'hidden' },
  line: { alignItems: 'center', borderTopColor: p.border, borderTopWidth: 1, flexDirection: 'row', gap: 10, minHeight: 59, paddingHorizontal: 12, paddingVertical: 10 },
  circle: { alignItems: 'center', borderRadius: 13, borderWidth: 2, height: 26, justifyContent: 'center', width: 26 },
  circleT: { fontSize: 11, fontWeight: '800' },
  name: { color: p.text, fontSize: 14.5, fontWeight: '800', lineHeight: 22 },
  small: { color: p.textMuted, fontSize: 11, fontWeight: '600', lineHeight: 16.5 },
  amount: { color: p.text, fontSize: 14.5, fontVariant: ['tabular-nums'], fontWeight: '800' },
});
