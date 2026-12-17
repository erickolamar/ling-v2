import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { migrateAllCombinationsToV2 } from '@/services/combinationsV2Service';
import { migrateAllGroupsToV2 } from '@/services/groupsV2Service';
import { migrateLegacyProgramEditions, previewLegacyProgramEditions } from '@/services/legacyProgramMigrationService';
import { createMigrationBackup } from '@/services/migrationBackupService';
import { runReformAudit } from '@/services/reformAuditService';
import { activePalette as p } from '@/utils/activePalette';

function withTimeout<T>(promise: Promise<T>, milliseconds = 20000): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => {
      setTimeout(() => reject(new Error('Délai dépassé. Vérifiez Firestore avant de relancer.')), milliseconds);
    }),
  ]);
}

export default function ReformMigrationScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<string[]>([]);

  const append = (lines: string[]) => setReport((current) => [...current, ...lines]);

  const run = async (label: string, operation: () => Promise<string[]>, timeout = 20000) => {
    if (busy) return;
    setBusy(true);
    append([`${label}…`]);
    try {
      const lines = await withTimeout(operation(), timeout);
      append([`✓ ${label}`, ...lines]);
    } catch (error) {
      append([`✗ ${label} : ${error instanceof Error ? error.message : 'échec inconnu'}`]);
    } finally {
      setBusy(false);
    }
  };

  const analyse = () => run('Analyse des éditions', async () => {
    const plans = await previewLegacyProgramEditions();
    return [
      `${plans.length} groupe(s) d’éditions de programme à transformer.`,
      ...plans.map((plan) => `${plan.title} · ${plan.sessions.length} séance(s) · ${plan.programId}`),
      ...plans.flatMap((plan) => plan.warnings.map((warning) => `⚠ ${warning}`)),
    ];
  });

  const audit = () => void run('Audit complet', async () => {
    const report = await runReformAudit();
    return report.lines;
  }, 45000);

  const backup = () => Alert.alert('Sauvegarder avant migration ?', 'Un instantané local des Ling, combinaisons, groupes et membres sera enregistré sur cet appareil.', [
    { text: 'Annuler', style: 'cancel' },
    { text: 'Sauvegarder', onPress: () => void run('Sauvegarde locale', async () => {
      const result = await createMigrationBackup();
      return [
        `Date : ${new Date(result.createdAt).toLocaleString('fr-FR')}`,
        `${result.tasks} Ling · ${result.combinations} combinaison(s) · ${result.groups} groupe(s) · ${result.members} membre(s)`,
      ];
    }) },
  ]);

  const migrateCombinations = () => Alert.alert('Migrer les combinaisons ?', 'Les anciennes combinaisons seront converties en membres et relations indépendantes. Aucune Ling ne sera supprimée.', [
    { text: 'Annuler', style: 'cancel' },
    { text: 'Migrer', onPress: () => void run('Migration des combinaisons', async () => {
      const result = await migrateAllCombinationsToV2();
      return [
        `Combinaisons migrées : ${result.migrated}`,
        ...result.plans.flatMap((plan) => plan.warnings.map((warning) => `⚠ ${warning}`)),
      ];
    }) },
  ]);

  const migrateGroups = () => Alert.alert('Migrer les groupes ?', 'Les groupes recevront la catégorie personne et l’identité des membres. Aucune Ling ne sera supprimée.', [
    { text: 'Annuler', style: 'cancel' },
    { text: 'Migrer', onPress: () => void run('Migration des groupes', async () => {
      const result = await migrateAllGroupsToV2();
      return [`Groupes migrés : ${result.migrated}`, ...result.warnings.map((warning) => `⚠ ${warning}`)];
    }) },
  ]);

  const migratePrograms = () => Alert.alert('Transformer les anciennes éditions ?', 'Chaque édition deviendra une séance d’un programme mère. Les Ling sources et leurs exécutions sont conservées.', [
    { text: 'Annuler', style: 'cancel' },
    { text: 'Transformer', onPress: () => void run('Transformation des éditions', async () => {
      const result = await migrateLegacyProgramEditions();
      return [
        `Programmes créés : ${result.migrated}`,
        ...result.warnings.map((warning) => `⚠ ${warning}`),
      ];
    }) },
  ]);

  return (
    <View style={[styles.root, { paddingTop: Math.max(insets.top, 10) }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.back}><Ionicons name="chevron-back" size={22} color={p.text} /></Pressable>
        <View style={{ flex: 1 }}><Text style={styles.eyebrow}>RÉFORME LING</Text><Text style={styles.title}>Migration V2</Text></View>
      </View>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.warning}>
          <Ionicons name="warning-outline" size={19} color={p.primary} />
          <Text style={styles.warningText}>Cette opération conserve les Ling, les exécutions et les historiques. Chaque étape est séparée et limitée dans le temps pour éviter un blocage silencieux.</Text>
        </View>

        <Pressable onPress={() => void analyse()} disabled={busy} style={styles.secondary}>
          <Ionicons name="search-outline" size={16} color={p.text} />
          <Text style={styles.secondaryText}>Analyser les éditions</Text>
        </Pressable>
        <Pressable onPress={() => backup()} disabled={busy} style={styles.secondary}>
          <Ionicons name="download-outline" size={16} color={p.text} />
          <Text style={styles.secondaryText}>Sauvegarder l’état actuel</Text>
        </Pressable>
        <Pressable onPress={() => audit()} disabled={busy} style={styles.secondary}>
          <Ionicons name="clipboard-outline" size={16} color={p.text} />
          <Text style={styles.secondaryText}>Audit complet des données</Text>
        </Pressable>

        <Text style={styles.sectionLabel}>MIGRATIONS SÉPARÉES</Text>
        <StepButton icon="layers-outline" label="Migrer les combinaisons" onPress={migrateCombinations} disabled={busy} />
        <StepButton icon="people-outline" label="Migrer les groupes" onPress={migrateGroups} disabled={busy} />
        <StepButton icon="repeat-outline" label="Transformer les éditions" onPress={migratePrograms} disabled={busy} />

        {busy ? <View style={styles.busyRow}><ActivityIndicator color={p.primary} /><Text style={styles.busyText}>Opération en cours…</Text></View> : null}

        {report.map((line, index) => (
          <View key={`${line}-${index}`} style={styles.reportRow}>
            <Text style={styles.reportText}>{line}</Text>
          </View>
        ))}
        {!report.length ? <Text style={styles.empty}>Aucune analyse lancée.</Text> : null}
      </ScrollView>
    </View>
  );
}

function StepButton({ icon, label, onPress, disabled }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; onPress: () => void; disabled: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={[styles.primary, disabled && { opacity: 0.55 }]}>
      <Ionicons name={icon} size={16} color={p.background} />
      <Text style={styles.primaryText}>{label}</Text>
      <Ionicons name="chevron-forward" size={14} color={p.background} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: p.background, flex: 1 },
  header: { alignItems: 'center', flexDirection: 'row', gap: 6, paddingHorizontal: 12, paddingBottom: 8 },
  back: { alignItems: 'center', height: 38, justifyContent: 'center', width: 38 },
  eyebrow: { color: p.primary, fontSize: 12, fontWeight: '900', letterSpacing: 1 },
  title: { color: p.text, fontSize: 19, fontWeight: '900', marginTop: 1 },
  content: { gap: 8, padding: 16, paddingBottom: 30 },
  warning: { alignItems: 'flex-start', backgroundColor: p.surface, borderColor: p.border, borderRadius: 10, borderWidth: 1, flexDirection: 'row', gap: 7, padding: 10 },
  warningText: { color: p.textSecondary, flex: 1, fontSize: 12, lineHeight: 16 },
  secondary: { alignItems: 'center', borderColor: p.border, borderRadius: 9, borderWidth: 1, flexDirection: 'row', gap: 5, height: 42, justifyContent: 'center' },
  secondaryText: { color: p.text, fontSize: 12, fontWeight: '700' },
  sectionLabel: { color: p.primary, fontSize: 12, fontWeight: '900', letterSpacing: 0.8, marginTop: 2 },
  primary: { alignItems: 'center', backgroundColor: p.primary, borderRadius: 9, flexDirection: 'row', gap: 5, height: 42, justifyContent: 'center' },
  primaryText: { color: p.background, flex: 1, fontSize: 12, fontWeight: '900', textAlign: 'center' },
  busyRow: { alignItems: 'center', flexDirection: 'row', gap: 6, justifyContent: 'center', padding: 4 },
  busyText: { color: p.textMuted, fontSize: 12 },
  reportRow: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 8, borderWidth: 1, padding: 9 },
  reportText: { color: p.textSecondary, fontSize: 12, lineHeight: 16 },
  empty: { color: p.textMuted, fontSize: 12, textAlign: 'center' },
});
