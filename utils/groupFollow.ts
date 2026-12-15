/**
 * Suivi de groupe générique (Jour / Semaine / Mois / Période).
 * Logique pure, sans dépendance à React ni à Firebase : elle est testée par
 * scripts/test-group-follow.mjs. Les formules suivent la maquette validée
 * « Suivi de groupe générique » et la section « Règles et analyse ».
 *
 * Rythme  = réalisé ÷ attendu à date × 100
 * Écart   = réalisé − attendu à date
 * Avancement = réalisé ÷ cible de la période
 */
import type { DisciplineLevel } from '@/utils/engagementPlan';

export type FollowView = 'day' | 'week' | 'month' | 'period';
export type FollowCalc = 'progressive' | 'deadline';
/** g vert · y jaune · r rouge · n cercle vide (Libre) · f futur · pre avant le début */
export type FollowTone = 'g' | 'y' | 'r' | 'n' | 'f' | 'pre';

export type FollowMemberInput = {
  id: string;
  name: string;
  /** Réalisations par jour, clé AAAA-MM-JJ. */
  days: Record<string, number>;
};

export type FollowInput = {
  members: FollowMemberInput[];
  start: string;
  end: string;
  today: string;
  /** Objectif collectif sur toute la période. */
  objective: number;
  level?: DisciplineLevel;
  calc?: FollowCalc;
};

export type FollowBubble = { tone: FollowTone; title: string; current: boolean };
export type FollowRow = {
  id: string;
  name: string;
  initials: string;
  real: number;
  target: number;
  progressPct: number;
  rhythmPct: number | null;
  tone: FollowTone;
  status: 'À jour' | 'En retard' | 'En cours';
  bubbles: FollowBubble[];
};
export type FollowBucketLabel = { label: string; sub: string };
export type FollowSummary = {
  real: number;
  expected: number;
  objective: number;
  completionPct: number;
  rhythmPct: number;
  gap: number;
  tone: FollowTone;
  status: 'À jour' | 'En retard' | 'En cours';
  daysLeft: number;
  remaining: number;
  open: boolean;
};
export type FollowResult = {
  summary: FollowSummary;
  labels: FollowBucketLabel[];
  scopeText: string;
  bucketText: string;
  rows: FollowRow[];
  legend: { g: string; y: string; r: string; hasPre: boolean };
};

const DAY = 864e5;
const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const DAY_NAMES = ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'];

export const FOLLOW_THRESHOLDS: Record<DisciplineLevel, { yellowFrom: number; legend: [string, string, string] }> = {
  libre: { yellowFrom: 1, legend: ['≥ 100 %', '1 % – 99 % (en cours)', '0 %'] },
  vigilant: { yellowFrom: 20, legend: ['≥ 100 %', '20 % – 99 %', '< 20 % ou 0'] },
  rigoureux: { yellowFrom: 90, legend: ['≥ 100 %', '90 % – 99 %', '< 90 %'] },
};

export function dayNumber(key: string) {
  const [y, m, d] = key.split('-').map(Number);
  return Math.floor(Date.UTC(y, (m || 1) - 1, d || 1) / DAY);
}
export function dayKey(n: number) {
  const d = new Date(n * DAY);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}
const ymd = (n: number): [number, number, number] => {
  const d = new Date(n * DAY);
  return [d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()];
};
/** 0 = lundi … 6 = dimanche */
const dow = (n: number) => (((n + 3) % 7) + 7) % 7;
const monday = (n: number) => n - dow(n);
const monthStart = (y: number, m: number) => Math.floor(Date.UTC(y, m, 1) / DAY);
export function shortDate(n: number) {
  const [, m, d] = ymd(n);
  return `${d} ${MONTHS[m]}`;
}
export function initialsOf(name: string) {
  const words = name.split(/[\s@.]+/).filter(Boolean);
  return ((words[0]?.[0] ?? '?') + (words[1]?.[0] ?? '')).toUpperCase();
}

type Bucket = { a: number; b: number; label: string; sub: string };

/** Bulles affichées selon la vue (règles validées : jour = semaine en cours, semaine = jeudi, mois = semestre). */
export function followBuckets(view: FollowView, today: number, age: number): Bucket[] {
  const out: Bucket[] = [];
  if (view === 'day') {
    const m = monday(today);
    for (let i = 0; i < 7; i += 1) out.push({ a: m + i, b: m + i, label: 'LMMJVSD'.charAt(i), sub: String(ymd(m + i)[2]) });
    return out;
  }
  if (view === 'week') {
    const [y, mo] = ymd(monday(today) + 3);
    const first = monthStart(y, mo);
    const next = monthStart(y, mo + 1);
    for (let w = monday(first) - 7; w < next + 7; w += 7) {
      const thursday = w + 3;
      if (thursday >= first && thursday < next) {
        const [, wm, wd] = ymd(w);
        out.push({ a: w, b: w + 6, label: `S${out.length + 1}`, sub: `${wd}/${wm + 1}` });
      }
    }
    return out;
  }
  if (view === 'month') {
    const [y, mo] = ymd(today);
    const half = mo < 6 ? 0 : 6;
    for (let i = 0; i < 6; i += 1) {
      out.push({ a: monthStart(y, half + i), b: monthStart(y, half + i + 1) - 1, label: MONTHS[half + i].replace('.', ''), sub: '' });
    }
    return out;
  }
  if (age < 7) {
    for (let i = 6; i >= 0; i -= 1) out.push({ a: today - i, b: today - i, label: DAY_NAMES[dow(today - i)].charAt(0).toUpperCase(), sub: String(ymd(today - i)[2]) });
    return out;
  }
  if (age < 49) {
    for (let i = 6; i >= 0; i -= 1) {
      const w = monday(today) - 7 * i;
      const [, wm, wd] = ymd(w);
      out.push({ a: w, b: w + 6, label: `${wd}/${wm + 1}`, sub: '' });
    }
    return out;
  }
  const [y, mo] = ymd(today);
  for (let i = 6; i >= 0; i -= 1) {
    const mm = mo - i;
    out.push({ a: monthStart(y, mm), b: monthStart(y, mm + 1) - 1, label: MONTHS[((mm % 12) + 12) % 12].replace('.', ''), sub: '' });
  }
  return out;
}

const pct = (x: number, y: number) => (y > 0 ? Math.round((x / y) * 100) : null);

export function computeGroupFollow(input: FollowInput, view: FollowView): FollowResult {
  const level = input.level ?? 'vigilant';
  const calc = input.calc ?? 'progressive';
  const today = dayNumber(input.today);
  const start = dayNumber(input.start);
  const end = Math.max(dayNumber(input.end), start);
  const totalDays = end - start + 1;
  const age = Math.max(1, today - start + 1);
  const n = Math.max(1, input.members.length);
  const perDay = input.objective / n / totalDays;
  const th = FOLLOW_THRESHOLDS[level];

  const tier = (p: number, open: boolean): FollowTone => {
    if (p >= 100) return 'g';
    if (open && calc === 'deadline') return 'y';
    if (p >= th.yellowFrom) return 'y';
    return level === 'libre' ? 'n' : 'r';
  };
  const statusOf = (tone: FollowTone, open: boolean): FollowRow['status'] => {
    if (tone === 'g') return 'À jour';
    if (level === 'libre' || (open && calc === 'deadline')) return 'En cours';
    return 'En retard';
  };

  const agg = (member: FollowMemberInput, a: number, b: number) => {
    const lo = Math.max(a, start);
    const hi = Math.min(b, today);
    if (hi < lo) return { real: 0, exp: 0, tgt: 0 };
    let real = 0;
    for (let d = lo; d <= hi; d += 1) real += member.days[dayKey(d)] ?? 0;
    return { real, exp: perDay * (hi - lo + 1), tgt: perDay * Math.max(0, Math.min(b, end) - lo + 1) };
  };

  const buckets = followBuckets(view, today, age);
  const current = buckets.findIndex((bk) => bk.a <= today && today <= bk.b);
  const scope = (() => {
    if (view === 'period') return { a: start, b: end, text: 'Depuis le début' };
    const bk = buckets[current] ?? buckets[buckets.length - 1];
    return { a: bk.a, b: bk.b, text: view === 'day' ? 'Aujourd’hui' : view === 'week' ? 'Semaine en cours' : 'Mois en cours' };
  })();

  let real = 0;
  input.members.forEach((m) => { real += agg(m, start, today).real; });
  const expected = perDay * n * age;
  const open = today <= end;
  const rhythm = expected > 0 ? Math.round((real / expected) * 100) : 0;
  const groupTone = tier(rhythm, open);

  const rows: FollowRow[] = input.members.map((member) => {
    const s = agg(member, scope.a, scope.b);
    const p = pct(s.real, s.exp);
    const sOpen = scope.b >= today;
    const tone: FollowTone = p == null ? 'n' : tier(p, sOpen);
    const bubbles: FollowBubble[] = buckets.map((bk, j) => {
      const title = `${shortDate(bk.a)}${bk.b > bk.a ? ` – ${shortDate(bk.b)}` : ''}`;
      if (bk.a > today) return { tone: 'f' as FollowTone, title: `${title} : futur`, current: j === current };
      if (bk.b < start) return { tone: 'pre' as FollowTone, title: `${title} : avant le début`, current: j === current };
      const a = agg(member, bk.a, bk.b);
      const q = pct(a.real, a.exp);
      return { tone: q == null ? ('pre' as FollowTone) : tier(q, bk.b >= today), title: `${title} : ${Math.round(a.real)}/${Math.round(a.exp)}`, current: j === current };
    });
    return {
      id: member.id,
      name: member.name,
      initials: initialsOf(member.name),
      real: Math.round(s.real),
      target: Math.round(s.tgt),
      progressPct: pct(s.real, s.tgt) ?? 0,
      rhythmPct: p,
      tone,
      status: statusOf(tone, sOpen),
      bubbles,
    };
  });

  const bucketText =
    view === 'day' ? 'Jours de la semaine en cours'
    : view === 'week' ? 'Semaines du mois en cours'
    : view === 'month' ? 'Mois du semestre en cours'
    : age < 7 ? '7 derniers jours' : age < 49 ? '7 dernières semaines' : '7 derniers mois';

  return {
    summary: {
      real: Math.round(real),
      expected: Math.round(expected),
      objective: Math.round(input.objective),
      completionPct: Math.round((real / Math.max(1, input.objective)) * 100),
      rhythmPct: rhythm,
      gap: Math.round(real - expected),
      tone: groupTone,
      status: statusOf(groupTone, open),
      daysLeft: Math.max(0, end - today),
      remaining: Math.max(0, Math.round(input.objective - real)),
      open,
    },
    labels: buckets.map((bk) => ({ label: bk.label, sub: bk.sub })),
    scopeText: scope.text,
    bucketText,
    rows,
    legend: { g: th.legend[0], y: th.legend[1], r: th.legend[2], hasPre: rows.some((r) => r.bubbles.some((b) => b.tone === 'pre')) },
  };
}
