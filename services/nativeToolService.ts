import { doc, setDoc } from 'firebase/firestore';
import { requireDb } from '@/firebaseConfig';
import { requireCurrentUser } from '@/services/authService';
import { createEmptyTaskForm, createTaskFromForm, getTrackingTypeLabel, type TrackingType } from '@/utils/types';

export async function createNativeTool(type:TrackingType) {
  const user=requireCurrentUser();
  const form=createEmptyTaskForm();
  form.trackingType=type;form.title=getTrackingTypeLabel(type);
  form.targetValue='0';form.executionTime='';form.pointageTarget='0';
  if(type==='simple')form.intervalMode='time';
  const reference=doc(requireDb(),'tasks','outil-natif-'+user.uid+'-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,7));
  const task={...createTaskFromForm(form),id:reference.id,ownerId:user.uid,toolOnly:true};
  await setDoc(reference,JSON.parse(JSON.stringify(task)));
  return task;
}

