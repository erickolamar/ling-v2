import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { RhythmSheet } from '@/components/RhythmSheet';
import { RhythmBlock } from '@/components/RhythmBlock';
import { TimeBubbles } from '@/components/kit/BubbleField';
import { ToleranceChips } from '@/components/ToleranceChips';
import { timeToleranceOf } from '@/utils/followLevel';
import { entryMemoryKey } from '@/utils/entryMemory';
import { amountOf, defaultValueOf, ENTRY_TYPES, entryTimesOf, entryTypeOf, hoursPatch, openMinOf, presentationOf, pulseShapeOf, PRESENTATIONS, type EntryPresentation, type EntryType, type PulseShape } from '@/utils/programmedEntry';
import { useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, TextInput, View } from 'react-native';

import { OptionsSheet, OptionTab } from '@/components/kit/OptionsSheet';
import { Press } from '@/components/kit/Press';
import { ThresholdSheet } from '@/components/ThresholdSheet';
import { WindowSheet, windowsText } from '@/components/WindowSheet';
import { useDaySettings } from '@/components/day/useDaySettings';
import { getTaskById, updateTaskFields, updateTaskValueConfig } from '@/services/tasksService';
import { activePalette as p } from '@/utils/activePalette';
import { onWindowOptions } from '@/utils/windowOptionsBus';
import type { Task } from '@/utils/types';

function Stepper({ label, value, step, onChange, min = 0 }: { label: string; value: number; step: number; onChange: (v: number) => void; min?: number }) {
  return (
    <View style={{ gap: 4 }}>
      <Text style={st.k}>{label}</Text>
      <View style={st.stepper}>
        <Press accessibilityLabel="Moins" onPress={() => onChange(Math.max(min, +(value - step).toFixed(4)))}><Text style={st.stepBtn}>−</Text></Press>
        <Text style={st.stepVal}>{value}</Text>
        <Press accessibilityLabel="Plus" onPress={() => onChange(+(value + step).toFixed(4))}><Text style={st.stepBtn}>+</Text></Press>
      </View>
    </View>
  );
}

function Chips<T extends string>({ options, value, onChange }: { options: { id: T; label: string }[]; value: T; onChange: (id: T) => void }) {
  return (
    <View style={st.row}>
      {options.map((o) => (
        <Press key={o.id} accessibilityRole="button" accessibilityState={{ selected: value === o.id }} onPress={() => onChange(o.id)} style={[st.chip, value === o.id && st.chipOn]}>
          <Text style={[st.chipT, value === o.id && st.chipTOn]}>{o.label}</Text>
        </Press>
      ))}
    </View>
  );
}

/**
 * « Options de la fenêtre » : une feuille courte (Souvent / Parfois / Rarement) à la place du long formulaire.
 * Le formulaire complet reste accessible dans « Rarement ».
 */
export function WindowOptionsHost() {
  const router = useRouter();
  const settings = useDaySettings();
  const [task, setTask] = useState<Task | null>(null);
  const [thr, setThr] = useState(false);
  const [when, setWhen] = useState(false);
  const [rhy, setRhy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(1);
  const [initial, setInitial] = useState(0);
  const [unit, setUnit] = useState('');
  const [direction, setDirection] = useState<'up' | 'down'>('up');
  const [interval, setIntervalMode] = useState<'numeric' | 'time'>('numeric');
  const [evolution, setEvolution] = useState<'steps' | 'measurement'>('steps');
  const [entryType, setEntryType] = useState<EntryType>('libre');
  const [presentation, setPresentation] = useState<EntryPresentation>('cards');
  const [shape, setShape] = useState<PulseShape>('round');
  const [openMin, setOpenMin] = useState(30);
  const [tolerance, setTolerance] = useState(30);
  const [defValue, setDefValue] = useState(1);
  const [times, setTimes] = useState<string[]>([]);
  const [amounts, setAmounts] = useState<Record<string, number>>({});

  useEffect(() => onWindowOptions((taskId) => {
    void getTaskById(taskId).then((found) => {
      if (!found) { Alert.alert('Ling introuvable'); return; }
      const c = found.valueConfig ?? {};
      setStep(Number(c.counterStep) || 1); setInitial(Number(c.counterInitialValue) || 0);
      setUnit(c.valueUnit ?? ''); setDirection(c.counterDirection === 'down' ? 'down' : 'up');
      setIntervalMode(c.intervalMode === 'time' ? 'time' : 'numeric'); setEvolution(c.evolutionMode === 'measurement' ? 'measurement' : 'steps');
      setEntryType(entryTypeOf(found)); setPresentation(presentationOf(found)); setShape(pulseShapeOf(found));
      setOpenMin(openMinOf(found)); setTolerance(timeToleranceOf(found)); setDefValue(defaultValueOf(found)); setTimes(entryTimesOf(found));
      setAmounts(Object.fromEntries(entryTimesOf(found).map((t) => [t, amountOf(found, t)])));
      setTask(found);
    }).catch((e) => Alert.alert('Lecture impossible', e instanceof Error ? e.message : 'Réessayez.'));
  }), []);

  if (!task) return null;
  const type = task.trackingType;
  const close = () => setTask(null);
  const entryCapable = type === 'valeur_simple' || type === 'execution';
  const save = async () => {
    setBusy(true);
    try {
      const patch = type === 'counter' ? { counterStep: step, counterInitialValue: initial, valueUnit: unit.trim(), counterDirection: direction }
        : type === 'simple' ? { intervalMode: interval, ...(interval === 'numeric' ? { valueUnit: unit.trim() } : {}) }
        : type === 'evolution' ? { evolutionMode: evolution }
        : entryCapable ? {
          entryType, entryPresentation: presentation, pulseShape: shape, entryOpenMin: openMin, simpleDefaultValue: defValue,
          executionTimes: times, ...(type === 'execution' ? { executionPreciseTimeEnabled: entryType === 'programmee' ? true : task.valueConfig?.executionPreciseTimeEnabled } : {}),
          entryAmounts: Object.fromEntries(times.map((t) => [t, amounts[t] ?? defValue])),
        } : {};
      const hours = type === 'execution' && entryType === 'programmee' ? hoursPatch(task, times) : null;
      if (Object.keys(patch).length) await updateTaskValueConfig(task.id, task.valueConfig ?? {}, { ...patch, ...(hours?.valueConfig.pointageTarget ? { pointageTarget: hours.valueConfig.pointageTarget } : {}) });
      if (entryCapable && entryType === 'programmee') await updateTaskFields(task.id, { timeToleranceMin: tolerance, ...(hours?.targetValue ? { targetValue: hours.targetValue } : {}) });
      if (entryCapable) await AsyncStorage.removeItem(entryMemoryKey(task.id)).catch(() => undefined);
      close();
    } catch (e) { Alert.alert('Enregistrement impossible', e instanceof Error ? e.message : 'Réessayez.'); } finally { setBusy(false); }
  };
  const editable = type === 'counter' || type === 'simple' || type === 'evolution' || entryCapable;
  const cta = <Press accessibilityRole="button" disabled={busy} onPress={save} style={[st.cta, busy && { opacity: 0.5 }]}><Text style={st.ctaT}>{busy ? 'Enregistrement…' : 'Enregistrer'}</Text></Press>;

  return (
    <>
      <ThresholdSheet task={task} settings={settings} visible={thr} onClose={() => setThr(false)} />
      <WindowSheet task={task} visible={when} onClose={() => setWhen(false)} />
      <RhythmSheet task={task} visible={rhy} onClose={() => setRhy(false)} onSaved={() => { void getTaskById(task.id).then((t) => t && setTask(t)); }} />
      <OptionsSheet visible={!thr && !when && !rhy} onClose={close} title="Options de la fenêtre">
        <OptionTab label="Souvent">
          <View style={{ gap: 10 }}>
            <Text style={st.sub}>{task.title}</Text>
            <RhythmBlock task={task} unit={task.valueConfig?.valueUnit} onPress={() => setRhy(true)} />
            {type === 'counter' ? <>
              <Stepper label="PAS DU COMPTEUR" value={step} step={1} min={1} onChange={setStep} />
              <View style={{ gap: 4 }}><Text style={st.k}>UNITÉ</Text><TextInput accessibilityLabel="Unité du compteur" value={unit} onChangeText={setUnit} placeholder="verres, pompes…" placeholderTextColor={p.textMuted} style={st.input} /></View>
            </> : null}
            {type === 'simple' ? <Chips options={[{ id: 'numeric', label: 'Bornes numériques' }, { id: 'time', label: 'Début / fin horaire' }]} value={interval} onChange={setIntervalMode} /> : null}
            {type === 'evolution' ? <Chips options={[{ id: 'steps', label: 'Par étapes' }, { id: 'measurement', label: 'Mesure successive' }]} value={evolution} onChange={setEvolution} /> : null}
            {entryCapable ? <>
              <Text style={st.k}>TYPE DE SAISIE</Text>
              <Chips options={(type === 'execution' ? ENTRY_TYPES.filter((e) => e.id !== 'pulse') : ENTRY_TYPES).map((e) => ({ id: e.id, label: e.label }))} value={entryType} onChange={setEntryType} />
              <Text style={st.sub}>{ENTRY_TYPES.find((e) => e.id === entryType)?.hint}</Text>
              {type === 'valeur_simple' ? <Stepper label="VALEUR PAR DÉFAUT" value={defValue} step={1} min={1} onChange={setDefValue} /> : null}
              {entryType === 'programmee' ? <>
                <TimeBubbles value={times} onChange={setTimes} />
                {type === 'valeur_simple' ? times.map((t) => (
                  <View key={t} style={[st.row, { alignItems: 'center', flexWrap: 'nowrap' }]}>
                    <Text style={[st.stepVal, { width: 74 }]}>{t}</Text>
                    <TextInput accessibilityLabel={`Montant ${t}`} keyboardType="decimal-pad" value={String(amounts[t] ?? defValue)} onChangeText={(v) => { const n = Number(v.replace(',', '.')); setAmounts((prev) => ({ ...prev, [t]: Number.isFinite(n) ? n : 0 })); }} style={[st.input, { flex: 1 }]} />
                  </View>
                )) : null}
                <ToleranceChips value={tolerance} onChange={setTolerance} />
              </> : null}
            </> : null}
            {!editable ? <Text style={st.sub}>Cette fenêtre n’a pas de réglage rapide : le suivi, le seuil et les heures se règlent ci-dessous.</Text> : null}
            <View style={st.row}>
              <Press accessibilityRole="button" onPress={() => setThr(true)} style={st.tile}><Text style={st.tileT}>Suivi et seuil</Text><Text style={st.tileH}>ce qu’on juge</Text></Press>
              <Press accessibilityRole="button" onPress={() => setWhen(true)} style={st.tile}><Text style={st.tileT}>Quand ?</Text><Text style={st.tileH}>{windowsText(task)}</Text></Press>
            </View>
            {editable ? cta : null}
          </View>
        </OptionTab>
        {entryCapable && entryType !== 'libre' ? (
          <OptionTab label="Parfois">
            <View style={{ gap: 10 }}>
              {entryType === 'programmee' ? <>
                <Text style={st.k}>PRÉSENTATION</Text>
                <Chips options={PRESENTATIONS} value={presentation} onChange={setPresentation} />
                <Stepper label="OUVERTURE AVANT L’HEURE (MIN)" value={openMin} step={5} onChange={setOpenMin} />
                <Text style={st.sub}>Le retard est seulement signalé dans le rapport : la saisie reste enregistrée.</Text>
              </> : <>
                <Text style={st.k}>FORME</Text>
                <Chips options={[{ id: 'round' as PulseShape, label: 'Rond' }, { id: 'rect' as PulseShape, label: 'Rectangle' }]} value={shape} onChange={setShape} />
              </>}
              {cta}
            </View>
          </OptionTab>
        ) : null}
        {type === 'counter' ? (
          <OptionTab label="Parfois">
            <View style={{ gap: 10 }}>
              <Stepper label="VALEUR DE DÉPART" value={initial} step={1} onChange={setInitial} />
              <Chips options={[{ id: 'up', label: 'Croissant' }, { id: 'down', label: 'Décroissant' }]} value={direction} onChange={setDirection} />
              {cta}
            </View>
          </OptionTab>
        ) : null}
        <OptionTab label="Rarement">
          <View style={{ gap: 10 }}>
            <Text style={st.sub}>Tous les réglages de cette fenêtre : fréquence, rappels, liste, accès…</Text>
            <Press accessibilityRole="button" onPress={() => { const id = task.id; close(); router.push({ pathname: '/Parameters', params: { taskId: id, toolMode: 'window' } } as never); }} style={st.cta}><Text style={st.ctaT}>Ouvrir tous les réglages</Text></Press>
          </View>
        </OptionTab>
      </OptionsSheet>
    </>
  );
}

const st = StyleSheet.create({
  k: { color: p.textMuted, fontSize: 10, fontWeight: '800', letterSpacing: 0.7 },
  sub: { color: p.textMuted, fontSize: 12.5, fontWeight: '600', lineHeight: 17 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { backgroundColor: p.surfaceSecondary, borderRadius: 999, paddingHorizontal: 13, paddingVertical: 9 },
  chipOn: { backgroundColor: p.primary },
  chipT: { color: p.textSecondary, fontSize: 13, fontWeight: '800' },
  chipTOn: { color: p.primaryText },
  stepper: { alignItems: 'center', backgroundColor: p.surface, borderColor: p.border, borderRadius: 13, borderWidth: 1.5, flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 4 },
  stepBtn: { color: p.primary, fontSize: 30, fontWeight: '800', paddingHorizontal: 10 },
  stepVal: { color: p.text, fontSize: 22, fontWeight: '800' },
  input: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 12, borderWidth: 1.5, color: p.text, fontSize: 16, fontWeight: '700', paddingHorizontal: 12, paddingVertical: 10 },
  tile: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 14, borderWidth: 1, flexBasis: '48%', flexGrow: 1, gap: 3, minHeight: 60, padding: 11 },
  tileT: { color: p.text, fontSize: 13.5, fontWeight: '800' },
  tileH: { color: p.textMuted, fontSize: 11.5, fontWeight: '700' },
  cta: { alignItems: 'center', backgroundColor: p.primary, borderRadius: 999, paddingVertical: 13 },
  ctaT: { color: p.primaryText, fontSize: 15, fontWeight: '800' },
});
