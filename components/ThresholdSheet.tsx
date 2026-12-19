import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { OptionsSheet, OptionTab } from '@/components/kit/OptionsSheet';
import { Press } from '@/components/kit/Press';
import { saveDayScoreSettings } from '@/services/dailyReportService';
import { updateTaskFields } from '@/services/tasksService';
import { activePalette as p } from '@/utils/activePalette';
import { defaultDayScoreSettings, type DayScoreSettings } from '@/utils/dayScore';
import { DEFAULT_THRESHOLD, LOW_LIMIT, defaultThresholdFor, globalThreshold, thresholdOf } from '@/utils/dayValidation';
import type { Task } from '@/utils/types';

const PRESETS = [{ label: 'Souple', value: 50 }, { label: 'Normal', value: 80 }, { label: 'Strict', value: 100 }];

function Stepper({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  const set = (next: number) => onChange(Math.min(100, Math.max(LOW_LIMIT, next)));
  return (
    <View style={st.stepper}>
      <Press accessibilityLabel="Moins" onPress={() => set(value - 5)}><Text style={st.stepBtn}>−</Text></Press>
      <Text style={st.stepVal}>{value} %</Text>
      <Press accessibilityLabel="Plus" onPress={() => set(value + 5)}><Text style={st.stepBtn}>+</Text></Press>
    </View>
  );
}

function Presets({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  return (
    <View style={st.row}>
      {PRESETS.map((x) => (
        <Press accessibilityRole="button" accessibilityState={{ selected: value === x.value }} key={x.label} onPress={() => onChange(x.value)} style={[st.chip, value === x.value && st.chipOn]}>
          <Text style={[st.chipText, value === x.value && st.chipTextOn]}>{x.label} {x.value} %</Text>
        </Press>
      ))}
    </View>
  );
}

/** Exemple concret : combien faut-il pour valider un jour avec ce seuil ? */
function Example({ task, threshold }: { task: Task; threshold: number }) {
  const target = Number(task.targetValue) > 0 && task.reporting.frequency === 'daily' ? Number(task.targetValue) : 0;
  if (!target || target > 200) return <Text style={st.sub}>Un jour est validé quand tu dépasses {threshold} % de ce qui est prévu ce jour-là (100 % le valide toujours).</Text>;
  const minimum = threshold >= 100 ? target : Math.min(target, Math.floor(threshold * target / 100 + 1e-9) + 1);
  const unit = task.trackingType === 'chronometer' ? 'min' : task.valueConfig.valueUnit?.trim() ?? '';
  const per = (n: number) => `${Math.round(n * 10) / 10}${unit ? ` ${unit}` : ''}`;
  return (
    <View style={st.card}>
      <Text style={st.k}>EXEMPLE · OBJECTIF {per(target).toUpperCase()}</Text>
      <Text style={[st.t, { color: p.success }]}>✓ Jour validé à partir de {per(minimum)}</Text>
      {minimum > 1 ? <Text style={[st.t, { color: p.warning }]}>◐ Partiel en dessous, jusqu’à {per(Math.max(1, Math.ceil(LOW_LIMIT * target / 100)))}</Text> : null}
      <Text style={st.sub}>✗ Raté : moins de {LOW_LIMIT} % (fixe).</Text>
    </View>
  );
}

/** Seuil d'un jour validé : propre à cette Ling, ou commun à toutes (80 % par défaut). */
export function ThresholdSheet({ task, settings, visible, onClose }: { task: Task; settings: DayScoreSettings; visible: boolean; onClose: () => void }) {
  const own = task.dayThreshold != null && task.dayThreshold > 0;
  const general = globalThreshold(settings);
  const [scope, setScope] = useState<'general' | 'own'>(own ? 'own' : 'general');
  const [mine, setMine] = useState<number | null>(null);
  const [all, setAll] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const mineValue = mine ?? (own ? task.dayThreshold! : thresholdOf(task, settings));
  const allValue = all ?? general;
  const close = () => { setMine(null); setAll(null); onClose(); };

  const saveOwn = async () => {
    setBusy(true);
    try { await updateTaskFields(task.id, { dayThreshold: scope === 'own' ? mineValue : 0 }); close(); }
    catch (e) { Alert.alert('Enregistrement impossible', e instanceof Error ? e.message : 'Réessayez.'); } finally { setBusy(false); }
  };
  const saveAll = async () => {
    setBusy(true);
    try { await saveDayScoreSettings({ ...defaultDayScoreSettings, ...settings, validThreshold: allValue }); close(); }
    catch (e) { Alert.alert('Enregistrement impossible', e instanceof Error ? e.message : 'Réessayez.'); } finally { setBusy(false); }
  };
  const cta = (onPress: () => void) => (
    <Press accessibilityRole="button" disabled={busy} onPress={onPress} style={[st.cta, busy && { opacity: 0.5 }]}><Text style={st.ctaText}>{busy ? 'Enregistrement…' : 'Enregistrer'}</Text></Press>
  );
  const fallback = defaultThresholdFor(task, settings);

  return (
    <OptionsSheet visible={visible} onClose={close} title="Seuil d’un jour">
      <OptionTab label="Cette Ling">
        <View style={{ gap: 9 }}>
          <Text style={st.k}>POUR CETTE LING</Text>
          <View style={st.row}>
            <Press accessibilityRole="button" accessibilityState={{ selected: scope === 'general' }} onPress={() => setScope('general')} style={[st.tile, scope === 'general' && st.tileOn]}>
              <Text style={st.tileText}>Comme les autres Ling</Text><Text style={st.tileHint}>{fallback} %</Text>
            </Press>
            <Press accessibilityRole="button" accessibilityState={{ selected: scope === 'own' }} onPress={() => setScope('own')} style={[st.tile, scope === 'own' && st.tileOn]}>
              <Text style={st.tileText}>Propre à cette Ling</Text><Text style={st.tileHint}>{scope === 'own' ? `${mineValue} %` : 'à régler'}</Text>
            </Press>
          </View>
          {scope === 'own' ? <><Stepper value={mineValue} onChange={setMine} /><Presets value={mineValue} onChange={setMine} /></> : null}
          <Example task={task} threshold={scope === 'own' ? mineValue : fallback} />
          {cta(saveOwn)}
        </View>
      </OptionTab>
      <OptionTab label="Toutes les Ling">
        <View style={{ gap: 9 }}>
          <Text style={st.k}>SEUIL COMMUN · {DEFAULT_THRESHOLD} % PAR DÉFAUT</Text>
          <Stepper value={allValue} onChange={setAll} />
          <Presets value={allValue} onChange={setAll} />
          <Example task={task} threshold={allValue} />
          <Text style={st.sub}>Une Ling qui a son propre seuil le garde. Le passé est recalculé avec le nouveau seuil.</Text>
          {cta(saveAll)}
        </View>
      </OptionTab>
    </OptionsSheet>
  );
}

const st = StyleSheet.create({
  k: { color: p.textMuted, fontSize: 10, fontWeight: '800', letterSpacing: 0.7 },
  t: { color: p.text, fontSize: 13.5, fontWeight: '700', lineHeight: 19 },
  sub: { color: p.textMuted, fontSize: 12.5, fontWeight: '600', lineHeight: 17 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { flexBasis: '48%', flexGrow: 1, backgroundColor: p.surface, borderColor: p.border, borderRadius: 14, borderWidth: 1, gap: 3, justifyContent: 'center', minHeight: 64, padding: 11 },
  tileOn: { backgroundColor: p.primaryContainer, borderColor: p.primary, borderWidth: 1.5 },
  tileText: { color: p.text, fontSize: 13.5, fontWeight: '800', lineHeight: 17 },
  tileHint: { color: p.textMuted, fontSize: 11.5, fontWeight: '700' },
  stepper: { alignItems: 'center', backgroundColor: p.surface, borderColor: p.border, borderRadius: 13, borderWidth: 1.5, flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 6 },
  stepBtn: { color: p.primary, fontSize: 30, fontWeight: '800', paddingHorizontal: 10 },
  stepVal: { color: p.text, fontSize: 22, fontWeight: '800' },
  chip: { backgroundColor: p.surfaceSecondary, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8 },
  chipOn: { backgroundColor: p.primary },
  chipText: { color: p.textSecondary, fontSize: 12.5, fontWeight: '800' },
  chipTextOn: { color: p.primaryText },
  card: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 14, borderWidth: 1, gap: 4, padding: 12 },
  cta: { alignItems: 'center', backgroundColor: p.primary, borderRadius: 999, paddingVertical: 13 },
  ctaText: { color: p.primaryText, fontSize: 15, fontWeight: '800' },
});
