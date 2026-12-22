import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState, type ComponentProps } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
import { OptionsSheet, OptionTab } from '@/components/kit/OptionsSheet';
import { Press } from '@/components/kit/Press';
import { updateTaskFields, updateTaskScheduleRules } from '@/services/tasksService';
import { activePalette as p } from '@/utils/activePalette';
import { unitOfTask } from '@/utils/appreciation';
import { isInterval } from '@/utils/quantityFacts';
import { useComfort } from '@/utils/comfort';
import { addDays, todayKey } from '@/utils/date';
import { addRule, describeRule, type ScheduleRule } from '@/utils/scheduleRules';
import { trackingLevelOf, useTrackingLevel } from '@/utils/trackingLevel';
import { getExecutionEffectiveValue, getRhythmDailyTarget, type Execution, type Task } from '@/utils/types';

type Icon = ComponentProps<typeof Ionicons>['name'];
const fmt = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',');
/** Types dont l'objectif se répartit par jour : seuls ceux-là peuvent changer « à partir de demain ». */
const DAILY_TYPES = ['execution', 'valeur_simple', 'simple', 'counter', 'chronometer'];

function unitOf(task: Task) {
  return unitOfTask(task);
}
function valueOf(task: Task, e: Execution) {
  const v = getExecutionEffectiveValue(e);
  return task.trackingType === 'chronometer' ? (e.durationSeconds ?? v) / 60 : v;
}

function Tile({ icon, label, hint, on, onPress }: { icon: Icon; label: string; hint?: string; on?: boolean; onPress: () => void }) {
  return (
    <Press accessibilityRole="button" accessibilityState={{ selected: !!on }} accessibilityLabel={hint ? `${label}, ${hint}` : label} onPress={onPress} style={[st.tile, on && st.tileOn]}>
      <Ionicons name={icon} size={20} color={p.primary} />
      <Text numberOfLines={2} style={st.tileText}>{label}</Text>
      {hint ? <Text numberOfLines={2} style={st.tileHint}>{hint}</Text> : null}
    </Press>
  );
}

/**
 * Toucher un objectif : le revoir à la hausse ou à la baisse, choisir depuis quand, voir l'effet.
 * « À partir de demain » = une exception sur le reste de la période (le passé ne bouge pas, visible dans Paramétrage) ;
 * « Toute la période » = l'objectif de la Ling est modifié et tout est recalculé.
 */
export function ObjectiveSheet({ task, rows, visible, onClose }: { task: Task; rows: Execution[]; visible: boolean; onClose: () => void }) {
  const { level: globalLevel } = useTrackingLevel();
  const { kidMode, showNumbers } = useComfort();
  const level = kidMode ? 'simple' : trackingLevelOf(task, globalLevel);
  const simple = level === 'simple';
  const complete = level === 'complet';
  const numbers = !simple && showNumbers;
  const unit = unitOf(task);
  /* Un chrono est enregistré en secondes ; on montre et on règle des minutes. */
  const scale = task.trackingType === 'chronometer' ? 60 : 1;
  const current = Math.round(((task.targetValue || 0) / scale) * 100) / 100;
  const today = todayKey();
  const tomorrow = addDays(today, 1);
  const daily = DAILY_TYPES.includes(task.trackingType) && !!task.endDate && tomorrow <= task.endDate;
  const [next, setNext] = useState<number | null>(null);
  const [scope, setScope] = useState<'tomorrow' | 'all'>(daily ? 'tomorrow' : 'all');
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  const value = next ?? current;
  const step = Math.max(1, Math.round(current / 20));
  const changed = Math.abs(value - current) > 1e-9;

  const calc = useMemo(() => {
    const totalDays = Math.max(1, Math.round((Date.parse(`${task.endDate}T12:00:00Z`) - Date.parse(`${task.startDate}T12:00:00Z`)) / 86400000) + 1);
    const remainingDays = Math.max(1, Math.round((Date.parse(`${task.endDate}T12:00:00Z`) - Date.parse(`${tomorrow}T12:00:00Z`)) / 86400000) + 1);
    const done = rows.filter((e) => e.status !== 'not_done').reduce((s, e) => s + valueOf(task, e), 0);
    return { totalDays, remainingDays, done };
  }, [rows, task, tomorrow]);
  // Objectif « par jour » (durée d'un jour) : la valeur saisie est déjà celle d'un jour, elle n'est pas répartie sur la période.
  const ownDay = scale === 60 || isInterval(task);
  const perDayMode = ownDay || (task.valueConfig.durationDays === 1 && calc.totalDays > 1);
  const perDayBefore = ownDay ? current : getRhythmDailyTarget(task);
  const perDayAfter = ownDay ? value : getRhythmDailyTarget({ ...task, targetValue: value });
  const doneNow = perDayMode ? rows.filter((e) => e.date === today && e.status !== 'not_done').reduce((sum, e) => sum + valueOf(task, e), 0) : calc.done;
  const reached = doneNow >= value && value > 0;

  const status = current <= 0 ? 'Aucun objectif défini.'
    : reached ? (simple ? 'Parole tenue.' : 'Déjà atteint avec cette valeur.')
    : doneNow >= current * 0.5 ? (simple ? 'Ça avance bien.' : 'Atteignable à ton rythme.')
    : (simple ? 'Il reste du chemin.' : 'Ambitieux : il reste du chemin.');
  const tone = reached || doneNow >= current * 0.5 ? p.success : p.warning;

  const setPct = (pct: number) => setNext(Math.max(0, Math.round(current * (1 + pct / 100))));
  const reset = () => { setNext(null); setWhy(''); };
  const close = () => { reset(); onClose(); };

  const save = async () => {
    if (!changed) { close(); return; }
    setBusy(true);
    try {
      if (scope === 'tomorrow' && daily) {
        const rule: ScheduleRule = { id: `r_${Date.now().toString(36)}`, kind: 'exception', startDate: tomorrow, endDate: task.endDate, value: Math.max(0, perDayAfter), label: why.trim() || 'Objectif revu', createdAt: new Date().toISOString() };
        await updateTaskScheduleRules(task.id, addRule(task.scheduleRules ?? [], rule), { at: new Date().toISOString(), action: 'create', ruleId: rule.id, summary: `Objectif revu : ${describeRule(rule, unit)}${why.trim() ? ` · ${why.trim()}` : ''}` });
      } else {
        await updateTaskFields(task.id, { targetValue: Math.round(value * scale * 100) / 100 });
      }
      close();
    } catch (e) { Alert.alert('Enregistrement impossible', e instanceof Error ? e.message : 'Réessayez.'); } finally { setBusy(false); }
  };

  const valueBlock = (
    <View style={{ gap: 9 }}>
      <Text style={st.k}>OBJECTIF</Text>
      {simple ? (
        <Text style={st.say}>{current > 0 ? 'Ton but pour cette Ling.' : 'Pas encore de but.'}</Text>
      ) : (
        <View style={st.stepper}>
          <Press accessibilityLabel="Moins" onPress={() => setNext(Math.max(0, value - step))}><Text style={st.stepBtn}>−</Text></Press>
          <Text style={st.stepVal}>{fmt(value)}{unit ? ` ${unit}` : ''}</Text>
          <Press accessibilityLabel="Plus" onPress={() => setNext(value + step)}><Text style={st.stepBtn}>+</Text></Press>
        </View>
      )}
      <Text style={[st.status, { color: tone }]}>{status}</Text>
      <View style={st.grid}>
        <Tile icon="trending-down-outline" label={simple ? 'Plus facile' : 'Un peu moins'} hint={simple ? 'pour un mois serré' : numbers ? fmt(Math.round(current * 0.9)) : undefined} onPress={() => setPct(-10)} />
        <Tile icon="trending-up-outline" label={simple ? 'Plus ambitieux' : 'Un peu plus'} hint={simple ? 'pour viser plus haut' : numbers ? fmt(Math.round(current * 1.1)) : undefined} onPress={() => setPct(10)} />
        {changed ? <Tile icon="refresh-outline" label={simple ? 'Comme avant' : 'Valeur actuelle'} hint={numbers ? fmt(current) : undefined} onPress={reset} /> : null}
      </View>
    </View>
  );

  const scopeBlock = (
    <View style={{ gap: 9 }}>
      <Text style={st.k}>À PARTIR DE QUAND ?</Text>
      <View style={st.grid}>
        {daily ? <Tile icon="today-outline" label="À partir de demain" hint="le passé ne bouge pas" on={scope === 'tomorrow'} onPress={() => setScope('tomorrow')} /> : null}
        <Tile icon="infinite-outline" label="Toute la période" hint="les anciens jours aussi" on={scope === 'all'} onPress={() => setScope('all')} />
      </View>
      {numbers && changed ? (
        <View style={st.card}>
          <Text style={st.k}>AVANT → APRÈS</Text>
          <Text style={st.t}>Par jour : {fmt(perDayBefore)} → {fmt(perDayAfter)}{unit ? ` ${unit}` : ''}</Text>
          {scope === 'tomorrow' && !perDayMode ? <Text style={st.t}>Il restera {fmt(Math.max(0, value - calc.done))}{unit ? ` ${unit}` : ''} sur {calc.remainingDays} jour{calc.remainingDays > 1 ? 's' : ''}</Text> : null}
        </View>
      ) : null}
      <Text style={st.sub}>{scope === 'tomorrow' && daily ? 'Ajoute une exception sur le reste de la période : visible dans Paramétrage, modifiable ou supprimable.' : 'Tes anciens jours sont jugés de nouveau avec ce nouvel objectif.'}</Text>
      {complete && scope === 'tomorrow' ? <TextInput accessibilityLabel="Motif" value={why} onChangeText={setWhy} placeholder="Pourquoi revoir l’objectif ? (facultatif)" placeholderTextColor={p.textMuted} style={st.input} /> : null}
    </View>
  );

  const cta = (
    <Press accessibilityRole="button" disabled={busy || !changed} onPress={save} style={[st.cta, (busy || !changed) && { opacity: 0.5 }]}>
      <Text style={st.ctaText}>{busy ? 'Enregistrement…' : 'Enregistrer'}</Text>
    </Press>
  );

  return (
    <OptionsSheet visible={visible} onClose={close} title={simple ? 'Mon but' : 'Objectif'}>
      {simple ? valueBlock : <OptionTab label="Valeur">{valueBlock}</OptionTab>}
      {simple ? undefined : <OptionTab label="Depuis quand">{scopeBlock}</OptionTab>}
      {cta}
    </OptionsSheet>
  );
}

const st = StyleSheet.create({
  k: { color: p.textMuted, fontSize: 10, fontWeight: '800', letterSpacing: 0.7 },
  t: { color: p.text, fontSize: 13.5, fontWeight: '700', lineHeight: 19 },
  sub: { color: p.textMuted, fontSize: 12.5, fontWeight: '600', lineHeight: 17 },
  say: { color: p.text, fontSize: 17, fontWeight: '800' },
  status: { fontSize: 14.5, fontWeight: '800', lineHeight: 20 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { flexBasis: '48%', flexGrow: 1, backgroundColor: p.surface, borderColor: p.border, borderRadius: 14, borderWidth: 1, gap: 3, justifyContent: 'center', minHeight: 74, padding: 11 },
  tileOn: { backgroundColor: p.primaryContainer, borderColor: p.primary, borderWidth: 1.5 },
  tileText: { color: p.text, fontSize: 13.5, fontWeight: '800', lineHeight: 17 },
  tileHint: { color: p.textMuted, fontSize: 11, fontWeight: '600', lineHeight: 14 },
  stepper: { alignItems: 'center', backgroundColor: p.surface, borderColor: p.border, borderRadius: 13, borderWidth: 1.5, flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 6 },
  stepBtn: { color: p.primary, fontSize: 30, fontWeight: '800', paddingHorizontal: 10 },
  stepVal: { color: p.text, fontSize: 22, fontWeight: '800' },
  card: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 14, borderWidth: 1, gap: 4, padding: 12 },
  input: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 12, borderWidth: 1, color: p.text, fontSize: 14, minHeight: 44, paddingHorizontal: 12 },
  cta: { alignItems: 'center', backgroundColor: p.primary, borderRadius: 999, paddingVertical: 13 },
  ctaText: { color: p.primaryText, fontSize: 15, fontWeight: '800' },
});
