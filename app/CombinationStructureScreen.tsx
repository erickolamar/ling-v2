import { supportedCollectiveFormula } from '@/utils/collectiveReport';
import { executionRoute } from '@/utils/executionNavigation';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Modal, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  addCombinationRelationV2,
  saveCombinationSessionValues,
  deleteCombinationRelationV2,
  migrateCombinationToV2,
  startCombinationSession,
  subscribeCombinationMembersV2,
  subscribeCombinationRelationsV2,
  subscribeCombinationSessionsV2,
} from '@/services/combinationsV2Service';
import { subscribeAllExecutions, subscribeTasks } from '@/services/tasksService';
import { useAuth } from '@/providers/AuthProvider';
import { activePalette as p } from '@/utils/activePalette';
import { validateRelationUnits, validateRelations, type CombinationMemberV2, type CombinationRelationV2, type CombinationSessionV2 } from '@/utils/reformV2';
import { getTrackingTypeLabel, type Execution, type Task } from '@/utils/types';

import { cardLook } from '@/components/kit/elevation';
const RELATION_LABEL: Record<string, string> = {
  independence: 'Indépendance',
  contribution: 'Contribution',
  calculation: 'Calcul',
  performance: 'Performance',
  fusion: 'Fusion',
  sequence: 'Déroulement',
};

export default function CombinationStructureScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { combinationId } = useLocalSearchParams<{ combinationId?: string }>();
  const [members, setMembers] = useState<CombinationMemberV2[]>([]);
  const [relations, setRelations] = useState<CombinationRelationV2[]>([]);
  const [sessions, setSessions] = useState<CombinationSessionV2[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [loading, setLoading] = useState(true);
  const [migrating, setMigrating] = useState(false);
  const [working, setWorking] = useState(false);
  const [relationOpen, setRelationOpen] = useState(false);
  const [relationType, setRelationType] = useState<CombinationRelationV2['type']>('independence');
  const [relationSource, setRelationSource] = useState('');
  const [relationTarget, setRelationTarget] = useState('');
  const [relationFormula, setRelationFormula] = useState('');
  const [weight, setWeight] = useState('1');
  const [relationEvent, setRelationEvent] = useState<'start' | 'end' | 'pause' | 'cancel'>('end');
  const [savingRelation, setSavingRelation] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});
  const [savingSession, setSavingSession] = useState(false);

  useEffect(() => {
    if (!combinationId) return undefined;
    const stopMembers = subscribeCombinationMembersV2(combinationId, setMembers, () => setLoading(false));
    const stopRelations = subscribeCombinationRelationsV2(combinationId, setRelations, () => undefined);
    const stopSessions = subscribeCombinationSessionsV2(combinationId, setSessions, () => undefined);
    const stopTasks = subscribeTasks(setTasks, () => undefined, false, true);
    const stopExecutions = subscribeAllExecutions(setExecutions, () => undefined);
    const timer = setTimeout(() => setLoading(false), 1500);
    return () => {
      clearTimeout(timer);
      stopMembers();
      stopRelations();
      stopSessions();
      stopTasks();
      stopExecutions();
    };
  }, [combinationId]);

  const memberTasks = useMemo(() => members
    .map((member) => ({ member, task: tasks.find((task) => task.id === member.taskId) }))
    .filter((row): row is { member: CombinationMemberV2; task: Task } => Boolean(row.task)), [members, tasks]);

  const activeSession = sessions.find((session) => session.status === 'active' && session.actorId === user?.uid);
  const manualValue = (task: Task) => task.trackingType === 'counter' || task.trackingType === 'execution' ||
    (task.trackingType === 'valeur_simple' && (!task.valueConfig.valueEntryMode || task.valueConfig.valueEntryMode === 'realized'));

  const migrate = async () => {
    if (!combinationId || migrating) return;
    setMigrating(true);
    try {
      await Promise.race([
        migrateCombinationToV2(combinationId),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Migration trop longue. Vérifiez Firestore avant de réessayer.')), 15000)),
      ]);
      Alert.alert('Structure V2 prête', 'Les membres et relations par défaut ont été créés.');
    } catch (error) {
      Alert.alert('Migration impossible', error instanceof Error ? error.message : 'Réessayez.');
    } finally {
      setMigrating(false);
    }
  };

  const startSession = async () => {
    if (!combinationId || !user || working) return;
    setWorking(true);
    try {
      await startCombinationSession(combinationId, user.uid);
    } catch (error) {
      Alert.alert('Session impossible', error instanceof Error ? error.message : 'Réessayez.');
    } finally {
      setWorking(false);
    }
  };

  const finishSession = async () => {
    if (!combinationId || !activeSession || savingSession) return;
    setSavingSession(true);
    try {
      const entries: Record<string, number> = {};
      for (const { task, member } of memberTasks) {
        if (!manualValue(task) || relations.some((relation) => relation.type === 'fusion' && (relation.targetTaskId ?? relation.sourceTaskId) === task.id)) continue;
        const raw = values[task.id]?.replace(',', '.').trim();
        if (!raw) {
          if (member.required && !executions.some((row) => row.sessionId === activeSession.id && row.taskId === task.id)) {
            throw new Error('Renseignez ' + task.title + ' avant de clôturer.');
          }
          continue;
        }
        const value = Number(raw);
        if (!Number.isFinite(value) || (task.trackingType === 'execution' && value !== 0 && value !== 1)) {
          throw new Error(task.trackingType === 'execution' ? 'Utilisez 0 ou 1 pour ' + task.title : 'Valeur incorrecte pour ' + task.title);
        }
        entries[task.id] = value;
      }
      await saveCombinationSessionValues(combinationId, activeSession, entries);
      setValues({});
    } catch (error) {
      Alert.alert('Enregistrement impossible', error instanceof Error ? error.message : 'Réessayez.');
    } finally {
      setSavingSession(false);
    }
  };

  const saveRelation = async () => {
    if (!combinationId || !relationSource || savingRelation) return;
    if (relationType === 'fusion') {
      const target = tasks.find((task) => task.id === (relationTarget || relationSource));
      const capturesTime = target?.trackingType === 'chronometer' || (target?.trackingType === 'simple' && target.valueConfig.intervalMode === 'time');
      if ((relationEvent !== 'start' && relationEvent !== 'end') || (target?.trackingType !== 'execution' && !(relationEvent === 'end' && capturesTime))) {
        Alert.alert('Fusion indisponible', 'Le démarrage peut confirmer une Exécution. La clôture peut aussi enregistrer une durée.'); return;
      }
    }
    if (relationType === 'calculation' && (!relationTarget || !supportedCollectiveFormula(relationFormula))) {
      Alert.alert('Formule à préciser', 'Choisissez deux Ling et une expression a+b, a−b, a/b ou (a−b)/a.'); return;
    }
    if (relationType === 'performance' && (!(Number(weight.replace(',', '.')) > 0) || !Number.isFinite(Number(weight.replace(',', '.'))))) {
      Alert.alert('Poids invalide', 'Saisissez un nombre supérieur à zéro.'); return;
    }
    const candidate: CombinationRelationV2 = {
      id: 'new',
      combinationId,
      sourceTaskId: relationSource,
      ...(relationTarget ? { targetTaskId: relationTarget } : {}),
      type: relationType,
      ...(relationType === 'calculation' ? { formula: relationFormula } : {}),
      ...(relationType === 'fusion' ? { eventMode: relationEvent } : {}),
      version: 1,
    };
    const issues = [
      ...validateRelations(members, [...relations, candidate]),
      ...validateRelationUnits(tasks, [...relations, candidate]),
    ];
    if (issues.length) {
      Alert.alert('Relation invalide', issues.join('\n'));
      return;
    }
    setSavingRelation(true);
    try {
      await addCombinationRelationV2(combinationId, {
        sourceTaskId: relationSource,
        ...(relationTarget ? { targetTaskId: relationTarget } : {}),
        type: relationType,
        ...(relationType === 'calculation' ? { formula: relationFormula } : {}),
        ...(relationType === 'fusion' ? { eventMode: relationEvent } : {}),
        ...(relationType === 'performance' ? { weight: Number(weight.replace(',', '.')) } : {}),
      });
      setRelationOpen(false);
      setRelationFormula('');
      setRelationTarget('');
    } catch (error) {
      Alert.alert('Relation impossible', error instanceof Error ? error.message : 'Réessayez.');
    } finally {
      setSavingRelation(false);
    }
  };

  if (!combinationId) return null;

  return (
    <View style={[styles.root, { paddingTop: Math.max(insets.top, 10) }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.back}><Ionicons name="chevron-back" size={22} color={p.text} /></Pressable>
        <View style={{ flex: 1 }}><Text style={styles.eyebrow}>STRUCTURE V2</Text><Text style={styles.title}>Combinaison</Text></View>
      </View>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {loading ? <ActivityIndicator color={p.primary} /> : null}

        {!members.length ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Structure non migrée</Text>
            <Text style={styles.helper}>Les membres et relations de cette combinaison n’ont pas encore été convertis. La migration conserve les Ling et leurs historiques.</Text>
            <Pressable onPress={() => void migrate()} disabled={migrating} style={styles.primary}>
              {migrating ? <ActivityIndicator color={p.background} /> : <Text style={styles.primaryText}>Migrer cette combinaison</Text>}
            </Pressable>
          </View>
        ) : (
          <>
            <View style={styles.hero}>
              <Text style={styles.heroValue}>{memberTasks.length}</Text>
              <Text style={styles.heroLabel}>sous-Ling · {relations.length} relation(s)</Text>
              <Text style={styles.heroHint}>Les résultats détaillés se trouvent dans les rapports consolidés.</Text>
            </View>

            <Text style={styles.section}>SOUS-LING</Text>
            {memberTasks.map(({ member, task }) => (
              <View key={member.id} style={styles.row}>
                <View style={styles.rowIndex}><Text style={styles.rowIndexText}>{member.order + 1}</Text></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{task.title}</Text>
                  <Text style={styles.rowMeta}>{getTrackingTypeLabel(task.trackingType)} · {member.role === 'primary' ? 'principale' : 'membre'}</Text>
                </View>
                <Pressable onPress={() => router.push({ pathname: '/TaskDetailParamScreen', params: { taskId: task.id, tab: 'graphs' } } as never)}><Ionicons name="chevron-forward" size={15} color={p.textMuted} /></Pressable>
              </View>
            ))}

            <View style={styles.sectionHeader}>
              <Text style={styles.section}>RELATIONS</Text>
              <Pressable onPress={() => { setRelationSource(memberTasks[0]?.task.id ?? ''); setRelationOpen(true); }} style={styles.addRelation}>
                <Text style={styles.addRelationText}>+ Relation</Text>
              </Pressable>
            </View>
            {relations.length ? relations.map((relation) => (
              <View key={relation.id} style={styles.row}>
                <Ionicons name="git-branch-outline" size={16} color={p.primary} />
                <View style={{ flex: 1 }}><Text style={styles.rowTitle}>{RELATION_LABEL[relation.type] ?? relation.type}</Text><Text style={styles.rowMeta}>{relation.sourceTaskId.slice(0, 8)} → {relation.targetTaskId?.slice(0, 8) ?? 'toutes'}</Text></View>
                <Pressable onPress={() => void deleteCombinationRelationV2(combinationId, relation.id).catch(() => undefined)} hitSlop={8}><Ionicons name="trash-outline" size={14} color={p.textMuted} /></Pressable>
              </View>
            )) : <Text style={styles.helper}>Aucune relation explicite : indépendance par défaut.</Text>}

            <Text style={styles.section}>SESSION</Text>
            {activeSession ? (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Session active</Text>
                <Text style={styles.helper}>Démarrée le {new Date(activeSession.startedAt).toLocaleString('fr-FR')}</Text>
                {memberTasks.map(({ task }) => (
                  <View key={`session-${task.id}`} style={styles.sessionValueRow}>
                    <Text style={styles.sessionValueLabel} numberOfLines={1}>{task.title}</Text>
                    {relations.some((relation) => relation.type === 'fusion' && (relation.targetTaskId ?? relation.sourceTaskId) === task.id) ?
                      <Text style={styles.helper}>Réalisée par la session</Text> : manualValue(task) ? <TextInput
                      accessibilityLabel={'Valeur de ' + task.title}
                      value={values[task.id] ?? ''}
                      onChangeText={(value) => setValues((current) => ({ ...current, [task.id]: value }))}
                      placeholder="Valeur"
                      placeholderTextColor={p.textMuted}
                      keyboardType="decimal-pad"
                      style={styles.sessionInput}
                    /> : <Pressable accessibilityRole="button" onPress={() => router.push(executionRoute(task, { openExecution: true }) as never)}>
                      <Text style={styles.addRelationText}>Ouvrir la saisie</Text>
                    </Pressable>}
                  </View>
                ))}
                <Pressable
                  onPress={() => void finishSession()}
                  disabled={savingSession}
                  style={styles.primary}
                >
                  {savingSession ? <ActivityIndicator color={p.background} /> : <Text style={styles.primaryText}>Terminer et enregistrer</Text>}
                </Pressable>
              </View>
            ) : (
              <Pressable onPress={() => void startSession()} disabled={working} style={styles.primary}>
                {working ? <ActivityIndicator color={p.background} /> : <><Ionicons name="play" size={16} color={p.background} /><Text style={styles.primaryText}>Commencer une session commune</Text></>}
              </Pressable>
            )}

            {sessions.length ? <Text style={styles.helper}>{sessions.length} session(s) enregistrée(s).</Text> : null}
          </>
        )}
      </ScrollView>

      <Modal visible={relationOpen} transparent animationType="slide" onRequestClose={() => setRelationOpen(false)}>
        <View style={styles.overlay}>
          <Pressable style={styles.backdrop} onPress={() => setRelationOpen(false)} />
          <ScrollView style={styles.sheet} contentContainerStyle={{ gap: 8 }} showsVerticalScrollIndicator={false}>
            <View style={styles.handle} />
            <Text style={styles.sheetTitle}>Ajouter une relation</Text>
            <Text style={styles.helper}>Une combinaison peut avoir plusieurs relations indépendantes.</Text>
            <Text style={styles.fieldLabel}>Type</Text>
            <View style={styles.chipRow}>
              {(['independence', 'contribution', 'performance', 'calculation', 'fusion', 'sequence'] as const).map((type) => (
                <Pressable key={type} onPress={() => setRelationType(type)} style={[styles.chip, relationType === type && styles.chipActive]}>
                  <Text style={[styles.chipText, relationType === type && styles.chipTextActive]}>{RELATION_LABEL[type]}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.fieldLabel}>Source</Text>
            <View style={styles.chipRow}>
              {memberTasks.map(({ task }) => (
                <Pressable key={`src-${task.id}`} onPress={() => setRelationSource(task.id)} style={[styles.chip, relationSource === task.id && styles.chipActive]}>
                  <Text style={[styles.chipText, relationSource === task.id && styles.chipTextActive]} numberOfLines={1}>{task.title}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.fieldLabel}>Cible éventuelle</Text>
            <View style={styles.chipRow}>
              <Pressable onPress={() => setRelationTarget('')} style={[styles.chip, !relationTarget && styles.chipActive]}><Text style={[styles.chipText, !relationTarget && styles.chipTextActive]}>Aucune</Text></Pressable>
              {memberTasks.filter(({ task }) => task.id !== relationSource).map(({ task }) => (
                <Pressable key={`target-${task.id}`} onPress={() => setRelationTarget(task.id)} style={[styles.chip, relationTarget === task.id && styles.chipActive]}>
                  <Text style={[styles.chipText, relationTarget === task.id && styles.chipTextActive]} numberOfLines={1}>{task.title}</Text>
                </Pressable>
              ))}
            </View>
            {relationType === 'calculation' ? (
              <>
                <Text style={styles.fieldLabel}>Formule</Text>
                <TextInput value={relationFormula} onChangeText={setRelationFormula} placeholder="Ex. a - b" placeholderTextColor={p.textMuted} style={styles.input} />
              </>
            ) : null}
            {relationType === 'performance' ? <TextInput accessibilityLabel="Poids de la Ling" value={weight} onChangeText={setWeight}
              keyboardType="decimal-pad" placeholder="Poids" style={styles.input} /> : null}
            {relationType === 'fusion' ? (
              <>
                <Text style={styles.fieldLabel}>Événement déclencheur</Text>
                <View style={styles.chipRow}>
                  {(['start', 'end'] as const).map((event) => (
                    <Pressable key={event} onPress={() => setRelationEvent(event)} style={[styles.chip, relationEvent === event && styles.chipActive]}>
                      <Text style={[styles.chipText, relationEvent === event && styles.chipTextActive]}>{event === 'start' ? 'Démarrage' : 'Clôture'}</Text>
                    </Pressable>
                  ))}
                </View>
              </>
            ) : null}
            <Pressable onPress={() => void saveRelation()} disabled={savingRelation || !relationSource} style={styles.primary}>
              {savingRelation ? <ActivityIndicator color={p.background} /> : <Text style={styles.primaryText}>Enregistrer la relation</Text>}
            </Pressable>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  sessionValueRow: { alignItems: 'center', flexDirection: 'row', gap: 6, marginTop: 2 },
  sessionValueLabel: { color: p.textSecondary, flex: 1, fontSize: 12 },
  sessionInput: { backgroundColor: p.surfaceSecondary, borderColor: p.border, borderRadius: 7, borderWidth: 1, color: p.text, fontSize: 20, height: 60, paddingHorizontal: 8, width: 92, fontWeight: '700', },

  sectionHeader: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  addRelation: { paddingHorizontal: 4, paddingVertical: 2 },
  addRelationText: { color: p.primary, fontSize: 12, fontWeight: '800' },
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.65)' },
  sheet: { backgroundColor: p.background, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '85%', padding: 16, paddingBottom: 26 },
  handle: { alignSelf: 'center', backgroundColor: p.border, borderRadius: 99, height: 4, marginBottom: 8, width: 36 },
  sheetTitle: { color: p.text, fontSize: 17, fontWeight: '900' },
  fieldLabel: { color: p.textMuted, fontSize: 12, fontWeight: '800', marginTop: 3 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  chip: { backgroundColor: p.surfaceSecondary, borderColor: p.border, borderRadius: 99, borderWidth: 1, maxWidth: 180, paddingHorizontal: 8, paddingVertical: 5 },
  chipActive: { backgroundColor: p.primary, borderColor: p.primary },
  chipText: { color: p.textMuted, fontSize: 12, fontWeight: '700' },
  chipTextActive: { color: p.background },
  input: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 8, borderWidth: 1, color: p.text, fontSize: 20, height: 60, paddingHorizontal: 9, fontWeight: '700', },

  root: { backgroundColor: p.background, flex: 1 },
  header: { alignItems: 'center', flexDirection: 'row', gap: 6, paddingHorizontal: 12, paddingBottom: 8 },
  back: { alignItems: 'center', height: 38, justifyContent: 'center', width: 38 },
  eyebrow: { color: p.primary, fontSize: 12, fontWeight: '900', letterSpacing: 1 },
  title: { color: p.text, fontSize: 19, fontWeight: '900', marginTop: 1 },
  content: { gap: 9, padding: 16, paddingBottom: 30 },
  hero: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 14, borderWidth: 1, padding: 12, ...cardLook(1) },
  heroValue: { color: p.text, fontSize: 28, fontWeight: '900' },
  heroLabel: { color: p.textSecondary, fontSize: 12, marginTop: 1 },
  heroHint: { color: p.textMuted, fontSize: 12, marginTop: 4 },
  section: { color: p.primary, fontSize: 12, fontWeight: '900', letterSpacing: 0.8, marginTop: 3 },
  row: { alignItems: 'center', backgroundColor: p.surface, borderColor: p.border, borderRadius: 9, borderWidth: 1, flexDirection: 'row', gap: 7, padding: 9 },
  rowIndex: { alignItems: 'center', backgroundColor: p.primaryContainer, borderRadius: 6, height: 24, justifyContent: 'center', width: 24 },
  rowIndexText: { color: p.primary, fontSize: 12, fontWeight: '900' },
  rowTitle: { color: p.text, fontSize: 12, fontWeight: '800' },
  rowMeta: { color: p.textMuted, fontSize: 12, marginTop: 1 },
  card: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 11, borderWidth: 1, gap: 6, padding: 10 },
  cardTitle: { color: p.text, fontSize: 12, fontWeight: '900' },
  helper: { color: p.textMuted, fontSize: 12, lineHeight: 16 },
  primary: { alignItems: 'center', backgroundColor: p.primary, borderRadius: 9, flexDirection: 'row', gap: 5, height: 42, justifyContent: 'center', marginTop: 3 },
  primaryText: { color: p.background, fontSize: 12, fontWeight: '900' },
});
