import { Ionicons } from '@expo/vector-icons';
import { DateInput } from '@/components/kit/DateTimeInput';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/providers/AuthProvider';
import { subscribeTaskById, updateTaskValueConfig } from '@/services/tasksService';
import { activePalette as p } from '@/utils/activePalette';
import { todayKey } from '@/utils/date';
import type { ListeRevision, Task } from '@/utils/types';

import { cardLook } from '@/components/kit/elevation';
const formatMoney = (value: number, currency = 'FCFA') =>
  `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(value)} ${currency}`;

export default function ListBudgetRevisionsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { taskId } = useLocalSearchParams<{ taskId?: string }>();
  const [task, setTask] = useState<Task | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [variation, setVariation] = useState('');
  const [motif, setMotif] = useState('');
  const [dateEffet, setDateEffet] = useState(todayKey());

  useEffect(() => {
    if (!taskId) return undefined;
    return subscribeTaskById(taskId, (next) => {
      setTask(next ?? null);
      setLoading(false);
    });
  }, [taskId]);

  const data = useMemo(() => {
    if (!task) return null;
    const config = task.valueConfig;
    const initial = Number(config.listeReferenceInitiale ?? task.targetValue ?? 0);
    const revisions = [...(config.listeRevisions ?? [])].sort((a, b) => b.dateEffet.localeCompare(a.dateEffet));
    const current = revisions.reduce((sum, revision) => sum + revision.variation, initial);
    return {
      initial,
      current,
      revisions,
      currency: config.listeDevise || 'FCFA',
      reference: config.listeReference ?? 'aucune',
    };
  }, [task]);

  const addRevision = async () => {
    if (!task || !data || saving) return;
    const amount = Number(variation.replace(',', '.'));
    if (!Number.isFinite(amount) || amount === 0) {
      Alert.alert('Révision invalide', 'Entrez une variation positive ou négative.');
      return;
    }
    if (!motif.trim()) {
      Alert.alert('Motif requis', 'Expliquez la raison de cette révision.');
      return;
    }
    const revision: ListeRevision = {
      id: `rev-${Date.now().toString(36)}`,
      dateEffet: dateEffet || todayKey(),
      variation: amount,
      motif: motif.trim(),
      auteurId: user?.uid ?? '',
      createdAt: new Date().toISOString(),
    };
    setSaving(true);
    try {
      const nextRevisions = [...(task.valueConfig.listeRevisions ?? []), revision];
      const nextCurrent = nextRevisions.reduce((sum, item) => sum + item.variation, data.initial);
      await updateTaskValueConfig(task.id, task.valueConfig, {
        listeRevisions: nextRevisions,
        listeReferenceInitiale: data.initial,
        listeReferenceActuelle: nextCurrent,
        listeReference: 'budget',
      });
      setVariation('');
      setMotif('');
      setDateEffet(todayKey());
    } catch (error) {
      Alert.alert('Enregistrement impossible', error instanceof Error ? error.message : 'Réessayez.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <View style={styles.center}><ActivityIndicator color={p.primary} /></View>;
  }
  if (!task || !data) {
    return <View style={styles.center}><Text style={{ color: p.textSecondary }}>Ling introuvable.</Text></View>;
  }

  return (
    <View style={[styles.root, { paddingTop: Math.max(insets.top, 8) }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.headerButton}>
          <Ionicons name="chevron-back" size={22} color={p.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerEyebrow}>RÉVISIONS DU BUDGET</Text>
          <Text style={styles.headerTitle} numberOfLines={1}>{task.title}</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <Text style={styles.heroLabel}>Budget actuel</Text>
          <Text style={styles.heroValue}>{formatMoney(data.current, data.currency)}</Text>
          <View style={styles.heroSplit}>
            <View><Text style={styles.heroSmallLabel}>Initial</Text><Text style={styles.heroSmallValue}>{formatMoney(data.initial, data.currency)}</Text></View>
            <View><Text style={styles.heroSmallLabel}>Variations</Text><Text style={styles.heroSmallValue}>{formatMoney(data.current - data.initial, data.currency)}</Text></View>
          </View>
          <Text style={styles.heroHint}>Le budget initial reste immuable. Les révisions ne sont pas des dépenses.</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Nouvelle révision</Text>
          <Text style={styles.label}>Variation</Text>
          <TextInput
            value={variation}
            onChangeText={setVariation}
            keyboardType="numeric"
            placeholder="Ex. 500000 ou -200000"
            placeholderTextColor={p.textMuted}
            style={styles.input}
          />
          <Text style={styles.label}>Motif</Text>
          <TextInput
            value={motif}
            onChangeText={setMotif}
            placeholder="Ex. avenant client"
            placeholderTextColor={p.textMuted}
            style={styles.input}
          />
          <Text style={styles.label}>Date d’effet</Text>
          <DateInput
            value={dateEffet}
            onChangeText={setDateEffet}
            placeholderTextColor={p.textMuted}
            style={styles.input}
          />
          <Pressable onPress={addRevision} disabled={saving} style={styles.primaryButton}>
            {saving ? <ActivityIndicator color={p.background} /> : <Ionicons name="add" size={17} color={p.background} />}
            <Text style={styles.primaryText}>Enregistrer la révision</Text>
          </Pressable>
        </View>

        <Text style={styles.sectionTitle}>Historique</Text>
        {data.revisions.length === 0 ? (
          <Text style={styles.empty}>Aucune révision. Le budget initial est utilisé.</Text>
        ) : data.revisions.map((revision) => (
          <View key={revision.id} style={styles.revisionRow}>
            <View style={[styles.sign, revision.variation > 0 ? styles.signUp : styles.signDown]}>
              <Ionicons name={revision.variation > 0 ? 'arrow-up' : 'arrow-down'} size={14} color={p.background} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.revisionAmount}>{revision.variation > 0 ? '+' : ''}{formatMoney(revision.variation, data.currency)}</Text>
              <Text style={styles.revisionMotif}>{revision.motif}</Text>
              <Text style={styles.revisionDate}>{revision.dateEffet}</Text>
            </View>
            <Text style={styles.revisionCurrent}>{formatMoney(data.current, data.currency)}</Text>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: p.background, flex: 1 },
  center: { alignItems: 'center', backgroundColor: p.background, flex: 1, justifyContent: 'center' },
  header: { alignItems: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 10, paddingBottom: 8 },
  headerButton: { alignItems: 'center', height: 42, justifyContent: 'center', width: 42 },
  headerEyebrow: { color: p.primary, fontSize: 12, fontWeight: '900', letterSpacing: 1 },
  headerTitle: { color: p.text, fontSize: 18, fontWeight: '900', marginTop: 1 },
  content: { gap: 9, padding: 16, paddingTop: 4, paddingBottom: 30 },
  hero: { backgroundColor: p.primaryContainer, borderColor: p.primary, borderRadius: 16, borderWidth: 1, gap: 4, padding: 14 },
  heroLabel: { color: p.textSecondary, fontSize: 12 },
  heroValue: { color: p.text, fontSize: 30, fontWeight: '900' },
  heroSplit: { flexDirection: 'row', gap: 20, marginTop: 5 },
  heroSmallLabel: { color: p.textMuted, fontSize: 12 },
  heroSmallValue: { color: p.text, fontSize: 12, fontWeight: '800' },
  heroHint: { color: p.textMuted, fontSize: 12, lineHeight: 16, marginTop: 5 },
  card: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 13, borderWidth: 1, gap: 5, padding: 12, ...cardLook(1) },
  cardTitle: { color: p.text, fontSize: 13, fontWeight: '900', marginBottom: 2 },
  label: { color: p.textMuted, fontSize: 12, fontWeight: '700', marginTop: 3 },
  input: { backgroundColor: 'rgba(0,0,0,0.14)', borderColor: p.border, borderRadius: 8, borderWidth: 1, color: p.text, fontSize: 20, height: 60, paddingHorizontal: 9, fontWeight: '700', },
  primaryButton: { alignItems: 'center', backgroundColor: p.primary, borderRadius: 9, flexDirection: 'row', gap: 5, height: 42, justifyContent: 'center', marginTop: 5 },
  primaryText: { color: p.background, fontSize: 12, fontWeight: '900' },
  sectionTitle: { color: p.text, fontSize: 14, fontWeight: '900', marginTop: 4 },
  empty: { color: p.textMuted, fontSize: 12 },
  revisionRow: { alignItems: 'center', backgroundColor: p.surface, borderColor: p.border, borderRadius: 10, borderWidth: 1, flexDirection: 'row', gap: 8, padding: 9 },
  sign: { alignItems: 'center', borderRadius: 99, height: 28, justifyContent: 'center', width: 28 },
  signUp: { backgroundColor: p.primary },
  signDown: { backgroundColor: p.danger },
  revisionAmount: { color: p.text, fontSize: 12, fontWeight: '900' },
  revisionMotif: { color: p.textSecondary, fontSize: 12, marginTop: 1 },
  revisionDate: { color: p.textMuted, fontSize: 12 },
  revisionCurrent: { color: p.primary, fontSize: 12, fontWeight: '800' },
});
