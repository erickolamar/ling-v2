import { useGlobalSearchParams, usePathname, useRouter } from 'expo-router';
import { useEffect,useState } from 'react';
import { View } from 'react-native';
import { FocusButton } from '@/components/FocusLayout';
import { subscribeTaskById } from '@/services/tasksService';
import type {Task} from '@/utils/types';

import { activePalette } from '@/utils/activePalette';
export function NativeToolOptions() {
 const {taskId}=useGlobalSearchParams<{taskId?:string}>();
 const path=usePathname(),router=useRouter();
 const [task,setTask]=useState<Task>();
 useEffect(()=>{setTask(undefined);if(!taskId)return;return subscribeTaskById(taskId,(row)=>setTask(row));},[taskId]);
 if(!task?.toolOnly||path==='/Parameters')return null;
 return <View style={{flexDirection:'row',gap:8,padding:6,backgroundColor:activePalette.background}}>
   <FocusButton label="Mes outils" onPress={()=>router.replace('/QuickToolsScreen')} />
   <FocusButton label="Options" onPress={()=>router.push(task.trackingType==='program'?{pathname:'/ProgramCreateScreen',params:{taskId:task.id}}:{pathname:'/Parameters',params:{taskId:task.id,toolMode:'window'}})} />
   <FocusButton label="Suivre cette Ling" onPress={()=>router.push({pathname:'/Parameters',params:{taskId:task.id,toolMode:'follow'}})} />
 </View>;
}

