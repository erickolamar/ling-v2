import { useLocalSearchParams, useRouter } from 'expo-router';
import { DateInput, TimeInput } from '@/components/kit/DateTimeInput';
import { useEffect, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CashierListInput } from '@/components/CashierListInput';
import { SequentialCountingInput } from '@/components/SequentialCountingInput';
import { valuedPointageMetrics } from '@/utils/pointageExecution';
import { formatCashierAmount, parseCashierPurchases } from '@/utils/cashier';
import { FocusButton, FocusDetails } from '@/components/FocusLayout';
import { useAuth } from '@/providers/AuthProvider';
import { activateQuickFollow, persistQuickDraft, readQuickDraft, removeQuickDraft, saveQuickResult } from '@/services/quickExecutionService';
import { activePalette as p } from '@/utils/activePalette';
import { recognizeChecklistPhoto } from '@/utils/checklistOcr';
import { createId, todayKey } from '@/utils/date';
import { quickCashierItems, quickChecklist, updateQuickCashier, quickLists, newQuickDraft, parseQuickLines, quickLineValue, quickResult, quickTools,
  type QuickDraft, type QuickRow, type QuickTool } from '@/utils/quickExecution';

const number = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });
const qty = (value?: number) => value == null ? '—' : number.format(value);
const modes = [{ id: 'compact', label: 'Compact' }, { id: 'standard', label: 'Standard' }, { id: 'detailed', label: 'Détaillé' }] as const;
type Panel = 'import' | 'options' | 'result' | 'follow' | 'line' | 'answer';

export default function QuickExecutionScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ tool?: string; id?: string; importFirst?: string }>();
  const { user } = useAuth();
  const uid = user?.uid;
  const [draft, setDraft] = useState<QuickDraft>();
  const [panel, setPanel] = useState<Panel | undefined>(params.importFirst ? 'import' : undefined);
  const [line, setLine] = useState<string>();
  const [editingSource, setEditingSource] = useState(false);
  const [reading, setReading] = useState(false);
  const [uncertain, setUncertain] = useState<string[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [planOnly, setPlanOnly] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const draftCurrent = useRef<QuickDraft | undefined>(undefined);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const operation = useRef(false);
  const tool = params.tool && Object.hasOwn(quickTools, params.tool) ? params.tool as QuickTool : 'list_calculated';

  useEffect(() => {
    if (!uid) return;
    let live = true;
    const launch = async () => {
      const stored = params.id ? await readQuickDraft(uid, params.id) : undefined;
      if (!live) return;
      if (params.id && !stored) { setMessage('Ce brouillon n’est plus disponible sur cet appareil.'); return; }
      const base = stored ?? newQuickDraft(createId('saisie'), tool, todayKey());
      const initial = base.tool==='list_calculated' ? {...base,cashierItems:quickCashierItems(base)} : base;
      draftCurrent.current = initial;
      setDraft(initial);
    };
    void launch().catch(() => { if (live) setMessage('Impossible de lire ce brouillon.'); });
    return () => { live = false; };
  }, [uid, params.id, tool]);

  function mutate(change: (current: QuickDraft) => QuickDraft) {
    const previous = draftCurrent.current;
    if (!previous || !uid || operation.current) return;
    const next = { ...change(previous), updatedAt: new Date().toISOString() };
    draftCurrent.current = next;
    setDraft(next);
    setSaved(false);
    queue.current = queue.current.catch(() => {}).then(() => persistQuickDraft(uid, next));
    void queue.current.catch(() => setMessage('Le brouillon ne peut pas être conservé sur cet appareil.'));
  }

  async function leave() {
    try { await queue.current; }
    catch { setMessage('La sauvegarde locale a échoué. Gardez la fenêtre ouverte pour réessayer.'); return; }
    if (router.canGoBack()) router.back();
    else router.replace('/QuickToolsScreen' as never);
  }

  function enter(next: Panel) {
    setMessage('');
    setPanel(next);
  }

  function addRows(lines: string[][], fromPreview: boolean) {
    const values = lines.filter((cells) => cells.some((text) => text.trim()));
    if (!values.length) { setMessage('Ajoutez au moins une ligne.'); return; }
    if (values.length > 300 || (draft?.rows.length ?? 0) + values.length > 300) {
      setMessage('Cette saisie accepte 300 lignes. Les données restent dans l’aperçu.'); return;
    }
    const added = values.map((cells) => ({ id: createId('ligne'), cells }));
    mutate((value) => ({ ...value, rows: [...value.rows, ...added], ...(fromPreview ? { preview: '' } : { pending: '' }) }));
    setPanel(undefined);
    setMessage('');
  }

  function photo() {
    if (Platform.OS !== 'web' || reading) return;
    const input = document.createElement('input');
    input.type = 'file'; input.accept = 'image/*'; input.style.display = 'none';
    input.addEventListener('cancel', () => input.remove(), { once: true });
    input.onchange = async () => {
      const file = input.files?.[0]; input.remove();
      if (!file) return;
      setReading(true); setMessage(''); setUncertain([]);
      try {
        const result = await recognizeChecklistPhoto(file);
        mutate((current) => ({ ...current, preview: result.text }));
        setUncertain(result.uncertain);
        if (!result.text) setMessage('Aucune ligne lisible. Vous pouvez corriger l’aperçu.');
      } catch { setMessage('La photo n’a pas pu être lue. Essayez une autre image ou saisissez les lignes.'); }
      finally { setReading(false); }
    };
    document.body.appendChild(input);
    input.click();
  }

  async function write(kind: 'save' | 'activate') {
    if (!uid || !draftCurrent.current || operation.current) return;
    operation.current = true;
    setBusy(true); setMessage('');
    const current = draftCurrent.current;
    try {
      await queue.current;
      if (kind === 'save') { await saveQuickResult(current); setSaved(true); return; }
      const linked = await activateQuickFollow(current, planOnly);
      await removeQuickDraft(uid, current.id).catch(() => {});
      router.replace(linked.executionId ? { pathname:'/reportDetail', params:{ taskId:linked.taskId, executionId:linked.executionId } } :
        { pathname:'/TaskDetailParamScreen', params:{taskId:linked.taskId} });
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Enregistrement impossible. Réessayez.'); }
    finally { operation.current = false; setBusy(false); }
  }

  if (!draft) return <SafeAreaView style={styles.root}><View style={styles.content}>
    <FocusButton label="‹ Mes outils" onPress={() => router.replace('/QuickToolsScreen' as never)} />
    <Text style={styles.detail}>{message || 'Chargement de la saisie…'}</Text>
  </View></SafeAreaView>;

  const config = quickTools[draft.tool];
  const result = quickResult(draft);
  const parsed = parseQuickLines(draft.preview);
  const selected = draft.rows.find((row) => row.id === line);
  const isCalculation = draft.tool === 'list_calculated';
  const isCounting = draft.tool === 'counting_list';
  const checklist = draft.tool === 'pointage' ? quickChecklist(draft) : undefined;
  const pointage=draft.pointage??{response:'three' as const,followMode:'occurrence' as const,mode:'count' as const};
  const setPointage=(change:Partial<NonNullable<QuickDraft['pointage']>>)=>mutate((value)=>({...value,pointage:{...pointage,...change}}));
  const valued=draft.tool==='pointage_calculation'?draft.valuedPointage:undefined;
  const setValued=(change:Partial<NonNullable<QuickDraft['valuedPointage']>>)=> {
    if(valued)mutate((value)=>({...value,valuedPointage:{...valued,...change}}));
  };
  const calculated=draft.calculated??{organisation:'unique' as const,reference:draft.follow.target?'objectif' as const:'aucune' as const,title:'',groups:true};
  const setCalculated=(change:Partial<NonNullable<QuickDraft['calculated']>>)=>
    mutate((value)=>({...value,calculated:{...calculated,...change}}));
  const cashierItems = isCalculation || valued ? quickCashierItems(draft) : [];
  const valuedMetrics=valued?valuedPointageMetrics(cashierItems):undefined;
  const usingCashier=isCalculation||!!valued;
  const sequential = draft.countingEntry ?? {draft:{},step:0};
  const countingColumns = config.fields.map((label,index)=>({id:'col'+(index+1),label,type:'text' as const,required:index===0}));
  const weighted = draft.tool === 'pointage_calculation' && !valued;
  const isRating = !!checklist || weighted;
  const maxField = Math.max(3, ...draft.rows.map((row) => row.cells.length));
  const label = (index: number) => config.fields[index] ?? 'Champ ' + (index + 1);
  const ordered = [...new Set([0, ...draft.fieldOrder, ...Array.from({length:maxField},(_,i)=>i)])];
  const secondary = ordered.slice(1).filter((index) => !draft.hiddenFields.includes(index));
  const headline = isCalculation ? result.value == null ? '—' : formatCashierAmount(result.value) + ' ' + draft.currency :
    valuedMetrics ? qty(valuedMetrics.value)+' / '+qty(valuedMetrics.planned)+' '+(valued?.unit.trim()||'points') :
    weighted ? qty(result.value) + (result.value == null ? '' : ' %') :
    checklist && !checklist.distributionOnly ? pointage.mode==='percent'?qty(checklist.value)+' %':checklist.effectivePointedCount+' / '+result.total :
    isRating ? result.evaluated + ' / ' + result.total : qty(result.total);
  const subtitle = isCalculation ? 'Total de la liste' : valued?'Valeur réalisée / prévue':weighted?'Score historique':
    checklist&&!checklist.distributionOnly ? 'Points réalisés' : isRating ? 'Éléments évalués' : 'Éléments enregistrés';
  const validResult = !!result.total && result.value != null && (!weighted || result.evaluated > 0);
  function openLine(row: QuickRow, edit: Panel) { setLine(row.id); setEditingSource(false); enter(edit); }
  function updateSelected(change: (row: QuickRow) => QuickRow) {
    mutate((value) => ({ ...value, rows: value.rows.map((row) => row.id === line ? change(row) : row) }));
  }
  function setFollow(next: Partial<QuickDraft['follow']>) { mutate((value) => ({ ...value, follow: {...value.follow,...next} })); }
  function startFollow(plan: boolean) {
    setPlanOnly(plan);
    setAdvanced(false);
    enter('follow');
  }
  const title = panel === 'import' ? 'Importer des lignes' : panel === 'options' ? 'Options' : panel === 'result' ? 'Résultat' :
    panel === 'follow' ? planOnly ? 'Planifier ma Ling' : 'Activer ma Ling' : panel === 'answer' ? selected?.cells[0] || 'Appréciation' : 'Détail de la ligne';
  const field = (name: string, value: string, change: (value:string)=>void, placeholder?:string) =>
    placeholder === 'AAAA-MM-JJ' ? <DateInput accessibilityLabel={name} style={styles.input} value={value} onChangeText={change} />
    : placeholder === 'HH:MM' ? <TimeInput accessibilityLabel={name} style={styles.input} value={value} onChangeText={change} />
    : <TextInput accessibilityLabel={name} style={styles.input} value={value} onChangeText={change}
      placeholder={placeholder ?? name} placeholderTextColor={p.textMuted} />;
  const showValues = (showDistribution = false) => <>
    <View style={styles.hero}><Text style={styles.detail}>{subtitle}</Text><Text style={styles.result}>{headline}</Text>
      {isCalculation ? <Text style={styles.detail}>{cashierItems.length} ligne(s)</Text> : null}
      {isRating ? <Text style={styles.detail}>{result.total - result.evaluated} {checklist?.response==='check'?'non cochés':'sans réponse'}</Text> : null}
      {valuedMetrics?<Text style={styles.detail}>{valuedMetrics.realized.length} / {result.total} points renseignés</Text>:null}
    </View>
    {showDistribution && isRating && checklist?.response!=='check' && result.total ? <View style={styles.inline}>{result.distribution.map((item) => <View key={item.id} style={styles.smallCard}>
      <Text style={styles.heading}>{item.label}</Text>
      <Text style={styles.detail}>{item.count} · {qty(item.count / result.total * 100)} % des points</Text>
    </View>)}</View> : null}
  </>;

  return <SafeAreaView edges={['top','left','right','bottom']} style={styles.root}>
    <View style={styles.header}>
      <FocusButton label="‹ Mes outils" onPress={() => void leave()} />
      <Text accessibilityRole="header" style={styles.title}>{config.label}</Text>
      <FocusButton label="Options" onPress={() => enter('options')} />
    </View>
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      {showValues()}
      {isCalculation&&calculated.organisation==='multiple'?field('Titre de la liste',calculated.title,(title)=>setCalculated({title}),'Ex. Fournitures chantier'):null}
      {usingCashier ? <CashierListInput items={cashierItems} showValidationActions={!!valued} allowPartial={valued?.allowPartial!==false}
        draftInput={draft.pending} onDraftInputChange={(pending)=>mutate((value)=>({...value,pending}))}
        onItemsChange={(items)=>mutate((value)=>updateQuickCashier(value,items))} />
      : isCounting ? <>
        <SequentialCountingInput columns={countingColumns} draft={sequential.draft} step={sequential.step}
          onIssue={(_,message)=>setMessage(message)} onChange={(entry,step,completed)=>{
            setMessage('');
            mutate((value)=>({...value,countingEntry:{draft:entry,step},rows:completed?
              [...value.rows,{id:createId('ligne'),cells:countingColumns.map((column)=>String(completed[column.id]??''))}]:value.rows}));
          }} />
        {draft.pending?<FocusButton label="Reprendre la ligne en brouillon" onPress={()=>{
          mutate((value)=>({...value,pending:'',countingEntry:{step:0,draft:Object.fromEntries(
            (parseQuickLines(value.pending)[0]??[value.pending]).map((cell,index)=>['col'+(index+1),cell]))}}));
        }} />:null}
        <FocusButton label="Coller ou importer" onPress={()=>enter('import')} />
      </> : <>
      <TextInput accessibilityLabel="Nouvelle ligne" style={styles.input} value={draft.pending} placeholder={isCalculation ? 'Ciment | 20 | 5 000' : 'Élément | référence'}
        placeholderTextColor={p.textMuted} submitBehavior="submit" onChangeText={(pending) => mutate((value) => ({ ...value, pending }))}
        onSubmitEditing={() => addRows(parseQuickLines(draft.pending), false)} />
      <View style={styles.inline}>
        <FocusButton label="Ajouter la ligne" disabled={!draft.pending.trim()} onPress={() => addRows(parseQuickLines(draft.pending), false)} />
        <FocusButton label="Coller ou importer" onPress={() => enter('import')} />
      </View>
      </>}
      {!usingCashier&&draft.rows.map((row, index) => {
        if(checklist&&row.cells[0]?.startsWith('§ '))return <Text key={row.id} style={styles.heading}>{row.cells[0].slice(2)}</Text>;
        const choice = draft.options.find((item) => item.id === row.answer);
        const answered = choice?.label;
        const details = (draft.view === 'detailed' ? secondary : secondary.slice(0, 3)).flatMap((column) => row.cells[column] ? [row.cells[column]] : []);
        return <View key={row.id} style={styles.card}>
          <View style={styles.row}>
            <Pressable style={{ flex: 1, minWidth: 0, paddingVertical: 8 }} accessibilityRole="button"
              accessibilityLabel={'Détail de ' + (row.cells[0] || 'la ligne ' + (index + 1))} onPress={() => openLine(row,'line')}>
              <Text style={styles.heading}>{String(index + 1).padStart(2, '0')} · {row.cells[0] || 'Sans titre'}</Text>
              {draft.view !== 'compact' && details.length ? <Text style={styles.detail}>{details.join(' · ')}</Text> : null}
              {draft.view === 'detailed' && isCalculation && quickLineValue(draft,row) != null ?
                <Text style={styles.detail}>{qty(quickLineValue(draft,row))} {draft.currency}</Text> : null}
            </Pressable>
            {checklist?.response==='check'?<FocusButton label={row.answer==='checked'?'Coché':'Cocher'} primary={row.answer==='checked'}
              onPress={()=>mutate((value)=>({...value,rows:value.rows.map((item)=>item.id===row.id?{...item,answer:item.answer==='checked'?undefined:'checked'}:item)}))} />:
            isRating ? <Pressable accessibilityRole="button" accessibilityLabel={answered || 'À évaluer'} onPress={() => openLine(row,'answer')}
              style={({pressed})=>[styles.rating,choice?.color && {borderColor:choice.color},pressed && {opacity:0.72}]}>
              <Text style={[styles.heading,choice?.color && {color:choice.color}]}>{answered || 'À évaluer'}</Text>
            </Pressable> :
              <FocusButton label="Modifier" onPress={() => openLine(row,'line')} />}
          </View>
        </View>;
      })}
      {message && !panel ? <Text accessibilityRole="alert" style={styles.warning}>{message}</Text> : null}
    </ScrollView>
    <View style={styles.footer}>
      <View style={{flex:1,minWidth:120}}><FocusButton primary label="Voir le résultat" disabled={!validResult} onPress={() => enter('result')} /></View>
      {(usingCashier?cashierItems.length:draft.rows.length) > 0 && !weighted ? <FocusButton label="Planifier cette liste" onPress={() => startFollow(true)} /> : null}
    </View>
    <FocusDetails title={title} visible={!!panel} onClose={() => { if (!busy) {setPanel(undefined);setMessage('');} }}>
      {panel === 'import' ? <>
        <Text style={styles.detail}>Une ligne par élément. Séparez les colonnes par une tabulation, « | » ou « ; ».</Text>
        <View style={styles.inline}>{(!draft.rows.length?quickLists:[draft.tool]).map((type) => <FocusButton key={type} label={quickTools[type].label}
          primary={type === draft.tool} onPress={() => {if(type!==draft.tool)mutate((value) => ({ ...value, tool:type,cashierItems:type==='list_calculated'||type==='pointage_calculation'?[]:undefined,
            ...newQuickDraft(value.id,type,value.date).pointage?{pointage:newQuickDraft(value.id,type,value.date).pointage}:{},
            valuedPointage:type==='pointage_calculation'?{followMode:'single',unit:'points'}:undefined }));}} />)}</View>
        <TextInput accessibilityLabel="Aperçu à corriger" style={[styles.input,styles.area]} multiline value={draft.preview}
          onChangeText={(preview) => mutate((value) => ({ ...value, preview }))} placeholder="Collez ou corrigez votre liste ici…" placeholderTextColor={p.textMuted} />
        {Platform.OS === 'web' ? <FocusButton label={reading ? 'Lecture de l’image…' : 'Importer une photo'} disabled={reading} onPress={photo} /> : null}
        {uncertain.length ? <Text style={styles.warning}>Lignes à vérifier · {uncertain.join(' / ')}</Text> : null}
        {parsed.length ? <Text style={styles.detail}>{parsed.length} ligne(s) détectée(s)</Text> : null}
        <FocusButton primary label="Insérer les lignes" disabled={!parsed.length} onPress={() => {
          if(!usingCashier){addRows(parsed,true);return;}
          const items=parseCashierPurchases(draft.preview);
          if(!items.length){setMessage('Vérifiez les lignes avant de les insérer.');return;}
          mutate((value)=>updateQuickCashier({...value,preview:''},[...quickCashierItems(value),...items]));
          setPanel(undefined);
        }} />
      </> : null}
      {panel === 'options' ? <>
        {isCalculation ? <>
          <Text style={styles.heading}>Organisation des listes</Text>
          <View style={styles.inline}>
            <FocusButton label="Liste unique" primary={calculated.organisation==='unique'} onPress={()=>setCalculated({organisation:'unique',incomplete:false})} />
            <FocusButton label="Listes multiples" primary={calculated.organisation==='multiple'} onPress={()=>setCalculated({organisation:'multiple'})} />
          </View>
          <Text style={styles.detail}>{calculated.organisation==='unique'?'La liste sera reprise à la prochaine exécution.':'Chaque liste nommée garde son propre état.'}</Text>
          <Text style={styles.heading}>Référence de la liste</Text>
          <View style={styles.inline}>{([{id:'aucune',label:'Sans référence'},{id:'objectif',label:'Objectif'},{id:'budget',label:'Budget'}] as const).map(({id,label})=>
            <FocusButton key={id} label={label} primary={calculated.reference===id} onPress={()=>setCalculated({reference:id})} />)}</View>
          {calculated.reference!=='aucune'?field('Montant de la référence',draft.follow.target,(target)=>setFollow({target})):null}
          {field('Devise', draft.currency, (currency) => mutate((value) => ({...value,currency})))}
          <FocusButton label={calculated.groups?'Groupes autorisés':'Groupes désactivés'} primary={calculated.groups} onPress={()=>setCalculated({groups:!calculated.groups})} />
        </> : null}
        {checklist||valued?<><Text style={styles.heading}>Organisation du pointage</Text>
          <View style={styles.inline}>
            <FocusButton label="Liste unique" primary={(valued?.followMode??pointage.followMode)==='single'}
              onPress={()=>valued?setValued({followMode:'single'}):setPointage({followMode:'single'})} />
            <FocusButton label={valued?'Fiche par occurrence':'Liste par occurrence'} primary={(valued?.followMode??pointage.followMode)==='occurrence'}
              onPress={()=>valued?setValued({followMode:'occurrence'}):setPointage({followMode:'occurrence'})} />
          </View>
          {(valued?.followMode??pointage.followMode)==='occurrence'?<View style={styles.inline}>
            {([{id:'daily',label:'Chaque jour'},{id:'weekly',label:'Chaque semaine'},{id:'monthly',label:'Chaque mois'}] as const)
              .map(({id,label})=><FocusButton key={id} label={label} primary={draft.follow.frequency===id}
                onPress={()=>setFollow({frequency:id,startDate:draft.follow.startDate||todayKey()})} />)}
          </View>:null}
        </>:null}
        {valued?<>{field('Unité des points',valued.unit,(unit)=>setValued({unit}),'points')}
          {field('Valeur cible',draft.follow.target,(target)=>setFollow({target}))}
          {field('Titre du contrôle',valued.title??'',(title)=>setValued({title}),'Facultatif')}
          <FocusButton label={valued.allowPartial===false?'Partiel désactivé':'Partiel autorisé'} primary={valued.allowPartial!==false}
            onPress={()=>setValued({allowPartial:valued.allowPartial===false})} />
          <Text style={styles.detail}>Cochez pour confirmer la valeur prévue. Pour un résultat partiel, modifiez la ligne et indiquez la valeur réalisée.</Text>
        </>:null}
        {checklist?<><Text style={styles.heading}>Mode de réponse</Text>
          <View style={styles.inline}>
            <FocusButton label="Coche simple" primary={pointage.response==='check'} onPress={()=>setPointage({response:'check'})} />
            <FocusButton label="Trois appréciations" primary={pointage.response==='three'} onPress={()=>setPointage({response:'three'})} />
          </View>
          {checklist.distributionOnly?<Text style={styles.detail}>Répartition par choix. Activez une règle de réalisation pour obtenir un taux.</Text>:
            <View style={styles.inline}>
              <FocusButton label="En nombre" primary={pointage.mode==='count'} onPress={()=>setPointage({mode:'count'})} />
              <FocusButton label="En pourcentage" primary={pointage.mode==='percent'} onPress={()=>setPointage({mode:'percent'})} />
            </View>}
          {!checklist.distributionOnly?<>
            {field('Points attendus par période',pointage.rhythmTarget??'',(rhythmTarget)=>setPointage({rhythmTarget}),'Facultatif')}
            {pointage.rhythmTarget?<View style={styles.inline}>{([{id:'daily',label:'Rythme du jour'},{id:'weekly',label:'Rythme de la semaine'},{id:'monthly',label:'Rythme du mois'}] as const)
              .map(({id,label})=><FocusButton key={id} label={label} primary={(pointage.rhythmPeriod??'daily')===id} onPress={()=>setPointage({rhythmPeriod:id})} />)}</View>:null}
            <FocusButton label={pointage.requireReason?'Motif de retard requis':'Exiger un motif en cas de retard'}
              primary={!!pointage.requireReason} onPress={()=>setPointage({requireReason:!pointage.requireReason})} />
          </>:null}
        </>:null}
        {(weighted||checklist?.response==='three') ? <>
          <Text style={styles.heading}>Appréciations</Text>
          {draft.options.map((choice) => <View key={choice.id} style={styles.card}>
            {field('Intitulé de ' + choice.id, choice.label, (label) => mutate((value) => ({ ...value,
              options: value.options.map((item) => item.id === choice.id ? {...item,label} : item),
            })))}
            {weighted ? field('Valeur de ' + choice.label, draft.weights[choice.id] ?? '', (input) => mutate((value) => ({ ...value,
              weights: { ...value.weights, [choice.id]: input } })), 'Coefficient en %') : null}
            {checklist?<FocusButton label={choice.countsAsDone?'Compte comme réalisé':'Compter comme réalisé'} primary={!!choice.countsAsDone}
              onPress={()=>mutate((value)=>({...value,options:value.options.map((item)=>item.id===choice.id?{...item,countsAsDone:!item.countsAsDone}:item)}))} />:null}
          </View>)}
        </> : null}
        <Text style={styles.heading}>Affichage de la liste</Text>
        <View style={styles.inline}>{modes.map((mode) => <FocusButton key={mode.id} label={mode.label} primary={draft.view === mode.id}
          onPress={() => mutate((value) => ({...value,view:mode.id}))} />)}</View>
        {ordered.slice(1).map((index, position) => <View key={index} style={styles.row}>
          <Text style={[styles.detail,{flex:1}]}>{label(index)}</Text>
          <FocusButton label={draft.hiddenFields.includes(index) ? 'Afficher' : 'Masquer'} onPress={() => mutate((value) => ({...value,
            hiddenFields:value.hiddenFields.includes(index) ? value.hiddenFields.filter((item) => item !== index) : [...value.hiddenFields,index]}))} />
          {position > 0 ? <FocusButton label="Monter" onPress={() => {
            const next = ordered.slice(1); [next[position-1],next[position]]=[next[position],next[position-1]];
            mutate((value) => ({ ...value, fieldOrder:next }));
          }} /> : null}
        </View>)}
        <FocusButton label="Rétablir l’affichage" onPress={() => mutate((value) => ({...value,view:'standard',fieldOrder:[],hiddenFields:[]}))} />
      </> : null}
      {panel === 'line' && selected ? <>
        {Array.from({length:Math.max(config.fields.length,selected.cells.length)},(_,i) => <View key={i} style={styles.card}>
          <Text style={styles.detail}>{label(i)}</Text>
          {field(label(i), selected.cells[i] ?? '', (text) => updateSelected((row) => {
            const cells = Array.from({length:Math.max(i+1,row.cells.length)},(_,index) => index === i ? text : row.cells[index] ?? '');
            return {...row,cells};
          }))}
        </View>)}
        {checklist?field('Remarque du point',selected.note??'',(note)=>updateSelected((row)=>({...row,note})),'Facultative'):null}
        {!editingSource ? <FocusButton label="Retirer de cette liste" onPress={() => setEditingSource(true)} /> : <>
          <Text style={styles.warning}>Retirer la ligne de cette saisie ?</Text>
          <FocusButton label="Confirmer le retrait" onPress={() => {
            mutate((value) => ({...value,rows:value.rows.filter((row) => row.id !== line)}));setEditingSource(false);setPanel(undefined);
          }} />
        </>}
        <FocusButton primary label="Revenir à la liste" onPress={() => {setEditingSource(false);setPanel(undefined);}} />
      </> : null}
      {panel === 'answer' && selected ? <>
        {draft.options.map((option) => <FocusButton key={option.id} label={option.label || 'Appréciation'}
          primary={selected.answer === option.id} onPress={() => {updateSelected((row) => ({...row,answer:option.id}));setPanel(undefined);}} />)}
        {selected.answer ? <FocusButton label="Retirer la réponse" onPress={() => {
          updateSelected((row) => ({...row,answer:undefined}));setPanel(undefined);
        }} /> : null}
      </> : null}
      {panel === 'result' ? <>
        {showValues(true)}
        {checklist&&pointage.requireReason&&Number(pointage.rhythmTarget)>checklist.effectivePointedCount&&!checklist.distributionOnly?
          field('Motif du retard',pointage.reason??'',(reason)=>setPointage({reason}),'Motif requis pour le suivi'):null}
        {weighted?<Text style={styles.detail}>Résultat d’un ancien outil à coefficients. Ouvrez un nouveau Pointage calculé pour contrôler des valeurs par point.</Text>:null}
        {isCalculation&&calculated.organisation==='multiple'?<>
          {field('Titre de la liste',calculated.title,(title)=>setCalculated({title}))}
          <View style={styles.inline}>
            <FocusButton label="Liste complète" primary={!calculated.incomplete} onPress={()=>setCalculated({incomplete:false})} />
            <FocusButton label="À compléter" primary={!!calculated.incomplete} onPress={()=>setCalculated({incomplete:true})} />
          </View>
        </>:null}
        <TextInput accessibilityLabel="Commentaire" multiline value={draft.comment} onChangeText={(comment) => mutate((value) => ({...value,comment}))}
          placeholder="Commentaire facultatif" placeholderTextColor={p.textMuted} style={[styles.input,styles.area]} />
        {usingCashier?<CashierListInput items={cashierItems} onItemsChange={()=>{}} readOnly showValidationActions={!!valued} showAddButton={false} />:draft.rows.map((row) => <Pressable key={row.id} style={styles.card} accessibilityRole="button" onPress={() => openLine(row,'line')}>
          <Text style={styles.heading}>{row.cells[0]}</Text>
          <Text style={styles.detail}>{checklist?.response==='check' ? row.answer==='checked'?'Coché':'Non coché' : isRating ? draft.options.find((choice) => choice.id === row.answer)?.label ?? 'Sans réponse' : row.cells.slice(1).filter(Boolean).join(' · ')}</Text>
        </Pressable>)}
        <FocusButton primary label="Activer le suivi" disabled={busy || weighted || !validResult || isCalculation&&calculated.organisation==='multiple'&&!calculated.title.trim()} onPress={() => startFollow(false)} />
        <FocusButton label={busy ? 'Enregistrement…' : saved ? 'Résultat enregistré' : 'Enregistrer le résultat'} disabled={busy || saved || isCalculation&&calculated.organisation==='multiple'&&!calculated.title.trim()}
          onPress={() => void write('save')} />
        <FocusButton label="Terminer" disabled={busy} onPress={() => void leave()} />
      </> : null}
      {panel === 'follow' ? <>
        <View style={styles.hero}><Text style={styles.heading}>Déjà prêt</Text><Text style={styles.detail}>{draft.rows.length} ligne(s) · {config.label}</Text>
          {!planOnly ? <Text style={styles.result}>{headline}</Text> : null}
          <Text style={styles.detail}>{planOnly ? 'Les données prépareront la future exécution.' : 'Le résultat devient la première observation.'}</Text>
        </View>
        <Text style={styles.heading}>Mon suivi</Text>
        {field('Nom du suivi',draft.follow.title,(title) => setFollow({title}),draft.rows[0]?.cells[0] || config.label)}
        {planOnly || advanced ? <>
          <View style={styles.inline}>{([{id:'once',label:'Sans récurrence'},{id:'daily',label:'Tous les jours'},
            {id:'weekly',label:'Chaque semaine'},{id:'monthly',label:'Chaque mois'}] as const).map((option) => <FocusButton
              key={option.id} label={option.label} primary={draft.follow.frequency === option.id} onPress={() => setFollow({frequency:option.id})} />)}</View>
          {field('Date de début',draft.follow.startDate,(startDate)=>setFollow({startDate}),'AAAA-MM-JJ')}
          <FocusButton label="Aujourd’hui" onPress={() => setFollow({startDate:todayKey()})} />
          {field('Objectif facultatif',draft.follow.target,(target)=>setFollow({target}))}
        </> : <FocusButton label="Ajouter une date, une fréquence ou un objectif" onPress={() => setAdvanced(true)} />}
        <FocusButton primary label={busy ? 'Activation…' : planOnly ? 'Enregistrer la planification' : 'Activer ma Ling'}
          disabled={busy} onPress={() => void write('activate')} />
        <FocusButton label="Compléter plus tard" disabled={busy} onPress={() => setPanel(planOnly ? undefined : 'result')} />
      </> : null}
      {message ? <Text accessibilityRole="alert" style={styles.warning}>{message}</Text> : null}
    </FocusDetails>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: p.background },
  header: { padding: 8, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 7, borderBottomWidth: 1, borderColor: p.border },
  title: { color:p.text,fontSize:20,fontWeight:'900',flex:1,minWidth:95 },
  content: { width:'100%',maxWidth:680,alignSelf:'center',padding:14,gap:9,paddingBottom:24 },
  hero: { backgroundColor:p.surfaceSecondary,borderColor:p.primary,borderWidth:1,borderRadius:15,padding:13,gap:5 },
  result: { color:p.primary,fontSize:30,fontWeight:'900',fontVariant:['tabular-nums'] },
  heading: { color:p.text,fontSize:16,fontWeight:'800',lineHeight:22 },
  detail: { color:p.textSecondary,fontSize:14,lineHeight:19 },
  warning: { color:p.gold,fontSize:14,lineHeight:20 },
  card: { backgroundColor:p.surface,borderRadius:12,borderWidth:1,borderColor:p.border,padding:9,gap:7 },
  smallCard: { backgroundColor:p.surface,borderRadius:10,padding:8,minWidth:0,flexGrow:1 },
  input: { color:p.text,backgroundColor:p.surfaceSecondary,borderRadius:8,borderWidth:1,borderColor:p.border,
    paddingHorizontal:9,minHeight: 60, fontSize: 20, fontWeight: '700', },
  area: { minHeight:105,textAlignVertical:'top',paddingVertical:10, fontSize: 20, fontWeight: '700', },
  row: { flexDirection:'row',alignItems:'center',gap:7 },
  inline: { flexDirection:'row',flexWrap:'wrap',gap:6 },
  rating: { minHeight:44, maxWidth:'45%', paddingHorizontal:9, justifyContent:'center', borderWidth:1, borderRadius:10, borderColor:p.border },
  footer: { padding:10,gap:7,flexDirection:'row',flexWrap:'wrap',borderTopWidth:1,borderColor:p.border },
});
