import { FocusGrid } from '@/components/FocusLayout';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryValueChart, type ChartPoint } from '@/components/reports/PrimaryValueChart';
import { InfoValue } from '@/components/values/InfoValue';
import { updateExecutionJustification } from '@/services/tasksService';
import { activePalette as p } from '@/utils/activePalette';
import { formatHumanDate } from '@/utils/date';
import { quantityUnit, withUnit } from '@/utils/quantityFacts';
import { relapseRun } from '@/utils/typeFacts';
import { taskValueInfo, type ValueInfo } from '@/utils/valueInfo';
import { cardLook } from '@/components/kit/elevation';
import {
  getElapsedRhythmTarget,
  getExecutionEffectiveValue,
  getTrackingTypeLabel,
  type Execution,
  type Task,
} from '@/utils/types';

type Props = {
  task: Task;
  execution: Execution;
  executions: Execution[];
  onBack: () => void;
};

type MetricCardModel = { label: string; value: string; hint?: string; tone?: 'normal' | 'good' | 'bad' };

function number(value: number, digits = 0) {
  return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: digits }).format(value);
}

function unitFor(task: Task) {
  if (task.trackingType === 'valeur_simple' || task.trackingType === 'simple') return quantityUnit(task);
  if (task.trackingType === 'counter') return quantityUnit(task);
  if (task.trackingType === 'chronometer') return 'minutes';
  if (task.trackingType === 'chronocompta') return 'paliers';
  if (task.trackingType === 'pointage') return 'points';
  if (task.trackingType === 'list_calculated' || task.trackingType === 'pointage_calculation') return task.valueConfig.listeDevise || 'FCFA';
  if (task.trackingType === 'counting_list') return 'éléments';
  if (task.trackingType === 'rechute') return 'jours';
  if (task.trackingType === 'evolution') return 'étapes';
  return 'fois';
}

function targetFor(task: Task) {
  if (task.trackingType === 'chronometer') return Math.max(0, task.targetValue / 60);
  if (task.trackingType === 'chronocompta' || task.trackingType === 'pointage') {
    return Math.max(0, task.valueConfig.pointageTarget || task.targetValue);
  }
  if (task.trackingType === 'list_calculated') {
    return Math.max(0, task.valueConfig.listeReferenceActuelle || task.targetValue);
  }
  if (task.trackingType === 'evolution') {
    return Math.max(0, task.valueConfig.evolutionSteps?.length || task.targetValue);
  }
  return Math.max(0, task.targetValue);
}

function pointValue(task: Task, execution: Execution) {
  switch (task.trackingType) {
    case 'valeur_simple':
    case 'simple':
      return execution.simpleValue ?? execution.value;
    case 'counter':
      return execution.counterValue ?? execution.value;
    case 'chronometer':
      return Math.round((execution.durationSeconds ?? execution.value * 60) / 60);
    case 'chronocompta':
      return execution.chronocomptaHits ?? execution.value;
    case 'pointage':
      return execution.pointedCount ?? execution.value;
    case 'counting_list':
      return execution.countedRows?.length ?? execution.value;
    case 'evolution':
      return (execution.evolutionStepIndex ?? 0) + 1;
    default:
      return execution.value;
  }
}

function formatValue(value: number, unit: string) {
  const rounded = Math.round(value * 100) / 100;
  return withUnit(rounded, unit);
}

function rhythmLabel(gap: number) {
  if (gap >= 0) return 'Dans les temps';
  return 'En retard';
}

function rhythmText(gap: number, unit: string) {
  if (gap === 0) return 'Rythme conforme';
  return `${gap > 0 ? '+' : ''}${number(gap, 1)} ${unit}`;
}

function chartVariant(task: Task): 'line' | 'bar' | 'step' {
  if (task.trackingType === 'evolution' || task.trackingType === 'rechute') return 'step';
  if (['counter', 'pointage', 'list_calculated', 'pointage_calculation', 'counting_list'].includes(task.trackingType)) return 'bar';
  return 'line';
}

function historyValue(task: Task, execution: Execution) {
  return pointValue(task, execution);
}

function shortStatus(status: Execution['status']) {
  if (status === 'done') return 'Fait';
  if (status === 'pending') return 'En cours';
  return 'Non fait';
}

function detailCards(task: Task, execution: Execution, ordered: Execution[], total: number): MetricCardModel[] {
  const values = ordered.map((item) => pointValue(task, item));
  const best = values.length ? Math.max(...values) : 0;
  const average = values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
  const unit = unitFor(task);

  switch (task.trackingType) {
    case 'valeur_simple':
    case 'simple':
      return [
        { label: 'Meilleure occurrence', value: formatValue(best, unit) },
        { label: 'Moyenne', value: formatValue(average, unit) },
        { label: 'Occurrences', value: `${ordered.length}`, hint: 'sur la période' },
      ];
    case 'counter':
      return [
        { label: 'Total ajouté', value: formatValue(total, unit) },
        { label: 'Ajustements négatifs', value: `${ordered.filter((item) => pointValue(task, item) < 0).length}` },
        { label: 'Jours actifs', value: `${new Set(ordered.map((item) => item.date)).size}` },
      ];
    case 'chronometer':
      return [
        { label: 'Temps total', value: formatValue(total, 'min') },
        { label: 'Session moyenne', value: formatValue(average, 'min') },
        { label: 'Meilleure session', value: formatValue(best, 'min') },
      ];
    case 'chronocompta':
      return [
        { label: 'Paliers validés', value: `${number(total)} / ${number(targetFor(task))}` },
        { label: 'Moyenne / jour', value: formatValue(average, 'paliers') },
        { label: 'Jours manqués', value: `${Math.max(0, Math.ceil((new Date(`${task.endDate}T12:00:00`).getTime() - new Date(`${task.startDate}T12:00:00`).getTime()) / 86400000) + 1 - new Set(ordered.map((item) => item.date)).size)}` },
      ];
    case 'pointage': {
      const responses = execution.pointageResponses ?? {};
      const weak = (execution.pointageItemsSnapshot ?? task.valueConfig.pointageItems ?? [])
        .filter((item) => responses[item] && responses[item] !== 'ok')[0] ?? 'Aucun';
      const distribution = ['non_ok', 'moyen', 'ok']
        .map((id) => `${execution.pointageOptionsSnapshot?.find((option) => option.id === id)?.label ?? id} ${Object.values(responses).filter((value) => value === id).length}`)
        .join(' · ');
      return [
        { label: 'Points cochés', value: `${execution.pointedCount ?? 0} sur ${execution.pointedTotal ?? 0}` },
        { label: 'Point le plus fragile', value: weak },
        { label: 'Réponses', value: distribution || 'Coche simple' },
      ];
    }
    case 'list_calculated': {
      const lines = ordered.flatMap((item) => item.cashierItems ?? []);
      const top = [...lines].sort((left, right) => right.total - left.total)[0];
      return [
        { label: 'Montant total', value: formatValue(total, unit) },
        { label: 'Poste principal', value: top ? `${top.product} · ${formatValue(top.total, unit)}` : 'Aucun' },
        { label: 'Écart au budget', value: targetFor(task) ? formatValue(total - targetFor(task), unit) : 'Sans budget' },
      ];
    }
    case 'pointage_calculation':
      return [
        { label: 'Score total', value: formatValue(total, unit) },
        { label: 'Occurrences', value: `${ordered.length}` },
        { label: 'Meilleure occurrence', value: formatValue(best, unit) },
      ];
    case 'counting_list':
      return [
        { label: 'Éléments ajoutés', value: `${number(total)}` },
        { label: 'Moyenne / occurrence', value: `${number(average, 1)}` },
        { label: 'Dernière entrée', value: ordered.length ? formatHumanDate(ordered[ordered.length - 1].date) : 'Aucune' },
      ];
    case 'evolution':
      return [
        { label: 'Étape actuelle', value: `${Math.min(targetFor(task), pointValue(task, execution))} / ${targetFor(task)}` },
        { label: 'Occurrences', value: `${ordered.length}` },
        { label: 'Dernière étape', value: execution.evolutionStepLabel || `Étape ${pointValue(task, execution)}` },
      ];
    case 'rechute':
      return [
        { label: 'Série actuelle', value: formatValue(pointValue(task, execution), 'jours') },
        { label: 'Meilleure série', value: formatValue(best, 'jours') },
        { label: 'Dernier événement', value: execution.relapseEvent === 'relapse' ? 'Rechute' : execution.relapseEvent === 'near_miss' ? 'Presque rechute' : 'Je continue' },
      ];
    case 'execution':
      return [
        { label: 'Faites', value: `${ordered.filter((item) => item.status === 'done').length} sur ${ordered.length}` },
        { label: 'Occurrences faites', value: `${ordered.filter((item) => item.status === 'done').length}` },
        { label: 'Jours manqués', value: `${ordered.filter((item) => item.status === 'not_done').length}` },
      ];
    default:
      return [
        { label: 'Total', value: formatValue(total, unit) },
        { label: 'Moyenne', value: formatValue(average, unit) },
        { label: 'Meilleure occurrence', value: formatValue(best, unit) },
      ];
  }
}

function insightFor(task: Task, total: number, target: number, gap: number, unit: string) {
  if (task.trackingType === 'rechute') return total > 0 ? `Tu tiens depuis ${formatValue(total, unit)}.` : 'Une rechute ce jour-là. Le compte repart de zéro, pas toi.';
  if (target <= 0) return 'Aucun objectif chiffré : ce bilan présente uniquement l’historique de la valeur suivie.';
  if (gap >= 0) {
    return `Tu es dans les temps : ${number(total, 1)} sur ${formatValue(target, unit)}.`;
  }
  return `Tu as ${formatValue(Math.abs(gap), unit)} de retard. Il reste ${formatValue(Math.max(0, target - total), unit)} à faire.`;
}

export function StagedExecutionReport({ task, execution: rawExecution, executions: rawExecutions, onBack }: Props) {
  /* Rechute : la valeur d'un point est le nombre de jours tenus ce jour-là, pas 0 ou 1. */
  const relapse = task.trackingType === 'rechute';
  const executions = useMemo(() => (relapse ? rawExecutions.map((row) => ({ ...row, value: relapseRun(task, rawExecutions, row.date) })) : rawExecutions), [relapse, task, rawExecutions]);
  const execution = useMemo(() => (relapse ? { ...rawExecution, value: relapseRun(task, rawExecutions, rawExecution.date) } : rawExecution), [relapse, task, rawExecution, rawExecutions]);
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState(0);
  const [advanced, setAdvanced] = useState(false);
  const [range, setRange] = useState<'7' | '30' | 'all'>('30');
  const [justification, setJustification] = useState(execution.justification ?? '');
  const [justificationOpen, setJustificationOpen] = useState(false);
  const [justificationDraft, setJustificationDraft] = useState(execution.justification ?? '');
  const [savingJustification, setSavingJustification] = useState(false);

  const ordered = useMemo(
    () => executions
      .filter((item) => item.date <= execution.date)
      .slice()
      .sort((left, right) => left.date.localeCompare(right.date)),
    [execution.date, executions],
  );

  const unit = unitFor(task);
  const target = relapse ? 0 : targetFor(task);
  const falls = executions.filter((row) => row.relapseEvent === 'relapse' && row.date <= execution.date).length;
  const total = useMemo(() => {
    if (!ordered.length) return pointValue(task, execution);
    if ((task.trackingType === 'valeur_simple' || task.trackingType === 'simple') && task.valueConfig.valueEntryMode !== 'realized') {
      return ordered[ordered.length - 1].cumulativeValue ?? ordered[ordered.length - 1].simpleValue ?? pointValue(task, ordered[ordered.length - 1]);
    }
    if (task.trackingType === 'evolution' || task.trackingType === 'rechute') return pointValue(task, ordered[ordered.length - 1]);
    return ordered.reduce((sum, item) => sum + pointValue(task, item), 0);
  }, [execution, ordered, task]);

  const reference = new Date(`${execution.date}T12:00:00`);
  const expectedBase = relapse ? 0 : getElapsedRhythmTarget(task, reference);
  const actualBase = ordered.reduce((sum, item) => sum + getExecutionEffectiveValue(item), 0);
  const gapBase = actualBase - expectedBase;
  const gapDisplay = task.trackingType === 'chronometer' ? gapBase / 60 : gapBase;
  const expectedDisplay = task.trackingType === 'chronometer' ? expectedBase / 60 : expectedBase;
  const actualDisplay = task.trackingType === 'chronometer' ? actualBase / 60 : actualBase;
  const needsJustification = Boolean(
    task.requireJustificationOnLate &&
    target > 0 &&
    gapBase < 0 &&
    !justification.trim(),
  );
  const canContinue = !needsJustification;

  const chartPoints = useMemo<ChartPoint[]>(() => {
    const all = ordered.map((item) => ({ date: item.date, value: pointValue(task, item) }));
    if (range === 'all') return all;
    const days = Number(range);
    const cutoff = new Date(reference);
    cutoff.setDate(cutoff.getDate() - days + 1);
    const cutoffKey = cutoff.toISOString().slice(0, 10);
    return all.filter((point) => point.date >= cutoffKey);
  }, [ordered, range, reference, task]);

  const details = detailCards(task, execution, ordered, total);
  const pointageLines = task.trackingType === 'pointage'
    ? (execution.pointageItemsSnapshot ?? task.valueConfig.pointageItems ?? []).map((item) => {
        const optionId = execution.pointageResponses?.[item];
        const optionLabel = execution.pointageOptionsSnapshot?.find((option) => option.id === optionId)?.label;
        const status = execution.pointageResponseMode === 'three'
          ? (optionLabel ?? (optionId ? 'Renseigné' : 'Non renseigné'))
          : execution.pointageCheckedItems
            ? (execution.pointageCheckedItems.includes(item) ? 'Fait' : 'Non fait')
            : 'Détail indisponible';
        return { item, status, comment: execution.pointageLineComments?.[item] };
      })
    : [];
  const pointageVariation = task.trackingType === 'pointage'
    ? (() => {
        if (execution.pointageResponseMode === 'check' && execution.pointageCheckChanges) {
          return execution.pointageCheckChanges.added.length - execution.pointageCheckChanges.removed.length;
        }
        const index = ordered.findIndex((item) => item.id === execution.id);
        const previous = index > 0 ? ordered[index - 1] : undefined;
        return (execution.pointedCount ?? 0) - (previous?.pointedCount ?? 0);
      })()
    : null;
  const info = (label: string, value: string, definition: string, formula?: string): ValueInfo =>
    taskValueInfo(task, executions, value, label, definition, { formula });
  const occurrenceText = formatValue(pointValue(task, execution), unit);
  const totalText = formatValue(total, unit);
  const targetText = formatValue(target, unit);
  const progress = target > 0 ? Math.min(100, Math.round((total / target) * 100)) : null;
  const periodDays = Math.max(1, Math.round((new Date(`${task.endDate}T12:00:00`).getTime() - new Date(`${task.startDate}T12:00:00`).getTime()) / 86400000) + 1);
  const chartTarget = target > 0 && !['pointage', 'evolution', 'rechute'].includes(task.trackingType)
    ? target / periodDays
    : target;

  const saveJustification = async () => {
    const text = justificationDraft.trim();
    if (text.length < 8) return;
    setSavingJustification(true);
    try {
      await updateExecutionJustification(task.id, execution.id, text);
      setJustification(text);
      setJustificationOpen(false);
    } catch (error) {
      Alert.alert('Justification impossible', error instanceof Error ? error.message : 'Réessayez.');
    } finally {
      setSavingJustification(false);
    }
  };

  const retryNext = () => {
    if (!canContinue) {
      setJustificationOpen(true);
      return;
    }
    setStep((current) => Math.min(3, current + 1));
  };

  if (advanced) {
    return (
      <View style={[styles.root, { paddingTop: Math.max(insets.top, 10) }]}>
        <View style={styles.header}>
          <Pressable onPress={() => setAdvanced(false)} style={styles.back}><Ionicons name="chevron-back" size={22} color={p.text} /></Pressable>
          <Text style={styles.headerTitle}>Historique complet</Text>
          <View style={styles.headerSpacer} />
        </View>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <Text style={styles.advancedIntro}>{task.title}</Text>
          {ordered.slice().reverse().map((item) => (
            <View key={item.id} style={styles.historyCard}>
              <View style={styles.historyHeader}>
                <Text style={styles.historyDate}>{formatHumanDate(item.date)}</Text>
                <Text style={styles.historyValue}>{formatValue(historyValue(task, item), unit)}</Text>
              </View>
              <Text style={styles.historyMeta}>{shortStatus(item.status)} · {item.note?.trim() || 'Sans commentaire'}</Text>
              {item.pointageComment?.trim() ? <Text style={styles.historyMeta}>{item.pointageComment}</Text> : null}
              {item.cashierItems?.length ? <Text style={styles.historyMeta}>{item.cashierItems.length} ligne(s) de liste</Text> : null}
              {item.proofImageUri ? <Image source={{ uri: item.proofImageUri }} style={styles.historyImage} contentFit="cover" /> : null}
            </View>
          ))}
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={[styles.root, { paddingTop: Math.max(insets.top, 10) }]}>
      <View style={styles.header}>
        <Pressable onPress={onBack} style={styles.back}><Ionicons name="chevron-back" size={22} color={p.text} /></Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.eyebrow}>BILAN DE LA LING</Text>
          <Text style={styles.headerTitle} numberOfLines={1}>{task.title}</Text>
        </View>
        <Text style={styles.stepCount}>{step + 1} / 4</Text>
      </View>

      <View style={styles.stepDots}>
        {[0, 1, 2, 3].map((index) => (
          <View key={index} style={[styles.dot, index <= step && styles.dotActive]} />
        ))}
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {step === 0 ? (
          <>
            <View style={styles.hero}>
              <Text style={styles.heroType}>{getTrackingTypeLabel(task.trackingType)}</Text>
              <Text style={styles.heroValue}>{formatValue(pointValue(task, execution), unit)}</Text>
              <Text style={styles.heroHint}>cette occurrence · {formatHumanDate(execution.date)}</Text>
              {progress !== null ? (
                <>
                  <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${progress}%` }]} /></View>
                  <Text style={styles.progressText}>{number(total, 1)} sur {formatValue(target, unit)} en tout</Text>
                </>
              ) : <Text style={styles.progressText}>{relapse ? 'sans rechute jusqu’à ce jour' : 'Aucun objectif chiffré'}</Text>}
              {pointageVariation != null ? <Text style={styles.progressText}>Variation {pointageVariation >= 0 ? '+' : ''}{pointageVariation} sur cette exécution</Text> : null}
            </View>

            <Text style={styles.sectionLabel}>LES 3 POINTS CLÉS</Text>
            <View style={styles.metricGrid}>
              <MetricCard label="Cette occurrence" value={occurrenceText} hint={relapse ? 'jours tenus' : 'valeur saisie'} info={info('Valeur de cette occurrence', occurrenceText, 'Valeur enregistrée pour cette exécution précise.', 'Champ « valeur » de l’exécution, éventuellement converti selon le type de Ling.')} />
              <MetricCard label="Cumul" value={target > 0 ? `${totalText} / ${targetText}` : totalText} hint="depuis le début" info={info('Cumul vers l’objectif', `${totalText} / ${targetText}`, 'Somme des valeurs enregistrées depuis le début de la Ling.', 'Cumul des exécutions retenues, puis comparaison à l’objectif total.')} />
              {relapse ? <MetricCard label="Rechutes" value={String(falls)} hint="depuis le début" /> : <MetricCard label="Rythme" value={rhythmLabel(gapBase)} hint={rhythmText(gapDisplay, unit)} tone={gapBase >= 0 ? 'good' : 'bad'} info={info('Rythme de progression', rhythmLabel(gapBase), 'Compare le cumul réalisé à l’objectif attendu à cette date.', 'Cumul réalisé − objectif attendu. Un écart négatif indique un retard.')} />}
            </View>

            {task.requireJustificationOnLate && gapBase < 0 ? (
              <View style={[styles.warning, justification ? styles.warningDone : null]}>
                <Ionicons name={justification ? 'checkmark-circle' : 'alert-circle'} size={19} color={justification ? p.primary : p.danger} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.warningTitle}>{justification ? 'Justification enregistrée' : 'Rythme insuffisant'}</Text>
                  <Text style={styles.warningText}>
                    {justification ? 'Le rapport peut continuer.' : `Attendu : ${formatValue(expectedDisplay, unit)} · Réalisé : ${formatValue(actualDisplay, unit)}. Une justification est requise avant de continuer.`}
                  </Text>
                  {!justification ? (
                    <Pressable onPress={() => setJustificationOpen(true)} style={styles.justifyButton}>
                      <Text style={styles.justifyButtonText}>Justifier maintenant</Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            ) : null}
          </>
        ) : null}

        {step === 1 ? (
          <>
            <Text style={styles.sectionLabel}>ÉVOLUTION DE LA VALEUR SUIVIE</Text>
            <View style={styles.chartCard}>
              <View style={styles.rangeRow}>
                {(['7', '30', 'all'] as const).map((value) => (
                  <Pressable key={value} onPress={() => setRange(value)} style={[styles.rangeChip, range === value && styles.rangeChipActive]}>
                    <Text style={[styles.rangeText, range === value && styles.rangeTextActive]}>{value === 'all' ? 'Tout' : `${value} j`}</Text>
                  </Pressable>
                ))}
              </View>
              <PrimaryValueChart points={chartPoints} target={chartTarget > 0 ? chartTarget : undefined} unit={unit} variant={chartVariant(task)} />
              <Text style={styles.chartLegend}>Ligne pointillée : objectif quotidien · Dernier point : {formatValue(chartPoints[chartPoints.length - 1]?.value ?? 0, unit)}</Text>
            </View>
            <View style={styles.metricGrid}>
              <MetricCard label="Total cumulé" value={totalText} hint="sur la période" info={info('Total cumulé', totalText, 'Somme des valeurs des occurrences affichées.', 'Addition des valeurs de chaque occurrence jusqu’à la date du rapport.')} />
              <MetricCard label="Moyenne" value={formatValue(ordered.length ? total / ordered.length : 0, unit)} hint="par occurrence" info={info('Moyenne par occurrence', formatValue(ordered.length ? total / ordered.length : 0, unit), 'Valeur moyenne observée sur les occurrences.', 'Total cumulé ÷ nombre d’occurrences.')} />
              <MetricCard label="Occurrences" value={`${ordered.length}`} hint="depuis le début" info={info('Nombre d’occurrences', `${ordered.length}`, 'Nombre d’exécutions prises en compte dans ce bilan.', 'Comptage des exécutions jusqu’à la date du rapport.')} />
            </View>
          </>
        ) : null}

        {step === 2 ? (
          <>
            <Text style={styles.sectionLabel}>DÉTAIL SPÉCIFIQUE · {getTrackingTypeLabel(task.trackingType).toUpperCase()}</Text>
            <View style={styles.detailStack}>
              {details.map((card, index) => (
                <View key={`${card.label}-${index}`} style={styles.detailCard}>
                  <Text style={styles.detailIndex}>{String(index + 1).padStart(2, '0')}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.detailLabel}>{card.label}</Text>
                    <Text style={styles.detailValue}>{card.value}</Text>
                    {card.hint ? <Text style={styles.detailHint}>{card.hint}</Text> : null}
                  </View>
                </View>
              ))}
            </View>
            {task.trackingType === 'pointage' && pointageLines.length ? (
              <View style={styles.pointageReport}>
                <Text style={styles.sectionLabel}>LIGNES POINTÉES</Text>
                {execution.pointageResponseMode === 'check' && execution.pointageCheckChanges ? (
                  <View>
                    <Text style={styles.pointageReportLabel}>Coches ajoutées</Text>
                    <Text style={styles.pointageReportComment}>{execution.pointageCheckChanges.added.join(' · ') || 'Aucune'}</Text>
                    <Text style={styles.pointageReportLabel}>Coches retirées</Text>
                    <Text style={styles.pointageReportComment}>{execution.pointageCheckChanges.removed.join(' · ') || 'Aucune'}</Text>
                  </View>
                ) : null}
                <FocusGrid items={pointageLines} itemKey={(line) => line.item} label="Pages des lignes pointées"
                  renderItem={(line) => (
                    <View style={styles.pointageReportRow}>
                      <Text style={styles.pointageReportLabel}>{line.item}</Text>
                      <Text style={[styles.pointageReportStatus, line.status === 'Fait' && { color: p.primary }]}>{line.status}</Text>
                      {line.comment ? <Text style={styles.pointageReportComment}>{line.comment}</Text> : null}
                    </View>
                  )}
                />
              </View>
            ) : null}
          </>
        ) : null}

        {step === 3 ? (
          <>
            <Text style={styles.sectionLabel}>À RETENIR</Text>
            <View style={styles.insightCard}>
              <Ionicons name="sparkles-outline" size={20} color={p.primary} />
              <Text style={styles.insightText}>{insightFor(task, total, target, gapDisplay, unit)}</Text>
            </View>

            <View style={styles.metricGrid}>
              <MetricCard label="Fait" value={target > 0 ? `${number(total, 1)} sur ${targetText}` : totalText} hint="depuis le début" info={info('Fait depuis le début', totalText, 'Tout ce que tu as enregistré jusqu’à cette date.')} />
              <MetricCard label="Reste" value={target > 0 ? formatValue(Math.max(0, target - total), unit) : '—'} hint={target > 0 ? 'à réaliser' : 'sans objectif'} info={info('Reste à réaliser', target > 0 ? formatValue(Math.max(0, target - total), unit) : '—', 'Écart entre l’objectif et le cumul réalisé.', 'Objectif total − cumul réalisé.')} />
              {relapse ? <MetricCard label="Rechutes" value={String(falls)} hint="depuis le début" /> : <MetricCard label="Rythme" value={rhythmLabel(gapBase)} hint={rhythmText(gapDisplay, unit)} tone={gapBase >= 0 ? 'good' : 'bad'} info={info('Rythme de progression', rhythmLabel(gapBase), 'Position du cumul par rapport au rythme attendu.', 'Cumul réalisé − objectif attendu à cette date.')} />}
            </View>

            <View style={styles.historyPreview}>
              <View style={styles.historyPreviewHeader}>
                <Text style={styles.sectionLabel}>DERNIÈRES OCCURRENCES</Text>
                <Pressable onPress={() => setAdvanced(true)}><Text style={styles.link}>Tout voir</Text></Pressable>
              </View>
              {ordered.slice(-4).reverse().map((item) => (
                <View key={item.id} style={styles.historyRow}>
                  <Text style={styles.historyDate}>{formatHumanDate(item.date)}</Text>
                  <Text style={styles.historyValue}>{formatValue(historyValue(task, item), unit)}</Text>
                </View>
              ))}
            </View>

            <Pressable onPress={() => setAdvanced(true)} style={styles.secondaryAction}>
              <Ionicons name="analytics-outline" size={16} color={p.text} />
              <Text style={styles.secondaryActionText}>Voir l’analyse avancée</Text>
            </Pressable>
            {execution.proofImageUri ? (
              <Image source={{ uri: execution.proofImageUri }} style={styles.proof} contentFit="cover" />
            ) : null}
            {execution.note?.trim() ? <Text style={styles.note}>« {execution.note} »</Text> : null}
          </>
        ) : null}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        {step > 0 ? (
          <Pressable onPress={() => setStep((current) => Math.max(0, current - 1))} style={styles.previous}>
            <Ionicons name="chevron-back" size={16} color={p.text} />
            <Text style={styles.previousText}>Précédent</Text>
          </Pressable>
        ) : <View style={styles.previous} />}
        <Pressable onPress={() => { if (step === 3) onBack(); else retryNext(); }} style={styles.next}>
          <Text style={styles.nextText}>{step === 3 ? 'Terminer' : 'Suivant'}</Text>
          <Ionicons name={step === 3 ? 'checkmark' : 'arrow-forward'} size={16} color={p.background} />
        </Pressable>
      </View>

      <Modal visible={justificationOpen} transparent animationType="slide" onRequestClose={() => setJustificationOpen(false)}>
        <View style={styles.modalOverlay}>
          <Pressable style={styles.modalBackdrop} onPress={() => setJustificationOpen(false)} />
          <View style={styles.modalSheet}>
            <View style={styles.handle} />
            <Text style={styles.modalTitle}>Justification requise</Text>
            <Text style={styles.modalText}>Le rythme est en retard. Expliquez brièvement la raison pour continuer le rapport.</Text>
            <TextInput
              value={justificationDraft}
              onChangeText={setJustificationDraft}
              multiline
              placeholder="Ex. maladie, déplacement, imprévu…"
              placeholderTextColor={p.textMuted}
              style={styles.modalInput}
            />
            <Pressable
              onPress={() => void saveJustification()}
              disabled={savingJustification || justificationDraft.trim().length < 8}
              style={[styles.next, (savingJustification || justificationDraft.trim().length < 8) && styles.nextDisabled]}
            >
              {savingJustification ? <ActivityIndicator color={p.background} /> : <Text style={styles.nextText}>Enregistrer la justification</Text>}
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function MetricCard({ label, value, hint, tone = 'normal', info }: MetricCardModel & { info?: ValueInfo }) {
  const card = (
    <View style={styles.metricCard}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={[styles.metricValue, tone === 'bad' && { color: p.danger }, tone === 'good' && { color: p.primary }]} numberOfLines={2}>{value}</Text>
      {hint ? <Text style={styles.metricHint} numberOfLines={2}>{hint}</Text> : null}
    </View>
  );
  return info ? <InfoValue info={info} style={{ flex: 1 }}>{card}</InfoValue> : card;
}

const styles = StyleSheet.create({
  pointageReport: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 12, borderWidth: 1, gap: 3, marginTop: 8, padding: 10, ...cardLook(1) },
  pointageReportRow: { flex: 1, minWidth: 0, borderColor: p.border, borderWidth: 1, borderRadius: 10, gap: 5, padding: 9 },
  pointageReportLabel: { color: p.text, fontSize: 14, fontWeight: '700' },
  pointageReportComment: { color: p.textMuted, fontSize: 13, fontStyle: 'italic', marginTop: 2 },
  pointageReportStatus: { color: p.textMuted, fontSize: 13, fontWeight: '800' },

  root: { backgroundColor: p.background, flex: 1 },
  header: { alignItems: 'center', flexDirection: 'row', gap: 6, paddingHorizontal: 12, paddingBottom: 4 },
  back: { alignItems: 'center', height: 38, justifyContent: 'center', width: 38 },
  headerSpacer: { width: 38 },
  eyebrow: { color: p.primary, fontSize: 12, fontWeight: '900', letterSpacing: 1 },
  headerTitle: { color: p.text, fontSize: 17, fontWeight: '900', marginTop: 1 },
  stepCount: { color: p.textMuted, fontSize: 12, fontWeight: '800' },
  stepDots: { flexDirection: 'row', gap: 4, paddingHorizontal: 20, paddingBottom: 8, paddingTop: 5 },
  dot: { backgroundColor: p.border, borderRadius: 99, flex: 1, height: 3 },
  dotActive: { backgroundColor: p.primary },
  content: { gap: 10, padding: 16, paddingTop: 4, paddingBottom: 110 },
  hero: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 16, borderWidth: 1, padding: 14, ...cardLook(1) },
  heroType: { color: p.primary, fontSize: 12, fontWeight: '900', letterSpacing: 0.8, textTransform: 'uppercase' },
  heroValue: { color: p.text, fontSize: 30, fontWeight: '900', marginTop: 3 },
  heroHint: { color: p.textMuted, fontSize: 12, marginTop: 1 },
  progressTrack: { backgroundColor: p.surfaceSecondary, borderRadius: 99, height: 7, marginTop: 12, overflow: 'hidden' },
  progressFill: { backgroundColor: p.primary, borderRadius: 99, height: 7 },
  progressText: { color: p.textSecondary, fontSize: 12, marginTop: 6 },
  sectionLabel: { color: p.primary, fontSize: 12, fontWeight: '900', letterSpacing: 0.9, marginTop: 2 },
  metricGrid: { flexDirection: 'row', gap: 6 },
  metricCard: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 11, borderWidth: 1, flex: 1, minHeight: 84, padding: 9 },
  metricLabel: { color: p.textMuted, fontSize: 12, fontWeight: '800', textTransform: 'uppercase' },
  metricValue: { color: p.text, fontSize: 13, fontWeight: '900', marginTop: 5 },
  metricHint: { color: p.textMuted, fontSize: 12, marginTop: 3 },
  warning: { alignItems: 'flex-start', backgroundColor: p.dangerContainer, borderColor: p.danger, borderRadius: 12, borderWidth: 1, flexDirection: 'row', gap: 7, padding: 10 },
  warningDone: { backgroundColor: p.primaryContainer, borderColor: p.primary },
  warningTitle: { color: p.text, fontSize: 12, fontWeight: '900' },
  warningText: { color: p.textSecondary, fontSize: 12, lineHeight: 16, marginTop: 2 },
  justifyButton: { alignSelf: 'flex-start', backgroundColor: p.danger, borderRadius: 7, marginTop: 7, paddingHorizontal: 9, paddingVertical: 6 },
  justifyButtonText: { color: p.background, fontSize: 12, fontWeight: '900' },
  chartCard: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 14, borderWidth: 1, padding: 8, ...cardLook(1) },
  rangeRow: { flexDirection: 'row', gap: 4, padding: 3 },
  rangeChip: { backgroundColor: p.surfaceSecondary, borderRadius: 99, paddingHorizontal: 8, paddingVertical: 4 },
  rangeChipActive: { backgroundColor: p.primary },
  rangeText: { color: p.textMuted, fontSize: 12, fontWeight: '700' },
  rangeTextActive: { color: p.background },
  chartLegend: { color: p.textMuted, fontSize: 12, paddingHorizontal: 6, paddingTop: 2 },
  detailStack: { gap: 7 },
  detailCard: { alignItems: 'flex-start', backgroundColor: p.surface, borderColor: p.border, borderRadius: 11, borderWidth: 1, flexDirection: 'row', gap: 8, padding: 10 },
  detailIndex: { color: p.primary, fontSize: 12, fontWeight: '900', paddingTop: 2 },
  detailLabel: { color: p.textMuted, fontSize: 12, fontWeight: '800', textTransform: 'uppercase' },
  detailValue: { color: p.text, fontSize: 14, fontWeight: '900', marginTop: 3 },
  detailHint: { color: p.textMuted, fontSize: 12, marginTop: 2 },
  insightCard: { alignItems: 'flex-start', backgroundColor: p.primaryContainer, borderColor: p.primary, borderRadius: 12, borderWidth: 1, flexDirection: 'row', gap: 7, padding: 11 },
  insightText: { color: p.text, flex: 1, fontSize: 12, fontWeight: '700', lineHeight: 16 },
  historyPreview: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 12, borderWidth: 1, gap: 6, padding: 10, ...cardLook(1) },
  historyPreviewHeader: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  historyRow: { alignItems: 'center', borderTopColor: p.borderLight, borderTopWidth: 1, flexDirection: 'row', justifyContent: 'space-between', paddingTop: 6 },
  historyDate: { color: p.textSecondary, fontSize: 12 },
  historyValue: { color: p.text, fontSize: 12, fontWeight: '900' },
  link: { color: p.primary, fontSize: 12, fontWeight: '800' },
  secondaryAction: { alignItems: 'center', borderColor: p.border, borderRadius: 9, borderWidth: 1, flexDirection: 'row', gap: 5, justifyContent: 'center', paddingVertical: 11 },
  secondaryActionText: { color: p.text, fontSize: 12, fontWeight: '700' },
  proof: { borderRadius: 10, height: 170, width: '100%' },
  note: { color: p.textSecondary, fontSize: 12, fontStyle: 'italic', lineHeight: 16 },
  footer: { alignItems: 'center', backgroundColor: p.background, borderTopColor: p.border, borderTopWidth: 1, flexDirection: 'row', gap: 8, justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 9, position: 'absolute', bottom: 0, left: 0, right: 0 },
  previous: { alignItems: 'center', flexDirection: 'row', gap: 2, minWidth: 86, paddingVertical: 10 },
  previousText: { color: p.textSecondary, fontSize: 12, fontWeight: '700' },
  next: { alignItems: 'center', backgroundColor: p.primary, borderRadius: 9, flexDirection: 'row', gap: 5, justifyContent: 'center', minWidth: 130, paddingHorizontal: 16, paddingVertical: 11 },
  nextDisabled: { opacity: 0.55 },
  nextText: { color: p.background, fontSize: 12, fontWeight: '900' },
  modalOverlay: { flex: 1, justifyContent: 'flex-end' },
  modalBackdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.65)' },
  modalSheet: { backgroundColor: p.background, borderTopLeftRadius: 20, borderTopRightRadius: 20, gap: 9, padding: 16, paddingBottom: 26 },
  handle: { alignSelf: 'center', backgroundColor: p.border, borderRadius: 99, height: 4, marginBottom: 3, width: 36 },
  modalTitle: { color: p.text, fontSize: 17, fontWeight: '900' },
  modalText: { color: p.textSecondary, fontSize: 12, lineHeight: 16 },
  modalInput: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 9, borderWidth: 1, color: p.text, fontSize: 20, minHeight: 100, padding: 10, textAlignVertical: 'top', fontWeight: '700', },
  advancedIntro: { color: p.text, fontSize: 17, fontWeight: '900' },
  historyCard: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 10, borderWidth: 1, gap: 4, padding: 10 },
  historyHeader: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  historyMeta: { color: p.textMuted, fontSize: 12, lineHeight: 16 },
  historyImage: { borderRadius: 8, height: 120, marginTop: 4, width: '100%' },
});
