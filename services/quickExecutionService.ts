import AsyncStorage from '@react-native-async-storage/async-storage';
import { collection, doc, getDocFromServer, getDocs, runTransaction, setDoc, writeBatch } from 'firebase/firestore';
import { requireDb } from '@/firebaseConfig';
import { requireCurrentUser } from '@/services/authService';
import { createTaskFromForm, createEmptyTaskForm, type Task } from '@/utils/types';
import { calculatePointageRhythm } from '@/utils/pointageChecklist';
import { focusReference } from '@/utils/trackingFocus';
import { dateToKey } from '@/utils/date';
import type { ProgramSessionV2 } from '@/utils/reformV2';
import { programDateIsValid } from '@/utils/reformV2';
import { quickChunk, quickFirstExecution, quickNumber, quickPointNames, quickTools, type QuickDraft } from '@/utils/quickExecution';

const prefix = (uid: string) => '@ling:outil:' + uid + ':';
const key = (uid: string, id: string) => prefix(uid) + id;
export const persistQuickDraft = (uid: string, draft: QuickDraft) => AsyncStorage.setItem(key(uid, draft.id), JSON.stringify(draft));
export const removeQuickDraft = (uid: string, id: string) => AsyncStorage.removeItem(key(uid, id));

export async function readQuickDraft(uid: string, id: string) {
  const raw = await AsyncStorage.getItem(key(uid, id));
  if (raw) return JSON.parse(raw) as QuickDraft;
  const snapshot = await getDocFromServer(doc(requireDb(), 'users', uid, 'quickResults', id));
  const result = snapshot.data();
  return result?.ownerId === uid && !result.activeTaskId ? result.draft as QuickDraft | undefined : undefined;
}
export async function readQuickDrafts(uid: string) {
  const keys = (await AsyncStorage.getAllKeys()).filter((item) => item.startsWith(prefix(uid)));
  if (!keys.length) return [];
  return (await AsyncStorage.multiGet(keys)).flatMap(([, raw]) => {
    try { return raw ? [JSON.parse(raw) as QuickDraft] : []; }
    catch { return []; }
  }).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function readSavedQuickResults(uid: string) {
  const rows = await getDocs(collection(requireDb(), 'users', uid, 'quickResults'));
  return rows.docs.flatMap((snapshot) => {
    const row = snapshot.data();
    return row.ownerId === uid && !row.activeTaskId && row.draft ? [row.draft as QuickDraft] : [];
  }).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function saveQuickResult(draft: QuickDraft) {
  const user = requireCurrentUser();
  const result = quickFirstExecution(draft);
  if (!result) throw new Error('Terminez la saisie pour enregistrer le résultat.');
  const ref = doc(requireDb(), 'users', user.uid, 'quickResults', draft.id);
  return setDoc(ref, { ownerId: user.uid, date: draft.date, draft: JSON.parse(JSON.stringify(draft)), savedAt: new Date().toISOString() }, { merge: true });
}

export async function activateQuickFollow(draft: QuickDraft, planOnly: boolean) {
  const user = requireCurrentUser();
  const db = requireDb();
  const result = planOnly ? undefined : quickFirstExecution(draft);
  if (!result && !planOnly) throw new Error(draft.calculated?.organisation==='multiple'&&!draft.calculated.title.trim()
    ? 'Donnez un titre à cette liste.' : 'Terminez la saisie avant d’activer le suivi.');
  const { title } = draft.follow;
  const checklist=draft.tool==='pointage'?draft.pointage:undefined;
  const valued=draft.tool==='pointage_calculation'?draft.valuedPointage:undefined;
  const rhythm=checklist?.rhythmTarget?.trim()?quickNumber(checklist.rhythmTarget):undefined;
  if(checklist?.rhythmTarget?.trim()&&(rhythm==null||rhythm<0))throw Error('Indiquez un rythme positif ou zéro.');
  if(checklist?.response==='three'){
    const options=draft.options.map((item)=>item.label.trim().toLocaleLowerCase('fr'));
    if(options.some((label)=>!label)||new Set(options).size!==options.length)throw Error('Donnez un intitulé distinct à chaque appréciation.');
  }
  const startDate = draft.follow.startDate || (draft.tool === 'rechute' && draft.action?.events?.length
    ? dateToKey(new Date(draft.action.events[0])) : draft.tool === 'program' && result ? draft.date : '');
  if (startDate && !programDateIsValid(startDate)) throw new Error('Indiquez une date valide au format AAAA-MM-JJ.');
  if ((planOnly || draft.follow.frequency !== 'once') && !startDate) throw new Error('Choisissez la date prévue.');
  const parsed = quickNumber(draft.follow.target);
  if (draft.follow.target.trim() && (parsed == null || parsed <= 0)) throw new Error('La cible doit être un nombre supérieur à zéro.');
  const calculated=draft.tool==='list_calculated'?draft.calculated:undefined;
  const target=calculated?.reference==='aucune'?0:parsed??0;
  const fieldCount = Math.max(1, ...draft.rows.map((row) => row.cells.length));
  const fields = Array.from({length:fieldCount},(_,i)=> ({
    id: 'col' + (i + 1),
    label: quickTools[draft.tool].fields[i] ?? 'Champ ' + (i + 1),
    type: 'text' as const,
    required: i === 0,
  }));
  if(calculated?.reference&&calculated.reference!=='aucune'&&target<=0)throw Error('Renseignez le montant de la référence.');
  const path = doc(db, 'tasks', 'outil-' + user.uid + '-' + draft.id);
  const first = doc(path, 'executions', 'premier-resultat');
  const saved = doc(db, 'users', user.uid, 'quickResults', draft.id);
  const action = draft.action;
  const trackingType = draft.tool === 'todo' ? 'pointage' : draft.tool;
  if (draft.tool === 'program' && (!draft.rows.length || draft.rows.length > 400)) throw new Error('Saisissez entre une et 400 séances.');
  if (draft.tool === 'rechute' && (action?.events?.length ?? 0) > 400) throw new Error('Activez le suivi pour conserver les prochains intervalles.');
  const programSessions: ProgramSessionV2[] = draft.tool === 'program' ? draft.rows.map((row,index) => {
    const completed = index === 0 && result;
    const clock = completed ? action?.clock : undefined;
    const time = (date: number) => new Date(date).toTimeString().slice(0,5);
    return {id:'rapide-'+(index+1),index:index+1,programTaskId:path.id,title:row.cells[0],
      objective:row.cells[1]??'',date:clock?dateToKey(new Date(clock.startedAt)):'',
      startTime:clock?time(clock.startedAt):'',endTime:clock?.endedAt?time(clock.endedAt):'',
      durationMinutes:clock?Math.round(clock.elapsed/60000):0,status:completed?'done':'planned',
      ...(completed?{actualStartAt:result.actualStartAt!,actualEndAt:result.actualEndAt!,observation:draft.comment.trim()}:{}),
      launchMode:'manual'};
  }) : [];
  const form = {
    ...createEmptyTaskForm(), title: title.trim() || action?.title?.trim() || draft.rows[0]?.cells[0] || quickTools[draft.tool].label,
    targetValue: String(target), trackingType, reportingFrequencyPreset: 'custom' as const,
    reportingFrequency: draft.follow.frequency, startDate, endDate: startDate && draft.follow.frequency === 'once' && !['program','rechute'].includes(trackingType) ? startDate : '',
    status: planOnly ? 'planned' as const : 'in_progress' as const,
    executionTime: '', executionPreciseTimeEnabled: false,
    valueUnit: valued?.unit.trim() || action?.unit?.trim() || (trackingType==='simple'?'min':trackingType==='chronometer'?'s':''),
    valueEntryMode: action?.mode === 'cumulative' ? 'cumulative_total' as const : 'realized' as const,
    ...(trackingType === 'simple' ? {intervalMode:'time' as const} : {}),
    ...(trackingType === 'chronocompta' ? {chronocomptaMinutes:String(quickChunk(action??{})??5)} : {}),
    listItems: draft.tool === 'list_calculated' ? quickPointNames(draft.rows).filter((name) => !name.includes(',')).join(', ') : '',
    pointageItems: JSON.stringify(quickPointNames(draft.rows)), pointageTarget: String(valued?target:draft.rows.length),
    pointageMode:checklist?.mode??'count',
    ...(checklist?{pointageRhythmTarget:String(rhythm??0),pointageRhythmPeriod:checklist.rhythmPeriod??'daily',
      requireJustificationOnLate:!!checklist.requireReason}:{}),
    pointageOptions: draft.options, pointageResponseMode: draft.tool === 'todo' ? 'check' as const : checklist?.response??'three' as const,
    pointageFollowMode: checklist?.followMode??valued?.followMode??'occurrence' as const,
    pointageAllowPartial:valued?.allowPartial,
    countingColumnsData: JSON.stringify(fields), countingPrimary: 'col1',
    countingSecondary: 'col2,col3', listeDevise: draft.currency,
    listType:calculated?.organisation==='multiple'?'multiple' as const:'single' as const,
    listeOrganisation:calculated?.organisation??'unique',
    listeReference:calculated?.reference??(target>0?'objectif' as const:'aucune' as const),
    listeGroupesAutorises:calculated?.groups??true,
  };
  const task: Task = { ...createTaskFromForm(form), id: path.id, ownerId: user.uid, quickOriginId: draft.id,
    ...(planOnly ? {quickPlannedRows:draft.rows,...(draft.cashierItems?{quickPlannedCashierItems:draft.cashierItems}:{})} : {}),
    quickDraftConfig: { currency: draft.currency, formula: draft.formula, options: draft.options, weights: draft.weights,
      view: draft.view, fieldOrder: draft.fieldOrder, hiddenFields: draft.hiddenFields } };
  if(valued)task.valueConfig.listItems=(draft.cashierItems??[]).map((item)=>item.product+' '+(item.originalTotal??item.total));
  const pointageRhythm=checklist&&result?calculatePointageRhythm(task,[],draft.date,result.pointageDelta):undefined;
  const requiresReason=!!checklist?.requireReason&&!!pointageRhythm&&pointageRhythm.target>pointageRhythm.actual;
  if(requiresReason&&!checklist?.reason?.trim())throw Error('Indiquez le motif du retard dans le résultat.');
  const execution = result ? {
    ...result,...(pointageRhythm?{pointageRhythm,justificationRequired:requiresReason,justification:requiresReason?checklist?.reason?.trim():undefined}:{}), id: first.id, taskId: task.id, ownerId: user.uid, ownerEmail: user.email,
    ownerDisplayName: user.displayName, createdAt: result.createdAt ?? draft.updatedAt, focusReference: focusReference(task), quickOriginId: draft.id,
  } : undefined;
  const clean = (value: unknown) => JSON.parse(JSON.stringify(value));
  const register = { ownerId: user.uid, date: draft.date, activeTaskId: task.id, draft, savedAt: new Date().toISOString(), planOnly };
  const children = programSessions.map((session) => ({reference:doc(path,'programSessions',session.id),value:session}));
  const events = draft.tool === 'rechute' ? action?.events ?? [] : [];
  const earlier = events.slice(0,-1).map((event,index) => {
    const reference = doc(path,'executions','intervalle-'+index);
    return {reference,value:{id:reference.id,taskId:task.id,ownerId:user.uid,date:dateToKey(new Date(event)),
      createdAt:new Date(event).toISOString(),trackingType:'rechute',value:index?0:1,status:index?'not_done':'done',relapseEvent:index?'relapse':'continue'}};
  });
  const check = (existing: Awaited<ReturnType<typeof getDocFromServer>>) => {
    if (!existing.exists()) return false;
    const row = existing.data() as { ownerId?: string; quickOriginId?: string };
    if (row.ownerId !== user.uid || row.quickOriginId !== draft.id) throw new Error('Cet identifiant est déjà utilisé.');
    return true;
  };
  if (typeof window !== 'undefined' && window.navigator.locks) {
    await window.navigator.locks.request('ling-activer:' + path.id, async () => {
      if (check(await getDocFromServer(path))) return;
      const batch = writeBatch(db);
      batch.set(path, clean(task));
      if (execution) batch.set(first, clean(execution));
      for (const {reference,value} of [...children,...earlier]) batch.set(reference,clean(value));
      batch.set(saved, clean(register), {merge:true});
      await batch.commit();
    });
  } else {
    await runTransaction(db, async (transaction) => {
      if (check(await transaction.get(path))) return;
      transaction.set(path, clean(task));
      if (execution) transaction.set(first, clean(execution));
      for (const {reference,value} of [...children,...earlier]) transaction.set(reference,clean(value));
      transaction.set(saved, clean(register), {merge:true});
    });
  }
  return { taskId: path.id, executionId: execution ? first.id : undefined };
}
