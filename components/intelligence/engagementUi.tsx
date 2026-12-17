import { useState, type ReactNode } from 'react';
import { DateInput, TimeInput } from '@/components/kit/DateTimeInput';
import { StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';

import { LingGlyph } from '@/components/kit/LingGlyph';
import { Press } from '@/components/kit/Press';
import { activePalette as p } from '@/utils/activePalette';

import { cardLook } from '@/components/kit/elevation';
/** Éléments communs des demi-écrans « Mon engagement ». */

export function SheetHeader({ title, onBack, onClose, step }: { title: ReactNode; onBack?: () => void; onClose: () => void; step?: 1 | 2 | 3 }) {
  return (
    <View style={s.top}>
      {onBack ? <Pressable accessibilityRole="button" accessibilityLabel="Retour" hitSlop={8} onPress={onBack}><LingGlyph name="back" size={20} color={p.text} /></Pressable> : null}
      <Text accessibilityRole="header" style={s.topTitle}>{title}</Text>
      {step ? <View style={s.dots}>{[1, 2, 3].map((n) => <View key={n} style={[s.dot, n <= step && s.dotOn]} />)}</View> : <View style={{ flex: 1 }} />}
      <Pressable accessibilityRole="button" accessibilityLabel="Fermer" hitSlop={8} onPress={onClose} style={s.x}><LingGlyph name="x" size={15} color={p.text} /></Pressable>
    </View>
  );
}

export function Cta({ label, onPress, glyph = 'check', disabled, busy }: { label: string; onPress: () => void; glyph?: 'check' | 'go'; disabled?: boolean; busy?: boolean }) {
  return (
    <Press accessibilityRole="button" accessibilityState={{ disabled: Boolean(disabled) }} disabled={disabled || busy} onPress={onPress} style={[s.cta, (disabled || busy) && { opacity: 0.45 }]}>
      <LingGlyph name={glyph} size={16} color={p.background} /><Text style={s.ctaText}>{label}</Text>
    </Press>
  );
}

export function Cta2({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Press accessibilityRole="button" onPress={onPress} style={s.cta2}>
      <Text style={s.cta2Text}>{label}</Text><LingGlyph name="go" size={14} color={p.primary} />
    </Press>
  );
}

export function Seg<T extends string>({ value, options, onChange }: { value: T; options: readonly { id: T; label: string }[]; onChange: (id: T) => void }) {
  return (
    <View style={s.seg}>
      {options.map((o) => (
        <Press accessibilityRole="button" accessibilityState={{ selected: value === o.id }} feedback="select" key={o.id} onPress={() => onChange(o.id)} style={[s.segItem, value === o.id && s.segOn]}>
          <Text style={[s.segText, value === o.id && s.segTextOn]}>{o.label}</Text>
        </Press>
      ))}
    </View>
  );
}

export function Chips<T extends string>({ value, options, onChange }: { value?: T; options: readonly { id: T; label: string }[]; onChange: (id: T) => void }) {
  return (
    <View style={s.chips}>
      {options.map((o) => (
        <Press accessibilityRole="button" accessibilityState={{ selected: value === o.id }} feedback="select" key={o.id} onPress={() => onChange(o.id)} style={[s.chip, value === o.id && s.chipOn]}>
          <Text style={[s.chipText, value === o.id && s.chipTextOn]}>{o.label}</Text>
        </Press>
      ))}
    </View>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <View style={s.fl}><Text style={s.flLabel}>{label.toUpperCase()}</Text>{children}</View>;
}

/** Champ texte ou nombre. `mark` : petit repère d'origine (point ou trait). */
export function TextBox({ label, value, onChangeText, unit, keyboardType, placeholder, mark }: { label: string; value: string; onChangeText: (t: string) => void; unit?: string; keyboardType?: 'default' | 'numeric' | 'decimal-pad' | 'number-pad'; placeholder?: string; mark?: ReactNode }) {
  return (
    <Field label={label}>
      <View style={s.box}>
        {placeholder === 'AAAA-MM-JJ' ? <DateInput accessibilityLabel={label} onChangeText={onChangeText} style={s.boxInput} value={value} />
          : placeholder === 'HH:MM' || placeholder?.startsWith('HH:MM ') ? <TimeInput accessibilityLabel={label} onChangeText={onChangeText} style={s.boxInput} value={value} />
          : <TextInput accessibilityLabel={label} keyboardType={keyboardType} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={p.textMuted} style={s.boxInput} value={value} />}
        {unit ? <Text style={s.unit}>{unit}</Text> : null}{mark}
      </View>
    </Field>
  );
}

/**
 * Deux valeurs liées : on modifie celle qu'on connaît (cadre doré), l'autre se calcule (cadre pointillé).
 * `a` et `b` donnent l'affichage calculé et reçoivent le texte saisi.
 */
export function LinkedPair({ a, b }: {
  a: { label: string; display: string; unit?: string; onEdit: (text: string) => void; keyboardType?: 'numeric' | 'default' | 'decimal-pad' | 'number-pad'; placeholder?: string };
  b: { label: string; display: string; unit?: string; onEdit: (text: string) => void; keyboardType?: 'numeric' | 'default' | 'decimal-pad' | 'number-pad'; placeholder?: string };
}) {
  const [src, setSrc] = useState<'a' | 'b' | null>(null);
  const [text, setText] = useState('');
  const box = (side: 'a' | 'b', side_: typeof a) => {
    const mine = src === side;
    return (
      <View style={[s.fl, { flex: 1 }]}>
        <Text style={s.flLabel}>{side_.label.toUpperCase()}</Text>
        <View style={[s.box, mine ? s.boxSrc : src ? s.boxCalc : null]}>
          {side_.placeholder === 'AAAA-MM-JJ' ? <DateInput accessibilityLabel={side_.label} onChangeText={(t) => { setSrc(side); setText(t); side_.onEdit(t); }}
            style={s.boxInput} value={mine ? text : side_.display} /> : <TextInput
            accessibilityLabel={side_.label}
            autoCapitalize="none"
            keyboardType={side_.keyboardType ?? 'decimal-pad'}
            onChangeText={(t) => { setSrc(side); setText(t); side_.onEdit(t); }}
            onFocus={() => { setSrc(side); setText(side_.display); }}
            placeholder={side_.placeholder}
            placeholderTextColor={p.textMuted}
            style={s.boxInput}
            value={mine ? text : side_.display}
          />}
          {side_.unit ? <Text style={s.unit}>{side_.unit}</Text> : null}
          {src && !mine ? <Text style={s.calc}>calculé</Text> : null}
        </View>
      </View>
    );
  };
  return (
    <View style={s.pair}>
      {box('a', a)}
      <View style={s.swap}><LingGlyph name="swap" size={17} color={p.primary} /></View>
      {box('b', b)}
    </View>
  );
}

/** Ligne d'une rubrique : icône, titre, valeur résumée, chevron. */
export function Row({ glyph, title, value, onPress, first }: { glyph: Parameters<typeof LingGlyph>[0]['name']; title: string; value?: string; onPress: () => void; first?: boolean }) {
  return (
    <Press accessibilityRole="button" onPress={onPress} style={[s.row, !first && s.rowLine]}>
      <View style={s.rowIcon}><LingGlyph name={glyph} size={20} color={p.text} /></View>
      <Text style={s.rowTitle}>{title}</Text>
      <Text numberOfLines={1} style={s.rowValue}>{value}</Text>
      <LingGlyph name="chev" size={13} color={p.textMuted} />
    </Press>
  );
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: on }} onPress={() => onChange(!on)} style={[s.sw, on && s.swOn]}>
      <View style={[s.swKnob, on && s.swKnobOn]} />
    </Pressable>
  );
}

/** Rubrique activable : un interrupteur et, une fois active, une seule ligne résumée. */
export function SwitchRow({ glyph, title, sub, on, onChange, first }: { glyph: Parameters<typeof LingGlyph>[0]['name']; title: string; sub?: string; on: boolean; onChange: (v: boolean) => void; first?: boolean }) {
  return (
    <View style={[s.row, !first && s.rowLine]}>
      <View style={s.rowIcon}><LingGlyph name={glyph} size={20} color={p.text} /></View>
      <View style={{ flex: 1 }}>
        <Text style={s.rowTitle}>{title}</Text>
        {sub ? <Text style={s.hint}>{sub}</Text> : null}
      </View>
      <Switch on={on} onChange={onChange} label={title} />
    </View>
  );
}

export const Hint = ({ children }: { children: ReactNode }) => <Text style={s.hint}>{children}</Text>;
export const Box = ({ children }: { children: ReactNode }) => <View style={s.rows}>{children}</View>;

export const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  topTitle: { color: p.text, fontSize: 17, fontWeight: '800', letterSpacing: -0.3 },
  dots: { flexDirection: 'row', gap: 4, marginLeft: 6, flex: 1 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: p.border },
  dotOn: { backgroundColor: p.primary },
  x: { width: 28, height: 28, borderRadius: 14, backgroundColor: p.surfaceSecondary, alignItems: 'center', justifyContent: 'center' },
  cta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, backgroundColor: p.primary, borderRadius: 13, paddingVertical: 13 },
  ctaText: { color: p.background, fontSize: 14, fontWeight: '800' },
  cta2: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderWidth: 1, borderColor: p.primary, backgroundColor: p.surface, borderRadius: 13, paddingVertical: 12 },
  cta2Text: { color: p.primary, fontSize: 13.5, fontWeight: '800' },
  seg: { flexDirection: 'row', backgroundColor: p.surfaceSecondary, borderRadius: 12, padding: 3, gap: 3 },
  segItem: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 9 },
  segOn: { backgroundColor: p.surface },
  segText: { color: p.textMuted, fontSize: 12.5, fontWeight: '800' },
  segTextOn: { color: p.text },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderWidth: 1, borderColor: p.border, backgroundColor: p.surface, borderRadius: 99, paddingHorizontal: 13, paddingVertical: 7 },
  chipOn: { backgroundColor: p.primary, borderColor: p.primary },
  chipText: { color: p.text, fontSize: 12, fontWeight: '700' },
  chipTextOn: { color: p.background },
  fl: { gap: 3 },
  flLabel: { color: p.textMuted, fontSize: 12, fontWeight: '800', letterSpacing: 0.5 },
  box: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, borderWidth: 1, borderColor: p.border, backgroundColor: p.surface, borderRadius: 11, paddingHorizontal: 11, minHeight: 40 },
  boxSrc: { borderColor: p.primary },
  boxCalc: { backgroundColor: p.surfaceSecondary, borderStyle: 'dashed' },
  boxInput: { flex: 1, color: p.text, fontSize: 13, fontWeight: '800', padding: 0, minHeight: 38 },
  unit: { color: p.textMuted, fontSize: 12, fontWeight: '700' },
  calc: { color: p.textMuted, fontSize: 12, fontWeight: '700' },
  pair: { flexDirection: 'row', alignItems: 'flex-end', gap: 4 },
  swap: { width: 22, height: 40, alignItems: 'center', justifyContent: 'center' },
  hint: { color: p.textMuted, fontSize: 12, lineHeight: 16 },
  rows: { backgroundColor: p.surface, borderWidth: 1, borderColor: p.border, borderRadius: 15, paddingHorizontal: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11 },
  rowLine: { borderTopWidth: 1, borderTopColor: p.border },
  rowIcon: { width: 26, alignItems: 'center' },
  rowTitle: { color: p.text, fontSize: 13, fontWeight: '800', flexShrink: 0 },
  rowValue: { flex: 1, textAlign: 'right', color: p.textSecondary, fontSize: 12, fontWeight: '700' },
  sw: { width: 40, height: 23, borderRadius: 12, backgroundColor: p.border, justifyContent: 'center' },
  swOn: { backgroundColor: p.primary },
  swKnob: { width: 17, height: 17, borderRadius: 9, backgroundColor: '#fff', marginLeft: 3 },
  swKnobOn: { marginLeft: 20 },
});
