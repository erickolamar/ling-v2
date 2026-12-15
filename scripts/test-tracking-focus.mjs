import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const native = createRequire(import.meta.url);
const modules = new Map();
function load(file) {
  const absolute = path.join(root, file);
  if (modules.has(absolute)) return modules.get(absolute).exports;
  const module = { exports: {} };
  modules.set(absolute, module);
  const { outputText } = ts.transpileModule(fs.readFileSync(absolute, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const resolve = (name) => name.startsWith('@/') ? load(name.slice(2) + '.ts')
    : name.startsWith('.') ? load(path.join(path.dirname(file), name + '.ts')) : native(name);
  new Function('module', 'exports', 'require', outputText)(module, module.exports, resolve);
  return module.exports;
}

const { buildFocusSummary, executionReportDisplay, focusReference, focusTrackingTypes, focusPeriodRange } = load('utils/trackingFocus.ts');
const { dayFocusActions } = load('utils/dayFocus.ts');
const { parseSpontaneousLing, formatFocusCountdown, nextFocusDate } = load('utils/focusInbox.ts');
assert.deepEqual(parseSpontaneousLing('Voir Marie demain', '2026-12-13'), { title: 'Voir Marie', date: '2026-12-14', time: '' });
assert.deepEqual(parseSpontaneousLing('Voir Marie après-demain à 9h30', '2026-12-30'), { title: 'Voir Marie', date: '2027-01-01', time: '09:30' });
assert.deepEqual(parseSpontaneousLing('Faire un devis', '2026-12-13'), { title: 'Faire un devis', date: '', time: '' });
assert.equal(formatFocusCountdown(3723000, 0), '1 h 02 min');
const task = (type, valueConfig = {}, targetValue = 10) => ({
  id: 'ling', ownerId: 'demo', title: 'Ling de recette', startDate: '2026-12-07', endDate: '2026-12-31',
  trackingType: type, valueConfig, targetValue, reporting: { frequency: 'daily', notes: '' },
});
const row = (trackingType, id, value, fields = {}) => ({
  trackingType, id, value, taskId: 'ling', status: 'done', date: '2026-12-12',
  createdAt: '2026-12-12T12:00:00.000Z', ...fields,
});
const asOf = '2026-12-12';
const tests = [];
function check(type, fn) {
  fn();
  tests.push(type);
  console.log('OK · ' + type);
}

check('valeur_simple', () => {
  const config = task('valeur_simple', { valueEntryMode: 'cumulative_total', valueUnit: 'pages', simpleStartValue: 10 }, 80);
  const a = row('valeur_simple', 'a', 32, { cumulativeValue: 42 });
  const b = row('valeur_simple', 'b', 3, { cumulativeValue: 45, createdAt: '2026-12-12T13:00:00.000Z' });
  const c = row('valeur_simple', 'c', 4, { cumulativeValue: 49, createdAt: '2026-12-12T14:00:00.000Z' });
  const model = buildFocusSummary(config, [c, a, b], asOf, b);
  assert.equal(model.result.value, '45 pages');
  assert.equal(model.movement.value, '+3 pages');
  assert.deepEqual(model.points.map((p) => p.id), ['a', 'b']);
  const legacy = row('simple', 'legacy', 5, { cumulativeValue: 15 });
  assert.equal(buildFocusSummary(config, [legacy], asOf).result.value, '15 pages');
  const changedUnit = { ...config, valueConfig: { ...config.valueConfig, valueUnit: 'kg' } };
  const historic = { ...b, focusReference: focusReference(config) };
  assert.equal(buildFocusSummary(changedUnit, [a, historic], asOf, historic).movement.value, '+3 pages');
});

check('execution', () => {
  const config = { ...task('execution'), startDate: '2026-12-10' };
  const model = buildFocusSummary(config, [
    row('execution', 'a', 1, { date: '2026-12-10' }),
    row('execution', 'b', 0, { date: '2026-12-11', status: 'not_done' }),
  ], asOf);
  assert.equal(model.result.value, '1 / 10');
  assert.deepEqual(model.points.map((p) => p.display), ['Fait', 'Non fait déclaré', 'Sans saisie']);
  const timed = { ...config, startDate: asOf, valueConfig: {
    executionPreciseTimeEnabled: true, executionTimes: ['18:00', '07:00'],
  } };
  const morning = row('execution', 'morning', 1, { plannedTime: '07:00', executionDelayMinutes: 0 });
  const unknown = row('execution', 'unknown', 1);
  assert.deepEqual(buildFocusSummary(timed, [unknown, morning], asOf).points.map((point) => point.display),
    ['Fait', 'Saisie sans horaire associé']);
  const late = row('execution', 'late', 1, { plannedTime: '18:00', executionDelayMinutes: 17, createdAt: '2026-12-12T18:17:00.000Z' });
  const summary = buildFocusSummary(timed, [morning, late], asOf, late);
  assert.equal(summary.result.value, '2 / 10');
  assert.equal(summary.movement.label, 'Fait en retard');
  assert.equal(summary.movement.value, '+1 fait');
  assert.equal(summary.movement.children[0].children.at(-1).value, '17 min');
  const correction = { ...late, id: 'correction', status: 'not_done', createdAt: '2026-12-12T22:00:00.000Z' };
  assert.equal(buildFocusSummary(timed, [morning, late, correction], asOf, correction).movement.value, '−1 fait');
  const outside = row('execution', 'outside', 1, { date: '2027-01-01' });
  const report = buildFocusSummary(config, [outside], outside.date, outside);
  assert.equal(report.result.value, '0 / 10');
  assert.equal(report.movement.value, 'Date hors période de suivi');
  assert.equal(executionReportDisplay(timed, late), 'Fait en retard');
});

check('list_calculated', () => {
  const config = task('list_calculated', { listeOrganisation: 'multiple', listeDevise: 'FCFA' }, 50000);
  const a = row('list_calculated', 'a', 10000, { listTitle: 'Atelier' });
  const b = row('list_calculated', 'b', 32000, { listTitle: 'Atelier' });
  const c = row('list_calculated', 'c', 9000, { listTitle: 'Supplément', listIncomplete: true });
  const model = buildFocusSummary(config, [b, c, a], asOf, b);
  assert.match(model.result.value, /32.000 FCFA/);
  assert.match(model.movement.value, /\+22.000 FCFA/);
  assert.equal(buildFocusSummary(config, [a, b, c], asOf).result.value, model.result.value);
  assert.match(executionReportDisplay(config, b), /32.000 FCFA/);
});

check('pointage', () => {
  const saved = row('pointage', 'checks', 70, { pointedCount: 7, pointedTotal: 10,
    pointageItemsSnapshot: ['A', 'B'], pointageCheckedItems: ['B'],
    pointageCheckChanges: { added: ['B', 'C', 'D'], removed: ['A'] } });
  const model = buildFocusSummary(task('pointage', { pointageMode: 'percent' }), [saved], asOf);
  assert.equal(model.result.value, '70 %');
  assert.equal(model.movement.value, '+2 coches');
  assert.equal(model.points[0].source.children[0].value, 'Non coché');
});

check('counting_list', () => {
  const saved = row('counting_list', 'entries', 3, { countedRows: [{ name: 'Client A' }, { name: 'Client B' }] });
  const model = buildFocusSummary(task('counting_list', { countingColumns: [{ id: 'name', label: 'Client' }] }), [saved], asOf);
  assert.equal(model.result.value, '2 lignes');
  assert.equal(model.movement.children[0].children[1].label, 'Client B');
});

check('counter', () => {
  const a = row('counter', 'a', 4);
  const b = row('counter', 'b', -1);
  const model = buildFocusSummary(task('counter', { counterInitialValue: 15, valueUnit: 'visites' }, 30), [a, b], asOf, b);
  assert.equal(model.result.value, '18 visites');
  assert.equal(model.movement.value, '-1 visites');
});

check('program', () => {
  const slot = (id, index, date, status, extra) =>
    ({ id, index, date, status, title: id, objective: '', startTime: '08:00', endTime: '09:00', durationMinutes: 60, ...extra });
  const first = slot('Séance 1', 1, '2026-12-10', 'done', { lateMinutes: 18, actualStartAt: '2026-12-10T08:18:00Z', actualEndAt: '2026-12-10T09:20:00Z' });
  const next = slot('Séance 2', 2, '2026-12-14', 'planned');
  const model = buildFocusSummary(task('program'), [], asOf, undefined, [first, next], first);
  assert.equal(model.result.value, '1 / 2');
  assert.equal(model.movement.value, '+1 séance');
  assert.equal(model.highlights[1].value, '1');
});

check('pointage_calculation', () => {
  const a = row('pointage_calculation', 'a', 60);
  const b = row('pointage_calculation', 'b', 72, { cashierItems: [
    { id: 'one', product: 'Premier point', quantity: 1, unitPrice: 72, total: 72, priceValidated: false },
    { id: 'two', product: 'Autre point', quantity: 1, unitPrice: 8, total: 8 },
  ] });
  const model = buildFocusSummary(task('pointage_calculation', {}, 80), [a, b], asOf, b);
  assert.equal(model.result.value, '72 points');
  assert.equal(model.movement.value, '+12 points');
  assert.equal(model.rhythm.value, 'Sous le seuil');
  assert.deepEqual(model.result.children[0].children.map((line) => line.value), ['72 points', '0 points']);
});

check('simple', () => {
  const saved = row('simple', 'interval', 102, { durationSeconds: 6120, actualStartAt: '2026-12-12T09:00:00Z',
    actualEndAt: '2026-12-12T10:50:00Z', pauseSeconds: 480 });
  const model = buildFocusSummary(task('simple', { intervalMode: 'time' }, 120), [saved], asOf, saved);
  assert.equal(model.result.value, '102 min');
  assert.equal(model.rhythm.value, '-18 min');
  assert.equal(model.movement.children[0].children[2].value, '8 min');
  const numeric = buildFocusSummary(task('simple', { intervalMode: 'numeric' }), [row('simple', 'numeric', 4)], asOf);
  assert.equal(numeric.result.value, '4 unités');
});

check('chronometer', () => {
  const a = row('chronometer', 'a', 29, { durationSeconds: 29 });
  const b = row('chronometer', 'b', 29, { durationSeconds: 29, pauseSeconds: 10 });
  const model = buildFocusSummary(task('chronometer', {}, 180), [a, b], asOf, b);
  assert.equal(model.result.value, '0,97 min');
  assert.equal(model.movement.value, '+0,48 min');
  assert.equal(model.movement.children[0].children[0].label, 'Pauses');
});

check('evolution', () => {
  const a = row('evolution', 'a', 45, { evolutionStepIndex: 1 });
  const b = row('evolution', 'b', 65, { evolutionStepIndex: 2, evolutionStepLabel: 'Prototype validé' });
  const model = buildFocusSummary(task('evolution'), [a, b], asOf);
  assert.equal(model.result.value, '65 %');
  assert.equal(model.movement.value, '+20 points de pourcentage');
  const measurement = buildFocusSummary(task('evolution', { evolutionMode: 'measurement', valueUnit: 'kg' }), [
    row('evolution', 'measure', 0, { cumulativeValue: 78.5 }),
  ], asOf);
  assert.equal(measurement.result.value, '78,5 kg');
});

assert.deepEqual(new Set(tests), new Set(focusTrackingTypes));
const focusDate = new Date('2026-12-12T12:00:00');
const reviewTask = { ...task('execution', { executionPreciseTimeEnabled: true, executionTimes: ['07:00', '10:00', '18:00'] }), id: 'review' };
const activeProgram = { ...task('program'), id: 'program-started' };
const readyProgram = { ...task('program'), id: 'program-ready' };
const session = { id: 'seance', title: 'Séance 1', date: asOf, startTime: '10:00', status: 'planned', launchMode: 'confirmation' };
const focusEntries = [reviewTask, readyProgram, activeProgram].map((entry) => ({ task: entry, statusKind: 'late', scheduleDate: focusDate }));
const morningDone = row('execution', 'review-morning', 1, { taskId: reviewTask.id, plannedTime: '07:00' });
const recommendations = dayFocusActions(focusEntries, [morningDone], {
  'program-ready': [session], 'program-started': [{ ...session, status: 'in_progress', actualStartAt: focusDate.toISOString() }],
}, focusDate);
assert.deepEqual(recommendations.map((item) => item.label), ['Reprendre la séance', 'Confirmer le départ', 'Déclarer le résultat', 'Voir le créneau']);
assert.equal(recommendations[2].plannedTime, '10:00');
console.log('Priorité Ma journée, créneaux et reprise de séance : OK');
assert.deepEqual(focusPeriodRange(asOf, 'week'), ['2026-12-07', asOf]);
assert.deepEqual(focusPeriodRange(asOf, 'month'), ['2026-12-01', asOf]);
console.log('11 / 11 modèles métier vérifiés avec données fictives.');


const { parseChecklistImport, writePointageItems, readPointageItems, calculatePointageRhythm } = load('utils/pointageChecklist.ts');
assert.deepEqual(parseChecklistImport('1. Vérifier\n- [x] Signer\n☐ Classer\n| Feux | avant |'), ['Vérifier','Signer','Classer','Feux · avant']);
assert.deepEqual(readPointageItems(writePointageItems(['§ Sécurité','Feux, avant et arrière'])), ['§ Sécurité','Feux, avant et arrière']);
const rhythmTask = {...task('pointage', {pointageRhythmTarget:5,pointageRhythmPeriod:'daily'}),id:'check-test'};
const validation = { ...row('pointage','occ',4),taskId:rhythmTask.id,pointageDelta:1,pointageEventDate:'2026-12-13',pointageRevisions:[
 {validatedAt:'2026-12-13T08:00:00Z',date:'2026-12-12',pointageEventDate:'2026-12-13',pointageDelta:3},
 {validatedAt:'2026-12-12T08:00:00Z',date:'2026-12-12',pointageDelta:1},
]};
assert.deepEqual(calculatePointageRhythm(rhythmTask,[validation],'2026-12-13',0), {period:'daily',from:'2026-12-13',actual:4,target:5});
const choices = { ...validation, date: '2026-12-13', pointedCount: 2, pointedTotal:4, pointageResponseMode:'three',
 pointageOptionsSnapshot:[{id:'a',label:'Conforme'},{id:'b',label:'À réparer'},{id:'c',label:'À surveiller'},{id:'d',label:'Immobilisé'}],
 pointageItemsSnapshot:['A','B','C','D'], pointageResponses:{A:'a',B:'b'} };
const choicesSummary = buildFocusSummary(rhythmTask,[choices],'2026-12-13',choices);
assert.equal(choicesSummary.progress,undefined);
assert.equal(choicesSummary.result.children.find(node=>node.label==='Non renseignés').value,'2');
assert.match(choicesSummary.result.children.find(node=>node.label==='Conforme').value,/1 · 25 %/);
console.log('Checklist · import structuré, préservation des libellés, rythme de 4/5 et quatre appréciations sans note globale.');

const { calculateDayScore, consolidateDayScores, defaultDayScoreSettings } = load('utils/dayScore.ts');
const localMidday = new Date(2026, 11, 13, 12);
const makeDayTask = (id, type, goal, more = {}) => ({
  ...task(type, {}, goal), id, title: id, status: 'in_progress', startDate: '2026-12-13', endDate: '2026-12-13', ...more,
});
const dayRow = (id, type, value) => ({ ...row(type, 'row-' + id, value), date: '2026-12-13', taskId:id,
 createdAt: new Date(2026,11,13,11).toISOString() });
const measure = makeDayTask('lecture','counter',24);
const futureAction = makeDayTask('sport','execution',1,{ valueConfig:{executionPreciseTimeEnabled:true, executionTimes:['18:00']} });
const half = dayRow('lecture','counter',12);
const mid = calculateDayScore([measure,futureAction],[half],'2026-12-13',defaultDayScoreSettings,localMidday);
assert.equal(mid.rhythm,100);
assert.equal(mid.progress,25);
assert.equal(mid.entries.find(e=>e.taskId==='sport').status,'upcoming');
assert.equal(calculateDayScore([measure],[half],'2026-12-13',defaultDayScoreSettings,new Date(2026,11,14,0)).progress,50);
const parent=makeDayTask('mère','counter',24);
const child=makeDayTask('sous-Ling','counter',24,{parentTaskId:parent.id});
assert.deepEqual(calculateDayScore([parent,child],[],'2026-12-13',defaultDayScoreSettings,localMidday).entries.map(e=>e.taskId),['sous-Ling']);
const weighted=[['prière',60,60,3],['lecture',24,12,2],['sport',1,1,2],['prospection',5,3,2],['formation',1,0,1]];
const settings={...defaultDayScoreSettings,weights:Object.fromEntries(weighted.map(([id,,,weight])=>[id,weight]))};
const final=calculateDayScore(weighted.map(([id,goal])=>makeDayTask(id,'counter',goal)), weighted.map(([id,,real])=>dayRow(id,'counter',real)),
 '2026-12-13',settings,new Date(2026,11,14,1));
assert.ok(Math.abs(final.progress - 72)<0.001);
assert.equal(calculateDayScore([],[],'2026-12-13',settings,localMidday).progress,null);
assert.equal(consolidateDayScores([{obtained:5,possible:10},{obtained:3,possible:3}]).percent,8/13*100);
console.log('Ma journée · futur exclu du rythme, 100 % à midi, 50 % à la clôture, pondération de 72 %, dédoublonnage et consolidation.');

const { programActivityResults, programActivityPerformance } = load('utils/programActivities.ts');
const { projectProgramSession, sessionProgress } = load('utils/reformV2.ts');
const programmeBase = {id:'s',programTaskId:'p',index:1,title:'Cours',objective:'',date:'2026-12-13',
 startTime:'08:00',endTime:'09:00',durationMinutes:60,status:'planned',validationMode:'review',
 activityItems:[{id:'a',title:'Préparer les supports',phase:'before',unit:'',target:1,required:true},
 {id:'b',title:'Révision',phase:'between',unit:'min',target:100,required:false}]};
const programmeEvents=[{type:'activity-value',id:'a',value:1,at:'2026-12-13T06:00:00Z'},
 {type:'start',actualStartAt:'2026-12-13T08:00:00Z',at:'2026-12-13T08:00:00Z'},
 {type:'finish',observation:'',justification:'',at:'2026-12-13T09:00:00Z'}];
const awaiting=projectProgramSession({...programmeBase,timeline:programmeEvents});
assert.equal(awaiting.status,'pending_review');
assert.equal(sessionProgress([awaiting]).completed,0);
const reported=projectProgramSession({...programmeBase,timeline:[...programmeEvents,
 {type:'approve',at:'2026-12-13T09:01:00Z'}, {type:'report',at:'2026-12-13T09:02:00Z'},
 {type:'activity-value',id:'b',value:60,at:'2026-12-13T10:00:00Z'}]});
assert.equal(reported.status,'reported');
assert.equal(sessionProgress([reported]).completed,1);
assert.deepEqual(programActivityResults(reported,[reported],[],Date.now()).map(x=>x.value),[1,60]);
assert.equal(programActivityPerformance(programActivityResults(reported,[reported],[],Date.now()).filter(x=>x.phase==='between')),60);
console.log('Programme · clôture en attente, validation, rapport, activité inter-séance.');

const { consolidateSources, consolidateRelations, classifyConsolidatedDate } = load('utils/collectiveReport.ts');
const sales = {...makeDayTask('ca','valeur_simple',400000), valueConfig:{valueUnit:'FCFA'}};
const expenses = {...makeDayTask('dep','valeur_simple',400000), valueConfig:{valueUnit:'FCFA'}};
const values = [dayRow('ca','valeur_simple',100000), {...dayRow('ca','valeur_simple',200000),id:'monthly-ca-2'},
 dayRow('dep','valeur_simple',210000)];
const columns=consolidateSources([sales,expenses],[...values, values[0]]);
assert.equal(columns[0].value,300000);
const margin=consolidateRelations(columns,[{id:'margin', type:'calculation', sourceTaskId:'ca',targetTaskId:'dep', formula:'(a−b)/a'},
 {id:'profit',type:'calculation',sourceTaskId:'ca',targetTaskId:'dep',formula:'a-b'}]);
assert.deepEqual(margin.map(x=>x.value),[30,90000]);
assert.equal(consolidateSources([sales],[])[0].value,null);
assert.equal(consolidateRelations([columns[0],{...columns[1],unit:'min'}],[{id:'bad',type:'calculation',sourceTaskId:'ca',targetTaskId:'dep',formula:'a-b'}]).length,0);
assert.equal(classifyConsolidatedDate('2026-12-13','week'),'2026-12-07');
assert.equal(classifyConsolidatedDate('2026-12-13','quarter'),'2026 · T4');
console.log('Combinaisons · dédoublonnage, unités compatibles, marge de 30 % sur les montants cumulés, période.');

const {newQuickDraft,parseQuickLines,guessQuickFormula,quickResult,quickFirstExecution,quickPointNames} = load('utils/quickExecution.ts');
const sample=parseQuickLines('Ciment | 20 | 5 000 | lot A\nSable | 3 | 25 000\nFer | 15 | 7 000\nTransport | 1 | 30 000');
const quick={...newQuickDraft('demo','list_calculated','2026-12-13'),rows:sample.map((cells,i)=>({id:String(i),cells}))};
assert.equal(guessQuickFormula(sample),'product');
assert.equal(quickResult(quick).value,undefined);
quick.formula='product';
assert.equal(quickResult(quick).value,310000);
quick.rows[0].cells[1]='21';
assert.equal(quickResult(quick).value,315000);
quick.hiddenFields=[3];
assert.equal(quickFirstExecution(quick).quickSource.rows[0].cells[3],'lot A');
assert.equal(quickFirstExecution(quick).cashierItems[0].total,105000);
assert.deepEqual(quickPointNames([{id:'a',cells:['Roues']},{id:'b',cells:['Roues']}]),['Roues','Roues (2)']);
const imported={...newQuickDraft('point','pointage_calculation','2026-12-13'),valuedPointage:undefined,cashierItems:undefined,
 rows:[{id:'a',cells:['Un'],answer:'good'},{id:'b',cells:['Deux'],answer:'poor'},{id:'c',cells:['Trois']}],
 weights:{good:'100',poor:'40'}};
assert.equal(quickResult(imported).evaluated,2);
assert.equal(quickResult(imported).value,70);
assert.equal(quickFirstExecution({...imported,rows:[{id:'c',cells:['Trois']}]}),undefined);
console.log('Accès rapide · format du collage, formule explicite, variation 310 000 → 315 000, données masquées, score 70 % sur deux réponses.');

const {occurrencePeriod,scheduledOccurrences,groupedOccurrences,collisionCandidates}=load('utils/lingCalendar.ts');
assert.deepEqual(occurrencePeriod('2026-12-13','week'),['2026-12-07','2026-12-13']);
const twice={...makeDayTask('priere','execution',2),valueConfig:{executionPreciseTimeEnabled:true,executionTimes:['05:00','21:00']}};
const occurrenceRows=scheduledOccurrences([twice],[{...dayRow('priere','execution',1),plannedTime:'05:00'}],{},'2026-12-13','2026-12-13');
assert.deepEqual(occurrenceRows.map(row=>[row.time,row.state]),[['05:00','done'],['21:00','pending']]);
assert.equal(groupedOccurrences(occurrenceRows).length,1);
assert.equal(groupedOccurrences(occurrenceRows)[0].occurrences.length,2);
assert.equal(collisionCandidates(occurrenceRows,occurrenceRows[1],'2026-12-13','05:00').length,1);
console.log('Calendrier · deux créneaux séparés, une ligne compacte, réalisation distincte par occurrence.');

const {quickElapsed,quickClockText}=load('utils/quickExecution.ts');
const r=(tool,action,rows=[])=>({...newQuickDraft('v2',tool,'2026-12-13'),action,rows});
const frozenClock={startedAt:1000,runningSince:null,elapsed:1425000,endedAt:1500000};
assert.equal(quickElapsed({startedAt:1000,runningSince:3000,elapsed:1000},5000),3000);
assert.equal(quickElapsed(frozenClock,5000000),1425000);
assert.equal(quickClockText(1425),'00:23:45');
assert.equal(quickFirstExecution(r('chronocompta',{clock:frozenClock,chunkMinutes:'5'})).chronocomptaHits,4);
assert.equal(quickFirstExecution(r('valeur_simple',{measure:35000,mode:'cumulative'})).cumulativeValue,35000);
assert.equal(quickFirstExecution(r('execution',{})),undefined);
assert.equal(quickFirstExecution(r('execution',{answer:'not_done'})).status,'not_done');
assert.equal(quickFirstExecution(r('simple',{clock:{...frozenClock,elapsed:9300000}})).simpleValue,155);
assert.equal(quickFirstExecution(r('rechute',{events:[1,100000]})).relapseEvent,'relapse');
assert.equal(quickFirstExecution(r('todo',{workMode:'workflow'},[
  {id:'one',cells:['Rapport','Arnaud','15/12'],answer:'validated'},
  {id:'two',cells:['Relire'],answer:'progress'},
])).pointedCount,1);
console.log('Nouvel accès rapide · pause, score par palier, valeur, non fait, intervalle, rechute et workflow.');

const {taskPlanningSlots,plannedExecutionTimesOnDate,isTaskPlannedOnDate}=load('utils/dailyProgress.ts');
const moving={...task('execution',{executionPreciseTimeEnabled:true,executionTimes:['08:00','16:00']}),
  startDate:'2026-12-13',endDate:'2026-12-13',reporting:{frequency:'once'},calendarMoves:{
    '2026-12-13@16:00':{sourceDate:'2026-12-13',sourceTime:'16:00',date:'2026-12-14',time:'09:00',reason:'Test'},
  }};
assert.deepEqual(plannedExecutionTimesOnDate(moving,'2026-12-13'),['08:00']);
assert.deepEqual(plannedExecutionTimesOnDate(moving,'2026-12-14'),['09:00']);
assert.equal(taskPlanningSlots(moving,'2026-12-14')[0].sourceDate,'2026-12-13');
assert.equal(isTaskPlannedOnDate(moving,'2026-12-14'),true);
assert.equal(calculateDayScore([moving],[],'2026-12-14',undefined,new Date('2026-12-14T12:00:00')).entries[0].target,1);
console.log('Reprogrammation · occurrence unique, trace d’origine, jour de destination et cible cohérente.');


const {validateCountingStep}=load('utils/countingEntry.ts');
const sequentialColumns=[
  {id:'col1',label:'Élément',type:'text',required:true},
  {id:'col2',label:'Référence',type:'text'},
  {id:'col3',label:'Quantité',type:'number'},
];
assert.equal(validateCountingStep(sequentialColumns,{},0).issue,'Champ requis');
assert.deepEqual(validateCountingStep(sequentialColumns,{col1:'Toyota'},0),{step:1});
assert.deepEqual(validateCountingStep(sequentialColumns,{col1:'Toyota',col2:'LT 245 AB'},1),{step:2});
assert.deepEqual(validateCountingStep(sequentialColumns,{col1:'Toyota',col2:'LT 245 AB',col3:'2'},2),
  {row:{col1:'Toyota',col2:'LT 245 AB',col3:2}});
const {quickCashierItems,updateQuickCashier}=load('utils/quickExecution.ts');
const {parseCashierPurchase,getCashierPurchaseAlternatives}=load('utils/cashier.ts');
const sharedCashier=updateQuickCashier(quick,[parseCashierPurchase('Ciment 5x8000'),parseCashierPurchase('Transport 15000')]);
assert.equal(quickFirstExecution(sharedCashier).value,55000);
assert.equal(quickFirstExecution(sharedCashier).cashierItems[0].quantity,5);
const converted={...quick,cashierItems:quickCashierItems(quick)};
assert.equal(quickFirstExecution(converted).value,315000);
assert.equal(quickFirstExecution(converted).quickSource.rows[0].cells[3],'lot A');
assert(getCashierPurchaseAlternatives('Ciment 15 8000').length>1);
console.log('Éditeurs communs · saisie séquentielle, calcul libre, ambiguïté et anciens brouillons.');



const multipleDraft={...sharedCashier,calculated:{organisation:'multiple',reference:'budget',groups:false,title:'Achats du lundi',incomplete:true}};
const pendingList=quickFirstExecution(multipleDraft);
assert.equal(pendingList.status,'pending');
assert.equal(pendingList.listeStatut,'a_completer');
assert.equal(pendingList.listeTitre,'Achats du lundi');
assert.equal(quickFirstExecution({...multipleDraft,calculated:{...multipleDraft.calculated,title:' '}}),undefined);
const completedList=quickFirstExecution({...multipleDraft,calculated:{...multipleDraft.calculated,incomplete:false}});
assert.equal(completedList.status,'done');
assert.equal(completedList.listeStatut,'complete');
assert.equal(completedList.value,55000);
assert.equal(quickFirstExecution(sharedCashier).listIncomplete,undefined);
console.log('Variantes de liste · titre obligatoire en multiple, reprise et clôture distinctes, valeur conservée.');


const completeFollow={...completedList,taskId:'ling',id:'later',listeId:undefined,createdAt:'2026-12-13T15:00:00.000Z'};
const pendingFollow={...pendingList,taskId:'ling',id:'initial',createdAt:'2026-12-13T12:00:00.000Z'};
const followedList=buildFocusSummary(task('list_calculated',{listType:'multiple',listeOrganisation:'multiple',listeReference:'budget',listeDevise:'FCFA'},95000),
  [pendingFollow,completeFollow],'2026-12-13');
assert.match(followedList.result.value,/55[\s\u202f]000/);
assert.equal(followedList.result.children.length,1);
console.log('Liste multiple · réouverture et clôture du même titre reconnues comme une seule liste.');


const {executionRoute}=load('utils/executionNavigation.ts');
for(const type of ['list_calculated','counting_list','pointage','pointage_calculation','valeur_simple','counter','execution','evolution','simple','chronometer','chronocompta','rechute','program']){
 const source=task(type,type==='simple'?{intervalMode:'time'}:{});
 const route=executionRoute(source,{openExecution:true});
 assert.equal(route.params.taskId,source.id);
 assert(!route.pathname.includes('Quick'));
}
console.log('Mes outils · les 13 types utilisent la navigation métier existante.');


// Un outil ne devient un engagement qu'après activation explicite du suivi.
const nativeOnly={...task('execution',{}),toolOnly:true,startDate:'2026-12-13',endDate:'2026-12-13'};
assert.equal(isTaskPlannedOnDate(nativeOnly,'2026-12-13'),false);
assert.equal(calculateDayScore([nativeOnly],[],'2026-12-13').entries.length,0);
assert.equal(isTaskPlannedOnDate({...nativeOnly,toolOnly:false},'2026-12-13'),true);
for(const [type,config] of [['simple',{intervalMode:'numeric'}],['simple',{intervalMode:'time'}],['evolution',{evolutionMode:'measurement'}],['evolution',{evolutionMode:'steps'}]]){
 const original=task(type,config);
 assert.deepEqual(executionRoute({...original,toolOnly:true},{openExecution:true}),executionRoute(original,{openExecution:true}));
}
console.log('Outils natifs · exclusion du planning et du score avant suivi; variantes partagées avec la fiche Ling.');

const {authReturnPath,protectedReturnPath}=load('utils/authReturn.ts');
assert.equal(authReturnPath('/GroupInviteScreen?token=abc'),'/GroupInviteScreen?token=abc');
assert.equal(authReturnPath('https://example.org'),'/journee');
assert.equal(authReturnPath('//example.org'),'/journee');
assert.equal(authReturnPath('/login?returnTo=/login'),'/journee');
assert.equal(protectedReturnPath('/GroupInviteScreen',{token:'a+b&c',returnTo:'https://example.org'}),'/GroupInviteScreen?token=a%2Bb%26c');
const consultationTask={...nativeOnly,toolOnly:false,consultationOnly:true,trackingType:'combination',combinationId:'consultation'};
assert.equal(isTaskPlannedOnDate(consultationTask,'2026-12-13'),false);
assert.equal(calculateDayScore([consultationTask],[],'2026-12-13').entries.length,0);
assert.equal(executionRoute(consultationTask).pathname,'/CombinationWindowScreen');
console.log('Accès groupe · destination conservée, redirections externes rejetées; combinaison simple exclue du planning et du score.');
