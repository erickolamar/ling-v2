import { dateKeyToDate } from './date';
import { isValidated } from './dayValidation';
import type { FollowLevel } from './followLevel';
import type { RealDay, Realisation } from './realisations';
import type { TrackingType } from './types';

/**
 * « Où j'en suis » : la situation dite par des faits (quel jour, quelle heure), jamais par une formule.
 * Fonction pure : elle relit les jours déjà jugés par l'application, sans rien recalculer d'autre.
 */
export type WhereTone = 'ok' | 'warn' | 'bad' | 'plain';
export type WhereDay = { date: string; label: string; main: string; sub: string; tone: WhereTone };
export type WhereModel = {
  tone: WhereTone;
  /** « À reprendre vite », « Engagement tenu »… */
  pill: string;
  head: string;
  /** Jours finis sans écart, depuis le début. */
  clean: number;
  /** Un élément par jour fini, du plus ancien au plus récent : vrai s'il y a un écart. */
  gaps: boolean[];
  firstDate: string;
  /** Les derniers jours finis (3 au plus). */
  last: WhereDay[];
  next: { value: string; label: string };
  note?: string;
};

const WEEKDAY = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const num = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',');
/** « unités », « fois » et « points » n'apprennent rien : on ne les écrit pas. */
const unitOf = (day: RealDay, type?: TrackingType) => type === 'chronometer' ? 'min' : /^(unités?|fois|points?)?$/i.test(day.unit?.trim() ?? '') ? '' : day.unit.trim();
const isMissed = (item: Realisation) => (item.raw ?? item.status) === 'n';
export const isLateItem = (item: Realisation) => { const s = item.raw ?? item.status; return s === 'late' || s === 'off'; };

/** Un écart : jour non validé ; en Rigoureux, une réalisation faite hors de l'heure en est aussi un. */
export function hasGap(day: RealDay, level: FollowLevel): boolean {
  if (!isValidated(day.progress, day.threshold)) return true;
  return level === 'rigoureux' && day.items.some((item) => item.time && isLateItem(item));
}

function dayFact(day: RealDay, level: FollowLevel, type?: TrackingType): WhereDay {
  const d = dateKeyToDate(day.date);
  const base = { date: day.date, label: `${WEEKDAY[d.getDay()]} ${d.getDate()}` };
  const judged = level !== 'libre';
  const gap = hasGap(day, level);
  const timed = day.items.filter((item) => item.time);
  if (timed.length) {
    const missed = timed.filter(isMissed);
    const late = level === 'rigoureux' ? timed.filter(isLateItem) : [];
    if (gap && missed.length > 1) return { ...base, main: String(missed.length), sub: 'pas faits', tone: judged ? 'bad' : 'plain' };
    if (gap && missed.length === 1) return { ...base, main: missed[0].time!, sub: 'pas fait', tone: judged ? 'bad' : 'plain' };
    if (gap && late.length > 1) return { ...base, main: String(late.length), sub: 'hors de l’heure', tone: 'warn' };
    if (gap && late.length === 1) return { ...base, main: late[0].time!, sub: late[0].doneAt ? `fait à ${late[0].doneAt}` : 'fait en retard', tone: 'warn' };
    if (!gap) return { ...base, main: '✓', sub: 'sans écart', tone: 'ok' };
  }
  if (!gap) return { ...base, main: '✓', sub: 'sans écart', tone: 'ok' };
  if (!day.target) return { ...base, main: '✕', sub: 'pas fait', tone: judged ? 'bad' : 'plain' };
  if (type === 'pointage_calculation') return { ...base, main: day.actual > 0 ? '◐' : '✕', sub: day.actual > 0 ? 'incomplet' : 'pas fait', tone: judged ? (day.actual > 0 ? 'warn' : 'bad') : 'plain' };
  return { ...base, main: num(day.actual), sub: `sur ${num(day.target)} ${unitOf(day, type)}`.trim(), tone: judged ? (day.actual > 0 ? 'warn' : 'bad') : 'plain' };
}

function headline(gaps: boolean[], level: FollowLevel, clean: number): Pick<WhereModel, 'tone' | 'pill' | 'head'> {
  if (level === 'libre') return { tone: 'plain', pill: 'Bilan à la fin', head: `${clean} jour${clean > 1 ? 's' : ''} complet${clean > 1 ? 's' : ''} pour l’instant` };
  const recent = gaps.slice(-3);
  const n = recent.length;
  const bad = recent.filter(Boolean).length;
  const span = n === 1 ? 'ton dernier jour' : `tes ${n} derniers jours`;
  if (!gaps.some(Boolean)) return { tone: 'ok', pill: 'Engagement tenu', head: 'Aucun écart depuis le début' };
  if (bad === 0) return { tone: 'ok', pill: 'De nouveau dans l’engagement', head: `Tes ${n} derniers jours sont sans écart` };
  if (n === 1) return { tone: 'warn', pill: 'Écart léger', head: 'Un écart sur ton dernier jour' };
  if (bad === n) return { tone: level === 'rigoureux' ? 'bad' : 'warn', pill: level === 'rigoureux' ? 'À reprendre vite' : 'À surveiller', head: `Un écart à chacun de ${span}` };
  if (bad === 1) return { tone: 'warn', pill: 'Écart léger', head: `Un seul écart sur ${span}` };
  return { tone: level === 'rigoureux' ? 'bad' : 'warn', pill: level === 'rigoureux' ? 'À reprendre vite' : 'À surveiller', head: `Un écart ${bad} fois sur ${span}` };
}

function nextOf(today: RealDay | undefined, type?: TrackingType): WhereModel['next'] {
  if (!today || today.progress == null || today.excluded) return { value: '—', label: 'Rien de prévu aujourd’hui' };
  const timed = today.items.filter((item) => item.time);
  if (timed.length) {
    const next = timed.find((item) => item.status === 'todo');
    return next ? { value: next.time!, label: 'Prochaine heure aujourd’hui' } : { value: '✓', label: 'Journée finie' };
  }
  if (today.progress >= 100 - 1e-9) return { value: '✓', label: 'Objectif du jour atteint' };
  if (!today.target || type === 'pointage_calculation') return { value: '…', label: 'À faire aujourd’hui' };
  return { value: num(Math.max(0, today.target - today.actual)), label: `${unitOf(today, type)} encore à faire aujourd’hui`.trim() };
}

/** null : rien à dire encore (aucun jour fini), Ling sans suivi, ou type sans jour chiffrable. */
export function whereIAm(days: readonly RealDay[], level: FollowLevel, today: string, type?: TrackingType): WhereModel | null {
  if (level === 'sans_suivi') return null;
  const closed = days.filter((day) => day.closed && day.progress != null && !day.excluded);
  if (!closed.length) return null;
  const gaps = closed.map((day) => hasGap(day, level));
  const clean = gaps.filter((gap) => !gap).length;
  const timed = closed.some((day) => day.items.some((item) => item.time));
  return {
    ...headline(gaps, level, clean), clean, gaps, firstDate: closed[0].date,
    last: closed.slice(-3).map((day) => dayFact(day, level, type)),
    next: nextOf(days.find((day) => day.date === today), type),
    ...(timed && level !== 'libre' && gaps.some(Boolean) ? { note: 'Une heure passée ne se rattrape pas.' } : {}),
  };
}

/** Un fait : une réalisation manquée ou hors de l'heure, avec son jour et son heure. */
export type Fact = { date: string; time: string; text: string; tone: WhereTone };
const clock = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));

export const durationText = (minutes: number) => minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${String(minutes % 60).padStart(2, '0')}` : ''}`;

/** « Pas fait », « Fait à 07:10, 1 h 10 après l'heure », « Fait à l'heure ». */
export function realisationText(item: Realisation): string {
  const status = item.raw ?? item.status;
  if (status === 'n') return 'Pas fait';
  if (status === 'todo') return 'À venir';
  if (status === 'skip') return 'Pas fait';
  if (!item.doneAt) return status === 'late' ? 'Fait en retard' : 'Fait';
  if (status === 'off') return `Fait à ${item.doneAt}, hors de la plage`;
  const late = item.time ? clock(item.doneAt) - clock(item.time) : 0;
  if (status === 'late') return late > 0 ? `Fait à ${item.doneAt}, ${durationText(late)} après l’heure` : 'Fait en retard';
  if (!item.time) return `Fait à ${item.doneAt}`;
  return late > 0 ? `Fait à ${item.doneAt}, dans le retard permis` : 'Fait à l’heure';
}

export type WhereFacts = { missed: Fact[]; late: Fact[]; weak: { time: string; facts: Fact[] } | null; best: { count: number; from: string; to: string } | null };

/** Les faits à montrer en widgets : manqués, hors de l'heure, heure la plus fragile, meilleure série. Du plus ancien au plus récent. */
export function whereFacts(days: readonly RealDay[], level: FollowLevel): WhereFacts {
  const missed: Fact[] = []; const late: Fact[] = [];
  for (const day of days) {
    if (day.progress == null || day.excluded) continue;
    for (const item of day.items) {
      if (isMissed(item)) missed.push({ date: day.date, time: item.time ?? '', text: realisationText(item), tone: 'bad' });
      else if (item.time && isLateItem(item)) late.push({ date: day.date, time: item.time, text: realisationText(item), tone: 'warn' });
    }
  }
  const byTime = new Map<string, Fact[]>();
  for (const fact of [...missed, ...late]) if (fact.time) byTime.set(fact.time, [...(byTime.get(fact.time) ?? []), fact]);
  const worst = [...byTime.entries()].sort((a, b) => b[1].length - a[1].length)[0];
  let run: string[] = []; let best: string[] = [];
  for (const day of days) {
    if (!day.closed || day.progress == null || day.excluded) continue;
    run = hasGap(day, level) ? [] : [...run, day.date];
    if (run.length > best.length) best = run;
  }
  return {
    missed, late,
    weak: byTime.size > 1 && worst && worst[1].length > 1 ? { time: worst[0], facts: worst[1].sort((a, b) => a.date.localeCompare(b.date)) } : null,
    best: best.length ? { count: best.length, from: best[0], to: best[best.length - 1] } : null,
  };
}

/** Un jour à venir est couvert, à risque ou en danger selon ce qui s'est passé les trois derniers mêmes jours de semaine. */
export function outlookOf(days: readonly RealDay[], level: FollowLevel, date: string): { state: 'ok' | 'risk' | 'danger'; gaps: RealDay[] } {
  const weekday = dateKeyToDate(date).getDay();
  const gaps = days.filter((day) => day.closed && day.progress != null && !day.excluded && dateKeyToDate(day.date).getDay() === weekday).slice(-3).filter((day) => hasGap(day, level));
  return { state: gaps.length >= 3 ? 'danger' : gaps.length === 2 ? 'risk' : 'ok', gaps };
}
