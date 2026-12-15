import { addDays, dateKeyToDate, dateToKey } from './date';
import { taskPlanningSlots } from './dailyProgress';
import type { ProgramSessionV2 } from './reformV2';
import type { Execution, Task } from './types';

export type CalendarRange = 'day' | 'week' | 'month';
export type CalendarOccurrence = {
  id: string; task: Task; date: string; time?: string; duration?: number; objective?: string;
  schedule: 'fixed' | 'flexible' | 'unscheduled';
  state: 'done' | 'not_done' | 'pending' | 'cancelled';
  sourceDate: string; sourceTime?: string; slotKey?: string; plannedTime?: string; sessionId?: string; executionId?: string; editable?: boolean;
};

export function occurrencePeriod(reference: string, range: CalendarRange): [string,string] {
  if (range === 'day') return [reference,reference];
  const date = dateKeyToDate(reference);
  if (range === 'week') {
    const start=addDays(reference,-(date.getDay()+6)%7);
    return [start,addDays(start,6)];
  }
  return [dateToKey(new Date(date.getFullYear(),date.getMonth(),1,12)),
    dateToKey(new Date(date.getFullYear(),date.getMonth()+1,0,12))];
}

const timeMinutes = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));

export function scheduledOccurrences(tasks: readonly Task[], rows: readonly Execution[],
  programs: Record<string, readonly ProgramSessionV2[]>, from: string, through: string,
): CalendarOccurrence[] {
  const byTaskDate = new Map<string,Execution[]>();
  for (const row of rows) {
    if (row.date < from || row.date > through || row.status === 'pending') continue;
    const key=row.taskId+':'+row.date;
    byTaskDate.set(key,[...(byTaskDate.get(key)??[]),row]);
  }
  const occurrences: CalendarOccurrence[] = [];
  for(const task of tasks) {
    if(task.archived||task.trackingType==='combination'||(task.trackingType!=='program'&&!task.startDate&&!task.calendarMoves)) continue;
    if(task.trackingType==='program') {
      for(const session of programs[task.id]??[]) {
        if (session.date<from||session.date>through) continue;
        occurrences.push({id:task.id+':'+session.id, task, date:session.date, sourceDate:session.date, time:session.startTime,
          duration:session.durationMinutes, objective:session.objective, schedule:'fixed', sessionId:session.id, editable:!session.actualStartAt && session.status!=='cancelled',
          state:session.status==='reported'||session.status==='done'?'done':session.status==='cancelled'?'cancelled':'pending'});
      }
      continue;
    }
    for(let day=from;day<=through;day=addDays(day,1)){
      const slots=taskPlanningSlots(task,day);
      const known=byTaskDate.get(task.id+':'+day)??[];
      for(const slot of slots) {
        const time=slot.time||undefined;
        const saved=known.filter((row)=>row.plannedTime===time||slots.length===1&&!row.plannedTime||
          task.trackingType!=='execution'&&slots.length===1).sort((a,b)=>(b.createdAt??'').localeCompare(a.createdAt??''))[0];
        occurrences.push({id:task.id+':'+slot.key,task,date:day,sourceDate:slot.sourceDate,sourceTime:slot.sourceTime,slotKey:slot.key,
          time,plannedTime:task.trackingType==='execution'?time:undefined, schedule:slot.fixed?'fixed':time?'flexible':'unscheduled',
          state:saved?.status==='done'?'done':saved?.status==='not_done'?'not_done':'pending',executionId:saved?.id,editable:!saved});
      }
    }
  }
  return occurrences.sort((a,b)=>a.date.localeCompare(b.date)||(a.time??'99:99').localeCompare(b.time??'99:99')||a.task.title.localeCompare(b.task.title));
}

export function groupedOccurrences(rows: readonly CalendarOccurrence[]) {
  const groups = new Map<string,{task:Task; occurrences:CalendarOccurrence[]}>();
  for(const row of rows) {
    const current=groups.get(row.task.id)??{task:row.task,occurrences:[]};
    current.occurrences.push(row);
    groups.set(row.task.id,current);
  }
  return [...groups.values()];
}

export function collisionCandidates(rows: readonly CalendarOccurrence[], source:CalendarOccurrence, date:string,time:string) {
  const minute=timeMinutes(time);
  return rows.filter((item)=>item.id!==source.id&&item.date===date&&item.state!=='cancelled'&&item.time&&
    (item.time===time||(minute<timeMinutes(item.time)+Math.max(1,item.duration??1)&&timeMinutes(item.time)<minute+Math.max(1,source.duration??1))));
}
