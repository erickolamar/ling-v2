import { FocusButton, FocusDetails } from '@/components/FocusLayout';
import { useExecutionParams } from '@/utils/embeddedExecution';
import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useNavigation, useRouter } from 'expo-router';

import { pointageMetrics } from '@/utils/pointageExecution';
import { buildOccurrences, occurrenceRhythm } from '@/utils/pointageOccurrences';
import { PointageItemsEditor } from '@/components/PointageItemsEditor';
import { calculatePointageRhythm, editItemStamp, formatItemStamp, pointagePeriodLabel, readPointageItems, writePointageItems } from '@/utils/pointageChecklist';
import { useAuth } from '@/providers/AuthProvider';
import { ErrorState } from '@/components/ErrorState';
import { ExecutionProofPicker } from '@/components/ExecutionProofPicker';
import { LoadingState } from '@/components/LoadingState';
import { AnimatedResult } from '@/components/reports/AnimatedResult';
import { ScreenContainer } from '@/components/ScreenContainer';
import { revisePointage, saveExecution, subscribeExecutionsForTask, subscribeTaskById, updateTaskValueConfig } from '@/services/tasksService';
import { uploadExecutionProofImage } from '@/services/taskAssetService';
import { formatClockTime, formatHumanDate, todayKey } from '@/utils/date';
import { comparePointageChecks, latestPointageInPeriod, pointagePeriodStart } from '@/utils/pointageOccurrence';
import { logAppError } from '@/utils/logger';
import { colors, radii, shadow, spacing } from '@/utils/theme';
import { getExecutionEffectiveValue, getPointageModeLabel, type Execution, type PointageOption, type Task } from '@/utils/types';

import { activePalette } from '@/utils/activePalette';
export default function PointageScreen() {
  const navigation = useNavigation();
  const { user } = useAuth();
  const router = useRouter();
  const { taskId } = useExecutionParams<{ taskId: string }>();
  const [executionDate] = useState(todayKey);
  const [executionsReady, setExecutionsReady] = useState(false);
  const savingRef = useRef(false);
  const restored = useRef(false);
  const [formReady, setFormReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [task, setTask] = useState<Task | null>(null);
  const [pointedCount, setPointedCount] = useState(0);
  const [selectedItems, setSelectedItems] = useState<string[]>([]);
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [justification, setJustification] = useState('');
  const [observation, setObservation] = useState('');
  const [responses, setResponses] = useState<Record<string, string>>({});
  const [lineComments, setLineComments] = useState<Record<string, string>>({});
  const [commentingItem, setCommentingItem] = useState<string | null>(null);
  const [selStart, setSelStart] = useState<string | null>(null);
  const [itemDates, setItemDates] = useState<Record<string, string>>({});
  const [sheetItem, setSheetItem] = useState<string | null>(null);
  const [timeDraft, setTimeDraft] = useState('');
  const [checklistDraft, setChecklistDraft] = useState<string>();
  const [saveMessage, setSaveMessage] = useState('');
  const [proofUri, setProofUri] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!taskId) return;
    const unsubscribe = subscribeTaskById(
      taskId,
      (data) => {
        setTask(data ?? null);
        navigation.setOptions({ title: data?.title ?? 'Pointage' });
        setLoading(false);
      },
      (serviceError) => {
        logAppError('PointageScreen.subscribeTaskById', serviceError);
        setError(serviceError.message);
        setLoading(false);
      }
    );
    return unsubscribe;
  }, [navigation, taskId]);

  useEffect(() => {
    if (!taskId) return;
    const unsubscribe = subscribeExecutionsForTask(
      taskId,
      (items) => {
        setExecutions(items);
        setExecutionsReady(true);
      },
      (serviceError) => {
        logAppError('PointageScreen.subscribeExecutionsForTask', serviceError);
        setError(serviceError.message);
      }
    );
    return unsubscribe;
  }, [taskId]);

  const configuredRows = task?.valueConfig.pointageItems ?? [];
  const pointageItems = useMemo(() => (task?.valueConfig.pointageItems ?? []).filter((line) => !line.startsWith('§ ')), [task?.valueConfig.pointageItems]);
  const totalPoints = pointageItems.length > 0
    ? pointageItems.length
    : (task?.valueConfig.pointageTarget ?? task?.targetValue ?? 0);
  const mode = task?.valueConfig.pointageMode ?? 'count';
  const responseMode = task?.valueConfig.pointageResponseMode ?? 'check';
  const responseOptions: PointageOption[] = task?.valueConfig.pointageOptions?.length
    ? task.valueConfig.pointageOptions
    : [{ id: 'non_ok', label: 'Non OK', countsAsDone: false }, { id: 'moyen', label: 'Moyen', countsAsDone: false }, { id: 'ok', label: 'OK', countsAsDone: true }];
  const countedOptionIds = new Set(responseOptions.filter((option) => option.countsAsDone).map((option) => option.id));
  const hasCountedRule = countedOptionIds.size > 0;
  const currentResponses = Object.fromEntries(Object.entries(responses).filter(([item, option]) => pointageItems.includes(item) && responseOptions.some(({ id }) => id === option)));
  const {distributionOnly,effectivePointedCount,value:computedValue} = pointageMetrics(
    responseOptions,responseMode,mode,totalPoints,pointageItems.length ? selectedItems.length : pointedCount,currentResponses,
  );
  const totalDone = executions.reduce((total, item) => total + getExecutionEffectiveValue(item), 0);
  const pointageExecutions = executions
    .filter((item) => item.trackingType === 'pointage' && item.date <= executionDate)
    .sort((left, right) => (right.date + (right.createdAt ?? '')).localeCompare(left.date + (left.createdAt ?? '')));
  const followMode = task?.valueConfig.pointageFollowMode ?? 'single';
  const todayPeriodStart = pointagePeriodStart(task?.reporting?.frequency ?? 'daily', task?.startDate ?? executionDate, executionDate, true);
  // Même liste à chaque occurrence : bande d'occurrences, exclusions et exceptions suivies, rythme réel.
  const occs = useMemo(() => (followMode === 'occurrence' && task ? buildOccurrences({
    frequency: task.reporting?.frequency ?? 'daily', startDate: task.startDate, endDate: task.endDate, today: executionDate,
    rules: task.scheduleRules, rows: executions, total: pointageItems.length,
  }) : []), [followMode, task, executionDate, executions, pointageItems.length]);
  const activeOcc = occs.find((o) => o.start === selStart) ?? occs.find((o) => o.start <= executionDate && executionDate <= o.end);
  const periodStart = activeOcc?.start ?? todayPeriodStart;
  const viewingPast = !!activeOcc && activeOcc.end < executionDate;
  const periodEnd = activeOcc && viewingPast ? activeOcc.end : executionDate;
  const recordDate = viewingPast && activeOcc ? activeOcc.start : executionDate;
  const lockedOcc = !!activeOcc && (activeOcc.status === 'excluded' || activeOcc.status === 'future');
  const occRhythm = occurrenceRhythm(occs, pointageItems.length);
  const selectOcc = (start: string) => {
    restored.current = false;
    setSelStart(start);
    setSelectedItems([]); setResponses({}); setLineComments({}); setItemDates({}); setPointedCount(0);
  };
  const currentExecution = latestPointageInPeriod(
    executions, followMode === 'occurrence' ? periodStart : executionDate, periodEnd,
  );
  const initialExecution = followMode === 'occurrence' ? currentExecution : pointageExecutions[0];

  useEffect(() => {
    if (!task || !executionsReady || restored.current) return;
    restored.current = true;
    setFormReady(true);
    if (!initialExecution) {
      if (!pointageItems.length) setDetailsOpen(true);
      return;
    }

    const count = initialExecution.pointedCount ?? 0;
    const checked = initialExecution.pointageCheckedItems
      ?? (initialExecution.pointageItemsSnapshot ?? pointageItems).slice(0, count);
    setPointedCount(count);
    setSelectedItems(checked.filter((item) => pointageItems.includes(item)));
    setResponses(initialExecution.pointageResponses ?? {});
    setLineComments(initialExecution.pointageLineComments ?? {});
    setItemDates(initialExecution.pointageItemDates ?? {});
    setJustification('');
    setProofUri(initialExecution.proofImageUri ?? null);
  }, [executionsReady, initialExecution, pointageItems, task]);

  const projectedTotal = totalDone - (currentExecution ? getExecutionEffectiveValue(currentExecution) : 0) + computedValue;
  const remainingValue = Math.max((task?.targetValue ?? 0) - projectedTotal, 0);
  const recentExecutions = executions.slice(0, 3);
  const previousCount = responseMode === 'three' && hasCountedRule
    ? Object.values(initialExecution?.pointageResponses ?? {}).filter((option) => countedOptionIds.has(option)).length
    : Number(initialExecution?.pointedCount ?? 0);
  const variation = distributionOnly ? undefined : effectivePointedCount - previousCount;
  const rhythm = task ? calculatePointageRhythm(task, pointageExecutions, executionDate, variation) : undefined;
  const late = !!rhythm && rhythm.target > 0 && rhythm.actual < rhythm.target;
  const requiresReason = late && !!task?.requireJustificationOnLate;

  async function saveList(value: string) {
    if (!task) return;
    const next = readPointageItems(value);
    await updateTaskValueConfig(task.id, task.valueConfig, { pointageItems: next });
    setChecklistDraft(undefined);
    setDetailsOpen(false);
  }

  const handleSave = async () => {
    if (!task || !executionsReady || savingRef.current || !pointageItems.length || lockedOcc) return;
    if (requiresReason && !justification.trim()) {
      setSaveMessage('Indiquez le motif du retard avant de valider.');
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      const proofImageUri = proofUri
        ? proofUri.startsWith('http')
          ? proofUri
          : await uploadExecutionProofImage(task.id, proofUri)
        : undefined;
      const checkedItems = pointageItems.filter((item) => selectedItems.includes(item));
      const changes = responseMode === 'check' ? comparePointageChecks(initialExecution, checkedItems) : undefined;
      const beforeResponses = initialExecution?.pointageResponses ?? {};
      const responseChanges = responseMode === 'three' ? [...new Set([...Object.keys(beforeResponses), ...Object.keys(currentResponses)])]
        .filter((item) => beforeResponses[item] !== currentResponses[item])
        .map((item) => ({ item, before: beforeResponses[item], after: currentResponses[item] })) : undefined;
      const payload = {
        date: currentExecution?.date ?? recordDate,
        pointageValidatedAt: new Date().toISOString(),
        pointageEventDate: executionDate,
        pointageAuthor: user?.displayName?.trim() || user?.email || undefined,
        pointageDelta: variation,
        pointageRhythm: rhythm,
        pointageResponseChanges: responseChanges,
        reportStatus: 'draft' as const,
        justificationRequired: requiresReason,
        justification: requiresReason ? justification.trim() : undefined,
        status: effectivePointedCount > 0 ? 'done' as const : 'not_done' as const,
        value: computedValue,
        pointedCount: effectivePointedCount,
        pointedTotal: totalPoints,
        pointageResponses: responseMode === 'three' ? currentResponses : undefined,
        pointageLineComments: lineComments,
        pointageItemDates: Object.fromEntries(Object.entries(itemDates).filter(([item]) => pointageItems.includes(item) && (selectedItems.includes(item) || !!currentResponses[item]))),
        ...(currentExecution?.quickSource?{quickSource:currentExecution.quickSource}:{}),
        pointageItemsSnapshot: pointageItems,
        ...(responseMode === "check" && pointageItems.length ? {
          pointageCheckedItems: checkedItems,
          ...(changes ? { pointageCheckChanges: changes } : {}),
        } : {}),
        pointageOptionsSnapshot: responseOptions,
        pointageResponseMode: responseMode,
        pointageComment: observation.trim() || undefined,
        trackingType: 'pointage' as const,
        note: observation.trim() || undefined,
        ...(proofImageUri ? { proofImageUri } : {}),
      };
      let executionId = currentExecution?.id;
      if (currentExecution) {
        await revisePointage(task, currentExecution, payload);
      } else {
        const saved = await saveExecution(task.id, payload, { executionId: 'pointage-' + (followMode === 'occurrence' ? periodStart : executionDate) });
        if (saved.pointageValidatedAt !== payload.pointageValidatedAt) {
          throw new Error('Ce pointage vient d’être validé. Rouvrez-le pour continuer.');
        }
        executionId = saved.id;
      }
      router.replace({ pathname: '/reportDetail', params: { taskId: task.id, executionId: executionId ?? '', saved: '1' } });
    } catch (serviceError) {
      logAppError('PointageScreen.handleSave', serviceError);
      Alert.alert('Erreur', serviceError instanceof Error ? serviceError.message : 'Enregistrement impossible.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  if (loading || (task && !formReady && !error)) {
    return (
      <ScreenContainer>
        <LoadingState label="Chargement de la tache..." />
      </ScreenContainer>
    );
  }

  if (error) {
    return (
      <ScreenContainer>
        <ErrorState title="Impossible de charger la tache" description={error} />
      </ScreenContainer>
    );
  }

  if (!task) { return <ScreenContainer><ErrorState title="Ling introuvable" description="Cette Ling est indisponible." /></ScreenContainer>; }

  const toggleItem = (item: string) => {
    setSelectedItems((current) => {
      const removing = current.includes(item);
      setItemDates((dates) => {
        const next = { ...dates };
        if (removing) delete next[item]; else next[item] = new Date().toISOString();
        return next;
      });
      const next = removing
        ? current.filter((value) => value !== item)
        : [...current, item];
      setPointedCount(next.length);
      return next;
    });
  };

  return (
    <ScreenContainer scrollable={false}>
      <ScrollView
        bounces={false}
        overScrollMode="never"
        style={{ flex: 1 }}
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {followMode === 'occurrence' && occs.length > 0 ? (
          <View style={{ gap: 8 }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {occs.map((o) => {
                const on = o.start === periodStart;
                const sub = o.status === 'excluded' ? 'exclue' : o.status === 'future' ? 'à venir' : `${Math.min(o.checked, o.total)}/${o.total}`;
                return (
                  <Pressable key={o.start} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`Occurrence ${o.label}, ${sub}`} onPress={() => selectOcc(o.start)}
                    style={{ alignItems: 'center', backgroundColor: on ? activePalette.primaryContainer : colors.background, borderColor: on ? activePalette.primary : colors.border, borderRadius: 12, borderStyle: o.status === 'excluded' ? 'dashed' : 'solid', borderWidth: 1.5, minWidth: 58, opacity: o.status === 'excluded' || o.status === 'future' ? 0.6 : 1, paddingHorizontal: 10, paddingVertical: 6 }}>
                    <Text style={{ color: colors.subtleText, fontSize: 11, fontWeight: '800' }}>{o.label}</Text>
                    <Text style={{ color: o.status === 'done' ? activePalette.success : o.status === 'late' ? activePalette.danger : colors.text, fontSize: 13, fontWeight: '800' }}>{sub}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            {task?.endDate ? (
              <Text style={styles.checklistHint}>
                Rythme réel : <Text style={{ fontWeight: '800' }}>{occRhythm.actual} / {occRhythm.expected}</Text>{occRhythm.late ? ` · ${occRhythm.late} de retard` : ''}
                {occRhythm.excluded ? ` · ${occRhythm.excluded} exclue${occRhythm.excluded > 1 ? 's' : ''}` : ''}{occRhythm.exceptions ? ` · ${occRhythm.exceptions} exception${occRhythm.exceptions > 1 ? 's' : ''}` : ''}
              </Text>
            ) : <Text style={styles.checklistHint}>Ajoutez une période pour voir le rythme.</Text>}
            {lockedOcc ? <Text style={styles.checklistHint}>{activeOcc?.status === 'excluded' ? 'Cette occurrence est exclue par vos règles : elle n’est pas comptée.' : 'Cette occurrence n’a pas encore commencé.'}</Text> : null}
            {activeOcc?.exception ? <Text style={styles.checklistHint}>Une exception s’applique à cette occurrence.</Text> : null}
          </View>
        ) : null}

        <View style={styles.heroCard}>
          <Text style={styles.heroInstruction}>
            {followMode === "occurrence" ? "Occurrence du " + formatHumanDate(periodStart) : formatHumanDate(executionDate)}
          </Text>
          <View style={styles.heroMainRow}>
            <View style={styles.heroValueBlock}>
              <AnimatedResult value={computedValue + (!distributionOnly && mode === 'percent' ? ' %' : '')} style={styles.value} />
              <Text style={styles.subtitle}>
                {distributionOnly ? 'Réponses saisies' : getPointageModeLabel(mode)} · {effectivePointedCount} sur {totalPoints}
              </Text>
            </View>
            {totalPoints > 0 ? <View style={styles.heroAside}>
              <Text style={styles.heroAsideLabel}>Dans cette liste</Text>
              <Text style={styles.heroAsideValue}>{Math.max(0, totalPoints - effectivePointedCount)}</Text>
              <Text style={styles.heroAsideHint}>à traiter</Text>
            </View> : null}
          </View>
          <Text style={styles.heroInstruction}>
            {pointageItems.length
              ? responseMode === 'three'
              ? 'Touchez une appréciation. Touchez-la de nouveau pour la retirer.'
              : 'Cochez chaque élément réalisé. Ling convertira automatiquement le total en nombre ou en pourcentage.'
              : 'Ajoutez ou retirez des points pour refleter votre execution du jour.'}
          </Text>
          {responseMode === 'check' && pointageItems.length > 0 && initialExecution &&
            !initialExecution.pointageCheckedItems && (initialExecution.pointedCount ?? 0) > 0 ? (
              <Text style={styles.heroInstruction}>
                Seul le nombre de coches avait été enregistré. Vérifiez les lignes avant de sauvegarder.
              </Text>
            ) : null}
          {variation != null ? (
            <Text style={styles.variationText}>
              Variation {variation >= 0 ? '+' : ''}{variation} sur cette exécution
            </Text>
          ) : null}
          {rhythm ? <Text style={styles.heroInstruction}>
            Rythme {pointagePeriodLabel[rhythm.period]} · {rhythm.actual}{rhythm.target ? ' / ' + rhythm.target : ' points'}{late ? ' · ' + (rhythm.target - rhythm.actual) + ' de retard' : ''}
          </Text> : null}
        </View>

        {pointageItems.length ? (
          <View style={styles.checklistCard}>
            <View style={styles.checklistHeader}>
              <Text style={styles.sectionTitle}>Liste à suivre</Text>
              <Text style={styles.checklistCount}>
                {effectivePointedCount} / {pointageItems.length}
              </Text>
            </View>
            <View style={styles.checklistProgressTrack}>
              <View
                style={[
                  styles.checklistProgressFill,
                  {
                    width: `${
                      pointageItems.length
                        ? Math.round((effectivePointedCount / pointageItems.length) * 100)
                        : 0
                    }%`,
                  },
                ]}
              />
            </View>
            {configuredRows.map((item) => {
              if (item.startsWith('§ ')) return <Text key={item} style={styles.sectionTitle}>{item.slice(2)}</Text>;
              const selected = selectedItems.includes(item);
              const comment = lineComments[item];
              const chosen = responseOptions.find((option) => option.id === responses[item]);
              const done = responseMode === 'three' ? !!chosen : selected;
              const stamp = formatItemStamp(itemDates[item]);
              return <Pressable key={item} accessibilityRole="button" accessibilityLabel={responseMode === 'three' ? `Pointer ${item}` : `${done ? 'Décocher' : 'Cocher'} ${item}`}
                accessibilityState={{ checked: done, disabled: lockedOcc }} style={[styles.focusItem, lockedOcc && { opacity: 0.5 }]}
                onPress={() => { if (lockedOcc) return; if (responseMode === 'three') { if (!itemDates[item]) setItemDates((d) => ({ ...d, [item]: new Date().toISOString() })); setTimeDraft(''); setSheetItem(item); } else toggleItem(item); }}>
                <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
                  <View style={[styles.circle, done && styles.circleOn]}>{done ? <Ionicons name="checkmark" size={17} color="#FFFFFF" /> : null}</View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[styles.checkItemLabel, done && { color: colors.subtleText, textDecorationLine: 'line-through' }]}>{item}</Text>
                    {done && stamp ? (
                      <Pressable accessibilityRole="button" accessibilityLabel={`Modifier la date de ${item}`} hitSlop={6} onPress={() => { setTimeDraft(''); setSheetItem(item); }}>
                        <Text style={styles.checklistHint}>Pointé le <Text style={{ color: activePalette.primary, fontWeight: '800' }}>{stamp}</Text></Text>
                      </Pressable>
                    ) : null}
                    {comment ? <Text style={[styles.checklistHint, { fontStyle: 'italic' }]}>« {comment} »</Text> : null}
                  </View>
                  {chosen ? <Text style={[styles.checkItemLabel, { color: chosen.color || activePalette.primary, flex: 0, fontSize: 13, fontWeight: '800' }]}>{chosen.label}</Text> : null}
                </View>
              </Pressable>;
            })}
          </View>
        ) : (
          <View style={styles.emptyListCard}>
            <Ionicons name="list-outline" size={22} color={colors.primary} />
            <Text style={styles.emptyListTitle}>Liste à suivre vide</Text>
            <Text style={styles.emptyListText}>Ajoutez un premier élément pour commencer le pointage.</Text>
          </View>
        )}

        {requiresReason ? <View style={styles.justificationCard}>
          <Text style={styles.sectionTitle}>Justification du retard</Text>
          <TextInput accessibilityLabel="Justification du retard" value={justification}
            onChangeText={(value) => { setJustification(value); setSaveMessage(''); }} multiline
            placeholder="Expliquez le retard…" placeholderTextColor={colors.subtleText} style={styles.justificationInput} />
        </View> : null}
        {saveMessage ? <Text accessibilityRole="alert" style={styles.checklistHint}>{saveMessage}</Text> : null}
        <FocusButton label={pointageItems.length ? 'Plus · note, preuve et historique' : 'Ajouter un élément'} onPress={() => setDetailsOpen(true)} />
      </ScrollView>
      <View style={styles.fixedAction}>
        <FocusButton primary label={saving ? "Enregistrement…" : "Enregistrer le pointage"} disabled={saving || !pointageItems.length || lockedOcc} onPress={handleSave} />
      </View>
      <FocusDetails visible={detailsOpen} title="Liste à suivre et détails" onClose={() => { setDetailsOpen(false); setChecklistDraft(undefined); }}>
        {task.toolOnly?<FocusButton label="Options" onPress={()=>{setDetailsOpen(false);router.push({pathname:"/Parameters",params:{taskId:task.id,toolMode:"window"}});}} />:null}
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Cumulé</Text>
            <Text style={styles.statValue}>{totalDone}</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Projection</Text>
            <Text style={styles.statValue}>{projectedTotal}</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Objectif global</Text>
            <Text style={styles.statStatus}>{remainingValue > 0 ? remainingValue + ' restant' : 'Atteint'}</Text>
          </View>
        </View>

        <PointageItemsEditor value={checklistDraft ?? writePointageItems(configuredRows)} onChange={setChecklistDraft} />
        {checklistDraft !== undefined ? <FocusButton primary label="Enregistrer et pointer" onPress={async () => {
          try { await saveList(checklistDraft); }
          catch { Alert.alert('Liste non enregistrée', 'Réessayez.'); }
        }} /> : null}

        <ExecutionProofPicker value={proofUri} onChange={setProofUri} />

        <View style={styles.justificationCard}>
          <Text style={styles.checklistHint}>Commentaire général</Text>
          <TextInput
            accessibilityLabel="Commentaire général"
            value={observation}
            onChangeText={setObservation}
            placeholder="Ajouter un commentaire…"
            placeholderTextColor={colors.subtleText}
            multiline
            style={styles.justificationInput}
          />
        </View>

        <View style={styles.compactCard}>
          <View style={styles.compactHeaderRow}>
            <Text style={styles.sectionTitle}>Historique récent</Text>
            <Text style={styles.checklistHint}>{recentExecutions.length} {recentExecutions.length > 1 ? 'entrées' : 'entrée'}</Text>
          </View>
          {recentExecutions.length ? recentExecutions.map((execution) => (
            <View key={execution.id} style={styles.historyItem}>
              <View>
                <Text style={styles.historyTitle}>{formatHumanDate(execution.date)}</Text>
                <Text style={styles.historyMeta}>{formatExecutionStatus(execution.status)} • {formatExecutionTime(execution)}</Text>
              </View>
              <Text style={styles.historyValue}>{getExecutionEffectiveValue(execution)}</Text>
            </View>
          )) : (
            <Text style={styles.checklistHint}>Aucune exécution pour le moment.</Text>
          )}
        </View>

      </FocusDetails>
      <FocusDetails visible={!!sheetItem} title={sheetItem || ''} onClose={() => setSheetItem(null)}>
        {sheetItem ? <>
          {responseMode === 'three' ? <View style={{ flexDirection: 'row', gap: 6 }}>
            {responseOptions.map((option) => <Pressable key={option.id} accessibilityRole="button" accessibilityState={{ selected: responses[sheetItem] === option.id }}
              style={[styles.optionButton, { flexBasis: 0 }, responses[sheetItem] === option.id && styles.optionButtonActive]}
              onPress={() => setResponses((current) => ({ ...current, [sheetItem]: option.id }))}>
              {option.icon ? <Ionicons name={option.icon} color={option.color || colors.primary} size={18} /> : null}
              <Text style={[styles.optionLabel, responses[sheetItem] === option.id && styles.optionLabelActive]}>{option.label}</Text>
            </Pressable>)}
          </View> : null}
          <Text style={styles.checklistHint}>Date de pointage : <Text style={{ fontWeight: '800' }}>{formatItemStamp(itemDates[sheetItem]) || '—'}</Text></Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {([['Aujourd’hui', 0], ['Hier', -1], ['Avant-hier', -2]] as const).map(([label, off]) => <Pressable key={label} accessibilityRole="button" style={styles.optionButton}
              onPress={() => setItemDates((d) => ({ ...d, [sheetItem]: editItemStamp(d[sheetItem], { dayOffset: off }) }))}><Text style={styles.optionLabel}>{label}</Text></Pressable>)}
          </View>
          <TextInput accessibilityLabel="Heure" value={timeDraft} onChangeText={(v) => { setTimeDraft(v); if (/^\d{1,2}[:h]\d{2}$/.test(v.trim())) setItemDates((d) => ({ ...d, [sheetItem]: editItemStamp(d[sheetItem], { time: v }) })); }}
            placeholder="Heure, ex. 06:40" placeholderTextColor={colors.subtleText} style={styles.justificationInput} />
          {responseMode === 'three' ? <TextInput accessibilityLabel="Observation" multiline value={lineComments[sheetItem] ?? ''} onChangeText={(v) => setLineComments((c) => ({ ...c, [sheetItem]: v }))}
            placeholder="Observation (facultative)" placeholderTextColor={colors.subtleText} style={styles.justificationInput} /> : null}
          <FocusButton primary label="Valider" onPress={() => {
            if (responseMode === 'three' && !responses[sheetItem]) setItemDates((d) => { const n = { ...d }; delete n[sheetItem]; return n; });
            setSheetItem(null);
          }} />
          {responseMode === 'three' && responses[sheetItem] ? <FocusButton label="Retirer le pointage" onPress={() => { setResponses((c) => { const n = { ...c }; delete n[sheetItem]; return n; }); setItemDates((d) => { const n = { ...d }; delete n[sheetItem]; return n; }); setSheetItem(null); }} />
            : responseMode === 'check' && selectedItems.includes(sheetItem) ? <FocusButton label="Décocher" onPress={() => { toggleItem(sheetItem); setSheetItem(null); }} /> : null}
        </> : null}
      </FocusDetails>
      <FocusDetails visible={!!commentingItem} title={commentingItem || 'Note'} onClose={() => setCommentingItem(null)}>
        {commentingItem ? <TextInput
          accessibilityLabel="Note sur cet élément"
          value={lineComments[commentingItem] ?? ''}
          onChangeText={(value) => setLineComments((current) => ({ ...current, [commentingItem]: value }))}
          multiline
          style={styles.justificationInput}
        /> : null}
        <FocusButton primary label="Valider la note" onPress={() => setCommentingItem(null)} />
      </FocusDetails>
    </ScreenContainer>
  );
}

function formatExecutionStatus(status: Execution['status']) {
  if (status === 'done') return 'Terminé';
  if (status === 'not_done') return 'Non fait';
  return 'En attente';
}

function formatExecutionTime(execution: Execution) {
  return execution.createdAt ? formatClockTime(execution.createdAt) : '00:00:00';
}

const styles = StyleSheet.create({
  emptyListCard: { alignItems: 'center', backgroundColor: colors.surface, borderRadius: radii.xl, gap: 5, padding: spacing.xl, ...shadow.card },
  emptyListTitle: { color: colors.text, fontSize: 15, fontWeight: '900' },
  emptyListText: { color: colors.subtleText, fontSize: 12, lineHeight: 18, textAlign: 'center' },

  variationText: { color: activePalette.gold, fontSize: 13, fontWeight: '800', marginTop: 4 },
  pointMain: { alignItems: 'center', flexDirection: 'row', gap: 6 },
  lineCommentButton: { alignItems: 'center', height: 26, justifyContent: 'center', width: 24 },
  lineCommentText: { color: colors.subtleText, fontSize: 12, fontStyle: 'italic', lineHeight: 16, marginTop: 2 },
  lineCommentEditor: { alignItems: 'center', flexDirection: 'row', gap: 6, marginTop: 3 },
  lineCommentInput: { backgroundColor: colors.background, borderColor: colors.border, borderRadius: 8, borderWidth: 1, color: colors.text, flex: 1, fontSize: 12, minHeight: 34, paddingHorizontal: 8 },
  lineCommentOk: { alignItems: 'center', borderColor: colors.primary, borderRadius: 7, borderWidth: 1, height: 32, justifyContent: 'center', paddingHorizontal: 10 },
  lineCommentOkText: { color: colors.primary, fontSize: 11, fontWeight: '800' },
  checkToggle: { alignItems: 'center', borderColor: colors.border, borderRadius: 99, borderWidth: 1, flexDirection: 'row', gap: 4, paddingHorizontal: 8, paddingVertical: 5 },
  checkToggleSelected: { backgroundColor: colors.muted, borderColor: colors.primary },
  checkToggleText: { color: colors.subtleText, fontSize: 11, fontWeight: '700' },
  checkToggleTextSelected: { color: colors.primary },
  addItemCard: { backgroundColor: colors.surface, borderRadius: radii.xl, gap: 5, padding: spacing.lg, ...shadow.card },
  addItemRow: { alignItems: 'center', flexDirection: 'row', gap: 6, marginTop: 2 },
  addItemInput: { backgroundColor: colors.background, borderColor: colors.border, borderRadius: 9, borderWidth: 1, color: colors.text, flex: 1, fontSize: 12, height: 40, paddingHorizontal: 9 },
  addItemButton: { alignItems: 'center', backgroundColor: colors.primary, borderRadius: 9, height: 40, justifyContent: 'center', width: 40 },

  content: { gap: spacing.md, justifyContent: 'center', paddingBottom: spacing.xxl },
  card: { backgroundColor: colors.surface, borderRadius: radii.xl, gap: spacing.sm, padding: spacing.lg, ...shadow.card },
  compactCard: { backgroundColor: colors.surface, borderRadius: radii.xl, gap: spacing.sm, padding: spacing.lg, ...shadow.card },
  heroCard: { backgroundColor: activePalette.surface, borderRadius: radii.xl, gap: spacing.sm, padding: spacing.lg, ...shadow.card },
  heroMainRow: { alignItems: 'center', flexDirection: 'row', gap: spacing.md },
  heroValueBlock: { flex: 1, gap: 4 },
  heroAside: {
    alignItems: 'center',
    backgroundColor: activePalette.surfaceSecondary,
    borderRadius: radii.lg,
    minWidth: 92,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  heroAsideLabel: { color: activePalette.textSecondary, fontSize: 14, fontWeight: '700' },
  heroAsideValue: { color: activePalette.onAccent, fontSize: 25, fontWeight: '800' },
  heroAsideHint: { color: activePalette.textSecondary, fontSize: 13 },
  heroInstruction: { color: activePalette.textSecondary, fontSize: 14, lineHeight: 20 },
  checklistHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  checklistCount: {
    color: colors.primary,
    fontSize: 14,
    fontWeight: '800',
  },
  checklistProgressTrack: {
    backgroundColor: colors.border,
    borderRadius: 999,
    height: 6,
    overflow: 'hidden',
  },
  checklistProgressFill: {
    backgroundColor: colors.primary,
    borderRadius: 999,
    height: 6,
  },
  checklistCard: { backgroundColor: colors.surface, borderRadius: radii.xl, gap: spacing.md, padding: spacing.lg, ...shadow.card },
  title: { color: activePalette.onAccent, fontSize: 25, fontWeight: '800' },
  value: { color: activePalette.onAccent, fontSize: 44, fontWeight: '900' },
  subtitle: { color: activePalette.textSecondary, fontSize: 14, lineHeight: 20 },
  sectionTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
  checklistHint: { color: colors.subtleText, fontSize: 15, lineHeight: 20 },
  checklist: { gap: spacing.sm },
  checkItem: { alignItems: 'center', backgroundColor: colors.muted, borderColor: colors.border, borderRadius: radii.lg, borderWidth: 1, flexDirection: 'row', gap: spacing.sm, minHeight: 52, paddingHorizontal: spacing.md, paddingVertical: 12 },
  checkItemSelected: { backgroundColor: 'rgba(32, 192, 111, 0.12)', borderColor: colors.primary },
  checkItemMark: { color: colors.subtleText, fontSize: 20, fontWeight: '700' },
  checkItemMarkSelected: { color: colors.primary },
  pointRow: { gap: 6 },
  optionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  optionButton: { backgroundColor: colors.muted, borderColor: colors.border, borderRadius: 8, borderWidth: 1, flexGrow: 1, flexBasis: '27%', minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  optionButtonActive: { backgroundColor: 'rgba(32,192,111,0.16)', borderColor: colors.primary },
  optionLabel: { color: colors.subtleText, fontSize: 13, textAlign: 'center', fontWeight: '700' },
  optionLabelActive: { color: colors.primary },
  focusItem: { flex: 1, minWidth: 0, gap: 7, padding: 9, borderWidth: 1, borderColor: colors.border, borderRadius: 12, backgroundColor: colors.background },
  fixedAction: { paddingVertical: 8, borderTopWidth: 1, borderColor: colors.border },
  circle: { alignItems: 'center', borderColor: colors.border, borderRadius: 15, borderWidth: 2, height: 30, justifyContent: 'center', width: 30 },
  circleOn: { backgroundColor: activePalette.success, borderColor: activePalette.success },
  checkItemLabel: { color: colors.text, flex: 1, fontSize: 16, fontWeight: '600' },
  checkItemLabelSelected: { color: colors.primary },
  justificationCard: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radii.lg, borderWidth: 1, gap: 4, padding: 10 },
  justificationInput: { color: colors.text, fontSize: 13, minHeight: 52, paddingVertical: 6, textAlignVertical: 'top' },
  actions: { flexDirection: 'row', gap: spacing.sm },
  statsRow: { flexDirection: 'row', gap: spacing.sm },
  statCard: { backgroundColor: colors.surface, borderRadius: radii.lg, flex: 1, gap: 2, paddingHorizontal: spacing.md, paddingVertical: 12, ...shadow.card },
  statLabel: { color: colors.subtleText, fontSize: 14, fontWeight: '700' },
  statValue: { color: colors.text, fontSize: 24, fontWeight: '800' },
  statHint: { color: colors.subtleText, fontSize: 14 },
  statStatus: { color: colors.primary, fontSize: 17, fontWeight: '800', marginTop: 4 },
  compactHeaderRow: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  historyItem: { alignItems: 'center', borderTopColor: colors.border, borderTopWidth: 1, flexDirection: 'row', justifyContent: 'space-between', paddingTop: 10 },
  historyTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
  historyMeta: { color: colors.subtleText, fontSize: 14 },
  historyValue: { color: colors.primary, fontSize: 17, fontWeight: '800' },
});
