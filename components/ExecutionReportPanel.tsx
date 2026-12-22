import { trackingLevelOf, useTrackingLevel } from '@/utils/trackingLevel';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useMemo, useState } from 'react';
import { Alert, ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { quantityUnit } from '@/utils/quantityFacts';
import { activePalette } from '@/utils/activePalette';
import { updateExecution } from '@/services/tasksService';
import { formatHumanDate } from '@/utils/date';
import { formatCashierAmount } from '@/utils/cashier';
import { buildExecutionReport } from '@/utils/executionReport';
import { cardLook } from '@/components/kit/elevation';
import {
  getElapsedRhythmTarget,
  getExecutionEffectiveValue,
  getTrackingTypeLabel,
  type Execution,
  type Task,
} from '@/utils/types';

type RubricStatus = 'present' | 'partiel' | 'absent' | 'non_applicable';

function number(value: number, digits = 2) {
  return new Intl.NumberFormat('fr-FR', {
    maximumFractionDigits: digits,
  }).format(value);
}

function duration(seconds?: number) {
  const total = Math.max(0, Math.round(seconds ?? 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h} h ${String(m).padStart(2, '0')} min`;
  if (m > 0) return `${m} min ${String(s).padStart(2, '0')} s`;
  return `${s} s`;
}

function statusLabel(execution: Execution) {
  if (execution.status === 'done') return 'Fait';
  if (execution.status === 'pending') return 'En cours';
  return 'Non fait';
}

function unitFor(task: Task) {
  if (task.trackingType === 'valeur_simple') {
    return quantityUnit(task);
  }
  if (task.trackingType === 'execution') return 'fois';
  if (task.trackingType === 'chronometer') return 'secondes';
  if (task.trackingType === 'chronocompta') return 'paliers';
  if (task.trackingType === 'pointage') return 'points';
  if (task.trackingType === 'evolution') return 'étape';
  if (task.trackingType === 'rechute') return 'jour';
  return '';
}

function unitForValue(value: number, unit: string) {
  if (Math.abs(value) === 1 && unit.endsWith('s')) return unit.slice(0, -1);
  return unit;
}

function eventLabel(execution: Execution) {
  if (execution.relapseEvent === 'relapse') return 'Rechute';
  if (execution.relapseEvent === 'near_miss') return 'J’ai failli rechuter';
  if (execution.relapseEvent === 'continue') return 'Je continue';
  return 'Point de suivi';
}

function RubricCard({
  index,
  title,
  status,
  children,
}: {
  index: string;
  title: string;
  status: RubricStatus;
  children: React.ReactNode;
}) {
  const badge =
    status === 'present'
      ? 'Renseigné'
      : status === 'partiel'
        ? 'Partiel'
        : status === 'absent'
          ? 'Absent'
          : 'Non applicable';
  const color =
    status === 'present'
      ? activePalette.primary
      : status === 'partiel'
        ? activePalette.gold
        : status === 'absent'
          ? activePalette.danger
          : activePalette.textMuted;
  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={styles.cardIndex}>{index}</Text>
        <Text style={styles.cardTitle}>{title}</Text>
        <View style={[styles.badge, { borderColor: color }]}>
          <Text style={[styles.badgeText, { color }]}>{badge}</Text>
        </View>
      </View>
      {children}
    </View>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

export function ExecutionReportPanel({
  task,
  execution,
  executions,
  onBack,
}: {
  task: Task;
  execution: Execution;
  executions: Execution[];
  onBack: () => void;
}) {
  const router = useRouter();
  const { level: globalLevel } = useTrackingLevel();
  const lvl = trackingLevelOf(task, globalLevel);
  const insets = useSafeAreaInsets();
  const [markingSent, setMarkingSent] = useState(false);
  const unit = unitFor(task);
  const target = Math.max(0, task.targetValue ?? 0);

  const computed = useMemo(() => {
    const beforeAndCurrent = executions.filter((item) => item.date <= execution.date);
    const isSimpleValue = task.trackingType === 'valeur_simple';
    const simpleCumulativeMode =
      task.valueConfig.valueEntryMode === 'cumulative_difference' ||
      task.valueConfig.valueEntryMode === 'cumulative_total';
    const latestCumulative = isSimpleValue && simpleCumulativeMode
      ? beforeAndCurrent
          .slice()
          .reverse()
          .find((item) => item.cumulativeValue != null)?.cumulativeValue
      : undefined;
    const cumulative = isSimpleValue && simpleCumulativeMode
      ? latestCumulative ??
        beforeAndCurrent.reduce(
          (total, item) => total + getExecutionEffectiveValue(item),
          0,
        )
      : beforeAndCurrent.reduce(
          (total, item) => total + getExecutionEffectiveValue(item),
          0,
        );
    const executionValue = getExecutionEffectiveValue(execution);
    const expected = getElapsedRhythmTarget(task, new Date(`${execution.date}T23:59:59`));
    const gap = cumulative - expected;
    const percent = target > 0 ? Math.min(100, Math.round((cumulative / target) * 100)) : null;
    const hasRhythm =
      target > 0 &&
      expected > 0 &&
      task.trackingType !== 'rechute' &&
      task.trackingType !== 'evolution';
    const rhythmLabel = !hasRhythm
      ? 'Non applicable'
      : gap >= 0
        ? 'En avance'
        : 'En retard';
    return {
      executionValue,
      cumulative,
      expected,
      gap,
      percent,
      hasRhythm,
      rhythmLabel,
      isRechute: task.trackingType === 'rechute',
      isEvolution: task.trackingType === 'evolution',
      isChrono: task.trackingType === 'chronometer',
      isChronocompta: task.trackingType === 'chronocompta',
      isPointage: task.trackingType === 'pointage',
      isList:
        task.trackingType === 'list_calculated' ||
        task.trackingType === 'pointage_calculation',
    };
  }, [execution, executions, target, task]);

  const model = useMemo(
    () =>
      buildExecutionReport({
        execution,
        executions,
        valueOf: (item) => getExecutionEffectiveValue(item as Execution),
        expected: computed.expected,
        target,
        cumulAfterOverride: computed.isRechute || computed.isEvolution ? undefined : computed.cumulative,
        rhythmApplies: computed.hasRhythm,
        single: execution.reportKind !== 'reporting',
      }),
    [computed, execution, executions, target],
  );
  const addedText = computed.isChrono ? duration(model.addedValue) : `${number(model.addedValue)} ${unitForValue(model.addedValue, unit)}`;

  const faitValue =
    computed.isChrono
      ? duration(execution.durationSeconds)
      : computed.isChronocompta
        ? `${execution.chronocomptaHits ?? execution.value} paliers · ${duration(execution.durationSeconds)}`
        : task.trackingType === 'execution'
          ? statusLabel(execution)
          : task.trackingType === 'pointage'
            ? `${execution.pointedCount ?? execution.value} / ${execution.pointedTotal ?? task.valueConfig.pointageTarget ?? task.targetValue}`
            : task.trackingType === 'evolution'
              ? execution.evolutionStepLabel || `Étape ${(execution.evolutionStepIndex ?? 0) + 1}`
              : task.trackingType === 'rechute'
                ? eventLabel(execution)
                : `${number(execution.simpleValue ?? execution.value)} ${unit}`;

  const detailLines = useMemo(() => {
    const lines: string[] = [];
    if (execution.evolutionStepNotes) {
      Object.entries(execution.evolutionStepNotes).forEach(([key, value]) => {
        if (value?.trim()) lines.push(`${key} : ${value}`);
      });
    }
    if (execution.listValues?.length) {
      lines.push(`${execution.listValues.length} valeurs saisies`);
    }
    if (execution.cashierItems?.length) {
      lines.push(`${execution.cashierItems.length} lignes de liste`);
    }
    if (execution.actionHistory?.length) {
      execution.actionHistory.slice(-4).forEach((action) => {
        lines.push(`${action.label}${action.durationSeconds ? ` · ${duration(action.durationSeconds)}` : ''}`);
      });
    }
    if (execution.pointedCount != null) {
      lines.push(`${execution.pointedCount} points validés`);
    }
    return lines;
  }, [execution]);

  const hasDetail = detailLines.length > 0;

  return (
    <View style={styles.root}>
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 8) }]}>
        <Pressable onPress={onBack} style={styles.headerButton}>
          <Ionicons name="chevron-back" size={22} color={activePalette.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Rapport d’exécution</Text>
          <Text style={styles.headerSubtitle} numberOfLines={1}>{task.title}</Text>
        </View>
        <Pressable
          onPress={() => router.push({ pathname: '/TaskDetailParamScreen', params: { taskId: task.id, tab: 'history' } })}
          style={styles.headerButton}
        >
          <Ionicons name="list-outline" size={20} color={activePalette.text} />
        </Pressable>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        nestedScrollEnabled
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 28 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.hero}>
          <View style={styles.typePill}>
            <Ionicons name="pulse-outline" size={13} color={activePalette.primary} />
            <Text style={styles.typePillText}>{getTrackingTypeLabel(task.trackingType)}</Text>
          </View>
          <Text style={styles.heroValue}>{faitValue}</Text>
          <Text style={styles.heroDate}>
            {formatHumanDate(execution.date)}
            {execution.createdAt
              ? ` · ${new Date(execution.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`
              : ''}
          </Text>
        </View>

        <RubricCard index="01" title="Valeur ajoutée" status="present">
          <Row label="Dans cette exécution" value={faitValue} />
          {model.multi ? (
            <>
              <Row label="Depuis le dernier rapport envoyé" value={`${addedText} · ${model.batch.length} exécutions`} />
              <Text style={styles.naText}>
                Ce rapport regroupe les exécutions enregistrées depuis le dernier envoi.
              </Text>
            </>
          ) : (
            <Row label="Valeur ajoutée par cette exécution" value={addedText} />
          )}
          <Row label="Statut du rapport" value={execution.reportStatus === 'sent' ? 'Consolidé dans un rapport de suivi envoyé' : execution.reportStatus === 'saved' ? 'Enregistré (non envoyé)' : 'Pas encore enregistré'} />
        </RubricCard>

        {lvl !== 'simple' ? (<>
        <RubricCard
          index="02"
          title="Impact sur mon résultat"
          status={computed.isRechute || computed.isEvolution ? 'non_applicable' : target > 0 || model.impact.expected > 0 ? 'present' : 'partiel'}
        >
          {computed.isRechute || computed.isEvolution ? (
            <Text style={styles.naText}>
              {computed.isEvolution
                ? 'Le suivi par étapes ne se cumule pas comme une quantité.'
                : 'La rechute se lit en série, pas en cumul.'}
            </Text>
          ) : (
            <>
              <Row
                label="Valeur globale"
                value={`${number(model.impact.cumulBefore)} → ${number(model.impact.cumulAfter)} ${unitForValue(model.impact.cumulAfter, unit)}`}
              />
              {target > 0 ? (
                <Row
                  label="Progression"
                  value={`${model.impact.percentBefore} % → ${model.impact.percentAfter} % (objectif ${number(target)} ${unitForValue(target, unit)})`}
                />
              ) : null}
              {model.impact.appreciation === 'na' ? (
                <Text style={styles.naText}>Aucun objectif ou calendrier compatible : rythme non applicable.</Text>
              ) : (
                <>
                  <Row label="Attendu à cette date" value={`${number(model.impact.expected)} ${unitForValue(model.impact.expected, unit)}`} />
                  <Row label="Rythme global" value={`${model.impact.rhythmBefore} % → ${model.impact.rhythmAfter} %`} />
                  <Row
                    label="Appréciation"
                    value={
                      model.impact.appreciation === 'au_rythme'
                        ? 'Au rythme'
                        : `${model.impact.appreciation === 'avance' ? 'En avance' : 'En retard'} de ${number(Math.abs(model.impact.gapAfter))} ${unitForValue(model.impact.gapAfter, unit)}`
                    }
                  />
                </>
              )}
            </>
          )}
        </RubricCard>
        </>) : null}

        {lvl === 'complet' ? (<>
        <RubricCard index="03" title="Détail des ajouts" status={hasDetail || model.multi ? 'present' : 'partiel'}>
          {model.multi
            ? model.batch.map((item) => (
                <Row
                  key={item.id}
                  label={`${formatHumanDate(item.date)}${item.createdAt ? ` · ${new Date(item.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : ''}`}
                  value={computed.isChrono ? duration((item as Execution).durationSeconds) : `${number(getExecutionEffectiveValue(item as Execution))} ${unitForValue(getExecutionEffectiveValue(item as Execution), unit)}`}
                />
              ))
            : null}
          {hasDetail ? (
            detailLines.map((line, index) => (
              <Text key={`${line}-${index}`} style={styles.detailLine}>• {line}</Text>
            ))
          ) : !model.multi ? (
            <Text style={styles.naText}>
              {computed.isChrono
                ? `Durée constatée : ${duration(execution.durationSeconds)}.`
                : computed.isChronocompta
                  ? `${execution.chronocomptaHits ?? execution.value} palier(s) validé(s).`
                  : 'Aucun détail supplémentaire enregistré pour cette exécution.'}
            </Text>
          ) : null}
        </RubricCard>
        </>) : null}

        {lvl !== 'simple' ? (<>
        {task.trackingType === 'valeur_simple' ? (
          <RubricCard index="06" title="Détail de la valeur" status="present">
            <Row
              label="Mode de saisie"
              value={task.valueConfig.valueEntryMode === 'cumulative_total'
                ? 'Valeur cumulée / totale'
                : task.valueConfig.valueEntryMode === 'cumulative_difference'
                  ? 'Valeur cumulée / actuelle'
                  : 'Valeur réalisée'}
            />
            <Row label="Valeur réalisée" value={`${number(execution.value)} ${unitForValue(execution.value, unit)}`} />
            <Row
              label="Valeur cumulée"
              value={`${number(execution.cumulativeValue ?? execution.value)} ${unitForValue(execution.cumulativeValue ?? execution.value, unit)}`}
            />
            <Row label="Objectif" value={`${number(task.targetValue)} ${unitForValue(task.targetValue, unit)}`} />
          </RubricCard>
        ) : null}
        </>) : null}

        <RubricCard index="04" title="Observation" status={execution.note?.trim() ? 'present' : 'absent'}>
          <Text style={execution.note?.trim() ? styles.noteText : styles.naText}>
            {execution.note?.trim() || 'Aucune observation saisie.'}
          </Text>
        </RubricCard>

        {lvl !== 'simple' ? (<>
        {task.trackingType === 'list_calculated' ? (
          <RubricCard index="06" title="Lignes de cette occurrence" status={execution.cashierItems?.length ? 'present' : 'absent'}>
            {execution.cashierItems?.length ? (
              <View style={styles.listReportRows}>
                {execution.cashierItems.map((line, index) => (
                  <View key={`${line.id}-${index}`} style={styles.listReportRow}>
                    <Text style={styles.listReportIndex}>{index + 1}</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.listReportProduct} numberOfLines={2}>{line.product}</Text>
                      <Text style={styles.listReportMeta}>
                        {line.quantity > 1 ? `${number(line.quantity)} × ${formatCashierAmount(line.unitPrice, line.currency)}` : 'Montant direct'}
                      </Text>
                    </View>
                    <Text style={styles.listReportAmount}>{formatCashierAmount(line.total, line.currency)}</Text>
                  </View>
                ))}
              </View>
            ) : (
              <Text style={styles.naText}>Aucune ligne enregistrée pour cette occurrence.</Text>
            )}
          </RubricCard>
        ) : null}

        {task.trackingType === 'pointage' ? (
          <RubricCard index="06" title="Détail du pointage" status="present">
            <Row
              label="Points validés"
              value={`${execution.pointedCount ?? execution.value} / ${execution.pointedTotal ?? task.valueConfig.pointageTarget ?? task.targetValue}`}
            />
            <Row
              label="Mode"
              value={execution.pointageResponseMode === 'three' ? 'Trois options' : 'Coche simple'}
            />
            {(execution.pointageResponseMode === 'three'
              ? (execution.pointageItemsSnapshot ?? task.valueConfig.pointageItems ?? [])
              : []
            ).map((item) => {
              const optionId = execution.pointageResponses?.[item];
              const optionLabel = execution.pointageOptionsSnapshot?.find((option) => option.id === optionId)?.label;
              return <Row key={item} label={item} value={optionLabel || 'Non répondu'} />;
            })}
            {execution.pointageComment?.trim() ? (
              <Text style={styles.noteText}>{execution.pointageComment}</Text>
            ) : null}
          </RubricCard>
        ) : null}

        {execution.proofImageUri ? (
          <RubricCard index="07" title="Photo preuve" status="present">
            <Image source={{ uri: execution.proofImageUri }} style={{ width: '100%', height: 190, borderRadius: 9 }} contentFit="cover" />
          </RubricCard>
        ) : null}

        {task.trackingType === 'counter' ? (
          <RubricCard index="06" title="Détail du comptage" status="present">
            <Row
              label="Valeur initiale"
              value={`${number(task.valueConfig.counterInitialValue ?? 0)} ${unitForValue(task.valueConfig.counterInitialValue ?? 0, unit)}`}
            />
            <Row
              label="Aujourd’hui"
              value={`${number(executions.filter((item) => item.date === execution.date).reduce((sum, item) => sum + getExecutionEffectiveValue(item), 0))} ${unitForValue(1, unit)}`}
            />
            <Row
              label="Moyenne / exécution"
              value={`${number(executions.length ? computed.cumulative / executions.length : 0)} ${unitForValue(1, unit)}`}
            />
            <Row label="Sens du comptage" value={task.valueConfig.counterDirection === 'down' ? 'Je retire' : 'J’ajoute'} />
          </RubricCard>
        ) : null}

        {task.trackingType === 'counting_list' ? (
          <RubricCard index="06" title="Lignes comptées" status={execution.countedRows?.length ? 'present' : 'absent'}>
            {execution.countedRows?.length ? (
              <View style={styles.countingReportList}>
                {(task.valueConfig.countingColumns ?? []).slice(0, 5).map((column) => (
                  <Text key={column.id} style={styles.countingReportHeader}>{column.label}</Text>
                ))}
                {execution.countedRows.map((row, index) => (
                  <View key={`${index}-${String(row.nom ?? '')}`} style={styles.countingReportRow}>
                    <Text style={styles.countingReportIndex}>{index + 1}</Text>
                    <Text style={styles.countingReportText} numberOfLines={2}>
                      {(task.valueConfig.countingColumns ?? []).map((column) => String(row[column.id] ?? '')).filter(Boolean).join(' · ') || `Ligne ${index + 1}`}
                    </Text>
                  </View>
                ))}
              </View>
            ) : (
              <Text style={styles.naText}>Aucune ligne enregistrée.</Text>
            )}
          </RubricCard>
        ) : null}
        </>) : null}

        {execution.reportStatus === 'awaiting' || execution.reportStatus === 'draft' ? (
          <Pressable
            disabled={markingSent}
            onPress={async () => {
              setMarkingSent(true);
              try {
                await updateExecution(task.id, execution.id, { reportStatus: 'saved' });
                Alert.alert('Rapport d’exécution enregistré', 'Il sera consolidé dans le prochain rapport de suivi.');
              } catch (error) {
                Alert.alert('Enregistrement impossible', error instanceof Error ? error.message : 'Réessayez.');
              } finally {
                setMarkingSent(false);
              }
            }}
            style={styles.sendButton}
          >
            {markingSent ? <ActivityIndicator size="small" color={activePalette.background} /> : <Ionicons name="save-outline" size={15} color={activePalette.background} />}
            <Text style={styles.sendButtonText}>{markingSent ? 'Enregistrement…' : 'Enregistrer le rapport d’exécution'}</Text>
          </Pressable>
        ) : null}

        <Pressable
          onPress={() =>
            router.push({ pathname: '/TaskDetailParamScreen', params: { taskId: task.id, tab: 'history' } })
          }
          style={styles.sourceButton}
        >
          <Text style={styles.sourceButtonText}>Voir l’historique de la Ling</Text>
          <Ionicons name="arrow-forward" size={16} color={activePalette.primary} />
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: activePalette.background, flex: 1 },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    paddingBottom: 8,
    paddingHorizontal: 10,
  },
  headerButton: { alignItems: 'center', height: 42, justifyContent: 'center', width: 42 },
  headerTitle: { color: activePalette.text, fontSize: 17, fontWeight: '800' },
  headerSubtitle: { color: activePalette.textSecondary, fontSize: 12, marginTop: 1 },
  content: { gap: 10, paddingHorizontal: 16, paddingTop: 4 },
  hero: {
    backgroundColor: activePalette.primaryContainer,
    borderColor: activePalette.border,
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
  },
  typePill: { alignItems: 'center', alignSelf: 'flex-start', flexDirection: 'row', gap: 5 },
  typePillText: { color: activePalette.primary, fontSize: 12, fontWeight: '700' },
  heroValue: { color: activePalette.text, fontSize: 30, fontWeight: '900', marginTop: 6 },
  heroDate: { color: activePalette.textSecondary, fontSize: 12, marginTop: 4 },
  card: {
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    ...cardLook(1),
  },
  cardHeader: { alignItems: 'center', flexDirection: 'row', gap: 8, marginBottom: 8 },
  cardIndex: { color: activePalette.primary, fontSize: 12, fontWeight: '800' },
  cardTitle: { color: activePalette.text, flex: 1, fontSize: 14, fontWeight: '800' },
  badge: { borderRadius: 99, borderWidth: 1, paddingHorizontal: 7, paddingVertical: 2 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 },
  rowLabel: { color: activePalette.textSecondary, fontSize: 12 },
  rowValue: { color: activePalette.text, flexShrink: 1, fontSize: 12, fontWeight: '700', textAlign: 'right' },
  naText: { color: activePalette.textSecondary, fontSize: 12, lineHeight: 17 },
  detailLine: { color: activePalette.text, fontSize: 12, lineHeight: 19 },
  listReportRows: { gap: 5 },
  listReportRow: { alignItems: 'flex-start', backgroundColor: activePalette.surfaceSecondary, borderRadius: 7, flexDirection: 'row', gap: 6, padding: 7 },
  listReportIndex: { color: activePalette.primary, fontSize: 12, fontWeight: '900', width: 12 },
  listReportProduct: { color: activePalette.text, fontSize: 12, fontWeight: '700' },
  listReportMeta: { color: activePalette.textMuted, fontSize: 12, marginTop: 1 },
  listReportAmount: { color: activePalette.text, fontSize: 12, fontWeight: '800' },
  countingReportList: { gap: 4 },
  countingReportHeader: { color: activePalette.textMuted, fontSize: 12, fontWeight: '800', marginTop: 2 },
  countingReportRow: { alignItems: 'flex-start', backgroundColor: activePalette.surfaceSecondary, borderRadius: 7, flexDirection: 'row', gap: 6, padding: 6 },
  countingReportIndex: { color: activePalette.primary, fontSize: 12, fontWeight: '900', width: 12 },
  countingReportText: { color: activePalette.text, flex: 1, fontSize: 12, lineHeight: 16 },
  noteText: { color: activePalette.text, fontSize: 13, lineHeight: 19 },
  sendButton: { alignItems: 'center', backgroundColor: activePalette.primary, borderRadius: 10, flexDirection: 'row', gap: 6, height: 46, justifyContent: 'center' },
  sendButtonText: { color: activePalette.background, fontSize: 12, fontWeight: '900' },
  sourceButton: {
    alignItems: 'center',
    borderColor: activePalette.border,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    height: 46,
    justifyContent: 'space-between',
    paddingHorizontal: 12,
  },
  sourceButtonText: { color: activePalette.primary, fontSize: 12, fontWeight: '700' },
});
