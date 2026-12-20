import { useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { TimeInput } from '@/components/kit/DateTimeInput';
import { OptionsSheet } from '@/components/kit/OptionsSheet';
import { Press } from '@/components/kit/Press';
import { updateTaskFields } from '@/services/tasksService';
import { activePalette as p } from '@/utils/activePalette';
import type { ScheduleWindow, Task } from '@/utils/types';

const DAYS = [['L', 1], ['M', 2], ['M', 3], ['J', 4], ['V', 5], ['S', 6], ['D', 0]] as const;
const label = (time: string) => { const [h, m] = time.split(':'); return `${Number(h)} h${m === '00' ? '' : ` ${m}`}`; };

/** Texte court d'une plage : « de 6 h à 20 h », « toute la journée ». */
export function windowsText(task: Pick<Task, 'scheduleWindows'>) {
  const list = task.scheduleWindows ?? [];
  if (!list.length) return 'Toute la journée';
  return list.map((w) => `de ${label(w.startTime)} à ${label(w.endTime)}`).join(' · ');
}

/**
 * « Quand ? » : la plage de réalisation. Hors de la plage rien n'est attendu ; dedans, l'attendu avance en ligne droite.
 * Sans plage : toute la journée, jusqu'à l'heure de clôture de « Ma journée ».
 */
export function WindowSheet({ task, visible, onClose }: { task: Task; visible: boolean; onClose: () => void }) {
  const [list, setList] = useState<ScheduleWindow[]>(task.scheduleWindows ?? []);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (visible) setList(task.scheduleWindows ?? []); }, [visible, task.scheduleWindows]);
  const patch = (id: string, next: Partial<ScheduleWindow>) => setList((cur) => cur.map((w) => (w.id === id ? { ...w, ...next } : w)));
  const toggleDay = (w: ScheduleWindow, day: number) => {
    const days = w.days ?? [];
    const next = days.includes(day) ? days.filter((d) => d !== day) : [...days, day];
    patch(w.id, { days: next.length === 7 ? [] : next });
  };
  const add = () => setList((cur) => [...cur, { id: `w${Date.now()}`, startTime: '08:00', endTime: '20:00', days: [] }]);
  const invalid = list.some((w) => w.startTime === w.endTime);
  const save = async () => {
    if (invalid) { Alert.alert('Plage incorrecte', 'Le début et la fin doivent être différents.'); return; }
    setBusy(true);
    try { await updateTaskFields(task.id, { scheduleWindows: list }); onClose(); }
    catch (e) { Alert.alert('Enregistrement impossible', e instanceof Error ? e.message : 'Réessayez.'); } finally { setBusy(false); }
  };
  const first = list[0];
  return (
    <OptionsSheet visible={visible} onClose={onClose} title="Quand ?">
      <View style={{ gap: 9 }}>
        <Text style={st.k}>PLAGE DE RÉALISATION</Text>
        {!list.length ? <Text style={st.t}>Toute la journée : l’attendu avance de minuit à l’heure de clôture.</Text> : null}
        {list.map((w) => (
          <View key={w.id} style={st.card}>
            <View style={st.row}>
              <Text style={st.t}>De</Text>
              <TimeInput value={w.startTime} onChangeText={(v) => patch(w.id, { startTime: v })} accessibilityLabel="Début de la plage" style={st.time} />
              <Text style={st.t}>à</Text>
              <TimeInput value={w.endTime} onChangeText={(v) => patch(w.id, { endTime: v })} accessibilityLabel="Fin de la plage" style={st.time} />
              <Press accessibilityRole="button" accessibilityLabel="Retirer la plage" onPress={() => setList((cur) => cur.filter((x) => x.id !== w.id))}><Text style={st.remove}>✕</Text></Press>
            </View>
            <View style={st.row}>
              {DAYS.map(([name, day], i) => {
                const on = !(w.days?.length) || w.days.includes(day);
                return <Press key={i} accessibilityRole="button" accessibilityLabel={`jour ${i + 1}`} accessibilityState={{ selected: on }} onPress={() => toggleDay(w.days?.length ? w : { ...w, days: DAYS.map(([, d]) => d) as unknown as number[] }, day)} style={[st.day, on && st.dayOn]}><Text style={[st.dayT, on && st.dayTOn]}>{name}</Text></Press>;
              })}
            </View>
          </View>
        ))}
        <Press accessibilityRole="button" onPress={add}><Text style={st.link}>{list.length ? '+ Ajouter une plage' : '+ Définir une plage'}</Text></Press>
        {first ? <Text style={st.sub}>Exemple : à 14 h, avec une plage de {label(first.startTime)} à {label(first.endTime)}, {(() => { const [sh, sm] = first.startTime.split(':').map(Number); const [eh, em] = first.endTime.split(':').map(Number); const s0 = sh * 60 + sm; const e0 = eh * 60 + em + (eh * 60 + em <= s0 ? 1440 : 0); const f = Math.min(1, Math.max(0, (840 - s0) / (e0 - s0))); return `${Math.round(f * 100)} % de l’objectif du jour est attendu.`; })()}</Text> : null}
        <Text style={st.sub}>Une plage n’est pas une durée : une réalisation faite hors de la plage compte à moitié pour la ponctualité (sauf suivi libre).</Text>
        <Press accessibilityRole="button" disabled={busy} onPress={save} style={[st.cta, busy && { opacity: 0.5 }]}><Text style={st.ctaText}>{busy ? 'Enregistrement…' : 'Enregistrer'}</Text></Press>
      </View>
    </OptionsSheet>
  );
}

const st = StyleSheet.create({
  k: { color: p.textMuted, fontSize: 10, fontWeight: '800', letterSpacing: 0.7 },
  t: { color: p.text, fontSize: 14, fontWeight: '700' },
  sub: { color: p.textMuted, fontSize: 12.5, fontWeight: '600', lineHeight: 17 },
  card: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 14, borderWidth: 1, gap: 8, padding: 12 },
  row: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  time: { backgroundColor: p.surfaceSecondary, borderRadius: 10, color: p.text, fontSize: 16, fontWeight: '800', minWidth: 76, paddingHorizontal: 10, paddingVertical: 8, textAlign: 'center' },
  remove: { color: p.danger, fontSize: 18, fontWeight: '800', paddingHorizontal: 8 },
  day: { alignItems: 'center', backgroundColor: p.surfaceSecondary, borderRadius: 999, height: 34, justifyContent: 'center', width: 34 },
  dayOn: { backgroundColor: p.primary },
  dayT: { color: p.textSecondary, fontSize: 12.5, fontWeight: '800' },
  dayTOn: { color: p.primaryText },
  link: { color: p.primary, fontSize: 13.5, fontWeight: '800', paddingVertical: 4 },
  cta: { alignItems: 'center', backgroundColor: p.primary, borderRadius: 999, paddingVertical: 13 },
  ctaText: { color: p.primaryText, fontSize: 15, fontWeight: '800' },
});
