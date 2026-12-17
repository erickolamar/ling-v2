import { useRouter } from 'expo-router';
import { FocusButton, FocusGrid } from '@/components/FocusLayout';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Alert,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { AliveCheck, AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';

import { activePalette } from '@/utils/activePalette';
import { saveExecution } from '@/services/tasksService';
import { buildCollectiveDraft, type CollectiveDraft } from '@/utils/collectiveDraft';
import type { MultiGoal, MultiGoalResult } from '@/services/intelligence/multiGoalService';
import { MultiExecutionSheet } from '@/components/intelligence/MultiExecutionSheet';
import { CollectiveDraftSheet } from '@/components/intelligence/CollectiveDraftSheet';
import { MultiGoalDraftSheet } from '@/components/intelligence/MultiGoalDraftSheet';
import { ConsultationSheet, ModificationPreviewSheet } from '@/components/intelligence/SmartReviewSheets';
import { EngagementSheet } from '@/components/intelligence/EngagementSheet';
import { isSpecialFlow, type EngagementDraft } from '@/utils/engagementDraft';
import { ExecutionProposalSheet } from '@/components/intelligence/ExecutionProposalSheet';
import { formatHumanDate } from '@/utils/date';
import { getLingIcon } from '@/utils/lingIcons';
import {
  parseMultiSmartInput,
  parseSmartInput,
  smartIntentLabel,
  type SmartParse,
  type SmartSuggestion,
} from '@/utils/smartInput';
import type { Execution, Task } from '@/utils/types';

export type SmartExecutionMode = 'detail' | 'execute' | 'report';

type SmartFavorite = {
  id: string;
  label: string;
  query: string;
  mode: 'tap' | 'query';
};

const FAVORITES_KEY = '@ling/smart-favorites-v1';
const USAGE_KEY = '@ling/smart-task-usage-v1';
const DEFAULT_FAVORITES: SmartFavorite[] = [
  { id: 'water', label: '+1 eau', query: '+1 verre aujourd’hui', mode: 'tap' },
  { id: 'prayer', label: 'Démarrer prière', query: 'J’ai prié 30 minutes aujourd’hui', mode: 'query' },
  { id: 'pages', label: 'Pages lues', query: 'J’ai lu 12 pages aujourd’hui', mode: 'query' },
  { id: 'walk', label: 'Marche', query: '3 km hier', mode: 'query' },
];

export type SmartInputSelection = {
  task: Task;
  parse: SmartParse;
};

export function SmartInput({
  tasks,
  onOpenTask,
  onCreate,
  onEngagementCreated,
  onEngagementContinue,
  onCollective,
  onModify,
  onReports,
  onOpenReport,
  onCombinationCreated,
  executions = [],
  compact = false,
  autoFocus = false,
}: {
  tasks: Task[];
  onOpenTask: (selection: SmartInputSelection, mode: SmartExecutionMode) => void;
  onCreate: (parse: SmartParse) => void;
  /** Modale « Mon engagement » : la Ling est créée, l'ouvrir en exécution. */
  onEngagementCreated?: (task: Task) => void;
  /** Modale « Mon engagement » : continuer le paramétrage. */
  onEngagementContinue?: (draft: EngagementDraft, parse: SmartParse, autoCreate?: boolean) => void;
  onCollective?: (draft: CollectiveDraft) => void;
  onModify?: (task: Task, parse: SmartParse) => void;
  onReports?: (task: Task) => void;
  onOpenReport?: (taskId: string, executionId: string) => void;
  onCombinationCreated?: (result: MultiGoalResult) => void;
  executions?: Execution[];
  compact?: boolean;
  autoFocus?: boolean;
}) {
  const toolsRouter = useRouter();
  const [query, setQuery] = useState('');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [reviewParse, setReviewParse] = useState<SmartParse | null>(null);
  const [executionProposal, setExecutionProposal] = useState<{ task: Task; parse: SmartParse } | null>(null);
  const [executingProposal, setExecutingProposal] = useState(false);
  const [parse, setParse] = useState<SmartParse | null>(null);
  const [favorites, setFavorites] = useState<SmartFavorite[]>(DEFAULT_FAVORITES);
  const [favoritesOpen, setFavoritesOpen] = useState(false);
  const [favoriteLabel, setFavoriteLabel] = useState('');
  const [favoriteQuery, setFavoriteQuery] = useState('');
  const [tapBatch, setTapBatch] = useState<{ favorite: SmartFavorite; count: number; parse: SmartParse } | null>(null);
  const [multiVisible, setMultiVisible] = useState(false);
  const [multiGoals, setMultiGoals] = useState<MultiGoal[]>([]);
  const [multiGoalsVisible, setMultiGoalsVisible] = useState(false);
  const [taskUsage, setTaskUsage] = useState<Record<string, number>>({});
  const [multiParses, setMultiParses] = useState<SmartParse[]>([]);
  const [collectiveDraft, setCollectiveDraft] = useState<CollectiveDraft | null>(null);
  const [collectiveVisible, setCollectiveVisible] = useState(false);
  const [consultationTask, setConsultationTask] = useState<Task | null>(null);
  const [consultationVisible, setConsultationVisible] = useState(false);
  const [modificationTask, setModificationTask] = useState<Task | null>(null);
  const [modificationVisible, setModificationVisible] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(FAVORITES_KEY)
      .then((raw) => {
        if (!raw) return;
        const parsed = JSON.parse(raw) as SmartFavorite[];
        if (Array.isArray(parsed) && parsed.length) setFavorites(parsed);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    AsyncStorage.getItem(USAGE_KEY)
      .then((raw) => {
        if (!raw) return;
        const parsed = JSON.parse(raw) as Record<string, number>;
        if (parsed && typeof parsed === 'object') setTaskUsage(parsed);
      })
      .catch(() => undefined);
  }, []);

  const rememberTask = (taskId: string) => {
    setTaskUsage((current) => {
      const next = { ...current, [taskId]: Math.min(20, (current[taskId] ?? 0) + 1) };
      void AsyncStorage.setItem(USAGE_KEY, JSON.stringify(next)).catch(() => undefined);
      return next;
    });
  };

  const saveFavorites = (next: SmartFavorite[]) => {
    setFavorites(next);
    void AsyncStorage.setItem(FAVORITES_KEY, JSON.stringify(next)).catch(() => undefined);
  };

  const pressFavorite = (favorite: SmartFavorite) => {
    const nextParse = parseSmartInput(favorite.query, tasks, taskUsage);
    if (favorite.mode === 'tap') {
      setTapBatch((current) =>
        current && current.favorite.id === favorite.id
          ? { ...current, count: current.count + 1 }
          : { favorite, count: 1, parse: nextParse },
      );
      setQuery(favorite.query);
      return;
    }
    setQuery(favorite.query);
    present(nextParse);
  };

  const saveTapBatch = () => {
    if (!tapBatch) return;
    const candidate = tapBatch.parse.suggestions.find((suggestion) => suggestion.task);
    if (!candidate?.task) {
      setParse(tapBatch.parse);
      setSheetOpen(true);
      setTapBatch(null);
      return;
    }
    const nextParse: SmartParse = { ...tapBatch.parse, value: tapBatch.count };
    setTapBatch(null);
    onOpenTask({ task: candidate.task, parse: nextParse }, 'execute');
  };

  const startVoice = () => {
    if (Platform.OS !== 'web') {
      Alert.alert('Dictée vocale', 'La dictée sera activée dans la version mobile native.');
      return;
    }
    const SpeechRecognition =
      (globalThis as { SpeechRecognition?: new () => any; webkitSpeechRecognition?: new () => any }).SpeechRecognition ??
      (globalThis as { webkitSpeechRecognition?: new () => any }).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      Alert.alert('Dictée vocale', 'La reconnaissance vocale n’est pas disponible dans ce navigateur.');
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.lang = 'fr-FR';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event: { results?: { 0?: { 0?: { transcript?: string } } } }) => {
      const transcript = event.results?.[0]?.[0]?.transcript ?? '';
      if (!transcript) return;
      setQuery(transcript);
      present(parseSmartInput(transcript, tasks, taskUsage));
    };
    recognition.onerror = () => Alert.alert('Dictée vocale', 'La dictée n’a pas pu aboutir. Réessayez ou saisissez le texte.');
    recognition.start();
  };

  /** Une phrase de création s'ouvre directement dans « Mon engagement » ; le reste garde ses feuilles. */
  const present = (next: SmartParse) => {
    if (next.intent === 'create' && !isSpecialFlow(next) && onEngagementCreated) {
      setParse(next);
      setReviewParse(next);
      return;
    }
    setParse(next);
    setSheetOpen(true);
  };

  const open = () => {
    const single = parseSmartInput(query, tasks, taskUsage);
    const multi = parseMultiSmartInput(query, tasks, taskUsage);
    if (multi.length > 1 && single.intent === 'create') {
      setMultiGoals(multi.map((item) => ({
        title: (item.draftTitle || item.raw).replace(/^je\s+(veux|voudrais|aimerais)\s+/i, '').trim(),
        value: item.value ?? 0,
        unit: item.unit,
        frequency: item.frequency,
        durationDays: item.durationDays,
      })));
      setMultiGoalsVisible(true);
      return;
    }
    if (multi.length > 1) {
      setMultiParses(multi);
      setMultiVisible(true);
      return;
    }
    const next = single;
    if ((next.intent === 'organize' || next.intent === 'collaborate') && onCollective) {
      setCollectiveDraft(buildCollectiveDraft(query, tasks));
      setCollectiveVisible(true);
      return;
    }
    present(next);
  };

  const choose = (task: Task, mode: SmartExecutionMode = 'detail') => {
    if (!parse) return;
    setSheetOpen(false);
    rememberTask(task.id);
    if (parse.intent === 'consult') {
      setConsultationTask(task);
      setConsultationVisible(true);
      return;
    }
    if (parse.intent === 'modify') {
      setModificationTask(task);
      setModificationVisible(true);
      return;
    }
    if (mode === 'execute' || mode === 'report') {
      setSheetOpen(false);
      setExecutionProposal({ task, parse });
      return;
    }
    onOpenTask({ task, parse }, mode);
  };

  const executeProposalDirectly = async () => {
    if (!executionProposal || executingProposal) return;
    const { task, parse: proposalParse } = executionProposal;
    const simpleTypes = ['valeur_simple', 'execution'];
    if (!simpleTypes.includes(task.trackingType)) {
      setExecutionProposal(null);
      onOpenTask({ task, parse: proposalParse }, 'execute');
      return;
    }
    const rawValue = proposalParse.value ?? (task.trackingType === 'execution' ? 1 : task.targetValue);
    const value = Number(rawValue);
    if (!Number.isFinite(value)) {
      Alert.alert('Valeur manquante', 'Ajoutez une valeur avant d’exécuter cette Ling.');
      return;
    }
    setExecutingProposal(true);
    try {
      await saveExecution(task.id, {
        date: proposalParse.date,
        value,
        status: value > 0 ? 'done' : 'not_done',
        trackingType: task.trackingType,
        source: 'text',
        ...(task.trackingType === 'valeur_simple'
          ? { simpleValue: value, cumulativeValue: value }
          : { executionValue: value }),
      });
      setExecutionProposal(null);
      Alert.alert(
        'Exécution enregistrée',
        `${task.title} — ${value}${proposalParse.unit ? ` ${proposalParse.unit}` : ''} pour ${proposalParse.dateLabel?.toLowerCase() || 'aujourd’hui'}.`,
      );
    } catch (error) {
      Alert.alert('Exécution impossible', error instanceof Error ? error.message : 'Réessayez.');
    } finally {
      setExecutingProposal(false);
    }
  };

  return (
    <>
      <View style={styles.wrap}>
        <View style={[styles.input, compact && styles.inputCompact]}>
          <View style={styles.sparkle}>
            <Ionicons name="sparkles-outline" size={16} color={activePalette.primary} />
          </View>
          <TextInput
            effect="halo"
            autoFocus={autoFocus}
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={open}
            placeholder="Ex. 3 km hier…"
            placeholderTextColor={activePalette.textMuted}
            style={styles.textInput}
            autoCorrect={false}
            returnKeyType="search"
          />
          <Pressable onPress={startVoice} style={styles.mic} accessibilityLabel="Dicter">
            <Ionicons name="mic-outline" size={17} color={activePalette.primary} />
          </Pressable>
          <Pressable onPress={open} style={styles.send}>
            <Ionicons name="arrow-up" size={17} color={activePalette.background} />
          </Pressable>
        </View>
        {/* Suggestions discrètes : petites puces, sans concurrencer le champ ni le bouton Outils. */}
        <View style={styles.suggestRow}>
          {favorites.map((item) => (
            <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={item.label} hitSlop={4} onPress={() => pressFavorite(item)}
              style={[styles.favorite, tapBatch?.favorite.id === item.id && styles.favoriteActive]}>
              <Text style={styles.favoriteText}>{item.label}</Text>
            </Pressable>
          ))}
          <Pressable accessibilityRole="button" accessibilityLabel="Gérer les raccourcis" hitSlop={8} onPress={() => setFavoritesOpen(true)} style={styles.suggestMore}>
            <Text style={styles.suggestMoreText}>{favorites.length ? 'Gérer ›' : 'Ajouter des raccourcis ›'}</Text>
          </Pressable>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Outils : chrono, compteur, liste, calcul, sans créer de Ling" onPress={() => toolsRouter.push('/QuickToolsScreen' as never)}
          style={({ pressed }) => [styles.tools, pressed && { opacity: 0.8 }]}>
          <View style={styles.toolsIcon}><Ionicons name="construct" size={20} color={activePalette.primaryText} /></View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.toolsTitle}>Outils</Text>
            <Text numberOfLines={1} style={styles.toolsHint}>Chrono, compteur, liste, calcul… sans créer de Ling</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={activePalette.primary} />
        </Pressable>

        {tapBatch ? (
          <View style={styles.tapBar}>
            <View style={{ flex: 1 }}>
              <Text style={styles.tapLabel}>{tapBatch.favorite.label}</Text>
              <Text style={styles.tapCount}>
                {(() => {
                  const unit = tapBatch.parse.unit || 'unité';
                  const displayUnit = tapBatch.count === 1 && unit.endsWith('s') ? unit.slice(0, -1) : unit;
                  const suffix = tapBatch.count > 1 && !displayUnit.endsWith('s') ? 's' : '';
                  return `${tapBatch.count} ${displayUnit}${suffix} en attente`;
                })()}
              </Text>
            </View>
            <Pressable
              onPress={() => setTapBatch((current) => current && current.count > 1 ? { ...current, count: current.count - 1 } : null)}
              style={styles.tapIcon}
            >
              <Ionicons name="remove" size={16} color={activePalette.text} />
            </Pressable>
            <Pressable onPress={saveTapBatch} style={styles.tapSave}>
              <AliveCheck size={15} color={activePalette.background} />
              <Text style={styles.tapSaveText}>Enregistrer</Text>
            </Pressable>
          </View>
        ) : null}
      </View>

      <ConsultationSheet
        visible={consultationVisible}
        task={consultationTask}
        executions={executions}
        onClose={() => setConsultationVisible(false)}
        onDashboard={(task) => {
          setConsultationVisible(false);
          onOpenTask({ task, parse: parse ?? parseSmartInput('', tasks, taskUsage) }, 'detail');
        }}
        onReports={(task) => {
          setConsultationVisible(false);
          onReports?.(task);
        }}
      />
      <ModificationPreviewSheet
        visible={modificationVisible}
        task={modificationTask}
        parse={parse}
        onClose={() => setModificationVisible(false)}
        onConfirm={(task) => {
          setModificationVisible(false);
          onModify?.(task, parse ?? parseSmartInput('', tasks, taskUsage));
        }}
      />
      <CollectiveDraftSheet
        visible={collectiveVisible}
        draft={collectiveDraft}
        onClose={() => setCollectiveVisible(false)}
        onContinue={(draft) => {
          setCollectiveVisible(false);
          onCollective?.(draft);
        }}
      />
      <MultiGoalDraftSheet
        visible={multiGoalsVisible}
        goals={multiGoals}
        onClose={() => setMultiGoalsVisible(false)}
        onCreated={onCombinationCreated}
      />
      <MultiExecutionSheet
        visible={multiVisible}
        parses={multiParses}
        tasks={tasks}
        executions={executions}
        onClose={() => setMultiVisible(false)}
        onOpenTask={(task, draft) => {
          setMultiVisible(false);
          setParse(draft);
          rememberTask(task.id);
          onOpenTask({ task, parse: draft }, 'execute');
        }}
        onOpenReport={(taskId, executionId) => onOpenReport?.(taskId, executionId)}
        onSaved={() => setMultiVisible(false)}
      />
      <SmartSuggestionSheet
        visible={sheetOpen}
        tasks={tasks}
        initialParse={parse}
        onClose={() => setSheetOpen(false)}
        onChoose={choose}
        onCreate={(draft) => {
          setSheetOpen(false);
          if (draft.type === 'medication_plan') {
            onCreate(draft);
            return;
          }
          if (draft.intent === 'create') {
            setReviewParse(draft);
            return;
          }
          onCreate(draft);
        }}
      />
      <EngagementSheet
        visible={Boolean(reviewParse)}
        parse={reviewParse}
        onClose={() => setReviewParse(null)}
        reparse={(raw) => parseSmartInput(raw, tasks, taskUsage)}
        onCreated={(task) => {
          setReviewParse(null);
          onEngagementCreated?.(task);
        }}
        onContinue={(draft, current, autoCreate) => {
          setReviewParse(null);
          if (onEngagementContinue) onEngagementContinue(draft, current, autoCreate);
          else onCreate(current);
        }}
      />
      <ExecutionProposalSheet
        visible={Boolean(executionProposal)}
        task={executionProposal?.task ?? null}
        parse={executionProposal?.parse ?? null}
        onClose={() => setExecutionProposal(null)}
        onExecute={() => { void executeProposalDirectly(); }}
        onContinue={() => {
          if (!executionProposal) return;
          const proposal = executionProposal;
          setExecutionProposal(null);
          onOpenTask({ task: proposal.task, parse: proposal.parse }, 'report');
        }}
        onChooseAnother={() => {
          setExecutionProposal(null);
          setSheetOpen(true);
        }}
      />
      <Modal visible={favoritesOpen} transparent animationType="slide" onRequestClose={() => setFavoritesOpen(false)}>
        <View style={styles.overlay}>
          <Pressable style={styles.backdrop} onPress={() => setFavoritesOpen(false)} />
          <View style={styles.managerSheet}>
            <View style={styles.handle} />
            <Text style={styles.managerTitle}>Mes favoris</Text>
            <Text style={styles.managerHint}>Ajoutez un raccourci, puis choisissez son mode.</Text>
            <ScrollView style={{ maxHeight: 220 }} showsVerticalScrollIndicator={false}>
              {favorites.map((favorite) => (
                <View key={favorite.id} style={styles.managerRow}>
                  <Ionicons name={favorite.mode === 'tap' ? 'add-circle-outline' : 'flash-outline'} size={15} color={activePalette.primary} />
                  <Text style={styles.managerLabel} numberOfLines={1}>{favorite.label}</Text>
                  <Pressable onPress={() => saveFavorites(favorites.filter((item) => item.id !== favorite.id))} hitSlop={8}>
                    <Ionicons name="trash-outline" size={15} color={activePalette.textMuted} />
                  </Pressable>
                </View>
              ))}
            </ScrollView>
            <TextInput
              value={favoriteLabel}
              onChangeText={setFavoriteLabel}
              placeholder="Nom du raccourci (ex. +1 café)"
              placeholderTextColor={activePalette.textMuted}
              style={styles.managerInput}
            />
            <TextInput
              value={favoriteQuery}
              onChangeText={setFavoriteQuery}
              placeholder="Phrase associée (ex. +1 café aujourd’hui)"
              placeholderTextColor={activePalette.textMuted}
              style={styles.managerInput}
            />
            <Pressable
              onPress={() => {
                if (!favoriteLabel.trim() || !favoriteQuery.trim()) return;
                saveFavorites([
                  ...favorites,
                  {
                    id: `custom-${Date.now()}`,
                    label: favoriteLabel.trim(),
                    query: favoriteQuery.trim(),
                    mode: 'query',
                  },
                ]);
                setFavoriteLabel('');
                setFavoriteQuery('');
              }}
              style={styles.managerAdd}
            >
              <Ionicons name="add" size={15} color={activePalette.background} />
              <Text style={styles.managerAddText}>Ajouter le favori</Text>
            </Pressable>
            <Pressable onPress={() => setFavoritesOpen(false)} style={styles.managerClose}>
              <Text style={styles.managerCloseText}>Fermer</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}

function SmartSuggestionSheet({
  visible,
  tasks,
  initialParse,
  onClose,
  onChoose,
  onCreate,
}: {
  visible: boolean;
  tasks: Task[];
  initialParse: SmartParse | null;
  onClose: () => void;
  onChoose: (task: Task, mode: SmartExecutionMode) => void;
  onCreate: (parse: SmartParse) => void;
}) {
  const [unitChoice, setUnitChoice] = useState<string | null>(null);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);

  useEffect(() => {
    if (!visible) setSelectedTask(null);
  }, [visible]);
  const parse = useMemo(() => initialParse ?? parseSmartInput('', tasks), [initialParse, tasks]);
  const primary = parse.suggestions[0];
  const alternatives = parse.suggestions.slice(1);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.sheetHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.eyebrow}>LING INTELLIGENCE</Text>
              <Text style={styles.sheetTitle}>{smartIntentLabel(parse.intent)}</Text>
            </View>
            <Pressable onPress={onClose} style={styles.close}><Ionicons name="close" size={19} color={activePalette.text} /></Pressable>
          </View>
          <View style={styles.phrase}>
            <Ionicons name="chatbubble-ellipses-outline" size={14} color={activePalette.textMuted} />
            <Text style={styles.phraseText} numberOfLines={2}>« {parse.raw} »</Text>
          </View>

          {parse.clarification ? (
            <View style={styles.clarification}>
              <Text style={styles.question}>{parse.clarification.question}</Text>
              {selectedTask ? (
                <SuggestionCard
                  suggestion={{
                    ...(primary ?? {
                      id: `task-${selectedTask.id}`,
                      intent: parse.intent,
                      title: selectedTask.title,
                      subtitle: '',
                      confidence: 'medium',
                    }),
                    task: selectedTask,
                    title: selectedTask.title,
                    subtitle: `${getLingIcon(selectedTask).label} · ${formatHumanDate(parse.date)}`,
                  }}
                  onChoose={onChoose}
                  onCreate={onCreate}
                  parse={parse}
                />
              ) : (
              <ScrollView style={{ maxHeight: 230 }} showsVerticalScrollIndicator={false}>
                {parse.clarification.options.map((option) => (
                  <Pressable
                    key={option.value}
                    onPress={() => {
                      if (option.task) setSelectedTask(option.task);
                      else {
                        setUnitChoice(option.value);
                        onCreate({
                          ...parse,
                          unit: option.value,
                          suggestions: parse.suggestions.map((item) => ({ ...item, unit: option.value })),
                        });
                      }
                    }}
                    style={styles.option}
                  >
                    <Ionicons
                      name={option.task ? getLingIcon(option.task).icon : 'ellipse-outline'}
                      size={17}
                      color={option.task ? getLingIcon(option.task).color : activePalette.primary}
                    />
                    <Text style={styles.optionText}>{option.label}</Text>
                    <Ionicons name="chevron-forward" size={14} color={activePalette.textMuted} />
                  </Pressable>
                ))}
              </ScrollView>
              )}
            </View>
          ) : primary ? (
            <>
              <SuggestionCard suggestion={primary} onChoose={onChoose} onCreate={onCreate} parse={parse} />
              {alternatives.length > 0 ? (
                <View style={styles.alternatives}>
                  <Text style={styles.alternativesLabel}>Autres possibilités</Text>
                  {alternatives.map((suggestion) => (
                    <Pressable key={suggestion.id} onPress={() => (suggestion.task ? onChoose(suggestion.task, 'detail') : onCreate(parse))} style={styles.altRow}>
                      <Ionicons
                        name={suggestion.task ? getLingIcon(suggestion.task).icon : 'add-circle-outline'}
                        size={15}
                        color={suggestion.task ? getLingIcon(suggestion.task).color : activePalette.primary}
                      />
                      <Text style={styles.altTitle} numberOfLines={1}>{suggestion.title}</Text>
                      <Ionicons name="chevron-forward" size={13} color={activePalette.textMuted} />
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </>
          ) : (
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>Aucune Ling trouvée</Text>
              <Text style={styles.emptyText}>Préparez une nouvelle Ling à partir de cette phrase.</Text>
              <Pressable onPress={() => onCreate(parse)} style={styles.primaryButton}>
                <Ionicons name="add" size={16} color={activePalette.background} />
                <Text style={styles.primaryText}>Préparer une Ling</Text>
              </Pressable>
            </View>
          )}

          {unitChoice ? <Text style={styles.unitNote}>Unité retenue : {unitChoice}</Text> : null}
          <Text style={styles.caption}>Vérifiez toujours la Ling, la date et la valeur avant d’enregistrer.</Text>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function SuggestionCard({ suggestion, onChoose, onCreate, parse }: {
  suggestion: SmartSuggestion;
  onChoose: (task: Task, mode: SmartExecutionMode) => void;
  onCreate: (parse: SmartParse) => void;
  parse: SmartParse;
}) {
  const icon = suggestion.task ? getLingIcon(suggestion.task) : null;
  return (
    <View style={styles.primaryCard}>
      <View style={styles.primaryTop}>
        <View style={[styles.primaryIcon, { backgroundColor: icon?.background ?? activePalette.primaryContainer }]}>
          <Ionicons name={icon?.icon ?? 'sparkles-outline'} size={22} color={icon?.color ?? activePalette.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.primaryTitle} numberOfLines={2}>{suggestion.title}</Text>
          <Text style={styles.primaryMeta} numberOfLines={2}>{suggestion.subtitle}</Text>
        </View>
        <View style={styles.confidence}>
          <Text style={styles.confidenceText}>{suggestion.confidence === 'high' ? 'Élevée' : suggestion.confidence === 'medium' ? 'Moyenne' : 'Faible'}</Text>
        </View>
      </View>
      {suggestion.value !== undefined || suggestion.dateLabel ? (
        <View style={styles.facts}>
          {suggestion.value !== undefined ? <Fact label="Valeur" value={`${suggestion.value}${suggestion.unit ? ` ${suggestion.unit}` : ''}`} /> : null}
          {suggestion.date ? <Fact label="Date" value={formatHumanDate(suggestion.date)} /> : null}
          <Fact label="Intention" value={smartIntentLabel(parse.intent)} />
        </View>
      ) : null}
      {suggestion.reason ? <Text style={styles.reason}>{suggestion.reason}</Text> : null}
      {suggestion.task ? (
        parse.intent === 'execute' || parse.intent === 'report' ? (
          <View style={styles.actionStack}>
            <Pressable onPress={() => onChoose(suggestion.task!, 'report')} style={styles.primaryButton}>
              <Ionicons name="document-text-outline" size={16} color={activePalette.background} />
              <Text style={styles.primaryText}>Enregistrer et continuer</Text>
            </Pressable>
            <Pressable onPress={() => onChoose(suggestion.task!, 'execute')} style={styles.secondaryButton}>
              <Ionicons name="checkmark-outline" size={15} color={activePalette.primary} />
              <Text style={styles.secondaryText}>Enregistrer seulement</Text>
            </Pressable>
          </View>
        ) : (
          <Pressable onPress={() => suggestion.task && onChoose(suggestion.task, 'detail')} style={styles.primaryButton}>
            <Ionicons name="open-outline" size={16} color={activePalette.background} />
            <Text style={styles.primaryText}>{parse.intent === 'consult' ? 'Consulter' : parse.intent === 'modify' ? 'Prévisualiser' : 'Continuer'}</Text>
          </Pressable>
        )
      ) : (
        <Pressable onPress={() => onCreate(parse)} style={styles.primaryButton}>
          <Ionicons name="add" size={16} color={activePalette.background} />
          <Text style={styles.primaryText}>Préparer une Ling</Text>
        </Pressable>
      )}
    </View>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.fact}>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={styles.factValue} numberOfLines={1}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 7, marginBottom: 4 },
  input: {
    alignItems: 'center',
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    minHeight: 54,
    paddingHorizontal: 9,
  },
  inputCompact: { minHeight: 50 },
  sparkle: { alignItems: 'center', backgroundColor: activePalette.primaryContainer, borderRadius: 999, height: 30, justifyContent: 'center', width: 30 },
  textInput: { color: activePalette.text, flex: 1, minWidth: 0, fontSize: 20, lineHeight: 26, paddingVertical: 10, fontWeight: '700', minHeight: 60, },
  suggestRow: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  suggestMore: { paddingHorizontal: 4, paddingVertical: 5 },
  suggestMoreText: { color: activePalette.textMuted, fontSize: 12, fontWeight: '600' },
  tools: { alignItems: 'center', backgroundColor: activePalette.primaryContainer, borderColor: activePalette.primary, borderRadius: 16, borderWidth: 1.5, flexDirection: 'row', gap: 12, minHeight: 60, paddingHorizontal: 12, paddingVertical: 10 },
  toolsIcon: { alignItems: 'center', backgroundColor: activePalette.primary, borderRadius: 12, height: 40, justifyContent: 'center', width: 40 },
  toolsTitle: { color: activePalette.primary, fontSize: 16, fontWeight: '800' },
  toolsHint: { color: activePalette.textSecondary, fontSize: 12, marginTop: 1 },
  mic: { alignItems: 'center', height: 30, justifyContent: 'center', width: 26 },
  send: { alignItems: 'center', backgroundColor: activePalette.primary, borderRadius: 999, flexShrink: 0, height: 38, justifyContent: 'center', width: 38 },
  favorites: { gap: 6, paddingRight: 8 },
  favorite: { alignItems: 'center', backgroundColor: activePalette.surfaceSecondary, borderColor: activePalette.border, borderRadius: 99, borderWidth: 1, flexDirection: 'row', gap: 4, paddingHorizontal: 9, paddingVertical: 5 },
  favoriteText: { color: activePalette.textSecondary, fontSize: 12, fontWeight: '600' },
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.64)' },
  sheet: { backgroundColor: activePalette.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, gap: 9, maxHeight: '84%', padding: 16, paddingTop: 9 },
  handle: { alignSelf: 'center', backgroundColor: activePalette.textMuted, borderRadius: 99, height: 4, marginBottom: 3, width: 38 },
  sheetHeader: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  eyebrow: { color: activePalette.primary, fontSize: 12, fontWeight: '900', letterSpacing: 1.1 },
  sheetTitle: { color: activePalette.text, fontSize: 21, fontWeight: '900' },
  close: { alignItems: 'center', backgroundColor: activePalette.surfaceSecondary, borderRadius: 999, height: 32, justifyContent: 'center', width: 32 },
  phrase: { alignItems: 'center', backgroundColor: activePalette.surfaceSecondary, borderColor: activePalette.border, borderRadius: 10, borderWidth: 1, flexDirection: 'row', gap: 6, padding: 8 },
  phraseText: { color: activePalette.textSecondary, flex: 1, fontSize: 12, fontStyle: 'italic' },
  clarification: { gap: 7 },
  question: { color: activePalette.text, fontSize: 14, fontWeight: '800' },
  option: { alignItems: 'center', borderBottomColor: activePalette.border, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', gap: 8, minHeight: 46 },
  optionText: { color: activePalette.text, flex: 1, fontSize: 12, fontWeight: '600' },
  primaryCard: { backgroundColor: activePalette.surfaceSecondary, borderColor: activePalette.primary, borderRadius: 16, borderWidth: 1, gap: 8, padding: 11 },
  primaryTop: { alignItems: 'center', flexDirection: 'row', gap: 9 },
  primaryIcon: { alignItems: 'center', borderRadius: 999, height: 42, justifyContent: 'center', width: 42 },
  primaryTitle: { color: activePalette.text, fontSize: 15.5, fontWeight: '900' },
  primaryMeta: { color: activePalette.textMuted, fontSize: 12, marginTop: 2 },
  confidence: { backgroundColor: activePalette.primaryContainer, borderRadius: 99, paddingHorizontal: 6, paddingVertical: 4 },
  confidenceText: { color: activePalette.primary, fontSize: 12, fontWeight: '800' },
  facts: { flexDirection: 'row', gap: 5 },
  fact: { backgroundColor: 'rgba(0,0,0,0.16)', borderRadius: 8, flex: 1, padding: 6 },
  factLabel: { color: activePalette.textMuted, fontSize: 12 },
  factValue: { color: activePalette.text, fontSize: 12, fontWeight: '800', marginTop: 1 },
  reason: { color: activePalette.textMuted, fontSize: 12 },
  primaryButton: { alignItems: 'center', backgroundColor: activePalette.primary, borderRadius: 10, flexDirection: 'row', gap: 6, height: 44, justifyContent: 'center', marginTop: 2 },
  actionStack: { gap: 5 },
  secondaryButton: { alignItems: 'center', borderColor: activePalette.border, borderRadius: 10, borderWidth: 1, flexDirection: 'row', gap: 6, height: 40, justifyContent: 'center' },
  secondaryText: { color: activePalette.primary, fontSize: 12, fontWeight: '800' },
  primaryText: { color: activePalette.background, fontSize: 12, fontWeight: '900' },
  alternatives: { gap: 2 },
  alternativesLabel: { color: activePalette.textMuted, fontSize: 12, fontWeight: '800', marginBottom: 2 },
  altRow: { alignItems: 'center', borderBottomColor: activePalette.border, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', gap: 7, minHeight: 38 },
  altTitle: { color: activePalette.text, flex: 1, fontSize: 12, fontWeight: '600' },
  empty: { alignItems: 'center', gap: 7, paddingVertical: 8 },
  emptyTitle: { color: activePalette.text, fontSize: 14, fontWeight: '800' },
  emptyText: { color: activePalette.textMuted, fontSize: 12, textAlign: 'center' },
  unitNote: { color: activePalette.primary, fontSize: 12, fontWeight: '700' },
  caption: { color: activePalette.textMuted, fontSize: 12, textAlign: 'center' },
  favoriteActive: { borderColor: activePalette.primary, backgroundColor: activePalette.primaryContainer },
  manageFavorite: { alignItems: 'center', borderColor: activePalette.border, borderRadius: 99, borderStyle: 'dashed', borderWidth: 1, flexDirection: 'row', gap: 3, paddingHorizontal: 8, paddingVertical: 5 },
  manageFavoriteText: { color: activePalette.textMuted, fontSize: 12 },
  tapBar: { alignItems: 'center', backgroundColor: activePalette.surfaceSecondary, borderColor: activePalette.primary, borderRadius: 12, borderWidth: 1, flexDirection: 'row', gap: 6, padding: 7 },
  tapLabel: { color: activePalette.text, fontSize: 12, fontWeight: '800' },
  tapCount: { color: activePalette.primary, fontSize: 12, marginTop: 1 },
  tapIcon: { alignItems: 'center', borderColor: activePalette.border, borderRadius: 999, borderWidth: 1, height: 28, justifyContent: 'center', width: 28 },
  tapSave: { alignItems: 'center', backgroundColor: activePalette.primary, borderRadius: 8, flexDirection: 'row', gap: 3, height: 28, paddingHorizontal: 8 },
  tapSaveText: { color: activePalette.background, fontSize: 12, fontWeight: '900' },
  managerSheet: { backgroundColor: activePalette.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, gap: 7, maxHeight: '86%', padding: 16, paddingTop: 9 },
  managerTitle: { color: activePalette.text, fontSize: 20, fontWeight: '900' },
  managerHint: { color: activePalette.textMuted, fontSize: 12 },
  managerRow: { alignItems: 'center', borderBottomColor: activePalette.border, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', gap: 7, minHeight: 38 },
  managerLabel: { color: activePalette.text, flex: 1, fontSize: 12 },
  managerInput: { backgroundColor: 'rgba(0,0,0,0.14)', borderColor: activePalette.border, borderRadius: 9, borderWidth: 1, color: activePalette.text, fontSize: 20, height: 60, paddingHorizontal: 9, fontWeight: '700', },
  managerAdd: { alignItems: 'center', backgroundColor: activePalette.primary, borderRadius: 9, flexDirection: 'row', gap: 5, height: 40, justifyContent: 'center' },
  managerAddText: { color: activePalette.background, fontSize: 12, fontWeight: '900' },
  managerClose: { alignItems: 'center', borderColor: activePalette.border, borderRadius: 9, borderWidth: 1, height: 38, justifyContent: 'center' },
  managerCloseText: { color: activePalette.text, fontSize: 12, fontWeight: '700' },
});
