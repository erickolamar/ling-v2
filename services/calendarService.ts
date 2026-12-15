import { doc, getDocFromServer, runTransaction, updateDoc } from 'firebase/firestore';
import { requireDb } from '@/firebaseConfig';
import { requireCurrentUser } from '@/services/authService';
import { recordProgramSessionEvent } from '@/services/programSessionsService';
import { getExecutionsForTask } from '@/services/tasksService';
import { todayKey } from '@/utils/date';
import { taskPlanningSlots } from '@/utils/dailyProgress';
import type { CalendarOccurrence } from '@/utils/lingCalendar';
import { programDateIsValid, programTimeIsValid } from '@/utils/reformV2';
import type { Task } from '@/utils/types';

export async function moveCalendarOccurrence(row:CalendarOccurrence,date:string,time:string,reason:string) {
  const user=requireCurrentUser(), db=requireDb(), now=new Date();
  if (row.task.ownerId!==user.uid || row.task.groupId || row.task.sharedWithEmails?.length) {
    throw Error('Cette occurrence partagée doit être reprogrammée avec les personnes concernées.');
  }
  if(!programDateIsValid(date)||!programTimeIsValid(time)||date<todayKey()||Date.parse(date+'T'+time+':00')<=now.getTime()) {
    throw Error('Choisissez une date et une heure à venir.');
  }
  if(date===row.date&&time===row.time)throw Error('Choisissez un nouvel horaire.');
  if(row.schedule==='fixed'&&!reason.trim())throw Error('Indiquez le motif du déplacement de cet horaire fixe.');
  if(row.sessionId){
    if(!row.duration||!row.editable)throw Error('Cette séance ne peut plus être déplacée.');
    const minutes=(Number(time.slice(0,2))*60+Number(time.slice(3))+row.duration)%1440;
    const endTime=String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');
    await recordProgramSessionEvent(row.task.id,row.sessionId,{type:'schedule',at:now.toISOString(),date,startTime:time,
      endTime,objective:row.objective??'',postponed:true,reason:reason.trim()});
    return;
  }
  if(!row.slotKey)throw Error('Occurrence introuvable.');
  const ref=doc(db,'tasks',row.task.id), key=row.slotKey;
  function patch(task:Task | undefined) {
    if(!task||task.ownerId!==user.uid||task.archived||task.groupId||task.sharedWithEmails?.length)throw Error('Cette Ling ne peut plus être modifiée ici.');
    const original=taskPlanningSlots(task,row.date).find((slot)=>slot.key===key&&slot.time===(row.time??''));
    if(!original)throw Error('Cette occurrence a déjà changé. Rouvrez le calendrier.');
    const destination=taskPlanningSlots(task,date);
    if(destination.some((slot)=>slot.key!==key&&(task.trackingType!=='execution'||!slot.time||slot.time===time))) {
      throw Error('Une autre occurrence de cette Ling est déjà prévue à cet emplacement.');
    }
    const previous=task.calendarMoves?.[key];
    const history=previous ? [...(previous.history??[]),{date:previous.date,time:previous.time,reason:previous.reason,at:previous.at}] : [];
    return {[key]:{sourceDate:original.sourceDate,sourceTime:original.sourceTime,previousDate:row.date,previousTime:row.time??'',
      date,time,reason:reason.trim(),at:now.toISOString(),history}};
  }

  const verifyOpen=async()=>{
    const rows=await getExecutionsForTask(row.task.id);
    if(rows.some((saved)=>saved.date===row.date && saved.status!=='pending' &&
      (!row.plannedTime||!saved.plannedTime||saved.plannedTime===row.plannedTime))) throw Error('Cette occurrence a déjà une exécution enregistrée.');
  };
  if(typeof window!=='undefined'&&window.navigator.locks){
    await window.navigator.locks.request('ling-calendar:'+row.task.id,async()=>{
      await verifyOpen();
      const task=(await getDocFromServer(ref)).data() as Task|undefined;
      await updateDoc(ref,'calendarMoves.'+key,patch(task)[key]);
    });
  }else{
    await verifyOpen();
    await runTransaction(db,async(transaction)=>{
      const task=(await transaction.get(ref)).data() as Task|undefined;
      transaction.update(ref,'calendarMoves.'+key,patch(task)[key]);
    });
  }
}

