import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { OptionsSheet, OptionTab } from '@/components/kit/OptionsSheet';
import { Press } from '@/components/kit/Press';
import { saveDayScoreSettings } from '@/services/dailyReportService';
import { updateTaskFields } from '@/services/tasksService';
import { unitOfTask } from '@/utils/appreciation';
import { todayKey } from '@/utils/date';
import { dailyTargetOf } from '@/utils/dayScore';
import { withUnit } from '@/utils/quantityFacts';
import { activePalette as p } from '@/utils/activePalette';
import { defaultDayScoreSettings, type DayScoreSettings } from '@/utils/dayScore';
import { DEFAULT_THRESHOLD, LOW_LIMIT, defaultThresholdFor, globalThreshold, thresholdOf } from '@/utils/dayValidation';
import { DEFAULT_TIME_TOLERANCE, FOLLOW_LEVELS, FOLLOW_PERIODS, TIME_TOLERANCES, followLevelOf, followPeriodOf, timeToleranceOf, type FollowLevel, type FollowPeriod } from '@/utils/followLevel';
import { getRhythmDailyTarget, type Task } from '@/utils/types';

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
  const target = task.reporting.frequency === 'daily' ? dailyTargetOf(task, todayKey()) ?? 0 : 0;
  if (!target || target > 200) return <Text style={st.sub}>Un jour est validé quand tu dépasses {threshold} % de ce qui est prévu ce jour-là (100 % le valide toujours).</Text>;
  const minimum = threshold >= 100 ? target : Math.min(target, Math.floor(threshold * target / 100 + 1e-9) + 1);
  const unit = unitOfTask(task);
  const per = (n: number) => withUnit(Math.round(n * 10) / 10, unit);
  return (
    <View style={st.card}>
      <Text style={st.k}>EXEMPLE · OBJECTIF {per(target).toUpperCase()}</Text>
      <Text style={[st.t, { color: p.success }]}>✓ Jour validé à partir de {per(minimum)}</Text>
      {minimum > 1 ? <Text style={[st.t, { color: p.warning }]}>◐ Partiel en dessous, jusqu’à {per(Math.max(1, Math.ceil(LOW_LIMIT * target / 100)))}</Text> : null}
      <Text style={st.sub}>✗ Raté : encore moins que ça.</Text>
    </View>
  );
}

/** Niveau de suivi : ce qu'on juge. Distinct de l'affichage (Simple / Détaillé / Complet), qui règle ce qu'on voit. */
function FollowTab({ task, settings, onSaved }: { task: Task; settings: DayScoreSettings; onSaved: () => void }) {
  const general = followLevelOf(null, settings.defaultFollowLevel);
  const [own, setOwn] = useState<boolean>(!!task.followLevel);
  const [pick, setPick] = useState<FollowLevel>(followLevelOf(task, settings.defaultFollowLevel));
  const level = own ? pick : general;
  const [period, setPeriod] = useState<FollowPeriod | undefined>(followPeriodOf(task));
  const setLevel = (x: FollowLevel) => { setOwn(true); setPick(x); };
  const [tolerance, setTolerance] = useState<number>(timeToleranceOf(task));
  const [busy, setBusy] = useState(false);
  const [explain, setExplain] = useState(false);
  const hasTimes = task.trackingType === 'execution' || !!task.scheduleWindows?.length;
  const save = async () => {
    setBusy(true);
    try { await updateTaskFields(task.id, { followLevel: own ? level : (null as never), timeToleranceMin: tolerance, followPeriod: period ?? (null as never) }); onSaved(); }
    catch (e) { Alert.alert('Enregistrement impossible', e instanceof Error ? e.message : 'Réessayez.'); } finally { setBusy(false); }
  };
  return (
    <View style={{ gap: 9 }}>
      <Text style={st.k}>NIVEAU DE SUIVI · CE QU’ON JUGE</Text>
      <Press accessibilityRole="button" accessibilityState={{ selected: !own }} onPress={() => setOwn(false)} style={[st.tile, st.tileFull, !own && st.tileOn]}>
        <Text style={st.tileText}>Comme les autres Ling</Text>
        <Text style={st.tileHint}>{FOLLOW_LEVELS.find((x) => x.id === general)?.label} · réglé dans l’onglet « Toutes les Ling »</Text>
      </Press>
      {FOLLOW_LEVELS.map((x) => (
        <Press key={x.id} accessibilityRole="button" accessibilityState={{ selected: own && level === x.id }} onPress={() => setLevel(x.id)} style={[st.tile, st.tileFull, own && level === x.id && st.tileOn]}>
          <Text style={st.tileText}>{x.label}{x.id === 'vigilant' ? ' · par défaut' : ''}</Text>
          <Text style={st.tileHint}>{x.effect}</Text>
          <Text style={st.tileHint}>{x.example}</Text>
        </Press>
      ))}
      <Press accessibilityRole="button" onPress={() => setExplain((v) => !v)} style={st.chip}>
        <Text style={st.chipText}>{explain ? '▾ Masquer' : '▸ Que change chaque niveau ?'}</Text>
      </Press>
      {explain ? (
        <View style={{ gap: 6 }}>
          {[
            ['Sans suivi', 'Rien n’est jugé ni compté dans la discipline. Elle reste dans son dossier ; si elle est programmée, elle apparaît dans Ma journée à son heure. Fréquence facultative.'],
            ['Libre', 'Bilan à l’échéance. Un jour réussi se félicite, un jour raté ne se marque pas.'],
            ['Vigilant', 'Marques et écarts à titre indicatif, jamais de faute.'],
            ['Rigoureux', 'Marques, ponctualité, régularité et alertes. Fréquence et heure obligatoires.'],
          ].map(([t, d]) => (
            <View key={t} style={st.tile}><Text style={st.tileText}>{t}</Text><Text style={st.tileHint}>{d}</Text></View>
          ))}
        </View>
      ) : null}
      {hasTimes && level !== 'libre' && level !== 'sans_suivi' ? (
        <View style={{ gap: 6 }}>
          <Text style={st.k}>TOLÉRANCE D’HEURE · {DEFAULT_TIME_TOLERANCE} MIN PAR DÉFAUT</Text>
          <View style={st.row}>
            {TIME_TOLERANCES.map((m) => (
              <Press key={m} accessibilityRole="button" accessibilityState={{ selected: tolerance === m }} onPress={() => setTolerance(m)} style={[st.chip, tolerance === m && st.chipOn]}><Text style={[st.chipText, tolerance === m && st.chipTextOn]}>{m === 0 ? 'Aucune' : `${m} min`}</Text></Press>
            ))}
          </View>
          <Text style={st.sub}>Après l’heure inscrite + {tolerance} min, la réalisation est en retard ; sans rien fait, elle est ratée.</Text>
        </View>
      ) : null}
      {level !== 'sans_suivi' ? <View style={{ gap: 6 }}>
        <Text style={st.k}>JE ME JUGE PAR</Text>
        <View style={st.row}>
          {FOLLOW_PERIODS.map((x) => (
            <Press key={x.id} accessibilityRole="button" accessibilityState={{ selected: period === x.id }} onPress={() => setPeriod(period === x.id ? undefined : x.id)} style={[st.chip, period === x.id && st.chipOn]}><Text style={[st.chipText, period === x.id && st.chipTextOn]}>{x.label}</Text></Press>
          ))}
        </View>
        <Text style={st.sub}>{period ? 'Le bilan en tête du tableau de bord porte sur cette période ; le total depuis le début reste dessous.' : 'Sans choix : le bilan porte sur toute la durée de la Ling.'}</Text>
      </View> : null}
      <Text style={st.sub}>L’affichage (Simple, Détaillé, Complet) se règle à part : un suivi rigoureux peut s’afficher en Simple.</Text>
      <Press accessibilityRole="button" disabled={busy} onPress={save} style={[st.cta, busy && { opacity: 0.5 }]}><Text style={st.ctaText}>{busy ? 'Enregistrement…' : 'Enregistrer'}</Text></Press>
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
  const [allLevel, setAllLevel] = useState<FollowLevel | null>(null);
  const allLevelValue = allLevel ?? followLevelOf(null, settings.defaultFollowLevel);
  const [busy, setBusy] = useState(false);
  const mineValue = mine ?? (own ? task.dayThreshold! : thresholdOf(task, settings));
  const allValue = all ?? general;
  const close = () => { setMine(null); setAll(null); setAllLevel(null); onClose(); };

  const saveOwn = async () => {
    setBusy(true);
    try { await updateTaskFields(task.id, { dayThreshold: scope === 'own' ? mineValue : 0 }); close(); }
    catch (e) { Alert.alert('Enregistrement impossible', e instanceof Error ? e.message : 'Réessayez.'); } finally { setBusy(false); }
  };
  const saveAll = async () => {
    setBusy(true);
    try { await saveDayScoreSettings({ ...defaultDayScoreSettings, ...settings, validThreshold: allValue, defaultFollowLevel: allLevelValue === 'sans_suivi' ? 'vigilant' : allLevelValue }); close(); }
    catch (e) { Alert.alert('Enregistrement impossible', e instanceof Error ? e.message : 'Réessayez.'); } finally { setBusy(false); }
  };
  const cta = (onPress: () => void) => (
    <Press accessibilityRole="button" disabled={busy} onPress={onPress} style={[st.cta, busy && { opacity: 0.5 }]}><Text style={st.ctaText}>{busy ? 'Enregistrement…' : 'Enregistrer'}</Text></Press>
  );
  const fallback = defaultThresholdFor(task, settings);

  return (
    <OptionsSheet visible={visible} onClose={close} title="Suivi et seuil">
      <OptionTab label="Suivi"><FollowTab task={task} settings={settings} onSaved={close} /></OptionTab>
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
          <Text style={st.k}>NIVEAU DE SUIVI COMMUN</Text>
          <View style={st.row}>
            {FOLLOW_LEVELS.filter((x) => x.id !== 'sans_suivi').map((x) => <Press key={x.id} accessibilityRole="button" accessibilityState={{ selected: allLevelValue === x.id }} onPress={() => setAllLevel(x.id)} style={[st.chip, allLevelValue === x.id && st.chipOn]}><Text style={[st.chipText, allLevelValue === x.id && st.chipTextOn]}>{x.label}</Text></Press>)}
          </View>
          <Text style={st.sub}>{FOLLOW_LEVELS.find((x) => x.id === allLevelValue)?.effect} Une Ling qui a son propre niveau le garde.</Text>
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
  tileFull: { flexBasis: 'auto', flexGrow: 0 },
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
