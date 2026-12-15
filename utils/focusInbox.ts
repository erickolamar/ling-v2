import { addDays, dateKeyToDate } from './date';
import { isTaskPlannedOnDate } from './dailyProgress';

export function parseSpontaneousLing(text: string, today: string) {
  const value = text.trim();
  const suffix = /(?:^|\s)(après[- ]demain|apres[- ]demain|demain|aujourd['’]hui)(?:\s+à\s+(\d{1,2})(?:[h:]([0-5]\d)|h)?)?$/i.exec(value);
  if (!suffix) return { title: value, date: '', time: '' };
  const day = suffix[1].toLowerCase();
  const hour = suffix[2] === undefined ? undefined : Number(suffix[2]);
  if (hour !== undefined && hour > 23) return { title: value, date: '', time: '' };
  return {
    title: value.slice(0, suffix.index).trim(),
    date: addDays(today, day === 'demain' ? 1 : day.startsWith('apr') ? 2 : 0),
    time: hour === undefined ? '' : String(hour).padStart(2, '0') + ':' + (suffix[3] ?? '00'),
  };
}

export function formatFocusCountdown(scheduled: number, now: number) {
  const seconds = Math.max(0, Math.floor((scheduled - now) / 1000));
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor(seconds / 3600) % 24;
  const minutes = Math.floor(seconds / 60) % 60;
  if (days > 0) return `${days} j ${hours} h`;
  if (hours > 0) return `${hours} h ${String(minutes).padStart(2, '0')} min`;
  return `${minutes} min ${String(seconds % 60).padStart(2, '0')} s`;
}

export function nextFocusDate(task: Parameters<typeof isTaskPlannedOnDate>[0], today: string) {
  const moved=Object.values(task.calendarMoves??{}).map((item)=>item.date).filter((date)=>date>today).sort()[0];
  if (!task.startDate || (task.endDate ? task.endDate <= today : !task.quickOriginId)) return moved;
  const first = task.startDate > today ? task.startDate : addDays(today, 1);
  for (let offset = 0, day = first; offset < 367 && (!task.endDate || day <= task.endDate); offset += 1, day = addDays(day, 1)) {
    if (isTaskPlannedOnDate(task, day)) return moved&&moved<day?moved:day;
  }
  return moved;
}

export function focusSchedule(date: string, time?: string) {
  return time && /^\d{2}:\d{2}$/.test(time) ? Date.parse(date + 'T' + time + ':00') : dateKeyToDate(date).getTime();
}
