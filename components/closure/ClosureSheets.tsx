import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Platform, StyleSheet, Switch, Text, View } from 'react-native';

import { ClosureHero } from '@/components/closure/ClosureParts';
import { DateInput } from '@/components/kit/DateTimeInput';
import { OptionsSheet } from '@/components/kit/OptionsSheet';
import { Press } from '@/components/kit/Press';
import { extendLing, relaunchLing, updateTaskFields } from '@/services/tasksService';
import { activePalette as p } from '@/utils/activePalette';
import { addDays, formatHumanDate, todayKey } from '@/utils/date';
import { dashboardRoute } from '@/utils/lingActions';
import { relaunchSettings, type Closure, type RelaunchPlan } from '@/utils/lingClosure';
import { shareClosure, type ShareFormat } from '@/utils/shareClosure';
import type { Task } from '@/utils/types';

export type ClosureSheet = null | 'relaunch' | 'extend' | 'share' | 'archive';

function Cta({ label, busy, disabled, onPress }: { label: string; busy?: boolean; disabled?: boolean; onPress: () => void }) {
  return <Press accessibilityRole="button" disabled={busy || disabled} onPress={onPress} style={[st.cta, (busy || disabled) && { opacity: 0.55 }]}>{busy ? <ActivityIndicator color={p.primaryText} /> : <Text style={st.ctaT}>{label}</Text>}</Press>;
}
function Choice({ title, hint, on, onPress }: { title: string; hint: string; on: boolean; onPress: () => void }) {
  return (
    <Press accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={`${title}. ${hint}`} onPress={onPress} style={[st.choice, on && st.choiceOn]}>
      <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={22} color={on ? p.primary : p.textMuted} />
      <View style={{ flex: 1 }}><Text style={st.choiceT}>{title}</Text><Text style={st.muted}>{hint}</Text></View>
    </Press>
  );
}

/** Relancer, prolonger, partager, archiver : les quatre suites d'une Ling terminée. */
export function ClosureSheets({ task, closure, sheet, onClose }: { task: Task; closure: Closure; sheet: ClosureSheet; onClose: () => void }) {
  const router = useRouter();
  const today = todayKey();
  const [plan, setPlan] = useState<RelaunchPlan['id']>('same');
  const [startOn, setStartOn] = useState(today);
  const [until, setUntil] = useState(addDays(today, 14));
  const [format, setFormat] = useState<ShareFormat>('image');
  const [facts, setFacts] = useState(false);
  const [notes, setNotes] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { if (sheet) { setError(''); setBusy(false); setPlan('same'); setStartOn(today); setUntil(addDays(today, 14)); setFacts(false); setNotes(false); } }, [sheet, today]);
  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true); setError('');
    try { await action(); } catch (e) { if (!(e instanceof Error && e.name === 'AbortError')) setError(e instanceof Error ? e.message : 'Cela n’a pas marché. Réessaie.'); } finally { setBusy(false); }
  };
  const chosen = closure.plans.find((item) => item.id === plan) ?? closure.plans[0];
  const next = relaunchSettings(task, chosen, startOn);
  const formats: { id: ShareFormat; label: string }[] = Platform.OS === 'web' ? [{ id: 'image', label: 'Image' }, { id: 'pdf', label: 'PDF' }, { id: 'texte', label: 'Message' }] : [{ id: 'pdf', label: 'PDF' }, { id: 'texte', label: 'Message' }];
  const usedFormat = formats.some((item) => item.id === format) ? format : formats[0].id;
  const failed = error ? <Text accessibilityRole="alert" style={[st.muted, { color: p.danger }]}>{error}</Text> : null;

  return (
    <>
      <OptionsSheet visible={sheet === 'relaunch'} onClose={onClose} title={`Relancer « ${task.title} »`}>
        <View style={{ gap: 9 }}>
          {closure.plans.map((item) => <Choice key={item.id} title={item.title} hint={item.hint} on={chosen.id === item.id} onPress={() => setPlan(item.id)} />)}
          <Text style={st.label}>Commence le</Text>
          <DateInput value={startOn} onChangeText={setStartOn} min={today} accessibilityLabel="Date de départ" style={st.input} />
          <Text style={st.muted}>Jusqu’au {formatHumanDate(next.endDate)}. Une nouvelle Ling est créée ; celle-ci garde son rapport de clôture.</Text>
          {failed}
          <Cta label="Relancer" busy={busy} disabled={!startOn || startOn < today} onPress={() => void run(async () => { const created = await relaunchLing(task, next); onClose(); router.replace(dashboardRoute(created) as never); })} />
        </View>
      </OptionsSheet>

      <OptionsSheet visible={sheet === 'extend'} onClose={onClose} title="Prolonger">
        <View style={{ gap: 9 }}>
          {[7, 14, 30].map((n) => <Choice key={n} title={`${n} jours de plus`} hint={`Jusqu’au ${formatHumanDate(addDays(today, n))}`} on={until === addDays(today, n)} onPress={() => setUntil(addDays(today, n))} />)}
          <Text style={st.label}>Ou une autre date de fin</Text>
          <DateInput value={until} onChangeText={setUntil} min={today} accessibilityLabel="Nouvelle date de fin" style={st.input} />
          <Text style={st.muted}>La même Ling continue. Les jours passés depuis la fin ne comptent pas comme manqués.</Text>
          {failed}
          <Cta label="Prolonger" busy={busy} disabled={!until || until < today} onPress={() => void run(async () => { await extendLing(task, until, today); onClose(); router.replace(dashboardRoute({ ...task, endDate: until, engagementState: 'active', status: 'in_progress' }) as never); })} />
        </View>
      </OptionsSheet>

      <OptionsSheet visible={sheet === 'share'} onClose={onClose} title="Partager mon résultat">
        <View style={{ gap: 10 }}>
          <ClosureHero closure={closure} closed />
          <View style={st.switch}><Text style={st.switchT}>Les faits (série, écarts)</Text><Switch accessibilityLabel="Partager les faits" value={facts} onValueChange={setFacts} trackColor={{ true: p.primary, false: p.surfaceSecondary }} /></View>
          <View style={st.switch}><Text style={st.switchT}>Mes observations</Text><Switch accessibilityLabel="Partager mes observations" value={notes} onValueChange={setNotes} trackColor={{ true: p.primary, false: p.surfaceSecondary }} /></View>
          {notes && usedFormat === 'image' ? <Text style={st.muted}>Les observations sont dans le PDF et le message, pas sur l’image.</Text> : null}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {formats.map((item) => <Press key={item.id} accessibilityRole="button" accessibilityState={{ selected: usedFormat === item.id }} onPress={() => setFormat(item.id)} style={[st.format, usedFormat === item.id && st.choiceOn]}><Text style={[st.formatT, usedFormat === item.id && { color: p.text }]}>{item.label}</Text></Press>)}
          </View>
          {failed}
          <Cta label="Partager" busy={busy} onPress={() => void run(async () => { const how = await shareClosure(task.title, closure, usedFormat, { facts, notes }); if (how === 'copied') Alert.alert('Message copié', 'Tu peux le coller où tu veux.'); onClose(); })} />
        </View>
      </OptionsSheet>

      <OptionsSheet visible={sheet === 'archive'} onClose={onClose} title={task.archived ? 'Sortir des archives ?' : 'Archiver cette Ling ?'}>
        <View style={{ gap: 10 }}>
          <Text style={st.body}>{task.archived ? 'Elle revient dans Mes Ling, avec son rapport de clôture.' : 'Elle quitte Mes Ling et va dans « Archivées ». Rien n’est effacé : tu peux la retrouver quand tu veux.'}</Text>
          {failed}
          <Cta label={task.archived ? 'Sortir des archives' : 'Archiver'} busy={busy} onPress={() => void run(async () => { await updateTaskFields(task.id, { archived: !task.archived }); onClose(); router.dismissTo('/(tabs)/mesling' as never); })} />
        </View>
      </OptionsSheet>
    </>
  );
}

const st = StyleSheet.create({
  cta: { alignItems: 'center', backgroundColor: p.primary, borderRadius: 14, justifyContent: 'center', minHeight: 52 },
  ctaT: { color: p.primaryText, fontSize: 16, fontWeight: '800' },
  choice: { alignItems: 'center', borderColor: p.border, borderRadius: 16, borderWidth: 1.5, flexDirection: 'row', gap: 12, minHeight: 58, paddingHorizontal: 14, paddingVertical: 10 },
  choiceOn: { backgroundColor: p.surfaceSecondary, borderColor: p.primary },
  choiceT: { color: p.text, fontSize: 16, fontWeight: '800' },
  muted: { color: p.textMuted, fontSize: 13, fontWeight: '600', lineHeight: 18 },
  label: { color: p.text, fontSize: 14.5, fontWeight: '800', marginTop: 4 },
  input: { backgroundColor: p.surfaceSecondary, borderColor: p.border, borderRadius: 12, borderWidth: 1, color: p.text, fontSize: 16, minHeight: 50, paddingHorizontal: 13 },
  switch: { alignItems: 'center', borderTopColor: p.border, borderTopWidth: 1, flexDirection: 'row', justifyContent: 'space-between', minHeight: 48, paddingTop: 4 },
  switchT: { color: p.text, flex: 1, fontSize: 15, fontWeight: '700' },
  format: { alignItems: 'center', borderColor: p.border, borderRadius: 12, borderWidth: 1.5, flex: 1, justifyContent: 'center', minHeight: 46 },
  formatT: { color: p.textMuted, fontSize: 14.5, fontWeight: '800' },
  body: { color: p.text, fontSize: 15, fontWeight: '600', lineHeight: 21 },
});
