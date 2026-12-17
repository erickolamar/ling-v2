import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';

import { saveExecution, subscribeExecutionsForTask, subscribeTaskById } from '@/services/tasksService';
import { activePalette as p } from '@/utils/activePalette';
import { plannedExecutionTimesOnDate } from '@/utils/dailyProgress';
import { todayKey } from '@/utils/date';
import { useExecutionParams } from '@/utils/embeddedExecution';
import { executionLateMinutes } from '@/utils/trackingFocus';
import { getExecutionEffectiveValue, type CashierLineItem, type Execution, type Task } from '@/utils/types';

import { cardLook } from '@/components/kit/elevation';
/**
 * Exécution légère pour deux types : « Exécution » (J'ai fait, avec heure prévue et retard)
 * et « Calcul List » (lignes désignation × quantité × prix, total). Utilisable seule ou dans l'exécution combinée.
 */
type Row = { id: string; name: string; qty: string; price: string };
const num = (value: string) => { const n = Number(value.replace(',', '.').replace(/\s/g, '')); return Number.isFinite(n) ? n : 0; };
const money = (n: number) => String(Math.round(n * 100) / 100);

export default function QuickDeclareScreen() {
  const router = useRouter();
  const { taskId } = useExecutionParams<{ taskId?: string }>();
  const [task, setTask] = useState<Task | null>(null);
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [comment, setComment] = useState('');
  const [slot, setSlot] = useState<string | undefined>();
  const [rows, setRows] = useState<Row[]>([{ id: 'r1', name: '', qty: '1', price: '' }]);
  const today = todayKey();

  useEffect(() => {
    if (!taskId) return undefined;
    return subscribeTaskById(taskId, (data) => { setTask(data ?? null); setLoading(false); }, () => setLoading(false));
  }, [taskId]);
  useEffect(() => {
    if (!taskId) return undefined;
    return subscribeExecutionsForTask(taskId, setExecutions, () => undefined);
  }, [taskId]);

  const todays = useMemo(() => executions.filter((e) => e.date === today), [executions, today]);
  const slots = useMemo(() => (task ? plannedExecutionTimesOnDate(task, today) : []), [task, today]);
  useEffect(() => { if (slots.length === 1) setSlot(slots[0]); }, [slots]);

  if (loading) return <View style={s.center}><ActivityIndicator color={p.primary} /></View>;
  if (!task) return <View style={s.center}><Text style={s.title}>Ling introuvable</Text></View>;

  const isList = task.trackingType === 'list_calculated';
  const total = rows.reduce((sum, r) => sum + num(r.qty) * num(r.price), 0);
  const doneToday = todays.filter((e) => e.status === 'done').length;
  const doneSlots = new Set(todays.filter((e) => e.status === 'done' && e.plannedTime).map((e) => e.plannedTime as string));

  const save = async (status: 'done' | 'not_done') => {
    if (saving) return;
    if (slots.length > 1 && !slot && status === 'done') { Alert.alert('Créneau à renseigner', 'Choisissez l’heure prévue de cette occurrence.'); return; }
    setSaving(true);
    try {
      const at = new Date().toISOString();
      if (isList) {
        const items: CashierLineItem[] = rows.filter((r) => r.name.trim() || num(r.price) > 0).map((r, i) => ({
          id: `${r.id}-${i}`, product: r.name.trim() || `Ligne ${i + 1}`, quantity: num(r.qty) || 1, unitPrice: num(r.price),
          total: Math.round(num(r.qty || '1') * num(r.price) * 100) / 100, currency: 'FCFA', rawText: `${r.name} | ${r.qty} | ${r.price}`, priceValidated: true,
        } as CashierLineItem));
        if (!items.length) { Alert.alert('Liste vide', 'Ajoutez au moins une ligne.'); setSaving(false); return; }
        const value = items.reduce((sum, it) => sum + it.total, 0);
        await saveExecution(task.id, { date: today, trackingType: 'list_calculated', status: value > 0 ? 'done' : 'not_done', value, listeId: 'initial', listTitle: 'Première liste',
          cashierItems: items, note: comment.trim() || undefined, reportStatus: 'draft', source: 'manual' } as never);
        setRows([{ id: `r${Date.now()}`, name: '', qty: '1', price: '' }]);
      } else {
        const delay = slot && status === 'done' ? executionLateMinutes(today, slot, at) : undefined;
        await saveExecution(task.id, { date: today, trackingType: 'execution', status, value: status === 'done' ? 1 : 0, executionValue: status === 'done' ? 1 : 0,
          note: comment.trim() || undefined, createdAt: at, ...(slot ? { plannedTime: slot } : {}), ...(delay != null ? { executionDelayMinutes: delay } : {}),
          reportStatus: 'draft', source: 'manual' } as never);
      }
      setComment('');
    } catch (e) {
      Alert.alert('Enregistrement impossible', e instanceof Error ? e.message : 'Réessayez.');
    } finally {
      setSaving(false);
    }
  };

  const listTotalToday = todays.reduce((sum, e) => sum + getExecutionEffectiveValue(e), 0);

  return (
    <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <Text style={s.title}>{task.title}</Text>
      {isList ? (
        <>
          <Text style={s.sub}>Aujourd’hui : <Text style={s.strong}>{money(listTotalToday)}</Text> enregistré</Text>
          {rows.map((r, i) => (
            <View key={r.id} style={s.row}>
              <TextInput value={r.name} onChangeText={(v) => setRows((cur) => cur.map((x) => (x.id === r.id ? { ...x, name: v } : x)))} placeholder="Désignation" placeholderTextColor={p.textMuted} style={[s.input, { flex: 2 }]} />
              <TextInput value={r.qty} keyboardType="decimal-pad" onChangeText={(v) => setRows((cur) => cur.map((x) => (x.id === r.id ? { ...x, qty: v } : x)))} placeholder="Qté" placeholderTextColor={p.textMuted} style={[s.input, { flex: 0.8 }]} />
              <TextInput value={r.price} keyboardType="decimal-pad" onChangeText={(v) => setRows((cur) => cur.map((x) => (x.id === r.id ? { ...x, price: v } : x)))} placeholder="Prix" placeholderTextColor={p.textMuted} style={[s.input, { flex: 1 }]} />
              {rows.length > 1 ? <Pressable accessibilityLabel={`Supprimer la ligne ${i + 1}`} onPress={() => setRows((cur) => cur.filter((x) => x.id !== r.id))} hitSlop={8}><Ionicons name="close" size={18} color={p.textMuted} /></Pressable> : null}
            </View>
          ))}
          <Pressable accessibilityRole="button" onPress={() => setRows((cur) => [...cur, { id: `r${Date.now()}`, name: '', qty: '1', price: '' }])} style={s.ghost}>
            <Ionicons name="add" size={18} color={p.primary} /><Text style={s.ghostText}>Ajouter une ligne</Text>
          </Pressable>
          <View style={s.totalCard}><Text style={s.sub}>Total de la liste</Text><Text style={s.total}>{money(total)}</Text></View>
        </>
      ) : (
        <>
          <Text style={s.sub}>{doneToday ? `Fait ${doneToday} fois aujourd’hui` : 'Pas encore fait aujourd’hui'}</Text>
          {slots.length ? (
            <View style={s.slots}>
              {slots.map((t) => (
                <Pressable key={t} accessibilityRole="button" accessibilityState={{ selected: slot === t }} onPress={() => setSlot(t)} style={[s.slot, slot === t && s.slotOn]}>
                  <Text style={[s.slotText, slot === t && { color: p.primary }]}>{doneSlots.has(t) ? '✓ ' : ''}{t}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          {slot ? <Text style={s.sub}>Heure prévue <Text style={s.strong}>{slot}</Text> · le retard éventuel est noté à l’enregistrement</Text> : null}
        </>
      )}
      <TextInput value={comment} onChangeText={setComment} multiline placeholder="Commentaire…" placeholderTextColor={p.textMuted} style={[s.input, { minHeight: 64 }]} />
      <Pressable accessibilityRole="button" disabled={saving} onPress={() => void save('done')} style={[s.primary, saving && { opacity: 0.6 }]}>
        <Ionicons name={isList ? 'save-outline' : 'checkmark-circle-outline'} size={20} color={p.primaryText} />
        <Text style={s.primaryText}>{isList ? 'Enregistrer la liste' : 'J’ai fait'}</Text>
      </Pressable>
      {!isList ? <Pressable accessibilityRole="button" disabled={saving} onPress={() => void save('not_done')} style={s.ghost}><Text style={[s.ghostText, { color: p.danger }]}>Je n’ai pas fait</Text></Pressable> : null}
      <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/LingReportsScreen', params: { taskId: task.id } })} style={s.ghost}><Text style={s.ghostText}>Historique</Text></Pressable>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  center: { alignItems: 'center', flex: 1, justifyContent: 'center' },
  content: { gap: 12, padding: 20, maxWidth: '100%' },
  title: { color: p.text, fontSize: 22, fontWeight: '800' },
  sub: { color: p.textMuted, fontSize: 14 },
  strong: { color: p.text, fontWeight: '800' },
  row: { alignItems: 'center', flexDirection: 'row', gap: 6, width: '100%' },
  input: { minWidth: 0, backgroundColor: p.surface, borderColor: p.border, borderRadius: 12, borderWidth: 1, color: p.text, fontSize: 15, padding: 10 },
  ghost: { alignItems: 'center', flexDirection: 'row', gap: 6, justifyContent: 'center', padding: 10 },
  ghostText: { color: p.primary, fontSize: 14, fontWeight: '800' },
  totalCard: { alignItems: 'center', backgroundColor: p.surface, borderColor: p.border, borderRadius: 16, borderWidth: 1, padding: 14 },
  total: { color: p.text, fontSize: 30, fontWeight: '800' },
  slots: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  slot: { borderColor: p.border, borderRadius: 16, borderWidth: 1.5, paddingHorizontal: 14, paddingVertical: 8 },
  slotOn: { backgroundColor: p.primaryContainer, borderColor: p.primary },
  slotText: { color: p.text, fontWeight: '800' },
  primary: { alignItems: 'center', backgroundColor: p.primary, borderRadius: 16, flexDirection: 'row', gap: 8, justifyContent: 'center', paddingVertical: 16 },
  primaryText: { color: p.primaryText, fontSize: 16, fontWeight: '800' },
});
