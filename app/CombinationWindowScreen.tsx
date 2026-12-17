import { Ionicons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { OptionLink, OptionsSheet } from '@/components/kit/OptionsSheet';
import { Ring } from '@/components/kit/Ring';
import { ScreenBar } from '@/components/kit/ScreenBar';
import { deleteCombination, detachCombinationMember, subscribeCombinationById, updateCombination } from '@/services/combinationsService';
import { subscribeAllExecutions, subscribeTasks } from '@/services/tasksService';
import { activePalette as p } from '@/utils/activePalette';
import { formatDuration, RELATION_LABEL, relationsOf, summarizeAll, toggleRelation, validateRelations, type MemberFigures } from '@/utils/combinationModel';
import { addDays, todayKey } from '@/utils/date';
import { dashboardRoute } from '@/utils/lingActions';
import { getElapsedRhythmTarget, getExecutionEffectiveValue, type Combination, type CombinationRelation, type Execution, type Task } from '@/utils/types';

import { cardLook } from '@/components/kit/elevation';
type CPage = 'dashboard' | 'calendar' | 'relations' | 'lings' | 'params';
const CPAGES: { id: CPage; label: string; short: string; icon: React.ComponentProps<typeof Ionicons>['name'] }[] = [
  { id: 'dashboard', label: 'Tableau de bord', short: 'Tableau', icon: 'grid-outline' },
  { id: 'calendar', label: 'Calendrier', short: 'Calendrier', icon: 'calendar-outline' },
  { id: 'relations', label: 'Relations', short: 'Relations', icon: 'git-network-outline' },
  { id: 'lings', label: 'Ling combinées', short: 'Ling combinées', icon: 'list-outline' },
  { id: 'params', label: 'Paramètres', short: 'Paramètres', icon: 'settings-outline' },
];
const PALETTE = [p.primary, p.success, '#3D5A99', '#B45F06'];
const RELATIONS: CombinationRelation[] = ['independence', 'contribution', 'performance', 'regularity', 'total_time', 'calcul'];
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


function fmtN(n: number) { return String(Math.round(n * 10) / 10).replace('.', ','); }

/** Courbe de la réalisation totale : moyenne des % des Ling (réel et attendu). */
function TotalCurve({ members, executions }: { members: Task[]; executions: Execution[] }) {
  const W = 300, H = 120;
  const withTarget = members.filter((t) => (t.targetValue || 0) > 0);
  if (!withTarget.length) return <Text style={s.sub}>Aucun objectif à suivre dans cette combinaison.</Text>;
  const today = todayKey();
  const start = withTarget.map((t) => t.startDate || today).sort()[0];
  const n = Math.max(2, Math.min(120, Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${start}T12:00:00Z`)) / 86400000) + 1));
  const byTask = new Map<string, Map<string, number>>();
  executions.filter((e) => e.status === 'done').forEach((e) => {
    const m = byTask.get(e.taskId) ?? new Map<string, number>();
    m.set(e.date, (m.get(e.date) ?? 0) + getExecutionEffectiveValue(e));
    byTask.set(e.taskId, m);
  });
  const real: number[] = [], exp: number[] = [];
  const cum = new Map<string, number>();
  const first = addDays(today, -(n - 1));
  for (let i = 0; i < n; i++) {
    const d = addDays(first, i);
    let r = 0, x = 0;
    withTarget.forEach((t) => {
      const target = t.targetValue || 1;
      const c = (cum.get(t.id) ?? 0) + (byTask.get(t.id)?.get(d) ?? 0);
      cum.set(t.id, c);
      r += Math.min(100, (c / target) * 100);
      x += Math.min(100, (getElapsedRhythmTarget(t, new Date(`${d}T23:59:59`)) / target) * 100);
    });
    real.push(r / withTarget.length); exp.push(x / withTarget.length);
  }
  const px = (i: number) => (i / (n - 1)) * (W - 8) + 4;
  const py = (v: number) => H - 10 - (Math.min(100, v) / 100) * (H - 24);
  const path = (a: number[]) => a.map((v, i) => `${i ? 'L' : 'M'}${px(i).toFixed(1)} ${py(v).toFixed(1)}`).join(' ');
  return (
    <Svg viewBox={`0 0 ${W} ${H}`} width="100%" height={130}>
      <Line x1="0" y1={H - 10} x2={W} y2={H - 10} stroke={p.border} />
      <Path d={path(exp)} stroke={p.textMuted} strokeDasharray="4 4" strokeWidth={1.5} fill="none" />
      <Path d={path(real)} stroke={p.primary} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <Circle cx={px(n - 1)} cy={py(real[n - 1])} r={4.5} fill={p.primary} />
    </Svg>
  );
}

function StackShare({ parts }: { parts: { name: string; label: string; v: number }[] }) {
  const total = parts.reduce((n, x) => n + x.v, 0) || 1;
  return (
    <View style={{ gap: 6 }}>
      <View style={s.stack}>{parts.map((x, i) => <View key={x.name} style={{ backgroundColor: PALETTE[i % PALETTE.length], flex: Math.max(0.0001, x.v / total) }} />)}</View>
      <View style={s.legend}>{parts.map((x, i) => (
        <View key={x.name} style={s.legendItem}><View style={[s.dot, { backgroundColor: PALETTE[i % PALETTE.length] }]} /><Text style={s.sub}><Text style={s.bold}>{x.name}</Text> {x.label}</Text></View>
      ))}</View>
    </View>
  );
}

function DayMatrix({ figures }: { figures: MemberFigures[] }) {
  const today = todayKey();
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13));
  const sets = figures.map((f) => new Set(f.doneDays));
  return (
    <View style={{ gap: 4 }}>
      {figures.map((f, r) => (
        <View key={f.id} style={s.mxRow}>
          <Text numberOfLines={1} style={s.mxLabel}>{f.title}</Text>
          {days.map((d) => <View key={d} style={[s.mxCell, sets[r].has(d) && s.mxOn]} />)}
        </View>
      ))}
      <View style={s.mxRow}>
        <Text style={[s.mxLabel, { color: p.primary, fontWeight: '800' }]}>Tout</Text>
        {days.map((d) => { const all = sets.every((x) => x.has(d)); return <View key={d} style={[s.mxCell, all && s.mxOn, all && s.mxAll]} />; })}
      </View>
    </View>
  );
}

/** Fenêtre d'une combinaison : tableau de bord de synthèse selon les relations, calendrier, relations, Ling, paramètres. */
export default function CombinationWindowScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { combinationId } = useLocalSearchParams<{ combinationId?: string }>();
  const [combination, setCombination] = useState<Combination | null | undefined>(undefined);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [page, setPage] = useState<CPage>('dashboard');
  const [menu, setMenu] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [month, setMonth] = useState(() => todayKey().slice(0, 7));
  const [day, setDay] = useState<string>(todayKey());

  useEffect(() => {
    if (!combinationId) return undefined;
    const a = subscribeCombinationById(combinationId, setCombination);
    const b = subscribeTasks(setTasks, undefined, true, true);
    const c = subscribeAllExecutions(setExecutions);
    return () => { a(); b(); c(); };
  }, [combinationId]);
  useEffect(() => { if (combination) { setName(combination.name); setDescription(combination.description ?? ''); } }, [combination?.id]); // eslint-disable-line react-hooks/exhaustive-deps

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

  const known = figures.filter((f) => f.percent != null);
  const total = known.length ? Math.round(known.reduce((n, f) => n + (f.percent as number), 0) / known.length) : null;
  const now = new Date();
  const expected = (() => {
    const list = members.filter((t) => (t.targetValue || 0) > 0);
    if (!list.length) return null;
    return Math.round(list.reduce((n, t) => n + Math.min(100, (getElapsedRhythmTarget(t, now) / (t.targetValue || 1)) * 100), 0) / list.length);
  })();
  const current = CPAGES.find((x) => x.id === page)!;
  const hasRelation = !(relations.length === 1 && relations[0] === 'independence');

  const shareParts = (key: 'value' | 'seconds') => figures.filter((f) => f[key] > 0).map((f) => ({ name: f.title, v: f[key], label: key === 'seconds' ? formatDuration(f.seconds) : fmtN(f.value) + (f.unit ? ' ' + f.unit : '') }));

  const renderRelationBlock = (x: (typeof summaries)[number]) => (
    <View key={x.relation} style={s.card}>
      <Text style={s.k}>{RELATION_LABEL[x.relation].title === 'Indépendance' ? 'Sans relation' : RELATION_LABEL[x.relation].title}</Text>
      {x.relation === 'independence' ? (
        <View style={{ gap: 2 }}>
          {known.length ? <Text style={s.headline}>Meilleure : {[...known].sort((a, b) => (b.percent as number) - (a.percent as number))[0].title}</Text> : null}
          {known.length > 1 ? <Text style={s.sub}>À relancer : {[...known].sort((a, b) => (a.percent as number) - (b.percent as number))[0].title}</Text> : null}
        </View>
      ) : (
        <View style={{ gap: 2 }}>
          <Text style={s.headline}>{x.headline}</Text>
          {x.detail ? <Text style={s.sub}>{x.detail}</Text> : null}
        </View>
      )}
      {x.relation === 'contribution' && shareParts('value').length > 1 ? <StackShare parts={shareParts('value')} /> : null}
      {x.relation === 'total_time' && shareParts('seconds').length > 1 ? <StackShare parts={shareParts('seconds')} /> : null}
      {x.relation === 'regularity' ? <DayMatrix figures={figures} /> : null}
    </View>
  );

  const dashboard = (
    <>
      <View style={[s.card, s.heroRow]}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.k}>Réalisation totale</Text>
          <Text style={s.big}>{total == null ? '—' : `${total} %`}</Text>
          <Text style={s.sub}>{expected == null ? 'Aucun objectif à suivre' : `Attendu à ce jour : ${expected} %`}</Text>
        </View>
        {total != null ? <Ring value={total} size={84} /> : null}
      </View>
      {hasRelation || summaries.length ? summaries.filter((x) => hasRelation ? x.relation !== 'independence' : true).map(renderRelationBlock) : null}
      {warnings.map((w) => <Text key={w} style={s.error}>{w}</Text>)}
      <View style={s.card}>
        <Text style={s.k}>Réalisation totale · réel et attendu</Text>
        <TotalCurve members={members} executions={executions} />
      </View>
      <Text style={s.h3}>Ling de la combinaison</Text>
      <View style={[s.card, { paddingVertical: 4 }]}>
        {members.map((t, i) => (
          <Pressable key={t.id} accessibilityRole="button" accessibilityLabel={`Ouvrir ${t.title}`} onPress={() => router.push(dashboardRoute(t) as never)} style={s.member}>
            <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
              <Text numberOfLines={1} style={s.rowT}>{t.title}{hidden.includes(t.id) ? '  · masquée' : ''}</Text>
              <View style={s.track}><View style={[s.fill, { width: `${figures[i].percent ?? 0}%` }]} /></View>
            </View>
            <Text style={s.rowT}>{figures[i].percent == null ? '—' : `${figures[i].percent} %`}</Text>
            <Ionicons name="chevron-forward" size={16} color={p.textMuted} />
          </Pressable>
        ))}
      </View>
    </>
  );

  const calendar = (() => {
    const [y, m] = month.split('-').map(Number);
    const daysIn = new Date(y, m, 0).getDate();
    const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7;
    const sets = figures.map((f) => new Set(f.doneDays));
    const today = todayKey();
    const shift = (d: number) => { const dt = new Date(y, m - 1 + d, 1); setMonth(`${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`); };
    const monthLabel = new Date(y, m - 1, 1).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
    const cells: React.ReactNode[] = Array.from({ length: lead }, (_, i) => <View key={`l${i}`} style={s.calCell} />);
    for (let d = 1; d <= daysIn; d++) {
      const key = `${month}-${String(d).padStart(2, '0')}`;
      const n = sets.filter((x) => x.has(key)).length;
      const full = figures.length > 0 && n === figures.length;
      cells.push(
        <Pressable key={key} accessibilityRole="button" accessibilityLabel={key} onPress={() => setDay(key)} style={[s.calCell, s.calDay, full && s.calFull, key > today && { opacity: 0.4 }, day === key && s.calSel]}>
          <Text style={s.calNum}>{d}</Text>
          <View style={s.calDots}>{sets.map((x, i) => <View key={i} style={[s.calDot, x.has(key) && s.calDotOn]} />)}</View>
        </Pressable>,
      );
    }
    return (
      <>
        <View style={s.line}>
          <Pressable accessibilityRole="button" accessibilityLabel="Mois précédent" onPress={() => shift(-1)} style={s.ib}><Ionicons name="chevron-back" size={20} color={p.text} /></Pressable>
          <Text style={s.rowT}>{monthLabel}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Mois suivant" onPress={() => shift(1)} style={s.ib}><Ionicons name="chevron-forward" size={20} color={p.text} /></Pressable>
        </View>
        <View style={s.card}>
          <View style={s.calGrid}>{['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => <View key={i} style={s.calCell}><Text style={s.sub}>{d}</Text></View>)}{cells}</View>
          <Text style={s.sub}>Un point par Ling · jour entièrement fait en vert.</Text>
        </View>
        <Text style={s.h3}>{new Date(`${day}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}</Text>
        <View style={[s.card, { paddingVertical: 4 }]}>
          {members.map((t) => {
            const v = executions.filter((e) => e.taskId === t.id && e.date === day && e.status === 'done').reduce((n, e) => n + getExecutionEffectiveValue(e), 0);
            const did = executions.some((e) => e.taskId === t.id && e.date === day && e.status === 'done');
            return <View key={t.id} style={s.member}><Text numberOfLines={1} style={[s.rowT, { flex: 1 }]}>{t.title}</Text><Text style={[s.rowT, { color: did ? p.text : p.textMuted }]}>{did ? fmtN(v) : '—'}</Text></View>;
          })}
        </View>
      </>
    );
  })();

  const relationsPage = (
    <>
      <Text style={s.sub}>Sans relation, Ling suit déjà la réalisation totale. Une relation ajoute un bloc au tableau de bord.</Text>
      <View style={s.grid}>
        {RELATIONS.map((r) => {
          const on = r === 'independence' ? !hasRelation : relations.includes(r);
          return (
            <Pressable key={r} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => void patch({ relations: r === 'independence' ? ['independence'] : toggleRelation(relations.filter((x) => x !== 'independence'), r) })} style={[s.rel, on && s.relOn]}>
              <Text style={s.relT}>{on ? '✓ ' : ''}{r === 'independence' ? 'Aucune relation' : RELATION_LABEL[r].title}</Text>
              <Text style={s.relH}>{r === 'independence' ? 'Chaque Ling reste à part, % total suivi.' : RELATION_LABEL[r].hint}</Text>
            </Pressable>
          );
        })}
      </View>
      {relations.includes('performance') ? (
        <View style={s.card}>
          <Text style={s.k}>Ling de référence</Text>
          <View style={s.grid}>{members.map((t) => (
            <Pressable key={t.id} accessibilityRole="button" accessibilityState={{ selected: (combination.primaryTaskId ?? members[0]?.id) === t.id }} onPress={() => void patch({ primaryTaskId: t.id })} style={[s.rel, (combination.primaryTaskId ?? members[0]?.id) === t.id && s.relOn, { minHeight: 44 }]}><Text style={s.relT} numberOfLines={1}>{t.title}</Text></Pressable>
          ))}</View>
        </View>
      ) : null}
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
                    <Pressable key={t.id} accessibilityRole="button" accessibilityState={{ selected: f[key] === t.id }} onPress={() => void patch({ formula: { ...f, [key]: t.id } })} style={[s.rel, f[key] === t.id && s.relOn, { minHeight: 44 }]}>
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
                <Pressable key={op} accessibilityRole="button" accessibilityLabel={op} accessibilityState={{ selected: f.op === op }} onPress={() => void patch({ formula: { ...f, op } })} style={[s.rel, f.op === op && s.relOn, { minHeight: 44 }]}>
                  <Text style={[s.relT, { textAlign: 'center' }]}>{sign}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}
    </>
  );

  const lingsPage = (
    <>
      <View style={[s.card, { paddingVertical: 4 }]}>
        {members.map((t) => {
          const isHidden = hidden.includes(t.id);
          return (
            <View key={t.id} style={s.member}>
              <Pressable accessibilityRole="button" accessibilityLabel={`Ouvrir ${t.title}`} onPress={() => router.push(dashboardRoute(t) as never)} style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={s.rowT}>{t.title}</Text>
                <Text style={s.sub}>{isHidden ? 'Masquée de Mes Ling' : 'Visible dans Mes Ling'}</Text>
              </Pressable>
              <View style={{ alignItems: 'center' }}>
                <Switch accessibilityLabel={`Masquer ${t.title}`} value={isHidden} onValueChange={() => toggleHidden(t.id)} trackColor={{ true: p.primary, false: p.border }} />
                <Text style={[s.sub, { fontSize: 12 }]}>Masquer</Text>
              </View>
              {members.length > 1 ? (
                <Pressable accessibilityRole="button" accessibilityLabel={`Retirer ${t.title}`} hitSlop={8} onPress={() => Alert.alert('Retirer cette Ling ?', `${t.title} sort de la combinaison. Elle n’est pas supprimée.`, [{ text: 'Annuler', style: 'cancel' }, { text: 'Retirer', style: 'destructive', onPress: () => void detachCombinationMember(combination.id, t.id).catch((e) => setError(e instanceof Error ? e.message : 'Impossible.')) }])}>
                  <Ionicons name="close-circle-outline" size={22} color={p.textMuted} />
                </Pressable>
              ) : null}
            </View>
          );
        })}
      </View>
      <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/CombinedExecutionScreen', params: { ids: combination.memberIds.join(','), combinationId: combination.id, add: '1' } } as never)} style={s.addBtn}>
        <Text style={s.linkText}>+ Ajouter une Ling</Text>
      </Pressable>
      <Text style={s.sub}>Une Ling masquée n’apparaît plus dans Mes Ling : on la retrouve seulement ici. Une Ling non masquée garde partout son affichage habituel.</Text>
    </>
  );

  const paramsPage = (
    <>
      <Text style={s.k}>Nom</Text>
      <TextInput accessibilityLabel="Nom de la combinaison" value={name} onChangeText={setName} onBlur={() => { if (name.trim() && name.trim() !== combination.name) void patch({ name }); }} style={s.nameInput} />
      <Text style={s.k}>Description</Text>
      <TextInput accessibilityLabel="Description" value={description} onChangeText={setDescription} onBlur={() => { if (description.trim() !== (combination.description ?? '')) void patch({ description }); }} style={s.nameInput} />
      <View style={s.card}>
        <Text style={s.rowT}>Lancement</Text>
        <Text style={s.sub}>Comment on remplit les Ling de la combinaison.</Text>
        <View style={s.seg}>
          {([['simultaneous', 'En simultané'], ['sequential', 'L’un après l’autre']] as const).map(([k, label]) => (
            <Pressable key={k} accessibilityRole="button" accessibilityState={{ selected: (combination.launchMode ?? 'simultaneous') === k }} onPress={() => void patch({ launchMode: k })} style={[s.segItem, (combination.launchMode ?? 'simultaneous') === k && s.segOn]}>
              <Text style={[s.segText, (combination.launchMode ?? 'simultaneous') === k && { color: p.primaryText }]}>{label}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={s.sub}>Simultané : on peut commencer une Ling sans la finir et passer à une autre. Par défaut.</Text>
      </View>
      <View style={s.card}>
        <Text style={s.rowT}>Ling durée · liaison</Text>
        <Text style={s.sub}>Chrono, Nb chrono, Tracking time, Exécution.</Text>
        {([['auto', 'Fusion automatique', 'Elles démarrent dès « Lancer la combinaison ».'], ['manual', 'Fusion manuelle', 'Une fenêtre d’accueil : on choisit par laquelle commencer, puis « Commencer ».'], ['none', 'Sans liaison', 'Chacune se déclenche à part, comme les autres Ling.']] as const).map(([k, label, hint]) => {
          const on = (combination.timerLink ?? ((combination.timerMode ?? 'fusion') === 'fusion' ? 'auto' : 'none')) === k;
          return (
            <Pressable key={k} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => void patch({ timerLink: k })} style={s.optRow}>
              <View style={[s.radio, on && s.radioOn]} />
              <View style={{ flex: 1 }}><Text style={s.rowT}>{label}</Text><Text style={s.sub}>{hint}</Text></View>
            </Pressable>
          );
        })}
      </View>
      <Pressable accessibilityRole="button" onPress={() => Alert.alert('Supprimer la combinaison ?', 'Les Ling qu’elle contient restent intactes.', [{ text: 'Annuler', style: 'cancel' }, { text: 'Supprimer', style: 'destructive', onPress: () => void deleteCombination(combination.id).then(() => router.back()).catch((e) => setError(e instanceof Error ? e.message : 'Suppression impossible.')) }])} style={s.addBtn}>
        <Text style={[s.linkText, { color: p.danger }]}>Supprimer la combinaison (les Ling restent)</Text>
      </Pressable>
    </>
  );

  return (
    <View style={[s.root, { paddingTop: Math.max(insets.top, 8) }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={{ paddingHorizontal: 14 }}>
        <ScreenBar title={combination.name} subtitle={`Combinaison · ${members.length} Ling`} onBack={() => router.back()} pill={current.short} onPill={() => setMenu(true)} onOptions={() => setMenu(true)} />
      </View>
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {page === 'dashboard' ? dashboard : null}
        {page === 'calendar' ? calendar : null}
        {page === 'relations' ? relationsPage : null}
        {page === 'lings' ? lingsPage : null}
        {page === 'params' ? paramsPage : null}
        {error ? <Text style={s.error}>{error}</Text> : null}
      </ScrollView>
      {page === 'dashboard' ? (
        <View style={[s.cta, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/CombinedExecutionScreen', params: { ids: combination.memberIds.join(','), combinationId: combination.id } } as never)} style={s.ctaBtn}><Text style={s.ctaText}>Lancer la combinaison</Text></Pressable>
        </View>
      ) : null}
      <OptionsSheet visible={menu} onClose={() => setMenu(false)} title="Cette combinaison">
        {CPAGES.slice(0, 2).map((x) => <OptionLink key={x.id} icon={x.icon} label={x.label} hint={x.id === page ? 'Page affichée' : undefined} onPress={() => { setPage(x.id); setMenu(false); }} />)}
        <OptionLink icon="time-outline" label="Historique" onPress={() => { setMenu(false); router.push({ pathname: '/CombinationHistoryScreen', params: { combinationId: combination.id } } as never); }} />
        <OptionLink icon="document-text-outline" label="Rapports" onPress={() => { setMenu(false); router.push({ pathname: '/CombinationReportsScreen', params: { combinationId: combination.id } } as never); }} />
        {CPAGES.slice(2).map((x) => <OptionLink key={x.id} icon={x.icon} label={x.label} hint={x.id === page ? 'Page affichée' : undefined} onPress={() => { setPage(x.id); setMenu(false); }} />)}
      </OptionsSheet>
    </View>
  );
}

const s = StyleSheet.create({
  seg: { backgroundColor: p.surfaceSecondary, borderRadius: 12, flexDirection: 'row', gap: 4, padding: 4 },
  segItem: { alignItems: 'center', borderRadius: 9, flex: 1, justifyContent: 'center', minHeight: 40 },
  segOn: { backgroundColor: p.primary },
  segText: { color: p.text, fontSize: 13, fontWeight: '800' },
  optRow: { alignItems: 'flex-start', borderTopColor: p.border, borderTopWidth: StyleSheet.hairlineWidth, flexDirection: 'row', gap: 10, paddingVertical: 10 },
  radio: { borderColor: p.border, borderRadius: 10, borderWidth: 2, height: 20, marginTop: 2, width: 20 },
  radioOn: { backgroundColor: p.primary, borderColor: p.primary },
  big: { color: p.text, fontSize: 28, fontWeight: '800' },
  heroRow: { alignItems: 'center', flexDirection: 'row', gap: 12 },
  bold: { color: p.text, fontWeight: '800' },
  stack: { borderRadius: 8, flexDirection: 'row', height: 16, overflow: 'hidden' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  legendItem: { alignItems: 'center', flexDirection: 'row', gap: 4 },
  dot: { borderRadius: 5, height: 9, width: 9 },
  mxRow: { alignItems: 'center', flexDirection: 'row', gap: 3 },
  mxLabel: { color: p.textMuted, fontSize: 12, width: 62 },
  mxCell: { backgroundColor: p.surfaceSecondary, borderRadius: 4, flex: 1, height: 14 },
  mxOn: { backgroundColor: p.success },
  mxAll: { borderColor: p.primary, borderWidth: 1.5 },
  calGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  calCell: { alignItems: 'center', padding: 2, width: '14.2857%' },
  calDay: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 9, borderWidth: 1, gap: 3, marginVertical: 2, paddingVertical: 4 },
  calFull: { backgroundColor: p.successContainer ?? p.primaryContainer },
  calSel: { borderColor: p.primary, borderWidth: 2 },
  calNum: { color: p.text, fontSize: 12, fontWeight: '800' },
  calDots: { flexDirection: 'row', gap: 2 },
  calDot: { backgroundColor: p.border, borderRadius: 3, height: 6, width: 6 },
  calDotOn: { backgroundColor: p.success },
  addBtn: { alignItems: 'center', justifyContent: 'center', minHeight: 48 },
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
  card: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 22, borderWidth: 1, gap: 8, padding: 14, ...cardLook(1) },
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
