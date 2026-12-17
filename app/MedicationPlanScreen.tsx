import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { createCombination } from '@/services/combinationsService';
import { saveTask } from '@/services/tasksService';
import { activePalette as p } from '@/utils/activePalette';
import { addDays, todayKey } from '@/utils/date';
import { createEmptyTaskForm } from '@/utils/types';

type Mode = 'one' | 'three';

const MOMENTS = ['Matin', 'Midi', 'Soir'];

export default function MedicationPlanScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { title, medications, moments, durationDays } = useLocalSearchParams<{
    title?: string;
    medications?: string;
    moments?: string;
    durationDays?: string;
  }>();
  const count = Math.max(1, Number(medications) || 3);
  const duration = Math.max(1, Number(durationDays) || 30);
  const [mode, setMode] = useState<Mode>('three');
  const [saving, setSaving] = useState(false);

  const create = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const startDate = todayKey();
      const endDate = addDays(startDate, duration - 1);
      const medicationItems = Array.from({ length: count }, (_, index) => `Médicament ${index + 1}`).join(', ');
      const makePointage = (moment?: string) => {
        const form = createEmptyTaskForm();
        form.title = moment ? `Médicaments — ${moment}` : (title || 'Médicaments');
        form.description = moment
          ? `Prise des ${count} médicaments du ${moment.toLowerCase()}.`
          : `Suivi quotidien de ${count} médicaments.`;
        form.trackingType = 'pointage';
        form.targetValue = String(count);
        form.pointageTarget = String(count);
        form.pointageItems = medicationItems;
        form.pointageMode = 'count';
        form.startDate = startDate;
        form.endDate = endDate;
        form.reportingFrequencyPreset = 'daily';
        form.reportingFrequency = 'daily';
        form.status = 'in_progress';
        return form;
      };

      if (mode === 'one') {
        await saveTask(makePointage());
      } else {
        const created = [];
        for (const moment of MOMENTS) {
          created.push(await saveTask(makePointage(moment)));
        }
        if (created.length > 1) {
          await createCombination({
            name: 'Médicaments quotidiens',
            description: 'Matin, midi et soir — vue globale.',
            memberIds: created.map((task) => task.id),
          });
        }
      }
      Alert.alert(
        'Suivi créé',
        mode === 'one'
          ? 'Un Pointage « Médicaments » a été créé.'
          : 'Trois Pointages Matin / Midi / Soir et une combinaison ont été créés.',
        [{ text: 'OK', onPress: () => router.replace('/mesling' as never) }],
      );
    } catch (error) {
      Alert.alert('Création impossible', error instanceof Error ? error.message : 'Réessayez.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={[styles.root, { paddingTop: Math.max(insets.top, 8) }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.headerButton}>
          <Ionicons name="chevron-back" size={22} color={p.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.eyebrow}>STRUCTURE DÉTECTÉE</Text>
          <Text style={styles.title}>Médicaments</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <Text style={styles.heroTitle}>{count} médicaments · matin, midi et soir</Text>
          <Text style={styles.heroText}>
            Une même phrase peut décrire une seule liste ou trois moments séparés. Choisissez la structure qui correspond à votre réalité.
          </Text>
          <View style={styles.countRow}>
            <Badge icon="medical-outline" label={`${count} médicaments`} />
            <Badge icon="sunny-outline" label="3 moments" />
            <Badge icon="calendar-outline" label={`${duration} jours`} />
          </View>
        </View>

        <Pressable onPress={() => setMode('three')} style={[styles.option, mode === 'three' && styles.optionActive]}>
          <View style={styles.optionIcon}><Ionicons name="layers-outline" size={19} color={p.primary} /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.optionTitle}>Trois Pointages : Matin, Midi, Soir</Text>
            <Text style={styles.optionText}>Recommandé si les 3 médicaments sont pris aux 3 moments.</Text>
            <Text style={styles.optionMeta}>3 exécutions par jour · 1 combinaison globale</Text>
          </View>
          <Ionicons name={mode === 'three' ? 'radio-button-on' : 'radio-button-off'} size={18} color={p.primary} />
        </Pressable>

        <Pressable onPress={() => setMode('one')} style={[styles.option, mode === 'one' && styles.optionActive]}>
          <View style={styles.optionIcon}><Ionicons name="list-outline" size={19} color={p.primary} /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.optionTitle}>Un seul Pointage « Médicaments »</Text>
            <Text style={styles.optionText}>Si un seul médicament est pris à chaque moment, ou si vous préférez une seule liste.</Text>
            <Text style={styles.optionMeta}>1 exécution par jour · 3 points</Text>
          </View>
          <Ionicons name={mode === 'one' ? 'radio-button-on' : 'radio-button-off'} size={18} color={p.primary} />
        </Pressable>

        <View style={styles.preview}>
          <Text style={styles.previewTitle}>Aperçu</Text>
          {mode === 'three' ? MOMENTS.map((moment) => (
            <View key={moment} style={styles.previewRow}>
              <Ionicons name="ellipse" size={7} color={p.primary} />
              <Text style={styles.previewText}>Médicaments — {moment}</Text>
              <Text style={styles.previewMeta}>{count} points</Text>
            </View>
          )) : (
            <View style={styles.previewRow}>
              <Ionicons name="ellipse" size={7} color={p.primary} />
              <Text style={styles.previewText}>{title || 'Médicaments'}</Text>
              <Text style={styles.previewMeta}>{count} points</Text>
            </View>
          )}
        </View>

        <Pressable onPress={create} disabled={saving} style={styles.primaryButton}>
          {saving ? <ActivityIndicator color={p.background} /> : <Ionicons name="checkmark" size={18} color={p.background} />}
          <Text style={styles.primaryText}>
            {saving ? 'Création…' : mode === 'three' ? 'Créer les 3 Pointages et la combinaison' : 'Créer le Pointage'}
          </Text>
        </Pressable>
        <Text style={styles.note}>Les médicaments seront nommés « Médicament 1, 2, 3 » ; vous pourrez les renommer dans les paramètres.</Text>
      </ScrollView>
    </View>
  );
}

function Badge({ icon, label }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string }) {
  return (
    <View style={styles.badge}>
      <Ionicons name={icon} size={11} color={p.primary} />
      <Text style={styles.badgeText}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: p.background, flex: 1 },
  header: { alignItems: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 10, paddingBottom: 8 },
  headerButton: { alignItems: 'center', height: 42, justifyContent: 'center', width: 42 },
  eyebrow: { color: p.primary, fontSize: 12, fontWeight: '900', letterSpacing: 1 },
  title: { color: p.text, fontSize: 20, fontWeight: '900', marginTop: 1 },
  content: { gap: 9, padding: 16, paddingTop: 4, paddingBottom: 30 },
  hero: { backgroundColor: p.primaryContainer, borderColor: p.border, borderRadius: 15, borderWidth: 1, gap: 6, padding: 13 },
  heroTitle: { color: p.text, fontSize: 15, fontWeight: '900' },
  heroText: { color: p.textSecondary, fontSize: 12, lineHeight: 16 },
  countRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 2 },
  badge: { alignItems: 'center', backgroundColor: p.surface, borderRadius: 99, flexDirection: 'row', gap: 4, paddingHorizontal: 8, paddingVertical: 4 },
  badgeText: { color: p.primary, fontSize: 12, fontWeight: '800' },
  option: { alignItems: 'center', backgroundColor: p.surface, borderColor: p.border, borderRadius: 12, borderWidth: 1, flexDirection: 'row', gap: 8, padding: 11 },
  optionActive: { borderColor: p.primary },
  optionIcon: { alignItems: 'center', backgroundColor: p.primaryContainer, borderRadius: 9, height: 36, justifyContent: 'center', width: 36 },
  optionTitle: { color: p.text, fontSize: 12, fontWeight: '900' },
  optionText: { color: p.textSecondary, fontSize: 12, lineHeight: 16, marginTop: 2 },
  optionMeta: { color: p.primary, fontSize: 12, fontWeight: '700', marginTop: 3 },
  preview: { backgroundColor: p.surfaceSecondary, borderColor: p.border, borderRadius: 11, borderWidth: 1, gap: 5, padding: 10 },
  previewTitle: { color: p.textMuted, fontSize: 12, fontWeight: '900', letterSpacing: 0.8, textTransform: 'uppercase' },
  previewRow: { alignItems: 'center', flexDirection: 'row', gap: 6 },
  previewText: { color: p.text, flex: 1, fontSize: 12, fontWeight: '700' },
  previewMeta: { color: p.textMuted, fontSize: 12 },
  primaryButton: { alignItems: 'center', backgroundColor: p.primary, borderRadius: 10, flexDirection: 'row', gap: 6, height: 46, justifyContent: 'center', marginTop: 2 },
  primaryText: { color: p.background, fontSize: 12, fontWeight: '900' },
  note: { color: p.textMuted, fontSize: 12, lineHeight: 16, textAlign: 'center' },
});
