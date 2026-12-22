import { countRuleOccurrences, isRuleFrequency, ruleSpec } from './frequencyRules';
import { resolvedElapsedTarget, type RuleLogEntry, type ScheduleRule } from '@/utils/scheduleRules';
import type { QuickDraft } from '@/utils/quickExecution';
import { readPointageItems, type PointageRhythm, type PointageRhythmPeriod } from '@/utils/pointageChecklist';
import { createId, dateKeyToDate, todayKey } from '@/utils/date';

export const trackingTypes = [
  'simple',
  'execution',
  'valeur_simple',
  'counter',
  'chronometer',
  'chronocompta',
  'pointage',
  'list_calculated',
  'counting_list',
  'pointage_calculation',
  'evolution',
  'rechute',
  'combination',
  'program',
] as const;
/** Types proposés à la création (version 1.0) : l'Évolution reste lisible pour les Ling existantes mais n'est plus proposée. */
export const creatableTrackingTypes = trackingTypes.filter((type) => type !== 'evolution');
export const reportingFrequencies = ['daily', 'weekly', 'monthly', 'custom'] as const;
export const pointageModes = ['count', 'percent'] as const;
export const simpleValueModes = ['number', 'percent'] as const;
export const chronocomptaTargetModes = ['auto', 'manual'] as const;
export const listTypes = ['single', 'multiple'] as const;
export const defaultEvolutionSteps = ['Non commencé', 'En cours', 'Finalisation', 'Terminé'] as const;
export const shareAccessModes = ['read', 'write'] as const;

export type TrackingType = (typeof trackingTypes)[number];
export type ReportingFrequencyPreset = (typeof reportingFrequencies)[number];
export type PointageOption = { id: string; label: string; countsAsDone?: boolean; color?: string;
  icon?: 'checkmark-circle-outline' | 'alert-circle-outline' | 'close-circle-outline' | 'time-outline' };
export type PointageMode = (typeof pointageModes)[number];
export type SimpleValueMode = (typeof simpleValueModes)[number];
export type ChronocomptaTargetMode = (typeof chronocomptaTargetModes)[number];
export type ListType = (typeof listTypes)[number];
export type ShareAccessMode = (typeof shareAccessModes)[number];
export type LingCardAppearanceMode = 'auto' | 'solid' | 'illustrated';
export type LingCardAppearance = {
  mode: LingCardAppearanceMode;
  color?: string;
  icon?: string;
  illustrationUri?: string;
  placement?: 'right' | 'bottom-right';
};

export type CombinationRelation = 'independence' | 'contribution' | 'performance' | 'regularity' | 'total_time' | 'calcul';

export type CombinationFormula = { aId: string; bId: string; op: 'minus' | 'plus' | 'ratio'; label?: string };

export type Combination = {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  memberIds: string[];
  taskId?: string;
  primaryTaskId?: string;
  /** Relation principale (compatibilité). Voir `relations` : plusieurs relations peuvent coexister. */
  relationMode?: CombinationRelation;
  /** Relations qui coexistent (jamais de Ling mère : la combinaison est sa propre entité). */
  relations?: CombinationRelation[];
  /** Relation « Calcul » : A op B (ex. bénéfice = CA − dépenses). */
  formula?: CombinationFormula;
  /** Transformation d'une Ling existante : ses valeurs d'avant restent dans « Non détaillé ». */
  transformedFromId?: string;
  transformedAt?: string;
  sessionMode?: 'none' | 'together' | 'successive';
  /** Chronos fusionnels : démarrent et s'arrêtent avec la combinaison. */
  timerMode?: 'fusion' | 'independent';
  /** Ling durée : démarrage automatique, depuis une fenêtre d'accueil (« Commencer »), ou chacune à part. */
  timerLink?: 'auto' | 'manual' | 'none';
  /** Remplissage des Ling : en simultané (défaut) ou l'une après l'autre. */
  launchMode?: 'simultaneous' | 'sequential';
  /** Ling de la combinaison qui n'existent que dedans (invisibles dans Mes Ling). */
  hiddenIds?: string[];
  schemaVersion?: number;
  createdAt: string;
  updatedAt: string;
};

export type CombinationReading = 'homogeneous' | 'heterogeneous';

export type TaskStatus = 'planned' | 'in_progress' | 'completed';
export type EngagementState = 'active' | 'suspended' | 'ended';
export type ScheduleWindow = {
  id: string;
  startTime: string;
  endTime: string;
  days?: number[];
  target?: number;
};

export type TaskSuspension = {
  startDate: string;
  startTime?: string;
  endDate?: string;
  endTime?: string;
  reason?: string;
};
export type ExecutionStatus = 'pending' | 'done' | 'not_done';
export type ExecutionSource = 'manual' | 'text' | 'voice' | 'tap' | 'batch' | 'group';
/** awaiting = à faire · draft = brouillon · saved = rapport d'exécution enregistré (jamais envoyé) · sent = consolidé dans un rapport de suivi envoyé. */
export type ExecutionReportStatus = 'awaiting' | 'draft' | 'saved' | 'sent';
export type ExecutionActionType = 'start' | 'pause' | 'reset' | 'milestone' | 'save' | 'adjust';

export type CountingColumn = { id: string; label: string; type: 'text' | 'number' | 'boolean' | 'select'; required?: boolean; options?: string[] };

export type ListeRevision = { id: string; dateEffet: string; variation: number; motif: string; auteurId: string; createdAt: string };
export type ListeStatut = 'a_completer' | 'complete';

export type TaskValueConfig = {
  simpleStartValue?: number;
  intervalMode?: 'numeric' | 'time';
  evolutionMode?: 'steps' | 'measurement';
  counterInitialValue?: number;
  counterStep?: number;
  counterDirection?: 'up' | 'down';
  durationDays?: number;
  chronocomptaMinutes?: number;
  chronocomptaStartHours?: number;
  chronocomptaTargetMode?: ChronocomptaTargetMode;
  pointageMode?: PointageMode;
  pointageTarget?: number;
  pointageItems?: string[];
  pointageRhythmTarget?: number;
  pointageRhythmPeriod?: PointageRhythmPeriod;
  pointageResponseMode?: 'check' | 'three';
  pointageFollowMode?: 'single' | 'occurrence';
  pointageAllowPartial?: boolean;
  pointageOptions?: PointageOption[];
  listType?: ListType;
  listItems?: string[];
  listeOrganisation?: 'unique' | 'multiple';
  listeReference?: 'aucune' | 'objectif' | 'budget';
  listeReferenceInitiale?: number;
  listeReferenceActuelle?: number;
  listeDevise?: string;
  listeGroupesAutorises?: boolean;
  listeRevisions?: ListeRevision[];
  countingColumns?: CountingColumn[];
  countingPrimary?: string[];
  countingSecondary?: string[];
  listeComptageColumns?: { id: string; label: string; kind?: string }[];
  valeurSimpleEntryMode?: string;
  valeurSimpleUnit?: string;
  valeurSimpleQuality?: string;
  evolutionSteps?: string[];
  evolutionStepperName?: string;
  evolutionStepperNames?: string[];
  evolutionSteppers?: Record<string, string[]>;
  simpleValueMode?: SimpleValueMode;
  valueEntryMode?: 'realized' | 'cumulative_difference' | 'cumulative_total';
  valueUnit?: string;
  valueDirection?: 'positive' | 'negative';
  valueMin?: number;
  valueMax?: number;
  objectiveMode?: 'achieve' | 'avoid';
  executionPreciseTimeEnabled?: boolean;
  executionTimes?: string[];
  /** Type de saisie de la fenêtre d'exécution : libre (clavier), Pulse (bouton à gestes) ou programmée (heures fixes). */
  entryType?: 'libre' | 'pulse' | 'programmee';
  /** Présentation de la saisie programmée : cartes (A), frise (B), grand bouton (C). */
  entryPresentation?: 'cards' | 'timeline' | 'button';
  /** Forme du bouton Pulse : rond (A) ou rectangle (B). */
  pulseShape?: 'round' | 'rect';
  /** Valeur par défaut proposée à la saisie (valeur simple). */
  simpleDefaultValue?: number;
  /** Minutes avant l'heure à partir desquelles un pointage s'ouvre. */
  entryOpenMin?: number;
  /** Montant propre à chaque heure (valeur simple), sinon la valeur par défaut. */
  entryAmounts?: Record<string, number>;
  pulseMinStep?: number;
  pulseMaxStep?: number;
  pulseMax?: number;
  pulseSigned?: boolean;
};

export type LingFolder = {
  id: string;
  ownerId: string;
  name: string;
  color?: string;
  icon?: string;
  createdAt: string;
  updatedAt: string;
};

/** Suivi de l'exécution à l'heure d'une Ling de durée (ex. « 30 min de sport à 6 h »), sans combinaison nommée. */
export type HourTracking = {
  enabled: boolean;
  /** Heure prévue, HH:MM. */
  time: string;
  /** Tolérance de retard en minutes (0, 5, 10, 15, 30). */
  tolerance: number;
  /** Jours suivis : 0 = lundi … 6 = dimanche. Vide = tous. */
  weekdays?: number[];
  /** Rythme visé : nombre de jours par semaine à l'heure. */
  weeklyTarget?: number;
  askJustification: boolean;
  /** Dates exclues (AAAA-MM-JJ). */
  excludedDates?: string[];
  /** La proposition a été refusée. */
  declined?: boolean;
};

export type Task = {
  id: string;
  ownerId: string;
  coverImageUri?: string;
  pinned?: boolean;
  sharedWithEmails?: string[];
  sharedWithWriteEmails?: string[];
  sharedWithAccessModes?: ShareAccessMode[];
  title: string;
  description: string;
  startDate: string;
  startTime?: string;
  endDate: string;
  executionTime?: string;
  targetValue: number;
  reminders: string[];
  hourTracking?: HourTracking;
  /** Niveau de suivi propre à cette Ling (sinon niveau global de l'utilisateur). */
  /** Niveau de suivi (ce qu'on juge) : Libre, Vigilant (défaut) ou Rigoureux. Distinct de l'affichage. */
  followLevel?: 'sans_suivi' | 'libre' | 'vigilant' | 'rigoureux';
  /** Période sur laquelle on se juge (bilan en tête de carte) : jour, semaine ou mois. */
  followPeriod?: 'day' | 'week' | 'month';
  /** Tolérance d'heure autour d'un créneau inscrit, en minutes (30 par défaut). */
  timeToleranceMin?: number;
  /** Affichage propre à la Ling. « rigoureux » est l'ancienne valeur de « complet ». */
  trackingLevel?: 'simple' | 'equilibre' | 'complet' | 'rigoureux';
  /** Rattrapage du rythme : true = l'avance et le retard se cumulent, false = chaque jour est indépendant. Absent = comportement historique (deux indicateurs). */
  /** Seuil de « jour validé » propre à cette Ling (en %). Absent = réglage général de Ma journée. */
  dayThreshold?: number;
  rhythmCarry?: boolean;
  subGoals: string[];
  /** dueTime : heure à laquelle le rapport de suivi est exigible. supervision : ce que voit la supervision (par défaut : les données après enregistrement, le rapport de suivi après envoi). */
  reporting: { frequency: string; notes: string; extraFields?: ReportExtraField[]; dueTime?: string; supervision?: 'afterReport' | 'live' };
  requireJustificationOnLate?: boolean;
  trackingType: TrackingType;
  valueConfig: TaskValueConfig;
  status: TaskStatus;
  engagementState?: EngagementState;
  /** Note de clôture enregistrée quand la Ling est terminée (% de l'objectif). */
  outcomePercent?: number;
  closedAt?: string;
  /** Le mot de la fin, écrit dans le rapport de clôture. */
  closingNote?: string;
  /** Ling terminée dont celle-ci est la suite. */
  relaunchedFromId?: string;
  suspensions?: TaskSuspension[];
  /** Exceptions et exclusions, ordonnées par priorité (index 0 = prioritaire). */
  scheduleRules?: ScheduleRule[];
  scheduleRulesLog?: RuleLogEntry[];
  scheduleWindows?: ScheduleWindow[];
  appearance?: LingCardAppearance;
  category?: string;
  archived?: boolean;
  combinationId?: string;
  combinationPrimaryTaskId?: string;
  combinationMemberIds?: string[];
  createdAt: string;
  groupId?: string;
  parentTaskId?: string;
  folderId?: string;
  programId?: string;
  programName?: string;
  programRunNumber?: number;
  lingRole?: 'mother' | 'sub';
  legacyProgramMigratedAt?: string;
  legacyProgramMotherId?: string;
  legacyProgramId?: string;
  calendarMoves?: Record<string, CalendarMove>;
  toolOnly?: boolean;
  /** Ling caché : n'existe que dans sa combinaison, absent de Mes Ling. */
  hidden?: boolean;
  consultationOnly?: boolean;
  quickOriginId?: string;
  quickPlannedRows?: QuickDraft['rows'];
  quickPlannedCashierItems?: CashierLineItem[];
  quickDraftConfig?: Pick<QuickDraft, 'currency' | 'formula' | 'options' | 'weights' | 'view' | 'fieldOrder' | 'hiddenFields'>;
  engagementPlanVersionId?: string;
  engagementPlanVersion?: number;
};

export type CalendarMove = {
  sourceDate: string; sourceTime: string; previousDate: string; previousTime: string;
  date: string; time: string; reason: string; at: string;
  history?: {date:string; time:string; reason:string; at:string}[];
};

export type TaskFormValues = {
  /** Facultatifs : absents, l'enregistrement garde la valeur de la Ling. */
  entryType?: TaskValueConfig['entryType'];
  timeToleranceMin?: number;
  followLevel?: Task['followLevel'];
  dueTime?: string;
  intervalMode?: TaskValueConfig['intervalMode'];
  evolutionMode?: TaskValueConfig['evolutionMode'];
  id?: string;
  coverImageUri: string;
  title: string;
  description: string;
  startDate: string;
  startTime: string;
  endDate: string;
  executionTime: string;
  executionPreciseTimeEnabled: boolean;
  executionTimes: string;
  targetValue: string;
  reminders: string;
  subGoals: string;
  reportingFrequency: string;
  reportingFrequencyPreset: ReportingFrequencyPreset;
  reportingNotes: string;
  requireJustificationOnLate: boolean;
  reportExtraFieldsData: string;
  trackingType: TrackingType;
  simpleStartValue: string;
  counterInitialValue: string;
  counterStep: string;
  counterDirection: 'up' | 'down';
  durationDays: string;
  chronocomptaMinutes: string;
  chronocomptaStartHours: string;
  chronocomptaTargetMode: ChronocomptaTargetMode;
  pointageMode: PointageMode;
  pointageTarget: string;
  pointageItems: string;
  pointageRhythmTarget?: string;
  pointageRhythmPeriod?: PointageRhythmPeriod;
  pointageResponseMode?: 'check' | 'three';
  pointageFollowMode?: 'single' | 'occurrence';
  pointageAllowPartial?: boolean;
  pointageOptions?: PointageOption[];
  listType: ListType;
  listItems: string;
  countingColumnsData: string;
  listeOrganisation?: 'unique' | 'multiple';
  listeReference?: 'aucune' | 'objectif' | 'budget';
  listeReferenceInitiale?: string;
  listeDevise?: string;
  listeGroupesAutorises?: boolean;
  countingPrimary: string;
  countingSecondary: string;
  evolutionSteps: string;
  evolutionStepperName: string;
  evolutionStepperNames: string;
  evolutionSteppersData: string;
  simpleValueMode: SimpleValueMode;
  valueEntryMode: 'realized' | 'cumulative_difference' | 'cumulative_total';
  valueUnit: string;
  valueDirection: 'positive' | 'negative';
  valueMin: string;
  valueMax: string;
  objectiveMode: 'achieve' | 'avoid';
  scheduleWindows: ScheduleWindow[];
  appearance: LingCardAppearance;
  category: string;
  archived: boolean;
  status: TaskStatus;
  groupId: string;
  parentTaskId: string;
  sharedWithEmails: string;
  sharedWithAccessModesData: string;
};

export type CashierLineItem = {
  id: string;
  product: string;
  quantity: number;
  unitPrice: number;
  total: number;
  currency: string;
  rawText: string;
  dateExecution?: string;
  listeId?: string;
  groupeId?: string;
  /** Sous-liste d'une occurrence groupée : son nom et son signe (+1 compté en plus, −1 en moins). */
  groupeNom?: string;
  groupeSign?: 1 | -1;
  ordre?: number;
  sourceText?: string;
  createdAt?: string;
  originalQuantity?: number;
  originalUnitPrice?: number;
  originalTotal?: number;
  priceValidated?: boolean;
  /** Information libre sur la ligne (ex. fournisseur, lieu). */
  note?: string;
  /** Ligne mère, si celle-ci est une sous-ligne. Le montant de la mère devient la somme de ses sous-lignes. */
  parentId?: string;
  /** Moment du pointage de la ligne (contrôle). */
  pointedAt?: string;
  executionHistory?: CashierLineHistoryEntry[];
};

export type CashierLineHistoryEntry = {
  id: string;
  timestamp: string;
  label: string;
  amount: number;
  currency: string;
};

export type Execution = {
  id: string;
  taskId: string;
  ownerId: string;
  ownerEmail?: string;
  ownerDisplayName?: string;
  enteredById?: string;
  enteredByName?: string;
  date: string;
  createdAt?: string;
  source?: ExecutionSource;
  reportStatus?: ExecutionReportStatus;
  /** Appréciation du rapport : choisie par la personne (sinon calculée). */
  /** Ce que contenait le rapport envoyé (lignes de la période) : base de comparaison du rapport suivant. */
  reportSnapshot?: { at: string; total: number; lines: { id: string; name: string; total: number }[] };
  /** « execution » : une séance ; « reporting » : plusieurs exécutions regroupées. */
  reportKind?: 'execution' | 'reporting';
  reportCovers?: string[];
  appreciationLevel?: 'bon' | 'surveiller' | 'hors' | '';
  appreciationNote?: string;
  note?: string;
  extraReportValues?: Record<string, string>;
  listTitle?: string;
  value: number;
  durationSeconds?: number;
  actualStartAt?: string;
  actualEndAt?: string;
  pauseSeconds?: number;
  focusReference?: {
    targetValue: number;
    startDate: string;
    endDate: string;
    frequency: string;
    valueConfig: Pick<TaskValueConfig,
      'intervalMode' | 'evolutionMode' | 'valueEntryMode' | 'simpleStartValue' | 'counterInitialValue' |
      'counterDirection' | 'valueUnit' | 'valueDirection' | 'valueMin' | 'valueMax' | 'pointageMode' |
      'pointageTarget' | 'listeOrganisation' | 'listeReference' | 'listeReferenceActuelle' | 'listeDevise' |
      'countingColumns' | 'listeComptageColumns' | 'executionPreciseTimeEnabled' | 'executionTimes'>;
  };
  status: ExecutionStatus;
  trackingType: TrackingType;
  quickOriginId?: string;
  quickSource?: Pick<QuickDraft, 'rows' | 'currency' | 'formula' | 'options' | 'weights' | 'view' | 'fieldOrder' | 'hiddenFields'>;
  executionValue?: number;
  plannedTime?: string;
  executionDelayMinutes?: number;
  simpleValue?: number;
  cumulativeValue?: number;
  counterValue?: number;
  counterSets?: number;
  chronocomptaHits?: number;
  pointedCount?: number;
  pointedTotal?: number;
  listValues?: number[];
  cashierItems?: CashierLineItem[];
  listIncomplete?: boolean;
  selectedPointValues?: number[];
  evolutionStepIndex?: number;
  evolutionStepLabel?: string;
  evolutionStepNotes?: Record<string, string>;
  countedRows?: Record<string, string | number | boolean>[];
  proofImageUri?: string;
  pointageResponses?: Record<string, string>;
  pointageLineComments?: Record<string, string>;
  /** Date et heure de pointage de chaque élément (ISO), modifiables. */
  pointageItemDates?: Record<string, string>;
  pointageItemsSnapshot?: string[];
  pointageCheckedItems?: string[];
  pointageCheckChanges?: { added: string[]; removed: string[] };
  pointageOptionsSnapshot?: PointageOption[];
  pointageValidatedAt?: string;
  pointageEventDate?: string;
  pointageAuthor?: string;
  pointageDelta?: number;
  pointageRhythm?: PointageRhythm;
  pointageResponseChanges?: { item: string; before?: string; after?: string }[];
  pointageRevisions?: PointageRevision[];
  pointageResponseMode?: 'check' | 'three';
  pointageComment?: string;
  justification?: string;
  justificationAt?: string;
  justificationRequired?: boolean;
  sessionId?: string;
  eventId?: string;
  listeId?: string;
  listeTitre?: string;
  listeStatut?: ListeStatut;
  valeurAjoutee?: number;
  actionHistory?: ExecutionAction[];
  relapseEvent?: 'continue' | 'near_miss' | 'relapse';
};

export type PointageRevision = Pick<Execution, 'value' | 'status' | 'date' | 'pointedCount' | 'pointedTotal' |
  'pointageResponses' | 'pointageLineComments' | 'pointageItemsSnapshot' | 'pointageCheckedItems' |
  'pointageCheckChanges' | 'pointageOptionsSnapshot' | 'pointageResponseMode' | 'pointageComment' | 'pointageEventDate' | 'pointageDelta' |
  'pointageRhythm' | 'pointageResponseChanges' | 'pointageAuthor' | 'reportStatus' | 'quickSource' |
  'note' | 'proofImageUri' | 'focusReference' | 'justification' | 'justificationRequired'> & { validatedAt: string };

export type ExecutionAction = {
  id: string;
  type: ExecutionActionType;
  timestamp: string;
  label: string;
  valueSnapshot?: number;
  durationSeconds?: number;
};

export type ExecutionMap = Record<string, Record<string, Execution>>;

export type ReportExtraFieldType = 'list' | 'text';
export type ReportExtraField = {
  id: string;
  title: string;
  type: ReportExtraFieldType;
  options?: string[];
  required?: boolean;
};

export type GroupMode =
  | 'shared_ling'
  | 'collaborative'
  | 'supervision'
  | 'collective';
export type GroupRole = 'supervisor' | 'member' | 'observer';
export type GroupCalculationMode = 'comparative' | 'cumulative' | 'common';
export type GroupDisplayMode = 'buttons' | 'bars';
export type GroupMemberStatus = 'invited' | 'active' | 'declined' | 'removed';

export type Group = {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  mode: GroupMode;
  calculationMode?: GroupCalculationMode;
  displayMode?: GroupDisplayMode;
  groupTarget?: number;
  startDate: string;
  endDate: string;
  sharedTaskId?: string;
  combinationId?: string;
  reportDeadline?: string;
  toleranceMinutes?: number;
  rankingEnabled?: boolean;
  inviteToken?: string;
  inviteStatus?: 'active' | 'revoked';
  memberIds: string[];
  membersCount: number;
  createdAt: string;
  updatedAt?: string;
  schemaVersion?: number;
  personCategory?: 'actor' | 'beneficiary';
  migrationWarnings?: string[];
};

export type GroupIntervention = {
  id: string;
  groupId: string;
  memberId?: string;
  memberLabel: string;
  type: 'reminder' | 'comment' | 'adjustment' | 'note';
  message: string;
  createdAt: string;
  actorEmail?: string;
};

export type GroupMember = {
  id: string;
  groupId: string;
  userId?: string;
  email: string;
  displayName?: string;
  role: GroupRole;
  status: GroupMemberStatus;
  invitedAt: string;
  joinedAt?: string;
  identityStatus?: 'provisional' | 'confirmed';
};

export type ExecutionFeedItem = {
  task: Task;
  execution?: Execution;
};

export type EvolutionStepOption = {
  label: string;
  value: number;
};

export type TaskProgressItem = {
  taskId: string;
  title: string;
  currentValue: number;
  targetValue: number;
  progressPercent: number;
  trackingTypeLabel: string;
};

export type ReportingSummary = {
  totalTasks: number;
  totalExecutions: number;
  completionRate: number;
  totalGroups: number;
  progressByTask: TaskProgressItem[];
};

export function getTrackingTypeLabel(type: TrackingType | string) {
  if (type === 'simple') return 'Tracking Time';
  if (type === 'execution') return 'Exécution';
  if (type === 'valeur_simple') return 'V Simple';
  if (type === 'counter') return 'Comptage';
  if (type === 'chronometer') return 'Chrono';
  if (type === 'chronocompta') return 'Nb Chrono';
  if (type === 'pointage') return 'Check List';
  if (type === 'list_calculated') return 'Calcul List';
  if (type === 'counting_list') return 'Nb list';
  if (type === 'pointage_calculation') return 'Calcul Pointage';
  if (type === 'evolution') return 'Évolution';
  if (type === 'rechute') return 'Rechute';
  if (type === 'combination') return 'Combinaison';
  if (type === 'program') return 'Program';
  return type;
}

export function getTrackingTypeDescription(type: TrackingType) {
  if (type === 'simple') return 'Valeur suivie entre un debut et une fin.';
  if (type === 'execution') return 'Valeur suivie entre un debut et une fin, avec validation Fait / Non fait.';
  if (type === 'valeur_simple') return 'Valeur saisie directement en nombre.';
  if (type === 'counter') return 'Valeur saisie pour chaque execution.';
  if (type === 'chronometer') return 'Valeur totale issue du chronometrage.';
  if (type === 'chronocompta') return 'Valeur obtenue en convertissant une duree par palier.';
  if (type === 'pointage') return 'Valeur issue du nombre de points valides en nombre ou en pourcentage.';
  if (type === 'list_calculated') return 'Somme des valeurs saisies dans une liste calculee.';
  if (type === 'counting_list') return 'Lignes de personnes ou d elements comptes, avec colonnes configurables.';
  if (type === 'pointage_calculation') return 'Somme des valeurs des points coches.';
  if (type === 'rechute') return 'Suivi du temps sans rechute, avec points reguliers.';
  if (type === 'combination') return 'Lecture commune de plusieurs Ling, sans modification des sources.';
  if (type === 'program') return 'Programme composé de séances planifiées et de sous-Ling.';
  return 'Ratio de progression selon l etape atteinte.';
}

export function getReportingFrequencyLabel(type: ReportingFrequencyPreset | string) {
  if (type === 'daily') return 'Quotidienne';
  if (type === 'weekly') return 'Hebdomadaire';
  if (type === 'monthly') return 'Mensuelle';
  if (type === 'custom') return 'Personnalisée';
  return type;
}

export function getPointageModeLabel(mode: PointageMode) {
  return mode === 'percent' ? 'Pourcentage' : 'Nombre';
}

export function getSimpleValueModeLabel(mode: SimpleValueMode) {
  return mode === 'percent' ? 'Pourcentage' : 'Nombre';
}

export function getShareAccessModeLabel(mode: ShareAccessMode) {
  if (mode === 'write') return 'Ecriture';
  return 'Lecture';
}

export function getListTypeLabel(type: ListType | string) {
  return type === 'multiple' ? 'Plusieurs listes distinctes' : 'Liste unique';
}

function usesSimpleValueParameters(type: TrackingType | string) {
  return type === 'simple' || type === 'execution' || type === 'list_calculated';
}

export function createEmptyTaskForm(): TaskFormValues {
  return {
    coverImageUri: '',
    reportExtraFieldsData: '[]',
    title: '',
    description: '',
    startDate: todayKey(),
    startTime: '00:00',
    endDate: todayKey(),
    executionTime: '08:00',
    executionPreciseTimeEnabled: false,
    executionTimes: '',
    targetValue: '1',
    reminders: '',
    subGoals: '',
    reportingFrequency: 'once',
    reportingFrequencyPreset: 'custom',
    reportingNotes: '',
    requireJustificationOnLate: false,
    trackingType: 'execution',
    simpleStartValue: '0',
    counterInitialValue: '0',
    counterStep: '1',
    counterDirection: 'up',
    durationDays: '1',
    chronocomptaMinutes: '12',
    chronocomptaStartHours: '0',
    chronocomptaTargetMode: 'auto',
    pointageMode: 'count',
    pointageTarget: '1',
    pointageItems: '',
    pointageResponseMode: 'check',
    pointageFollowMode: 'single',
    pointageOptions: [{ id: 'non_ok', label: 'Non OK', countsAsDone: false }, { id: 'moyen', label: 'Moyen', countsAsDone: false }, { id: 'ok', label: 'OK', countsAsDone: false }],
    listType: 'single',
    listItems: '',
    listeOrganisation: 'unique',
    listeReference: 'aucune',
    listeReferenceInitiale: '0',
    listeDevise: 'FCFA',
    listeGroupesAutorises: true,
    countingColumnsData: JSON.stringify([{ id: 'nom', label: 'Nom complet', type: 'text', required: true }, { id: 'ville', label: 'Ville', type: 'text', required: true }, { id: 'telephone', label: 'Téléphone', type: 'text' }, { id: 'entreprise', label: 'Entreprise', type: 'text' }, { id: 'source', label: 'Source du contact', type: 'text' }]),
    countingPrimary: 'nom,ville',
    countingSecondary: 'telephone,entreprise,source',
    evolutionSteps: defaultEvolutionSteps.join(', '),
    evolutionStepperName: 'defaut',
    evolutionStepperNames: 'defaut',
    evolutionSteppersData: JSON.stringify({ defaut: [...defaultEvolutionSteps] }),
    simpleValueMode: 'number',
    valueEntryMode: 'realized',
    valueUnit: 'unités',
    valueDirection: 'positive',
    valueMin: '',
    valueMax: '',
    objectiveMode: 'achieve',
    scheduleWindows: [],
    appearance: { mode: 'auto' },
  category: '',
  archived: false,
    status: 'planned',
    groupId: '',
    parentTaskId: '',
    sharedWithEmails: '',
    sharedWithAccessModesData: '[]',
  };
}

function parseCountingColumns(raw: string): CountingColumn[] {
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed
        .filter((item) => item && typeof item.id === 'string' && typeof item.label === 'string')
        .map((item) => ({
          id: String(item.id),
          label: String(item.label),
          type: ['text', 'number', 'boolean', 'select'].includes(item.type) ? item.type : 'text',
          required: Boolean(item.required),
          options: Array.isArray(item.options) ? item.options.map(String) : undefined,
        }));
    }
  } catch {
    // ignore invalid draft
  }
  return [];
}

export function createTaskFromForm(form: TaskFormValues): Task {
  const normalizedFrequency =
    form.reportingFrequencyPreset === 'custom'
      ? form.reportingFrequency.trim() || 'custom'
      : form.reportingFrequencyPreset;
  const normalizedGroupId = form.groupId.trim();
  const normalizedParentTaskId = form.parentTaskId.trim();
  const listItems = splitCsv(form.listItems);
  const countingColumns = parseCountingColumns(form.countingColumnsData);
  const countingPrimary = splitCsv(form.countingPrimary);
  const countingSecondary = splitCsv(form.countingSecondary);
  const evolutionSteps = splitCsv(form.evolutionSteps);
  const evolutionStepperNames = splitCsv(form.evolutionStepperNames);
  const normalizedEvolutionStepperName = form.evolutionStepperName.trim() || 'defaut';
  const parsedEvolutionSteppers = parseEvolutionSteppersData(form.evolutionSteppersData);
  const sharedWithEmails = normalizeEmailList(form.sharedWithEmails);
  const sharedWithAccessModes = parseSharedAccessModesData(form.sharedWithAccessModesData, sharedWithEmails.length);
  const sharedWithWriteEmails = sharedWithEmails.filter((email, index) => sharedWithAccessModes[index] !== 'read');
  const evolutionSteppers = Object.keys(parsedEvolutionSteppers).length
    ? parsedEvolutionSteppers
    : { defaut: [...defaultEvolutionSteps] };
  const activeEvolutionSteps = evolutionSteps.length
    ? evolutionSteps
    : (evolutionSteppers[normalizedEvolutionStepperName]?.length
      ? evolutionSteppers[normalizedEvolutionStepperName]
      : [...defaultEvolutionSteps]);
  evolutionSteppers[normalizedEvolutionStepperName] = activeEvolutionSteps;
  const resolvedEvolutionStepperNames = Array.from(
    new Set([
      ...(evolutionStepperNames.length ? evolutionStepperNames : Object.keys(evolutionSteppers)),
      normalizedEvolutionStepperName,
    ])
  ).filter((item) => item.trim().length > 0);
  const simpleStartValue = Number(form.simpleStartValue) || 0;
  const durationDays = getDateRangeDurationDays(form.startDate, form.endDate);
  const chronocomptaStartHours = Number(form.chronocomptaStartHours) || 0;
  const chronocomptaMinutes = Math.max(1, Number(form.chronocomptaMinutes) || 12);
  const pointageTarget = form.trackingType === 'chronocompta' && form.chronocomptaTargetMode === 'auto'
    ? computeChronocomptaTargetCount(Number(form.targetValue) || 0, chronocomptaStartHours, chronocomptaMinutes)
    : (Number(form.pointageTarget) || 0);

  return {
    id: form.id ?? createId('task'),
    ownerId: '',
    coverImageUri: form.coverImageUri.trim(),
    title: form.title.trim(),
    description: form.description.trim(),
    startDate: form.startDate,
    startTime: form.startTime || '00:00',
    endDate: form.endDate,
    executionTime: form.executionTime.trim() || splitCsv(form.reminders)[0] || '08:00',
    targetValue: Number(form.targetValue) || 0,
    reminders: splitCsv(form.reminders),
    subGoals: splitCsv(form.subGoals),
    reporting: {
      frequency: normalizedFrequency,
      notes: form.reportingNotes.trim(),
      extraFields: parseReportExtraFields(form.reportExtraFieldsData),
      ...(form.dueTime ? { dueTime: form.dueTime } : {}),
    },
    trackingType: form.trackingType,
    valueConfig: {
      simpleStartValue,
      ...(form.trackingType === 'simple' && form.intervalMode ? { intervalMode: form.intervalMode } : {}),
      ...(form.trackingType === 'evolution' && form.evolutionMode ? { evolutionMode: form.evolutionMode } : {}),
      counterInitialValue: Number(form.counterInitialValue) || 0,
      counterStep: Math.max(1, Number(form.counterStep) || 1),
      counterDirection: form.counterDirection,
      durationDays,
      chronocomptaMinutes,
      chronocomptaStartHours,
      chronocomptaTargetMode: form.chronocomptaTargetMode,
      pointageMode: form.pointageMode,
      pointageTarget,
      pointageItems: readPointageItems(form.pointageItems),
      ...(form.pointageRhythmTarget !== undefined ? { pointageRhythmTarget: Math.max(0, Number(form.pointageRhythmTarget) || 0) } : {}),
      ...(form.pointageRhythmPeriod ? { pointageRhythmPeriod: form.pointageRhythmPeriod } : {}),
      pointageResponseMode: form.pointageResponseMode ?? 'check',
      pointageFollowMode: form.pointageFollowMode ?? 'single',
      ...(form.trackingType==='pointage_calculation'?{pointageAllowPartial:form.pointageAllowPartial!==false}:{}),
      pointageOptions: form.pointageOptions?.length ? form.pointageOptions : [{ id: 'non_ok', label: 'Non OK' }, { id: 'moyen', label: 'Moyen' }, { id: 'ok', label: 'OK' }],
      listType: form.listType,
      listItems,
      listeOrganisation: form.listeOrganisation ?? (form.listType === 'multiple' ? 'multiple' : 'unique'),
      listeReference: form.listeReference ?? (Number(form.targetValue) > 0 ? 'objectif' : 'aucune'),
      listeReferenceInitiale: Number(form.listeReferenceInitiale) || Number(form.targetValue) || 0,
      listeReferenceActuelle: Number(form.targetValue) || 0,
      listeDevise: form.listeDevise?.trim() || 'FCFA',
      listeGroupesAutorises: form.listeGroupesAutorises ?? true,
      countingColumns,
      countingPrimary,
      countingSecondary,
      evolutionSteps: activeEvolutionSteps,
      evolutionStepperName: normalizedEvolutionStepperName,
      evolutionStepperNames: resolvedEvolutionStepperNames,
      evolutionSteppers,
      simpleValueMode: usesSimpleValueParameters(form.trackingType) ? 'number' : form.simpleValueMode,
      valueEntryMode: String(form.valueEntryMode) === 'cumulative' ? 'cumulative_difference' : form.valueEntryMode ?? 'realized',
      valueUnit: form.valueUnit.trim() || 'unités',
      valueDirection: form.valueDirection ?? 'positive',
      valueMin: Number(form.valueMin) || 0,
      valueMax: Number(form.valueMax) || 0,
      objectiveMode: form.objectiveMode,
      executionPreciseTimeEnabled: Boolean(form.executionPreciseTimeEnabled),
      executionTimes: splitCsv(form.executionTimes),
      ...(form.entryType ? { entryType: form.entryType } : {}),
    },
    ...(form.timeToleranceMin !== undefined ? { timeToleranceMin: form.timeToleranceMin } : {}),
    ...(form.followLevel ? { followLevel: form.followLevel } : {}),
    scheduleWindows: form.scheduleWindows ?? [],
    appearance: form.appearance ?? { mode: 'auto' },
    ...(form.category?.trim() ? { category: form.category.trim() } : {}),
    archived: Boolean(form.archived),
    requireJustificationOnLate: Boolean(form.requireJustificationOnLate),
    status: form.status,
    engagementState: 'active',
    suspensions: [],
    createdAt: todayKey(),
    sharedWithEmails,
    sharedWithWriteEmails,
    sharedWithAccessModes,
    ...(normalizedGroupId ? { groupId: normalizedGroupId } : {}),
    ...(normalizedParentTaskId ? { parentTaskId: normalizedParentTaskId } : {}),
  };
}

export function splitCsv(value: string) {
  return value.split(',').map((item) => item.trim()).filter(Boolean);
}

export function normalizeEmailList(value: string) {
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return Array.from(
    new Set(
      splitCsv(value)
        .map((item) => item.toLowerCase())
        .filter((item) => emailPattern.test(item))
    )
  );
}

function normalizeShareAccessMode(value: string | undefined): ShareAccessMode {
  if (value === 'write' || value === 'read_write') return 'write';
  return 'read';
}

function parseSharedAccessModesData(value: string, fallbackLength: number): ShareAccessMode[] {
  if (!value.trim()) {
    return Array.from({ length: fallbackLength }, () => 'read' as const);
  }

  try {
    const parsed = JSON.parse(value) as unknown;
    if (!Array.isArray(parsed)) {
      return Array.from({ length: fallbackLength }, () => 'read' as const);
    }

    const normalized = parsed.map((item) => normalizeShareAccessMode(String(item)));
    if (normalized.length < fallbackLength) {
      return [
        ...normalized,
        ...Array.from({ length: fallbackLength - normalized.length }, () => 'read' as const),
      ];
    }

    return normalized.slice(0, fallbackLength);
  } catch {
    return Array.from({ length: fallbackLength }, () => 'read' as const);
  }
}

export function parseNumberCsv(value: string) {
  return splitCsv(value)
    .map((item) => Number(item))
    .filter((item) => Number.isFinite(item));
}

export function parseConfiguredListItems(items: string[]) {
  return items.map((item, index) => {
    const [labelPart, valuePart] = item.split(/[:=]/, 2).map((part) => part.trim());
    const parsedValue = Number(valuePart);

    return {
      id: `${index}-${labelPart || item}`,
      label: labelPart || item,
      value: Number.isFinite(parsedValue) ? parsedValue : 1,
    };
  });
}

export function parseEvolutionStepOptions(steps: string[]) {
  const parsed = steps
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item, index) => {
      const [rawLabel, rawValue] = item.split(/[:=]/, 2).map((part) => part.trim());
      const parsedValue = Number(rawValue);
      const label = rawLabel || `Etape ${index + 1}`;
      return {
        label,
        weight: Number.isFinite(parsedValue) && parsedValue > 0 ? parsedValue : 1,
      };
    });

  if (!parsed.length) return [];

  const totalWeight = parsed.reduce((total, item) => total + item.weight, 0);
  const fallbackWeight = parsed.length;
  const safeTotal = totalWeight > 0 ? totalWeight : fallbackWeight;

  let consumed = 0;
  return parsed.map((item, index): EvolutionStepOption => {
    if (index === parsed.length - 1) {
      const lastValue = Math.max(0, Math.round((100 - consumed) * 100) / 100);
      return { label: item.label, value: lastValue };
    }
    const value = Math.round(((item.weight / safeTotal) * 100) * 100) / 100;
    consumed += value;
    return { label: item.label, value };
  });
}

function parseEvolutionSteppersData(rawValue: string) {
  if (!rawValue.trim()) return {};
  try {
    const parsed = JSON.parse(rawValue) as Record<string, unknown>;
    return Object.entries(parsed).reduce<Record<string, string[]>>((accumulator, [name, rawSteps]) => {
      if (!name.trim()) return accumulator;
      if (!Array.isArray(rawSteps)) return accumulator;
      const normalizedSteps = rawSteps
        .map((item) => String(item).trim())
        .filter(Boolean);
      if (!normalizedSteps.length) return accumulator;
      accumulator[name] = normalizedSteps;
      return accumulator;
    }, {});
  } catch {
    return {};
  }
}

export function parseReportExtraFields(rawValue: string): ReportExtraField[] {
  try {
    const parsed = JSON.parse(rawValue) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item): ReportExtraField | null => {
        const row = item as Record<string, unknown>;
        const title = String(row.title ?? '').trim();
        if (!title) return null;
        return {
          id: String(row.id ?? createId('field')),
          title,
          type: row.type === 'list' ? 'list' : 'text',
          options: Array.isArray(row.options)
            ? row.options.map(String).map((value) => value.trim()).filter(Boolean)
            : splitCsv(String(row.options ?? '')),
          required: Boolean(row.required),
        } satisfies ReportExtraField;
      })
      .filter((item): item is ReportExtraField => item !== null);
  } catch {
    return [];
  }
}

export function normalizeTask(task: Task): Task {
  const valueConfig = task.valueConfig ?? {};
  const rawTrackingType: string = task.trackingType ?? 'simple';
  const trackingType: TrackingType =
    rawTrackingType === 'liste_comptage'
      ? 'counting_list'
      : rawTrackingType === 'simple_value'
        ? 'valeur_simple'
        : rawTrackingType === 'steps'
          ? 'evolution'
          : (rawTrackingType as TrackingType);
  const durationDays = Math.max(1, valueConfig.durationDays ?? getDateRangeDurationDays(task.startDate, task.endDate));
  const derivedSimpleOccurrenceTarget = usesSimpleValueParameters(trackingType)
    ? computeSimpleOccurrenceTarget(task.startDate, task.endDate, task.reporting?.frequency ?? 'once', task.targetValue ?? 0, valueConfig.simpleStartValue ?? 0)
    : task.targetValue ?? 0;
  const derivedChronocomptaTarget = trackingType === 'chronocompta' && (valueConfig.chronocomptaTargetMode ?? 'auto') === 'auto'
    ? computeChronocomptaTargetCount(task.targetValue ?? 0, valueConfig.chronocomptaStartHours ?? 0, valueConfig.chronocomptaMinutes ?? 12)
    : (valueConfig.pointageTarget ?? task.targetValue ?? 0);

  const normalizedEvolutionStepperName = valueConfig.evolutionStepperName?.trim() || 'defaut';
  const normalizedEvolutionSteppers = Object.keys(valueConfig.evolutionSteppers ?? {}).length
    ? Object.entries(valueConfig.evolutionSteppers ?? {}).reduce<Record<string, string[]>>((accumulator, [name, rawSteps]) => {
        const safeName = name.trim();
        const safeSteps = (rawSteps ?? []).map((item) => item.trim()).filter(Boolean);
        if (!safeName || !safeSteps.length) return accumulator;
        accumulator[safeName] = safeSteps;
        return accumulator;
      }, {})
    : { [normalizedEvolutionStepperName]: valueConfig.evolutionSteps?.length ? valueConfig.evolutionSteps : [...defaultEvolutionSteps] };
  if (!normalizedEvolutionSteppers[normalizedEvolutionStepperName]?.length) {
    normalizedEvolutionSteppers[normalizedEvolutionStepperName] = [...defaultEvolutionSteps];
  }
  const normalizedEvolutionStepperNames = Array.from(
    new Set([
      ...(valueConfig.evolutionStepperNames?.length ? valueConfig.evolutionStepperNames : Object.keys(normalizedEvolutionSteppers)),
      normalizedEvolutionStepperName,
    ])
  );
  const sharedWithEmails = (Array.isArray(task.sharedWithEmails) ? task.sharedWithEmails : [])
    .map((item) => String(item).trim().toLowerCase())
    .filter(Boolean);
  const sharedWithWriteEmails = (Array.isArray(task.sharedWithWriteEmails) ? task.sharedWithWriteEmails : [])
    .map((item) => String(item).trim().toLowerCase())
    .filter(Boolean);
  const sharedWithAccessModes = (Array.isArray(task.sharedWithAccessModes) ? task.sharedWithAccessModes : [])
    .map((item) => normalizeShareAccessMode(item))
    .slice(0, sharedWithEmails.length);
  while (sharedWithAccessModes.length < sharedWithEmails.length) {
    const nextIndex = sharedWithAccessModes.length;
    sharedWithAccessModes.push(sharedWithWriteEmails.includes(sharedWithEmails[nextIndex]) ? 'write' : 'read');
  }
  const resolvedSharedWithWriteEmails = sharedWithEmails.filter((_, index) => sharedWithAccessModes[index] !== 'read');

  return {
    ...task,
    ownerId: task.ownerId ?? '',
    pinned: task.pinned ?? false,
    sharedWithEmails,
    sharedWithWriteEmails: resolvedSharedWithWriteEmails,
    sharedWithAccessModes,
    trackingType,
    executionTime: task.executionTime ?? task.reminders?.[0] ?? '08:00',
    subGoals: task.subGoals ?? [],
    reminders: task.reminders ?? [],
    reporting: task.reporting ?? { frequency: 'daily', notes: '' },
    valueConfig: {
      ...valueConfig,
      simpleStartValue: valueConfig.simpleStartValue ?? 0,
      durationDays,
      chronocomptaMinutes: Math.max(1, valueConfig.chronocomptaMinutes ?? 12),
      chronocomptaStartHours: valueConfig.chronocomptaStartHours ?? 0,
      chronocomptaTargetMode: valueConfig.chronocomptaTargetMode ?? 'auto',
      pointageMode: valueConfig.pointageMode ?? 'count',
      pointageTarget: usesSimpleValueParameters(trackingType)
        ? derivedSimpleOccurrenceTarget
        : trackingType === 'chronocompta'
          ? derivedChronocomptaTarget
          : (valueConfig.pointageTarget ?? task.targetValue ?? 0),
      pointageItems: valueConfig.pointageItems ?? [],
      pointageResponseMode: valueConfig.pointageResponseMode ?? 'check',
      pointageFollowMode: valueConfig.pointageFollowMode ?? 'single',
      pointageOptions: valueConfig.pointageOptions ?? [{ id: 'non_ok', label: 'Non OK' }, { id: 'moyen', label: 'Moyen' }, { id: 'ok', label: 'OK' }],
      listType: valueConfig.listType ?? 'single',
      listItems: valueConfig.listItems ?? [],
      evolutionSteps: normalizedEvolutionSteppers[normalizedEvolutionStepperName] ?? [...defaultEvolutionSteps],
      evolutionStepperName: normalizedEvolutionStepperName,
      evolutionStepperNames: normalizedEvolutionStepperNames,
      evolutionSteppers: normalizedEvolutionSteppers,
      simpleValueMode: usesSimpleValueParameters(trackingType) ? 'number' : valueConfig.simpleValueMode ?? 'number',
      valueEntryMode:
        valueConfig.valueEntryMode ??
        ((valueConfig.valeurSimpleEntryMode as string) === 'cumulative'
          ? 'cumulative_difference'
          : (valueConfig.valeurSimpleEntryMode as string) === 'direct'
            ? 'realized'
            : undefined),
      valueUnit: valueConfig.valueUnit ?? valueConfig.valeurSimpleUnit ?? 'unités',
      valueDirection:
        valueConfig.valueDirection ??
        (valueConfig.valeurSimpleQuality === 'negative' ? 'negative' : 'positive'),
      countingColumns: valueConfig.countingColumns?.length
        ? valueConfig.countingColumns
        : (valueConfig.listeComptageColumns ?? []).slice(0, 5).map((column) => ({
            id: column.id,
            label: column.label,
            type: 'text' as const,
            required: column.kind === 'principale',
          })),
      countingPrimary: valueConfig.countingPrimary?.length
        ? valueConfig.countingPrimary
        : (valueConfig.listeComptageColumns ?? []).filter((column) => column.kind === 'principale').slice(0, 2).map((column) => column.id),
      listeOrganisation: valueConfig.listeOrganisation ?? (valueConfig.listType === 'multiple' ? 'multiple' : 'unique'),
      listeReference: valueConfig.listeReference ?? (Number(task.targetValue) > 0 ? 'objectif' : 'aucune'),
      listeReferenceInitiale: valueConfig.listeReferenceInitiale ?? (Number(task.targetValue) > 0 ? Number(task.targetValue) : 0),
      listeReferenceActuelle: valueConfig.listeReferenceActuelle ?? (Number(task.targetValue) || 0),
      listeDevise: valueConfig.listeDevise ?? 'FCFA',
      listeGroupesAutorises: valueConfig.listeGroupesAutorises ?? true,
      countingSecondary: valueConfig.countingSecondary?.length
        ? valueConfig.countingSecondary
        : (valueConfig.listeComptageColumns ?? []).filter((column) => column.kind === 'secondaire').slice(0, 3).map((column) => column.id),
    },
  };
}

export function sortTasksByHierarchy(tasks: Task[]) {
  const normalizedTasks = tasks.map((task) => normalizeTask(task));
  const childrenByParent = new Map<string, Task[]>();
  const roots: Task[] = [];

  const compareTaskOrder = (left: Task, right: Task) => {
    const pinnedDiff = Number(Boolean(right.pinned)) - Number(Boolean(left.pinned));
    if (pinnedDiff !== 0) return pinnedDiff;
    return left.startDate.localeCompare(right.startDate) || left.title.localeCompare(right.title);
  };

  normalizedTasks
    .slice()
    .sort(compareTaskOrder)
    .forEach((task) => {
      if (task.parentTaskId) {
        const siblings = childrenByParent.get(task.parentTaskId) ?? [];
        siblings.push(task);
        childrenByParent.set(task.parentTaskId, siblings);
        return;
      }
      roots.push(task);
    });

  const ordered: Task[] = [];
  const visited = new Set<string>();
  const visit = (task: Task) => {
    if (visited.has(task.id)) return;
    visited.add(task.id);
    ordered.push(task);
    const children = childrenByParent.get(task.id) ?? [];
    children.forEach(visit);
  };

  roots.forEach(visit);

  normalizedTasks.forEach((task) => {
    if (!visited.has(task.id)) {
      ordered.push(task);
    }
  });

  return ordered;
}

export function getExecutionEffectiveValue(execution: Execution) {
  if (execution.trackingType === 'chronocompta') {
    return execution.chronocomptaHits ?? execution.value ?? 0;
  }
  if (execution.trackingType === 'execution') {
    return execution.executionValue ?? execution.value ?? 0;
  }
  if (execution.trackingType === 'simple') {
    return execution.simpleValue ?? execution.value ?? 0;
  }
  if (execution.trackingType === 'valeur_simple') {
    return execution.simpleValue ?? execution.value ?? 0;
  }
  if (execution.trackingType === 'counter') {
    return execution.counterValue ?? execution.value ?? 0;
  }
  return execution.value ?? execution.durationSeconds ?? 0;
}

export function getEvolutionRatio(stepIndex: number, steps: string[]) {
  const parsedSteps = parseEvolutionStepOptions(steps);
  if (!parsedSteps.length) return 0;
  const safeIndex = Math.max(0, Math.min(stepIndex, parsedSteps.length - 1));
  const cumulative = parsedSteps
    .slice(0, safeIndex + 1)
    .reduce((total, item) => total + item.value, 0);
  return Math.min(100, Math.round(cumulative * 100) / 100);
}

export function getValueConfigSummary(task: Task) {
  const normalizedTask = normalizeTask(task);

  if (normalizedTask.trackingType === 'chronocompta') {
    return `Chaque ${normalizedTask.valueConfig.chronocomptaMinutes} min = 1`;
  }
  if (normalizedTask.trackingType === 'pointage') {
    const itemsCount = normalizedTask.valueConfig.pointageItems?.length ?? 0;
    const total = itemsCount > 0
      ? itemsCount
      : (normalizedTask.valueConfig.pointageTarget ?? normalizedTask.targetValue);
    return `${getPointageModeLabel(normalizedTask.valueConfig.pointageMode ?? 'count')} sur ${total}`;
  }
  if (normalizedTask.trackingType === 'list_calculated') {
    return getListTypeLabel(normalizedTask.valueConfig.listType ?? 'single');
  }
  if (normalizedTask.trackingType === 'pointage_calculation') {
    return normalizedTask.valueConfig.listItems?.length
      ? `${normalizedTask.valueConfig.listItems.length} point(s) valorises`
      : 'Valeurs cochees a additionner';
  }
  if (normalizedTask.trackingType === 'evolution') {
    return `${normalizedTask.valueConfig.evolutionSteps?.length ?? defaultEvolutionSteps.length} etape(s)`;
  }
  if (normalizedTask.trackingType === 'simple' || normalizedTask.trackingType === 'execution') {
    return getSimpleValueModeLabel(normalizedTask.valueConfig.simpleValueMode ?? 'number');
  }
  if (normalizedTask.trackingType === 'valeur_simple') {
    return `Cible ${normalizedTask.targetValue}`;
  }
  return `Cible ${normalizedTask.targetValue}`;
}

export function isTaskActiveOnDate(task: Task, date: string) {
  if (task.toolOnly || task.consultationOnly) return false;
  if (task.engagementState === 'ended') return false;
  if (task.engagementState === 'suspended') return false;
  if (Object.values(task.calendarMoves??{}).some((move)=>move.date===date)) return true;
  if (task.quickOriginId) return !!task.startDate && task.startDate <= date && (!task.endDate || task.endDate >= date);
  return task.startDate <= date && task.endDate >= date;
}

export function getTaskWindowFraction(task: Task, at = new Date()) {
  const windows = task.scheduleWindows ?? [];
  if (!windows.length) return null;
  const minutes = at.getHours() * 60 + at.getMinutes();
  const weekday = at.getDay();
  let elapsedTotal = 0;
  let durationTotal = 0;
  windows.forEach((window) => {
    if (window.days?.length && !window.days.includes(weekday)) return;
    const [sh, sm] = (window.startTime || "00:00").split(":").map(Number);
    const [eh, em] = (window.endTime || "00:00").split(":").map(Number);
    const start = (sh || 0) * 60 + (sm || 0);
    let end = (eh || 0) * 60 + (em || 0);
    if (end <= start) end += 24 * 60;
    const duration = Math.max(1, end - start);
    const now = minutes < start ? minutes + 24 * 60 : minutes;
    const elapsed = Math.max(0, Math.min(duration, now - start));
    elapsedTotal += elapsed;
    durationTotal += duration;
  });
  if (durationTotal <= 0) return 0;
  return Math.min(1, elapsedTotal / durationTotal);
}

export function countPlannedOccurrences(startDate: string, endDate: string, frequency: string) {
  if (isRuleFrequency(frequency)) return Math.max(1, countRuleOccurrences(ruleSpec(frequency), startDate, endDate));
  const start = dateKeyToDate(startDate);
  const end = dateKeyToDate(endDate);
  const diffDays = getDateRangeDurationDays(startDate, endDate);

  if (frequency === 'once') return 1;
  if (frequency === 'daily' || frequency.startsWith('duration:')) return diffDays;
  if (frequency === 'weekly') return Math.max(1, Math.ceil(diffDays / 7));
  if (frequency === 'monthly') {
    return Math.max(1, ((end.getFullYear() - start.getFullYear()) * 12) + (end.getMonth() - start.getMonth()) + 1);
  }
  if (frequency === 'yearly') {
    return Math.max(1, end.getFullYear() - start.getFullYear() + 1);
  }
  if (frequency === 'weekdays') {
    return countMatchingWeekdays(start, end, new Set([1, 2, 3, 4, 5]));
  }
  if (frequency.startsWith('weekdays:')) {
    const weekdayMap: Record<string, number> = { dim: 0, lun: 1, mar: 2, mer: 3, jeu: 4, ven: 5, sam: 6 };
    const selected = new Set(
      frequency
        .slice('weekdays:'.length)
        .split(',')
        .map((item) => item.trim())
        .map((item) => weekdayMap[item])
        .filter((item) => item !== undefined)
    );
    return countMatchingWeekdays(start, end, selected.size ? selected : new Set([1, 2, 3, 4, 5]));
  }

  return diffDays;
}

export function getDateRangeDurationDays(startDate: string, endDate: string) {
  const start = dateKeyToDate(startDate);
  const end = dateKeyToDate(endDate);
  const dayMs = 24 * 60 * 60 * 1000;
  return Math.max(1, Math.floor((end.getTime() - start.getTime()) / dayMs) + 1);
}

function countMatchingWeekdays(start: Date, end: Date, weekdays: Set<number>) {
  let count = 0;
  const cursor = new Date(start);

  while (cursor <= end) {
    if (weekdays.has(cursor.getDay())) {
      count += 1;
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  return Math.max(1, count);
}

function formatAutoValue(value: number) {
  if (!Number.isFinite(value)) return '0';
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/\.?0+$/, '');
}

export function syncSimpleValues(params: {
  startDate: string;
  endDate: string;
  frequency: string;
  simpleStartValue: string;
  targetValue: string;
  pointageTarget: string;
  driver: 'target' | 'occurrence';
}) {
  const occurrences = countSimpleTargetOccurrences(params.startDate, params.endDate);
  const simpleStartValue = Number(params.simpleStartValue);
  const target = Number(params.targetValue);
  const occurrence = Number(params.pointageTarget);
  const safeStartValue = Number.isFinite(simpleStartValue) ? simpleStartValue : 0;

  if (params.driver === 'target') {
    const safeTarget = Number.isFinite(target) ? target : 0;
    const remainingTarget = Math.max(0, safeTarget - safeStartValue);
    return {
      targetValue: formatAutoValue(safeTarget),
      pointageTarget: formatAutoValue(occurrences > 0 ? remainingTarget / occurrences : 0),
    };
  }

  const safeOccurrence = Number.isFinite(occurrence) ? occurrence : 0;
  const computedTarget = safeStartValue + (safeOccurrence * occurrences);
  return {
    targetValue: formatAutoValue(computedTarget),
    pointageTarget: formatAutoValue(safeOccurrence),
  };
}

function computeSimpleOccurrenceTarget(
  startDate: string,
  endDate: string,
  frequency: string,
  targetValue: number,
  simpleStartValue: number
) {
  const safeTarget = Number.isFinite(targetValue) ? targetValue : 0;
  const safeStart = Number.isFinite(simpleStartValue) ? simpleStartValue : 0;
  const remainingTarget = Math.max(0, safeTarget - safeStart);
  const occurrences = countSimpleTargetOccurrences(startDate, endDate);
  return occurrences > 0 ? remainingTarget / occurrences : 0;
}

export function countSimpleTargetOccurrences(startDate: string, endDate: string) {
  const start = dateKeyToDate(startDate);
  const end = dateKeyToDate(endDate);
  const dayMs = 24 * 60 * 60 * 1000;
  return Math.max(1, Math.floor((end.getTime() - start.getTime()) / dayMs) + 1);
}

export function computeChronocomptaTargetCount(
  targetHours: number,
  startHours: number,
  fractionMinutes: number,
) {
  const safeTarget = Number.isFinite(targetHours) ? targetHours : 0;
  const safeStart = Number.isFinite(startHours) ? startHours : 0;
  const safeFractionMinutes = Math.max(1, Number.isFinite(fractionMinutes) ? fractionMinutes : 12);
  const remainingMinutes = Math.max(
    0,
    Math.round((safeTarget - safeStart) * 60),
  );
  return remainingMinutes > 0
    ? Math.ceil(remainingMinutes / safeFractionMinutes)
    : 0;
}

/** Objectif d'un jour : le total réparti sur la durée de la Ling (durée d'une journée = objectif par jour). */
export function getRhythmDailyTarget(task: Task) {
  const durationDays = Math.max(
    1,
    task.valueConfig.durationDays ??
      getDateRangeDurationDays(task.startDate, task.endDate),
  );

  if (task.trackingType === 'chronocompta') {
    const totalTarget =
      task.valueConfig.pointageTarget ??
      computeChronocomptaTargetCount(
        task.targetValue ?? 0,
        task.valueConfig.chronocomptaStartHours ?? 0,
        task.valueConfig.chronocomptaMinutes ?? 12,
      );
    return totalTarget / durationDays;
  }

  const baseline =
    task.trackingType === 'simple' || task.trackingType === 'execution'
      ? Math.max(0, task.valueConfig.simpleStartValue ?? 0)
      : 0;
  const totalTarget = Math.max(0, (task.targetValue ?? 0) - baseline);
  return totalTarget / durationDays;
}

export function getElapsedHoursSinceStart(
  startDate: string,
  referenceDate = new Date(),
  endDate?: string,
) {
  const start = dateKeyToDate(startDate);
  const startMs = start.getTime();
  const referenceMs = Math.max(referenceDate.getTime(), startMs);
  const endMs = endDate
    ? (() => {
        const end = dateKeyToDate(endDate);
        end.setHours(23, 59, 59, 999);
        return end.getTime();
      })()
    : referenceMs;

  return Math.max(0, Math.min(referenceMs, endMs) - startMs) / (60 * 60 * 1000);
}

export function computeLinearRhythmTarget(
  dailyTarget: number,
  hoursElapsed: number,
) {
  const safeDailyTarget = Number.isFinite(dailyTarget)
    ? Math.max(0, dailyTarget)
    : 0;
  const safeHoursElapsed = Number.isFinite(hoursElapsed)
    ? Math.max(0, hoursElapsed)
    : 0;
  return (safeDailyTarget * safeHoursElapsed) / 24;
}

export function getElapsedRhythmTarget(
  task: Task,
  referenceDate = new Date(),
) {
  const dailyTarget = getRhythmDailyTarget(task);
  if (task.scheduleRules?.length) {
    return resolvedElapsedTarget(task.scheduleRules, task.startDate, task.endDate, dailyTarget, referenceDate);
  }
  const hoursElapsed = getElapsedHoursSinceStart(
    task.startDate,
    referenceDate,
    task.endDate,
  );

  return computeLinearRhythmTarget(dailyTarget, hoursElapsed);
}
