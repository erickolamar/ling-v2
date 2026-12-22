import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { DateSheet } from '@/components/DateSheet';
import { useLingDays } from '@/components/day/DaysValidated';
import { useDaySettings } from '@/components/day/useDaySettings';
import { Press } from '@/components/kit/Press';
import { TONES, ValueBox } from '@/components/standard/ValueBox';
import { activePalette as p } from '@/utils/activePalette';
import { dayVerdict, rowVerdict, type Verdict } from '@/utils/appreciation';
import { addDays, dateKeyToDate, formatHumanDate, todayKey } from '@/utils/date';
import type { Execution, Task } from '@/utils/types';

const FILTERS = [['all', 'Tous'], ['ok', 'Complets'], ['part', 'Incomplets'], ['none', 'Pas faits']] as const;
type Filter = (typeof FILTERS)[number][0];
const PAGE = 30;
const clock = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '');
const matches = (verdict: Verdict, filter: Filter) => filter === 'all' || (filter === 'ok' ? verdict.tone === 'ok' : filter === 'none' ? verdict.label === 'Pas fait' || verdict.label === 'Rechute' : ['Incomplet', 'En cours', 'En retard'].includes(verdict.label));

/** L'historique, jour par jour : ce qui s'est passé à gauche, la valeur ou l'appréciation à droite. */
export function StandardHistory({ task, rows }: { task: Task; rows: Execution[] }) {
  const router = useRouter();
  const today = todayKey();
  const { days } = useLingDays(task, rows, useDaySettings());
  const [filter, setFilter] = useState<Filter>('all');
  const [shown, setShown] = useState(PAGE);
  const [date, setDate] = useState<string | null>(null);
  const list = useMemo(() => {
    const byDate = new Map<string, Execution[]>();
    rows.filter((row) => row.status !== 'pending').forEach((row) => byDate.set(row.date, [...(byDate.get(row.date) ?? []), row]));
    const planned = new Map(days.map((day) => [day.date, day]));
    const dates = new Set([...byDate.keys(), ...days.filter((day) => day.progress != null && !day.excluded).map((day) => day.date)]);
    return [...dates].sort().reverse().flatMap((key) => {
      const mine = (byDate.get(key) ?? []).sort((a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? ''));
      const day = planned.get(key);
      const verdict = dayVerdict(task, mine, day);
      return verdict ? [{ key, mine, day, verdict }] : [];
    });
  }, [rows, days, task]);
  const kept = list.filter((entry) => matches(entry.verdict, filter));
  const scored = list.some((entry) => entry.verdict.due > 0);
  const title = (key: string) => (key === today ? 'Aujourd’hui' : key === addDays(today, -1) ? 'Hier' : formatHumanDate(key));
  const open = (row?: Execution, key?: string) => (row ? router.push({ pathname: '/reportDetail', params: { taskId: task.id, executionId: row.id } } as never) : setDate(key ?? null));

  return (
    <View style={{ gap: 10 }}>
      <DateSheet task={task} date={date} rows={rows} onClose={() => setDate(null)} />
      {scored ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {FILTERS.map(([id, label]) => (
            <Press key={id} accessibilityRole="button" accessibilityState={{ selected: filter === id }} onPress={() => { setFilter(id); setShown(PAGE); }} style={[st.chip, filter === id && st.chipOn]}><Text style={[st.chipT, filter === id && { color: p.primaryText }]}>{label}</Text></Press>
          ))}
        </ScrollView>
      ) : null}
      {!kept.length ? <Text style={st.muted}>{list.length ? 'Aucun jour dans ce choix.' : 'Aucune exécution pour le moment.'}</Text> : null}
      {kept.slice(0, shown).map(({ key, mine, day, verdict }) => {
        const slots = (day?.items ?? []).filter((item) => item.time && (item.raw ?? item.status) !== 'todo');
        const used = new Set(slots.map((item) => item.rowId));
        const lines = [
          ...slots.map((item) => { const row = mine.find((r) => r.id === item.rowId); return { id: item.key, title: item.time!, row, ...rowVerdict(task, row, item) }; }),
          ...mine.filter((row) => !used.has(row.id)).map((row) => ({ id: row.id, title: clock(row.createdAt) || 'Saisie', row, ...rowVerdict(task, row) })),
        ];
        const single = lines.length === 1 && mine.length === 1 && !slots.length && !mine[0].note;
        const weekday = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(dateKeyToDate(key));
        return (
          <View key={key} style={st.card}>
            <Press accessibilityRole="button" accessibilityLabel={`${title(key)} : ${verdict.value} ${verdict.label}`} onPress={() => (single ? open(mine[0]) : setDate(key))} style={st.head}>
              <View style={{ flex: 1, minWidth: 0 }}><Text style={st.title}>{title(key)}</Text><Text style={st.muted}>{verdict.sub || weekday}</Text></View>
              <ValueBox value={verdict.value} label={verdict.label} tone={verdict.tone} />
            </Press>
            {single ? null : lines.map((line) => {
              const waiting = !!line.row && line.row.reportStatus !== 'saved' && line.row.reportStatus !== 'sent';
              return (
                <Press key={line.id} accessibilityRole="button" onPress={() => open(line.row, key)} style={st.line}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={st.time}>{line.title}</Text>
                    {line.row?.note ? <Text numberOfLines={2} style={st.muted}>« {line.row.note} »</Text> : null}
                    {waiting ? <Text style={[st.muted, { color: p.warning }]}>Rapport à enregistrer</Text> : null}
                  </View>
                  <Text style={[st.right, { color: TONES[line.tone].fg }]}>{line.text}</Text>
                  <Ionicons name="chevron-forward" size={15} color={p.textMuted} />
                </Press>
              );
            })}
          </View>
        );
      })}
      {kept.length > shown ? <Press accessibilityRole="button" onPress={() => setShown((n) => n + PAGE)} style={st.more}><Text style={st.moreT}>Voir les jours d’avant</Text></Press> : null}
    </View>
  );
}

const st = StyleSheet.create({
  chip: { borderColor: p.border, borderRadius: 999, borderWidth: 1, justifyContent: 'center', minHeight: 44, paddingHorizontal: 14 },
  chipOn: { backgroundColor: p.primary, borderColor: p.primary },
  chipT: { color: p.textSecondary, fontSize: 13.5, fontWeight: '800' },
  card: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 18, borderWidth: 1, paddingHorizontal: 13 },
  head: { alignItems: 'center', flexDirection: 'row', gap: 10, paddingVertical: 11 },
  title: { color: p.text, fontSize: 17, fontWeight: '800' },
  muted: { color: p.textMuted, fontSize: 13, fontWeight: '600', lineHeight: 18 },
  line: { alignItems: 'center', borderTopColor: p.border, borderTopWidth: 1, flexDirection: 'row', gap: 9, minHeight: 48, paddingVertical: 8 },
  time: { color: p.text, fontSize: 15, fontWeight: '800' },
  right: { fontSize: 17, fontWeight: '800', textAlign: 'right' },
  more: { alignItems: 'center', justifyContent: 'center', minHeight: 48 },
  moreT: { color: p.primary, fontSize: 14.5, fontWeight: '800' },
});
