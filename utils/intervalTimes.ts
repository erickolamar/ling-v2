/** Heures d'un intervalle « Début et fin » : lecture, correction et durée. */

/** Lit « HH:MM » (ou « HhMM ») et renvoie des minutes depuis minuit, ou null. */
export function parseClockMinutes(text: string): number | null {
  const m = /^\s*(\d{1,2})\s*[:hH]\s*(\d{2})?\s*$/.exec(text);
  if (!m) return null;
  const h = Number(m[1]);
  const min = m[2] === undefined ? 0 : Number(m[2]);
  return h > 23 || min > 59 ? null : h * 60 + min;
}

export function formatClockMs(ms: number) {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Place « HH:MM » sur le jour de `reference`. Une heure future (> reference) est ramenée à la veille. */
export function clockOnDay(text: string, reference: number): number | null {
  const minutes = parseClockMinutes(text);
  if (minutes === null) return null;
  const d = new Date(reference);
  d.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
  let ms = d.getTime();
  if (ms > reference + 60000) ms -= 86400000;
  return ms;
}

export type IntervalFigures = { start: number; end: number; durationSeconds: number; pauseSeconds: number };

/**
 * Début/fin corrigés : la pause saisie pendant la session est conservée,
 * la durée = (fin − début) − pause. Renvoie null si la fin n'est pas après le début.
 */
export function correctInterval(
  session: { startedAt: number; finishedAt: number; accumulatedMs: number },
  startText: string,
  endText: string,
): IntervalFigures | null {
  const start = clockOnDay(startText, session.finishedAt);
  if (start === null) return null;
  let end = clockOnDay(endText, session.finishedAt + 60000);
  if (end === null) return null;
  if (end < start) end += 86400000;
  const pauseMs = Math.max(0, session.finishedAt - session.startedAt - session.accumulatedMs);
  const total = end - start;
  if (total <= 0) return null;
  const durationMs = Math.max(0, total - pauseMs);
  return { start, end, durationSeconds: Math.round(durationMs / 1000), pauseSeconds: Math.round(Math.min(pauseMs, total) / 1000) };
}
