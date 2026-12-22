import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Card, ClosureHero, Lines, Tiles, Widgets } from '@/components/closure/ClosureParts';
import { ClosureSheets, type ClosureSheet } from '@/components/closure/ClosureSheets';
import { useClosure } from '@/components/closure/useClosure';
import { useDaySettings } from '@/components/day/useDaySettings';
import { LingClosureSheet } from '@/components/LingClosureSheet';
import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
import { Press } from '@/components/kit/Press';
import { ScreenBar } from '@/components/kit/ScreenBar';
import { TONES } from '@/components/standard/ValueBox';
import { subscribeTaskChangeLog, type TaskChange } from '@/services/taskChangeLogService';
import { subscribeExecutionsForTask, subscribeTaskById, updateTaskFields } from '@/services/tasksService';
import { activePalette as p } from '@/utils/activePalette';
import { FOLLOW_LEVELS, followLevelOf } from '@/utils/followLevel';
import { dashboardRoute } from '@/utils/lingActions';
import { shortDate, spanLabel } from '@/utils/lingClosure';
import { isLingClosed } from '@/utils/lingOutcome';
import { trackingLevelOf, useTrackingLevel } from '@/utils/trackingLevel';
import { getTrackingTypeLabel, type Execution, type Task } from '@/utils/types';

const CHANGE_LABELS: Record<string, string> = { title: 'Titre', description: 'Description', trackingType: 'Type', startDate: 'Date de début', startTime: 'Heure de début', endDate: 'Date de fin', executionTime: 'Heure', targetValue: 'Objectif', reporting: 'Rythme et rapports', sharedWithEmails: 'Partage' };

/** Rapport de clôture : Simple dit l'essentiel, Détaillé explique, Complet montre tout. */
export function ClosureReport({ task, rows, onBack }: { task: Task; rows: Execution[]; onBack: () => void }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const settings = useDaySettings();
  const { level: global } = useTrackingLevel();
  const level = trackingLevelOf(task, global);
  const simple = level === 'simple';
  const full = level === 'complet';
  const closure = useClosure(task, rows);
  const closed = isLingClosed(task);
  const [sheet, setSheet] = useState<ClosureSheet>(null);
  const [closing, setClosing] = useState(false);
  const [note, setNote] = useState(task.closingNote ?? '');
  const [noteState, setNoteState] = useState('');
  const [allLates, setAllLates] = useState(false);
  const [allNotes, setAllNotes] = useState(false);
  const [changes, setChanges] = useState<TaskChange[]>([]);
  const [before, setBefore] = useState<{ task: Task | null; rows: Execution[] }>({ task: null, rows: [] });
  useEffect(() => { setNote(task.closingNote ?? ''); }, [task.closingNote]);
  useEffect(() => (full ? subscribeTaskChangeLog(task.id, setChanges, () => undefined) : undefined), [full, task.id]);
  useEffect(() => {
    const id = task.relaunchedFromId;
    if (!full || !id) return undefined;
    const a = subscribeTaskById(id, (found) => setBefore((old) => ({ ...old, task: found ?? null })), () => undefined);
    const b = subscribeExecutionsForTask(id, (list) => setBefore((old) => ({ ...old, rows: list })), () => undefined);
    return () => { a(); b(); };
  }, [full, task.relaunchedFromId]);
  const previous = useClosure(before.task?.trackingType === task.trackingType ? before.task : null, before.rows);
  const shownChanges = useMemo(() => changes.filter((change) => change.field !== 'reporting' && change.after.length < 60).slice(0, 6), [changes]);
  if (!closure) return null;

  const go = (page?: 'history' | 'calendar' | 'reports') => router.push({ pathname: '/LingDashboardScreen', params: { taskId: task.id, page: page ?? 'dashboard' } } as never);
  const saveNote = async () => {
    const text = note.trim();
    if (text === (task.closingNote ?? '')) return;
    setNoteState('Enregistrement…');
    try { await updateTaskFields(task.id, { closingNote: text }); setNoteState('Enregistré'); } catch (e) { setNoteState(e instanceof Error ? e.message : 'Pas enregistré. Réessaie.'); }
  };
  const lates = allLates ? closure.lates : closure.lates.slice(-3).reverse();
  const notes = allNotes ? closure.notes : closure.notes.slice(-3).reverse();

  return (
    <View style={[st.root, { paddingTop: Math.max(insets.top, 8) }]}>
      <View style={{ paddingHorizontal: 14 }}><ScreenBar title={closed ? 'Rapport de clôture' : 'Bilan provisoire'} subtitle={`${task.title} · ${getTrackingTypeLabel(task.trackingType)}`} onBack={onBack} /></View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[st.content, { paddingBottom: insets.bottom + 112 }]} showsVerticalScrollIndicator={false}>
        <ClosureHero closure={closure} closed={closed} />

        {!simple ? (
          <Card>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={st.half}><Text style={st.muted}>Tu avais promis</Text><Text style={st.promise}>{closure.promised}</Text></View>
              <View style={[st.half, closure.kind && { backgroundColor: TONES[closure.kind === 'success' ? 'ok' : closure.kind === 'average' ? 'warn' : 'bad'].bg }]}><Text style={st.muted}>Tu as fait</Text><Text style={st.promise}>{closure.done}</Text></View>
            </View>
            {closure.gapText ? <Text style={st.text}>{closure.gapText}</Text> : null}
          </Card>
        ) : null}

        <Widgets items={simple ? closure.widgets.slice(0, 2) : closure.widgets} />

        {!simple && closure.weeks.length > 1 ? (full ? (
          <Lines title="Semaine par semaine" lines={closure.weeks.map((week) => ({ label: spanLabel(week.from, week.to), value: week.value, tone: week.tone }))} />
        ) : (
          <Card title="Ton parcours, semaine par semaine">
            <View style={st.weeks}>
              {closure.weeks.slice(-26).map((week) => (
                <View key={week.from} accessible accessibilityLabel={`Semaine du ${shortDate(week.from)} : ${week.value}`} style={[st.week, { backgroundColor: TONES[week.tone].bg, borderColor: TONES[week.tone].fg }]}>
                  <Ionicons name={week.tone === 'ok' ? 'checkmark' : week.tone === 'warn' ? 'contrast' : week.tone === 'bad' ? 'close' : 'remove'} size={17} color={TONES[week.tone].fg} />
                </View>
              ))}
            </View>
            {closure.weeksText ? <Text style={st.mutedText}>{closure.weeksText}</Text> : null}
          </Card>
        )) : null}

        {!simple && closure.detail ? <Lines title={closure.detail.title} lines={closure.detail.lines} /> : null}

        {full && closure.lates.length ? (
          <>
            <Lines title={closure.lates.length > 1 ? `Les ${closure.lates.length} retards` : 'Le retard'} lines={lates} />
            {closure.lates.length > 3 && !allLates ? <Press accessibilityRole="button" onPress={() => setAllLates(true)} style={st.more}><Text style={st.moreT}>Voir tous les retards</Text></Press> : null}
          </>
        ) : null}

        {!simple && (closure.good || closure.bad) ? (
          <Card>
            {closure.good ? <View style={[st.side, { borderLeftColor: p.success }]}><Text style={st.sideT}>Ce qui a marché</Text><Text style={st.mutedText}>{closure.good}</Text></View> : null}
            {closure.bad ? <View style={[st.side, { borderLeftColor: p.warning }]}><Text style={st.sideT}>Ce qui a bloqué</Text><Text style={st.mutedText}>{closure.bad}</Text></View> : null}
          </Card>
        ) : null}

        {full ? <Lines title="Suivi et rapports" lines={[
          { label: 'Rapports d’exécution enregistrés', value: String(closure.saved), tone: 'plain' }, { label: 'Rapports de suivi envoyés', value: String(closure.sent), tone: 'plain' },
          { label: 'Niveau de suivi', value: FOLLOW_LEVELS.find((item) => item.id === followLevelOf(task, settings.defaultFollowLevel))?.label ?? '', tone: 'plain' },
          { label: 'Pauses', value: closure.pauses ? String(closure.pauses) : 'Aucune', tone: 'plain' }]} /> : null}
        {full && shownChanges.length ? <Lines title="Ce qui a changé en route" lines={shownChanges.map((change) => ({ label: `${change.changedAt ? `${shortDate(change.changedAt.slice(0, 10))} : ` : ''}${CHANGE_LABELS[change.field] ?? change.field}`, value: `${change.before || '—'} → ${change.after || '—'}`, tone: 'plain' }))} /> : null}
        {full && previous ? <Lines title="Par rapport à la fois d’avant" lines={[{ label: 'Résultat', value: `${previous.value} → ${closure.value}`, tone: (closure.percent ?? 0) >= (previous.percent ?? 0) ? 'ok' : 'warn' }, ...closure.widgets.flatMap((widget) => { const old = previous.widgets.find((item) => item.label === widget.label); return old && old.value !== widget.value ? [{ label: widget.label, value: `${old.value} → ${widget.value}`, tone: 'plain' as const }] : []; })]} /> : null}

        {full && (closure.notes.length || closure.photos) ? (
          <Card title="Tes observations">
            {notes.map((entry, index) => <Text key={`${entry.date}${index}`} style={st.text}>{shortDate(entry.date)} : « {entry.text} »</Text>)}
            {closure.notes.length > 3 && !allNotes ? <Press accessibilityRole="button" onPress={() => setAllNotes(true)} style={st.more}><Text style={st.moreT}>Voir les {closure.notes.length} observations</Text></Press> : null}
            {closure.photos ? <Text style={st.mutedText}>{closure.photos} photo{closure.photos > 1 ? 's' : ''} dans l’historique.</Text> : null}
          </Card>
        ) : null}

        {!simple && closed ? (
          <Card title="Ton mot de la fin">
            <TextInput value={note} onChangeText={(value) => { setNote(value); setNoteState(''); }} onBlur={() => void saveNote()} multiline placeholder="Ce que tu retiens, si tu veux le noter" placeholderTextColor={p.textMuted} accessibilityLabel="Ton mot de la fin" style={st.input} />
            {note.trim() !== (task.closingNote ?? '') && !noteState ? <Press accessibilityRole="button" onPress={() => void saveNote()} style={st.more}><Text style={st.moreT}>Enregistrer mon mot</Text></Press> : noteState ? <Text style={st.mutedText}>{noteState}</Text> : null}
          </Card>
        ) : null}

        {closed ? (
          <Card title="Et maintenant ?">
            {closure.idea ? <Text style={st.text}>{closure.idea}</Text> : null}
            <Tiles items={[{ icon: 'calendar-outline', label: 'Prolonger', onPress: () => setSheet('extend') }, { icon: 'archive-outline', label: task.archived ? 'Sortir des archives' : 'Archiver', onPress: () => setSheet('archive') }]} />
          </Card>
        ) : null}
        <Card title="Revoir">
          <Tiles items={[{ icon: 'grid-outline', label: 'Tableau de bord', onPress: () => go() }, { icon: 'time-outline', label: 'Historique', onPress: () => go('history') }, { icon: 'calendar-outline', label: 'Calendrier', onPress: () => go('calendar') }, { icon: 'document-text-outline', label: 'Rapports', onPress: () => go('reports') }]} />
        </Card>
      </ScrollView>
      <View style={[st.bar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        {closed ? <>
          <Press accessibilityRole="button" onPress={() => setSheet('share')} style={[st.btn, st.btnAlt]}><Text style={[st.btnT, { color: p.text }]}>Partager</Text></Press>
          <Press accessibilityRole="button" onPress={() => setSheet('relaunch')} style={st.btn}><Text style={st.btnT}>Relancer</Text></Press>
        </> : <>
          <Press accessibilityRole="button" onPress={() => setClosing(true)} style={[st.btn, st.btnAlt]}><Text style={[st.btnT, { color: p.text }]}>Clôturer</Text></Press>
          <Press accessibilityRole="button" onPress={() => router.push(dashboardRoute(task) as never)} style={st.btn}><Text style={st.btnT}>Tableau de bord</Text></Press>
        </>}
      </View>
      <ClosureSheets task={task} closure={closure} sheet={sheet} onClose={() => setSheet(null)} />
      <LingClosureSheet task={task} visible={closing} onClose={() => setClosing(false)} />
    </View>
  );
}

const st = StyleSheet.create({
  root: { backgroundColor: p.background, flex: 1 },
  content: { gap: 11, paddingHorizontal: 14, paddingTop: 6 },
  half: { backgroundColor: p.surfaceSecondary, borderRadius: 14, flex: 1, gap: 3, minWidth: 0, padding: 11 },
  promise: { color: p.text, fontSize: 16, fontWeight: '800', lineHeight: 20 },
  muted: { color: p.textMuted, fontSize: 12.5, fontWeight: '700' },
  mutedText: { color: p.textMuted, fontSize: 14, fontWeight: '600', lineHeight: 19 },
  text: { color: p.text, fontSize: 14.5, fontWeight: '600', lineHeight: 20 },
  weeks: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  week: { alignItems: 'center', borderRadius: 9, borderWidth: 1.5, flexGrow: 1, height: 42, justifyContent: 'center', minWidth: 29 },
  side: { borderLeftWidth: 4, gap: 2, paddingLeft: 11 },
  sideT: { color: p.text, fontSize: 15, fontWeight: '800' },
  input: { backgroundColor: p.surfaceSecondary, borderColor: p.border, borderRadius: 13, borderWidth: 1, color: p.text, fontSize: 15, minHeight: 78, padding: 12, textAlignVertical: 'top' },
  more: { justifyContent: 'center', minHeight: 40 },
  moreT: { color: p.primary, fontSize: 14.5, fontWeight: '800' },
  bar: { backgroundColor: p.background, borderTopColor: p.border, borderTopWidth: 1, bottom: 0, flexDirection: 'row', gap: 10, left: 0, padding: 12, position: 'absolute', right: 0 },
  btn: { alignItems: 'center', backgroundColor: p.primary, borderColor: p.primary, borderRadius: 14, borderWidth: 1, flex: 1, justifyContent: 'center', minHeight: 54 },
  btnAlt: { backgroundColor: 'transparent', borderColor: p.border },
  btnT: { color: p.primaryText, fontSize: 16, fontWeight: '800' },
});
