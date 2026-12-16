/**
 * Fréquences avancées, enregistrées sous la forme `rule:<spec>` dans `reporting.frequency`.
 *   nth:<n>:<jour>   n-ième jour de la semaine du mois (n = 1..4, ou -1 pour le dernier) — « premier dimanche du mois »
 *   last:<n>         les n derniers jours du mois — « les 3 derniers jours du mois »
 *   first:<n>        les n premiers jours du mois
 *   dom:<d>          le d de chaque mois (31 → dernier jour des mois plus courts) — « le 15 de chaque mois »
 *   every:<n>        un jour sur n, à partir du début — « un jour sur deux »
 * Module pur (sans dépendance) : utilisé par le comptage, le calendrier et l'intelligence.
 */
export const RULE_PREFIX = 'rule:';
const DOW = ['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam'] as const;
const DOW_LONG = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const ORD: Record<string, number> = { premier: 1, première: 1, '1er': 1, deuxieme: 2, deuxième: 2, '2e': 2, troisieme: 3, troisième: 3, '3e': 3, quatrieme: 4, quatrième: 4, '4e': 4, dernier: -1, derniere: -1, dernière: -1 };

export const isRuleFrequency = (frequency?: string) => !!frequency && frequency.startsWith(RULE_PREFIX);
export const ruleSpec = (frequency: string) => frequency.slice(RULE_PREFIX.length);
export const ruleFrequency = (spec: string) => RULE_PREFIX + spec;

const parts = (key: string) => key.split('-').map(Number) as [number, number, number];
const daysIn = (y: number, m: number) => new Date(y, m, 0).getDate();
const utcDay = (key: string) => { const [y, m, d] = parts(key); return Date.UTC(y, m - 1, d) / 86400000; };

export function ruleMatches(spec: string, dateKey: string, startKey: string): boolean {
  const [y, m, d] = parts(dateKey);
  const dim = daysIn(y, m);
  const [kind, a, b] = spec.split(':');
  const n = Number(a);
  if (kind === 'nth') {
    const dow = DOW.indexOf(b as (typeof DOW)[number]);
    if (dow < 0 || new Date(y, m - 1, d).getDay() !== dow) return false;
    return n === -1 ? d + 7 > dim : Math.ceil(d / 7) === n;
  }
  if (kind === 'last') return d > dim - Math.max(1, n);
  if (kind === 'first') return d <= Math.max(1, n);
  if (kind === 'dom') return d === Math.min(Math.max(1, n), dim);
  if (kind === 'every') { const step = Math.max(1, n); const gap = utcDay(dateKey) - utcDay(startKey); return gap >= 0 && gap % step === 0; }
  return false;
}

export function countRuleOccurrences(spec: string, startKey: string, endKey: string): number {
  let count = 0;
  for (let t = utcDay(startKey), end = utcDay(endKey); t <= end && t - utcDay(startKey) < 3700; t += 1) {
    const dt = new Date(t * 86400000);
    const key = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
    if (ruleMatches(spec, key, startKey)) count += 1;
  }
  return count;
}

export function ruleLabel(spec: string): string {
  const [kind, a, b] = spec.split(':');
  const n = Number(a);
  if (kind === 'nth') {
    const name = DOW_LONG[DOW.indexOf(b as (typeof DOW)[number])] ?? 'jour';
    return `${n === -1 ? 'Dernier' : n === 1 ? 'Premier' : `${n}e`} ${name} du mois`;
  }
  if (kind === 'last') return n === 1 ? 'Dernier jour du mois' : `${n} derniers jours du mois`;
  if (kind === 'first') return n === 1 ? 'Premier jour du mois' : `${n} premiers jours du mois`;
  if (kind === 'dom') return `Le ${n === 1 ? '1er' : n} de chaque mois`;
  if (kind === 'every') return n === 2 ? 'Un jour sur deux' : `Un jour sur ${n}`;
  return 'Fréquence personnalisée';
}

/** Comprend une phrase française : renvoie la règle (sans préfixe) ou undefined. */
export function parseRuleText(text: string): string | undefined {
  const t = text.toLowerCase().normalize('NFC');
  const plain = t.normalize('NFD').replace(/[̀-ͯ]/g, '');
  let m = plain.match(/\b(premier|1er|deuxieme|2e|troisieme|3e|quatrieme|4e|dernier)\s+(dimanche|lundi|mardi|mercredi|jeudi|vendredi|samedi)\b(?:\s+(?:de chaque|du|de|par)\s+mois)?/);
  if (m && /mois/.test(plain)) return `nth:${ORD[m[1]] ?? 1}:${DOW[DOW_LONG.indexOf(m[2])]}`;
  m = plain.match(/\b(?:les\s+)?(\d+)\s+derniers?\s+jours?\s+(?:du|de chaque|par)\s+mois/);
  if (m) return `last:${Number(m[1])}`;
  if (/\bdernier\s+jour\s+(?:du|de chaque)\s+mois/.test(plain)) return 'last:1';
  m = plain.match(/\b(?:les\s+)?(\d+)\s+premiers?\s+jours?\s+(?:du|de chaque|par)\s+mois/);
  if (m) return `first:${Number(m[1])}`;
  m = plain.match(/\ble\s+(\d{1,2})(?:er)?\s+(?:de chaque|du|de|par)\s+mois/);
  if (m && Number(m[1]) >= 1 && Number(m[1]) <= 31) return `dom:${Number(m[1])}`;
  if (/\bun jour sur deux\b|\btous les deux jours\b|\bjour sur 2\b/.test(plain)) return 'every:2';
  m = plain.match(/\bun jour sur (\d+)\b|\btous les (\d+) jours\b/);
  if (m) return `every:${Number(m[1] ?? m[2])}`;
  return undefined;
}
