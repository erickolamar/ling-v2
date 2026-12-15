import { Ionicons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { subscribeCombinationById, updateCombination } from '@/services/combinationsService';
import { subscribeAllExecutions, subscribeTasks } from '@/services/tasksService';
import { activePalette as p } from '@/utils/activePalette';
import { RELATION_LABEL, relationsOf, summarizeAll, toggleRelation, validateRelations, type MemberFigures } from '@/utils/combinationModel';
import { todayKey } from '@/utils/date';
import { dashboardRoute } from '@/utils/lingActions';
import { getExecutionEffectiveValue, type Combination, type CombinationRelation, type Execution, type Task } from '@/utils/types';

const RELATIONS: CombinationRelation[] = ['independence', 'contribution', 'performance', 'regularity', 'total_time', 'calcul'];
const PROPOSED = new Set<CombinationRelation>(['regularity', 'total_time', 'calcul']);
const OPS = [['minus', '−'], ['plus', '+'], ['ratio', '÷']] as const;

export function memberFigures(task: Task, executions: Execution[]): MemberFigures {
  const rows = executions.filter((e) => e.taskId === task.id && e.status === 'done');
  const value = rows.reduce((n, e) => n + getExecutionEffectiveValue(e), 0);
  const isTimer = task.trackingType === 'chronometer' || (task.trackingType === 'simple' && task.valueConfig.intervalMode === 'time');
  const seconds = isTimer ? rows.reduce((n, e) => n + (e.durationSeconds ?? getExecutionEffectiveValue(e)), 0) : 0;
  const target = task.targetValue || 0;
  return {
    id: task.id,
    title: task.title,
    unit: task.valueConfig.valueUnit,
    percent: target > 0 ? Math.min(100, Math.round((value / target) * 100)) : null,
    value,
    seconds,
    doneDays: Array.from(new Set(rows.map((e) => e.date))),
  };
}

/** Fenêtre d'une combinaison : lien entre les Ling (modifiable), tableau de bord selon ce lien, liste des Ling. */
export default function CombinationWindowScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { combinationId } = useLocalSearchParams<{ combinationId?: string }>();
  const [combination, setCombination] = useState<Combination | null | undefined>(undefined);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!combinationId) return undefined;
    const a = subscribeCombinationById(combinationId, setCombination);
    const b = subscribeTasks(setTasks, undefined, true, true);
    const c = subscribeAllExecutions(setExecutions);
    return () => { a(); b(); c(); };
  }, [combinationId]);

  const members = useMemo(() => (combination ? combination.memberIds.map((id) => tasks.find((t) => t.id === id)).filter((t): t is Task => !!t) : []), [combination, tasks]);
  const figures = useMemo(() => members.map((t) => memberFigures(t, executions)), [members, executions]);
  const relations = useMemo(() => (combination ? relationsOf(combination) : (['independence'] as CombinationRelation[])), [combination]);
  const summaries = useMemo(() => summarizeAll({ relations, members: figures, primaryId: combination?.primaryTaskId, today: todayKey(), formula: combination?.formula }), [relations, figures, combination?.primaryTaskId, combination?.formula]);
  const warnings = useMemo(() => validateRelations(relations, figures, combination?.formula), [relations, figures, combination?.formula]);

  if (combination === undefined) return <View style={[s.root, s.center]}><ActivityIndicator color={p.primary} /></View>;
  if (!combination) return <View style={[s.root, s.center]}><Text style={s.title}>Combinaison introuvable</Text></View>;

  const patch = async (change: Parameters<typeof updateCombination>[1]) => {
    setError(null);
    try { await updateCombination(combination.id, change); } catch (e) { setError(e instanceof Error ? e.message : 'Modification impossible.'); }
  };
  const hidden = combination.hiddenIds ?? [];
  const toggleHidden = (id: string) => void patch({ memberIds: combination.memberIds, hiddenIds: hidden.includes(id) ? hidden.filter((x) => x !== id) : [...hidden, id] });

  return (
    <View style={[s.root, { paddingTop: Math.max(insets.top, 8) }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={s.bar}>
        <Pressable accessibilityRole="button" accessibilityLabel="Retour" onPress={() => router.back()} style={s.ib}><Ionicons name="chevron-back" size={22} color={p.text} /></Pressable>
        <View style={{ flex: 1, minWidth: 0 }}>
          {editing ? (
            <TextInput accessibilityLabel="Nom de la combinaison" value={name} onChangeText={setName} autoFocus style={s.nameInput} />
          ) : (
            <Text numberOfLines={1} style={s.title}>{combination.name}</Text>
          )}
          <Text style={s.sub}>Combinaison · {members.length} Ling</Text>
        </View>
        <Pressable accessibilityRole="button" onPress={() => { if (editing) { if (name.trim() && name.trim() !== combination.name) void patch({ name }); setEditing(false); } else { setName(combination.name); setEditing(true); } }} style={s.pill}>
          <Text style={s.pillText}>{editing ? 'Terminé' : 'Modifier'}</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={s.content}>
        <View style={s.card}>
          <Text style={s.k}>Lien entre les Ling</Text>
          <View style={s.grid}>
            {RELATIONS.map((r) => (
              <Pressable key={r} accessibilityRole="button" accessibilityState={{ selected: relations.includes(r) }} onPress={() => void patch({ relations: toggleRelation(relations, r) })} style={[s.rel, relations.includes(r) && s.relOn]}>
                <Text style={s.relT}>{RELATION_LABEL[r].title}{PROPOSED.has(r) ? '  ·  nouveau' : ''}</Text>
                <Text style={s.relH}>{RELATION_LABEL[r].hint}</Text>
              </Pressable>
            ))}
          </View>
        </View>
        {relations.includes('calcul') ? (
          <View style={s.card}>
            <Text style={s.k}>Calcul</Text>
            <TextInput accessibilityLabel="Nom du résultat" value={combination.formula?.label ?? ''} onChangeText={(label) => void patch({ formula: { aId: combination.formula?.aId ?? members[0]?.id ?? '', bId: combination.formula?.bId ?? members[1]?.id ?? '', op: combination.formula?.op ?? 'minus', label } })} placeholder="Nom du résultat (ex. Bénéfice)" placeholderTextColor={p.textMuted} style={s.nameInput} />
            {(['aId', 'bId'] as const).map((key) => (
              <View key={key} style={{ gap: 4 }}>
                <Text style={s.sub}>{key === 'aId' ? 'Première Ling' : 'Deuxième Ling'}</Text>
                <View style={s.grid}>
                  {members.map((t) => {
                    const f = combination.formula ?? { aId: members[0]?.id ?? '', bId: members[1]?.id ?? '', op: 'minus' as const };
                    return (
                      <Pressable key={t.id} accessibilityRole="button" accessibilityState={{ selected: f[key] === t.id }} onPress={() => void patch({ formula: { ...f, [key]: t.id } })} style={[s.rel, f[key] === t.id && s.relOn]}>
                        <Text style={s.relT} numberOfLines={1}>{t.title}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ))}
            <View style={s.grid}>
              {OPS.map(([op, sign]) => {
                const f = combination.formula ?? { aId: members[0]?.id ?? '', bId: members[1]?.id ?? '', op: 'minus' as const };
                return (
                  <Pressable key={op} accessibilityRole="button" accessibilityLabel={op} accessibilityState={{ selected: f.op === op }} onPress={() => void patch({ formula: { ...f, op } })} style={[s.rel, f.op === op && s.relOn, { minWidth: 56 }]}>
                    <Text style={[s.relT, { textAlign: 'center' }]}>{sign}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}
        <View style={s.card}>
          <Text style={s.k}>Tableau de bord de la combinaison</Text>
          {summaries.map((x) => (
            <View key={x.relation} style={{ gap: 2 }}>
              {summaries.length > 1 ? <Text style={s.sub}>{RELATION_LABEL[x.relation].title}</Text> : null}
              <Text style={s.headline}>{x.headline}</Text>
              {x.detail ? <Text style={s.sub}>{x.detail}</Text> : null}
            </View>
          ))}
          {warnings.map((w) => <Text key={w} style={s.error}>{w}</Text>)}
          <View style={s.bars}>
            {figures.map((f) => (
              <View key={f.id} style={{ gap: 3 }}>
                <View style={s.line}><Text numberOfLines={1} style={s.rowT}>{f.title}</Text><Text style={s.sub}>{f.percent == null ? '—' : `${f.percent} %`}</Text></View>
                <View style={s.track}><View style={[s.fill, { width: `${f.percent ?? 0}%` }]} /></View>
              </View>
            ))}
          </View>
        </View>
        <Text style={s.h3}>Ling de la combinaison</Text>
        <View style={s.card}>
          {members.map((t) => {
            const isHidden = hidden.includes(t.id);
            return (
              <View key={t.id} style={s.member}>
                <Pressable accessibilityRole="button" accessibilityLabel={`Ouvrir ${t.title}`} onPress={() => router.push(dashboardRoute(t) as never)} style={{ flex: 1, minWidth: 0 }}>
                  <Text numberOfLines={1} style={s.rowT}>{t.title}</Text>
                  <Text style={s.sub}>{isHidden ? 'Caché · seulement dans cette combinaison' : 'Visible dans Mes Ling'}{relations.includes('performance') && combination.primaryTaskId === t.id ? ' · Référence' : ''}</Text>
                </Pressable>
                {relations.includes('performance') && combination.primaryTaskId !== t.id ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={`Prendre ${t.title} comme référence`} onPress={() => void patch({ primaryTaskId: t.id })} style={s.pill}><Text style={s.pillText}>Référence</Text></Pressable>
                ) : null}
                <Switch accessibilityLabel={`Cacher ${t.title}`} value={isHidden} onValueChange={() => toggleHidden(t.id)} trackColor={{ true: p.primary, false: p.border }} />
              </View>
            );
          })}
        </View>
        <View style={s.card}>
          <View style={s.line}>
            <View style={{ flex: 1 }}><Text style={s.rowT}>Chronos liés</Text><Text style={s.sub}>{(combination.timerMode ?? 'fusion') === 'fusion' ? 'Ils démarrent et s’arrêtent ensemble.' : 'Chacun se déclenche dans sa fenêtre.'}</Text></View>
            <Switch accessibilityLabel="Chronos liés" value={(combination.timerMode ?? 'fusion') === 'fusion'} onValueChange={(v) => void patch({ timerMode: v ? 'fusion' : 'independent' })} trackColor={{ true: p.primary, false: p.border }} />
          </View>
        </View>
        <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/CombinationHistoryScreen', params: { combinationId: combination.id } } as never)} style={s.link}><Text style={s.linkText}>Historique par Ling ›</Text></Pressable>
        <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/CombinationDetailScreen', params: { combinationId: combination.id } } as never)} style={s.link}><Text style={s.linkText}>Structure et rapports détaillés ›</Text></Pressable>
        {error ? <Text style={s.error}>{error}</Text> : null}
      </ScrollView>
      <View style={[s.cta, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/CombinedExecutionScreen', params: { ids: combination.memberIds.join(','), combinationId: combination.id } } as never)} style={s.ctaBtn}><Text style={s.ctaText}>Lancer la combinaison</Text></Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  root: { backgroundColor: p.background, flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  bar: { alignItems: 'center', flexDirection: 'row', gap: 8, paddingBottom: 6, paddingHorizontal: 10 },
  ib: { alignItems: 'center', height: 44, justifyContent: 'center', width: 44 },
  title: { color: p.text, fontSize: 19, fontWeight: '800' },
  nameInput: { backgroundColor: p.surface, borderColor: p.primary, borderRadius: 12, borderWidth: 1.5, color: p.text, fontSize: 17, fontWeight: '800', minHeight: 44, paddingHorizontal: 10 },
  sub: { color: p.textMuted, fontSize: 12.5 },
  pill: { alignItems: 'center', backgroundColor: p.primaryContainer, borderRadius: 99, justifyContent: 'center', minHeight: 40, paddingHorizontal: 14 },
  pillText: { color: p.primary, fontSize: 13.5, fontWeight: '800' },
  content: { gap: 10, paddingBottom: 120, paddingHorizontal: 14, paddingTop: 4 },
  card: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 22, borderWidth: 1, gap: 8, padding: 14 },
  k: { color: p.textMuted, fontSize: 12.5, fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  rel: { borderColor: p.border, borderRadius: 16, borderWidth: 1.5, flexBasis: '48%', flexGrow: 1, gap: 2, minHeight: 76, padding: 10 },
  relOn: { backgroundColor: p.primaryContainer, borderColor: p.primary },
  relT: { color: p.text, fontSize: 13.5, fontWeight: '800' },
  relH: { color: p.textMuted, fontSize: 12 },
  headline: { color: p.text, fontSize: 18, fontWeight: '800' },
  bars: { gap: 8, marginTop: 4 },
  line: { alignItems: 'center', flexDirection: 'row', gap: 8, justifyContent: 'space-between' },
  track: { backgroundColor: p.surfaceSecondary, borderRadius: 4, height: 7, overflow: 'hidden' },
  fill: { backgroundColor: p.primary, borderRadius: 4, height: '100%' },
  h3: { color: p.text, fontSize: 15, fontWeight: '800', marginTop: 6 },
  member: { alignItems: 'center', borderBottomColor: p.border, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', gap: 8, minHeight: 56, paddingVertical: 6 },
  rowT: { color: p.text, fontSize: 14.5, fontWeight: '800' },
  link: { alignItems: 'center', justifyContent: 'center', minHeight: 44 },
  linkText: { color: p.primary, fontSize: 14, fontWeight: '800' },
  error: { color: p.danger, fontSize: 13, fontWeight: '700' },
  cta: { backgroundColor: p.background, bottom: 0, left: 0, paddingHorizontal: 14, paddingTop: 10, position: 'absolute', right: 0 },
  ctaBtn: { alignItems: 'center', backgroundColor: p.primary, borderRadius: 16, justifyContent: 'center', minHeight: 54 },
  ctaText: { color: p.primaryText, fontSize: 16, fontWeight: '800' },
});
