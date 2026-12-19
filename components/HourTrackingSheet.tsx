import { useEffect, useState } from 'react';
import { TimeInput } from '@/components/kit/DateTimeInput';
import { Alert, StyleSheet, Switch, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';

import { OptionTab, OptionsSheet } from '@/components/kit/OptionsSheet';
import { updateTaskFields } from '@/services/tasksService';
import { activePalette as p } from '@/utils/activePalette';
import { JUSTIFICATION_REASONS, TOLERANCES, hourLabel, proposedHour } from '@/utils/hourTracking';
import type { HourTracking, Task } from '@/utils/types';

import { cardLook } from '@/components/kit/elevation';
const DAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const TARGETS = [0, 3, 4, 5, 6, 7];

export const DEFAULT_HOUR_TRACKING = (task: Task): HourTracking => ({
  enabled: true, time: proposedHour(task) ?? '06:00', tolerance: 10, weekdays: [], weeklyTarget: undefined, askJustification: true, excludedDates: [],
});

/** Réglages « Exécution à l'heure » : interrupteur, heure, tolérance, jours, rythme, justification, exceptions. */
export function HourTrackingSheet({ task, visible, onClose, today }: { task: Task; visible: boolean; onClose: () => void; today: string }) {
  const [value, setValue] = useState<HourTracking>(() => task.hourTracking ?? DEFAULT_HOUR_TRACKING(task));
  const [timeText, setTimeText] = useState(value.time);
  useEffect(() => {
    if (visible) { const next = task.hourTracking ?? DEFAULT_HOUR_TRACKING(task); setValue(next); setTimeText(next.time); }
  }, [visible, task]);

  const patch = (change: Partial<HourTracking>) => setValue((cur) => ({ ...cur, ...change }));
  const weekdays = value.weekdays ?? [];
  const toggleDay = (i: number) => patch({ weekdays: weekdays.includes(i) ? weekdays.filter((d) => d !== i) : [...weekdays, i].sort() });
  const excludedToday = (value.excludedDates ?? []).includes(today);

  const save = async () => {
    if (!/^(?:[01]?\d|2[0-3])[:h]?[0-5]\d$/.test(timeText.trim().replace(/\s/g, ''))) { Alert.alert('Heure invalide', 'Écrivez par exemple 06:00.'); return; }
    const digits = timeText.trim().replace(/\s/g, '').replace('h', ':');
    const [h, m] = digits.includes(':') ? digits.split(':') : [digits.slice(0, -2), digits.slice(-2)];
    const time = `${h.padStart(2, '0')}:${m.padStart(2, '0')}`;
    try {
      await updateTaskFields(task.id, { hourTracking: { ...value, time, weekdays, declined: false } });
      onClose();
    } catch (e) {
      Alert.alert('Enregistrement impossible', e instanceof Error ? e.message : 'Réessayez.');
    }
  };

  return (
    <OptionsSheet visible={visible} onClose={onClose} title="Exécution à l’heure">
      <OptionTab label="Heure">
      <View style={s.row}>
        <View style={{ flex: 1 }}><Text style={s.strong}>Suivre l’exécution à l’heure</Text><Text style={s.muted}>{hourLabel(/^\d{1,2}:\d{2}$/.test(timeText) ? timeText.padStart(5, '0') : value.time)} · en plus de la durée</Text></View>
        <Switch value={value.enabled} onValueChange={(enabled) => patch({ enabled })} trackColor={{ true: p.success, false: p.border }} />
      </View>
      <Text style={s.label}>Heure prévue</Text>
      <TimeInput accessibilityLabel="Heure prévue" value={timeText} onChangeText={setTimeText} style={s.input} />
      <Text style={s.label}>Tolérance de retard</Text>
      <View style={s.wrap}>
        {TOLERANCES.map((t) => (
          <Pressable key={t} accessibilityRole="button" accessibilityState={{ selected: value.tolerance === t }} onPress={() => patch({ tolerance: t })} style={[s.chip, value.tolerance === t && s.chipOn]}>
            <Text style={[s.chipText, value.tolerance === t && { color: p.primary }]}>{t === 0 ? '0' : `${t} min`}</Text>
          </Pressable>
        ))}
      </View>
      </OptionTab>
      <OptionTab label="Jours">
      <Text style={s.label}>Jours concernés</Text>
      <View style={s.days}>
        {DAYS.map((d, i) => {
          const on = !weekdays.length || weekdays.includes(i);
          return <Pressable key={i} accessibilityRole="button" accessibilityLabel={['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'][i]} accessibilityState={{ selected: on }} onPress={() => toggleDay(i)} style={[s.day, on && s.chipOn]}><Text style={[s.chipText, on && { color: p.primary }]}>{d}</Text></Pressable>;
        })}
      </View>
      <Text style={s.muted}>{weekdays.length ? 'Seuls les jours choisis sont suivis.' : 'Tous les jours sont suivis. Touchez un jour pour limiter.'}</Text>
      <Text style={s.label}>Rythme visé</Text>
      <View style={s.wrap}>
        {TARGETS.map((t) => (
          <Pressable key={t} accessibilityRole="button" accessibilityState={{ selected: (value.weeklyTarget ?? 0) === t }} onPress={() => patch({ weeklyTarget: t || undefined })} style={[s.chip, (value.weeklyTarget ?? 0) === t && s.chipOn]}>
            <Text style={[s.chipText, (value.weeklyTarget ?? 0) === t && { color: p.primary }]}>{t === 0 ? 'Aucun' : `${t} j / 7`}</Text>
          </Pressable>
        ))}
      </View>
      </OptionTab>
      <OptionTab label="Exceptions">
      <View style={[s.row, { marginTop: 10 }]}>
        <View style={{ flex: 1 }}><Text style={s.strong}>Demander une justification</Text><Text style={s.muted}>quand le retard dépasse la tolérance</Text></View>
        <Switch value={value.askJustification} onValueChange={(askJustification) => patch({ askJustification })} trackColor={{ true: p.success, false: p.border }} />
      </View>
      <View style={s.row}>
        <View style={{ flex: 1 }}><Text style={s.strong}>Ne pas suivre aujourd’hui</Text><Text style={s.muted}>exception : jour de repos, voyage…</Text></View>
        <Switch value={excludedToday} onValueChange={(on) => patch({ excludedDates: on ? [...(value.excludedDates ?? []), today] : (value.excludedDates ?? []).filter((d) => d !== today) })} trackColor={{ true: p.success, false: p.border }} />
      </View>
      {(value.excludedDates ?? []).length ? <Text style={s.muted}>{(value.excludedDates ?? []).length} jour(s) exclu(s).</Text> : null}
      </OptionTab>
      <Pressable accessibilityRole="button" onPress={() => void save()} style={s.save}><Text style={s.saveText}>Enregistrer</Text></Pressable>
    </OptionsSheet>
  );
}

/** Justification d'un retard : motifs rapides + précision, jamais bloquante. */
export function DelaySheet({ visible, delay, planned, started, tolerance, onSave, onClose }: {
  visible: boolean; delay: number; planned: string; started: string; tolerance: number; onSave: (text: string) => void; onClose: () => void;
}) {
  const [reason, setReason] = useState<string>(JUSTIFICATION_REASONS[0]);
  const [text, setText] = useState('');
  useEffect(() => { if (visible) { setReason(JUSTIFICATION_REASONS[0]); setText(''); } }, [visible]);
  return (
    <OptionsSheet visible={visible} onClose={onClose} title={`Lancée avec ${delay} min de retard`}>
      <Text style={s.muted}>Prévue {planned} · lancée {started} · tolérance {tolerance} min</Text>
      <View style={[s.wrap, { marginTop: 10 }]}>
        {JUSTIFICATION_REASONS.map((r) => (
          <Pressable key={r} accessibilityRole="button" accessibilityState={{ selected: reason === r }} onPress={() => setReason(r)} style={[s.chip, reason === r && s.chipOn]}><Text style={[s.chipText, reason === r && { color: p.primary }]}>{r}</Text></Pressable>
        ))}
      </View>
      <TextInput effect="trait" value={text} onChangeText={setText} multiline placeholder="Précisez si besoin…" placeholderTextColor={p.textMuted} style={[s.input, { minHeight: 56, marginTop: 10 }]} />
      <Pressable accessibilityRole="button" onPress={() => onSave(text.trim() ? `${reason} — ${text.trim()}` : reason)} style={s.save}><Text style={s.saveText}>Enregistrer la justification</Text></Pressable>
      <Pressable accessibilityRole="button" onPress={onClose} style={s.later}><Text style={s.laterText}>Plus tard</Text></Pressable>
    </OptionsSheet>
  );
}

const s = StyleSheet.create({
  row: { alignItems: 'center', flexDirection: 'row', gap: 10, paddingVertical: 8 },
  strong: { color: p.text, fontSize: 15, fontWeight: '800' },
  muted: { color: p.textMuted, fontSize: 12.5 },
  label: { color: p.textMuted, fontSize: 12, fontWeight: '800', marginTop: 12, textTransform: 'uppercase' },
  input: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 12, borderWidth: 1, color: p.text, fontSize: 15, padding: 10 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  chip: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 16, borderWidth: 1.5, paddingHorizontal: 12, paddingVertical: 7 },
  chipOn: { backgroundColor: p.primaryContainer, borderColor: p.primary },
  chipText: { color: p.text, fontSize: 13, fontWeight: '800' },
  days: { flexDirection: 'row', gap: 5, marginTop: 6 },
  day: { alignItems: 'center', backgroundColor: p.surface, borderColor: p.border, borderRadius: 10, borderWidth: 1.5, flex: 1, paddingVertical: 8 },
  save: { alignItems: 'center', backgroundColor: p.primary, borderRadius: 14, marginTop: 14, paddingVertical: 14 },
  saveText: { color: p.primaryText, fontSize: 15, fontWeight: '800' },
  later: { alignItems: 'center', padding: 12 },
  laterText: { color: p.primary, fontSize: 14, fontWeight: '800' },
});
