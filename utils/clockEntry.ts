/** Lecture des heures tapées à la main : 6h, 6h30, 6:30, 06:30, 0630, 6. Renvoie HH:MM, ou null si ce n'est pas une heure. */
export function parseClock(text: string): string | null {
  const clean = text.trim().toLowerCase().replace(/\s/g, '').replace(/(?:heures?|hrs?)/, 'h').replace(/min(utes)?$/, '');
  const m = clean.match(/^(\d{1,2})(?:[h:.](\d{1,2})?)?$/) ?? clean.match(/^(\d{2})(\d{2})$/);
  if (!m) return null;
  const hour = Number(m[1]); const minute = Number(m[2] ?? 0);
  return hour < 24 && minute < 60 ? `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}` : null;
}

/** Plusieurs heures d'un coup : « 6h, 12h et 18h ». `bad` vaut vrai si un morceau n'est pas une heure. */
export function parseClocks(text: string): { times: string[]; bad: boolean } {
  // « 6 h 30 » reste une seule heure ; « 6h 12h » en fait deux.
  const joined = text.replace(/(\d)\s*h\s*(\d{2})(?!\s*h|\d)/gi, '$1h$2');
  const parts = joined.split(/\s*[,;/]\s*|\s+et\s+|\s+(?=\d)/i).map((part) => part.trim()).filter(Boolean);
  const read = parts.map(parseClock);
  return { times: read.filter((time): time is string => !!time), bad: !parts.length || read.includes(null) };
}

export const minutesOfClock = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
export const sortClocks = (times: readonly string[]) => [...new Set(times)].sort();

/** Une plage : « 6h - 8h », « 6h à 8h30 », « de 22h à 5h » (passe minuit). */
export function parseClockRange(text: string): { startTime: string; endTime: string } | null {
  const parts = text.trim().replace(/^de\s+/i, '').split(/\s*(?:-|–|→|\bà\b|\ba\b|\bet\b)\s*|\s+à\s+/i).filter(Boolean);
  if (parts.length !== 2) return null;
  const startTime = parseClock(parts[0]); const endTime = parseClock(parts[1]);
  return startTime && endTime && startTime !== endTime ? { startTime, endTime } : null;
}
