import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { activePalette } from '@/utils/activePalette';
import { formatHumanDate } from '@/utils/date';
import { cardLook } from '@/components/kit/elevation';
import {
  getExecutionEffectiveValue,
  type Execution,
  type Group,
  type GroupMember,
  type Task,
} from '@/utils/types';

type ParticipantRow = {
  member: GroupMember;
  value: number;
  reports: number;
  percent: number | null;
  status: string;
  statusTone: 'ok' | 'warn' | 'muted';
  lastDate?: string;
  stepLabel?: string;
};

function recordingHasStep(execution: Execution) {
  return Boolean(execution.evolutionStepLabel);
}

function initials(value: string) {
  return value
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
}

function formatValue(value: number) {
  if (Math.abs(value) >= 1000) {
    return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(value);
  }
  return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(value);
}

export function GroupLingDashboard({
  task,
  group,
  members,
  executions,
  onOpenGroup,
  onOpenMember,
  onExecute,
}: {
  task: Task;
  group: Group;
  members: GroupMember[];
  executions: Execution[];
  onOpenGroup: () => void;
  onOpenMember?: (member: GroupMember) => void;
  onExecute?: () => void;
}) {
  const router = useRouter();
  const activeMembers = members.filter((member) => member.status === 'active');
  const today = new Date().toISOString().slice(0, 10);
  const isTime = task.trackingType === 'chronometer';
  const isExecution = task.trackingType === 'execution' || task.trackingType === 'pointage';
  const isCadence = task.trackingType === 'chronocompta';
  const isWorkflow = task.trackingType === 'evolution';
  const formatMetric = (value: number) => {
    if (!isTime) return formatValue(value);
    const seconds = Math.max(0, Math.round(value));
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return hours > 0 ? `${hours} h ${String(minutes).padStart(2, '0')}` : `${minutes} min`;
  };
  const rows: ParticipantRow[] = activeMembers
    .map((member) => {
      const owned = executions.filter(
        (execution) =>
          execution.ownerId === member.userId ||
          execution.ownerEmail === member.email,
      );
      const value = owned.reduce(
        (sum, execution) => sum + getExecutionEffectiveValue(execution),
        0,
      );
      const target = task.targetValue || 0;
      const percent =
        target > 0 ? Math.min(100, Math.round((value / target) * 100)) : null;
      const complete = target > 0 && value >= target;
      const status =
        value <= 0
          ? group.startDate <= today
            ? 'Non démarré'
            : 'À venir'
          : isExecution
            ? 'Fait'
            : complete
              ? 'Terminé'
              : 'En cours';
      return {
        member,
        value,
        reports: owned.length,
        percent,
        status,
        statusTone: value > 0 ? 'ok' : group.startDate <= today ? 'warn' : 'muted',
        lastDate: owned
          .map((execution) => execution.date)
          .sort()
          .at(-1),
        stepLabel: [...owned]
          .sort((left, right) => right.date.localeCompare(left.date))
          .find((execution) => recordingHasStep(execution))?.evolutionStepLabel,
      } satisfies ParticipantRow;
    })
    .sort((left, right) => right.value - left.value);

  const calculationMode =
    group.calculationMode ??
    (group.mode === 'collective'
      ? 'common'
      : group.mode === 'collaborative'
        ? 'cumulative'
        : 'comparative');
  const total = rows.reduce((sum, row) => sum + row.value, 0);
  const totalDuration = rows.reduce(
    (sum, row) =>
      sum +
      executions
        .filter(
          (execution) =>
            execution.ownerId === row.member.userId ||
            execution.ownerEmail === row.member.email,
        )
        .reduce((inner, execution) => inner + (execution.durationSeconds ?? 0), 0),
    0,
  );
  const cadence = totalDuration > 0 ? (total / totalDuration) * 3600 : null;
  const reports = rows.reduce((sum, row) => sum + row.reports, 0);
  const memberCount = Math.max(1, activeMembers.length);
  const perMemberTarget = task.targetValue || 0;
  const groupTarget =
    group.groupTarget ??
    (calculationMode === 'common'
      ? perMemberTarget
      : perMemberTarget * memberCount);
  const resultValue =
    calculationMode === 'comparative' ? total / memberCount : total;
  const percent =
    groupTarget > 0 ? Math.min(100, Math.round((resultValue / groupTarget) * 100)) : 0;
  const attention = rows.filter((row) => row.status === 'Non démarré');
  const isCumulative = calculationMode === 'cumulative';
  const resultLabel =
    calculationMode === 'comparative'
      ? 'Moyenne du groupe'
      : calculationMode === 'cumulative'
        ? 'Cumul du groupe'
        : 'Valeur commune';
  const kindLabel =
    task.trackingType === 'chronometer' || task.trackingType === 'chronocompta'
      ? 'Suivi du temps'
      : task.trackingType === 'pointage_calculation'
        ? 'Suivi par score'
        : task.trackingType === 'execution' || task.trackingType === 'pointage'
          ? 'Suivi d’exécution'
          : task.trackingType === 'list_calculated'
            ? 'Suivi des contributions'
            : 'Suivi de quantité';

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{task.title}</Text>
          <Text style={styles.subtitle}>
            {activeMembers.length} membres · {reports} rapport{reports > 1 ? 's' : ''} · {kindLabel}
          </Text>
        </View>
        <Pressable onPress={onOpenGroup} style={styles.groupIcon}>
          <Ionicons name="people-outline" size={18} color={activePalette.primary} />
        </Pressable>
      </View>

      <View style={styles.toggle}>
        <Pressable onPress={() => router.back()} style={styles.toggleItem}>
          <Text style={styles.toggleText}>Moi</Text>
        </Pressable>
        <View style={[styles.toggleItem, styles.toggleActive]}>
          <Text style={[styles.toggleText, styles.toggleTextActive]}>Groupe</Text>
        </View>
      </View>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Participants</Text>
        <Text style={styles.sectionHint}>Par valeur</Text>
      </View>

      {rows.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="person-add-outline" size={24} color={activePalette.primary} />
          <Text style={styles.emptyTitle}>Aucun participant</Text>
          <Text style={styles.emptyText}>
            Invitez des membres depuis la fenêtre du groupe.
          </Text>
        </View>
      ) : (
        rows.map((row) => (
          <Pressable
            key={row.member.id}
            onPress={() => (onOpenMember ? onOpenMember(row.member) : onOpenGroup())}
            style={styles.participantRow}
          >
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {initials(row.member.displayName || row.member.email) || '?'}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.name} numberOfLines={1}>
                {row.member.displayName || row.member.email}
              </Text>
              <Text style={styles.meta} numberOfLines={1}>
                {row.reports} rapport{row.reports > 1 ? 's' : ''}
                {isWorkflow && row.stepLabel ? ` · ${row.stepLabel}` : ''}
                {isCumulative && total > 0 ? ` · part ${Math.round((row.value / total) * 100)} %` : ''}
                {row.lastDate ? ` · ${formatHumanDate(row.lastDate)}` : ''}
              </Text>
            </View>
            <View style={styles.valueBlock}>
              <Text style={styles.value}>{formatMetric(row.value)}</Text>
              <Text
                style={[
                  styles.status,
                  row.statusTone === 'ok' && { color: activePalette.success},
                  row.statusTone === 'warn' && { color: activePalette.gold },
                ]}
              >
                {row.status}
              </Text>
            </View>
            {row.percent != null ? (
              <Text style={styles.percent}>{row.percent}%</Text>
            ) : null}
          </Pressable>
        ))
      )}

      <View style={styles.resultCard}>
        <Text style={styles.resultEyebrow}>{resultLabel.toUpperCase()}</Text>
        <Text style={styles.resultValue}>{formatMetric(resultValue)}</Text>
        <Text style={styles.resultMeta}>
          {percent}% de l’objectif du groupe
        </Text>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${percent}%` }]} />
        </View>
        <View style={styles.resultFooter}>
          <Text style={styles.resultSmall}>Objectif {formatMetric(groupTarget)}</Text>
          <Text style={styles.resultSmall}>{reports} rapports</Text>
        </View>
      </View>

      {isCadence ? (
        <View style={styles.cadenceCard}>
          <Text style={styles.resultEyebrow}>CADENCE DU GROUPE</Text>
          <View style={styles.cadenceRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.cadenceLabel}>Cadence moyenne</Text>
              <Text style={styles.cadenceValue}>{cadence != null ? `${Math.round(cadence * 10) / 10} / h` : 'Non calculable'}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.cadenceLabel}>Temps cumulé</Text>
              <Text style={styles.cadenceValue}>{formatMetric(totalDuration)}</Text>
            </View>
          </View>
        </View>
      ) : null}

      {attention.length > 0 ? (
        <View style={styles.attentionCard}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Ionicons name="alert-circle-outline" size={16} color={activePalette.gold} />
            <Text style={styles.attentionTitle}>À traiter</Text>
          </View>
          {attention.slice(0, 4).map((row) => (
            <Text key={row.member.id} style={styles.attentionText}>
              {row.member.displayName || row.member.email} · non démarré
            </Text>
          ))}
        </View>
      ) : null}

      {onExecute ? (
        <Pressable onPress={onExecute} style={styles.executeButton}>
          <Ionicons name="play-circle-outline" size={17} color={activePalette.primaryText} />
          <Text style={styles.executeText}>Exécuter ma part</Text>
        </Pressable>
      ) : null}

      <Pressable onPress={onOpenGroup} style={styles.openGroupButton}>
        <Ionicons name="people-outline" size={16} color={activePalette.text} />
        <Text style={styles.openGroupText}>Ouvrir la fenêtre du groupe</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { gap: 9, paddingBottom: 30, paddingHorizontal: 16, paddingTop: 6 },
  header: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  title: { color: activePalette.text, fontSize: 20, fontWeight: '800' },
  subtitle: { color: activePalette.textMuted, fontSize: 10.5, marginTop: 2 },
  groupIcon: { alignItems: 'center', backgroundColor: activePalette.primaryContainer, borderRadius: 999, height: 36, justifyContent: 'center', width: 36 },
  toggle: { alignSelf: 'flex-start', backgroundColor: activePalette.surfaceSecondary, borderRadius: 10, flexDirection: 'row', padding: 3 },
  toggleItem: { borderRadius: 8, paddingHorizontal: 16, paddingVertical: 6 },
  toggleActive: { backgroundColor: activePalette.primary },
  toggleText: { color: activePalette.textSecondary, fontSize: 10.5, fontWeight: '700' },
  toggleTextActive: { color: activePalette.primaryText },
  sectionHeader: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  sectionTitle: { color: activePalette.text, fontSize: 17, fontWeight: '800' },
  sectionHint: { color: activePalette.textMuted, fontSize: 9.5 },
  participantRow: { alignItems: 'center', backgroundColor: activePalette.surface, borderColor: activePalette.border, borderRadius: 13, borderWidth: 1, flexDirection: 'row', gap: 8, minHeight: 60, paddingHorizontal: 10 },
  avatar: { alignItems: 'center', backgroundColor: activePalette.primaryContainer, borderRadius: 999, height: 36, justifyContent: 'center', width: 36 },
  avatarText: { color: activePalette.primary, fontSize: 11, fontWeight: '900' },
  name: { color: activePalette.text, fontSize: 12, fontWeight: '700' },
  meta: { color: activePalette.textMuted, fontSize: 9 },
  valueBlock: { alignItems: 'flex-end', minWidth: 62 },
  value: { color: activePalette.text, fontSize: 11.5, fontWeight: '800' },
  status: { color: activePalette.textMuted, fontSize: 8.5, marginTop: 1 },
  percent: { color: activePalette.primary, fontSize: 10, fontWeight: '800', minWidth: 32, textAlign: 'right' },
  resultCard: { backgroundColor: activePalette.primaryContainer, borderColor: activePalette.border, borderRadius: 16, borderWidth: 1, gap: 4, padding: 14 },
  resultEyebrow: { color: activePalette.primary, fontSize: 8.5, fontWeight: '800', letterSpacing: 1.5 },
  resultValue: { color: activePalette.text, fontSize: 32, fontWeight: '900' },
  resultMeta: { color: activePalette.textSecondary, fontSize: 10.5 },
  track: { backgroundColor: activePalette.surfaceSecondary, borderRadius: 99, height: 6, marginTop: 5, overflow: 'hidden' },
  fill: { backgroundColor: activePalette.primary, borderRadius: 99, height: '100%' },
  resultFooter: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 3 },
  resultSmall: { color: activePalette.textMuted, fontSize: 9 },
  cadenceCard: { backgroundColor: activePalette.surface, borderColor: activePalette.border, borderRadius: 13, borderWidth: 1, gap: 7, padding: 12, ...cardLook(1) },
  cadenceRow: { flexDirection: "row", gap: 12 },
  cadenceLabel: { color: activePalette.textMuted, fontSize: 9.5 },
  cadenceValue: { color: activePalette.text, fontSize: 16, fontWeight: "800", marginTop: 2 },
  attentionCard: { backgroundColor: activePalette.primaryContainer, borderColor: activePalette.primary, borderRadius: 12, borderWidth: 1, gap: 4, padding: 11 },
  attentionTitle: { color: activePalette.primary, fontSize: 11, fontWeight: '800' },
  attentionText: { color: activePalette.textSecondary, fontSize: 10 },
  executeButton: { alignItems: "center", backgroundColor: activePalette.primary, borderRadius: 11, flexDirection: "row", gap: 6, height: 46, justifyContent: "center", marginTop: 2 },
  executeText: { color: activePalette.primaryText, fontSize: 11.5, fontWeight: "800" },
  openGroupButton: { alignItems: 'center', borderColor: activePalette.border, borderRadius: 11, borderWidth: 1, flexDirection: 'row', gap: 6, height: 44, justifyContent: 'center' },
  openGroupText: { color: activePalette.text, fontSize: 11, fontWeight: '700' },
  empty: { alignItems: 'center', backgroundColor: activePalette.surface, borderColor: activePalette.border, borderRadius: 13, borderWidth: 1, gap: 6, padding: 20 },
  emptyTitle: { color: activePalette.text, fontSize: 14, fontWeight: '800' },
  emptyText: { color: activePalette.textMuted, fontSize: 10.5, textAlign: 'center' },
});
