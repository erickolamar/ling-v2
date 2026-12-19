import {Ionicons} from '@expo/vector-icons';
import {useGlobalSearchParams,useRouter} from 'expo-router';
import {useEffect,useRef,useState} from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';
import {FocusButton} from '@/components/FocusLayout';
import {toolIcon} from '@/components/ToolIcon';
import {deleteTask,subscribeTaskById,updateTaskFields} from '@/services/tasksService';
import {formatHumanDate,todayKey} from '@/utils/date';
import {getTrackingTypeLabel,type Task} from '@/utils/types';
import {activePalette as p} from '@/utils/activePalette';

/**
 * Outils : la fenêtre d'exécution est exactement celle de la Ling (aucune barre en plus).
 * À la fermeture, on demande ce qu'on en fait :
 *  - « Garder comme Ling » → parcours de paramétrage unique, prérempli par ce qui a été touché ;
 *  - « Garder le résultat seulement » → archive des outils ;
 *  - « Supprimer ».
 */
export function NativeToolOptions() {
 const {taskId}=useGlobalSearchParams<{taskId?:string}>();
 const router=useRouter();
 const [task,setTask]=useState<Task>();
 const [ask,setAsk]=useState<Task>();
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const open=useRef<Task|undefined>(undefined);
 useEffect(()=>{setTask(undefined);if(!taskId)return;return subscribeTaskById(taskId,(row)=>setTask(row));},[taskId]);
 useEffect(()=>{
  if(task?.toolOnly&&!task.archived&&task.id===taskId){open.current=task;return;}
  if(open.current&&taskId!==open.current.id){setAsk(open.current);setError('');open.current=undefined;}
 },[task,taskId]);
 if(!ask)return null;
 const close=()=>{if(!busy)setAsk(undefined);};
 async function run(action:()=>Promise<void>,fail:string){
  setBusy(true);setError('');
  try{await action();setAsk(undefined);}
  catch(failure){setError(failure instanceof Error?failure.message:fail);}
  finally{setBusy(false);}
 }
 return <View style={styles.layer}>
  <Pressable accessibilityLabel="Fermer" style={styles.dim} onPress={close} />
  <View style={styles.sheet}>
   <View style={styles.grab} />
   <View style={{flexDirection:'row',alignItems:'center',gap:8}}>
    <Ionicons name={toolIcon(ask.trackingType)} size={18} color={p.primary} />
    <Text numberOfLines={1} style={styles.sheetTitle}>{ask.title||getTrackingTypeLabel(ask.trackingType)}</Text></View>
   <Text style={styles.question}>Que veux-tu en faire ?</Text>
   <Text style={styles.text}>{formatHumanDate(todayKey())} · Ce que tu as réglé pendant l’exécution préremplira le paramétrage.</Text>
   {error?<Text accessibilityRole="alert" style={[styles.text,{color:p.danger}]}>{error}</Text>:null}
   <FocusButton primary label="Garder comme Ling" disabled={busy}
    onPress={()=>{const id=ask.id;setAsk(undefined);router.push({pathname:'/LingWizardScreen',params:{taskId:id,mode:'follow'}} as never);}} />
   <View style={{flexDirection:'row',gap:8}}>
    <View style={{flex:1}}><FocusButton label={busy?'…':'Garder le résultat'} disabled={busy}
     onPress={()=>void run(()=>updateTaskFields(ask.id,{archived:true}).then(()=>undefined),'Archivage impossible.')} /></View>
    <View style={{flex:1}}><FocusButton label="Supprimer" disabled={busy}
     onPress={()=>void run(()=>deleteTask(ask.id).then(()=>undefined),'Suppression impossible.')} /></View>
   </View>
  </View></View>;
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
