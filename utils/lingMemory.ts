import { readPref, writePref } from '@/utils/syncPrefs';

/**
 * La mémoire de Ling : ce que l'application retient de vos choix.
 *
 * Un réglage se souvient d'abord pour toutes vos Ling. Une Ling peut garder le
 * sien : on écrit alors une dérogation sous son identifiant, et elle prime.
 * Même principe pour tous les types, pas seulement Calcul list.
 */

export type LingMemory = {
  /** Groupage d'une occurrence : plusieurs sous-listes, chacune comptée en plus ou en moins. */
  groupage: 'off' | 'on';
  /** Les sous-listes de la Ling (JSON : [{id, name, sign}]). */
  groupes: string;
  /** Ce que retient l'occurrence groupée : le solde ou le total. */
  seanceRetient: 'solde' | 'total';
  /** Où se place le champ de saisie dans la fenêtre d'exécution. */
  entryPosition: 'top' | 'bottom';
  /** Écriture des valeurs sur les lignes : 18.500 (complet) ou 18,5K / 2M (abrégé). */
  amountStyle: 'auto' | 'full' | 'compact';
  /** Ce que montre la zone de synthèse : le total, le solde restant, ou les deux. */
  zoneShows: 'total' | 'solde' | 'both';
  /** Le papier des rapports en PDF. */
  paper: 'clair' | 'marine' | 'sobre' | 'mien';
  /** Le logo que vous avez ajouté pour le papier « Votre logo ». */
  paperLogoUri: string;
  /** Le nom affiché sur le papier (votre enseigne). */
  paperName: string;
  /** Ce que produit le partage : le PDF, l'image, ou les deux. */
  shareFormat: 'pdf' | 'image' | 'both';
  /** Les lignes montrées dans le rapport : celles ajoutées pendant l'exécution, ou toutes. */
  reportLines: 'added' | 'all';
  /** Durée de validité d'un devis, en jours. */
  quoteValidityDays: number;
  /** Taux de TVA d'un devis, en pour-cent. 0 : aucune. */
  quoteVatPercent: number;
  /** Dernier destinataire d'un devis ou d'un rapport. */
  lastRecipientName: string;
  lastRecipientContact: string;
  /** Comment se nomment les occurrences d'une liste multiple. */
  occurrenceNaming: 'session' | 'date' | 'free';
};

const DEFAULTS: LingMemory = {
  groupage: 'off',
  groupes: '[]',
  seanceRetient: 'solde',
  entryPosition: 'top',
  zoneShows: 'total',
  amountStyle: 'auto',
  paper: 'clair',
  paperLogoUri: '',
  paperName: '',
  shareFormat: 'both',
  reportLines: 'added',
  quoteValidityDays: 15,
  quoteVatPercent: 0,
  lastRecipientName: '',
  lastRecipientContact: '',
  occurrenceNaming: 'session',
};

const GLOBAL_KEY = 'ling.memory.v1';
const taskKey = (taskId: string) => `ling.memory.task.${taskId}.v1`;

type Partial2 = Partial<LingMemory>;

function read(key: string): Partial2 {
  try {
    const raw = readPref(key);
    return raw ? (JSON.parse(raw) as Partial2) : {};
  } catch {
    return {};
  }
}

function write(key: string, value: Partial2) {
  try {
    writePref(key, JSON.stringify(value));
  } catch { /* stockage indisponible */ }
}

/** La valeur retenue : la dérogation de la Ling, sinon le réglage général, sinon le défaut. */
export function remembered<K extends keyof LingMemory>(key: K, taskId?: string): LingMemory[K] {
  if (taskId) {
    const own = read(taskKey(taskId));
    if (own[key] !== undefined) return own[key] as LingMemory[K];
  }
  const all = read(GLOBAL_KEY);
  return (all[key] !== undefined ? all[key] : DEFAULTS[key]) as LingMemory[K];
}

/** Retenir un choix. Sans `taskId`, il vaut pour toutes vos Ling. */
export function remember<K extends keyof LingMemory>(key: K, value: LingMemory[K], taskId?: string) {
  const target = taskId ? taskKey(taskId) : GLOBAL_KEY;
  write(target, { ...read(target), [key]: value });
}

/** Cette Ling suit-elle ses propres réglages ? */
export function hasOwnMemory(taskId: string): boolean {
  return Object.keys(read(taskKey(taskId))).length > 0;
}

/** Rendre une Ling au réglage général. */
export function forgetOwnMemory(taskId: string) {
  write(taskKey(taskId), {});
}

/** Tous les réglages retenus, dérogations comprises. */
export function rememberedAll(taskId?: string): LingMemory {
  const out = { ...DEFAULTS, ...read(GLOBAL_KEY) };
  if (taskId) Object.assign(out, read(taskKey(taskId)));
  return out as LingMemory;
}
