import { useLocalSearchParams, useRouter } from 'expo-router';
import { DateInput, TimeInput } from '@/components/kit/DateTimeInput';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FocusButton, FocusDetails } from '@/components/FocusLayout';
import { useAuth } from '@/providers/AuthProvider';
import { activateQuickFollow, persistQuickDraft, readQuickDraft, removeQuickDraft, saveQuickResult } from '@/services/quickExecutionService';
import { activePalette as p } from '@/utils/activePalette';
import { programTimeIsValid } from '@/utils/reformV2';
import { todayKey, dateToKey } from '@/utils/date';
import { newQuickDraft, parseQuickLines, quickChunk, quickClockText, quickElapsed, quickFirstExecution, quickNumber, quickTools,
  isQuickList, type QuickAction, type QuickDraft, type QuickTool } from '@/utils/quickExecution';

const uid = () => Math.random().toString(36).slice(2,10) + Date.now().toString(36);
const numeral = new Intl.NumberFormat('fr-FR', {maximumFractionDigits:2});
type Panel = 'options' | 'import' | 'result' | 'follow' | 'interval' | 'chunk';

export default function QuickDirectScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const params = useLocalSearchParams<{tool?: string; id?: string}>();
  const tool = params.tool && Object.hasOwn(quickTools,params.tool) && !isQuickList(params.tool as QuickTool)
    ? params.tool as QuickTool : 'valeur_simple';
  const [draft,setDraft] = useState(() => newQuickDraft(params.id || uid(),tool,todayKey()));
  const [ready,setReady] = useState(!params.id);
  const [time,setTime] = useState(Date.now);
  const [panel,setPanel] = useState<Panel>();
  const [message,setMessage] = useState('');
  const [saved,setSaved] = useState(false);
  const [busy,setBusy] = useState(false);
  const [adjustment,setAdjustment]=useState('');
  const [planning,setPlanning] = useState(false);
  const lock = useRef(false);
  const action = draft.action ?? {};
  const clock = action.clock;
  const events = action.events ?? [];
  const timed = ['chronometer','chronocompta','simple','program'].includes(draft.tool);
  const list = draft.tool === 'todo' || draft.tool === 'program';
  const pausedAllowed = draft.tool !== 'simple' && draft.tool !== 'program';
  const active = clock?.runningSince != null;
  const chunk = quickChunk(action);
  const elapsed = Math.floor(quickElapsed(clock,time)/1000);
  const hits = chunk ? Math.floor(elapsed / (chunk*60)) : 0;
  const checked = draft.rows.filter((row)=>row.answer==='done'||row.answer==='validated').length;

  useEffect(() => {
    if(!params.id || !user?.uid)return;
    let mounted=true;
    void readQuickDraft(user.uid,params.id).then((loaded) => {
      if(!mounted)return;
      if(loaded)setDraft(loaded);
      else setMessage('Ce brouillon est introuvable.');
      setReady(true);
    }).catch(()=>{if(mounted)setMessage('Impossible de retrouver cette saisie.');});
    return ()=>{mounted=false;};
  },[params.id,user?.uid]);

  useEffect(()=>{
    if(!active && !(draft.tool==='rechute'&&events.length))return;
    const timer=setInterval(()=>setTime(Date.now()),500);
    return()=>clearInterval(timer);
  },[active,draft.tool,events.length]);

  function change(edit:(value:QuickDraft)=>QuickDraft) {
    setDraft((old)=>({...edit(old),updatedAt:new Date().toISOString()}));
    setSaved(false);
    setMessage('');
  }
  useEffect(()=>{
    if(ready && user?.uid && (draft.action || draft.pending || draft.rows.length || draft.preview || draft.comment || draft.follow.title)) {
      void persistQuickDraft(user.uid,draft).catch(()=>setMessage('Le brouillon n’a pas pu être enregistré sur cet appareil.'));
    }
  },[draft,ready,user?.uid]);

  function setAction(patch:Partial<QuickAction>) {change((old)=>({...old,action:{...old.action,...patch}}));}
  function start() {
    if(draft.tool==='chronocompta'&&!chunk){setMessage('Indiquez un palier entre 1 et 1 440 minutes.');return;}
    const now=Date.now();setTime(now);
    change((old)=>({...old,date:clock ? old.date : dateToKey(new Date(now)),action:{...old.action,
      clock:clock?{...clock,runningSince:now}:{startedAt:now,runningSince:now,elapsed:0}}}));
  }
  function stop(final:boolean) {
    if(!clock)return;
    const now=Date.now();setTime(now);
    setAction({clock:{...clock,elapsed:quickElapsed(clock,now),runningSince:null,...(final?{endedAt:now}:{})}});
    if(final)setPanel('result');
  }
  function addRows(text:string, imported:boolean) {
    const lines=parseQuickLines(text).filter((row)=>row[0]);
    if(!lines.length)return;
    change((old)=>({...old, ...imported?{preview:''}:{pending:''}, rows:[...old.rows,...lines.map((cells)=>({id:uid(),cells}))]}));
    if(imported)setPanel(undefined);
  }
  function correctInterval() {
    if(!clock?.endedAt||!programTimeIsValid(adjustment)){setMessage('Indiquez une heure au format HH:MM.');return;}
    const corrected=new Date(clock.startedAt);
    corrected.setHours(Number(adjustment.slice(0,2)),Number(adjustment.slice(3)),0,0);
    if(corrected.getTime()>=clock.endedAt){setMessage('Le début doit précéder la fin.');return;}
    setAction({clock:{...clock,startedAt:corrected.getTime(),elapsed:clock.endedAt-corrected.getTime()}});
    setPanel('result');
  }
  function measure(mode:'absolute'|'cumulative') {
    const number=quickNumber(draft.pending);
    if(number==null){setMessage('Saisissez une valeur valide.');return;}
    change((old)=>({...old,pending:'',action:{...old.action,mode,measure:mode==='cumulative'?(old.action?.measure??0)+number:number}}));
  }
  function stampRelapse() {
    const now=Date.now();setTime(now);
    change((old)=>({...old,date:dateToKey(new Date(now)),action:{...old.action,events:[...(old.action?.events??[]),now]}}));
  }
  async function leave() {
    if(ready&&user?.uid&&(draft.action||draft.rows.length||draft.pending))await persistQuickDraft(user.uid,draft);
    router.replace('/QuickToolsScreen');
  }
  async function save(activate:boolean) {
    if(!user?.uid||lock.current)return;
    lock.current=true;setBusy(true);setMessage('');
    try{
      if(activate){
        const result=await activateQuickFollow(draft,planning);
        await removeQuickDraft(user.uid,draft.id);
        if(draft.tool==='program')router.replace({pathname:'/ProgramSessionsScreen',params:{taskId:result.taskId,...(result.executionId?{reportSessionId:'rapide-1'}:{})}});
        else if(result.executionId)router.replace({pathname:'/reportDetail',params:{taskId:result.taskId,executionId:result.executionId}});
        else router.replace({pathname:'/TaskDetailParamScreen',params:{taskId:result.taskId}});
      }else{await saveQuickResult(draft);setSaved(true);}
    }catch(error){setMessage(error instanceof Error?error.message:'Impossible d’enregistrer. Réessayez.');}
    finally{setBusy(false);lock.current=false;}
  }
  function openFollow(planOnly:boolean) {
    setPlanning(planOnly);
    if(!draft.follow.title&&action.title)change((old)=>({...old,follow:{...old.follow,title:action.title??''}}));
    setPanel('follow');
  }
  const field=(label:string,value:string,onChangeText:(value:string)=>void,placeholder?:string,multi=false)=>
    placeholder==='AAAA-MM-JJ' ? <DateInput accessibilityLabel={label} style={styles.input} value={value} onChangeText={onChangeText} />
    : placeholder==='HH:MM' ? <TimeInput accessibilityLabel={label} style={styles.input} value={value} onChangeText={onChangeText} />
    : <TextInput accessibilityLabel={label} style={[styles.input,multi&&styles.multiline]} value={value} onChangeText={onChangeText}
      placeholder={placeholder} placeholderTextColor={p.textMuted} multiline={multi} />;
  const follow=(key:keyof QuickDraft['follow'],value:string)=>change((old)=>({...old,follow:{...old.follow,[key]:value}}));
  const selected=quickTools[draft.tool];
  const isProgram = draft.tool==='program';
  const isTodo=draft.tool==='todo';
  const latest=events.at(-1);
  const readyResult=!!quickFirstExecution(draft);
  const value=draft.tool==='valeur_simple' ? action.measure==null?'—':numeral.format(action.measure)+(action.unit?' '+action.unit:'')
    : draft.tool==='execution' ? action.answer==='done'?'Fait':action.answer==='not_done'?'Non fait':'À déclarer'
    : isTodo ? checked+' / '+draft.rows.length
    : timed ? quickClockText(elapsed)
    : latest ? quickClockText(Math.floor(Math.max(0,time-latest)/1000)) : 'Prêt à commencer';
  const hero=<View style={styles.hero}>
    <Text style={styles.detail}>{isProgram?draft.rows[0]?.cells[0]||'Première séance':selected.short}</Text>
    <Text accessibilityLiveRegion={timed?'none':'polite'} style={styles.value}>{value}</Text>
    {draft.tool==='chronocompta'&&chunk?<Text style={styles.detail}>{hits} palier(s) complet(s) · prochain à {quickClockText(Math.round((hits+1)*chunk*60))}</Text>:null}
    {draft.tool==='rechute'&&latest?<Text style={styles.detail}>Depuis {new Date(latest).toLocaleString('fr-FR')} · {events.length-1} rechute(s)</Text>:null}
    {isTodo?<Text style={styles.detail}>Actions réalisées · {action.workMode==='workflow'?'Workflow':action.workMode==='planned'?'Planifiée':'Simple'}</Text>:null}
  </View>;

  return <SafeAreaView edges={['top','left','right','bottom']} style={styles.root}>
    <View style={styles.header}>
      <FocusButton label="‹ Mes outils" onPress={()=>void leave().catch(()=>setMessage('Le brouillon reste ouvert.'))} />
      <Text style={styles.title} accessibilityRole="header">{selected.label}</Text>
      <FocusButton label="Options" onPress={()=>{setPanel('options');setMessage('');}} />
    </View>
    <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
      {ready ? <>{hero}
        {draft.tool==='valeur_simple'?<>
          {field('Valeur',draft.pending,(pending)=>change((old)=>({...old,pending})),'Ex. 25 000')}
          <View style={styles.actions}>
            <FocusButton primary label="Ajouter" onPress={()=>measure('cumulative')} />
            <FocusButton label="Valeur actuelle" onPress={()=>measure('absolute')} />
          </View>
        </>:null}
        {draft.tool==='execution'?<>
          {field('Action',action.title??'',(title)=>setAction({title}),'Ex. Faire du sport')}
          <View style={styles.actions}>
            <FocusButton primary={action.answer!=='not_done'} label="Fait" onPress={()=>setAction({answer:'done'})} />
            <FocusButton primary={action.answer==='not_done'} label="Non fait" onPress={()=>setAction({answer:'not_done'})} />
          </View>
        </>:null}
        {list?<>{field(isProgram?'Nouvelle séance':'Nouvelle action',draft.pending,(pending)=>change((old)=>({...old,pending})),
          isProgram?'Séance | objectif':'Action | responsable | date')}
          <View style={styles.actions}>
            <FocusButton label={isProgram?'Ajouter la séance':'Ajouter l’action'} disabled={!draft.pending.trim()} onPress={()=>addRows(draft.pending,false)} />
            <FocusButton label="Coller une liste" onPress={()=>setPanel('import')} />
          </View>
          {draft.rows.map((row,index)=><View key={row.id} style={styles.card}>
            <Text style={styles.heading}>{row.cells[0]}</Text>
            {row.cells.length>1?<Text style={styles.detail}>{row.cells.slice(1).filter(Boolean).join(' · ')}</Text>:null}
            {isTodo?<FocusButton label={row.answer==='validated'?'Validée':row.answer==='done'?'Fait':row.answer==='progress'?'En cours':'À faire'} onPress={()=>{
              const states=action.workMode==='workflow'?['','progress','done','validated']:['','done'];
              const answer=states[(states.indexOf(row.answer??'')+1)%states.length];
              change((old)=>({...old,rows:old.rows.map((item)=>item.id===row.id?{...item,answer}:item)}));
            }} />:index===0&&!clock?<FocusButton primary label="Lancer la séance" onPress={start} />:null}
          </View>)}
        </>:null}
        {draft.tool==='chronocompta'&&!clock?field('Palier en minutes',action.chunkMinutes??'5',(chunkMinutes)=>setAction({chunkMinutes})):null}
        {timed&&(!isProgram||!!clock)&&!clock?.endedAt?<View style={styles.actions}>
          {active?<>{pausedAllowed?<FocusButton label="Pause" onPress={()=>stop(false)} />:null}
            <FocusButton primary label={isProgram?'Terminer la séance':'Terminer'} onPress={()=>stop(true)} /></>
          :<><FocusButton primary label={clock?'Reprendre':'Démarrer'} onPress={start} />
            {clock?<FocusButton label="Terminer" onPress={()=>stop(true)} />:null}</>}
        </View>:null}
        {draft.tool==='rechute'?<>
          <FocusButton primary label={latest?'Enregistrer une rechute':'Commencer'} onPress={stampRelapse} />
          {events.length>1?<View style={styles.card}><Text style={styles.heading}>Intervalles terminés</Text>
            {events.slice(1).map((end,index)=><Text key={index} style={styles.detail}>{new Date(end).toLocaleDateString('fr-FR')} · {quickClockText(Math.floor((end-events[index])/1000))}</Text>)}</View>:null}
        </>:null}
        {!panel&&message?<Text accessibilityRole="alert" style={styles.warning}>{message}</Text>:null}
      </>:<Text style={styles.detail}>{message||'Chargement du brouillon…'}</Text>}
    </ScrollView>
    {ready&&(readyResult||draft.tool==='execution'||(isProgram&&draft.rows.length>0))?<View style={styles.footer}>
      {readyResult?<FocusButton primary label="Voir le résultat" onPress={()=>setPanel('result')} />:null}
      {draft.tool==='execution'||(isProgram&&!clock)?<FocusButton label="Planifier" onPress={()=>openFollow(true)} />:null}
    </View>:null}
    <FocusDetails visible={!!panel} title={panel==='result'?'Mon résultat':panel==='follow'?'Activer ma Ling':panel==='import'?'Coller une liste':panel==='interval'?'Corriger le début':panel==='chunk'?'Changer le palier':'Options'} onClose={()=>{setPanel(undefined);setMessage('');}}>
      {panel==='options'?<>
        {field('Nom facultatif',action.title??'',(title)=>setAction({title}),'Donner un nom')}
        {draft.tool==='valeur_simple'?field('Unité',action.unit??'',(unit)=>setAction({unit}),'FCFA, km, pages…'):null}
        {draft.tool==='chronocompta'&&clock?<FocusButton label="Modifier le palier" onPress={()=>{setAdjustment(String(chunk??5));setPanel('chunk');}} />:null}
        {isTodo?<View style={styles.actions}>{(['simple','planned','workflow'] as const).map((workMode)=><FocusButton key={workMode}
          label={workMode==='planned'?'Planifiée':workMode==='workflow'?'Workflow':'Simple'} primary={(action.workMode??'simple')===workMode} onPress={()=>setAction({workMode})} />)}</View>:null}
      </>:null}
      {panel==='import'?<>
        {field('Aperçu de la liste',draft.preview,(preview)=>change((old)=>({...old,preview})),
          isProgram?'Séance | objectif':'Action | responsable | date',true)}
        <FocusButton primary label="Insérer les lignes" disabled={!draft.preview.trim()} onPress={()=>addRows(draft.preview,true)} />
      </>:null}
      {panel==='result'?<>
        {hero}
        {clock?.endedAt&&draft.tool==='simple'?<>
          <Text style={styles.detail}>De {new Date(clock.startedAt).toLocaleTimeString('fr-FR')} à {new Date(clock.endedAt).toLocaleTimeString('fr-FR')}</Text>
          <FocusButton label="Corriger l’heure de début" onPress={()=>{setAdjustment(new Date(clock.startedAt).toTimeString().slice(0,5));setPanel('interval');}} />
        </>:null}
        {field('Observation',draft.comment,(comment)=>change((old)=>({...old,comment})),'Ajouter une observation',true)}
        <FocusButton primary label={saved?'Résultat enregistré':'Enregistrer le résultat'} disabled={busy||saved||!readyResult} onPress={()=>void save(false)} />
        <FocusButton label="Activer le suivi" disabled={busy||!readyResult} onPress={()=>openFollow(false)} />
        {saved?<FocusButton label="Terminer" onPress={()=>void leave()} />:null}
      </>:null}
      {panel==='interval'?<>
        {field('Heure réelle de début',adjustment,setAdjustment,'HH:MM')}
        <FocusButton primary label="Recalculer la durée" onPress={correctInterval} />
      </>:null}
      {panel==='chunk'?<>
        <Text style={styles.detail}>Le nouveau palier s’applique à toute la durée de ce chronocomptage.</Text>
        {field('Nouveau palier en minutes',adjustment,setAdjustment)}
        <FocusButton primary label="Confirmer et recalculer" disabled={!quickChunk({chunkMinutes:adjustment})} onPress={()=>{setAction({chunkMinutes:adjustment});setPanel(undefined);}} />
      </>:null}
      {panel==='follow'?<>
        {planning?<Text style={styles.detail}>Préparez la prochaine occurrence.</Text>:hero}
        {field('Nom du suivi',draft.follow.title,(title)=>follow('title',title),'Facultatif')}
        <Text style={styles.detail}>{isProgram?'Date du programme':'Date de début'}</Text>
        {field('Date de début',draft.follow.startDate,(date)=>follow('startDate',date),'AAAA-MM-JJ')}
        {!isProgram?<View style={styles.actions}>{[{id:'once',label:'Une fois'},{id:'daily',label:'Tous les jours'},{id:'weekly',label:'Chaque semaine'}].map((entry)=>
          <FocusButton key={entry.id} label={entry.label} primary={draft.follow.frequency===entry.id} onPress={()=>follow('frequency',entry.id)} />)}</View>:null}
        {draft.tool!=='execution'&&!isProgram?field('Objectif facultatif',draft.follow.target,(target)=>follow('target',target),'Valeur cible'):null}
        <FocusButton primary label={planning?'Enregistrer la planification':'Activer ma Ling'} disabled={busy} onPress={()=>void save(true)} />
      </>:null}
      {panel&&message?<Text accessibilityRole="alert" style={styles.warning}>{message}</Text>:null}
    </FocusDetails>
  </SafeAreaView>;
}

const styles=StyleSheet.create({
  root:{flex:1,backgroundColor:p.background},
  header:{flexDirection:'row',alignItems:'center',gap:7,padding:10,borderBottomWidth:1,borderColor:p.border},
  title:{flex:1,color:p.text,fontSize:18,fontWeight:'900'},
  body:{width:'100%',maxWidth:660,alignSelf:'center',padding:14,gap:12,paddingBottom:22},
  hero:{backgroundColor:p.surfaceSecondary,borderRadius:15,borderWidth:1,borderColor:p.gold,gap:7,padding:15},
  value:{fontSize:32,fontWeight:'900',fontVariant:['tabular-nums'],color:p.gold},
  heading:{fontSize:16,fontWeight:'800',color:p.text},
  detail:{fontSize:14,lineHeight:20,color:p.textSecondary},
  warning:{fontSize:14,color:p.gold},
  input:{minHeight:49,borderRadius:10,borderWidth:1,borderColor:p.border,backgroundColor:p.surfaceSecondary,color:p.text,padding:10,fontSize:16},
  multiline:{minHeight:92,textAlignVertical:'top'},
  actions:{flexDirection:'row',flexWrap:'wrap',gap:8},
  card:{padding:12,borderWidth:1,borderColor:p.border,borderRadius:12,backgroundColor:p.surface,gap:6},
  footer:{padding:10,gap:8,borderTopWidth:1,borderColor:p.border},
});

