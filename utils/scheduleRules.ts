/**
 * Règles de suivi : fréquence principale + exceptions + exclusions + priorités.
 * (Spécification « Gestion des fréquences, exceptions, exclusions et priorités ».)
 *
 * Module pur (aucune dépendance) : utilisé par le rythme, les rapports et l'écran Paramétrage.
 *
 * - Exclusion : neutralise une période (valeur attendue 0, temps utile retiré).
 * - Exception : remplace temporairement la valeur attendue par jour.
 * - Exception d'exception : une exception plus récente (donc prioritaire) sur une période incluse.
 * - Priorité : l'ordre du tableau. Index 0 = priorité maximale. Une nouvelle règle est placée en tête.
 * - Une exclusion l'emporte sur les exceptions, sauf si une exception la réactive explicitement.
 * - Les anciennes règles sont conservées et redeviennent applicables quand la prioritaire se termine.
 */
export type ScheduleRuleKind = 'exception' | 'exclusion';

export type ScheduleRule = {
  id: string;
  kind: ScheduleRuleKind;
  /** Bornes incluses, format AAAA-MM-JJ. */
  startDate: string;
  endDate: string;
  /** Jours de semaine concernés (0 = dimanche … 6 = samedi). Absent = tous les jours de la période. */
  weekdays?: number[];
  /** Exception : valeur attendue par jour sur la période. */
  value?: number;
  /** Exception : réactive explicitement l'engagement sur une période exclue. */
  reactivate?: boolean;
  label?: string;
  createdAt: string;
};

export type RuleLogEntry = { at: string; action: 'create' | 'update' | 'delete' | 'reorder'; ruleId: string; summary: string };

export type ResolvedDay = {
  value: number;
  source: 'main' | 'exception' | 'exclusion';
  ruleId?: string;
};

const DAY = 86400000;
const toMs = (d: string) => { const [y, m, j] = d.split('-').map(Number); return Date.UTC(y, m - 1, j); };
const toKey = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const weekday = (d: string) => new Date(toMs(d)).getUTCDay();

export function ruleCovers(rule: ScheduleRule, date: string) {
  if (date < rule.startDate || date > rule.endDate) return false;
  return !rule.weekdays?.length || rule.weekdays.includes(weekday(date));
}

/** Valeur attendue du jour, une fois les priorités résolues. `rules` est ordonné : index 0 = prioritaire. */
export function resolveDay(rules: readonly ScheduleRule[] | undefined, date: string, mainDaily: number): ResolvedDay {
  const hits = (rules ?? []).filter((r) => ruleCovers(r, date));
  const exclusion = hits.find((r) => r.kind === 'exclusion');
  const exceptions = hits.filter((r) => r.kind === 'exception');
  if (exclusion) {
    const react = exceptions.find((r) => r.reactivate);
    if (!react) return { value: 0, source: 'exclusion', ruleId: exclusion.id };
    return { value: Math.max(0, react.value ?? mainDaily), source: 'exception', ruleId: react.id };
  }
  const top = exceptions[0];
  if (top) return { value: Math.max(0, top.value ?? mainDaily), source: 'exception', ruleId: top.id };
  return { value: Math.max(0, mainDaily), source: 'main' };
}

/** Valeur attendue cumulée du premier jour jusqu'à `at` (jour courant au prorata des heures écoulées). */
export function resolvedElapsedTarget(
  rules: readonly ScheduleRule[] | undefined,
  startDate: string,
  endDate: string,
  mainDaily: number,
  at: Date,
) {
  const todayKey = `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`;
  const last = todayKey < endDate ? todayKey : endDate;
  if (last < startDate) return 0;
  const fraction = (at.getHours() * 60 + at.getMinutes()) / 1440;
  let total = 0;
  for (let t = toMs(startDate), end = toMs(last); t <= end; t += DAY) {
    const key = toKey(t);
    const v = resolveDay(rules, key, mainDaily).value;
    total += key === todayKey && todayKey <= endDate ? v * fraction : v;
  }
  return total;
}

/** Valeur attendue totale sur toute la période (somme des jours résolus). */
export function resolvedTotalTarget(rules: readonly ScheduleRule[] | undefined, startDate: string, endDate: string, mainDaily: number) {
  let total = 0;
  for (let t = toMs(startDate), end = toMs(endDate); t <= end; t += DAY) total += resolveDay(rules, toKey(t), mainDaily).value;
  return total;
}

/** Règles existantes dont la période recoupe la nouvelle règle. */
export function findOverlaps(rules: readonly ScheduleRule[], next: Pick<ScheduleRule, 'startDate' | 'endDate' | 'weekdays'>, ignoreId?: string) {
  return rules.filter((r) => r.id !== ignoreId && r.startDate <= next.endDate && r.endDate >= next.startDate &&
    (!r.weekdays?.length || !next.weekdays?.length || r.weekdays.some((w) => next.weekdays!.includes(w))));
}

/** Insère une règle en tête (priorité maximale par défaut). */
export function addRule(rules: readonly ScheduleRule[], rule: ScheduleRule): ScheduleRule[] {
  return [rule, ...rules];
}

export function moveRule(rules: readonly ScheduleRule[], id: string, direction: -1 | 1): ScheduleRule[] {
  const i = rules.findIndex((r) => r.id === id);
  const j = i + direction;
  if (i < 0 || j < 0 || j >= rules.length) return [...rules];
  const out = [...rules];
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

export type RuleValidation = { ok: boolean; error?: string };

/**
 * Protection de l'historique : modifications prospectives uniquement.
 * Le jour en cours n'est modifiable qu'avant 8 h (règle à confirmer dans les sources originales).
 */
export function validateRule(rule: Pick<ScheduleRule, 'kind' | 'startDate' | 'endDate' | 'value'>, now: Date, mainStartDate?: string, mainEndDate?: string): RuleValidation {
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  if (!rule.startDate || !rule.endDate) return { ok: false, error: 'Indiquez le début et la fin.' };
  if (rule.endDate < rule.startDate) return { ok: false, error: 'La fin est avant le début.' };
  if (rule.startDate < today) return { ok: false, error: 'Le passé reste inchangé : choisissez une date à partir d’aujourd’hui.' };
  if (rule.startDate === today && now.getHours() >= 8) return { ok: false, error: 'Pour aujourd’hui, la modification doit se faire avant 8 h. Choisissez demain ou plus tard.' };
  if (mainStartDate && mainEndDate && (rule.endDate < mainStartDate || rule.startDate > mainEndDate)) return { ok: false, error: 'La période est en dehors du suivi.' };
  if (rule.kind === 'exception' && !(Number(rule.value) >= 0)) return { ok: false, error: 'Indiquez la valeur attendue.' };
  return { ok: true };
}

export function describeRule(rule: ScheduleRule, unit = '', fd: (d: string) => string = (d) => d) {
  const days = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
  const per = rule.startDate === rule.endDate ? `le ${fd(rule.startDate)}` : `du ${fd(rule.startDate)} au ${fd(rule.endDate)}`;
  const wd = rule.weekdays?.length ? ` (${rule.weekdays.map((d) => days[d]).join(', ')})` : '';
  if (rule.kind === 'exclusion') return `Exclusion ${per}${wd}`;
  return `${rule.reactivate ? 'Réactivation' : 'Exception'} : ${rule.value}${unit ? ' ' + unit : ''} par jour ${per}${wd}`;
}
