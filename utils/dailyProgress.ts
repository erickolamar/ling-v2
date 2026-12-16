import { isRuleFrequency, ruleMatches, ruleSpec } from './frequencyRules';
import { latestPointageInPeriod, pointagePeriodStart } from './pointageOccurrence';
import { dateKeyToDate, todayKey } from "@/utils/date";
import {
  getExecutionEffectiveValue,
  type Execution,
  type Task,
} from "@/utils/types";

export type TaskStatusKind = "done" | "progress" | "upcoming" | "late";

export type ClassifiedTask = {
  scheduleDate: Date;
  statusKind: TaskStatusKind;
  targetValue: number;
  dailyTarget: number;
  task: Task;
  totalDone: number;
};

export type DailySummary = {
  completedCount: number;
  completionPercent: number;
  inProgressCount: number;
  overdueCount: number;
  totalActions: number;
  upcomingCount: number;
};

const FALLBACK_SCHEDULE_TIMES = [
  "08:00",
  "09:30",
  "10:00",
  "11:30",
  "14:30",
  "15:00",
  "16:45",
];

export function stripAccents(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

function guessTaskTime(title: string) {
  const normalized = stripAccents(title);
  if (normalized.includes("medit")) return "08:00";
  if (normalized.includes("email") || normalized.includes("mail")) return "10:00";
  if (normalized.includes("sport")) return "11:30";
  if (normalized.includes("rapport")) return "13:00";
  if (normalized.includes("appel") || normalized.includes("fournisseur"))
    return "14:30";
  if (normalized.includes("eau")) return "15:00";
  return null;
}

export function getTaskScheduleDate(
  task: Task,
  referenceDate: Date,
  fallbackIndex: number,
) {
  const executionTime = task.executionTime?.trim();
  const reminderTime = task.reminders?.[0]?.trim();
  const guessedTime =
    executionTime || reminderTime || guessTaskTime(task.title) || null;
  const date = dateKeyToDate(task.startDate || todayKey());

  if (guessedTime) {
    const [hoursPart = "0", minutesPart = "0"] = guessedTime.split(":");
    const hours = Number(hoursPart);
    const minutes = Number(minutesPart);
    if (Number.isFinite(hours) && Number.isFinite(minutes)) {
      date.setHours(hours, minutes, 0, 0);
      return date;
    }
  }

  const fallbackTime =
    FALLBACK_SCHEDULE_TIMES[fallbackIndex % FALLBACK_SCHEDULE_TIMES.length];
  const [hoursPart = "0", minutesPart = "0"] = fallbackTime.split(":");
  date.setHours(Number(hoursPart), Number(minutesPart), 0, 0);
  if (date.getTime() < referenceDate.getTime() - 86_400_000) {
    date.setTime(referenceDate.getTime());
  }
  return date;
}


export function focusExecutionTimes(task:Task):string[] {
  if(task.trackingType!=='execution'||!task.valueConfig.executionPreciseTimeEnabled)return [];
  const configured = task.valueConfig.executionTimes ?? [];
  const valid = configured.filter((value)=>/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value));
  return [...new Set(valid.length ? valid : task.executionTime ? [task.executionTime] : [])].sort();
}

function baseTaskPlannedOnDate(task:Task,dateKey:string) {
  if(task.toolOnly || task.consultationOnly)return false;
  if ((task.quickOriginId && !task.startDate) || task.startDate > dateKey || (task.endDate < dateKey && !(task.quickOriginId && !task.endDate))) return false;
  const frequency = (task.reporting?.frequency ?? "daily").trim().toLowerCase();
  if (frequency === "daily" || frequency.startsWith("duration:")) return true;
  if (frequency === "once") return task.startDate === dateKey;

  const date = dateKeyToDate(dateKey);
  const start = dateKeyToDate(task.startDate);

  if (frequency === "weekly") {
    return date.getDay() === start.getDay();
  }
  if (frequency === "monthly") {
    const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
    const targetDay = Math.min(start.getDate(), lastDay);
    return date.getDate() === targetDay;
  }
  if (isRuleFrequency(frequency)) return ruleMatches(ruleSpec(frequency), dateKey, task.startDate);
  if (frequency.startsWith('month:')) return pointagePeriodStart(frequency, task.startDate, dateKey, true) === dateKey;
  if (frequency === "yearly") {
    return date.getMonth() === start.getMonth() && date.getDate() === start.getDate();
  }
  if (frequency === "weekdays") {
    return date.getDay() >= 1 && date.getDay() <= 5;
  }
  if (frequency.startsWith("weekdays:")) {
    const weekdays: Record<string, number> = {
      dim: 0, lun: 1, mar: 2, mer: 3, jeu: 4, ven: 5, sam: 6,
    };
    const selected = frequency
      .slice("weekdays:".length)
      .split(",")
      .map((item) => weekdays[item.trim()])
      .filter((item): item is number => item !== undefined);
    return selected.includes(date.getDay());
  }
  return false;
}

export function calendarSlotKey(date:string,time:string) { return date+'@'+(time||'day'); }

export function taskPlanningSlots(task:Task,date:string) {
  const fixed=focusExecutionTimes(task);
  const soft=task.executionTime?.trim()||'';
  const time=soft!=='08:00'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(soft)?soft:'';
  const base=(fixed.length?fixed:[time]).map((sourceTime)=>({
    key:calendarSlotKey(date,sourceTime),sourceDate:date,sourceTime,time:sourceTime,fixed:!!fixed.length,
  })).filter((item)=>baseTaskPlannedOnDate(task,date)&&!task.calendarMoves?.[item.key]);
  const moved=Object.entries(task.calendarMoves??{}).filter(([,move])=>move.date===date).map(([key,move])=>({
    key,sourceDate:move.sourceDate,sourceTime:move.sourceTime,time:move.time,fixed:!!fixed.length,
  }));
  return [...base,...moved].sort((a,b)=>(a.time||'99:99').localeCompare(b.time||'99:99'));
}

export function isTaskPlannedOnDate(task:Task,dateKey:string) {
  return task.calendarMoves ? taskPlanningSlots(task,dateKey).length>0 : baseTaskPlannedOnDate(task,dateKey);
}

export function plannedExecutionTimesOnDate(task:Task,dateKey:string) {
  if(task.trackingType!=='execution')return [];
  if(!task.calendarMoves)return focusExecutionTimes(task);
  return [...new Set(taskPlanningSlots(task,dateKey).filter((slot)=>slot.fixed||slot.sourceDate!==dateKey||
    !!task.calendarMoves?.[slot.key]).map((slot)=>slot.time).filter(Boolean))];
}

export function classifyDailyTasks(
  tasks: Task[],
  executions: Execution[],
  now: Date,
  date = todayKey(),
): ClassifiedTask[] {
  const dayExecutions = executions.filter((execution) => execution.date === date);
  const executionTotalsByTask = dayExecutions.reduce<Record<string, number>>(
    (accumulator, execution) => {
      accumulator[execution.taskId] =
        (accumulator[execution.taskId] ?? 0) +
        getExecutionEffectiveValue(execution);
      return accumulator;
    },
    {},
  );

  return tasks.map((task, index) => {
    const isRechute = task.trackingType === 'rechute';
    const rechuteDayEvents = dayExecutions.filter(
      (execution) => execution.taskId === task.id,
    );
    const hasRelapse = rechuteDayEvents.some(
      (execution) =>
        execution.relapseEvent === 'relapse' || execution.status === 'not_done',
    );
    const occurrence = task.trackingType === "pointage" && task.valueConfig.pointageFollowMode === "occurrence"
      ? latestPointageInPeriod(
          executions.filter((execution) => execution.taskId === task.id),
          pointagePeriodStart(task.reporting?.frequency ?? "daily", task.startDate, date, true),
          date,
        )
      : undefined;
    const totalDone = isRechute
      ? hasRelapse
        ? 0
        : 1
      : occurrence ? getExecutionEffectiveValue(occurrence) : executionTotalsByTask[task.id] ?? 0;
    const targetValue = isRechute
      ? 1
      : Math.max(
          1,
          task.valueConfig.pointageTarget ?? task.targetValue ?? 1,
        );
    const durationDays = Math.max(1, task.valueConfig.durationDays ?? 1);
    const avoid = task.valueConfig.objectiveMode === 'avoid';
    const dailyTarget = isRechute || avoid || task.trackingType === "pointage" || targetValue <= 1
      ? targetValue
      : targetValue / durationDays;
    const scheduleDate = getTaskScheduleDate(task, now, index);
    const scheduleDiffMinutes = Math.round(
      (scheduleDate.getTime() - now.getTime()) / 60000,
    );
    const isCompleted = isRechute
      ? !hasRelapse
      : avoid
        ? totalDone === 0
        : totalDone >= dailyTarget;
    const isStarted = isRechute
      ? false
      : !isCompleted && totalDone > 0;
    const statusKind: TaskStatusKind = isCompleted
      ? "done"
      : isStarted
        ? "progress"
        : scheduleDiffMinutes < 0
          ? "late"
          : "upcoming";

    return { scheduleDate, statusKind, targetValue, dailyTarget, task, totalDone };
  });
}

export function summarizeDailyTasks(items: ClassifiedTask[]): DailySummary {
  const completedCount = items.filter((item) => item.statusKind === "done").length;
  const inProgressCount = items.filter(
    (item) => item.statusKind === "progress",
  ).length;
  const upcomingCount = items.filter(
    (item) => item.statusKind === "upcoming",
  ).length;
  const overdueCount = items.filter((item) => item.statusKind === "late").length;
  const totalActions = items.length;
  const completionPercent =
    totalActions > 0 ? Math.round((completedCount / totalActions) * 100) : 0;

  return {
    completedCount,
    completionPercent,
    inProgressCount,
    overdueCount,
    totalActions,
    upcomingCount,
  };
}
