import { useLocalSearchParams, useRouter } from 'expo-router';
import { DateInput, TimeInput } from '@/components/kit/DateTimeInput';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
import { Ionicons } from '@expo/vector-icons';
import { PinButton } from '@/components/PinButton';
import { DayCards, DayDetail, MonthGrid, WeekRows, periodLabel } from '@/components/calendar/CalendarViews';
import { DayBilanChip, PeriodBilan } from '@/components/calendar/PeriodBilan';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FocusButton, FocusDetails } from '@/components/FocusLayout';
import { useAuth } from '@/providers/AuthProvider';
import { moveCalendarOccurrence } from '@/services/calendarService';
import { programDateIsValid, programTimeIsValid } from '@/utils/reformV2';
import { subscribeProgramSessions } from '@/services/programSessionsService';
import { subscribeAllExecutions, subscribeTasks } from '@/services/tasksService';
import { activePalette as p } from '@/utils/activePalette';
import { addDays, dateKeyToDate, dateToKey, formatHumanDate, todayKey } from '@/utils/date';
import { executionRoute } from '@/utils/executionNavigation';
import { collisionCandidates, groupedOccurrences, occurrencePeriod, scheduledOccurrences, type CalendarOccurrence, type CalendarRange } from '@/utils/lingCalendar';
import type { ProgramSessionV2 } from '@/utils/reformV2';
import type { Execution, Task } from '@/utils/types';

const periods = [{id:'day',label:'Jour'},{id:'week',label:'Semaine'},{id:'month',label:'Mois'}] as const;
const stateCopy = { done:'Fait',not_done:'Non fait',pending:'À faire',cancelled:'Annulée' };

export default function LingCalendarScreen() {
  const router = useRouter();
  const {initialDate,taskId,period:periodParam}=useLocalSearchParams<{initialDate?:string;taskId?:string;period?:string}>();
  const { user } = useAuth();
  const [tasks,setTasks]=useState<Task[]>([]);
  const [executions,setExecutions]=useState<Execution[]>([]);
  const [programs,setPrograms]=useState<Record<string,ProgramSessionV2[]>>({});
  const [busy,setBusy]=useState(true);
  const [failure,setFailure]=useState('');
  const [date,setDate]=useState(()=>initialDate&&programDateIsValid(initialDate)?initialDate:todayKey());
  const [move,setMove]=useState<{row:CalendarOccurrence;date:string;time:string;reason:string}>();
  const [confirmed,setConfirmed]=useState(false);
  const [saving,setSaving]=useState(false);
  const [feedback,setFeedback]=useState('');
  const [period,setPeriod]=useState<CalendarRange>(periodParam==='week'||periodParam==='month'||periodParam==='day'?periodParam:'day');
  const [compact,setCompact]=useState(true);
  const [selected,setSelected]=useState<CalendarOccurrence[]>();
  const [parent,setParent]=useState<{period:CalendarRange;date:string}>();
  const [from,through]=occurrencePeriod(date,period);
  const programIds=JSON.stringify(tasks.filter((task)=>task.trackingType==='program'&&!task.archived).map((task)=>task.id).sort());
  useEffect(()=>{
    if(!user?.uid)return;
    const fail=(error:Error)=>{setFailure(error.message);setBusy(false);};
    const stopTasks=subscribeTasks((rows)=>{setTasks(rows);setBusy(false);},fail);
    const stopExecutions=subscribeAllExecutions(setExecutions,fail);
    return()=>{stopTasks();stopExecutions();};
  },[user?.uid]);
  useEffect(()=>{
    if(!user?.uid)return;
    const stops=(JSON.parse(programIds) as string[]).map((id)=>subscribeProgramSessions(id,(rows)=>setPrograms((old)=>({...old,[id]:rows})),
      ()=>setFailure('Certaines séances sont indisponibles.')));
    return()=>stops.forEach((stop)=>stop());
  },[programIds,user?.uid]);
  const entries=useMemo(()=>scheduledOccurrences(tasks,executions.filter((row)=>row.ownerId===user?.uid),programs,from,through),
    [tasks,executions,user?.uid,programs,from,through]);
  const groups=groupedOccurrences(entries);
  const validMove=!!move&&programDateIsValid(move.date)&&programTimeIsValid(move.time);
  const conflicts=validMove&&move?collisionCandidates(scheduledOccurrences(tasks,executions,programs,move.date,move.date),move.row,move.date,move.time):[];
  const original=move?.row.slotKey?move.row.task.calendarMoves?.[move.row.slotKey]:undefined;
  useEffect(()=>{
    if (taskId && initialDate && !busy) {
      const group=groups.find((item)=>item.task.id===taskId);
      if(group)setSelected(group.occurrences);
    }
  },[taskId,initialDate,busy]);
  const counted=entries.filter((row)=>row.state!=='cancelled');
  const completed=counted.filter((row)=>row.state==='done').length;

  function drill(day:string) {
    setParent({period,date});setPeriod('day');setCompact(false);setDate(day);
  }
  function drillWeek(day:string) {
    setParent({period,date});setPeriod('week');setDate(day);
  }
  function change(direction:number) {
    if(period==='month'){
      const month=dateKeyToDate(date);month.setDate(1);month.setMonth(month.getMonth()+direction);setDate(dateToKey(month));
    }else setDate(addDays(date,direction*(period==='week'?7:1)));
  }
  function open(row:CalendarOccurrence, act:boolean) {
    setSelected(undefined);
    if(row.sessionId){router.push({pathname:'/ProgramSessionsScreen',params:{taskId:row.task.id,sessionId:row.sessionId}});return;}
    if(!act&&row.executionId){router.push({pathname:'/reportDetail',params:{taskId:row.task.id,executionId:row.executionId}});return;}
    if(act&&row.task.trackingType==='execution'){
      router.push({pathname:'/TaskDetailParamScreen',params:{taskId:row.task.id,tab:'graphs',openExecution:'1',
        smartDate:row.date,...(row.plannedTime?{plannedTime:row.plannedTime}:{})}});return;
    }
    if(act){router.push(executionRoute(row.task,{openExecution:true,smartDate:row.date})as never);return;}
    router.push({pathname:'/TaskDetailParamScreen',params:{taskId:row.task.id}});
  }
  function beginMove(row:CalendarOccurrence) {
    setSelected(undefined);setConfirmed(false);setFeedback('');
    setMove({row,date:row.date<todayKey()?todayKey():row.date,time:row.time??'',reason:''});
  }
  async function saveMove(){
    if(!move||saving||!validMove||(conflicts.length&&!confirmed))return;
    setSaving(true);setFeedback('');
    try{
      await moveCalendarOccurrence(move.row,move.date,move.time,move.reason);
      setDate(move.date);setPeriod('day');setMove(undefined);
      setFeedback('Occurrence reprogrammée au '+formatHumanDate(move.date)+' à '+move.time+'.');
    }catch(error){setFeedback(error instanceof Error?error.message:'Impossible d’enregistrer le déplacement.');}
    finally{setSaving(false);}
  }
  const label=(row:CalendarOccurrence)=>[formatHumanDate(row.date),row.time||'Sans heure',stateCopy[row.state]].join(' · ');
  const whenIndex = (row:CalendarOccurrence,index:number)=>index===0||entries[index-1].date!==row.date;
  return <SafeAreaView style={styles.root} edges={['top','left','right']}>
    <View style={styles.header}>
      <FocusButton label="‹ Retour" onPress={()=>router.canGoBack()?router.back():router.replace('/(tabs)/journee' as never)} />
      <Text accessibilityRole="header" style={styles.title}>Mon calendrier</Text>
      <PinButton title="Mon calendrier" subtitle={periodLabel(date,period,from,through).split(' · ')[0]} params={{period,date}} liveParams={{period}} />
    </View>
    <ScrollView contentContainerStyle={styles.content}>
      {parent?<Pressable accessibilityRole="button" onPress={()=>{setPeriod(parent.period);setDate(parent.date);setParent(undefined);}}>
        <Text style={styles.crumb}>‹ {periodLabel(parent.date,parent.period,...occurrencePeriod(parent.date,parent.period))}</Text></Pressable>:null}
      <View style={styles.bar}>
        <View style={styles.seg}>{periods.map((entry)=><Pressable key={entry.id} accessibilityRole="button" accessibilityState={{selected:period===entry.id}}
          onPress={()=>{setPeriod(entry.id);setParent(undefined);}} style={[styles.segBtn,period===entry.id&&styles.segOn]}>
          <Text style={[styles.segText,period===entry.id&&styles.segTextOn]}>{entry.label}</Text></Pressable>)}</View>
        <View style={styles.nav}>
          <Pressable accessibilityRole="button" accessibilityLabel="Période précédente" onPress={()=>change(-1)} style={styles.ib}><Ionicons name="chevron-back" size={18} color={p.text} /></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Aujourd’hui" onPress={()=>{setDate(todayKey());setParent(undefined);}} style={[styles.ib,styles.todayBtn]}><Text style={styles.todayText}>Aujourd’hui</Text></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Période suivante" onPress={()=>change(1)} style={styles.ib}><Ionicons name="chevron-forward" size={18} color={p.text} /></Pressable>
        </View>
      </View>
      <View>
        <View style={styles.sumRow}>
          <Text style={styles.sumTitle}>{periodLabel(date,period,from,through)}</Text>
          <Text numberOfLines={1} style={styles.sumMeta}>· {counted.length} prévues · {completed} faites</Text>
          {period==='day'?<View style={styles.vt}>
            <Pressable accessibilityRole="button" accessibilityLabel="Compact" onPress={()=>setCompact(true)} style={[styles.vtBtn,compact&&styles.segOn]}><Ionicons name="albums-outline" size={15} color={compact?p.primaryText:p.textMuted} /></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Détaillé" onPress={()=>setCompact(false)} style={[styles.vtBtn,!compact&&styles.segOn]}><Ionicons name="list-outline" size={15} color={!compact?p.primaryText:p.textMuted} /></Pressable>
          </View>:null}
        </View>
        <View style={styles.track}><View style={[styles.fill,{width:`${counted.length?completed/counted.length*100:0}%`}]} /></View>
      </View>
      {!move&&feedback?<Text accessibilityLiveRegion="polite" style={styles.detail}>{feedback}</Text>:null}
      {failure?<Text accessibilityRole="alert" style={styles.detail}>{failure}</Text>:null}
      {busy?<Text style={styles.detail}>Chargement…</Text>:null}
      {!busy&&!entries.length?<Text style={styles.detail}>Aucun engagement sur cette période.</Text>:null}
      {period==='day'&&(compact?<DayCards groups={groups} onOpen={setSelected} />:<DayDetail rows={entries.filter((row)=>row.state!=='cancelled')} onOpen={setSelected} />)}
      {period==='week'?<WeekRows from={from} rows={entries} onDay={drill} />:null}
      {period==='month'?<MonthGrid from={from} through={through} rows={entries} onDay={drill} onWeek={drillWeek} />:null}
      {period==='day'?<DayBilanChip tasks={tasks} executions={executions.filter((row)=>row.ownerId===user?.uid)} programs={programs} date={from} />:null}
      {period!=='day'?<PeriodBilan tasks={tasks} executions={executions.filter((row)=>row.ownerId===user?.uid)} programs={programs} from={from} through={through} />:null}
    </ScrollView>
    <FocusDetails visible={!!selected} title={selected?.[0]?.task.title||'Occurrences'} onClose={()=>setSelected(undefined)}>
      {selected?.map((row)=><View key={row.id} style={styles.card}>
        <Text style={styles.heading}>{label(row)}</Text>
        <Text style={styles.detail}>{row.schedule==='fixed'?'Heure définie':row.schedule==='flexible'?'Heure flexible':'Sans heure précise'}</Text>
        <FocusButton label={row.executionId?'Voir le rapport':row.sessionId?'Ouvrir la séance':'Ouvrir la Ling'} onPress={()=>open(row,false)} />
        {row.slotKey&&row.task.calendarMoves?.[row.slotKey]?<Text style={styles.detail}>Initialement le {formatHumanDate(row.sourceDate)}{row.sourceTime?' à '+row.sourceTime:''}</Text>:null}
        {row.editable&&row.state==='pending'&&row.task.ownerId===user?.uid&&!row.task.groupId&&!row.task.sharedWithEmails?.length?
          <FocusButton label={row.time?'Reprogrammer ce créneau':'Choisir une heure'} onPress={()=>beginMove(row)} />:null}
        {!row.executionId&&!row.sessionId&&row.date===todayKey()&&row.state==='pending'?
          <FocusButton label="Ouvrir l’exécution" onPress={()=>open(row,true)} />:null}
      </View>)}
    </FocusDetails>
    <FocusDetails visible={!!move} title="Reprogrammer l’occurrence" onClose={()=>{if(!saving){setMove(undefined);setFeedback('');}}}>
      {move?<><View style={styles.card}>
        <Text style={styles.heading}>{move.row.task.title}</Text>
        <Text style={styles.detail}>Actuellement · {label(move.row)}</Text>
        {original?<Text style={styles.detail}>À l’origine · {formatHumanDate(original.sourceDate)} {original.sourceTime}</Text>:null}
      </View>
      <Text style={styles.detail}>Nouvelle date et heure</Text>
      <View style={styles.row}>
        <DateInput accessibilityLabel="Nouvelle date" style={styles.input} value={move.date} placeholderTextColor={p.textMuted}
          onChangeText={(date)=>{setMove({...move,date});setConfirmed(false);}} />
        <TimeInput accessibilityLabel="Nouvelle heure" style={styles.input} value={move.time} placeholderTextColor={p.textMuted}
          onChangeText={(time)=>{setMove({...move,time});setConfirmed(false);}} />
      </View>
      <Text style={styles.detail}>{move.row.schedule==='fixed'?'Horaire fixe · expliquez le changement.':'Le changement porte sur cette occurrence.'}</Text>
      <TextInput accessibilityLabel="Motif du déplacement" style={styles.input} value={move.reason} placeholder="Motif du déplacement" placeholderTextColor={p.textMuted}
        onChangeText={(reason)=>setMove({...move,reason})} />
      {validMove?<Text style={styles.detail}>{move.date!==move.row.date?'L’occurrence sera déplacée vers un autre jour. ':'L’occurrence reste au même jour. '}La réalisation reste à déclarer.</Text>:null}
      {conflicts.length?<View style={styles.card}><Text accessibilityRole="alert" style={styles.heading}>Conflit possible</Text>
        {conflicts.map((item)=><Text key={item.id} style={styles.detail}>{item.time} · {item.task.title}</Text>)}
        <FocusButton label={confirmed?'Conflit vérifié':'Maintenir malgré le conflit'} onPress={()=>setConfirmed(!confirmed)} />
      </View>:null}
      {feedback?<Text accessibilityRole="alert" style={styles.detail}>{feedback}</Text>:null}
      <FocusButton primary label={saving?'Enregistrement…':'Confirmer le déplacement'} disabled={saving||!validMove||
        move.row.schedule==='fixed'&&!move.reason.trim()||!!conflicts.length&&!confirmed} onPress={()=>void saveMove()} />
      </>:null}
    </FocusDetails>
  </SafeAreaView>;
}

const styles=StyleSheet.create({
 root:{flex:1,backgroundColor:p.background},
 header:{flexDirection:'row',alignItems:'center',gap:10,padding:13,borderBottomWidth:1,borderColor:p.border},
 title:{color:p.text,fontSize:23,fontWeight:'900',flex:1},
 content:{width:'100%',maxWidth:680,alignSelf:'center',padding:14,paddingBottom:35,gap:10},
 heading:{color:p.text,fontSize:16,fontWeight:'800'},
 detail:{color:p.textSecondary,fontSize:14,lineHeight:19},
 input:{flexGrow:1,minWidth:120,minHeight:46,borderWidth:1,borderColor:p.border,color:p.text,borderRadius:10,padding:10,fontSize:16},
 row:{flexDirection:'row',flexWrap:'wrap',gap:7},
 card:{padding:11,borderRadius:12,backgroundColor:p.surface,borderColor:p.border,borderWidth:1,gap:5,marginTop:4},
 crumb:{color:p.primary,fontSize:13,fontWeight:'800'},
 bar:{flexDirection:'row',alignItems:'center',gap:8},
 seg:{flexDirection:'row',backgroundColor:p.surface,borderColor:p.border,borderWidth:1,borderRadius:12,padding:3,gap:2},
 segBtn:{paddingVertical:6,paddingHorizontal:10,borderRadius:9},
 segOn:{backgroundColor:p.primary},
 segText:{color:p.textSecondary,fontSize:12.5,fontWeight:'700'},
 segTextOn:{color:p.primaryText},
 nav:{marginLeft:'auto',flexDirection:'row',gap:6,alignItems:'center'},
 ib:{minWidth:32,height:32,borderRadius:10,backgroundColor:p.surface,borderColor:p.border,borderWidth:1,alignItems:'center',justifyContent:'center'},
 todayBtn:{paddingHorizontal:10},
 todayText:{color:p.primary,fontSize:12,fontWeight:'800'},
 sumRow:{flexDirection:'row',alignItems:'center',gap:6},
 sumTitle:{color:p.text,fontSize:14.5,fontWeight:'800'},
 sumMeta:{color:p.textSecondary,fontSize:11.5,flex:1},
 vt:{flexDirection:'row',gap:4},
 vtBtn:{width:30,height:28,borderRadius:8,backgroundColor:p.surface,borderColor:p.border,borderWidth:1,alignItems:'center',justifyContent:'center'},
 track:{height:5,borderRadius:5,backgroundColor:p.surfaceSecondary,marginTop:7,overflow:'hidden'},
 fill:{height:5,backgroundColor:'#2E8B57'},
});
