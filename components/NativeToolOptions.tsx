import {Ionicons} from '@expo/vector-icons';
import {useGlobalSearchParams,usePathname,useRouter} from 'expo-router';
import {useEffect,useState} from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';
import {FocusButton} from '@/components/FocusLayout';
import {toolIcon} from '@/components/ToolIcon';
import {subscribeTaskById,updateTaskFields} from '@/services/tasksService';
import {formatHumanDate,todayKey} from '@/utils/date';
import {getTrackingTypeLabel,type Task} from '@/utils/types';
import {activePalette as p} from '@/utils/activePalette';

/**
 * Barre des outils : ‹ Outils · ⚙ réglages · Terminer.
 * « Terminer » → rapport, puis « Suivre cela en Ling ? » (Oui = Ling, Non = archive).
 */
export function NativeToolOptions() {
 const {taskId}=useGlobalSearchParams<{taskId?:string}>();
 const path=usePathname(),router=useRouter();
 const [task,setTask]=useState<Task>();
 const [report,setReport]=useState(false);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 useEffect(()=>{setTask(undefined);setReport(false);if(!taskId)return;return subscribeTaskById(taskId,(row)=>setTask(row));},[taskId]);
 if(!task?.toolOnly||path==='/Parameters'||path==='/QuickToolsScreen')return null;
 const options=()=>router.push(task.trackingType==='program'?{pathname:'/ProgramCreateScreen',params:{taskId:task.id}}:{pathname:'/Parameters',params:{taskId:task.id,toolMode:'window'}} as never);
 async function archive(){
  setBusy(true);setError('');
  try{await updateTaskFields(task!.id,{archived:true});setReport(false);router.replace('/QuickToolsScreen');}
  catch(failure){setError(failure instanceof Error?failure.message:'Archivage impossible.');}
  finally{setBusy(false);}
 }
 return <>
  <View style={styles.bar}>
   <FocusButton label="‹ Outils" onPress={()=>router.replace('/QuickToolsScreen')} />
   <View style={{flex:1,flexDirection:'row',alignItems:'center',gap:8,minWidth:0}}>
    <Ionicons name={toolIcon(task.trackingType)} size={18} color={p.primary} />
    <Text numberOfLines={1} style={styles.title}>{task.title||getTrackingTypeLabel(task.trackingType)}</Text></View>
   <Pressable accessibilityRole="button" accessibilityLabel="Réglages" onPress={options} style={styles.gear}>
    <Ionicons name="settings-outline" size={20} color={p.primary} /></Pressable>
   <FocusButton primary label="Terminer" onPress={()=>setReport(true)} />
  </View>
  {report?<View style={styles.layer}>
   <Pressable accessibilityLabel="Fermer" style={styles.dim} onPress={()=>!busy&&setReport(false)} />
   <View style={styles.sheet}>
    <View style={styles.grab} />
    <Text style={styles.sheetTitle}>Rapport · {getTrackingTypeLabel(task.trackingType)}</Text>
    <Text style={styles.text}>{task.title} · {formatHumanDate(todayKey())}</Text>
    <Text style={styles.question}>Suivre cela en Ling ?</Text>
    <Text style={styles.text}>Une Ling vous permet de refaire cet outil régulièrement et de suivre vos progrès. Sinon, le résultat est rangé dans l’archive des outils.</Text>
    {error?<Text accessibilityRole="alert" style={[styles.text,{color:p.danger}]}>{error}</Text>:null}
    <FocusButton primary label="Oui, créer la Ling" disabled={busy} onPress={()=>{setReport(false);router.push({pathname:'/Parameters',params:{taskId:task.id,toolMode:'follow'}} as never);}} />
    <FocusButton label={busy?'Archivage…':'Non, archiver'} disabled={busy} onPress={()=>void archive()} />
   </View></View>:null}
 </>;
}
const styles=StyleSheet.create({
 bar:{flexDirection:'row',alignItems:'center',gap:8,padding:6,backgroundColor:p.background,borderBottomWidth:1,borderColor:p.border},
 title:{flexShrink:1,fontWeight:'800',fontSize:15,color:p.text},
 gear:{width:38,height:38,borderRadius:12,borderWidth:1,borderColor:p.border,backgroundColor:p.surface,alignItems:'center',justifyContent:'center'},
 layer:{position:'absolute',left:0,right:0,top:0,bottom:0,justifyContent:'flex-end',zIndex:50},
 dim:{position:'absolute',left:0,right:0,top:0,bottom:0,backgroundColor:'rgba(10,12,20,0.45)'},
 sheet:{backgroundColor:p.background,borderTopLeftRadius:22,borderTopRightRadius:22,padding:16,paddingBottom:24,gap:10,borderTopWidth:1,borderColor:p.border},
 grab:{width:42,height:4,borderRadius:9,backgroundColor:p.border,alignSelf:'center',marginBottom:4},
 sheetTitle:{fontSize:18,fontWeight:'900',color:p.text},
 question:{fontSize:16,fontWeight:'800',color:p.text,marginTop:6},
 text:{fontSize:13.5,color:p.textSecondary,lineHeight:19},
});
