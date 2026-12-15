/** Situation d'une exécution par rapport à l'heure prévue (Ling Exécution). */
export type ExecutionTiming =
  | { kind: 'none' }
  | { kind: 'early' | 'ontime' | 'late'; minutes: number; planned: string };

/** Tolérance (minutes) pour considérer l'exécution « à l'heure ». */
export const ON_TIME_TOLERANCE_MIN = 5;

export function executionTiming(date: string, planned: string | undefined, nowMs: number): ExecutionTiming {
  if (!planned || !/^\d{2}:\d{2}$/.test(planned)) return { kind: 'none' };
  const scheduled = Date.parse(`${date}T${planned}:00`);
  if (!Number.isFinite(scheduled)) return { kind: 'none' };
  const diff = Math.round((nowMs - scheduled) / 60000);
  if (diff > ON_TIME_TOLERANCE_MIN) return { kind: 'late', minutes: diff, planned };
  if (diff < -ON_TIME_TOLERANCE_MIN) return { kind: 'early', minutes: -diff, planned };
  return { kind: 'ontime', minutes: Math.abs(diff), planned };
}

export function formatClock(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function timingLabel(t: ExecutionTiming) {
  if (t.kind === 'none') return '';
  if (t.kind === 'ontime') return `Prévu à ${t.planned} · à l’heure`;
  return `Prévu à ${t.planned} · ${t.kind === 'late' ? '+' : '−'} ${formatClock(t.minutes)} ${t.kind === 'late' ? 'de retard' : 'd’avance'}`;
}

/** Une Ling Exécution sans rythme (une seule fois, sans règles) est spontanée : pas de tableau de bord. */
export function isSpontaneousExecution(task: {
  trackingType: string;
  reporting?: { frequency?: string };
  scheduleRules?: unknown[];
}) {
  if (task.trackingType !== 'execution') return false;
  const f = task.reporting?.frequency ?? 'once';
  return (f === 'once' || f === '') && !(task.scheduleRules?.length);
}

/** Marquage par appui long : vert si à l'heure (ou sans heure prévue / jour passé), orange si en retard. */
export function longPressMark(date: string, today: string, planned: string | undefined, nowMs: number): 'ontime' | 'late' {
  if (date !== today) return 'ontime';
  const t = executionTiming(date, planned, nowMs);
  return t.kind === 'late' ? 'late' : 'ontime';
}
