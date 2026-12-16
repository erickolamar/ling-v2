import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';

import { requireCurrentUser } from '@/services/authService';
import { requireDb } from '@/firebaseConfig';
import { type Combination } from '@/utils/types';

function ownerId() {
  return requireCurrentUser().uid;
}

function asCombination(id: string, data: Record<string, unknown>): Combination {
  return {
    id,
    ownerId: String(data.ownerId ?? ''),
    name: String(data.name ?? ''),
    description: String(data.description ?? ''),
    memberIds: Array.isArray(data.memberIds)
      ? data.memberIds.map(String)
      : [],
    taskId: typeof data.taskId === 'string' ? data.taskId : undefined,
    relationMode: (data.relationMode as Combination['relationMode']) ?? 'independence',
    // Migration douce : anciennes combinaisons = une seule relation.
    relations: Array.isArray(data.relations) && data.relations.length ? (data.relations as Combination['relationMode'][]).map((r) => r as NonNullable<Combination['relationMode']>) : [((data.relationMode as Combination['relationMode']) ?? 'independence') as NonNullable<Combination['relationMode']>],
    sessionMode: (data.sessionMode as Combination['sessionMode']) ?? 'none',
    timerMode: data.timerMode === 'independent' ? 'independent' : 'fusion',
    timerLink: data.timerLink === 'manual' || data.timerLink === 'none' || data.timerLink === 'auto' ? data.timerLink : (data.timerMode === 'independent' ? 'none' : 'auto'),
    launchMode: data.launchMode === 'sequential' ? 'sequential' : 'simultaneous',
    formula: data.formula && typeof data.formula === 'object' ? (data.formula as Combination['formula']) : undefined,
    transformedFromId: typeof data.transformedFromId === 'string' ? data.transformedFromId : undefined,
    transformedAt: typeof data.transformedAt === 'string' ? data.transformedAt : undefined,
    hiddenIds: Array.isArray(data.hiddenIds) ? data.hiddenIds.map(String) : [],
    schemaVersion: Number(data.schemaVersion) || 1,
    primaryTaskId:
      typeof data.primaryTaskId === 'string' ? data.primaryTaskId : undefined,
    createdAt: String(data.createdAt ?? ''),
    updatedAt: String(data.updatedAt ?? ''),
  };
}

export function subscribeCombinations(
  onData: (combinations: Combination[]) => void,
  onError?: (error: Error) => void,
) {
  const firestore = requireDb();
  const ref = collection(firestore, 'combinations');
  const scoped = query(ref, where('ownerId', '==', ownerId()));
  return onSnapshot(
    scoped,
    (snapshot) => {
      const rows = snapshot.docs.map((item) =>
        asCombination(item.id, item.data() as Record<string, unknown>),
      );
      rows.sort((left, right) =>
        (right.updatedAt || right.createdAt).localeCompare(
          left.updatedAt || left.createdAt,
        ),
      );
      onData(rows);
    },
    (error) => onError?.(error),
  );
}

export function subscribeCombinationById(
  combinationId: string,
  onData: (combination: Combination | null) => void,
  onError?: (error: Error) => void,
) {
  const firestore = requireDb();
  return onSnapshot(
    doc(firestore, 'combinations', combinationId),
    (snapshot) => {
      onData(
        snapshot.exists()
          ? asCombination(
              snapshot.id,
              snapshot.data() as Record<string, unknown>,
            )
          : null,
      );
    },
    (error) => onError?.(error),
  );
}

export async function createCombination(input: {
  name: string;
  description?: string;
  memberIds: string[];
  primaryTaskId?: string;
  relationMode?: Combination['relationMode'];
  relations?: Combination['relations'];
  sessionMode?: 'none' | 'together' | 'successive';
  timerMode?: 'fusion' | 'independent';
  hiddenIds?: string[];
  formula?: Combination['formula'];
  transformedFromId?: string;
  transformedAt?: string;
}) {
  const name = input.name.trim();
  const memberIds = Array.from(new Set(input.memberIds.filter(Boolean)));
  if (!name) throw new Error('Le nom de la combinaison est obligatoire.');
  if (memberIds.length < 2) {
    throw new Error('Sélectionnez au moins deux Ling.');
  }
  const firestore = requireDb();
  if(input.primaryTaskId && !memberIds.includes(input.primaryTaskId))throw new Error('La Ling mère doit appartenir à la combinaison.');
  if(memberIds.length>200)throw new Error('Limitez cette combinaison à 200 Ling.');
  const now=new Date().toISOString();
  const start=new Date(),end=new Date();end.setFullYear(end.getFullYear()+1);
  const relations=input.relations?.length?Array.from(new Set(input.relations)):[input.relationMode??'independence'];const relationMode=relations[0],sessionMode=input.sessionMode??'none';
  const consultationOnly=relationMode==='independence'&&sessionMode==='none';
  const parent=doc(collection(firestore,'combinations')),task=doc(collection(firestore,'tasks'));
  const batch=writeBatch(firestore);
  batch.set(parent,{
    ownerId:ownerId(),name,description:(input.description??'').trim(),memberIds,
    ...(input.primaryTaskId?{primaryTaskId:input.primaryTaskId}:{}),
    ...(input.formula?{formula:input.formula}:{}),...(input.transformedFromId&&memberIds.includes(input.transformedFromId)?{transformedFromId:input.transformedFromId,transformedAt:input.transformedAt??now}:{}),relationMode,relations,sessionMode,timerMode:input.timerMode??'fusion',hiddenIds:(input.hiddenIds??[]).filter((id)=>memberIds.includes(id)),schemaVersion:2,taskId:task.id,createdAt:now,updatedAt:now,
  });
  batch.set(task,{
    ownerId:ownerId(),title:name,description:(input.description??'').trim(),
    startDate:start.toISOString().slice(0,10),startTime:'00:00',endDate:end.toISOString().slice(0,10),
    executionTime:consultationOnly?'':'08:00',targetValue:consultationOnly?0:1,reminders:consultationOnly?[]:['08:00'],subGoals:[],
    reporting:{frequency:consultationOnly?'once':'daily',notes:''},trackingType:'combination',consultationOnly,
    valueConfig:{durationDays:365,simpleStartValue:0,objectiveMode:'achieve'},status:'in_progress',engagementState:'active',
    suspensions:[],scheduleWindows:[],appearance:{mode:'auto'},combinationId:parent.id,
    ...(input.primaryTaskId?{combinationPrimaryTaskId:input.primaryTaskId}:{}),combinationMemberIds:memberIds,pinned:false,createdAt:now,
  });
  (input.hiddenIds??[]).filter((id)=>memberIds.includes(id)).forEach((id)=>batch.update(doc(firestore,'tasks',id),{hidden:true}));
  memberIds.forEach((taskId,index)=>{
    batch.set(doc(parent,'members',taskId),{id:taskId,combinationId:parent.id,taskId,role:taskId===input.primaryTaskId?'primary':'member',required:true,order:index});
    const target=relationMode!=='independence'&&input.primaryTaskId&&taskId!==input.primaryTaskId?input.primaryTaskId:undefined;
    batch.set(doc(parent,'relations','rel-'+taskId),{id:'rel-'+taskId,combinationId:parent.id,sourceTaskId:taskId,...(target?{targetTaskId:target}:{}),type:relationMode,version:1,...(relationMode==='performance'?{eventMode:'end'}:{})});
  });
  await batch.commit();
  return parent.id;
}

export async function getCombinationByTaskId(taskId: string): Promise<Combination | null> {
  const firestore = requireDb();
  const snapshot = await getDocs(query(collection(firestore, 'combinations'), where('taskId', '==', taskId)));
  const match = snapshot.docs[0];
  return match ? asCombination(match.id, match.data()) : null;
}

export async function detachCombinationMember(combinationId: string, taskId: string): Promise<void> {
  const firestore = requireDb();
  const snapshot = await getDoc(doc(firestore, 'combinations', combinationId));
  if (!snapshot.exists()) throw new Error('Combinaison introuvable.');
  const memberIds = (snapshot.data().memberIds as string[] | undefined) ?? [];
  const next = memberIds.filter((id) => id !== taskId);
  if (!next.length) {
    throw new Error('Détachez d’abord une autre Ling ou supprimez la combinaison.');
  }
  await updateCombination(combinationId, { memberIds: next });
}

export async function updateCombination(
  combinationId: string,
  patch: Partial<Pick<Combination, 'name' | 'description' | 'memberIds' | 'relationMode' | 'relations' | 'formula' | 'transformedFromId' | 'transformedAt' | 'primaryTaskId' | 'timerMode' | 'timerLink' | 'launchMode' | 'hiddenIds'>>,
) {
  const firestore = requireDb();
  const next: Record<string, unknown> = {
    updatedAt: new Date().toISOString(),
  };
  if (typeof patch.name === 'string') {
    if (!patch.name.trim()) throw new Error('Le nom est obligatoire.');
    next.name = patch.name.trim();
  }
  if (typeof patch.description === 'string') {
    next.description = patch.description.trim();
  }
  if (patch.memberIds) {
    const memberIds = Array.from(new Set(patch.memberIds.filter(Boolean)));
    if (memberIds.length < 1) {
      throw new Error('Une combinaison doit contenir au moins une Ling.');
    }
    next.memberIds = memberIds;
  }
  if (patch.relations?.length) { next.relations = Array.from(new Set(patch.relations)); next.relationMode = patch.relations[0]; }
  else if (patch.relationMode) { next.relationMode = patch.relationMode; next.relations = [patch.relationMode]; }
  if (patch.formula) next.formula = patch.formula;
  if (patch.transformedFromId && patch.transformedAt) { next.transformedFromId = patch.transformedFromId; next.transformedAt = patch.transformedAt; }
  if (typeof patch.primaryTaskId === 'string') next.primaryTaskId = patch.primaryTaskId;
  if (patch.timerMode) next.timerMode = patch.timerMode;
  if (patch.timerLink) { next.timerLink = patch.timerLink; next.timerMode = patch.timerLink === 'none' ? 'independent' : 'fusion'; }
  if (patch.launchMode) next.launchMode = patch.launchMode;
  if (patch.hiddenIds) next.hiddenIds = patch.hiddenIds;
  await updateDoc(doc(firestore, 'combinations', combinationId), next);
  if (patch.hiddenIds && patch.memberIds) {
    for (const id of patch.memberIds) await updateDoc(doc(firestore, 'tasks', id), { hidden: patch.hiddenIds.includes(id) });
  }

  const combinationSnapshot = await getDoc(
    doc(firestore, 'combinations', combinationId),
  );
  const taskId = combinationSnapshot.data()?.taskId;
  if (typeof taskId === 'string' && taskId) {
    const taskPatch: Record<string, unknown> = {};
    if (typeof next.name === 'string') taskPatch.title = next.name;
    if (typeof next.description === 'string') taskPatch.description = next.description;
    if (Array.isArray(next.memberIds)) taskPatch.combinationMemberIds = next.memberIds;
    if (Object.keys(taskPatch).length > 0) {
      await updateDoc(doc(firestore, 'tasks', taskId), taskPatch);
    }
  }
}

export async function deleteCombination(combinationId: string) {
  const firestore = requireDb();
  const combinationSnapshot = await getDoc(
    doc(firestore, 'combinations', combinationId),
  );
  const taskId = combinationSnapshot.data()?.taskId;
  if (typeof taskId === 'string' && taskId) {
    await deleteDoc(doc(firestore, 'tasks', taskId));
  }
  await deleteDoc(doc(firestore, 'combinations', combinationId));
}
