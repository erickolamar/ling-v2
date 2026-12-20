import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMemo, useState, type ComponentProps } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { OptionsSheet, OptionTab } from '@/components/kit/OptionsSheet';
import { Press } from '@/components/kit/Press';
import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
import { saveClosureExcuse } from '@/services/dailyReportService';
import { updateTaskScheduleRules } from '@/services/tasksService';
import { activePalette as p } from '@/utils/activePalette';
import { useComfort } from '@/utils/comfort';
import { closureLimitHour } from '@/utils/closure';
import { addDays, todayKey } from '@/utils/date';
import { executionRoute } from '@/utils/executionNavigation';
import { addRule, describeRule, findOverlaps, resolveDay, validateRule, type ScheduleRule } from '@/utils/scheduleRules';
import { trackingLevelOf, useTrackingLevel } from '@/utils/trackingLevel';
import { useDaySettings } from '@/components/day/useDaySettings';
import { lingDays, validationUnitOf } from '@/utils/dayValidation';
import { getExecutionEffectiveValue, getRhythmDailyTarget, type Execution, type Task } from '@/utils/types';

type Icon = ComponentProps<typeof Ionicons>['name'];
const WEEKDAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const REASONS = ['Imprévu', 'Malade', 'Voyage', 'Autre'];
const fmt = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',');
const human = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
const short = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });

function unitOf(task: Task) {
  if (task.trackingType === 'chronometer') return 'min';
  return task.valueConfig.valeurSimpleUnit || task.valueConfig.valueUnit || '';
}
function valueOf(task: Task, e: Execution) {
  const v = getExecutionEffectiveValue(e);
  return task.trackingType === 'chronometer' ? (e.durationSeconds ?? v) / 60 : v;
}

function Tile({ icon, label, hint, on, onPress }: { icon: Icon; label: string; hint?: string; on?: boolean; onPress: () => void }) {
  return (
    <Press accessibilityRole="button" accessibilityLabel={hint ? `${label}, ${hint}` : label} onPress={onPress} style={[st.tile, on && st.tileOn]}>
      <Ionicons name={icon} size={20} color={p.primary} />
      <Text numberOfLines={2} style={st.tileText}>{label}</Text>
      {hint ? <Text numberOfLines={1} style={st.tileHint}>{hint}</Text> : null}
    </Press>
  );
}
const Grid = ({ children }: { children: React.ReactNode }) => <View style={st.grid}>{children}</View>;

/**
 * Toucher une date : où tu en es ce jour-là, comment t'améliorer, et agir sur place
 * (exception, exclusion, justification). Même règles que l'écran Paramétrage : le passé reste inchangé,
 * donc pour un jour passé la règle vise le prochain même jour. Trois niveaux d'affichage :
 * Simple (fait / pas fait), Détaillé (chiffres), Complet (écart, clôture, justification).
 */
export function DateSheet({ task, date, rows, onClose, onReport, onDeclareDay }: { task: Task; date: string | null; rows: Execution[]; onClose: () => void; onReport?: () => void; onDeclareDay?: () => void }) {
  const router = useRouter();
  const { level: globalLevel } = useTrackingLevel();
  const { kidMode, showNumbers } = useComfort();
  const level = kidMode ? 'simple' : trackingLevelOf(task, globalLevel);
  const simple = level === 'simple';
  const complete = level === 'complet';
  const perDay = task.trackingType !== 'list_calculated' && task.trackingType !== 'pointage_calculation';
  const numbers = !simple && showNumbers && perDay;
  const unit = unitOf(task);
  const [mode, setMode] = useState<'home' | 'exception' | 'exclusion'>('home');
  const [scope, setScope] = useState<'day' | 'weekday'>('day');
  const [value, setValue] = useState<number | null>(null);
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const today = todayKey();

  const info = useMemo(() => {
    if (!date) return null;
    const main = getRhythmDailyTarget(task);
    const resolved = resolveDay(task.scheduleRules, date, main);
    const done = rows.filter((e) => e.date === date && e.status !== 'not_done').reduce((s, e) => s + valueOf(task, e), 0);
    const wd = new Date(`${date}T12:00:00`).getDay();
    const okDirect = validateRule({ kind: 'exclusion', startDate: date, endDate: date }, new Date(), task.startDate, task.endDate).ok;
    let target = date;
    if (!okDirect) { target = addDays(today, 1); for (let i = 0; i < 7 && new Date(`${target}T12:00:00`).getDay() !== wd; i += 1) target = addDays(target, 1); }
    return { main, resolved, done, wd, okDirect, target };
  }, [date, rows, task, today]);

  const daySettings = useDaySettings();
  const ld = useMemo(() => (date ? lingDays(task, rows, [date], daySettings, new Date())[0] : undefined), [date, task, rows, daySettings]);
  if (!date || !info) return <OptionsSheet visible={false} onClose={onClose} title="" />;
  const { resolved, done, wd, okDirect, target } = info;
  const excluded = resolved.source === 'exclusion';
  const planned = resolved.value;
  const future = date > today;
  const isToday = date === today;
  // Même règle que partout : ✓ au-dessus du seuil de la Ling, ◐ partiel, ✗ sous 20 %.
  const scoredDay = !!ld && ld.progress != null && !excluded && !future;
  const kept = scoredDay ? ld!.mark === 'y' : perDay ? planned > 0 && done >= planned - 1e-9 : done > 0;
  const pct = scoredDay ? Math.round(ld!.progress!) : null;
  const unitKind = validationUnitOf(task);
  const occ = unitKind.kind === 'occurrence';
  const noun = occ ? 'Occurrence' : unitKind.kind === 'period' ? 'Période' : 'Jour';
  const step = Math.max(1, Math.round(planned / 10) || 1);
  const shown = value ?? Math.max(0, Math.round(planned));
  const missing = Math.max(0, planned - done);

  const status = excluded ? 'Ce jour ne compte pas.'
    : future ? 'Pas encore arrivé.'
    : scoredDay && ld!.mark === 'y' ? `${noun} validé${occ ? 'e' : ''} ✓`
    : scoredDay && ld!.mark === 'o' ? `${noun} partiel${occ ? 'le' : ''} ◐`
    : scoredDay && ld!.mark === 'n' ? `${noun} raté${occ ? 'e' : ''} ✗`
    : scoredDay && ld!.mark === 't' ? 'En cours · pas encore validé'
    : scoredDay && ld!.level === 'libre' ? (numbers ? 'Suivi libre : ce jour ne se juge pas, le bilan se fait à l’échéance.' : 'Suivi libre : pas de jugement ce jour-là.')
    : kept ? (simple ? 'Fait ✓' : 'Objectif du jour tenu.')
    : perDay && done > 0 ? (simple ? 'Fait à moitié.' : numbers ? `Il manque ${fmt(missing)}${unit ? ' ' + unit : ''} ce jour-là.` : 'Pas tout à fait fait.')
    : isToday ? 'À faire aujourd’hui.' : 'Pas fait ce jour-là.';
  const tone = excluded || future ? p.textSecondary : kept ? p.success : scoredDay && ld!.mark === 'n' ? p.danger : isToday ? p.text : p.warning;
  const tips: string[] = [];
  if (!simple && !excluded && !future && !kept) {
    tips.push(isToday ? 'Il reste de la journée : déclare ton exécution.' : 'Ce jour est passé : l’historique reste tel quel. Ajuste la suite avec une exception.');
    if (!isToday) tips.push(`Si ${WEEKDAYS[wd]} est souvent difficile, allège-le avec une exception.`);
  }

  const targetLabel = scope === 'weekday' ? `tous les ${WEEKDAYS[wd]}s à partir du ${short(target)}` : okDirect ? 'ce jour' : `le ${WEEKDAYS[wd]} ${short(target)}`;
  const makeRule = (kind: 'exception' | 'exclusion'): ScheduleRule => ({
    id: `r_${Date.now().toString(36)}`, kind, startDate: target, endDate: scope === 'weekday' ? (task.endDate || target) : target,
    weekdays: scope === 'weekday' ? [wd] : undefined, value: kind === 'exception' ? shown : undefined, createdAt: new Date().toISOString(),
  });
  const draft = mode === 'home' ? null : makeRule(mode);
  const check = draft ? validateRule({ kind: draft.kind, startDate: draft.startDate, endDate: draft.endDate, value: draft.value }, new Date(), task.startDate, task.endDate) : null;
  const overlaps = draft && check?.ok ? findOverlaps(task.scheduleRules ?? [], draft) : [];

  const confirm = async () => {
    if (!draft || !check?.ok) return;
    setBusy(true);
    try {
      await updateTaskScheduleRules(task.id, addRule(task.scheduleRules ?? [], draft), { at: new Date().toISOString(), action: 'create', ruleId: draft.id, summary: describeRule(draft, unit, short) });
      setMode('home'); setValue(null); setScope('day'); onClose();
    } catch (e) { Alert.alert('Enregistrement impossible', e instanceof Error ? e.message : 'Réessayez.'); } finally { setBusy(false); }
  };
  const close = () => { setMode('home'); setValue(null); setScope('day'); onClose(); };
  const declare = () => { close(); router.push(executionRoute(task, { openExecution: true }) as never); };
  const saveReason = async () => {
    setBusy(true);
    try { await saveClosureExcuse(date, [reason, note].filter(Boolean).join(' · ')); close(); } catch (e) { Alert.alert('Enregistrement impossible', e instanceof Error ? e.message : 'Réessayez.'); } finally { setBusy(false); }
  };

  const head = (
    <View style={{ gap: 3 }}>
      <Text style={[st.status, { color: tone }]}>{status}</Text>
      {pct != null && !kidMode && showNumbers ? <Text style={st.sub}>{pct} % de l’objectif du jour · {ld!.level === 'libre' ? 'sans jugement (suivi libre)' : ld!.mark === 'y' ? `validé au-dessus de ${ld!.threshold} %` : ld!.mark === 'n' ? 'raté sous 20 %' : `validé au-dessus de ${ld!.threshold} %, raté sous 20 %`}</Text> : null}
      {numbers && !excluded && !future && planned > 0 ? <Text style={st.big}>{fmt(done)} <Text style={st.bigSub}>/ {fmt(planned)}{unit ? ` ${unit}` : ''}</Text></Text> : null}
      {scoredDay && !simple ? <Text style={st.sub}>{unitKind.sentence}</Text> : null}
      {complete && !future ? <Text style={st.sub}>Limite de clôture : {closureLimitHour()} h 00</Text> : null}
    </View>
  );
  const tipsBlock = tips.length ? (
    <View style={{ gap: 3 }}>
      <Text style={st.k}>POUR T’AMÉLIORER</Text>
      {tips.slice(0, 2).map((t) => <Text key={t} style={st.t}>{`• ${t}`}</Text>)}
    </View>
  ) : null;

  const form = mode === 'home' || !draft ? null : (
    <View style={{ gap: 10 }}>
      <Text style={st.k}>{mode === 'exception' ? 'OBJECTIF CHANGÉ' : 'CE JOUR NE COMPTE PAS'}</Text>
      {mode === 'exception' ? (
        <View style={st.stepper}>
          <Press accessibilityLabel="Moins" onPress={() => setValue(Math.max(0, shown - step))}><Text style={st.stepBtn}>−</Text></Press>
          <Text style={st.stepVal}>{fmt(shown)}{unit ? ` ${unit}` : ''}</Text>
          <Press accessibilityLabel="Plus" onPress={() => setValue(shown + step)}><Text style={st.stepBtn}>+</Text></Press>
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {([['day', okDirect ? 'Ce jour seulement' : `Le ${short(target)} seulement`], ['weekday', `Tous les ${WEEKDAYS[wd]}s`]] as const).map(([id, l]) => (
          <Press key={id} accessibilityRole="button" accessibilityState={{ selected: scope === id }} onPress={() => setScope(id)} style={[st.chip, scope === id && st.chipOn]}>
            <Text style={[st.chipText, scope === id && { color: p.primary }]}>{l}</Text>
          </Press>
        ))}
      </View>
      {!okDirect ? <Text style={st.sub}>Le passé reste inchangé : la règle s’appliquera {targetLabel}{targetLabel.endsWith('.') ? '' : '.'}</Text> : null}
      {check && !check.ok ? <Text style={[st.sub, { color: p.danger }]}>{check.error}</Text> : null}
      {overlaps.length ? <Text style={st.sub}>Elle recoupe {overlaps.length} règle{overlaps.length > 1 ? 's' : ''} existante{overlaps.length > 1 ? 's' : ''} et sera prioritaire.</Text> : null}
      <Press accessibilityRole="button" disabled={!check?.ok || busy} onPress={confirm} style={[st.cta, (!check?.ok || busy) && { opacity: 0.5 }]}><Text style={st.ctaText}>{busy ? 'Enregistrement…' : mode === 'exception' ? 'Enregistrer l’exception' : 'Enregistrer l’exclusion'}</Text></Press>
      <Press accessibilityRole="button" onPress={() => setMode('home')} style={st.ghost}><Text style={st.ghostText}>Retour</Text></Press>
    </View>
  );

  const actions = (
    <Grid>
      {isToday ? <Tile icon="checkmark-circle-outline" label={simple ? 'Marquer fait' : 'Déclarer'} hint="ouvre l’exécution" on onPress={declare} /> : null}
      {onDeclareDay && !isToday && !future ? <Tile icon="create-outline" label="Déclarer ce jour" hint="rattraper une réalisation" onPress={() => { close(); onDeclareDay(); }} /> : null}
      {!simple ? <Tile icon="swap-vertical-outline" label="Exception" hint="l’objectif change" onPress={() => setMode('exception')} /> : null}
      <Tile icon="remove-circle-outline" label={simple ? 'Ce jour ne compte pas' : 'Exclusion'} hint={simple ? undefined : 'ne compte pas'} onPress={() => setMode('exclusion')} />
      {onReport ? <Tile icon="document-text-outline" label="Voir le rapport" hint="le détail du jour" onPress={() => { close(); onReport(); }} /> : null}
    </Grid>
  );

  const reasonBlock = (
    <View style={{ gap: 8 }}>
      <Text style={st.k}>JUSTIFIER L’ÉCART</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {REASONS.map((r) => (
          <Press key={r} accessibilityRole="button" accessibilityState={{ selected: reason === r }} onPress={() => setReason(reason === r ? '' : r)} style={[st.pill, reason === r && st.chipOn]}>
            <Text style={[st.chipText, reason === r && { color: p.primary }]}>{r}</Text>
          </Press>
        ))}
      </View>
      <TextInput accessibilityLabel="Motif" value={note} onChangeText={setNote} placeholder="Pourquoi cet écart ? (facultatif)" placeholderTextColor={p.textMuted} style={st.input} />
      <Press accessibilityRole="button" disabled={busy || (!reason && !note.trim())} onPress={saveReason} style={[st.cta, (busy || (!reason && !note.trim())) && { opacity: 0.5 }]}><Text style={st.ctaText}>Enregistrer le motif</Text></Press>
    </View>
  );

  return (
    <OptionsSheet visible onClose={close} title={human(date)}>
      {form ?? (complete ? undefined : head)}
      {form ? undefined : complete ? (
        <OptionTab label="Ce jour">{head}{tipsBlock}{actions}</OptionTab>
      ) : (<>{tipsBlock}{actions}</>)}
      {form || !complete ? undefined : <OptionTab label="Justification">{reasonBlock}</OptionTab>}
    </OptionsSheet>
  );
}

const st = StyleSheet.create({
  status: { fontSize: 15, fontWeight: '800', lineHeight: 20 },
  big: { color: p.text, fontSize: 24, fontWeight: '800' },
  bigSub: { color: p.textMuted, fontSize: 13, fontWeight: '700' },
  sub: { color: p.textMuted, fontSize: 12.5, fontWeight: '600', lineHeight: 17 },
  k: { color: p.textMuted, fontSize: 10, fontWeight: '800', letterSpacing: 0.7 },
  t: { color: p.text, fontSize: 13.5, fontWeight: '600', lineHeight: 19 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { flexBasis: '48%', flexGrow: 1, backgroundColor: p.surface, borderColor: p.border, borderRadius: 14, borderWidth: 1, gap: 3, minHeight: 74, justifyContent: 'center', padding: 11 },
  tileOn: { backgroundColor: p.primaryContainer, borderColor: p.primary, borderWidth: 1.5 },
  tileText: { color: p.text, fontSize: 13.5, fontWeight: '800', lineHeight: 17 },
  tileHint: { color: p.textMuted, fontSize: 11, fontWeight: '600' },
  stepper: { alignItems: 'center', backgroundColor: p.surface, borderColor: p.border, borderRadius: 13, borderWidth: 1.5, flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 6 },
  stepBtn: { color: p.primary, fontSize: 28, fontWeight: '800', paddingHorizontal: 10 },
  stepVal: { color: p.text, fontSize: 18, fontWeight: '800' },
  chip: { alignItems: 'center', backgroundColor: p.surface, borderColor: p.border, borderRadius: 12, borderWidth: 1, flex: 1, paddingVertical: 10 },
  chipOn: { backgroundColor: p.primaryContainer, borderColor: p.primary, borderWidth: 1.5 },
  chipText: { color: p.text, fontSize: 12.5, fontWeight: '700' },
  pill: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 999, borderWidth: 1, paddingHorizontal: 13, paddingVertical: 8 },
  input: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 12, borderWidth: 1, color: p.text, fontSize: 14, minHeight: 44, paddingHorizontal: 12 },
  cta: { alignItems: 'center', backgroundColor: p.primary, borderRadius: 999, paddingVertical: 13 },
  ctaText: { color: p.primaryText, fontSize: 15, fontWeight: '800' },
  ghost: { alignItems: 'center', paddingVertical: 8 },
  ghostText: { color: p.textMuted, fontSize: 13, fontWeight: '700' },
});
