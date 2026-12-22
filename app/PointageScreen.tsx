import { FocusButton, FocusDetails } from '@/components/FocusLayout';
import { openWindowOptions } from '@/utils/windowOptionsBus';
import { settingsRoute, usesStandardPath } from '@/utils/lingActions';
import { TimeInput } from '@/components/kit/DateTimeInput';
import { useExecutionParams, useIsEmbeddedExecution } from '@/utils/embeddedExecution';
import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NumberOriginSheet, type NumberOrigin } from '@/components/NumberOriginSheet';
import { ExecBar, ExecChip, ExecField, ExecFoot, ExecLine, ExecLines, ExecZone, shortDay } from '@/components/ExecWindow';

import { AliveCheck, AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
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
  const insets = useSafeAreaInsets();
  const [newItem, setNewItem] = useState('');
  const [numberOrigin, setNumberOrigin] = useState<NumberOrigin | null>(null);
  const { taskId } = useExecutionParams<{ taskId: string }>();
  const embedded = useIsEmbeddedExecution();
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
        navigation.setOptions({ title: data?.title ?? 'Pointage', headerShown: false });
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

  async function addItem() {
    const text = newItem.trim();
    if (!task || !text) return;
    try {
      await saveList(writePointageItems([...configuredRows, text]));
      setNewItem('');
    } catch { Alert.alert('Point non ajouté', 'Réessayez.'); }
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

  const standard = !embedded && usesStandardPath(task);
  const doneCount = effectivePointedCount;
  const pct = totalPoints ? Math.min(100, Math.round((doneCount / totalPoints) * 100)) : 0;
  const footBottom = Math.max(insets.bottom, 0);
  return (
    <View style={{ backgroundColor: activePalette.background, flex: 1, paddingHorizontal: 12, paddingTop: Platform.OS === 'web' ? 0 : insets.top }}>
      <ExecBar title={task.title} onBack={() => router.back()} dateLabel={shortDay(executionDate)}
        proof={standard ? undefined : <ExecutionProofPicker icon value={proofUri} onChange={setProofUri} />}
        onOptions={() => setDetailsOpen(true)} />
      <ScrollView
        bounces={false}
        overScrollMode="never"
        style={{ flex: 1 }}
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ gap: 8, paddingBottom: 59 + footBottom + 12 }}
        showsVerticalScrollIndicator={false}
      >
        <ExecZone label={distributionOnly ? 'RÉPONSES' : 'COCHÉS'} big={String(doneCount)} unit={distributionOnly ? undefined : `/ ${totalPoints}`}
          percent={distributionOnly ? undefined : pct}
          onPress={() => setNumberOrigin({
            label: distributionOnly ? 'RÉPONSES' : 'COCHÉS', value: distributionOnly ? String(doneCount) : `${doneCount} / ${totalPoints}`,
            tone: totalPoints > 0 && doneCount >= totalPoints ? 'ok' : late ? 'warn' : 'plain',
            status: totalPoints === 0 ? 'Ta liste est vide' : doneCount >= totalPoints ? 'Tout est fait, bravo' : `${doneCount} sur ${totalPoints} · il reste ${totalPoints - doneCount}${late ? ' · tu es en retard sur le rythme' : ''}`,
            tips: totalPoints === 0 ? ['Ajoute des points dans le champ du haut pour commencer.']
              : doneCount < totalPoints ? ['Coche d’abord ce qui est déjà fait, puis traite le reste.', 'Un point qui ne sert plus ? Retire-le de la liste dans les réglages.'] : [],
            settingsHint: 'la liste',
          })}
          right={distributionOnly ? undefined : <>{`reste ${Math.max(0, totalPoints - doneCount)} · `}<Text style={{ color: activePalette.primary }}>{`${mode === 'percent' ? computedValue : pct} %`}</Text></>}>
          {followMode === 'occurrence' && occs.length > 0 ? (
            <View style={{ flexDirection: 'row', gap: 4, marginTop: 6 }}>
              {occs.slice(-7).map((o) => {
                const on = o.start === periodStart;
                const sub = o.status === 'excluded' ? '—' : o.status === 'future' ? '—' : `${Math.min(o.checked, o.total)}/${o.total}`;
                return (
                  <Pressable key={o.start} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`Occurrence ${o.label}, ${sub}`} onPress={() => selectOcc(o.start)}
                    style={{ alignItems: 'center', backgroundColor: on ? activePalette.primaryContainer : activePalette.surfaceSecondary, borderRadius: 6, flex: 1, paddingVertical: 2 }}>
                    <Text numberOfLines={1} style={{ color: on ? activePalette.primary : activePalette.textMuted, fontSize: 8.5, fontWeight: '700' }}>{o.label}</Text>
                    <Text style={{ color: activePalette.primary, fontSize: 10, fontWeight: '800' }}>{sub}</Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </ExecZone>
        {followMode === 'occurrence' && occs.length > 0 ? (
          <Text style={styles.checklistHint}>
            {task?.endDate ? `Rythme réel : ${occRhythm.actual} / ${occRhythm.expected}${occRhythm.late ? ` · ${occRhythm.late} de retard` : ''}` : 'Ajoutez une période pour voir le rythme.'}
            {lockedOcc ? (activeOcc?.status === 'excluded' ? ' · occurrence exclue par vos règles' : ' · occurrence à venir') : ''}
          </Text>
        ) : null}
        {late ? <Text style={{ color: activePalette.danger, fontSize: 12, fontWeight: '800' }}>Retard sur le rythme</Text> : null}

        <ExecField plus onPlus={() => void addItem()}>
          <TextInput value={newItem} onChangeText={setNewItem} onSubmitEditing={() => void addItem()} accessibilityLabel="Ajouter un point"
            placeholder="Ajouter un point, puis Entrée" placeholderTextColor={activePalette.textMuted} returnKeyType="done"
            // @ts-expect-error dataSet n'existe que sur react-native-web : règle CSS de la fenêtre compacte
            dataSet={{ lingCompact: '1' }}
            style={{ backgroundColor: 'transparent', borderWidth: 0, color: activePalette.text, flex: 1, fontSize: 16, fontWeight: '600', minHeight: 28, paddingHorizontal: 0, paddingVertical: 0 }} />
        </ExecField>

        {pointageItems.length ? (
          <ExecLines>
            {configuredRows.map((item, rowIndex) => {
              if (item.startsWith('§ ')) return <Text key={item} style={{ color: activePalette.textMuted, fontSize: 10, fontWeight: '800', letterSpacing: 0.7, paddingHorizontal: 12, paddingTop: 8 }}>{item.slice(2).toUpperCase()}</Text>;
              const selected = selectedItems.includes(item);
              const comment = lineComments[item];
              const chosen = responseOptions.find((option) => option.id === responses[item]);
              const done = responseMode === 'three' ? !!chosen : selected;
              const stamp = formatItemStamp(itemDates[item]);
              const tone = chosen ? (chosen.countsAsDone ? 'ok' : chosen.id === 'non_ok' ? 'ko' : 'mo') : 'ok';
              return (
                <View key={item} style={lockedOcc ? { opacity: 0.5 } : undefined}>
                  <ExecLine first={rowIndex === 0} circle={done ? '✓' : ''} circleTone={done ? 'ok' : 'none'} name={item}
                    sub={done && stamp ? `Coché le ${stamp}` : comment ? `« ${comment} »` : undefined}
                    right={chosen ? <ExecChip label={chosen.label} tone={tone} /> : undefined}
                    onPress={() => { if (lockedOcc) return; if (responseMode === 'three') { if (!itemDates[item]) setItemDates((d) => ({ ...d, [item]: new Date().toISOString() })); setTimeDraft(''); setSheetItem(item); } else toggleItem(item); }}
                    onLongPress={done ? () => { setTimeDraft(''); setSheetItem(item); } : undefined} />
                </View>
              );
            })}
          </ExecLines>
        ) : (
          <View style={styles.emptyListCard}>
            <Ionicons name="list-outline" size={22} color={colors.primary} />
            <Text style={styles.emptyListTitle}>Liste à suivre vide</Text>
            <Text style={styles.emptyListText}>Ajoutez un premier point dans le champ ci-dessus pour commencer le pointage.</Text>
          </View>
        )}

        {requiresReason ? <View style={styles.justificationCard}>
          <Text style={styles.sectionTitle}>Justification du retard</Text>
          <TextInput accessibilityLabel="Justification du retard" value={justification}
            onChangeText={(value) => { setJustification(value); setSaveMessage(''); }} multiline
            placeholder="Expliquez le retard…" placeholderTextColor={colors.subtleText} style={styles.justificationInput} />
        </View> : null}
        {saveMessage ? <Text accessibilityRole="alert" style={styles.checklistHint}>{saveMessage}</Text> : null}
      </ScrollView>
      <NumberOriginSheet data={numberOrigin} onClose={() => setNumberOrigin(null)}
        onSettings={() => router.push(settingsRoute(task) as never)}
        onReports={() => router.push({ pathname: '/LingDashboardScreen', params: { taskId: task.id, page: 'history' } } as never)} />
      <ExecFoot onCancel={() => router.back()} onOk={handleSave} busy={saving} disabled={!pointageItems.length || lockedOcc} bottomInset={footBottom} />
      <FocusDetails visible={detailsOpen} title="Liste à suivre et détails" onClose={() => { setDetailsOpen(false); setChecklistDraft(undefined); }}>
        {task.toolOnly?<FocusButton label="Options" onPress={()=>{setDetailsOpen(false);openWindowOptions(task.id);}} />:null}
        <View style={styles.justificationCard}>
          <Text style={styles.checklistHint}>{distributionOnly ? 'Réponses saisies' : getPointageModeLabel(mode)} · {effectivePointedCount} sur {totalPoints} · valeur {computedValue}{!distributionOnly && mode === 'percent' ? ' %' : ''}</Text>
          {variation != null ? <Text style={styles.variationText}>Variation {variation >= 0 ? '+' : ''}{variation} sur cette exécution</Text> : null}
          {rhythm ? <Text style={styles.checklistHint}>Rythme {pointagePeriodLabel[rhythm.period]} · {rhythm.actual}{rhythm.target ? ' / ' + rhythm.target : ' points'}{late ? ' · ' + (rhythm.target - rhythm.actual) + ' de retard' : ''}</Text> : null}
          <Text style={styles.checklistHint}>{responseMode === 'three' ? 'Touchez une appréciation. Touchez-la de nouveau pour la retirer.' : 'Cochez chaque élément réalisé. Ling convertit le total en nombre ou en pourcentage.'}</Text>
        </View>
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

        {standard ? null : <><ExecutionProofPicker value={proofUri} onChange={setProofUri} />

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
        </View></>}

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
          <TimeInput accessibilityLabel="Heure" value={timeDraft} onChangeText={(v) => { setTimeDraft(v); if (/^\d{1,2}[:h]\d{2}$/.test(v.trim())) setItemDates((d) => ({ ...d, [sheetItem]: editItemStamp(d[sheetItem], { time: v }) })); }}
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
    </View>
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
  lineCommentOkText: { color: colors.primary, fontSize: 12, fontWeight: '800' },
  checkToggle: { alignItems: 'center', borderColor: colors.border, borderRadius: 99, borderWidth: 1, flexDirection: 'row', gap: 4, paddingHorizontal: 8, paddingVertical: 5 },
  checkToggleSelected: { backgroundColor: colors.muted, borderColor: colors.primary },
  checkToggleText: { color: colors.subtleText, fontSize: 12, fontWeight: '700' },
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
  justificationInput: { color: colors.text, fontSize: 20, minHeight: 60, paddingVertical: 6, textAlignVertical: 'top', fontWeight: '700', },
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
