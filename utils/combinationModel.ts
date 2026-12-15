import type { Combination, CombinationFormula, CombinationRelation } from '@/utils/types';

/** Combinaisons dont un Ling fait partie (un Ling peut être dans plusieurs). */
export function combinationsOf<T extends Pick<Combination, 'id' | 'memberIds'>>(taskId: string, combinations: T[]): T[] {
  return combinations.filter((item) => item.memberIds.includes(taskId));
}

export const RELATION_LABEL: Record<CombinationRelation, { title: string; hint: string }> = {
  independence: { title: 'Indépendance', hint: 'Chaque Ling garde ses chiffres, côte à côte.' },
  contribution: { title: 'Contribution', hint: 'Les Ling s’additionnent vers un total commun.' },
  performance: { title: 'Performance', hint: 'Un Ling mesure l’autre (ratio, rendement).' },
  regularity: { title: 'Régularité commune', hint: 'Jours où tout est fait. Série commune.' },
  total_time: { title: 'Temps total', hint: 'Durée cumulée des chronos.' },
  calcul: { title: 'Calcul', hint: 'Une Ling calculée à partir de deux autres (bénéfice = ventes − dépenses).' },
};

/** Relations d'une combinaison (au moins une ; « indépendance » seule = par défaut). */
export function relationsOf(c: { relations?: CombinationRelation[]; relationMode?: CombinationRelation }): CombinationRelation[] {
  const raw = c.relations?.length ? c.relations : [c.relationMode ?? 'independence'];
  const list = Array.from(new Set(raw));
  const withoutBase = list.filter((r) => r !== 'independence');
  return withoutBase.length ? withoutBase : ['independence'];
}

/** Active/désactive une relation ; « indépendance » s'efface dès qu'une autre relation est choisie. */
export function toggleRelation(current: CombinationRelation[], relation: CombinationRelation): CombinationRelation[] {
  if (relation === 'independence') return ['independence'];
  const base = current.filter((r) => r !== 'independence');
  const next = base.includes(relation) ? base.filter((r) => r !== relation) : [...base, relation];
  return next.length ? next : ['independence'];
}

/** Unités différentes ⇒ jamais d'addition (« Non applicable »). */
export function unitsCompatible(members: { unit?: string }[]): boolean {
  const units = new Set(members.map((m) => (m.unit ?? '').trim().toLowerCase()).filter(Boolean));
  return units.size <= 1;
}

/** Contrôles à la création / modification des relations. */
export function validateFormula(formula: CombinationFormula | undefined, members: { id?: string; unit?: string }[]): string | null {
  if (!formula) return 'Calcul : choisissez deux Ling et une opération.';
  if (!formula.aId || !formula.bId) return 'Calcul : choisissez deux Ling.';
  if (formula.aId === formula.bId) return 'Calcul : une Ling ne peut pas se calculer avec elle-même (cycle).';
  const a = members.find((m) => m.id === formula.aId), b = members.find((m) => m.id === formula.bId);
  if (!a || !b) return 'Calcul : une des Ling n’est plus dans la combinaison.';
  if (formula.op !== 'ratio' && (a.unit ?? '').trim().toLowerCase() !== (b.unit ?? '').trim().toLowerCase()) return 'Calcul : addition et soustraction exigent la même unité.';
  return null;
}

export function validateRelations(relations: CombinationRelation[], members: { id?: string; unit?: string }[], formula?: CombinationFormula): string[] {
  const out: string[] = [];
  if (relations.includes('calcul')) { const e = validateFormula(formula, members); if (e) out.push(e); }
  if (relations.includes('contribution') && !unitsCompatible(members)) out.push('Contribution impossible : les Ling n’ont pas la même unité, aucun total ne sera fait.');
  if (relations.includes('performance') && members.length < 2) out.push('Performance : il faut au moins deux Ling.');
  return out;
}

export type MemberFigures = {
  id: string;
  title: string;
  unit?: string;
  /** 0–100, null si rien n'est attendu. */
  percent: number | null;
  value: number;
  seconds: number;
  /** Jours (AAAA-MM-JJ) où ce Ling a été exécuté. */
  doneDays: string[];
};

export type CombinationSummary = { headline: string; detail: string; percent: number | null };

const round = (n: number) => Math.round(n * 10) / 10;
const fmt = (n: number) => String(round(n)).replace('.', ',');

export function formatDuration(seconds: number) {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? `${h} h ${String(m).padStart(2, '0')}` : `${m} min`;
}

/** Jours consécutifs, jusqu'à `today` (ou hier si aujourd'hui n'est pas fini), où tous les Ling ont été faits. */
export function commonStreak(members: MemberFigures[], today: string) {
  if (!members.length) return { streak: 0, commonDays: 0 };
  const sets = members.map((m) => new Set(m.doneDays));
  const all = Array.from(sets[0]).filter((d) => sets.every((s) => s.has(d)));
  const common = new Set(all);
  const prev = (d: string) => new Date(Date.parse(`${d}T12:00:00Z`) - 86400000).toISOString().slice(0, 10);
  let day = common.has(today) ? today : prev(today);
  let streak = 0;
  while (common.has(day)) { streak += 1; day = prev(day); }
  return { streak, commonDays: common.size };
}

export function summarizeCombination(input: {
  relation: CombinationRelation;
  members: MemberFigures[];
  primaryId?: string;
  today: string;
  formula?: CombinationFormula;
}): CombinationSummary {
  const { relation, members, primaryId, today } = input;
  const known = members.filter((m) => m.percent != null);
  const avg = known.length ? Math.round(known.reduce((s, m) => s + (m.percent as number), 0) / known.length) : null;
  if (relation === 'calcul') {
    const f = input.formula;
    if (validateFormula(f, members) || !f) return { headline: 'Calcul : non applicable', detail: validateFormula(f, members) ?? '', percent: avg };
    const a = members.find((m) => m.id === f.aId)!, b = members.find((m) => m.id === f.bId)!;
    const label = f.label?.trim() || 'Résultat';
    if (f.op === 'ratio') return b.value === 0 ? { headline: `${label} : non applicable`, detail: `${b.title} vaut 0`, percent: avg } : { headline: `${label} : ${fmt(a.value / b.value)}`, detail: `${a.title} ÷ ${b.title}`, percent: avg };
    const v = f.op === 'minus' ? a.value - b.value : a.value + b.value;
    return { headline: `${label} : ${fmt(v)}${a.unit ? ' ' + a.unit : ''}`, detail: `${a.title} ${f.op === 'minus' ? '−' : '+'} ${b.title}`, percent: avg };
  }
  if (relation === 'contribution') {
    if (!unitsCompatible(members)) return { headline: 'Total commun : non applicable', detail: 'Unités différentes — chaque Ling reste séparée.', percent: avg };
    const total = members.reduce((s, m) => s + m.value, 0);
    return { headline: `Total commun : ${fmt(total)}`, detail: members.map((m) => `${m.title} ${fmt(m.value)}`).join(' · '), percent: avg };
  }
  if (relation === 'performance') {
    const main = members.find((m) => m.id === primaryId) ?? members[0];
    const others = members.filter((m) => m !== main);
    if (!main || main.value <= 0 || !others.length) return { headline: 'Rendement : pas encore de valeur', detail: '', percent: avg };
    const parts = others.map((m) => `${fmt(m.value / main.value)} ${m.title.toLowerCase()} par ${main.title.toLowerCase()}`);
    return { headline: `Rendement : ${parts[0]}`, detail: parts.slice(1).join(' · '), percent: avg };
  }
  if (relation === 'regularity') {
    const { streak, commonDays } = commonStreak(members, today);
    return { headline: `Série commune : ${streak} jour${streak > 1 ? 's' : ''}`, detail: `${commonDays} jour${commonDays > 1 ? 's' : ''} où tout est fait`, percent: avg };
  }
  if (relation === 'total_time') {
    const total = members.reduce((s, m) => s + m.seconds, 0);
    return { headline: `Temps total : ${formatDuration(total)}`, detail: members.filter((m) => m.seconds > 0).map((m) => `${m.title} ${formatDuration(m.seconds)}`).join(' · '), percent: avg };
  }
  return { headline: members.map((m) => `${m.title} ${m.percent == null ? '—' : m.percent + ' %'}`).join(' · '), detail: '', percent: avg };
}

/** Un résumé par relation active, dans l'ordre choisi. */
export function summarizeAll(input: { relations: CombinationRelation[]; members: MemberFigures[]; primaryId?: string; today: string; formula?: CombinationFormula }) {
  return input.relations.map((relation) => ({ relation, ...summarizeCombination({ relation, members: input.members, primaryId: input.primaryId, today: input.today, formula: input.formula }) }));
}

export type SessionAddition = { taskId: string; title: string; isNew: boolean };

export type CommitPayload = {
  name: string;
  memberIds: string[];
  hiddenIds: string[];
  relationMode: CombinationRelation;
  relations: CombinationRelation[];
  sessionMode: 'together';
  timerMode: 'fusion' | 'independent';
  /** La Ling d'origine est transformée : son passé reste dans « Non détaillé ». */
  transformedFromId: string;
  transformedAt: string;
};

/**
 * Fin d'une exécution commune : transforme les ajouts ponctuels en combinaison, ou non.
 * `null` = juste cette fois (rien n'est enregistré dans la structure).
 */
export function buildCommit(input: {
  originId: string;
  originTitle: string;
  additions: SessionAddition[];
  keep: boolean;
  name: string;
  hiddenIds: string[];
  relationMode?: CombinationRelation;
  timerMode?: 'fusion' | 'independent';
  sessionStartedAt?: string;
}): { ok: true; payload: CommitPayload | null } | { ok: false; error: string } {
  if (!input.keep) return { ok: true, payload: null };
  const memberIds = Array.from(new Set([input.originId, ...input.additions.map((a) => a.taskId)]));
  if (memberIds.length < 2) return { ok: false, error: 'Ajoutez au moins un Ling pour créer une combinaison.' };
  const name = input.name.trim();
  if (!name) return { ok: false, error: 'Donnez un nom à la combinaison.' };
  const hiddenIds = input.hiddenIds.filter((id) => memberIds.includes(id) && id !== input.originId);
  return { ok: true, payload: { name, memberIds, hiddenIds, relationMode: input.relationMode ?? 'independence', relations: [input.relationMode ?? 'independence'], sessionMode: 'together', timerMode: input.timerMode ?? 'fusion', transformedFromId: input.originId, transformedAt: input.sessionStartedAt ?? new Date().toISOString() } };
}
