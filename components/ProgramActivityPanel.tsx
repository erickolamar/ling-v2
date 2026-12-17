import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
import { ModalSheet } from '@/components/kit/ModalSheet';
import { PeriodTabs } from '@/components/kit/PeriodTabs';
import { Press } from '@/components/kit/Press';
import { activePalette as p } from '@/utils/activePalette';
import { InterReportView } from '@/components/program-ui/ProgramReports';
import { createId } from '@/utils/date';
import { interReport } from '@/utils/programReports';
import { programActivityPerformance, programPhases, type ProgramActivityResult } from '@/utils/programActivities';
import type { ProgramActivity, ProgramSessionV2 } from '@/utils/reformV2';
import type { Task } from '@/utils/types';

import { cardLook } from '@/components/kit/elevation';
const number = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
const qty = (value: number) => number.format(value);
const phaseTabs = programPhases.map((entry) => ({ id: entry.id, label: entry.label.replace(' la séance', '') }));
const phaseGroup = { before: 'PRÉPARATION', during: 'À RÉALISER', between: 'ENGAGEMENTS ENTRE LES SÉANCES' } as const;

type Kind = 'check' | 'quantity' | 'linked' | 'attendance' | 'duration' | 'interval';
const kinds: { id: Kind; label: string; hint: string; duringOnly?: boolean }[] = [
  { id: 'check', label: 'À cocher', hint: 'Fait / pas fait' },
  { id: 'quantity', label: 'Quantité', hint: 'Cible + unité' },
  { id: 'linked', label: 'Lier une Ling', hint: 'Valeur reprise' },
  { id: 'attendance', label: 'Présence', hint: 'Mesurée par la séance', duringOnly: true },
  { id: 'duration', label: 'Durée', hint: 'Mesurée par la séance', duringOnly: true },
  { id: 'interval', label: 'Début et fin', hint: 'Mesurée par la séance', duringOnly: true },
];
const subtitle = (item: ProgramActivityResult, writable: boolean) => item.fusion ? item.fusion === 'attendance' ? 'Confirmée au lancement' : item.fusion === 'duration' ? 'Chronomètre de la séance' : 'Début et fin de la séance'
  : item.taskId ? 'Ling liée' : writable && (item.target > 1 || item.unit) ? 'Touchez pour indiquer le réalisé' : '';

export function ProgramActivityPanel({ session, computed, tasks, nextSession, editable, editConfig, canConfigure, onConfigure, onValue,
  onOpenTask, onEditConfig }: {
  session: ProgramSessionV2; computed: ProgramActivityResult[]; tasks: readonly Task[]; nextSession?: ProgramSessionV2; editable: boolean;
  canConfigure: boolean; editConfig: boolean;
  onConfigure: (items: ProgramActivity[], mode: 'close' | 'review') => Promise<void>;
  onValue: (id: string, value: number) => Promise<void>;
  onOpenTask: (id: string) => void; onEditConfig: (open: boolean) => void;
}) {
  const [phase, setPhase] = useState<ProgramActivity['phase']>(session.actualEndAt ? 'between' : session.actualStartAt ? 'during' : 'before');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const [showScore, setShowScore] = useState(false);
  const [entry, setEntry] = useState<ProgramActivityResult>();
  const [entryValue, setEntryValue] = useState('');
  const [adding, setAdding] = useState(false);
  const [itemTitle, setItemTitle] = useState('');
  const [kind, setKind] = useState<Kind>('check');
  const [target, setTarget] = useState('1');
  const [unit, setUnit] = useState('');
  const [required, setRequired] = useState(false);
  const [search, setSearch] = useState('');
  const [linked, setLinked] = useState<string>();
  const links = useMemo(() => tasks.filter((task) => task.trackingType !== 'combination' && task.id !== session.programTaskId &&
    !task.archived && task.title.toLocaleLowerCase('fr').includes(search.toLocaleLowerCase('fr'))).slice(0, 6), [tasks, search, session.programTaskId]);

  const phaseRows = computed.filter((item) => item.phase === phase);
  const doneCount = phaseRows.filter((item) => item.complete).length;
  const requiredRows = phaseRows.filter((item) => item.required);
  const actual = programActivityPerformance(phaseRows);
  const phaseWritable = phase === 'before' ? !session.actualStartAt : phase === 'during' ? !!session.actualStartAt && !session.actualEndAt :
    (session.status === 'done' || session.status === 'reported');
  const lockedTemplate = !!session.actualStartAt && phase !== 'between';
  const measured = phaseRows.filter((item) => item.fusion);
  const toDo = phaseRows.filter((item) => !item.fusion);
  const ratio = phaseRows.length ? doneCount / phaseRows.length : 0;
  const canAdd = canConfigure && !lockedTemplate;

  async function write(commit: () => Promise<void>) {
    if (saving) return false;
    setSaving(true);
    setMessage('');
    try { await commit(); return true; }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Enregistrement impossible.'); return false; }
    finally { setSaving(false); }
  }

  function pick(next: Kind) {
    setKind(next);
    if (next === 'check' || next === 'attendance') setTarget('1');
    if (next === 'duration' || next === 'interval') setTarget(String(session.durationMinutes));
    if (next === 'attendance' || next === 'duration' || next === 'interval') setRequired(false);
  }

  function openAdd() {
    setItemTitle(''); setKind('check'); setTarget('1'); setUnit(''); setRequired(false); setSearch(''); setLinked(undefined); setMessage('');
    setAdding(true);
  }

  async function add() {
    const expected = Number(target.replace(',', '.'));
    if (!itemTitle.trim() || !Number.isFinite(expected) || expected <= 0 || (kind === 'linked' && !linked)) {
      setMessage('Indiquez le nom, une cible positive et la Ling associée si nécessaire.');
      return;
    }
    const item: ProgramActivity = {
      id: createId('activity'),
      title: itemTitle.trim(), phase, target: kind === 'attendance' ? 1 : kind === 'check' ? 1 : expected,
      unit: unit.trim() || (kind === 'duration' || kind === 'interval' ? 'min' : ''),
      required,
      ...(kind === 'linked' && linked ? { taskId: linked } : {}),
      ...(kind === 'attendance' || kind === 'duration' || kind === 'interval' ? { fusion: kind } : {}),
    };
    if (await write(() => onConfigure([...(session.activityItems ?? []), item], session.validationMode ?? 'close'))) setAdding(false);
  }

  function press(item: ProgramActivityResult) {
    if (item.fusion) return;
    if (item.taskId) { setEntry(item); return; }
    if (!editable || !phaseWritable) return;
    if (item.target === 1 && !item.unit) { void write(() => onValue(item.id, item.complete ? 0 : 1)); return; }
    setEntryValue(String(item.value || ''));
    setEntry(item);
  }

  const bump = (delta: number) => setEntryValue((current) => String(Math.max(0, (Number(current.replace(',', '.')) || 0) + delta)));
  const isDuration = !!entry && !entry.taskId && /^(min|minutes?|h|heures?)$/i.test(entry.unit.trim());
  const entryNumber = Number(entryValue.replace(',', '.'));

  function renderRow(item: ProgramActivityResult) {
    const check = !item.fusion && !item.taskId && item.target === 1 && !item.unit;
    const pct = item.target > 0 ? Math.min(1, item.value / item.target) : 0;
    const sub = subtitle(item, editable && phaseWritable);
    return <View key={item.id}>
      <Press accessibilityRole="button" accessibilityLabel={item.title} disabled={saving} onPress={() => press(item)} style={styles.item}>
        <View style={[styles.ck, item.fusion ? styles.ckAuto : item.complete ? styles.ckOn : undefined]}>
          {item.fusion ? <Ionicons color={p.primary} name="flash" size={12} /> : item.complete ? <Ionicons color="#fff" name="checkmark" size={14} /> : null}
        </View>
        <View style={styles.itemText}>
          <View style={styles.titleRow}>
            <Text numberOfLines={2} style={styles.itemTitle}>{item.title}</Text>
            {item.required ? <Text style={styles.tag}>Obligatoire</Text> : null}
          </View>
          {sub && !(check && item.complete) ? <Text style={styles.sub}>{sub}</Text> : null}
          {!check && item.target > 1 ? <View style={styles.mini}><View style={[styles.miniFill, { width: `${pct * 100}%` }]} /></View> : null}
        </View>
        {!check ? <View style={styles.valueCol}>
          <Text style={styles.value}>{qty(item.value)}</Text>
          <Text style={styles.valueSub}>/ {qty(item.target)} {item.unit}</Text>
        </View> : null}
        {item.taskId ? <Ionicons color={p.textMuted} name="chevron-forward" size={16} /> : null}
      </Press>
      {editConfig && !lockedTemplate ? <Press accessibilityRole="button" disabled={saving} style={styles.removeRow}
        onPress={() => void write(() => onConfigure((session.activityItems ?? []).filter((row) => row.id !== item.id), session.validationMode ?? 'close'))}>
        <Text style={styles.removeText}>Retirer cette activité</Text>
      </Press> : null}
    </View>;
  }

  const group = (label: string, rows: ProgramActivityResult[]) => rows.length ? <View key={label} style={styles.groupBox}>
    <Text style={styles.group}>{label}</Text>
    <View style={styles.card}>{rows.map((row, index) => <View key={row.id} style={index ? styles.sep : undefined}>{renderRow(row)}</View>)}</View>
  </View> : null;

  return <View style={styles.section}>
    <PeriodTabs items={phaseTabs} value={phase} label="Moment de la séance" onChange={(id) => { setPhase(id); setShowScore(false); }} />
    {phaseRows.length ? <>
      <View style={styles.summary}>
        <Text style={styles.sumLeft}><Text style={styles.sumStrong}>{doneCount} / {phaseRows.length}</Text> activités</Text>
        {requiredRows.length ? <Text style={styles.sumRight}>Obligatoires : {requiredRows.filter((item) => item.complete).length}/{requiredRows.length}</Text>
          : phase === 'between' && actual != null ? <Text style={styles.sumRight}>{qty(actual)} % des cibles</Text> : null}
      </View>
      <View style={styles.bar}><View style={[styles.barFill, { width: `${ratio * 100}%` }]} /></View>
    </> : <Text style={styles.empty}>Aucune activité pour ce moment.</Text>}
    {phase === 'during' ? <>{group('MESURÉES PAR LA SÉANCE', measured)}{group('À RÉALISER', toDo)}</> : group(phaseGroup[phase], phaseRows)}
    {phase === 'between' && actual != null ? <Press accessibilityRole="button" onPress={() => setShowScore(true)}>
      <Text style={styles.link}>Voir le rapport d’inter-séance ›</Text>
    </Press> : null}
    <ModalSheet visible={showScore} onClose={() => setShowScore(false)}>
      <View style={styles.sheet}>
        <InterReportView report={interReport(session, nextSession, computed)} />
        <Press accessibilityRole="button" onPress={() => setShowScore(false)} style={styles.btn}><Text style={styles.btnText}>Fermer</Text></Press>
      </View>
    </ModalSheet>
    <View style={styles.actions}>
      {canAdd ? <Press accessibilityRole="button" onPress={openAdd}><Text style={styles.link}>+ Ajouter une activité</Text></Press> : null}
      {canConfigure && phaseRows.length && !lockedTemplate ? <Press accessibilityRole="button" onPress={() => onEditConfig(!editConfig)}>
        <Text style={styles.linkMuted}>{editConfig ? 'Terminer' : 'Modifier la liste'}</Text></Press> : null}
    </View>
    {editConfig && canConfigure && !session.actualStartAt ? <Press accessibilityRole="button" disabled={saving}
      onPress={() => void write(() => onConfigure(session.activityItems ?? [], session.validationMode === 'review' ? 'close' : 'review'))}>
      <Text style={styles.linkMuted}>{session.validationMode === 'review' ? 'Validation par le responsable · Passer à la clôture' : 'Validation à la clôture · Passer au responsable'}</Text>
    </Press> : null}
    {lockedTemplate && canConfigure ? <Text style={styles.note}>Les activités de ce moment figurent dans le déroulement de la séance.</Text> : null}
    {message && !adding && !entry ? <Text accessibilityRole="alert" style={styles.error}>{message}</Text> : null}

    <ModalSheet visible={!!entry} onClose={() => setEntry(undefined)}>
      {entry ? <View style={styles.sheet}>
        <Text accessibilityRole="header" style={styles.sheetTitle}>{entry.title}</Text>
        {entry.taskId ? <>
          <Text style={styles.sheetSub}>Ling liée · {qty(entry.value)} / {qty(entry.target)} {entry.unit}</Text>
          <View style={styles.bar}><View style={[styles.barFill, { width: `${Math.min(1, entry.value / Math.max(1, entry.target)) * 100}%` }]} /></View>
          <View style={styles.pair}>
            <Press accessibilityRole="button" style={[styles.btn, styles.btnGhost]} onPress={() => setEntry(undefined)}><Text style={styles.btnGhostText}>Fermer</Text></Press>
            <Press accessibilityRole="button" style={styles.btn} onPress={() => { const id = entry.taskId!; setEntry(undefined); onOpenTask(id); }}>
              <Text style={styles.btnText}>Ouvrir la Ling</Text></Press>
          </View>
        </> : <>
          <Text style={styles.sheetSub}>{session.title} · {programPhases.find((row) => row.id === entry.phase)?.label}{entry.target ? ` · cible ${qty(entry.target)} ${entry.unit}` : ''}</Text>
          <Text style={styles.big}>{Number.isFinite(entryNumber) ? qty(entryNumber) : '0'}<Text style={styles.bigSub}> / {qty(entry.target)} {entry.unit}</Text></Text>
          {isDuration ? <View style={styles.chips}>{[15, 30, 45, 60].map((step) => <Press key={step} accessibilityRole="button" style={styles.chip} onPress={() => bump(step)}>
            <Text style={styles.chipText}>+{step}</Text></Press>)}</View> : <View style={styles.stepper}>
            <Press accessibilityRole="button" accessibilityLabel="Moins un" style={styles.stepBtn} onPress={() => bump(-1)}><Text style={styles.stepText}>−</Text></Press>
            <Press accessibilityRole="button" accessibilityLabel="Plus un" style={styles.stepBtn} onPress={() => bump(1)}><Text style={styles.stepText}>+</Text></Press>
          </View>}
          <TextInput accessibilityLabel={'Valeur de ' + entry.title} keyboardType="decimal-pad" placeholder="Saisir une valeur" placeholderTextColor={p.textMuted}
            value={entryValue} onChangeText={setEntryValue} style={[styles.input, { textAlign: 'center' }]} />
          {message ? <Text accessibilityRole="alert" style={styles.error}>{message}</Text> : null}
          <View style={styles.pair}>
            <Press accessibilityRole="button" style={[styles.btn, styles.btnGhost]} onPress={() => setEntry(undefined)}><Text style={styles.btnGhostText}>Annuler</Text></Press>
            <Press accessibilityRole="button" disabled={saving || entryValue.trim() === ''} style={styles.btn} onPress={async () => {
              if (!Number.isFinite(entryNumber) || entryNumber < 0) { setMessage('Indiquez une valeur positive ou zéro.'); return; }
              if (await write(() => onValue(entry.id, entryNumber))) setEntry(undefined);
            }}><Text style={styles.btnText}>Enregistrer</Text></Press>
          </View>
        </>}
      </View> : null}
    </ModalSheet>

    <ModalSheet visible={adding} onClose={() => setAdding(false)}>
      <View style={styles.sheet}>
        <Text accessibilityRole="header" style={styles.sheetTitle}>Ajouter une activité</Text>
        <TextInput accessibilityLabel="Intitulé de l’activité" placeholder="Intitulé de l’activité" placeholderTextColor={p.textMuted}
          value={itemTitle} onChangeText={setItemTitle} style={styles.input} />
        <Text style={styles.lab}>MOMENT</Text>
        <View style={styles.tiles3}>{programPhases.map((row) => <Press key={row.id} accessibilityRole="button" accessibilityState={{ selected: phase === row.id }}
          style={[styles.tile3, phase === row.id && styles.tileOn]} onPress={() => { setPhase(row.id); if (row.id !== 'during' && ['attendance', 'duration', 'interval'].includes(kind)) pick('check'); }}>
          <Text style={[styles.tileText, phase === row.id && styles.tileTextOn]}>{row.label.replace(' la séance', '')}</Text></Press>)}</View>
        <Text style={styles.lab}>TYPE</Text>
        <View style={styles.tiles2}>{kinds.filter((row) => !row.duringOnly || phase === 'during').map((row) => <Press key={row.id} accessibilityRole="button"
          accessibilityState={{ selected: kind === row.id }} style={[styles.tile2, kind === row.id && styles.tileOn]} onPress={() => pick(row.id)}>
          <Text style={[styles.tileText, kind === row.id && styles.tileTextOn]}>{row.label}</Text>
          <Text style={styles.tileHint}>{row.hint}</Text></Press>)}</View>
        {kind === 'quantity' || kind === 'linked' ? <View style={styles.pair}>
          <TextInput accessibilityLabel="Cible de l’activité" placeholder="Cible" keyboardType="decimal-pad" placeholderTextColor={p.textMuted}
            value={target} onChangeText={setTarget} style={[styles.input, styles.half]} />
          <TextInput accessibilityLabel="Unité de l’activité" placeholder="Unité" placeholderTextColor={p.textMuted}
            value={unit} onChangeText={setUnit} style={[styles.input, styles.half]} />
        </View> : null}
        {kind === 'linked' ? <>
          <TextInput accessibilityLabel="Chercher une Ling à lier" placeholder="Chercher une Ling" placeholderTextColor={p.textMuted}
            value={search} onChangeText={setSearch} style={styles.input} />
          <View style={styles.chips}>{links.map((task) => <Press key={task.id} accessibilityRole="button" accessibilityState={{ selected: linked === task.id }}
            style={[styles.chip, linked === task.id && styles.tileOn]} onPress={() => { setLinked(task.id); if (!itemTitle) setItemTitle(task.title); }}>
            <Text style={[styles.chipText, linked === task.id && styles.tileTextOn]}>{task.title}</Text></Press>)}</View>
        </> : null}
        {kind === 'check' || kind === 'quantity' || kind === 'linked' ? <View style={styles.toggle}>
          <Text style={styles.toggleText}>Obligatoire</Text>
          <Switch accessibilityLabel="Obligatoire" value={required} onValueChange={setRequired} trackColor={{ true: p.primary, false: p.border }} />
        </View> : null}
        {message ? <Text accessibilityRole="alert" style={styles.error}>{message}</Text> : null}
        <View style={styles.pair}>
          <Press accessibilityRole="button" style={[styles.btn, styles.btnGhost]} onPress={() => setAdding(false)}><Text style={styles.btnGhostText}>Annuler</Text></Press>
          <Press accessibilityRole="button" disabled={saving || !itemTitle.trim()} style={styles.btn} onPress={() => void add()}><Text style={styles.btnText}>Ajouter</Text></Press>
        </View>
      </View>
    </ModalSheet>
  </View>;
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  summary: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingHorizontal: 2 },
  sumLeft: { color: p.textSecondary, fontSize: 13 },
  sumStrong: { color: p.text, fontSize: 16, fontWeight: '800' },
  sumRight: { color: p.textSecondary, fontSize: 12.5 },
  bar: { backgroundColor: p.surfaceSecondary, borderRadius: 3, height: 5, overflow: 'hidden' },
  barFill: { backgroundColor: p.primary, borderRadius: 3, height: 5 },
  empty: { color: p.textSecondary, fontSize: 14, paddingVertical: 8 },
  groupBox: { gap: 6 },
  group: { color: p.primary, fontSize: 12, fontWeight: '800', letterSpacing: 0.9, paddingHorizontal: 2, paddingTop: 4 },
  card: { backgroundColor: p.surface, borderColor: p.border, borderWidth: 1, borderRadius: 14, overflow: 'hidden', ...cardLook(1) },
  sep: { borderTopColor: p.border, borderTopWidth: StyleSheet.hairlineWidth },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingHorizontal: 12, paddingVertical: 10 },
  ck: { alignItems: 'center', borderColor: p.border, borderRadius: 11, borderWidth: 1.5, height: 22, justifyContent: 'center', width: 22 },
  ckOn: { backgroundColor: p.success, borderColor: p.success },
  ckAuto: { backgroundColor: p.primaryContainer, borderColor: p.primary },
  itemText: { flex: 1, minWidth: 0, gap: 2 },
  titleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  itemTitle: { color: p.text, fontSize: 14.5, fontWeight: '700' },
  tag: { borderColor: p.primary, borderRadius: 6, borderWidth: 1, color: p.primary, fontSize: 12, fontWeight: '800', paddingHorizontal: 5, paddingVertical: 1 },
  sub: { color: p.textMuted, fontSize: 12 },
  mini: { backgroundColor: p.surfaceSecondary, borderRadius: 2, height: 4, marginTop: 3, overflow: 'hidden' },
  miniFill: { backgroundColor: p.primary, height: 4 },
  valueCol: { alignItems: 'flex-end' },
  value: { color: p.text, fontSize: 14, fontWeight: '800' },
  valueSub: { color: p.textMuted, fontSize: 12 },
  removeRow: { paddingBottom: 8, paddingHorizontal: 44 },
  removeText: { color: p.danger, fontSize: 12, fontWeight: '600' },
  actions: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 2, paddingVertical: 4 },
  link: { color: p.primary, fontSize: 13.5, fontWeight: '700', paddingVertical: 6 },
  linkMuted: { color: p.textMuted, fontSize: 12.5, fontWeight: '600', paddingVertical: 4 },
  note: { color: p.textSecondary, fontSize: 13, paddingHorizontal: 2 },
  error: { color: p.danger, fontSize: 13 },
  sheet: { gap: 9, paddingBottom: 4 },
  sheetTitle: { color: p.text, fontSize: 19, fontWeight: '800', textAlign: 'center' },
  sheetSub: { color: p.textSecondary, fontSize: 12.5, textAlign: 'center' },
  big: { color: p.text, fontSize: 42, fontWeight: '800', textAlign: 'center' },
  bigSub: { color: p.textMuted, fontSize: 15, fontWeight: '600' },
  stepper: { alignItems: 'center', flexDirection: 'row', gap: 18, justifyContent: 'center' },
  stepBtn: { alignItems: 'center', backgroundColor: p.surface, borderColor: p.border, borderRadius: 23, borderWidth: 1, height: 46, justifyContent: 'center', width: 46 },
  stepText: { color: p.text, fontSize: 22, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center' },
  chip: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 99, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 7 },
  chipText: { color: p.primary, fontSize: 12.5, fontWeight: '700' },
  input: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 12, borderWidth: 1, color: p.text, fontSize: 20, minHeight: 60, paddingHorizontal: 12, fontWeight: '700', },
  half: { flex: 1, fontSize: 20, fontWeight: '700', minHeight: 60, },
  pair: { flexDirection: 'row', gap: 8 },
  btn: { alignItems: 'center', backgroundColor: p.primary, borderRadius: 16, flex: 1, justifyContent: 'center', minHeight: 48 },
  btnText: { color: p.primaryText, fontSize: 14.5, fontWeight: '800' },
  btnGhost: { backgroundColor: p.surface, borderColor: p.border, borderWidth: 1 },
  btnGhostText: { color: p.text, fontSize: 14.5, fontWeight: '800' },
  lab: { color: p.textMuted, fontSize: 12, fontWeight: '800', letterSpacing: 0.8, paddingHorizontal: 2 },
  tiles3: { flexDirection: 'row', gap: 6 },
  tile3: { alignItems: 'center', backgroundColor: p.surface, borderColor: p.border, borderRadius: 12, borderWidth: 1, flex: 1, paddingVertical: 10 },
  tiles2: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  tile2: { alignItems: 'center', backgroundColor: p.surface, borderColor: p.border, borderRadius: 12, borderWidth: 1, flexBasis: '48%', flexGrow: 1, paddingVertical: 9 },
  tileOn: { backgroundColor: p.primaryContainer, borderColor: p.primary },
  tileText: { color: p.text, fontSize: 12.5, fontWeight: '700' },
  tileTextOn: { color: p.primary },
  tileHint: { color: p.textMuted, fontSize: 12 },
  toggle: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 2 },
  toggleText: { color: p.text, fontSize: 13.5, fontWeight: '600' },
});
