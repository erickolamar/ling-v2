import { FocusButton, FocusGrid } from '@/components/FocusLayout';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { subscribeCombinations } from '@/services/combinationsService';
import { subscribeGroupById, subscribeGroupMembers } from '@/services/groupsService';
import { subscribeAllExecutions, subscribeTasks } from '@/services/tasksService';
import { activePalette } from '@/utils/activePalette';
import { computeGroupDiscipline } from '@/utils/groupDiscipline';
import type { Combination, Execution, Group, GroupMember, Task } from '@/utils/types';

import { cardLook } from '@/components/kit/elevation';
const TEMPLATES = [
  ['essential', 'Essentiel'],
  ['individual', 'Individuel'],
  ['collective', 'Collectif'],
  ['comparative', 'Comparatif'],
  ['competition', 'Compétition'],
  ['supervision', 'Supervision'],
] as const;
type Template = (typeof TEMPLATES)[number][0];

export default function GroupReportScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { groupId } = useLocalSearchParams<{ groupId?: string }>();
  const [group, setGroup] = useState<Group | null>(null);
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [combinations, setCombinations] = useState<Combination[]>([]);
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [loading, setLoading] = useState(true);
  const [template, setTemplate] = useState<Template>('essential');

  useEffect(() => {
    if (!groupId) {
      setLoading(false);
      return undefined;
    }
    const stopGroup = subscribeGroupById(groupId, (row) => {
      setGroup(row);
      setLoading(false);
    });
    const stopMembers = subscribeGroupMembers(groupId, setMembers);
    const stopTasks = subscribeTasks(setTasks);
    const stopCombinations = subscribeCombinations(setCombinations);
    const stopExecutions = subscribeAllExecutions(setExecutions);
    return () => {
      stopGroup();
      stopMembers();
      stopTasks();
      stopCombinations();
      stopExecutions();
    };
  }, [groupId]);

  const discipline = useMemo(
    () =>
      group
        ? computeGroupDiscipline({
            group,
            members,
            tasks,
            combination: combinations.find((item) => item.id === group.combinationId),
            executions,
          })
        : null,
    [combinations, executions, group, members, tasks],
  );

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={activePalette.primary} />
      </View>
    );
  }
  if (!group || !discipline) {
    return (
      <View style={styles.center}>
        <Text style={{ color: activePalette.textSecondary }}>Groupe introuvable.</Text>
      </View>
    );
  }

  return (
    <View style={[styles.root, { paddingTop: Math.max(insets.top, 8) }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.headerButton}>
          <Ionicons name="chevron-back" size={22} color={activePalette.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Rapport du groupe</Text>
          <Text style={styles.headerMeta}>{group.name}</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]} showsVerticalScrollIndicator={false}>
        <FocusGrid items={TEMPLATES} itemKey={([value]) => value} label="Pages des modèles de rapport"
          renderItem={([value,label]) => <FocusButton label={label} primary={template === value} onPress={() => setTemplate(value)} />}
        />

        <View style={styles.hero}>
          <Text style={styles.eyebrow}>SYNTHÈSE · {TEMPLATES.find(([value]) => value === template)?.[1]?.toUpperCase()}</Text>
          <Text style={styles.heroValue}>{discipline.received}/{discipline.expected}</Text>
          <Text style={styles.heroLabel}>rapports reçus / attendus</Text>
          <Text style={styles.heroHint}>{discipline.totalValue.toLocaleString('fr-FR')} valeur descriptive cumulée</Text>
        </View>

        <View style={styles.rubricCard}>
          <Text style={styles.rubricIndex}>01</Text>
          <Text style={styles.rubricTitle}>Réalisé dans la période</Text>
          <Text style={styles.text}>{discipline.received} rapport(s) sur {discipline.activeMembers.length} membre(s) actif(s).</Text>
        </View>

        <View style={styles.rubricCard}>
          <Text style={styles.rubricIndex}>02</Text>
          <Text style={styles.rubricTitle}>Cumul</Text>
          <View style={styles.row}><Text style={styles.label}>Valeur descriptive</Text><Text style={styles.value}>{discipline.totalValue.toLocaleString('fr-FR')}</Text></View>
          <View style={styles.row}><Text style={styles.label}>Contributeurs</Text><Text style={styles.value}>{discipline.perMember.filter((item) => item.received > 0).length}</Text></View>
        </View>

        <View style={styles.rubricCard}>
          <Text style={styles.rubricIndex}>03</Text>
          <Text style={styles.rubricTitle}>Rythme et discipline</Text>
          <View style={styles.row}><Text style={styles.label}>Exécution</Text><Text style={styles.value}>{discipline.performance != null ? `${discipline.performance} %` : 'Non applicable'}</Text></View>
          <View style={styles.row}><Text style={styles.label}>Ponctualité</Text><Text style={styles.value}>{discipline.punctuality != null ? `${discipline.punctuality} %` : 'Non applicable'}</Text></View>
          <View style={styles.row}><Text style={styles.label}>À temps / tolérance / retard</Text><Text style={styles.value}>{discipline.onTime} / {discipline.inTolerance} / {discipline.late}</Text></View>
          <View style={styles.row}><Text style={styles.label}>Manquants</Text><Text style={[styles.value, { color: activePalette.danger }]}>{discipline.missing}</Text></View>
        </View>

        <View style={styles.rubricCard}>
          <Text style={styles.rubricIndex}>04</Text>
          <Text style={styles.rubricTitle}>Détail des contributions</Text>
          {discipline.perMember.map((item) => (
            <View key={item.member.id} style={styles.row}>
              <Text style={styles.label} numberOfLines={1}>{item.member.displayName || item.member.email}</Text>
              <Text style={styles.value}>{item.received} · {item.performance != null ? `${item.performance} %` : '—'}</Text>
            </View>
          ))}
        </View>

        {template === 'comparative' || template === 'competition' ? (
          <View style={styles.rubricCard}>
            <Text style={styles.rubricIndex}>05</Text>
            <Text style={styles.rubricTitle}>{template === 'competition' ? 'Classement facultatif' : 'Comparaison'}</Text>
            {[...discipline.perMember]
              .sort((a, b) => (b.performance ?? -1) - (a.performance ?? -1))
              .map((item, index) => (
                <View key={item.member.id} style={styles.row}>
                  <Text style={styles.label}>{index + 1}. {item.member.displayName || item.member.email}</Text>
                  <Text style={styles.value}>{item.performance != null ? `${item.performance} %` : '—'}</Text>
                </View>
              ))}
            {!group.rankingEnabled ? <Text style={styles.hint}>Classement désactivé dans les paramètres du groupe.</Text> : null}
          </View>
        ) : null}

        {template === 'supervision' ? (
          <View style={styles.attentionCard}>
            <Text style={styles.rubricTitle}>Mon attention</Text>
            {discipline.attention.length === 0 ? (
              <Text style={styles.text}>Aucune situation critique.</Text>
            ) : (
              discipline.attention.map((item) => (
                <Text key={item.member.id} style={styles.text}>
                  {item.member.displayName || item.member.email} · aucun rapport sur la période
                </Text>
              ))
            )}
          </View>
        ) : null}

        <View style={styles.rubricCard}>
          <Text style={styles.rubricIndex}>05</Text>
          <Text style={styles.rubricTitle}>Observations</Text>
          <Text style={styles.text}>{group.description || 'Aucune observation globale enregistrée.'}</Text>
        </View>

        <Pressable
          onPress={async () => {
            const summary = `${group.name} — ${discipline.received}/${discipline.expected} rapports, exécution ${discipline.performance ?? 0} %, ponctualité ${discipline.punctuality ?? 0} %.`;
            try {
              if (typeof navigator !== 'undefined' && navigator.clipboard) {
                await navigator.clipboard.writeText(summary);
              }
            } catch {
              // ignore
            }
          }}
          style={styles.shareButton}
        >
          <Ionicons name="share-outline" size={17} color={activePalette.primaryText} />
          <Text style={styles.shareText}>Partager la synthèse</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: activePalette.background, flex: 1 },
  center: { alignItems: 'center', backgroundColor: activePalette.background, flex: 1, justifyContent: 'center' },
  header: { alignItems: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 10 },
  headerButton: { alignItems: 'center', height: 42, justifyContent: 'center', width: 42 },
  headerTitle: { color: activePalette.text, fontSize: 18, fontWeight: '800' },
  headerMeta: { color: activePalette.textSecondary, fontSize: 12, marginTop: 1 },
  content: { gap: 9, paddingHorizontal: 16, paddingTop: 6 },
  templates: { gap: 6, paddingVertical: 2 },
  templateChip: { borderColor: activePalette.border, borderRadius: 99, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 5 },
  templateChipActive: { backgroundColor: activePalette.primaryContainer, borderColor: activePalette.primary },
  templateText: { color: activePalette.textSecondary, fontSize: 12 },
  templateTextActive: { color: activePalette.primary, fontWeight: '800' },
  hero: { backgroundColor: activePalette.primaryContainer, borderColor: activePalette.border, borderRadius: 16, borderWidth: 1, padding: 14 },
  eyebrow: { color: activePalette.primary, fontSize: 12, fontWeight: '800', letterSpacing: 1.5 },
  heroValue: { color: activePalette.text, fontSize: 34, fontWeight: '900', marginTop: 3 },
  heroLabel: { color: activePalette.textSecondary, fontSize: 12 },
  heroHint: { color: activePalette.textMuted, fontSize: 12, marginTop: 5 },
  rubricCard: { backgroundColor: activePalette.surface, borderColor: activePalette.border, borderRadius: 13, borderWidth: 1, gap: 7, padding: 12, ...cardLook(1) },
  rubricIndex: { color: activePalette.primary, fontSize: 12, fontWeight: '800' },
  rubricTitle: { color: activePalette.text, fontSize: 14, fontWeight: '800' },
  text: { color: activePalette.textSecondary, fontSize: 12, lineHeight: 16 },
  row: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', gap: 8, minHeight: 25 },
  label: { color: activePalette.textSecondary, flex: 1, fontSize: 12 },
  value: { color: activePalette.text, fontSize: 12, fontWeight: '800' },
  hint: { color: activePalette.textMuted, fontSize: 12, marginTop: 5 },
  attentionCard: { backgroundColor: activePalette.primaryContainer, borderColor: activePalette.primary, borderRadius: 13, borderWidth: 1, gap: 5, padding: 12 },
  shareButton: { alignItems: 'center', backgroundColor: activePalette.primary, borderRadius: 12, flexDirection: 'row', gap: 7, height: 48, justifyContent: 'center', marginTop: 4 },
  shareText: { color: activePalette.primaryText, fontSize: 12, fontWeight: '800' },
});
