import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { TimeInput } from '@/components/kit/DateTimeInput';
import { ModalSheet } from '@/components/kit/ModalSheet';
import { Press } from '@/components/kit/Press';
import { activePalette as p } from '@/utils/activePalette';

/**
 * Sélection de plusieurs dates dans un calendrier (touchez un jour pour l'ajouter ou le retirer).
 * La valeur reste une liste « AAAA-MM-JJ, AAAA-MM-JJ » : le reste du code n'a pas à changer.
 */
const pad = (n: number) => String(n).padStart(2, '0');
const keyOf = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
const isKey = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
export const parseDateList = (text: string) => [...new Set(text.split(/[,;\s]+/).map((s) => s.trim()).filter(Boolean))].sort();
const human = (key: string) => isKey(key) ? new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' }).format(new Date(+key.slice(0, 4), +key.slice(5, 7) - 1, +key.slice(8, 10), 12)) : key;
const DAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

export function MultiDateField({ label, value, onChangeText, min, max, hint, error }: {
  label: string; value: string; onChangeText: (value: string) => void; min?: string; max?: string; hint?: string; error?: string;
}) {
  const picked = useMemo(() => parseDateList(value), [value]);
  const start = picked.find(isKey) ?? min ?? keyOf(new Date().getFullYear(), new Date().getMonth(), 1);
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState({ y: +start.slice(0, 4), m: +start.slice(5, 7) - 1 });
  const first = new Date(cursor.y, cursor.m, 1);
  const lead = (first.getDay() + 6) % 7;
  const days = new Date(cursor.y, cursor.m + 1, 0).getDate();
  const cells = Array.from({ length: Math.ceil((lead + days) / 7) * 7 }, (_, i) => i - lead + 1);
  const title = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(first);
  const move = (delta: number) => setCursor((c) => { const d = new Date(c.y, c.m + delta, 1); return { y: d.getFullYear(), m: d.getMonth() }; });
  const toggle = (key: string) => onChangeText((picked.includes(key) ? picked.filter((k) => k !== key) : [...picked, key].sort()).join(', '));

  return <View style={styles.wrap}>
    <Text style={styles.label}>{label}</Text>
    <Press accessibilityRole="button" accessibilityLabel={label} onPress={() => setOpen(true)} style={styles.box}>
      {picked.length ? <View style={styles.chips}>
        {picked.slice(0, 6).map((key) => <Text key={key} style={[styles.chip, !isKey(key) && styles.chipBad]}>{human(key)}</Text>)}
        {picked.length > 6 ? <Text style={styles.more}>+{picked.length - 6}</Text> : null}
      </View> : <Text style={styles.placeholder}>Choisir des dates</Text>}
      <Ionicons color={p.primary} name="calendar-outline" size={20} />
    </Press>
    {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    <ModalSheet visible={open} onClose={() => setOpen(false)}>
      <View style={styles.sheet}>
        <Text accessibilityRole="header" style={styles.title}>{label.replace(/\s*\(.*\)\s*$/, '')}</Text>
        <View style={styles.nav}>
          <Press accessibilityRole="button" accessibilityLabel="Mois précédent" onPress={() => move(-1)} style={styles.navBtn}><Ionicons color={p.text} name="chevron-back" size={20} /></Press>
          <Text style={styles.month}>{title}</Text>
          <Press accessibilityRole="button" accessibilityLabel="Mois suivant" onPress={() => move(1)} style={styles.navBtn}><Ionicons color={p.text} name="chevron-forward" size={20} /></Press>
        </View>
        <View style={styles.grid}>{DAYS.map((d, i) => <Text key={i} style={styles.dow}>{d}</Text>)}
          {cells.map((day, i) => {
            if (day < 1 || day > days) return <View key={i} style={styles.cell} />;
            const key = keyOf(cursor.y, cursor.m, day);
            const out = (!!min && key < min) || (!!max && key > max);
            const on = picked.includes(key);
            return <Press key={i} accessibilityRole="button" accessibilityLabel={key} accessibilityState={{ selected: on, disabled: out }} disabled={out}
              onPress={() => toggle(key)} style={[styles.cell, on && styles.cellOn]}>
              <Text style={[styles.day, on && styles.dayOn, out && styles.dayOut]}>{day}</Text>
            </Press>;
          })}
        </View>
        <Text style={styles.count}>{picked.length} date{picked.length > 1 ? 's' : ''} sélectionnée{picked.length > 1 ? 's' : ''}</Text>
        <View style={styles.pair}>
          <Press accessibilityRole="button" onPress={() => onChangeText('')} style={[styles.btn, styles.ghost]}><Text style={styles.ghostText}>Tout effacer</Text></Press>
          <Press accessibilityRole="button" onPress={() => setOpen(false)} style={styles.btn}><Text style={styles.btnText}>Terminé</Text></Press>
        </View>
      </View>
    </ModalSheet>
  </View>;
}

/** Plusieurs heures dans la journée : puces retirables et ajout par le sélecteur d'heure. */
export function MultiTimeField({ label, value, onChangeText }: { label: string; value: string; onChangeText: (value: string) => void }) {
  const times = useMemo(() => [...new Set(value.split(/[,;\s]+/).map((s) => s.trim()).filter(Boolean))].sort(), [value]);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('09:00');
  const set = (next: string[]) => onChangeText([...new Set(next)].sort().join(', '));
  return <View style={styles.wrap}>
    <Text style={styles.label}>{label}</Text>
    <View style={styles.chips}>
      {times.map((time) => <Press key={time} accessibilityRole="button" accessibilityLabel={`Retirer ${time}`} onPress={() => set(times.filter((t) => t !== time))} style={styles.timeChip}>
        <Text style={styles.chipText}>{time}</Text><Ionicons color={p.textMuted} name="close" size={14} /></Press>)}
      <Press accessibilityRole="button" accessibilityLabel="Ajouter une heure" onPress={() => setOpen(true)} style={styles.addChip}>
        <Ionicons color={p.primary} name="add" size={16} /><Text style={styles.addText}>Ajouter une heure</Text></Press>
    </View>
    <ModalSheet visible={open} onClose={() => setOpen(false)}>
      <View style={styles.sheet}>
        <Text accessibilityRole="header" style={styles.title}>Ajouter une heure</Text>
        <TimeInput accessibilityLabel="Heure à ajouter" value={draft} onChangeText={setDraft} style={styles.timeInput} />
        <View style={styles.pair}>
          <Press accessibilityRole="button" onPress={() => setOpen(false)} style={[styles.btn, styles.ghost]}><Text style={styles.ghostText}>Annuler</Text></Press>
          <Press accessibilityRole="button" onPress={() => { if (/^\d{1,2}:\d{2}$/.test(draft)) set([...times, draft.padStart(5, '0')]); setOpen(false); }} style={styles.btn}><Text style={styles.btnText}>Ajouter</Text></Press>
        </View>
      </View>
    </ModalSheet>
  </View>;
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  label: { color: p.textSecondary, fontSize: 13, fontWeight: '700' },
  box: { alignItems: 'center', backgroundColor: p.surface, borderColor: p.border, borderRadius: 12, borderWidth: 1, flexDirection: 'row', gap: 8, justifyContent: 'space-between', minHeight: 48, paddingHorizontal: 12, paddingVertical: 8 },
  placeholder: { color: p.textMuted, fontSize: 15 },
  chips: { alignItems: 'center', flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { backgroundColor: p.primaryContainer, borderRadius: 99, color: p.primary, fontSize: 12.5, fontWeight: '700', overflow: 'hidden', paddingHorizontal: 9, paddingVertical: 3 },
  chipBad: { backgroundColor: p.surfaceSecondary, color: p.danger },
  more: { color: p.textMuted, fontSize: 12.5, fontWeight: '700' },
  hint: { color: p.textMuted, fontSize: 12 },
  error: { color: p.danger, fontSize: 12.5 },
  sheet: { gap: 10, paddingBottom: 6 },
  title: { color: p.text, fontSize: 18, fontWeight: '800', textAlign: 'center' },
  nav: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  navBtn: { alignItems: 'center', height: 40, justifyContent: 'center', width: 40 },
  month: { color: p.text, fontSize: 15, fontWeight: '800', textTransform: 'capitalize' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  dow: { color: p.textMuted, fontSize: 11, fontWeight: '800', textAlign: 'center', width: `${100 / 7}%` },
  cell: { alignItems: 'center', borderRadius: 20, height: 42, justifyContent: 'center', width: `${100 / 7}%` },
  cellOn: { backgroundColor: p.primary },
  day: { color: p.text, fontSize: 14.5, fontWeight: '600' },
  dayOn: { color: p.primaryText, fontWeight: '800' },
  dayOut: { color: p.border },
  count: { color: p.textSecondary, fontSize: 13, textAlign: 'center' },
  pair: { flexDirection: 'row', gap: 8 },
  btn: { alignItems: 'center', backgroundColor: p.primary, borderRadius: 16, flex: 1, justifyContent: 'center', minHeight: 48 },
  btnText: { color: p.primaryText, fontSize: 14.5, fontWeight: '800' },
  ghost: { backgroundColor: p.surface, borderColor: p.border, borderWidth: 1 },
  ghostText: { color: p.text, fontSize: 14.5, fontWeight: '800' },
  timeChip: { alignItems: 'center', backgroundColor: p.primaryContainer, borderRadius: 99, flexDirection: 'row', gap: 4, paddingHorizontal: 10, paddingVertical: 5 },
  chipText: { color: p.primary, fontSize: 13, fontWeight: '800' },
  addChip: { alignItems: 'center', borderColor: p.border, borderRadius: 99, borderWidth: 1, flexDirection: 'row', gap: 3, paddingHorizontal: 10, paddingVertical: 5 },
  addText: { color: p.primary, fontSize: 12.5, fontWeight: '700' },
  timeInput: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 12, borderWidth: 1, paddingHorizontal: 12 },
});
