import { useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, TextInput, View } from 'react-native';

import { OptionsSheet } from '@/components/kit/OptionsSheet';
import { Press } from '@/components/kit/Press';
import { frequencyText } from '@/components/RhythmBlock';
import { updateTaskFields, updateTaskValueConfig } from '@/services/tasksService';
import { activePalette as p } from '@/utils/activePalette';
import { countSimpleTargetOccurrences, syncSimpleValues, type Task } from '@/utils/types';

const CHOICES = [
  { id: 'daily', label: 'Tous les jours' }, { id: 'weekdays', label: 'Jours de semaine' }, { id: 'weekly', label: 'Toutes les semaines' },
  { id: 'monthly', label: 'Tous les mois' }, { id: 'once', label: 'Ponctuelle' },
];
const isSimple = (t: string) => t === 'simple' || t === 'execution' || t === 'list_calculated';

/** Modifier ou corriger les réglages de base : fréquence, objectif et cible par occurrence (le calcul existant les relie). */
export function RhythmSheet({ task, visible, onClose, onSaved }: { task: Task | null; visible: boolean; onClose: () => void; onSaved: () => void }) {
  const [freq, setFreq] = useState('daily');
  const [objective, setObjective] = useState('');
  const [per, setPer] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!task || !visible) return;
    setFreq(task.reporting?.frequency ?? 'once');
    setObjective(String(task.targetValue ?? ''));
    setPer(String(task.valueConfig?.pointageTarget ?? ''));
  }, [task, visible]);
  if (!task) return null;
  const simple = isSimple(task.trackingType);
  const occ = countSimpleTargetOccurrences(task.startDate, task.endDate);
  const sync = (nextObjective: string, nextPer: string, d: 'target' | 'occurrence') => {
    const r = syncSimpleValues({
      startDate: task.startDate, endDate: task.endDate, frequency: freq, simpleStartValue: String(task.valueConfig?.simpleStartValue ?? 0),
      targetValue: nextObjective, pointageTarget: nextPer, driver: d,
    });
    setObjective(r.targetValue); setPer(r.pointageTarget);
  };
  const save = async () => {
    setBusy(true);
    try {
      const target = Number(objective.replace(',', '.'));
      await updateTaskFields(task.id, {
        targetValue: Number.isFinite(target) ? target : task.targetValue,
        reporting: { ...task.reporting, frequency: freq },
      });
      if (simple) {
        const v = Number(per.replace(',', '.'));
        if (Number.isFinite(v)) await updateTaskValueConfig(task.id, task.valueConfig ?? {}, { pointageTarget: v });
      }
      onSaved(); onClose();
    } catch (e) { Alert.alert('Enregistrement impossible', e instanceof Error ? e.message : 'Réessayez.'); } finally { setBusy(false); }
  };
  return (
    <OptionsSheet visible={visible} onClose={onClose} title="Rythme">
      <View style={{ gap: 10 }}>
        <Text style={st.k}>FRÉQUENCE</Text>
        <View style={st.row}>
          {CHOICES.map((c) => (
            <Press key={c.id} accessibilityRole="button" accessibilityState={{ selected: freq === c.id }} onPress={() => setFreq(c.id)} style={[st.chip, freq === c.id && st.on]}>
              <Text style={[st.chipT, freq === c.id && { color: p.primaryText }]}>{c.label}</Text>
            </Press>
          ))}
        </View>
        {!CHOICES.some((c) => c.id === freq) ? <Text style={st.sub}>Fréquence actuelle : {frequencyText(freq)} (règle personnalisée conservée).</Text> : null}
        <Text style={st.k}>OBJECTIF</Text>
        <TextInput accessibilityLabel="Objectif" keyboardType="decimal-pad" value={objective} style={st.input}
          onChangeText={(v) => { setObjective(v); if (simple) sync(v, per, 'target'); }} />
        {simple ? <>
          <Text style={st.k}>CIBLE PAR OCCURRENCE</Text>
          <TextInput accessibilityLabel="Cible par occurrence" keyboardType="decimal-pad" value={per} style={st.input}
            onChangeText={(v) => { setPer(v); sync(objective, v, 'occurrence'); }} />
          <Text style={st.sub}>{occ} occurrence{occ > 1 ? 's' : ''} sur la période : l’objectif et la cible par occurrence se déduisent l’un de l’autre.</Text>
        </> : null}
        <Press accessibilityRole="button" disabled={busy} onPress={save} style={[st.cta, busy && { opacity: 0.5 }]}>
          <Text style={st.ctaT}>{busy ? 'Enregistrement…' : 'Enregistrer'}</Text>
        </Press>
      </View>
    </OptionsSheet>
  );
}

const st = StyleSheet.create({
  k: { color: p.textMuted, fontSize: 10, fontWeight: '800', letterSpacing: 0.7 },
  sub: { color: p.textMuted, fontSize: 12.5, fontWeight: '600', lineHeight: 17 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { backgroundColor: p.surfaceSecondary, borderRadius: 999, paddingHorizontal: 13, paddingVertical: 9 },
  on: { backgroundColor: p.primary },
  chipT: { color: p.textSecondary, fontSize: 13, fontWeight: '800' },
  input: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 12, borderWidth: 1.5, color: p.text, fontSize: 16, fontWeight: '700', paddingHorizontal: 12, paddingVertical: 10 },
  cta: { alignItems: 'center', backgroundColor: p.primary, borderRadius: 999, paddingVertical: 13 },
  ctaT: { color: p.primaryText, fontSize: 15, fontWeight: '800' },
});
