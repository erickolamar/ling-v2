import { formatDuration } from '@/utils/combinationModel';

export type HistoryColumn = { id: string; title: string; unit?: string; isTime: boolean };
export type HistoryExec = { taskId: string; date: string; createdAt?: string; value: number; durationSeconds?: number; status?: string };
export type HistoryRow = { key: string; date: string; time: string; cells: Record<string, number | null> };
export type HistoryGroup = { key: string; label: string; rows: HistoryRow[]; totals: Record<string, number | null> };

const MONTHS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];

export function periodKey(date: string, by: 'month' | 'year' | 'day') {
  return by === 'year' ? date.slice(0, 4) : by === 'month' ? date.slice(0, 7) : date;
}
export function periodLabel(key: string) {
  if (key.length === 4) return key;
  if (key.length === 7) return `${MONTHS[Number(key.slice(5)) - 1] ?? key} ${key.slice(0, 4)}`;
  return key.split('-').reverse().join('/');
}

/**
 * Historique d'une combinaison : une ligne par séance (même jour + même heure arrondie à la demi-heure),
 * une colonne par Ling, `null` = absence (tiret). Jamais de total horizontal ; totaux par colonne seulement.
 * La valeur d'une colonne chrono est sa durée en secondes.
 */
export const LEGACY_ID = '__legacy';

/** Colonne « Non détaillé » : valeurs de la Ling d'origine saisies avant sa transformation en combinaison. */
export function withLegacy(columns: HistoryColumn[], execs: HistoryExec[], legacy?: { taskId: string; before: string }) {
  if (!legacy) return { columns, execs };
  const origin = columns.find((c) => c.id === legacy.taskId);
  if (!origin) return { columns, execs };
  const isOld = (e: HistoryExec) => e.taskId === legacy.taskId && (e.createdAt ? e.createdAt < legacy.before : e.date < legacy.before.slice(0, 10));
  if (!execs.some(isOld)) return { columns, execs };
  return {
    columns: [{ id: LEGACY_ID, title: 'Non détaillé', unit: origin.unit, isTime: origin.isTime }, ...columns],
    execs: execs.map((e) => (isOld(e) ? { ...e, taskId: LEGACY_ID } : e)),
  };
}

export function buildHistory(columns: HistoryColumn[], execs: HistoryExec[], by: 'month' | 'year' | 'day' = 'month'): HistoryGroup[] {
  const ids = new Set(columns.map((c) => c.id));
  const isTime = new Map(columns.map((c) => [c.id, c.isTime]));
  const rows = new Map<string, HistoryRow>();
  for (const e of execs) {
    if (!ids.has(e.taskId) || (e.status && e.status !== 'done')) continue;
    const t = e.createdAt ? new Date(e.createdAt) : null;
    const hh = t && !Number.isNaN(t.getTime()) ? t.getHours() : -1;
    const half = t && hh >= 0 ? (t.getMinutes() >= 30 ? '30' : '00') : '';
    const time = hh >= 0 ? `${String(hh).padStart(2, '0')}h${half === '30' ? '30' : ''}` : '';
    const key = `${e.date}|${time}`;
    const row = rows.get(key) ?? { key, date: e.date, time, cells: Object.fromEntries(columns.map((c) => [c.id, null])) };
    const v = isTime.get(e.taskId) ? (e.durationSeconds ?? e.value) : e.value;
    row.cells[e.taskId] = (row.cells[e.taskId] ?? 0) + v;
    rows.set(key, row);
  }
  const sorted = Array.from(rows.values()).sort((a, b) => (a.key < b.key ? 1 : -1));
  const groups = new Map<string, HistoryGroup>();
  for (const r of sorted) {
    const k = periodKey(r.date, by);
    const g = groups.get(k) ?? { key: k, label: periodLabel(k), rows: [], totals: Object.fromEntries(columns.map((c) => [c.id, null])) };
    g.rows.push(r);
    for (const c of columns) {
      const v = r.cells[c.id];
      if (v != null) g.totals[c.id] = (g.totals[c.id] ?? 0) + v;
    }
    groups.set(k, g);
  }
  return Array.from(groups.values());
}

export function formatCell(col: HistoryColumn, v: number | null) {
  if (v == null) return '—';
  return col.isTime ? formatDuration(v) : String(Math.round(v * 10) / 10).replace('.', ',');
}
