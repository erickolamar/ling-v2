import { useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { FocusButton } from '@/components/FocusLayout';
import { activePalette as p } from '@/utils/activePalette';
import { createId } from '@/utils/date';
import { programActivityPerformance, programPhases, type ProgramActivityResult } from '@/utils/programActivities';
import type { ProgramActivity, ProgramSessionV2 } from '@/utils/reformV2';
import type { Task } from '@/utils/types';

const number = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
const qty = (value: number) => number.format(value);

export function ProgramActivityPanel({ session, computed, tasks, editable, editConfig, canConfigure, onConfigure, onValue,
  onOpenTask, onEditConfig }: {
  session: ProgramSessionV2; computed: ProgramActivityResult[]; tasks: readonly Task[]; editable: boolean;
  canConfigure: boolean; editConfig: boolean;
  onConfigure: (items: ProgramActivity[], mode: 'close' | 'review') => Promise<void>;
  onValue: (id: string, value: number) => Promise<void>;
  onOpenTask: (id: string) => void; onEditConfig: (open: boolean) => void;
}) {
  const [phase, setPhase] = useState<ProgramActivity['phase']>(session.actualEndAt ? 'between' : session.actualStartAt ? 'during' : 'before');
  const [itemTitle, setItemTitle] = useState('');
  const [target, setTarget] = useState('1');
  const [unit, setUnit] = useState('');
  const [required, setRequired] = useState(false);
  const [kind, setKind] = useState<'manual' | 'linked' | NonNullable<ProgramActivity['fusion']>>('manual');
  const [search, setSearch] = useState('');
  const [linked, setLinked] = useState<string>();
  const [editValue, setEditValue] = useState<string>();
  const [value, setValue] = useState('');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const [showScore, setShowScore] = useState(false);
  const links = useMemo(() => tasks.filter((task) => task.trackingType !== 'combination' && task.id !== session.programTaskId &&
    !task.archived && task.title.toLocaleLowerCase('fr').includes(search.toLocaleLowerCase('fr'))).slice(0, 6), [tasks, search, session.programTaskId]);
  const phaseRows = computed.filter((item) => item.phase === phase);
  const actual = programActivityPerformance(phaseRows);
  const phaseWritable = phase === 'before' ? !session.actualStartAt : phase === 'during' ? !!session.actualStartAt && !session.actualEndAt :
    (session.status === 'done' || session.status === 'reported');
  const lockedTemplate = !!session.actualStartAt && phase !== 'between';

  async function write(commit: () => Promise<void>) {
    if (saving) return false;
    setSaving(true);
    setMessage('');
    try { await commit(); return true; }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Enregistrement impossible.'); return false; }
    finally { setSaving(false); }
  }

  async function add() {
    const expected = Number(target.replace(',', '.'));
    if (!itemTitle.trim() || !Number.isFinite(expected) || expected <= 0 || (kind === 'linked' && !linked)) {
      setMessage('Indiquez le nom, une cible positive et la Ling associée si nécessaire.');
      return;
    }
    const item: ProgramActivity = {
      id: createId('activity'),
      title: itemTitle.trim(), phase, target: kind === 'attendance' ? 1 : expected,
      unit: unit.trim() || (kind === 'duration' || kind === 'interval' ? 'min' : ''),
      required,
      ...(kind === 'linked' && linked ? { taskId: linked } : {}),
      ...(kind !== 'linked' && kind !== 'manual' ? { fusion: kind } : {}),
    };
    if (await write(() => onConfigure([...(session.activityItems ?? []), item], session.validationMode ?? 'close'))) setItemTitle('');
  }

  return <View style={styles.section}>
    <View style={styles.inline}>{programPhases.map((entry) => <FocusButton key={entry.id} label={entry.label}
      primary={entry.id === phase} onPress={() => { setPhase(entry.id); setKind('manual'); setEditValue(undefined); }} />)}</View>
    <View style={styles.card}>
      <Text style={styles.title}>{programPhases.find((entry) => entry.id === phase)?.label}</Text>
      <Text style={styles.muted}>{phaseRows.length ? phaseRows.filter((item) => item.complete).length + ' / ' + phaseRows.length + ' activités terminées' : 'Aucune activité définie.'}</Text>
      {phase === 'between' && actual != null ? <FocusButton label={showScore ? 'Masquer le rapport d’inter-séance' : 'Voir le rapport d’inter-séance'}
        onPress={() => setShowScore((visible) => !visible)} /> : null}
      {phase === 'between' && showScore && actual != null ? <Text style={styles.text}>
        {qty(actual)} % des cibles atteintes en moyenne · {phaseRows.filter((item) => !item.complete).length} activité(s) restante(s).
      </Text> : null}
    </View>
    {phaseRows.map((item) => <View key={item.id} style={styles.card}>
      <Text style={styles.title}>{item.title}</Text>
      <Text style={styles.muted}>{qty(item.value)} / {qty(item.target)} {item.unit}
        {item.required ? ' · Obligatoire' : ''}{item.fusion ? ' · Mesurée par la séance' : ''}</Text>
      {item.taskId ? <FocusButton label="Ouvrir la Ling liée" onPress={() => onOpenTask(item.taskId!)} /> : null}
      {editable && phaseWritable && !item.taskId && !item.fusion ? item.target === 1 ? <FocusButton primary={item.complete}
        label={item.complete ? 'Fait' : 'Marquer fait'} disabled={saving} onPress={() => void write(() => onValue(item.id, item.complete ? 0 : 1))} /> :
        <FocusButton label="Indiquer le réalisé" onPress={() => { setValue(String(item.value)); setEditValue(item.id); }} /> : null}
      {editValue === item.id ? <View style={styles.inline}>
        <TextInput accessibilityLabel={'Valeur de ' + item.title} keyboardType="decimal-pad" value={value} onChangeText={setValue} style={styles.input} />
        <FocusButton label="Enregistrer la valeur" disabled={saving || value.trim() === ''} onPress={async () => {
          const realized = Number(value.replace(',', '.'));
          if (!Number.isFinite(realized) || realized < 0) { setMessage('Indiquez une valeur positive ou zéro.'); return; }
          if (await write(() => onValue(item.id, realized))) setEditValue(undefined);
        }} />
      </View> : null}
      {editConfig && !lockedTemplate ? <FocusButton label="Retirer cette activité" disabled={saving}
        onPress={() => void write(() => onConfigure((session.activityItems ?? []).filter((entry) => entry.id !== item.id), session.validationMode ?? 'close'))} /> : null}
    </View>)}
    {canConfigure ? <FocusButton label={editConfig ? 'Fermer les réglages' : 'Configurer les activités'} onPress={() => onEditConfig(!editConfig)} /> : null}
    {editConfig && canConfigure ? <View style={styles.card}>
      {!session.actualStartAt ? <FocusButton
        label={session.validationMode === 'review' ? 'Validation par le responsable' : 'Validation à la clôture'}
        primary={session.validationMode === 'review'} disabled={saving} onPress={() => void write(() => onConfigure(session.activityItems ?? [],
          session.validationMode === 'review' ? 'close' : 'review'))} /> : null}
      {lockedTemplate ? <Text style={styles.muted}>Les activités de cette phase figurent dans le déroulement de la séance.</Text> : <>
        <TextInput accessibilityLabel="Intitulé de l’activité" placeholder="Intitulé de l’activité" placeholderTextColor={p.textMuted}
          value={itemTitle} onChangeText={setItemTitle} style={styles.input} />
        <View style={styles.inline}>
          <TextInput accessibilityLabel="Cible de l’activité" placeholder="Cible" keyboardType="decimal-pad"
            value={target} onChangeText={setTarget} style={styles.input} />
          <TextInput accessibilityLabel="Unité de l’activité" placeholder="Unité" value={unit} onChangeText={setUnit} style={styles.input} />
        </View>
        <View style={styles.inline}>
          <FocusButton label="Saisie ici" primary={kind === 'manual'} onPress={() => setKind('manual')} />
          <FocusButton label="Lier une Ling" primary={kind === 'linked'} onPress={() => setKind('linked')} />
          {phase === 'during' ? <>
            <FocusButton label="Présence" primary={kind === 'attendance'} onPress={() => { setKind('attendance'); setRequired(false); setTarget('1'); }} />
            <FocusButton label="Durée" primary={kind === 'duration'} onPress={() => { setKind('duration'); setRequired(false); setTarget(String(session.durationMinutes)); }} />
            <FocusButton label="Début et fin" primary={kind === 'interval'} onPress={() => { setKind('interval'); setRequired(false); setTarget(String(session.durationMinutes)); }} />
          </> : null}
          {phase !== 'between' && (kind === 'linked' || kind === 'manual') ?
            <FocusButton label="Obligatoire" primary={required} onPress={() => setRequired(!required)} /> : null}
        </View>
        {kind === 'linked' ? <>
          <TextInput accessibilityLabel="Chercher une Ling à lier" placeholder="Chercher une Ling" value={search} onChangeText={setSearch} style={styles.input} />
          <View style={styles.inline}>{links.map((task) => <FocusButton key={task.id} label={task.title} primary={linked === task.id}
            onPress={() => { setLinked(task.id); if (!itemTitle) setItemTitle(task.title); }} />)}</View>
        </> : null}
        <FocusButton primary label="Ajouter l’activité" disabled={saving || !itemTitle.trim()} onPress={() => void add()} />
      </>}
    </View> : null}
    {message ? <Text accessibilityRole="alert" style={styles.error}>{message}</Text> : null}
  </View>;
}

const styles = StyleSheet.create({
  section: { gap: 9 },
  inline: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  card: { backgroundColor: p.surface, borderColor: p.border, borderWidth: 1, borderRadius: 12, gap: 7, padding: 10 },
  title: { color: p.text, fontWeight: '800', fontSize: 16 },
  muted: { color: p.textSecondary, fontSize: 14 },
  text: { color: p.text, fontSize: 15 },
  input: { color: p.text, backgroundColor: p.background, borderRadius: 9, padding: 9, minHeight: 44, minWidth: 84, flexGrow: 1 },
  error: { color: p.danger, fontSize: 14 },
});
