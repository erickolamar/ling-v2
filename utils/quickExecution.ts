import { parseCashierPurchase, sumCashierExecutionTotals } from './cashier';
import { buildCashierActionHistory, buildCashierDraftDelta, buildCashierReportLines, buildExecutionNoteWithReportLines } from './cashierMovements';
import { pointageMetrics, valuedPointageMetrics, valuedPointageLineValue } from './pointageExecution';
import type { CountingDraft } from './countingEntry';
import type { CashierLineItem, Execution, PointageOption } from './types';

export type QuickListTool = 'list_calculated' | 'counting_list' | 'pointage' | 'pointage_calculation';
export type QuickDirectTool = 'valeur_simple' | 'execution' | 'chronometer' | 'chronocompta' | 'simple' | 'rechute' | 'todo' | 'program';
export type QuickTool = QuickListTool | QuickDirectTool;
export type QuickClock = { startedAt: number; runningSince: number | null; elapsed: number; endedAt?: number };
export type QuickAction = { clock?: QuickClock; measure?: number; mode?: 'absolute' | 'cumulative'; answer?: 'done' | 'not_done';
  title?: string; unit?: string; chunkMinutes?: string; events?: number[]; workMode?: 'simple' | 'planned' | 'workflow' };
export type QuickView = 'compact' | 'standard' | 'detailed';
export type QuickRow = { id: string; cells: string[]; answer?: string; note?: string };
export type QuickDraft = {
  id: string;
  tool: QuickTool;
  date: string;
  updatedAt: string;
  rows: QuickRow[];
  cashierItems?: CashierLineItem[];
  pointage?: { response:'check'|'three'; followMode:'single'|'occurrence'; mode:'count'|'percent'; rhythmTarget?:string; rhythmPeriod?:'daily'|'weekly'|'monthly'; requireReason?:boolean; reason?:string };
  valuedPointage?: { followMode:'single'|'occurrence'; unit:string; title?:string; allowPartial?:boolean };
  calculated?: { organisation:'unique'|'multiple'; reference:'aucune'|'objectif'|'budget'; title:string; groups:boolean; incomplete?:boolean };
  countingEntry?: { draft:CountingDraft; step:number };
  pending: string;
  action?: QuickAction;
  preview: string;
  comment: string;
  currency: string;
  formula: 'product' | 'sum' | '';
  options: PointageOption[];
  weights: Record<string, string>;
  view: QuickView;
  fieldOrder: number[];
  hiddenFields: number[];
  follow: { title: string; frequency: string; startDate: string; target: string };
};

export const quickTools: Record<QuickTool, { label: string; short: string; fields: string[] }> = {
  list_calculated: { label: 'Calcul List', short: 'Calculer un total', fields: ['Désignation', 'Quantité', 'Prix unitaire'] },
  counting_list: { label: 'Nb list', short: 'Compter des lignes', fields: ['Élément', 'Référence', 'Complément'] },
  pointage: { label: 'Check List', short: 'Évaluer ou cocher', fields: ['Élément', 'Référence', 'Complément'] },
  pointage_calculation: { label: 'Calcul Pointage', short: 'Contrôler des points valorisés', fields: ['Élément', 'Référence', 'Complément'] },
  valeur_simple: { label: 'V Simple', short: 'Mesurer ou cumuler', fields: [] },
  execution: { label: 'Exécution', short: 'Déclarer une action', fields: [] },
  chronometer: { label: 'Chrono', short: 'Mesurer le temps actif', fields: [] },
  chronocompta: { label: 'Nb Chrono', short: 'Compter des paliers de temps', fields: [] },
  simple: { label: 'Tracking Time', short: 'Mesurer un intervalle', fields: [] },
  rechute: { label: 'Rechute', short: 'Suivre le temps entre événements', fields: [] },
  todo: { label: 'TAF', short: 'Organiser et cocher des actions', fields: ['Action','Responsable','Date'] },
  program: { label: 'Program', short: 'Préparer et réaliser des séances', fields: ['Séance','Objectif'] },
};
export const quickLists: QuickListTool[] = ['list_calculated','counting_list','pointage','pointage_calculation'];
export const isQuickList = (tool: QuickTool): tool is QuickListTool => quickLists.includes(tool as QuickListTool);
export const quickDirectGroups: { title: string; tools: QuickDirectTool[] }[] = [
  { title: 'Temps', tools: ['chronometer','chronocompta','simple','rechute'] },
  { title: 'Valeurs', tools: ['valeur_simple','execution'] },
  { title: 'Actions', tools: ['todo','program'] },
];
export function quickElapsed(clock: QuickClock | undefined, now: number) {
  return clock ? Math.max(0, clock.elapsed + (clock.runningSince == null ? 0 : now - clock.runningSince)) : 0;
}
export function quickChunk(action: QuickAction) {
  const value = quickNumber(action.chunkMinutes ?? '5');
  return value != null && value > 0 && value <= 1440 ? value : undefined;
}
export function quickClockText(seconds: number) {
  return [Math.floor(seconds/3600), Math.floor(seconds/60)%60, seconds%60].map((n) => String(n).padStart(2,'0')).join(':');
}

const defaultOptions: PointageOption[] = [
  { id: 'good', label: 'Bon', color: '#6cd895' },
  { id: 'fair', label: 'Moyen', color: '#ffbb64' },
  { id: 'poor', label: 'Mauvais', color: '#f37882' },
];

export function newQuickDraft(id: string, tool: QuickTool, date: string): QuickDraft {
  return { id, tool, date, updatedAt: new Date().toISOString(), rows: [], pending: '', preview: '', comment: '',
    ...(tool==='pointage'?{pointage:{response:'check' as const,followMode:'single' as const,mode:'count' as const}}:{}),
    ...(tool==='pointage_calculation'?{valuedPointage:{followMode:'single' as const,unit:'points'},cashierItems:[]}:{}),
    currency: 'FCFA', formula: '', options: defaultOptions, weights: {}, view: 'standard', fieldOrder: [], hiddenFields: [],
    follow: { title: '', frequency: 'once', startDate: '', target: '' } };
}

export function parseQuickLines(text: string) {
  return text.split(/\r?\n/).flatMap((source) => {
    const line = source.trim().replace(/^(?:[-*•]\s+|\d+[.)]\s+|[☐☑☒]\s*|\[[ xX]?\]\s*)+/u, '');
    if (!line || /^[:\- |+]+$/.test(line)) return [];
    if (line.includes('|')) return [line.replace(/^\||\|$/g, '').split('|').map((part) => part.trim())];
    return [line.split(line.includes('\t') ? '\t' : ';').map((part) => part.trim())];
  });
}

export function quickNumber(text: string | undefined) {
  if (!text?.trim()) return undefined;
  const normalized = text.trim().replace(/[\u00a0\u202f ]+/g, '').replace(',', '.');
  if (!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(normalized)) return undefined;
  const value = Number(normalized);
  return Number.isFinite(value) ? value : undefined;
}

export function guessQuickFormula(rows: readonly string[][]): QuickDraft['formula'] {
  if (rows.length && rows.every((row) => quickNumber(row[1]) != null && quickNumber(row[2]) != null)) return 'product';
  if (rows.length && rows.every((row) => quickNumber(row[1]) != null && !row[2])) return 'sum';
  return '';
}

export function quickLineValue(draft: QuickDraft, row: QuickRow) {
  const quantity = quickNumber(row.cells[1]);
  if (draft.formula === 'sum') return quantity;
  if (draft.formula !== 'product' || quantity == null) return undefined;
  const price = quickNumber(row.cells[2]);
  return price == null ? undefined : Math.round(quantity * price * 100) / 100;
}

export function quickChecklist(draft:QuickDraft) {
  const names=quickPointNames(draft.rows);
  const items=names.filter((name)=>!name.startsWith('§ '));
  const answers=Object.fromEntries(draft.rows.flatMap((row,index)=>!names[index].startsWith('§ ')&&
    draft.options.some((option)=>option.id===row.answer)?[[names[index],row.answer!]]:[]));
  const checked=draft.rows.flatMap((row,index)=>!names[index].startsWith('§ ')&&row.answer==='checked'?[names[index]]:[]);
  const notes=Object.fromEntries(draft.rows.flatMap((row,index)=>!names[index].startsWith('§ ')&&row.note?.trim()?[[names[index],row.note.trim()]]:[]));
  const response=draft.pointage?.response??'three';
  const metrics=pointageMetrics(draft.options,response,draft.pointage?.mode??'count',items.length,checked.length,answers);
  return {items,checked,answers,notes,response,...metrics};
}

export function quickResult(draft: QuickDraft) {
  if(draft.tool==='pointage'){
    const checklist=quickChecklist(draft);
    return {total:checklist.items.length, evaluated:checklist.evaluated, distribution:checklist.distribution,value:checklist.value,missing:0};
  }
  if(draft.tool==='pointage_calculation'&&draft.valuedPointage){
    const items=draft.cashierItems??[];
    const {realized,value}=valuedPointageMetrics(items);
    return {total:items.length,evaluated:realized.length,distribution:[],value,missing:0};
  }
  const total = draft.rows.length;
  if(draft.tool==='list_calculated'&&draft.cashierItems){
    return { total:draft.cashierItems.length, evaluated:0, distribution:[], value:draft.cashierItems.length?sumCashierExecutionTotals(draft.cashierItems):undefined, missing:0 };
  }
  const evaluated = draft.rows.filter((row) => draft.options.some((option) => option.id === row.answer));
  const distribution = draft.options.map(({ id, label }) => ({ id, label, count: evaluated.filter((row) => row.answer === id).length }));
  if (draft.tool === 'list_calculated') {
    const values = draft.rows.map((row) => quickLineValue(draft, row));
    const missing = values.filter((value) => value == null).length;
    return { total, evaluated: 0, distribution, value: total && !missing && draft.formula ? values.reduce<number>((sum, value) => sum + (value ?? 0), 0) : undefined, missing };
  }
  if (draft.tool === 'pointage_calculation') {
    const values = evaluated.map((row) => quickNumber(draft.weights[row.answer!]));
    const missing = values.filter((value) => value == null).length;
    return { total, evaluated: evaluated.length, distribution,
      value: values.length && !missing ? values.reduce<number>((sum, value) => sum + (value ?? 0), 0) / values.length : undefined, missing };
  }
  return { total, evaluated: evaluated.length, distribution, value: total, missing: 0 };
}

export function quickFirstExecution(draft: QuickDraft): Omit<Execution,'id'|'taskId'|'ownerId'> | undefined {
  if (!isQuickList(draft.tool)) return quickDirectExecution(draft);
  const result = quickResult(draft);
  if (!result.total || result.value == null || (draft.tool === 'pointage_calculation' && !draft.valuedPointage && !result.evaluated)) return;
  if(draft.tool==='pointage'){
    const details=quickChecklist(draft);
    const initialDelta=details.distributionOnly?undefined:details.effectivePointedCount;
    return {date:draft.date,trackingType:'pointage',status:details.effectivePointedCount?'done':'not_done',value:details.value,
      reportStatus:'draft',source:'manual',note:draft.comment.trim(),pointageComment:draft.comment.trim(),
      pointageValidatedAt:draft.updatedAt,pointageEventDate:draft.date,pointageDelta:initialDelta,
      pointedTotal:details.items.length,pointedCount:details.effectivePointedCount,pointageResponseMode:details.response,
      pointageItemsSnapshot:details.items,pointageLineComments:details.notes,pointageOptionsSnapshot:draft.options,
      ...(details.response==='check'?{pointageCheckedItems:details.checked,pointageCheckChanges:{added:details.checked,removed:[]}}:
        {pointageResponses:details.answers,pointageResponseChanges:Object.entries(details.answers).map(([item,after])=>({item,after}))}),
      quickSource:{rows:draft.rows,currency:draft.currency,formula:draft.formula,options:draft.options,weights:draft.weights,
        view:draft.view,fieldOrder:draft.fieldOrder,hiddenFields:draft.hiddenFields}};
  }
  if(draft.tool==='pointage_calculation'&&draft.valuedPointage){
    const cashierItems=draft.cashierItems??[];
    const {value,realized}=valuedPointageMetrics(cashierItems);
    const selectedPointValues=realized.map(valuedPointageLineValue);
    const {actions}=buildCashierDraftDelta([],cashierItems);
    return {date:draft.date,trackingType:'pointage_calculation',status:value>0?'done':'not_done',value,reportStatus:'draft',source:'manual',
      note:buildExecutionNoteWithReportLines(draft.comment,buildCashierReportLines(actions)),actionHistory:buildCashierActionHistory(actions),
      listTitle:draft.valuedPointage.title?.trim(),cashierItems,selectedPointValues,
      listValues:selectedPointValues,pointedCount:realized.length,pointedTotal:cashierItems.length};
  }
  const names = quickPointNames(draft.rows);
  const calculated=draft.calculated;
  const multiple=draft.tool==='list_calculated'&&calculated?.organisation==='multiple';
  const title=calculated?.title.trim();
  if(multiple&&!title)return;
  const incomplete=multiple&&calculated.incomplete;
  const responses = Object.fromEntries(draft.rows.flatMap((row, i) => row.answer ? [[names[i], row.answer]] : []));
  return {
    date: draft.date, trackingType: draft.tool, status: incomplete?'pending':'done', value: result.value,
    note: draft.comment.trim() || undefined, reportStatus: 'draft', source: 'manual',
    quickSource: { rows: draft.rows, currency: draft.currency, formula: draft.formula, options: draft.options, weights: draft.weights,
      view: draft.view, fieldOrder: draft.fieldOrder, hiddenFields: draft.hiddenFields },
    ...(draft.tool === 'list_calculated' ? { listeId: multiple ? title?.toLocaleLowerCase('fr') : 'initial', listTitle:title||'Première liste',
      ...(multiple?{listeTitre:title,listIncomplete:!!incomplete,listeStatut:incomplete?'a_completer' as const:'complete' as const}:{}),
      cashierItems: draft.cashierItems ?? draft.rows.map((row, i) => ({
      id: row.id, product: names[i], quantity: draft.formula === 'sum' ? 1 : quickNumber(row.cells[1]) ?? 0,
      unitPrice: quickNumber(row.cells[draft.formula === 'sum' ? 1 : 2]) ?? 0,
      total: quickLineValue(draft, row) ?? 0, priceValidated: true, currency: draft.currency, rawText: row.cells.join(' | '),
    })) } : {}),
    ...(draft.tool === 'counting_list' ? { countedRows: draft.rows.map((row) => Object.fromEntries(row.cells.map((value, i) => ['col' + (i + 1), value]))) } : {}),
    ...(draft.tool === 'pointage_calculation' ? { pointageResponses: responses, pointageItemsSnapshot: names,
      pointageOptionsSnapshot: draft.options, pointageResponseMode: 'three' as const, pointedCount: result.evaluated, pointedTotal: result.total } : {}),
  };
}

export function quickPointNames(rows: readonly QuickRow[]) {
  const seen = new Set<string>();
  return rows.map((row, i) => {
    const base = row.cells[0]?.trim() || 'Élément ' + (i + 1);
    let name = base, suffix = 2;
    while (seen.has(name)) { name = base + ' (' + suffix + ')'; suffix += 1; }
    seen.add(name);
    return name;
  });
}

function quickDirectExecution(draft: QuickDraft): Omit<Execution,'id'|'taskId'|'ownerId'> | undefined {
  const action = draft.action ?? {};
  const clock = action.clock;
  const rows = draft.rows;
  const base = {date:draft.date, status:'done' as const, note:draft.comment.trim() || undefined,
    reportStatus:'draft' as const, source:'manual' as const};
  if (draft.tool === 'valeur_simple' && action.measure != null) {
    return {...base, trackingType:'valeur_simple', value:action.measure, simpleValue:action.measure,
      ...(action.mode === 'cumulative' ? { cumulativeValue:action.measure } : {})};
  }
  if (draft.tool === 'execution' && action.answer) {
    return {...base, trackingType:'execution', status:action.answer, value:Number(action.answer === 'done'), executionValue:Number(action.answer === 'done')};
  }
  if ((draft.tool === 'chronometer' || draft.tool === 'chronocompta' || draft.tool === 'simple' || draft.tool === 'program') && clock?.endedAt != null) {
    const durationSeconds = Math.floor(clock.elapsed / 1000);
    const timing = { durationSeconds, actualStartAt:new Date(clock.startedAt).toISOString(), actualEndAt:new Date(clock.endedAt).toISOString(),
      pauseSeconds: Math.max(0,Math.round((clock.endedAt-clock.startedAt)/1000)-durationSeconds) };
    if (draft.tool === 'program') return rows.length ? {...base, ...timing, trackingType:'program', value:1, sessionId:'rapide-1'} : undefined;
    if (draft.tool === 'simple') return {...base, ...timing, trackingType:'simple', value:durationSeconds/60, simpleValue:durationSeconds/60};
    if (draft.tool === 'chronocompta') {
      const chunk = quickChunk(action);
      if (!chunk) return;
      const hits = Math.floor(durationSeconds / (60*chunk));
      return {...base, ...timing, trackingType:'chronocompta', value:hits, chronocomptaHits:hits};
    }
    return {...base, ...timing, trackingType:'chronometer', value:durationSeconds};
  }
  if (draft.tool === 'rechute' && action.events?.length) {
    return {...base, trackingType:'rechute', value:0, status:action.events.length>1?'not_done':'done', relapseEvent:action.events.length>1?'relapse':'continue',
      createdAt:new Date(action.events.at(-1)!).toISOString()};
  }
  if (draft.tool === 'todo' && rows.length) {
    const names = quickPointNames(rows);
    const checks = rows.flatMap((row,index)=>row.answer === 'done' || row.answer === 'validated' ? [names[index]] : []);
    return {...base, trackingType:'pointage', value:checks.length, pointedCount:checks.length, pointedTotal:rows.length,
      pointageResponseMode:'check', pointageItemsSnapshot:names, pointageCheckedItems:checks,
      quickSource:{rows, currency:draft.currency, formula:draft.formula, options:draft.options, weights:draft.weights,
        view:draft.view,fieldOrder:draft.fieldOrder,hiddenFields:draft.hiddenFields}};
  }
}

export function quickCashierItems(draft:QuickDraft):CashierLineItem[] {
  if(draft.cashierItems)return draft.cashierItems;
  return draft.rows.flatMap((row)=>{
    const value=quickLineValue(draft,row);
    const rawText=row.cells.join(' | ');
    const item = value == null ? parseCashierPurchase(row.cells.filter(Boolean).join(' ')) : {
      id:row.id,product:row.cells[0],quantity:draft.formula==='sum'?1:quickNumber(row.cells[1])??0,
      unitPrice:quickNumber(row.cells[draft.formula==='sum'?1:2])??0,total:value,currency:draft.currency,rawText,priceValidated:true,
    };
    return item?[{...item,id:row.id,rawText,currency:item.currency||draft.currency}]:[];
  });
}

export function updateQuickCashier(draft:QuickDraft,cashierItems:CashierLineItem[]):QuickDraft {
  const previous=new Map(draft.rows.map((row)=>[row.id,row.cells]));
  return {...draft,cashierItems,rows:cashierItems.map((item)=>({id:item.id,cells:[
    item.product,String(item.quantity),String(item.unitPrice),...(previous.get(item.id)?.slice(3)??[]),
  ]}))};
}
