import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import {
  buildInitialSettings,
  createCountingColumnId,
  MAX_COUNTING_COLUMNS,
  MAX_PRIMARY_COLUMNS,
  MAX_SECONDARY_COLUMNS,
  sampleCountingRow,
  summarizeCountingRow,
  withAlpha,
} from '@/components/countingListModel';
import {
  getTaskById,
  updateTaskFields,
  updateTaskValueConfig,
} from '@/services/tasksService';
import { activePalette as p } from '@/utils/activePalette';
import { logAppError } from '@/utils/logger';
import type { CountingColumn, Task } from '@/utils/types';

const gold = p.primary;
const onGold = p.primaryText;
const goldSoft = withAlpha(gold, 0.1);
const goldLine = withAlpha(gold, 0.45);
const goldStrongLine = withAlpha(gold, 0.6);
const dangerSoft = withAlpha(p.danger, 0.12);
const dangerLine = withAlpha(p.danger, 0.45);

function parseObjectiveInput(raw: string): number | null {
  const cleaned = raw.trim();
  if (!/^\d+$/.test(cleaned)) return null;
  const numeric = Number(cleaned);
  if (!Number.isSafeInteger(numeric) || numeric < 1) return null;
  return numeric;
}

/**
 * Étape 1/3 de la maquette : « Paramétrage — Liste comptage ».
 * Applique le nom, l'objectif (nombre de lignes) et les colonnes (2 principales
 * + 3 secondaires max). Les étapes 2/3 et 3/3 n'existent pas : « Continuer »
 * enregistre et revient à l'écran précédent (ou à la Liste comptage).
 */
export default function CountingListSettingsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { taskId } = useLocalSearchParams<{ taskId?: string }>();

  const [columns, setColumns] = useState<CountingColumn[]>([]);
  const [primaryIds, setPrimaryIds] = useState<string[]>([]);
  const [secondaryIds, setSecondaryIds] = useState<string[]>([]);
  const [name, setName] = useState('');
  const [objective, setObjective] = useState('1');
  const [openColumnId, setOpenColumnId] = useState<string | null>(null);
  const [autoFocusColumnId, setAutoFocusColumnId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const scrollRef = useRef<ScrollView>(null);
  const loadedRef = useRef(false);
  const dirtyRef = useRef({ name: false, objective: false, columns: false });

  const goBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    if (taskId) {
      router.replace({ pathname: '/CountingListScreen', params: { taskId } } as never);
    } else {
      router.replace('/(tabs)/mesling' as never);
    }
  }, [router, taskId]);

  // Réinitialise le formulaire quand on change de Ling.
  useEffect(() => {
    loadedRef.current = false;
    dirtyRef.current = { name: false, objective: false, columns: false };
    setColumns([]);
    setPrimaryIds([]);
    setSecondaryIds([]);
    setName('');
    setObjective('1');
    setOpenColumnId(null);
    setAutoFocusColumnId(null);
    setFormError(null);
    setError(null);
    setLoading(true);
  }, [taskId]);

  /** Hydrate les champs non modifiés localement (retour de la fenêtre Options avancées). */
  const applyHydration = useCallback((task: Task) => {
    const initial = buildInitialSettings(task);
    if (!dirtyRef.current.name) setName(task.title);
    if (!dirtyRef.current.objective) {
      setObjective(String(Math.max(1, Math.round(Number(task.targetValue) || 1))));
    }
    if (!dirtyRef.current.columns) {
      setColumns(initial.columns);
      setPrimaryIds(initial.primaryIds);
      setSecondaryIds(initial.secondaryIds);
      setOpenColumnId((current) =>
        current && initial.columns.some((column) => column.id === current) ? current : null,
      );
    }
  }, []);

  // Recharge la Ling à chaque prise de focus : ainsi les changements faits dans
  // « Options avancées » (unité, type de liste, référence…) sont pris en compte
  // sans écraser les champs que l'utilisateur est en train de modifier ici.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (!taskId) {
        setError('Ling introuvable.');
        setLoading(false);
        return () => {
          active = false;
        };
      }
      if (!loadedRef.current) setLoading(true);
      getTaskById(taskId)
        .then((nextTask) => {
          if (!active) return;
          if (!nextTask) {
            setError('Cette Ling est introuvable ou a été supprimée.');
            return;
          }
          if (nextTask.trackingType !== 'counting_list') {
            setError('Cette Ling n’est pas une liste comptage.');
            return;
          }
          setError(null);
          applyHydration(nextTask);
          loadedRef.current = true;
        })
        .catch((loadError: unknown) => {
          if (!active) return;
          logAppError('CountingListSettingsScreen.load', loadError);
          setError(
            loadError instanceof Error
              ? loadError.message
              : 'Impossible de charger la Ling.',
          );
        })
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
      };
    }, [applyHydration, taskId]),
  );

  const columnById = useMemo(
    () => new Map(columns.map((column) => [column.id, column] as const)),
    [columns],
  );
  const primaryColumns = useMemo(
    () =>
      primaryIds
        .map((id) => columnById.get(id))
        .filter((column): column is CountingColumn => Boolean(column)),
    [columnById, primaryIds],
  );
  const secondaryColumns = useMemo(
    () =>
      secondaryIds
        .map((id) => columnById.get(id))
        .filter((column): column is CountingColumn => Boolean(column)),
    [columnById, secondaryIds],
  );
  const visibleColumns = useMemo(
    () => [...primaryColumns, ...secondaryColumns],
    [primaryColumns, secondaryColumns],
  );
  const previewRow = useMemo(() => sampleCountingRow(visibleColumns), [visibleColumns]);
  const previewSummary = useMemo(
    () => summarizeCountingRow(previewRow, visibleColumns),
    [previewRow, visibleColumns],
  );

  /* ------------------------------ Édition -------------------------------- */
  const markColumnsDirty = () => {
    dirtyRef.current.columns = true;
    if (formError) setFormError(null);
  };
  const markNameDirty = () => {
    dirtyRef.current.name = true;
    if (formError) setFormError(null);
  };
  const markObjectiveDirty = () => {
    dirtyRef.current.objective = true;
    if (formError) setFormError(null);
  };

  const toggleColumn = (id: string) => {
    setAutoFocusColumnId(null);
    setOpenColumnId((current) => (current === id ? null : id));
  };

  const updateColumnLabel = (id: string, label: string) => {
    setColumns((current) =>
      current.map((column) => (column.id === id ? { ...column, label } : column)),
    );
    markColumnsDirty();
  };

  const blurColumnLabel = (id: string, position: number) => {
    setColumns((current) =>
      current.map((column) =>
        column.id === id && !column.label.trim()
          ? { ...column, label: `Colonne ${position + 1}` }
          : column,
      ),
    );
  };

  const toggleRequired = (id: string) => {
    setColumns((current) =>
      current.map((column) =>
        column.id === id ? { ...column, required: !column.required } : column,
      ),
    );
    markColumnsDirty();
  };

  const moveColumn = (id: string, direction: -1 | 1) => {
    const inPrimary = primaryIds.includes(id);
    const group = inPrimary ? primaryIds : secondaryIds;
    const index = group.indexOf(id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= group.length) return;
    const next = [...group];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    if (inPrimary) setPrimaryIds(next);
    else setSecondaryIds(next);
    markColumnsDirty();
  };

  const addPrimary = () => {
    if (
      primaryIds.length >= MAX_PRIMARY_COLUMNS ||
      visibleColumns.length >= MAX_COUNTING_COLUMNS
    ) {
      return;
    }
    const id = createCountingColumnId(columns.map((column) => column.id));
    const nextColumn: CountingColumn = {
      id,
      label: 'Nouvelle information',
      type: 'text',
      required: true,
    };
    setColumns((current) => [...current, nextColumn]);
    setPrimaryIds((current) => [...current, id]);
    setOpenColumnId(id);
    setAutoFocusColumnId(id);
    markColumnsDirty();
  };

  const addSecondary = () => {
    if (
      secondaryIds.length >= MAX_SECONDARY_COLUMNS ||
      visibleColumns.length >= MAX_COUNTING_COLUMNS
    ) {
      return;
    }
    const id = createCountingColumnId(columns.map((column) => column.id));
    const nextColumn: CountingColumn = {
      id,
      label: 'Nouvelle colonne',
      type: 'text',
      required: false,
    };
    setColumns((current) => [...current, nextColumn]);
    setSecondaryIds((current) => [...current, id]);
    setOpenColumnId(id);
    setAutoFocusColumnId(id);
    markColumnsDirty();
  };

  const removeSecondary = (id: string) => {
    setColumns((current) => current.filter((column) => column.id !== id));
    setSecondaryIds((current) => current.filter((item) => item !== id));
    setOpenColumnId((current) => (current === id ? null : current));
    setAutoFocusColumnId(null);
    markColumnsDirty();
  };

  /* ----------------------------- Validation ------------------------------ */
  const validateForm = () => {
    if (!name.trim()) {
      return { field: 'name' as const, message: 'Le nom de la liste est obligatoire.' };
    }
    if (parseObjectiveInput(objective) === null) {
      return {
        field: 'objective' as const,
        message:
          'Renseignez un objectif entier supérieur ou égal à 1 (nombre de lignes).',
      };
    }
    if (!visibleColumns.length) {
      return { field: 'columns' as const, message: 'Ajoutez au moins une colonne à la liste.' };
    }
    if (
      primaryIds.length > MAX_PRIMARY_COLUMNS ||
      secondaryIds.length > MAX_SECONDARY_COLUMNS ||
      visibleColumns.length > MAX_COUNTING_COLUMNS
    ) {
      return {
        field: 'columns' as const,
        message: 'Maximum 5 colonnes : 2 principales + 3 secondaires.',
      };
    }
    if (!primaryColumns.length) {
      return {
        field: 'columns' as const,
        message: 'Gardez au moins une information principale.',
      };
    }
    return null;
  };

  const buildPayload = () => {
    const targetValue = parseObjectiveInput(objective) ?? 1;
    const cleanColumns: CountingColumn[] = columns.map((column, index) => ({
      ...column,
      label: column.label.trim() || `Colonne ${index + 1}`,
      required: Boolean(column.required),
    }));
    const cleanById = new Map(
      cleanColumns.map((column) => [column.id, column] as const),
    );
    const orderedPrimary = primaryIds
      .map((id) => cleanById.get(id))
      .filter((column): column is CountingColumn => Boolean(column));
    const orderedSecondary = secondaryIds
      .map((id) => cleanById.get(id))
      .filter((column): column is CountingColumn => Boolean(column));
    const visibleIds = new Set([...primaryIds, ...secondaryIds]);
    const extras = cleanColumns.filter((column) => !visibleIds.has(column.id));
    return {
      title: name.trim(),
      targetValue,
      columns: [...orderedPrimary, ...orderedSecondary, ...extras],
      primary: orderedPrimary.map((column) => column.id),
      secondary: orderedSecondary.map((column) => column.id),
    };
  };

  const handleContinue = async () => {
    if (saving) return;
    const issue = validateForm();
    if (issue) {
      setFormError(issue.message);
      scrollRef.current?.scrollTo({ y: 0, animated: true });
      return;
    }
    setFormError(null);
    if (!taskId) {
      Alert.alert('Enregistrement impossible', 'Ling introuvable.');
      return;
    }
    setSaving(true);
    try {
      // On relit la Ling juste avant d'écrire pour fusionner sur le valueConfig
      // le plus récent (Options avancées, unité, type de liste, référence…).
      const fresh = await getTaskById(taskId);
      if (!fresh) throw new Error('Cette Ling est introuvable ou a été supprimée.');
      if (fresh.trackingType !== 'counting_list') {
        throw new Error('Cette Ling n’est pas une liste comptage.');
      }
      const payload = buildPayload();

      // Patch ciblé, jamais saveTask sur une Ling existante : saveTask
      // reconstruit le document depuis TaskFormValues et perdrait pinned,
      // folderId, programId, toolOnly, suspensions, partage, plan, etc.
      // updateTaskFields n'écrit que les clés fournies (même schéma que
      // ProgramCreateScreen pour title / targetValue).
      await updateTaskFields(taskId, {
        title: payload.title,
        targetValue: payload.targetValue,
      } as never);
      await updateTaskValueConfig(taskId, fresh.valueConfig, {
        countingColumns: payload.columns,
        countingPrimary: payload.primary,
        countingSecondary: payload.secondary,
      });

      dirtyRef.current = { name: false, objective: false, columns: false };
      if (router.canGoBack()) router.back();
      else router.replace({ pathname: '/CountingListScreen', params: { taskId } } as never);
    } catch (saveError) {
      logAppError('CountingListSettingsScreen.save', saveError);
      Alert.alert(
        'Enregistrement impossible',
        saveError instanceof Error ? saveError.message : 'Réessayez.',
      );
    } finally {
      setSaving(false);
    }
  };

  const openAdvanced = () => {
    if (!taskId) return;
    router.push({
      pathname: '/Parameters',
      params: { taskId, toolMode: 'window' },
    });
  };

  /* ------------------------------ Rendu ---------------------------------- */
  if (loading && !error) {
    return (
      <View style={[styles.root, styles.center, { paddingTop: insets.top }]}>
        <ActivityIndicator color={gold} />
      </View>
    );
  }

  if (error) {
    return (
      <View style={[styles.root, { paddingTop: Math.max(insets.top, 8) + 4 }]}>
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Retour"
            onPress={goBack}
            style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
          >
            <Ionicons name="arrow-back" size={22} color={p.text} />
          </Pressable>
          <View style={styles.headerTitleWrap}>
            <Text style={styles.headerTitle}>Paramétrage</Text>
            <View style={styles.headerSubRow}>
              <View style={styles.headerDot} />
              <Text style={styles.headerSubtitle}>Liste comptage</Text>
            </View>
          </View>
          <Text style={styles.stepBadge}>1/3</Text>
        </View>
        <View style={styles.stateWrap}>
          <View style={styles.stateIcon}>
            <Ionicons name="list-outline" size={26} color={gold} />
          </View>
          <Text style={styles.stateTitle}>Paramétrage indisponible</Text>
          <Text style={styles.stateText}>{error}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={goBack}
            style={({ pressed }) => [styles.stateSecondary, pressed && styles.pressed]}
          >
            <Text style={styles.stateSecondaryText}>Retour</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const secondaryDisabled =
    secondaryIds.length >= MAX_SECONDARY_COLUMNS ||
    visibleColumns.length >= MAX_COUNTING_COLUMNS;
  const canAddPrimary =
    primaryIds.length < MAX_PRIMARY_COLUMNS && visibleColumns.length < MAX_COUNTING_COLUMNS;

  const renderColumn = (
    column: CountingColumn,
    position: number,
    group: 'primary' | 'secondary',
  ) => {
    const expanded = openColumnId === column.id;
    const groupIds = group === 'primary' ? primaryIds : secondaryIds;
    const groupIndex = groupIds.indexOf(column.id);
    const canUp = groupIndex > 0;
    const canDown = groupIndex >= 0 && groupIndex < groupIds.length - 1;
    const required = Boolean(column.required);
    return (
      <View key={column.id} style={styles.columnCard}>
        <View style={styles.columnRow}>
          <View style={styles.columnNumber}>
            <Text style={styles.columnNumberText}>{position + 1}</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Modifier la colonne ${column.label || position + 1}`}
            onPress={() => toggleColumn(column.id)}
            style={styles.columnMain}
          >
            <Text style={styles.columnLabel} numberOfLines={1}>
              {column.label.trim() || 'Colonne sans libellé'}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${column.label || `Colonne ${position + 1}`} : ${
              required ? 'obligatoire' : 'optionnelle'
            }. Appuyez pour basculer.`}
            accessibilityState={{ selected: required }}
            onPress={() => toggleRequired(column.id)}
            style={[styles.requiredTag, required && styles.requiredTagOn]}
          >
            <Text
              style={[styles.requiredTagText, required && styles.requiredTagTextOn]}
            >
              {required ? 'Obligatoire' : 'Optionnelle'}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              expanded
                ? 'Fermer les réglages de la colonne'
                : `Renommer, monter, descendre ou supprimer la colonne ${column.label || position + 1}`
            }
            accessibilityState={{ expanded }}
            onPress={() => toggleColumn(column.id)}
            style={({ pressed }) => [styles.columnChevron, pressed && styles.pressed]}
          >
            <Ionicons
              name={expanded ? 'chevron-up' : 'chevron-down'}
              size={17}
              color={p.text}
            />
          </Pressable>
          <View style={styles.gripIcon}>
            <Ionicons name="reorder-three" size={18} color={p.textMuted} />
          </View>
        </View>

        {expanded ? (
          <View style={styles.columnEditor}>
            <Text style={styles.columnEditorLabel}>Nom de la colonne</Text>
            <TextInput
              accessibilityLabel={`Nom de la colonne ${position + 1}`}
              value={column.label}
              onChangeText={(value) => updateColumnLabel(column.id, value)}
              onBlur={() => blurColumnLabel(column.id, position)}
              placeholder="Nom de la colonne"
              placeholderTextColor={p.textMuted}
              autoFocus={autoFocusColumnId === column.id}
              style={styles.columnInput}
            />
            <View style={styles.columnActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Monter la colonne ${column.label || position + 1}`}
                accessibilityState={{ disabled: !canUp }}
                disabled={!canUp}
                onPress={() => moveColumn(column.id, -1)}
                style={({ pressed }) => [
                  styles.columnActionButton,
                  !canUp && styles.columnActionDisabled,
                  pressed && canUp && styles.pressed,
                ]}
              >
                <Ionicons name="arrow-up" size={14} color={p.text} />
                <Text style={styles.columnActionText}>Monter</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Descendre la colonne ${column.label || position + 1}`}
                accessibilityState={{ disabled: !canDown }}
                disabled={!canDown}
                onPress={() => moveColumn(column.id, 1)}
                style={({ pressed }) => [
                  styles.columnActionButton,
                  !canDown && styles.columnActionDisabled,
                  pressed && canDown && styles.pressed,
                ]}
              >
                <Ionicons name="arrow-down" size={14} color={p.text} />
                <Text style={styles.columnActionText}>Descendre</Text>
              </Pressable>
              {group === 'secondary' ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Supprimer la colonne ${column.label || position + 1}`}
                  onPress={() => removeSecondary(column.id)}
                  style={({ pressed }) => [
                    styles.columnActionButton,
                    pressed && styles.pressed,
                  ]}
                >
                  <Ionicons name="trash-outline" size={14} color={p.danger} />
                  <Text style={[styles.columnActionText, styles.columnActionDanger]}>
                    Supprimer
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <View style={styles.root}>
      <View pointerEvents="none" style={styles.topGlow}>
        <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
          <Defs>
            <RadialGradient id="clSettingsGlow" cx="50%" cy="0%" r="85%">
              <Stop offset="0" stopColor={gold} stopOpacity={0.12} />
              <Stop offset="0.55" stopColor={gold} stopOpacity={0.03} />
              <Stop offset="1" stopColor={gold} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#clSettingsGlow)" />
        </Svg>
      </View>

      <View style={[styles.header, { paddingTop: Math.max(insets.top, 8) + 4 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Retour"
          onPress={goBack}
          style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
        >
          <Ionicons name="arrow-back" size={22} color={p.text} />
        </Pressable>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            Paramétrage
          </Text>
          <View style={styles.headerSubRow}>
            <View style={styles.headerDot} />
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              Liste comptage
            </Text>
          </View>
        </View>
        <Text style={styles.stepBadge}>1/3</Text>
      </View>

      <View style={styles.progressWrap}>
        <View
          accessibilityRole="progressbar"
          accessibilityLabel="Étape 1 sur 3"
          accessibilityValue={{ min: 1, max: 3, now: 1 }}
          style={styles.progressBar}
        >
          <View style={[styles.progressSegment, styles.progressSegmentOn]} />
          <View style={styles.progressSegment} />
          <View style={styles.progressSegment} />
        </View>
      </View>

      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 16) + 20 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {formError ? (
          <View style={styles.errorBanner} accessibilityLiveRegion="polite">
            <Ionicons name="alert-circle-outline" size={16} color={p.danger} />
            <Text style={styles.errorBannerText}>{formError}</Text>
          </View>
        ) : null}

        <Text style={[styles.fieldLabel, styles.fieldLabelFirst]}>Nom de la liste</Text>
        <TextInput
          accessibilityLabel="Nom de la liste"
          value={name}
          onChangeText={(value) => {
            setName(value);
            markNameDirty();
          }}
          placeholder="Nom de la liste"
          placeholderTextColor={p.textMuted}
          autoCapitalize="sentences"
          style={[styles.input, styles.nameInput]}
        />

        <Text style={[styles.fieldLabel, styles.fieldLabelObjective]}>
          Objectif <Text style={styles.fieldLabelSmall}>(nombre de lignes)</Text>
        </Text>
        <View style={styles.objectiveRow}>
          <TextInput
            accessibilityLabel="Objectif (nombre de lignes)"
            value={objective}
            onChangeText={(value) => {
              setObjective(value.replace(/[^\d]/g, ''));
              markObjectiveDirty();
            }}
            keyboardType="numeric"
            placeholder="1"
            placeholderTextColor={p.textMuted}
            style={[styles.input, styles.objectiveInput]}
          />
          <Text style={styles.objectiveHint}>lignes à atteindre</Text>
        </View>
        <Text style={styles.hint}>
          La valeur suivie correspond au nombre de lignes ajoutées.
        </Text>

        <Text style={styles.sectionTitle}>Choix des colonnes de la liste</Text>
        <Text style={[styles.hint, styles.hintTight]}>
          Maximum 5 colonnes : 2 principales + 3 secondaires
        </Text>

        <View style={styles.groupHead}>
          <Text style={styles.groupTitle}>Informations principales</Text>
          <View style={styles.countPill}>
            <Text style={styles.countPillText}>
              {primaryIds.length}/{MAX_PRIMARY_COLUMNS}
            </Text>
          </View>
        </View>
        {primaryColumns.map((column, index) =>
          renderColumn(column, index, 'primary'),
        )}
        {canAddPrimary ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Ajouter une information principale"
            onPress={addPrimary}
            style={({ pressed }) => [styles.addColumnButton, pressed && styles.pressed]}
          >
            <Ionicons name="add-circle-outline" size={17} color={gold} />
            <Text style={styles.addColumnText}>Ajouter une information principale</Text>
          </Pressable>
        ) : null}

        <View style={styles.separator} />

        <View style={styles.groupHead}>
          <Text style={styles.groupTitle}>Informations secondaires</Text>
          <View style={styles.countPill}>
            <Text style={styles.countPillText}>
              {secondaryIds.length}/{MAX_SECONDARY_COLUMNS}
            </Text>
          </View>
        </View>
        {secondaryColumns.map((column, index) =>
          renderColumn(column, primaryColumns.length + index, 'secondary'),
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            secondaryDisabled
              ? 'Maximum de colonnes atteint'
              : 'Ajouter une colonne secondaire'
          }
          accessibilityState={{ disabled: secondaryDisabled }}
          disabled={secondaryDisabled}
          onPress={addSecondary}
          style={({ pressed }) => [
            styles.addColumnButton,
            secondaryDisabled && styles.addColumnDisabled,
            pressed && !secondaryDisabled && styles.pressed,
          ]}
        >
          <Ionicons name="add-circle-outline" size={17} color={gold} />
          <Text style={styles.addColumnText}>
            {secondaryDisabled
              ? 'Maximum de colonnes atteint'
              : 'Ajouter une colonne secondaire'}
          </Text>
        </Pressable>

        <View style={styles.previewCard}>
          <Text style={styles.previewTitle}>Aperçu affichage</Text>
          {visibleColumns.length ? (
            <View style={styles.previewRow}>
              <View style={styles.previewAvatar}>
                <Text style={styles.previewAvatarText}>{previewSummary.initials}</Text>
              </View>
              <View style={styles.previewText}>
                <Text style={styles.previewName} numberOfLines={1}>
                  {previewSummary.title}
                </Text>
                {previewSummary.meta ? (
                  <Text style={styles.previewMeta} numberOfLines={1}>
                    {previewSummary.meta}
                  </Text>
                ) : null}
              </View>
              {previewSummary.right ? (
                <Text style={styles.previewRight} numberOfLines={1}>
                  {previewSummary.right}
                </Text>
              ) : null}
            </View>
          ) : (
            <Text style={styles.previewEmpty}>
              Ajoutez une colonne pour voir l’aperçu.
            </Text>
          )}
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Options avancées de la liste"
          onPress={openAdvanced}
          style={({ pressed }) => [styles.advancedButton, pressed && styles.pressed]}
        >
          <Ionicons name="options-outline" size={18} color={gold} />
          <View style={styles.advancedText}>
            <Text style={styles.advancedTitle}>Options avancées de la liste</Text>
            <Text style={styles.advancedHint}>
              Unité, type de liste, référence, devise, groupes…
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={p.textMuted} />
        </Pressable>
        <Text style={styles.fallbackHint}>
          Les champs non affichés ici gardent leurs valeurs par défaut tant que vous
          n’ouvrez pas cette fenêtre.
        </Text>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Continuer"
          accessibilityState={{ disabled: saving }}
          disabled={saving}
          onPress={() => void handleContinue()}
          style={({ pressed }) => [
            styles.continueButton,
            (pressed || saving) && styles.pressed,
          ]}
        >
          <Text style={styles.continueText}>
            {saving ? 'Enregistrement…' : 'CONTINUER'}
          </Text>
          {saving ? (
            <ActivityIndicator color={onGold} size="small" />
          ) : (
            <Ionicons name="chevron-forward" size={18} color={onGold} />
          )}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Annuler"
          onPress={goBack}
          style={({ pressed }) => [styles.cancelButton, pressed && styles.pressed]}
        >
          <Text style={styles.cancelText}>Annuler</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: p.background, flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.72 },
  scroll: { flex: 1 },
  topGlow: { height: 360, left: 0, position: 'absolute', right: 0, top: 0 },

  header: {
    alignItems: 'center',
    alignSelf: 'center',
    flexDirection: 'row',
    gap: 2,
    maxWidth: 560,
    paddingBottom: 6,
    paddingHorizontal: 10,
    width: '100%',
  },
  headerButton: {
    alignItems: 'center',
    borderRadius: 22,
    height: 44,
    justifyContent: 'center',
    width: 40,
  },
  headerTitleWrap: { flex: 1, minWidth: 0 },
  headerTitle: { color: p.text, fontSize: 20, fontWeight: '800', letterSpacing: -0.2 },
  headerSubRow: { alignItems: 'center', flexDirection: 'row', gap: 5, marginTop: 2 },
  headerDot: { backgroundColor: gold, borderRadius: 4, height: 8, width: 8 },
  headerSubtitle: { color: p.textMuted, flexShrink: 1, fontSize: 13 },
  stepBadge: {
    color: gold,
    fontSize: 17,
    fontWeight: '800',
    marginRight: 6,
    marginLeft: 4,
  },

  progressWrap: {
    alignSelf: 'center',
    maxWidth: 560,
    paddingBottom: 10,
    paddingHorizontal: 14,
    width: '100%',
  },
  progressBar: { flexDirection: 'row', gap: 8 },
  progressSegment: {
    backgroundColor: p.surfaceSecondary,
    borderRadius: 3,
    flex: 1,
    height: 5,
  },
  progressSegmentOn: { backgroundColor: gold },

  content: {
    alignSelf: 'center',
    maxWidth: 560,
    paddingHorizontal: 14,
    paddingTop: 4,
    width: '100%',
  },

  errorBanner: {
    alignItems: 'flex-start',
    backgroundColor: dangerSoft,
    borderColor: dangerLine,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
    padding: 10,
  },
  errorBannerText: {
    color: p.danger,
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
  },

  fieldLabel: { color: p.text, fontSize: 15, fontWeight: '800', marginBottom: 6 },
  fieldLabelFirst: { marginTop: 4 },
  fieldLabelObjective: { marginTop: 16 },
  fieldLabelSmall: { color: p.textMuted, fontSize: 12.5, fontWeight: '400' },
  input: {
    backgroundColor: p.surfaceSecondary,
    borderColor: p.border,
    borderRadius: 12,
    borderWidth: 1,
    color: p.text,
    fontSize: 20,
    fontWeight: '700',
    minHeight: 60,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  nameInput: {
    backgroundColor: withAlpha(gold, 0.06),
    borderColor: goldStrongLine, fontSize: 20, fontWeight: '700', minHeight: 60, },
  objectiveRow: { alignItems: 'center', flexDirection: 'row', gap: 12 },
  objectiveInput: { textAlign: 'center', width: 108, fontSize: 20, fontWeight: '700', minHeight: 60, },
  objectiveHint: { color: p.textMuted, fontSize: 13.5 },
  hint: { color: p.textMuted, fontSize: 12.5, lineHeight: 18, marginTop: 6 },
  hintTight: { marginBottom: 2, marginTop: 0 },

  sectionTitle: {
    color: gold,
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 3,
    marginTop: 20,
  },

  groupHead: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
    marginTop: 14,
  },
  groupTitle: { color: p.text, fontSize: 15, fontWeight: '800' },
  countPill: {
    backgroundColor: goldSoft,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 1.5,
  },
  countPillText: { color: gold, fontSize: 12.5, fontWeight: '700' },

  columnCard: {
    backgroundColor: p.surface,
    borderColor: p.border,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 6,
    overflow: 'hidden',
  },
  columnRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
    minHeight: 52,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  columnNumber: {
    alignItems: 'center',
    backgroundColor: gold,
    borderRadius: 99,
    height: 28,
    justifyContent: 'center',
    width: 28,
  },
  columnNumberText: { color: onGold, fontSize: 13, fontWeight: '800' },
  columnMain: { flex: 1, justifyContent: 'center', minHeight: 44, minWidth: 0 },
  columnLabel: { color: p.text, fontSize: 15, fontWeight: '500' },
  requiredTag: {
    borderColor: p.border,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  requiredTagOn: {
    backgroundColor: goldSoft,
    borderColor: withAlpha(gold, 0.55),
  },
  requiredTagText: { color: p.textMuted, fontSize: 12, fontWeight: '600' },
  requiredTagTextOn: { color: gold, fontWeight: '700' },
  columnChevron: {
    alignItems: 'center',
    height: 44,
    justifyContent: 'center',
    width: 32,
  },
  gripIcon: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 16,
  },
  columnEditor: {
    borderTopColor: p.border,
    borderTopWidth: 1,
    gap: 4,
    padding: 12,
  },
  columnEditorLabel: { color: p.textMuted, fontSize: 13, marginBottom: 2 },
  columnInput: {
    backgroundColor: p.surfaceSecondary,
    borderColor: p.border,
    borderRadius: 10,
    borderWidth: 1,
    color: p.text,
    fontSize: 20,
    minHeight: 60,
    paddingHorizontal: 12,
    paddingVertical: 8, fontWeight: '700', },
  columnActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  columnActionButton: {
    alignItems: 'center',
    backgroundColor: p.surfaceSecondary,
    borderColor: p.border,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 5,
    minHeight: 44,
    paddingHorizontal: 11,
  },
  columnActionDisabled: { opacity: 0.35 },
  columnActionText: { color: p.text, fontSize: 12.5, fontWeight: '700' },
  columnActionDanger: { color: p.danger },

  addColumnButton: {
    alignItems: 'center',
    borderColor: goldLine,
    borderRadius: 14,
    borderStyle: 'dashed',
    borderWidth: 1.5,
    flexDirection: 'row',
    gap: 7,
    justifyContent: 'center',
    marginBottom: 14,
    marginTop: 8,
    minHeight: 52,
    paddingHorizontal: 12,
  },
  addColumnDisabled: { opacity: 0.45 },
  addColumnText: { color: gold, fontSize: 14.5, fontWeight: '700' },
  separator: {
    borderStyle: 'dashed',
    borderTopColor: p.border,
    borderTopWidth: 1,
    height: 0,
    marginTop: 14,
  },

  previewCard: {
    backgroundColor: p.surface,
    borderColor: p.border,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 14,
    marginTop: 2,
    padding: 12,
  },
  previewTitle: {
    color: gold,
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 8,
    marginLeft: 2,
  },
  previewRow: {
    alignItems: 'center',
    backgroundColor: p.surfaceSecondary,
    borderColor: p.border,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 10,
    padding: 9,
  },
  previewAvatar: {
    alignItems: 'center',
    backgroundColor: withAlpha(gold, 0.14),
    borderRadius: 99,
    height: 40,
    justifyContent: 'center',
    width: 40,
  },
  previewAvatarText: { color: gold, fontSize: 14, fontWeight: '800' },
  previewText: { flex: 1, minWidth: 0 },
  previewName: { color: p.text, fontSize: 15, fontWeight: '700' },
  previewMeta: { color: p.textMuted, fontSize: 12.5, marginTop: 1 },
  previewRight: {
    color: p.textSecondary,
    fontSize: 13.5,
    fontWeight: '600',
    marginLeft: 4,
  },
  previewEmpty: { color: p.textMuted, fontSize: 13 },

  advancedButton: {
    alignItems: 'center',
    backgroundColor: p.surface,
    borderColor: p.border,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 10,
    minHeight: 58,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  advancedText: { flex: 1, minWidth: 0 },
  advancedTitle: { color: p.text, fontSize: 14.5, fontWeight: '700' },
  advancedHint: { color: p.textMuted, fontSize: 12, marginTop: 1 },
  fallbackHint: {
    color: p.textMuted,
    fontSize: 12,
    lineHeight: 17,
    marginBottom: 16,
    marginTop: 6,
    paddingHorizontal: 2,
  },

  continueButton: {
    alignItems: 'center',
    backgroundColor: gold,
    borderRadius: 14,
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
    minHeight: 52,
  },
  continueText: {
    color: onGold,
    fontSize: 15.5,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  cancelButton: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
    marginTop: 6,
    minHeight: 46,
  },
  cancelText: { color: p.textMuted, fontSize: 14, fontWeight: '600' },

  /* États */
  stateWrap: {
    alignItems: 'center',
    alignSelf: 'center',
    gap: 8,
    justifyContent: 'center',
    maxWidth: 420,
    paddingHorizontal: 24,
    paddingVertical: 50,
  },
  stateIcon: {
    alignItems: 'center',
    backgroundColor: goldSoft,
    borderColor: goldLine,
    borderRadius: 22,
    borderWidth: 1,
    height: 54,
    justifyContent: 'center',
    marginBottom: 4,
    width: 54,
  },
  stateTitle: { color: p.text, fontSize: 19, fontWeight: '800', textAlign: 'center' },
  stateText: {
    color: p.textSecondary,
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: 'center',
  },
  stateSecondary: {
    alignItems: 'center',
    borderColor: p.border,
    borderRadius: 12,
    borderWidth: 1,
    justifyContent: 'center',
    marginTop: 10,
    minHeight: 46,
    paddingHorizontal: 18,
  },
  stateSecondaryText: { color: p.text, fontSize: 13.5, fontWeight: '700' },
});
