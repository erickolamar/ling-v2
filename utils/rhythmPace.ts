/**
 * Rythme d'une Ling, selon le réglage « Rattrapage ».
 *  - cumul (oui)  : l'avance compense le retard ; rythme = total fait − total attendu depuis le début.
 *  - indépendant (non) : chaque jour compte seul ; rythme = fait du jour − attendu du jour.
 * Dans les deux cas, les journées ✓ / ✗ ne changent jamais : seul le rythme est concerné.
 */
export type PaceInput = {
  /** Total attendu à un instant donné (cumulé depuis le début), dans l'unité du « fait ». */
  expectedAt: (date: Date) => number;
  /** Total fait par jour (clé AAAA-MM-JJ). */
  doneByDay: Map<string, number>;
  startKey: string;
  now: Date;
  carry: boolean;
};

export type Pace = {
  carry: boolean;
  state: 'none' | 'ahead' | 'on' | 'behind';
  /** > 0 : avance, < 0 : retard (dans l'unité de la Ling). */
  gap: number;
  expected: number;
  done: number;
  /** Minutes avant de passer en retard (si pas en retard) ; null = pas de retard possible. */
  minutesLeft: number | null;
  /** Nombre de fois tombé en retard depuis le début. */
  lateCount: number;
  /** Dates (AAAA-MM-JJ) des passages en retard, la plus récente en dernier. */
  lateDays: string[];
};

const EPS = 1e-6;
const pad = (n: number) => String(n).padStart(2, '0');
export const paceDayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
const nextMidnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 0, 0, 0, 0);
const parseKey = (k: string) => {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
};

export function computePace({ expectedAt, doneByDay, startKey, now, carry }: PaceInput): Pace {
  const start = parseKey(startKey);
  const today0 = midnight(now);
  let totalDone = 0;
  doneByDay.forEach((v, k) => { if (k <= paceDayKey(now)) totalDone += v; });
  const todayDone = doneByDay.get(paceDayKey(now)) ?? 0;
  const expectedGlobal = Math.max(0, expectedAt(now));
  const expectedToday = Math.max(0, expectedGlobal - expectedAt(today0));

  // Compteur : passages vers « en retard », au fil des jours puis à l'instant présent.
  let lateCount = 0;
  const lateDays: string[] = [];
  let wasLate = false;
  let cumDone = 0;
  for (let day = start; day.getTime() < today0.getTime(); day = nextMidnight(day)) {
    const key = paceDayKey(day);
    const dayDone = doneByDay.get(key) ?? 0;
    cumDone += dayDone;
    const dayExpected = Math.max(0, expectedAt(nextMidnight(day)) - expectedAt(day));
    const late = carry
      ? cumDone - expectedAt(nextMidnight(day)) < -EPS
      : dayExpected > EPS && dayDone < dayExpected - EPS;
    if (late && !wasLate) { lateCount += 1; lateDays.push(key); }
    wasLate = carry ? late : false;
  }
  const refDone = carry ? totalDone : todayDone;
  const refExpected = carry ? expectedGlobal : expectedToday;
  const gap = refDone - refExpected;
  if (expectedGlobal <= EPS) {
    return { carry, state: 'none', gap: 0, expected: 0, done: refDone, minutesLeft: null, lateCount, lateDays };
  }
  const behind = gap < -EPS;
  if (behind && (carry ? !wasLate : true)) { lateCount += 1; lateDays.push(paceDayKey(now)); }
  const state: Pace['state'] = behind ? 'behind' : gap > EPS ? 'ahead' : 'on';

  let minutesLeft: number | null = null;
  if (!behind) {
    const end = nextMidnight(now).getTime();
    const limit = carry ? now.getTime() + 72 * 3600000 : end;
    const leadAt = (t: Date) => (carry
      ? totalDone - expectedAt(t)
      : todayDone - (expectedAt(t) - expectedAt(today0)));
    for (let t = now.getTime() + 300000; t <= limit; t += 300000) {
      if (leadAt(new Date(t)) < -EPS) { minutesLeft = Math.max(0, Math.round((t - 300000 - now.getTime()) / 60000)); break; }
    }
  }
  return { carry, state, gap, expected: refExpected, done: refDone, minutesLeft, lateCount, lateDays };
}

/** « 1 h 12 », « 45 min » : durée lisible. */
export function minutesLabel(min: number) {
  const m = Math.max(0, Math.round(min));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h >= 48) return `${Math.round(h / 24)} j`;
  return r ? `${h} h ${String(r).padStart(2, '0')}` : `${h} h`;
}

/**
 * Répartition du retard sur les heures restantes de la journée (jusqu'à 20 h), au plus 3 séances.
 * Retourne null s'il reste moins de 2 créneaux.
 */
export function splitCatchUp(gap: number, now: Date, lastHour = 20): { count: number; each: number; times: string[] } | null {
  if (gap <= 0) return null;
  const slots: number[] = [];
  for (let h = now.getHours() + 1; h <= lastHour; h += 1) slots.push(h);
  if (slots.length < 2) return null;
  const count = Math.min(3, slots.length);
  const picked = count === slots.length ? slots : Array.from({ length: count }, (_, i) => slots[Math.round((i * (slots.length - 1)) / (count - 1))]);
  return { count, each: Math.ceil(gap / count), times: picked.map((h) => `${pad(h)}h00`) };
}
