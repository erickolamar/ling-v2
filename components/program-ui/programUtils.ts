import { generateProgramSessions, programDuration, programDateIsValid, type ProgramSessionV2 } from '@/utils/reformV2';

export type ProgramFrequency = 'daily' | 'weekdays' | 'weekly' | 'every2days' | 'monthly';
export type ProgramFrequencyOrManual = ProgramFrequency | 'manual';

export const FREQUENCY_OPTIONS: readonly { id: ProgramFrequency; label: string }[] = [
  { id: 'daily', label: 'Tous les jours' },
  { id: 'weekdays', label: 'Du lundi au vendredi' },
  { id: 'weekly', label: 'Une fois par semaine' },
  { id: 'every2days', label: 'Tous les 2 jours' },
];

export const FREQUENCY_LABELS: Record<ProgramFrequencyOrManual, string> = {
  daily: 'Tous les jours',
  weekdays: 'Du lundi au vendredi',
  weekly: 'Une fois par semaine',
  every2days: 'Tous les 2 jours',
  monthly: 'Chaque mois',
  manual: 'Dates choisies',
};

export const REMINDER_LABELS = {
  beforeStart: '15 minutes avant le début',
  atStart: 'À l’heure du début',
  beforeEnd: '15 minutes avant la fin',
  atEnd: 'À l’heure de fin',
  report: 'Rappel pour compléter le rapport',
} as const;

const MONTHS = [
  'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
  'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre',
];
const SHORT_MONTHS = [
  'janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin',
  'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.',
];

const pad = (value: number) => String(value).padStart(2, '0');

type DateParts = { year: number; month: number; day: number };

function splitDateKey(value: string): DateParts | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? '');
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(year, month - 1, day, 12);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return { year, month, day };
}

function dateKeyFromDate(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function dateFromKey(value: string) {
  const parts = splitDateKey(value);
  return parts ? new Date(parts.year, parts.month - 1, parts.day, 12) : null;
}

export function longDate(value: string) {
  const parts = splitDateKey(value);
  if (!parts) return value;
  return `${parts.day} ${MONTHS[parts.month - 1]} ${parts.year}`;
}

export function longDateWithoutYear(value: string) {
  const parts = splitDateKey(value);
  if (!parts) return value;
  return `${parts.day} ${MONTHS[parts.month - 1]}`;
}

export function shortDate(value: string) {
  const parts = splitDateKey(value);
  if (!parts) return value;
  return `${parts.day} ${SHORT_MONTHS[parts.month - 1]}`;
}

export function numericDate(value: string) {
  const parts = splitDateKey(value);
  if (!parts) return value;
  return `${pad(parts.day)}/${pad(parts.month)}/${parts.year}`;
}

export function dateRange(start: string, end: string) {
  const left = splitDateKey(start);
  const right = splitDateKey(end);
  if (!left || !right) return start === end ? longDate(start) : `${longDate(start)} – ${longDate(end)}`;
  if (start === end) return longDate(start);
  if (left.year === right.year && left.month === right.month) {
    return `${left.day} – ${right.day} ${MONTHS[right.month - 1]} ${right.year}`;
  }
  if (left.year === right.year) {
    return `${left.day} ${MONTHS[left.month - 1]} – ${right.day} ${MONTHS[right.month - 1]} ${right.year}`;
  }
  return `${longDate(start)} – ${longDate(end)}`;
}

export function dayDiff(from: string, to: string) {
  const left = dateFromKey(from);
  const right = dateFromKey(to);
  if (!left || !right) return 0;
  return Math.round((right.getTime() - left.getTime()) / 86400000);
}

export function daysInclusive(start: string, end: string) {
  if (!programDateIsValid(start) || !programDateIsValid(end) || end < start) return 0;
  return dayDiff(start, end) + 1;
}

export function enumerateDays(start: string, end: string) {
  if (!programDateIsValid(start) || !programDateIsValid(end) || end < start) return [];
  const result: string[] = [];
  const cursor = dateFromKey(start);
  const limit = dateFromKey(end);
  if (!cursor || !limit) return result;
  for (let guard = 0; cursor <= limit && guard < 5000; guard += 1) {
    result.push(dateKeyFromDate(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return result;
}

export function relativeDay(value: string, now: number) {
  if (!splitDateKey(value)) return value;
  const today = dateKeyFromDate(new Date(now));
  const diff = dayDiff(today, value);
  if (diff === 0) return 'Aujourd’hui';
  if (diff === 1) return 'Demain';
  if (diff === -1) return 'Hier';
  return longDate(value);
}

export function timeRange(start: string, end: string) {
  return `${start} – ${end}`;
}

export function clockOf(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '--:--';
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function countdown(milliseconds: number) {
  const total = Math.max(0, Math.ceil(milliseconds / 60000));
  const days = Math.floor(total / 1440);
  const hours = Math.floor((total % 1440) / 60);
  const minutes = total % 60;
  if (days > 0) return `${days}j ${pad(hours)}h ${pad(minutes)}m`;
  if (hours > 0) return `${pad(hours)}h ${pad(minutes)}m`;
  return `${minutes}m`;
}

export function durationCompact(minutes: number) {
  const total = Math.max(0, Math.round(minutes));
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (hours <= 0) return `${rest} min`;
  return rest ? `${hours}h ${pad(rest)}` : `${hours}h`;
}

export function durationLong(minutes: number) {
  const total = Math.max(0, Math.round(minutes));
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (hours <= 0) return `${rest} min`;
  return `${hours} h ${pad(rest)} min`;
}

export function toleranceExample(toleranceMinutes: number) {
  const tolerance = Number.isFinite(toleranceMinutes) && toleranceMinutes >= 0 ? Math.floor(toleranceMinutes) : 0;
  const total = (8 * 60 + tolerance + 1) % 1440;
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
}

export function inferProgramFrequency(
  sessions: readonly Pick<ProgramSessionV2, 'date' | 'startTime' | 'endTime'>[],
  startDate: string,
  endDate: string,
): ProgramFrequencyOrManual {
  const dates = Array.from(new Set(sessions.map((session) => session.date))).sort();
  if (!dates.length) return 'daily';
  const first = sessions[0];
  const startTime = first?.startTime || '00:00';
  const endTime = first?.endTime || '18:00';
  for (const frequency of ['daily', 'weekdays', 'every2days', 'weekly', 'monthly'] as const) {
    const generated = generateProgramSessions({
      startDate, endDate, frequency, startTime, endTime, namingPrefix: 'Séance',
    });
    if (generated.length === dates.length && generated.every((session, index) => session.date === dates[index])) {
      return frequency;
    }
  }
  return 'manual';
}

export function summarizeProgramSchedule(sessions: readonly ProgramSessionV2[]) {
  const ordered = sessions
    .filter((session) => session.status !== 'cancelled')
    .slice()
    .sort((left, right) => left.date.localeCompare(right.date) || left.startTime.localeCompare(right.startTime) || left.index - right.index);
  if (!ordered.length) return null;
  const first = ordered[0];
  const last = ordered[ordered.length - 1];
  const frequency = inferProgramFrequency(ordered, first.date, last.date);
  const sameHours = ordered.every((session) => session.startTime === first.startTime && session.endTime === first.endTime);
  return {
    first,
    last,
    count: ordered.length,
    frequency,
    frequencyLabel: FREQUENCY_LABELS[frequency],
    periodLabel: dateRange(first.date, last.date),
    hoursLabel: sameHours
      ? `${first.startTime} → ${first.endTime} (${durationLong(programDuration(first.startTime, first.endTime))})`
      : 'Horaires personnalisés',
    occurrencesLabel: `${ordered.length} séance${ordered.length > 1 ? 's' : ''}`,
  };
}

export function realizedMinutes(session: ProgramSessionV2, now: number) {
  if (!session.actualStartAt) return 0;
  const start = Date.parse(session.actualStartAt);
  const end = session.actualEndAt ? Date.parse(session.actualEndAt) : now;
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 0;
  return Math.round((end - start) / 60000);
}

export function sessionLaunchTitle(title: string) {
  const clean = title.trim() || 'Séance';
  if (/^s[ée]ance\b/i.test(clean)) return `Lancer la ${clean.charAt(0).toLowerCase()}${clean.slice(1)} ?`;
  return `Lancer « ${clean} » ?`;
}

export function sessionDueTitle(title: string) {
  const clean = title.trim() || 'Séance';
  if (/^s[ée]ance\b/i.test(clean)) return `C’est l’heure de la ${clean.charAt(0).toLowerCase()}${clean.slice(1)}`;
  return `C’est l’heure de « ${clean} »`;
}
