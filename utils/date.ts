export function todayKey() {
  return dateToKey(new Date());
}

export function addDays(dateKey: string, amount: number) {
  const date = dateKeyToDate(dateKey);
  date.setDate(date.getDate() + amount);
  return dateToKey(date);
}

export function formatHumanDate(dateKey: string) {
  return new Date(dateKey).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatPickerDate(dateKey: string) {
  return new Date(dateKey).toLocaleDateString('fr-FR', {
    weekday: 'short',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

export function formatMonthLabel(dateKey: string) {
  return new Date(dateKey).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
}

export function formatDayLabel(dateKey: string) {
  return new Date(dateKey).toLocaleDateString('fr-FR', { weekday: 'short' });
}

export function formatDayNumber(dateKey: string) {
  return new Date(dateKey).toLocaleDateString('fr-FR', { day: '2-digit' });
}

export function formatTimeLabel(timeValue: string) {
  const [hours = '00', minutes = '00'] = timeValue.split(':');
  return `${hours.padStart(2, '0')}:${minutes.padStart(2, '0')}`;
}

export function getChronocomptaNextSessionDate(
  reminderTime: string | undefined,
  referenceDate = new Date(),
  shiftHours = 0,
  cycleMinutes = 0,
) {
  const safeShiftHours = Number.isFinite(shiftHours) ? shiftHours : 0;
  const safeCycleMinutes = Math.max(0, Number(cycleMinutes) || 0);

  if (safeShiftHours > 0) {
    // When the task is ahead, the next session is a relative offset from now.
    const shiftedDate = new Date(referenceDate);
    shiftedDate.setTime(shiftedDate.getTime() + safeShiftHours * 3_600_000);
    return shiftedDate;
  }

  const normalizedReminder = reminderTime?.trim();
  if (!normalizedReminder) {
    return null;
  }

  const [hoursPart = '0', minutesPart = '0'] = normalizedReminder.split(':');
  const hours = Number(hoursPart);
  const minutes = Number(minutesPart);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) {
    return null;
  }

  const reminderDate = new Date(referenceDate);
  reminderDate.setHours(hours, minutes, 0, 0);

  if (safeCycleMinutes > 0) {
    while (reminderDate.getTime() <= referenceDate.getTime()) {
      reminderDate.setMinutes(reminderDate.getMinutes() + safeCycleMinutes);
    }
  }

  return reminderDate;
}

export function formatChronocomptaNextSessionLabel(
  reminderTime: string | undefined,
  referenceDate = new Date(),
  shiftHours = 0,
  cycleMinutes = 0,
) {
  const currentLabel = `Maintenant ${formatTimeLabel(dateToTimeValue(referenceDate)).replace(':', 'H')}`;
  const reminderDate = getChronocomptaNextSessionDate(
    reminderTime,
    referenceDate,
    shiftHours,
    cycleMinutes,
  );
  if (!reminderDate) {
    return currentLabel;
  }

  const remainingMs = reminderDate.getTime() - referenceDate.getTime();
  if (!Number.isFinite(remainingMs) || remainingMs <= 0) {
    return currentLabel;
  }

  const referenceStart = new Date(referenceDate);
  referenceStart.setHours(0, 0, 0, 0);
  const reminderStart = new Date(reminderDate);
  reminderStart.setHours(0, 0, 0, 0);
  const dayDiff = Math.round(
    (reminderStart.getTime() - referenceStart.getTime()) / 86_400_000,
  );
  const timeLabel = formatTimeLabel(dateToTimeValue(reminderDate)).replace(':', 'H');

  if (dayDiff <= 0) {
    const remainingMinutes = Math.max(0, Math.ceil(remainingMs / 60000));
    return `Dans ${formatChronocomptaDurationWithDays(remainingMinutes * 60)}`;
  }

  if (dayDiff === 1) {
    return `Demain ${formatChronocomptaTimeLabel(reminderDate)}`;
  }

  return `Dans ${dayDiff} jrs`;
}

export function getChronocomptaNextSessionShiftHours(
  rhythmDeltaFractionCount: number,
) {
  const safeDelta = Number.isFinite(rhythmDeltaFractionCount)
    ? rhythmDeltaFractionCount
    : 0;
  return safeDelta > 0 ? (safeDelta * 24) / 2 : 0;
}

export function formatChronocomptaDurationWithDays(totalSeconds: number) {
  const safeSeconds = Math.max(0, Math.ceil(totalSeconds));
  const totalMinutes = Math.max(0, Math.ceil(safeSeconds / 60));
  const days = Math.floor(totalMinutes / (24 * 60));
  const remainingMinutesAfterDays = totalMinutes % (24 * 60);
  const hours = Math.floor(remainingMinutesAfterDays / 60);
  const minutes = remainingMinutesAfterDays % 60;
  const timeLabel = `${String(hours).padStart(2, '0')}H${String(minutes).padStart(2, '0')}`;

  return days > 0 ? `${days}j ${timeLabel}` : timeLabel;
}

function formatChronocomptaTimeLabel(dateValue: Date) {
  const hours = String(dateValue.getHours()).padStart(2, '0');
  const minutes = String(dateValue.getMinutes()).padStart(2, '0');
  const seconds = String(dateValue.getSeconds()).padStart(2, '0');
  return `${hours}:${minutes}:${seconds}`;
}

export type ChronocomptaProgressState = 'late' | 'on_time' | 'over';

export type ChronocomptaProgressVisuals = {
  state: ChronocomptaProgressState;
  fillPercent: number;
  plannedSharePercent: number;
  overflowSharePercent: number;
};

export function getChronocomptaProgressVisuals(
  currentValue: number,
  targetValue: number,
): ChronocomptaProgressVisuals {
  const safeCurrent = Math.max(0, Number(currentValue) || 0);
  const safeTarget = Math.max(1, Number(targetValue) || 0);

  if (safeCurrent < safeTarget) {
    return {
      state: 'late',
      fillPercent: (safeCurrent / safeTarget) * 100,
      plannedSharePercent: 100,
      overflowSharePercent: 0,
    };
  }

  if (safeCurrent === safeTarget) {
    return {
      state: 'on_time',
      fillPercent: 100,
      plannedSharePercent: 100,
      overflowSharePercent: 0,
    };
  }

  const plannedSharePercent = (safeTarget / safeCurrent) * 100;
  return {
    state: 'over',
    fillPercent: 100,
    plannedSharePercent,
    overflowSharePercent: 100 - plannedSharePercent,
  };
}

export function dateKeyToDate(dateKey: string) {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(year, (month ?? 1) - 1, day ?? 1);
}

export function timeValueToDate(timeValue: string) {
  const [hours, minutes] = timeValue.split(':').map(Number);
  const date = new Date();
  date.setHours(hours ?? 0, minutes ?? 0, 0, 0);
  return date;
}

export function dateToKey(date: Date) {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function dateToTimeValue(date: Date) {
  const hours = `${date.getHours()}`.padStart(2, '0');
  const minutes = `${date.getMinutes()}`.padStart(2, '0');
  return `${hours}:${minutes}`;
}

export function formatDuration(totalSeconds: number) {
  const hours = Math.floor(totalSeconds / 3600).toString().padStart(2, '0');
  const minutes = Math.floor((totalSeconds % 3600) / 60).toString().padStart(2, '0');
  const seconds = Math.floor(totalSeconds % 60).toString().padStart(2, '0');
  return `${hours}:${minutes}:${seconds}`;
}

export function formatClockTime(dateValue: string) {
  return new Date(dateValue).toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function createId(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}
