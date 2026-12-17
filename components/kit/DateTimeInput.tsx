import { createElement, useState } from 'react';
import { Platform, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';
import DateTimePicker, { DateTimePickerAndroid, type DateTimePickerEvent } from '@react-native-community/datetimepicker';

import { ModalSheet } from '@/components/kit/ModalSheet';
import { activePalette as p } from '@/utils/activePalette';

/**
 * Champs date / heure : le calendrier (ou le sélecteur d'heure) s'ouvre au toucher, plus de saisie « AAAA-MM-JJ » à la main.
 * Remplacent directement un TextInput : même `value` (AAAA-MM-JJ ou HH:MM) et même `onChangeText`.
 */
type Props = {
  value: string;
  onChangeText: (value: string) => void;
  style?: StyleProp<TextStyle>;
  accessibilityLabel?: string;
  placeholder?: string;
  placeholderTextColor?: string;
  editable?: boolean;
  min?: string;
  max?: string;
};

const pad = (n: number) => String(n).padStart(2, '0');
const keyOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const clockOf = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const parseDate = (value: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12) : new Date();
  return Number.isNaN(d.getTime()) ? new Date() : d;
};
const parseTime = (value: string) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  const d = new Date();
  d.setHours(m ? Math.min(23, Number(m[1])) : 9, m ? Math.min(59, Number(m[2])) : 0, 0, 0);
  return d;
};
const shownDate = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) return '';
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).format(parseDate(value));
};

function Field({ mode, value, onChangeText, style, accessibilityLabel, placeholder, placeholderTextColor, editable = true, min, max }: Props & { mode: 'date' | 'time' }) {
  const [open, setOpen] = useState(false);
  const label = accessibilityLabel ?? (mode === 'date' ? 'Date' : 'Heure');

  if (Platform.OS === 'web') {
    const flat = StyleSheet.flatten(style) ?? {};
    return createElement('input', {
      type: mode, value: value ?? '', min, max, disabled: !editable, 'aria-label': label,
      onChange: (event: { target: { value: string } }) => onChangeText(event.target.value),
      onClick: (event: { currentTarget: { showPicker?: () => void } }) => { try { event.currentTarget.showPicker?.(); } catch { /* le navigateur refuse hors geste */ } },
      style: {
        ...flat, boxSizing: 'border-box', fontFamily: 'inherit', fontSize: flat.fontSize ?? 15, color: value ? (flat.color ?? p.text) : p.textMuted,
        minHeight: flat.minHeight ?? 44, border: flat.borderWidth ? undefined : 'none', outline: 'none', cursor: 'pointer', colorScheme: 'light',
        ...(flat.flex || flat.flexGrow ? {} : { width: '100%' }),
      },
    });
  }

  const apply = (event: DateTimePickerEvent, picked?: Date) => {
    if (event.type === 'dismissed' || !picked) { setOpen(false); return; }
    onChangeText(mode === 'date' ? keyOf(picked) : clockOf(picked));
  };
  const openPicker = () => {
    if (!editable) return;
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: mode === 'date' ? parseDate(value) : parseTime(value), mode, is24Hour: true,
        ...(mode === 'date' ? { minimumDate: min ? parseDate(min) : undefined, maximumDate: max ? parseDate(max) : undefined } : {}),
        onChange: apply,
      });
    } else setOpen(true);
  };
  const text = mode === 'date' ? shownDate(value) : value;
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={!editable} onPress={openPicker} style={[styles.field, style] as StyleProp<ViewStyle>}>
      <Text style={[styles.text, !text && { color: placeholderTextColor ?? p.textMuted }]}>{text || placeholder || (mode === 'date' ? 'Choisir une date' : 'Choisir une heure')}</Text>
    </Pressable>
    {Platform.OS === 'ios' ? <ModalSheet visible={open} onClose={() => setOpen(false)}>
      <View style={styles.sheet}>
        <Text accessibilityRole="header" style={styles.title}>{mode === 'date' ? 'Choisir une date' : 'Choisir une heure'}</Text>
        <DateTimePicker value={mode === 'date' ? parseDate(value) : parseTime(value)} mode={mode} is24Hour display={mode === 'date' ? 'inline' : 'spinner'}
          locale="fr-FR" minimumDate={min ? parseDate(min) : undefined} maximumDate={max ? parseDate(max) : undefined} onChange={apply} />
        <Pressable accessibilityRole="button" onPress={() => setOpen(false)} style={styles.done}><Text style={styles.doneText}>Terminé</Text></Pressable>
      </View>
    </ModalSheet> : null}
  </>;
}

export const DateInput = (props: Props) => <Field {...props} mode="date" />;
export const TimeInput = (props: Props) => <Field {...props} mode="time" />;

const styles = StyleSheet.create({
  field: { justifyContent: 'center', minHeight: 44 },
  text: { color: p.text, fontSize: 15 },
  sheet: { gap: 10, paddingBottom: 6 },
  title: { color: p.text, fontSize: 18, fontWeight: '800', textAlign: 'center' },
  done: { alignItems: 'center', backgroundColor: p.primary, borderRadius: 16, justifyContent: 'center', minHeight: 48 },
  doneText: { color: p.primaryText, fontSize: 15, fontWeight: '800' },
});
