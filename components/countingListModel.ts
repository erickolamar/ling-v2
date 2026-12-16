import type { CountingRow } from '@/utils/countingEntry';
import { dateKeyToDate, todayKey } from '@/utils/date';
import type { CountingColumn, Execution, Task, TaskValueConfig } from '@/utils/types';

/**
 * Modèle local des écrans « Liste comptage » (CountingListScreen et
 * CountingListSettingsScreen). Aucun fichier partagé n'est modifié : ce module
 * rassemble les règles de lecture / cumul / calcul utilisées par les deux
 * écrans, dans l'esprit des formules déjà en place dans TaskDetailParamScreen
 * (CountingListDashboard).
 */

export const MAX_PRIMARY_COLUMNS = 2;
export const MAX_SECONDARY_COLUMNS = 3;
export const MAX_COUNTING_COLUMNS = MAX_PRIMARY_COLUMNS + MAX_SECONDARY_COLUMNS;

/** Colonnes de repli, identiques à celles d'une nouvelle Ling Liste comptage. */
export const DEFAULT_COUNTING_COLUMNS: CountingColumn[] = [
  { id: 'nom', label: 'Nom complet', type: 'text', required: true },
  { id: 'ville', label: 'Ville', type: 'text', required: true },
  { id: 'telephone', label: 'Téléphone', type: 'text' },
  { id: 'entreprise', label: 'Entreprise', type: 'text' },
  { id: 'source', label: 'Source du contact', type: 'text' },
];

const COLUMN_TYPES: CountingColumn['type'][] = ['text', 'number', 'boolean', 'select'];

function unique(values: string[]) {
  return Array.from(new Set(values));
}

function isCountingColumnType(value: unknown): value is CountingColumn['type'] {
  return typeof value === 'string' && (COLUMN_TYPES as string[]).includes(value);
}

/** Vrai pour le type courant et son ancien libellé (données historiques). */
export function isCountingListType(value: unknown) {
  const type = String(value ?? '');
  return type === 'counting_list' || type === 'liste_comptage';
}

/** Normalise une colonne éventuellement incomplète venue de Firestore. */
export function normalizeCountingColumn(raw: unknown, index: number): CountingColumn | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;
  const rawId = typeof item.id === 'string' ? item.id.trim() : '';
  const rawLabel = typeof item.label === 'string' ? item.label.trim() : '';
  const type = isCountingColumnType(item.type) ? item.type : 'text';
  return {
    id: rawId || `col-${index + 1}`,
    label: rawLabel || `Colonne ${index + 1}`,
    type,
    required: typeof item.required === 'boolean' ? item.required : undefined,
    ...(type === 'select'
      ? {
          options: Array.isArray(item.options)
            ? item.options.map(String).map((option) => option.trim()).filter(Boolean)
            : undefined,
        }
      : {}),
  };
}

export type CountingColumnsLayout = {
  /** Colonnes principales (2 max), dans l'ordre de saisie. */
  primary: CountingColumn[];
  /** Colonnes secondaires (3 max), dans l'ordre de saisie. */
  secondary: CountingColumn[];
  /** Colonnes hors quotas (données historiques) : conservées, affichées en fin de liste. */
  extras: CountingColumn[];
  /** Ordre complet de saisie / d'affichage : principales, secondaires, extras. */
  ordered: CountingColumn[];
};

/**
 * Répartit `countingColumns` selon `countingPrimary` / `countingSecondary`.
 * Les listes vides ou incohérentes retombent sur les valeurs par défaut
 * (2 premières colonnes principales, les suivantes secondaires).
 */
export function resolveCountingLayout(config: TaskValueConfig | undefined): CountingColumnsLayout {
  const raw = (Array.isArray(config?.countingColumns) ? config.countingColumns : [])
    .map((column, index) => normalizeCountingColumn(column, index))
    .filter((column): column is CountingColumn => Boolean(column));
  const seen = new Set<string>();
  const deduped = raw.filter((column) => {
    if (seen.has(column.id)) return false;
    seen.add(column.id);
    return true;
  });
  const columns = deduped.length
    ? deduped
    : DEFAULT_COUNTING_COLUMNS.map((column) => ({ ...column }));
  const availableIds = columns.map((column) => column.id);

  const configuredPrimary = unique(
    (config?.countingPrimary ?? []).map(String).filter((id) => availableIds.includes(id)),
  ).slice(0, MAX_PRIMARY_COLUMNS);
  const configuredSecondary = unique(
    (config?.countingSecondary ?? [])
      .map(String)
      .filter((id) => availableIds.includes(id) && !configuredPrimary.includes(id)),
  ).slice(0, MAX_SECONDARY_COLUMNS);

  const primaryIds = configuredPrimary.length
    ? configuredPrimary
    : availableIds
        .filter((id) => !configuredSecondary.includes(id))
        .slice(0, MAX_PRIMARY_COLUMNS);
  const secondaryIds = configuredSecondary.length
    ? configuredSecondary
    : availableIds
        .filter((id) => !primaryIds.includes(id))
        .slice(0, MAX_SECONDARY_COLUMNS);

  const byId = new Map(columns.map((column) => [column.id, column] as const));
  const resolve = (id: string, isPrimary: boolean): CountingColumn | null => {
    const column = byId.get(id);
    if (!column) return null;
    return {
      ...column,
      required: typeof column.required === 'boolean' ? column.required : isPrimary,
      ...(column.type === 'select'
        ? { options: column.options?.length ? [...column.options] : undefined }
        : {}),
    };
  };

  const primary = primaryIds
    .map((id) => resolve(id, true))
    .filter((column): column is CountingColumn => Boolean(column));
  const secondary = secondaryIds
    .map((id) => resolve(id, false))
    .filter((column): column is CountingColumn => Boolean(column));
  const extras = columns
    .filter((column) => !primaryIds.includes(column.id) && !secondaryIds.includes(column.id))
    .map((column) => ({ ...column, required: Boolean(column.required) }));

  return { primary, secondary, extras, ordered: [...primary, ...secondary, ...extras] };
}

/** État initial du formulaire de paramétrage (étape 1/3). */
export function buildInitialSettings(task: Task): {
  columns: CountingColumn[];
  primaryIds: string[];
  secondaryIds: string[];
} {
  const layout = resolveCountingLayout(task.valueConfig);
  return {
    columns: layout.ordered.map((column) => ({
      ...column,
      required: Boolean(column.required),
      ...(column.type === 'select'
        ? { options: column.options?.length ? [...column.options] : undefined }
        : {}),
    })),
    primaryIds: layout.primary.map((column) => column.id),
    secondaryIds: layout.secondary.map((column) => column.id),
  };
}

export function createCountingColumnId(existingIds: Iterable<string>) {
  const used = new Set(existingIds);
  let id = '';
  do {
    id = `col-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  } while (used.has(id));
  return id;
}

/* -------------------------------------------------------------------------- */
/* Lecture des exécutions : cumul des lignes, ajouts du jour, compatibilité    */
/* -------------------------------------------------------------------------- */

export type CountingListEntry = {
  row: CountingRow;
  executionId: string;
  date: string;
  /** Position de la ligne dans les `countedRows` de son exécution (pour la modifier). */
  rowIndex: number;
};

export type CountingListSummary = {
  /** Toutes les lignes de la liste (cumul des exécutions), la plus récente en premier. */
  entries: CountingListEntry[];
  /** Lignes ajoutées aujourd'hui, la plus récente en premier. */
  todayEntries: CountingListEntry[];
  /** Total réalisé = cumul des lignes de la liste. */
  total: number;
  /** Nbre ajoutées aujourd'hui. */
  todayCount: number;
  /** Valeurs historiques sans détail de lignes (compatibilité countedRows absent). */
  legacyTotal: number;
  legacyToday: number;
};

/** Même ordre que le service : createdAt décroissant, date en repli. */
export function sortExecutionsNewestFirst(executions: Execution[]) {
  return executions.slice().sort((left, right) => {
    const leftKey = left.createdAt ?? `${left.date}T00:00:00.000Z`;
    const rightKey = right.createdAt ?? `${right.date}T00:00:00.000Z`;
    return rightKey.localeCompare(leftKey);
  });
}

export function countedRowsOf(execution: Execution): CountingRow[] {
  return Array.isArray(execution.countedRows) ? execution.countedRows : [];
}

/**
 * Agrège les `countedRows` de toutes les exécutions de la Ling.
 * - Les lignes sont stockées dans l'ordre de saisie : on les inverse pour que
 *   la dernière ligne ajoutée apparaisse en haut de « Ma liste ».
 * - Une exécution sans `countedRows` mais avec une valeur > 0 (données
 *   antérieures) reste comptée dans les totaux via son `value` : la compatibilité
 *   est conservée sans inventer de lignes détaillées.
 */
export function summarizeCountingList(
  executions: Execution[],
  today: string = todayKey(),
): CountingListSummary {
  const sorted = sortExecutionsNewestFirst(executions);
  const entries: CountingListEntry[] = [];
  const todayEntries: CountingListEntry[] = [];
  let total = 0;
  let todayCount = 0;
  let legacyTotal = 0;
  let legacyToday = 0;

  for (const execution of sorted) {
    const rows = countedRowsOf(execution);
    const isToday = execution.date === today;
    if (rows.length === 0) {
      const legacy = Math.max(0, Number(execution.value) || 0);
      if (legacy > 0) {
        total += legacy;
        legacyTotal += legacy;
        if (isToday) {
          todayCount += legacy;
          legacyToday += legacy;
        }
      }
      continue;
    }

    total += rows.length;
    if (isToday) todayCount += rows.length;
    for (let index = rows.length - 1; index >= 0; index -= 1) {
      const entry: CountingListEntry = {
        row: rows[index],
        executionId: execution.id,
        date: execution.date,
        rowIndex: index,
      };
      entries.push(entry);
      if (isToday) todayEntries.push(entry);
    }
  }

  return { entries, todayEntries, total, todayCount, legacyTotal, legacyToday };
}

/**
 * Exécution du jour dans laquelle les nouvelles lignes sont ajoutées.
 * On n'écrase jamais une exécution historique sans `countedRows` mais avec une
 * valeur > 0 : une nouvelle exécution du jour est alors créée.
 */
export function isAppendableTodayExecution(
  execution: Execution,
  today: string = todayKey(),
) {
  if (execution.date !== today) return false;
  if (execution.trackingType && !isCountingListType(execution.trackingType)) return false;
  const rows = countedRowsOf(execution);
  if (rows.length > 0) return true;
  return !(Number(execution.value) > 0);
}

export function findAppendableTodayExecution(
  executions: Execution[],
  today: string = todayKey(),
) {
  return sortExecutionsNewestFirst(executions).find((execution) =>
    isAppendableTodayExecution(execution, today),
  );
}

export function findLatestTodayExecution(
  executions: Execution[],
  today: string = todayKey(),
) {
  const todayExecutions = sortExecutionsNewestFirst(executions).filter(
    (execution) => execution.date === today,
  );
  return (
    todayExecutions.find(
      (execution) => !execution.trackingType || isCountingListType(execution.trackingType),
    ) ?? todayExecutions[0]
  );
}

/* -------------------------------------------------------------------------- */
/* Formules de la maquette                                                     */
/* -------------------------------------------------------------------------- */

/**
 * Cible à ce jour / Rythme : formule `expected` de CountingListDashboard.
 * On reprend exactement le calcul existant pour rester cohérent avec la vue
 * détaillée (TaskDetailParamScreen).
 */
export function expectedCountingTarget(
  task: Pick<Task, 'targetValue' | 'startDate' | 'endDate'>,
  now: number = Date.now(),
) {
  const target = Math.max(0, Number(task.targetValue) || 0);
  const start = dateKeyToDate(task.startDate);
  const end = dateKeyToDate(task.endDate);
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) return 0;
  const totalDays = Math.max(
    1,
    Math.ceil((end.getTime() - start.getTime()) / 86400000),
  );
  const elapsedDays = Math.max(0, Math.ceil((now - start.getTime()) / 86400000));
  return Math.round(target * Math.min(1, elapsedDays / totalDays));
}

/** % Réalisation = total réalisé ÷ objectif. */
export function countingPercent(total: number, target: number) {
  if (!(target > 0)) return 0;
  return Math.round((Math.max(0, total) / target) * 100);
}

/** Écart = total réalisé − rythme (cible à ce jour). */
export function countingGap(total: number, rhythm: number) {
  return Math.round(total - rhythm);
}

export function signedNumber(value: number) {
  const safe = Number.isFinite(value) ? value : 0;
  return `${safe > 0 ? '+' : ''}${safe}`;
}

/* -------------------------------------------------------------------------- */
/* Présentation                                                                */
/* -------------------------------------------------------------------------- */

export function formatLongDate(dateKey: string) {
  const date = dateKeyToDate(dateKey);
  if (!Number.isFinite(date.getTime())) return dateKey;
  return date.toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

/** Ajoute une transparence à une couleur hexadécimale de la palette. */
export function withAlpha(color: string, alpha: number) {
  const value = String(color ?? '').trim();
  const match = /^#([0-9a-f]{6})$/i.exec(value);
  if (match) {
    const int = parseInt(match[1], 16);
    const red = (int >> 16) & 255;
    const green = (int >> 8) & 255;
    const blue = int & 255;
    return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
  }
  const short = /^#([0-9a-f]{3})$/i.exec(value);
  if (short) {
    const [red, green, blue] = short[1].split('').map((part) => parseInt(part + part, 16));
    return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
  }
  return value || `rgba(0, 0, 0, ${alpha})`;
}

export function initialsFromValue(value: unknown) {
  const words = String(value ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return '?';
  const first = words[0]?.charAt(0) ?? '';
  const second = words[1]?.charAt(0) ?? '';
  return `${first}${second}`.toUpperCase() || '?';
}

export type CountingRowSummary = {
  initials: string;
  title: string;
  meta: string;
  right: string;
};

function displayCellValue(value: unknown) {
  if (typeof value === 'boolean') return value ? 'Oui' : 'Non';
  return String(value ?? '').trim();
}

/**
 * Résumé d'une ligne pour « Ma liste » : nom = 1re colonne, ville = 2e colonne,
 * secondaires = le reste. Reproduit la lecture de la maquette.
 */
export function summarizeCountingRow(
  row: CountingRow,
  ordered: CountingColumn[],
): CountingRowSummary {
  const nameColumn = ordered[0];
  const rightColumn = ordered[1];
  const metaColumns = ordered.slice(2);
  const rawName = nameColumn ? displayCellValue(row[nameColumn.id]) : '';
  const right = rightColumn ? displayCellValue(row[rightColumn.id]) : '';
  const meta = metaColumns
    .map((column) => displayCellValue(row[column.id]))
    .filter(Boolean)
    .join(' : ');
  return {
    initials: initialsFromValue(rawName),
    title: rawName || 'Ligne',
    meta,
    right,
  };
}

/** Valeur d'exemple cohérente avec le libellé de la colonne (aperçu, guide). */
export function sampleColumnValue(column: CountingColumn) {
  const key = `${column.id} ${column.label}`.toLowerCase();
  if (/t[ée]l[ée]?phone|phone|portable|whatsapp/.test(key)) return '699 11 22 33';
  if (/e-?mail|courriel/.test(key)) return 'jean.dupont@exemple.com';
  if (/entreprise|soci[ée]t[ée]|sarl|company/.test(key)) return 'Bâtir SARL';
  if (/ville|city|commune/.test(key)) return 'Douala';
  if (/quartier/.test(key)) return 'Makepe';
  if (/nom|prospect|contact|client/.test(key)) return 'Jean Dupont';
  if (/source|origine/.test(key)) return 'Salon professionnel 2026';
  if (/int[ée]r[êe]t/.test(key)) return 'Élevé';
  if (column.type === 'number') return '1';
  if (column.type === 'boolean') return 'Oui';
  if (column.type === 'select') return column.options?.[0] ?? 'Choix 1';
  return 'Exemple';
}

export function sampleCountingRow(ordered: CountingColumn[]): CountingRow {
  const row: CountingRow = {};
  for (const column of ordered) {
    row[column.id] = sampleColumnValue(column);
  }
  return row;
}
