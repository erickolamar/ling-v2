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
  const { outputText } = ts.transpileModule(fs.readFileSync(absolute, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  const resolve = (name) => { if (name.startsWith('@/')) return load(name.slice(2) + '.ts');
    if (name.startsWith('.')) { const base = path.join(path.dirname(file), name); for (const e of ['.ts', '/index.ts']) if (fs.existsSync(root + base + e)) return load(base + e); }
    return native(name); };
  new Function('module', 'exports', 'require', outputText)(module, module.exports, resolve);
  return module.exports;
}
const V = load('utils/dayValidation.ts');
const now = new Date('2026-12-19T15:00:00');
const dates = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19'];
const task = (id, type, target, extra = {}) => ({ id, ownerId: 'd', title: id, startDate: '2026-12-01', endDate: '2026-12-31', trackingType: type,
  valueConfig: {}, targetValue: target, reporting: { frequency: 'daily', notes: '' }, executionTime: '08:00', ...extra });
let n = 0;
const rowsOf = (t, values) => values.flatMap((v, i) => v == null ? [] : [{ id: 'r' + n++, taskId: t.id, date: dates[i], status: 'done', value: t.trackingType === 'chronometer' ? v * 60 : v, ...(t.trackingType === 'chronometer' ? { durationSeconds: v * 60 } : {}), trackingType: t.trackingType, createdAt: dates[i] + 'T09:00:00.000Z' }]);
const marks = (t, values, settings) => V.lingDays(t, rowsOf(t, values), dates, settings, now).map((d) => d.mark).join('');

// seuils : 80 pile reste partiel, 20 pile reste partiel
assert.equal(V.markOf(80, true), 'o'); assert.equal(V.markOf(80.1, true), 'y'); assert.equal(V.markOf(20, true), 'o'); assert.equal(V.markOf(19.9, true), 'n');
assert.equal(V.markOf(50, false), 't'); assert.equal(V.markOf(null, true), '');
// seuil 100 : seul 100 % valide ; seuil 50 : 60 % valide
assert.equal(V.markOf(99, true, 100), 'o'); assert.equal(V.markOf(100, true, 100), 'y'); assert.equal(V.markOf(60, true, 50), 'y');

// 5 verres : 2,1,0,4,5 + aujourd'hui 3
const eau = task('eau', 'counter', 5);
assert.equal(marks(eau, [2, 1, 0, 4, 5, 3]), 'oonoyt');
assert.equal(marks(eau, [2, 1, 7, 4, 5, 3]), 'ooyoyt');
const days = V.lingDays(eau, rowsOf(eau, [2, 1, 0, 4, 5, 3]), dates, undefined, now);
const tally = V.tallyDays(days, V.thresholdOf(eau));
assert.deepEqual([tally.validated, tally.counted, tally.pending], [1, 5, true]);
assert.equal(V.tallyText(tally), '1 jour sur 5');
// seuil propre : 3/5 (60 %) valide avec 50
assert.equal(marks({ ...eau, dayThreshold: 50 }, [2, 1, 0, 3, 5, 3]), 'oonyyy');
assert.equal(V.markOf(60, true, V.thresholdOf({ ...eau, dayThreshold: 50 })), 'y');
// durée : 50/60 min = 83 % reste partiel par défaut (objectif atteint), validé si on règle 80
const etude = task('etu', 'chronometer', 3600);
assert.equal(V.thresholdOf(etude), 100);
assert.equal(marks(etude, [60, 50, 30, 10, 75, 20]).slice(0, 5), 'yoony');
assert.equal(marks(etude, [60, 50, 30, 10, 75, 20], { weights: {}, excluded: [], restDays: [], closingTime: '24:00', validThreshold: 80 }).slice(0, 5), 'yyony');
// petit objectif entier : 80 % général
assert.equal(V.thresholdOf(eau), 80);
assert.equal(V.thresholdOf(eau, { validThreshold: 60 }), 60);
// types sans pourcentage de jour
const budget = V.lingDays(task('bud', 'list_calculated', 50000), [], dates, undefined, now);
assert.equal(V.hasDayScore(budget), false);
assert.equal(V.tallyDays(budget).counted, 0);
// semaines d'un mois : décembre 2026 démarre un mardi
const weeks = V.weeksOf(V.monthDates('2026-12'));
assert.deepEqual(weeks.map((w) => [w.number, w.from, w.to, w.dates.length]), [[49, '2026-12-01', '2026-12-06', 6], [50, '2026-12-07', '2026-12-13', 7], [51, '2026-12-14', '2026-12-20', 7], [52, '2026-12-21', '2026-12-27', 7], [53, '2026-12-28', '2026-12-31', 4]]);
console.log('day validation OK');
// ce que représente un ✓ selon la fréquence
const unit = (f, t = 'counter') => V.validationUnitOf({ reporting: { frequency: f }, trackingType: t }).kind;
assert.equal(unit('daily'), 'day'); assert.equal(unit('weekdays:1,3'), 'day');
assert.equal(unit('weekly'), 'occurrence'); assert.equal(unit('monthly'), 'occurrence'); assert.equal(unit('rule:nth:1:dim'), 'occurrence');
assert.equal(unit('once'), 'period'); assert.equal(unit('duration:7'), 'period');
console.log('validation unit OK');
// réalisations : comptes 7/10, heure inscrite
const R = load('utils/realisations.ts');
const eau2 = task('eau2', 'counter', 4);
const rd = R.realisationDays(eau2, rowsOf(eau2, [4, 3, 2, 4, 1, 3]), dates, undefined, now);
assert.deepEqual(rd.map((d) => [d.done, d.due]), [[4, 4], [3, 4], [2, 4], [4, 4], [1, 4], [3, 4]]);
assert.ok(rd[5].dueNow >= 2 && rd[5].dueNow <= 3);
const tl = R.tallyRealisations(rd, 80);
assert.equal(tl.unit, 'realisations');
assert.equal(R.countText(tl).split('/')[1], String(4 * 5 + rd[5].dueNow));
assert.equal(rd[0].items.length, 4);
assert.ok(rd[4].items.filter((i) => i.status === 'n').length === 3);
const etude2 = task('etu2', 'chronometer', 3600);
const rq = R.realisationDays(etude2, rowsOf(etude2, [60, 50, 30, 10, 75, 20]), dates, undefined, now);
assert.equal(rq[0].countable, false);
assert.equal(R.tallyRealisations(rq, 100).unit, 'jours');
console.log('realisations OK');
// ── niveaux de suivi : Libre / Vigilant / Rigoureux (ce qu'on juge), indépendants de l'affichage ──
const F = load('utils/followLevel.ts');
assert.equal(F.followLevelOf({}), 'vigilant');
assert.equal(F.followLevelOf({ followLevel: 'libre' }), 'libre');
assert.equal(F.followLevelOf({ followLevel: 'n’importe quoi' }), 'vigilant');
assert.equal(F.timeToleranceOf({}), 30);
assert.equal(F.timeToleranceOf({ timeToleranceMin: 0 }), 0);
const vals = [2, 1, 0, 4, 4, 3];
const byLevel = (level) => ({ ...task('lv' + level, 'counter', 4), followLevel: level });
// Vigilant et Rigoureux : mêmes marques indicatives ; Libre : seuls les jours validés se marquent
assert.equal(marks(byLevel('vigilant'), vals), 'oonyyt');
assert.equal(marks(byLevel('rigoureux'), vals), 'oonyyt');
assert.deepEqual(V.lingDays(byLevel('libre'), rowsOf(byLevel('libre'), vals), dates, undefined, now).map((d) => d.mark), ['', '', '', 'y', 'y', 't']);
// Libre : le bilan de la période reste « en cours » (t) tant que la période n'est pas finie, jugé ensuite
const libreDays = V.lingDays(byLevel('libre'), rowsOf(byLevel('libre'), vals), dates, undefined, now);
assert.equal(V.tallyDays(libreDays, 80).mark, 't');
const libreClosed = libreDays.filter((d) => d.closed);
assert.notEqual(V.tallyDays(libreClosed, 80).mark, 't');
// le niveau de suivi ne change jamais le calcul du pourcentage
assert.deepEqual(libreDays.map((d) => d.progress), V.lingDays(byLevel('vigilant'), rowsOf(byLevel('vigilant'), vals), dates, undefined, now).map((d) => d.progress));
// réalisations d'un jour d'exécution à heures inscrites : à l'heure, en retard, ratée, selon la tolérance de la Ling
const exe = (level, tol) => ({ ...task('ex' + level, 'execution', 2), followLevel: level, timeToleranceMin: tol,
  valueConfig: { executionPreciseTimeEnabled: true, executionTimes: ['08:00', '12:00'] } });
const exRow = (t, time, planned) => ({ id: 'e' + n++, taskId: t.id, date: '2026-12-18', status: 'done', value: 1, plannedTime: planned, createdAt: `2026-12-18T${time}:00`, actualEndAt: `2026-12-18T${time}:00`, trackingType: 'execution' });
const statuses = (level, tol, rows) => { const t = exe(level, tol); const r = R.realisationDays(t, rows(t), ['2026-12-18'], undefined, now)[0]; return r.items.map((i) => i.status).join(','); };
assert.equal(statuses('vigilant', 30, (t) => [exRow(t, '08:10', '08:00'), exRow(t, '12:20', '12:00')]), 'y,y');
assert.equal(statuses('vigilant', 15, (t) => [exRow(t, '08:10', '08:00'), exRow(t, '12:20', '12:00')]), 'y,late');
assert.equal(statuses('vigilant', 30, (t) => [exRow(t, '08:05', '08:00')]), 'y,n');
assert.equal(statuses('libre', 30, (t) => [exRow(t, '08:05', '08:00')]), 'y,skip');
assert.equal(statuses('libre', 0, (t) => [exRow(t, '08:40', '08:00'), exRow(t, '12:20', '12:00')]), 'y,y');
// plage de réalisation : fait en dehors de la plage = « hors plage » (½ point), sauf en Libre
const win = (level) => ({ ...exe(level, 30), scheduleWindows: [{ id: 'w', startTime: '07:00', endTime: '13:00' }] });
const offStatus = (level) => { const t = win(level); return R.realisationDays(t, [exRow(t, '08:00', '08:00'), exRow(t, '15:30', '12:00')], ['2026-12-18'], undefined, now)[0].items.map((i) => i.status).join(','); };
assert.equal(offStatus('vigilant'), 'y,off');
assert.equal(offStatus('libre'), 'y,y');
// barème de discipline : seulement Vigilant/Rigoureux, jamais Libre ; ponctualité ½ point pour retard/hors plage
const dd = (level, rows) => { const t = { ...win(level) }; const days = R.realisationDays(t, rows(t), ['2026-12-18'], undefined, now); return R.disciplineOf(t, days); };
assert.equal(dd('libre', (t) => [exRow(t, '08:00', '08:00')]), null);
const dr = dd('rigoureux', (t) => [exRow(t, '08:00', '08:00'), exRow(t, '15:30', '12:00')]);
assert.equal(dr.applicable, true);
assert.equal(dr.punctuality, 75);
assert.equal(dr.regularity, 100);
const dm = dd('rigoureux', (t) => [exRow(t, '08:00', '08:00')]);
assert.equal(dm.regularity, 50);
console.log('follow levels OK');
// « N fois sous le rythme » sans rattrapage : chaque jour compte seul
const P = load('utils/rhythmPace.ts');
const expectedAt = (d) => { const start = new Date('2026-12-14T00:00:00').getTime(); return Math.max(0, (d.getTime() - start) / 86400000 * 4); };
const doneByDay = new Map([['2026-12-14', 2], ['2026-12-15', 4], ['2026-12-16', 0], ['2026-12-17', 4], ['2026-12-18', 1]]);
const pace = P.computePace({ expectedAt, doneByDay, startKey: '2026-12-14', now: new Date('2026-12-19T09:00:00'), carry: false });
assert.equal(pace.lateCount, 4); // 3 jours passés + aujourd'hui (0 fait à 9 h)
assert.deepEqual(pace.lateDays.slice(0, 3), ['2026-12-14', '2026-12-16', '2026-12-18']);
console.log('pace OK');
// chronomètre : la durée est enregistrée en secondes, l'objectif en minutes
const chr = V.lingDays(task('chr', 'chronometer', 3600), rowsOf(task('chr', 'chronometer', 3600), [25]), [dates[0]], undefined, now)[0];
assert.equal(chr.actual, 25);
assert.equal(Math.round(chr.progress), 42);
// niveau commun (Ma journée) : une Ling sans niveau propre le suit ; un niveau propre l'emporte
const sLibre = { weights: {}, excluded: [], restDays: [], closingTime: '24:00', defaultFollowLevel: 'libre' };
assert.equal(F.followLevelOf({}, 'libre'), 'libre');
assert.equal(F.followLevelOf({ followLevel: 'rigoureux' }, 'libre'), 'rigoureux');
assert.deepEqual(V.lingDays(task('cm', 'counter', 4), rowsOf(task('cm', 'counter', 4), vals), dates, sLibre, now).map((d) => d.mark), ['', '', '', 'y', 'y', 't']);
assert.equal(V.lingDays({ ...task('cm2', 'counter', 4), followLevel: 'vigilant' }, rowsOf(task('cm2', 'counter', 4), vals), dates, sLibre, now)[0].mark, 'o');
assert.equal(F.followPeriodOf({ followPeriod: 'week' }), 'week');
assert.equal(F.followPeriodOf({ followPeriod: null }), undefined);
console.log('default level OK');
// un compteur en minutes ou à pas de 5 ne se compte pas en réalisations
assert.equal(R.isCountable(task('c1', 'counter', 4, { valueConfig: { counterStep: 1, valueUnit: 'verres' } }), 4), true);
assert.equal(R.isCountable(task('c2', 'counter', 15, { valueConfig: { counterStep: 5, valueUnit: 'min' } }), 15), false);
assert.equal(R.isCountable(task('c3', 'counter', 4, { valueConfig: { counterStep: 1, valueUnit: 'min' } }), 4), false);
console.log('countable OK');
// Ling « sans suivi » (outil, consultation, combinaison, archivée) : aucune marque, aucun compte, aucune discipline
const DS = load('utils/dayScore.ts');
const exclu = [{ toolOnly: true }, { consultationOnly: true }, { archived: true }, { trackingType: 'combination' }];
for (const extra of exclu) {
  const t = { ...task('sx', extra.trackingType ?? 'counter', 4), ...extra, followLevel: 'rigoureux' };
  const rows = rowsOf(t, [4, 0, 2, 4, 1, 3]);
  const days = R.realisationDays(t, rows, dates, undefined, now);
  assert.equal(V.hasDayScore(days), false, JSON.stringify(extra));
  assert.equal(days.every((d) => d.mark === '' && !d.countable), true);
  assert.equal(R.disciplineOf(t, days), null);
  assert.equal(R.tallyRealisations(days, 80).due, 0);
}
// et ils ne diluent pas « Ma journée » des autres Ling
const normal = task('nrm', 'counter', 4);
const outil = { ...task('out', 'counter', 4), toolOnly: true };
const dayRows = [...rowsOf(normal, [4]), ...rowsOf(outil, [0])].map((r) => ({ ...r, date: dates[0] }));
const dsc = DS.calculateDayScore([normal, outil], dayRows, dates[0], undefined, now);
assert.deepEqual(dsc.entries.map((e) => e.taskId), ['nrm']);
console.log('sans suivi OK');
// Rapport d'exécution (enregistré) / rapport de suivi (consolidé, exigible, supervision)
const FR = load('utils/followReport.ts');
const ex = (id, date, v, status, extra = {}) => ({ id, taskId: 't', ownerId: 'd', date, status: 'done', value: v, trackingType: 'counter', reportStatus: status, createdAt: `${date}T0${id.length}:30:00`, ...extra });
const rowsF = [ex('a', '2026-12-14', 3, 'saved'), ex('bb', '2026-12-14', 2, 'saved'), ex('ccc', '2026-12-15', 4, 'saved'), ex('d', '2026-12-13', 9, 'sent', { reportKind: 'reporting', reportSnapshot: { at: '2026-12-13', total: 9, lines: [] } }), ex('e', '2026-12-16', 1, 'awaiting')];
const pend = FR.pendingForFollow(rowsF);
assert.equal(pend.length, 3, 'seuls les rapports d’exécution enregistrés sont à consolider');
const lastF = FR.lastFollowReport(rowsF);
assert.equal(lastF.id, 'd');
const sumF = FR.summarizeFollow(pend, lastF);
assert.equal(sumF.count, 3); assert.equal(sumF.added, 9); assert.equal(sumF.previousTotal, 9);
assert.deepEqual(sumF.days.map((d) => [d.date, d.count, d.value]), [['2026-12-14', 2, 5], ['2026-12-15', 1, 4]]);
const tk = (dueTime) => ({ reporting: { frequency: 'daily', notes: '', dueTime } });
assert.equal(FR.followDue(tk('20:00'), 3, new Date('2026-12-19T15:00:00')), false, 'pas exigible avant l’heure');
assert.equal(FR.followDue(tk('20:00'), 3, new Date('2026-12-19T20:05:00')), true);
assert.equal(FR.followDue(tk('20:00'), 0, new Date('2026-12-19T21:00:00')), false, 'rien à consolider');
assert.equal(FR.followDue(tk(undefined), 2, new Date('2026-12-19T08:00:00')), true);
const after = { reporting: { supervision: 'afterReport' } }, live = { reporting: { supervision: 'live' } };
assert.deepEqual(FR.supervisorSees(after, { reportStatus: 'saved' }), { data: true, reportText: false }, 'données dès l’enregistrement, pas le texte du rapport d’exécution');
assert.deepEqual(FR.supervisorSees(after, { reportStatus: 'awaiting' }), { data: false, reportText: false });
assert.deepEqual(FR.supervisorSees(after, { reportStatus: 'sent' }), { data: true, reportText: true }, 'suivi visible après envoi');
assert.deepEqual(FR.supervisorSees(live, { reportStatus: 'awaiting' }), { data: true, reportText: true }, 'temps réel');
console.log('rapports exécution / suivi OK');
// Pulse (recette bnk Pulse V1.1) et saisie programmée
const PU = load('utils/pulse.ts');
{
  let hist = [];
  const mk = () => { hist = []; return new PU.Pulse({ initial: 3, onCommit: (v) => hist.push(v), getEntered: () => hist.reduce((a, b) => a + b, 0), onClearEntered: () => { hist = []; } }); };
  let p = mk(); p.tap(); assert.deepEqual(hist, [3]); assert.equal(p.value, 3, 'initial 3, clic : +3 enregistré, valeur conservée');
  p = mk(); p.gesture('up'); p.tap(); p.tap(); assert.equal(p.value, 23); assert.deepEqual(hist, [], '↑ puis deux clics : 23, aucun pointage');
  p.gesture('left'); p.tap(); assert.equal(p.value, 13, '← puis clic : 13, pas −10');
  p.gesture('down'); p.tap(); assert.equal(p.value, 12, '↓ puis clic : 12, pas −1');
  p.finish(); assert.equal(p.edit, false); assert.equal(p.value, 12); assert.deepEqual(hist, []);
  p.tap(); assert.deepEqual(hist, [12], 'clic central : +12 enregistré');
  // appui long : (saisie, bouton) (23,23) → (0,23) → (0,3) → (0,0) → (0,3)
  p = mk(); p.value = 23; hist = [23];
  p.longPress(); assert.deepEqual([hist.length, p.value], [0, 23]);
  p.longPress(); assert.equal(p.value, 3);
  p.longPress(); assert.equal(p.value, 0);
  p.longPress(); assert.equal(p.value, 3);
  p = mk(); p.gesture('right'); const v0 = p.value; p.longPress(); assert.equal(p.value, v0 + 1, 'appui long en modification : répète le pas');
  p = new PU.Pulse({ initial: 5, signed: false }); p.gesture('left'); p.tap(); assert.equal(p.value, 6, 'signe négatif interdit');
  p = new PU.Pulse({ initial: 999999, max: 1000000 }); p.gesture('up'); p.tap(); assert.equal(p.value, 1000000, 'borné au maximum');
}
const PE = load('utils/programmedEntry.ts');
{
  const at = (h, m) => new Date(2026, 11, 20, h, m, 0);
  const T = ['08:00', '14:00', '20:00'];
  const st = (now, done = [], o = {}) => PE.pointStates(T, new Set(done), now, { openMin: 30, toleranceMin: 0, ...o });
  let s = st(at(13, 48), ['08:00']);
  assert.deepEqual(s.map((p) => p.state), ['done', 'open', 'upcoming']);
  assert.equal(s[1].minutesTo, 12); assert.equal(s[1].current, true); assert.equal(s[2].opensAt, '19:30');
  assert.equal(PE.countdownText(12), '12 min'); assert.equal(PE.countdownText(65), '1 h 05');
  s = st(at(14, 8), ['08:00']);
  assert.equal(s[1].state, 'late'); assert.equal(s[1].lateMin, 8, 'retard non permis : signalé');
  s = st(at(14, 8), ['08:00'], { toleranceMin: 30 });
  assert.equal(s[1].state, 'open'); assert.equal(s[1].lateMin, 8, 'retard toléré : pointable, retard noté');
  s = st(at(19, 40), ['08:00']);
  assert.deepEqual(s.map((p) => p.state), ['done', 'missed', 'open'], 'le suivant s’ouvre : le précédent est manqué');
  assert.equal(PE.currentPoint(s).time, '20:00');
  s = st(at(6, 0));
  assert.deepEqual(s.map((p) => p.state), ['upcoming', 'upcoming', 'upcoming']); assert.equal(PE.currentPoint(s), undefined, 'rien d’actif avant l’ouverture');
  assert.deepEqual(PE.entryTimesOf({ valueConfig: { executionTimes: ['20:00', '08:00', 'x', '08:00'] } }), ['08:00', '20:00']);
  assert.equal(PE.amountOf({ valueConfig: { simpleDefaultValue: 20, entryAmounts: { '12:00': 30 } } }, '12:00'), 30);
  assert.equal(PE.amountOf({ valueConfig: { simpleDefaultValue: 20 } }, '07:00'), 20);
  assert.equal(PE.entryTypeOf({ valueConfig: {} }), 'libre'); assert.equal(PE.presentationOf({ valueConfig: {} }), 'cards');
  assert.deepEqual([...PE.doneTimesOn([{ date: '2026-12-20', status: 'done', plannedTime: '08:00' }, { date: '2026-12-19', status: 'done', plannedTime: '14:00' }], '2026-12-20')], ['08:00']);
}
console.log('pulse et saisie programmée OK');
{
  assert.equal(F.followLevelOf({ followLevel: 'sans_suivi' }), 'sans_suivi');
  assert.equal(F.isTracked('sans_suivi'), false); assert.equal(F.isTracked('libre'), true);
  assert.equal(F.FOLLOW_LEVELS[0].id, 'sans_suivi');
  const task = { id: 'rdv', title: 'Rendez-vous', trackingType: 'execution', startDate: '2026-12-01', endDate: '2026-12-31', targetValue: 1, valueConfig: {}, reporting: { frequency: 'daily' }, followLevel: 'sans_suivi' };
  const score = DS.calculateDayScore([task], [], '2026-12-20', DS.defaultDayScoreSettings, new Date('2026-12-20T20:00:00'), {});
  assert.equal(score.entries.length, 0, 'Sans suivi : hors du score de discipline');
  console.log('sans suivi OK');
}
{
  const W = load('utils/whereIAm.ts');
  const day = (date, items, extra = {}) => { const done = items.filter((i) => i[1] !== 'n' && i[1] !== 'todo').length; return { date, progress: done / items.length * 100, closed: true, mark: '', actual: done, target: items.length, unit: 'fois', threshold: 80, expected: 0, late: false, countable: true, done, due: items.length, dueNow: 0,
    items: items.map(([time, status, doneAt], i) => ({ key: date + i, time, label: '', status, raw: status, doneAt })), ...extra }; };
  const ok = [['06:00', 'y'], ['12:00', 'y'], ['18:00', 'y']];
  const list = [day('2026-12-16', ok), day('2026-12-17', ok), day('2026-12-18', [['06:00', 'y'], ['12:00', 'n'], ['18:00', 'y']]), day('2026-12-19', [['06:00', 'late', '07:10'], ['12:00', 'y'], ['18:00', 'y']]),
    day('2026-12-21', [['06:00', 'y'], ['12:00', 'y'], ['18:00', 'late', '18:25']]), day('2026-12-22', [['06:00', 'y'], ['12:00', 'todo'], ['18:00', 'todo']], { closed: false })];
  const m = W.whereIAm(list, 'rigoureux', '2026-12-22');
  assert.equal(m.pill, 'À reprendre vite'); assert.equal(m.head, 'Un écart à chacun de tes 3 derniers jours'); assert.equal(m.clean, 2);
  assert.deepEqual(m.last.map((d) => [d.label, d.main, d.sub]), [['ven. 18', '12:00', 'pas fait'], ['sam. 19', '06:00', 'fait à 07:10'], ['lun. 21', '18:00', 'fait à 18:25']]);
  assert.deepEqual(m.next, { value: '12:00', label: 'Prochaine heure aujourd’hui' });
  // Vigilant : le retard ne compte pas comme un écart ; un seul reste.
  const v = W.whereIAm(list, 'vigilant', '2026-12-22'); assert.equal(v.clean, 4); assert.equal(v.head, 'Un seul écart sur tes 3 derniers jours');
  // Libre : aucun reproche ; Sans suivi et premier jour : rien.
  const l = W.whereIAm(list, 'libre', '2026-12-22'); assert.equal(l.tone, 'plain'); assert.ok(l.last.every((d) => d.tone !== 'bad')); assert.equal(l.note, undefined);
  assert.equal(W.whereIAm(list, 'sans_suivi', '2026-12-22'), null); assert.equal(W.whereIAm(list.slice(-1), 'rigoureux', '2026-12-22'), null);
  assert.equal(W.whereIAm(list.slice(0, 2), 'rigoureux', '2026-12-22').head, 'Aucun écart depuis le début');
  // Sans heures : la quantité du jour.
  const eau2 = [day('2026-12-21', [], { progress: 60, actual: 3, target: 5, unit: 'verres', items: [] }), day('2026-12-22', [], { progress: 40, actual: 2, target: 5, unit: 'verres', items: [], closed: false })];
  const e = W.whereIAm(eau2, 'vigilant', '2026-12-22'); assert.deepEqual([e.last[0].main, e.last[0].sub], ['3', 'sur 5 verres']); assert.deepEqual(e.next, { value: '3', label: 'verres encore à faire aujourd’hui' });
  const et = W.whereIAm([{ ...eau2[0], unit: 'unités', target: 60, actual: 0 }, { ...eau2[1], unit: 'unités', target: 60, actual: 20 }], 'vigilant', '2026-12-22', 'chronometer');
  assert.deepEqual([et.last[0].sub, et.next.value, et.next.label], ['sur 60 min', '40', 'min encore à faire aujourd’hui']);
  // Midi oublié : c'est midi qui est dit « pas fait », pas la dernière heure du jour.
  const R = load('utils/realisations.ts');
  const p3 = { id: 'p3', trackingType: 'execution', startDate: '2026-12-01', endDate: '2026-12-31', targetValue: 93, valueConfig: { executionPreciseTimeEnabled: true, executionTimes: ['06:00', '12:00', '18:00'] }, reporting: { frequency: 'daily' }, followLevel: 'rigoureux', timeToleranceMin: 0 };
  const done = (h, planned) => ({ id: h, taskId: 'p3', date: '2026-12-20', status: 'done', value: 1, trackingType: 'execution', createdAt: new Date(`2026-12-20T${h}:00`).toISOString(), ...(planned ? { plannedTime: planned } : {}) });
  const midi = R.realisationDays(p3, [done('06:00', '06:00'), done('18:00', '18:00')], ['2026-12-20'], DS.defaultDayScoreSettings, new Date('2026-12-22T09:00:00'))[0];
  assert.deepEqual(midi.items.map((i) => [i.time, i.raw]), [['06:00', 'y'], ['12:00', 'n'], ['18:00', 'y']]);
  const near = R.realisationDays(p3, [done('17:58')], ['2026-12-20'], DS.defaultDayScoreSettings, new Date('2026-12-22T09:00:00'))[0];
  assert.deepEqual(near.items.map((i) => i.raw), ['n', 'n', 'y'], 'sans heure prévue : l’heure la plus proche');
  // Les faits : quels jours, quelle heure, ce qui s'est passé.
  const f = W.whereFacts(list, 'rigoureux');
  assert.deepEqual(f.missed.map((x) => [x.date, x.time, x.text]), [['2026-12-18', '12:00', 'Pas fait']]);
  assert.deepEqual(f.late.map((x) => [x.date, x.text]), [['2026-12-19', 'Fait à 07:10, 1 h 10 après l’heure'], ['2026-12-21', 'Fait à 18:25, 25 min après l’heure']]);
  assert.equal(f.weak, null, 'aucune heure ne revient deux fois : rien à signaler');
  assert.deepEqual(f.best, { count: 2, from: '2026-12-16', to: '2026-12-17' });
  const w2 = W.whereFacts([...list, day('2026-12-23', [['06:00', 'n'], ['12:00', 'y'], ['18:00', 'y']])], 'rigoureux').weak;
  assert.equal(w2.time, '06:00'); assert.equal(w2.facts.length, 2);
  // À venir : trois vendredis de suite avec un écart = danger, deux = risque.
  const fri = ['2026-12-04', '2026-12-11', '2026-12-18'].map((d) => day(d, [['06:00', 'n'], ['12:00', 'y'], ['18:00', 'y']]));
  assert.equal(W.outlookOf(fri, 'rigoureux', '2026-12-25').state, 'danger'); assert.equal(W.outlookOf(fri.slice(1), 'rigoureux', '2026-12-25').state, 'risk'); assert.equal(W.outlookOf(fri, 'rigoureux', '2026-12-24').state, 'ok');
  const EF = load('utils/engagementFacts.ts');
  const base = { id: 'x', trackingType: 'execution', startDate: '2026-12-01', endDate: '2027-01-29', targetValue: 60, valueConfig: {}, reporting: { frequency: 'daily' } };
  assert.equal(EF.dayOfEngagement(base, '2026-12-22'), 'Jour 22 sur 60'); assert.equal(EF.dayOfEngagement(base, '2026-11-30'), 'Commence demain'); assert.equal(EF.dayOfEngagement(base, '2027-02-01'), 'Terminé');
  assert.equal(EF.plannedDaysText(base, '2026-12-22'), 'Tous les jours');
  const LA = load('utils/lingActions.ts');
  assert.equal(LA.dashboardRoute(base).pathname, '/LingDashboardScreen'); assert.equal(LA.usesStandardPath({ ...base, trackingType: 'program' }), false);
  assert.equal(LA.usesStandardPath({ ...base, reporting: { frequency: 'once' } }), true, 'une exécution prévue une seule fois suit le même parcours');
  const one = { ...base, targetValue: 1, reporting: { frequency: 'once' } };
  assert.equal(EF.isOnce(one), true); assert.equal(EF.plannedDaysText(one, '2026-12-22'), 'Une seule fois');
  const od = { id: 'o1', taskId: 'x', date: '2026-12-10', status: 'done', value: 1, trackingType: 'execution' };
  assert.deepEqual([EF.onceState(one, [], '2026-12-22').head, EF.onceState(one, [], '2026-12-22').tone], ['Pas encore fait', 'plain']);
  assert.equal(EF.onceState(one, [od], '2026-12-22').head, 'C’est fait'); assert.equal(EF.onceState(one, [], '2027-02-01').tone, 'bad');
  // Compteur : des quantités, et les jours qui les expliquent.
  const Q = load('utils/quantityFacts.ts');
  const cnt = { ...base, id: 'eau', trackingType: 'counter', targetValue: 100, valueConfig: { valueUnit: 'verres', counterInitialValue: 10 } };
  const q = (date, value) => ({ id: date + value, taskId: 'eau', date, status: 'done', trackingType: 'counter', counterValue: value, value });
  const cd = (date, target, actual, closed = true) => ({ date, progress: Math.min(100, actual / target * 100), closed, mark: '', actual, target, unit: 'verres', threshold: 80, items: [] });
  const cdays = [cd('2026-12-19', 8, 9), cd('2026-12-20', 8, 3), cd('2026-12-21', 8, 0), cd('2026-12-22', 8, 5, false)];
  const crow = [q('2026-12-19', 9), q('2026-12-20', 3), q('2026-12-22', 2), q('2026-12-22', 3)];
  const cf = Q.quantityFacts(cnt, crow, cdays, 'vigilant', '2026-12-22');
  assert.deepEqual(cf.today, { done: 5, target: 8, left: 3 }); assert.equal(cf.total, 27); assert.equal(cf.balance, -12);
  assert.deepEqual(cf.short.map((x) => x.text), ['3 sur 8 verres, il a manqué 5', 'Rien fait sur 8 verres']);
  assert.deepEqual(cf.best, { date: '2026-12-19', value: 9 }); assert.equal(cf.series.count, 1);
  assert.equal(Q.quantityFacts({ ...cnt, rhythmCarry: false }, crow, cdays, 'vigilant', '2026-12-22').balance, null, 'jour par jour : rien à rattraper');
  assert.equal(Q.withUnit(1, 'verres'), '1 verre'); assert.equal(Q.withUnit(1, 'pas'), '1 pas'); assert.equal(Q.withUnit(1250.5, 'min'), '1\u202f250,5 min');
  assert.equal(LA.dashboardRoute(cnt).pathname, '/LingDashboardScreen'); assert.equal(LA.usesStandardPath({ ...cnt, toolOnly: true }), false);
  // La valeur à droite : « 1/2 », et ce qu'elle veut dire.
  const A = load('utils/appreciation.ts'); const RD = (t, r, d, now) => R.realisationDays(t, r, [d], DS.defaultDayScoreSettings, new Date(now))[0];
  const eat = { id: 'eat', trackingType: 'valeur_simple', startDate: '2026-12-01', endDate: '2026-12-30', targetValue: 60, valueConfig: { valueUnit: 'repas', durationDays: 30 }, reporting: { frequency: 'daily' }, followLevel: 'vigilant' };
  const er = (id, date, v, h = '12:00') => ({ id, taskId: 'eat', date, status: 'done', trackingType: 'valeur_simple', simpleValue: v, value: v, createdAt: new Date(`${date}T${h}:00`).toISOString() });
  const eats = [er('a', '2026-12-20', 1), er('b', '2026-12-21', 1), er('c', '2026-12-21', 1), er('d', '2026-12-22', 1, '08:00')];
  const vd = (d) => { const v = A.dayVerdict(eat, eats.filter((x) => x.date === d), RD(eat, eats, d, '2026-12-22T14:00:00')); return v && [v.value, v.label, v.tone, v.sub]; };
  assert.deepEqual(vd('2026-12-19'), ['0/2', 'Pas fait', 'bad', 'Rien de saisi']); assert.deepEqual(vd('2026-12-20'), ['1/2', 'Incomplet', 'warn', 'Il a manqué 1 repas']);
  assert.deepEqual(vd('2026-12-21'), ['2/2', 'Atteint', 'ok', '']); assert.deepEqual(vd('2026-12-22'), ['1/2', 'En cours', 'warn', 'Encore 1 repas']);
  const range = ['2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22'].map((d) => RD(eat, eats, d, '2026-12-22T14:00:00'));
  assert.equal(A.periodVerdict(eat, eats, range, (d) => d >= '2026-12-21', '2026-12-22', false).value, '3/4');
  const v3 = A.dayVerdict(p3, [done('06:00', '06:00'), done('18:00', '18:00')], midi); assert.deepEqual([v3.value, v3.label, v3.sub], ['2/3', 'Incomplet', 'Il a manqué 12:00']);
  assert.equal(midi.items[0].rowId, '06:00'); assert.equal(A.rowVerdict(p3, done('06:00', '06:00'), midi.items[0]).text, 'À l’heure'); assert.equal(A.rowVerdict(p3, undefined, midi.items[1]).text, 'Pas fait');
  const kg = { ...eat, targetValue: 70, valueConfig: { valueUnit: 'kg', valueEntryMode: 'cumulative_total', simpleStartValue: 75, valueDirection: 'negative' } };
  const wr = [{ ...er('w1', '2026-12-20', -3), cumulativeValue: 72 }, { ...er('w2', '2026-12-22', -0.4), cumulativeValue: 71.6 }];
  const rf = Q.readingFacts(kg, wr); assert.deepEqual([rf.latest, rf.change, rf.gap, rf.reached], [71.6, -0.4, 1.6, false]); assert.equal(Q.isQuantity(kg), false); assert.equal(Q.isQuantity(eat), true);
  assert.equal(PE.entryTypeOf(eat), 'pulse'); assert.equal(PE.entryTypeOf(kg), 'libre'); assert.equal(PE.entryTypeOf({ ...eat, valueConfig: { entryType: 'libre' } }), 'libre', 'le choix fait est gardé');
  // Clôture : une Ling terminée ne s'exécute plus, et son rapport dit des faits.
  const LO = load('utils/lingOutcome.ts'); const CL = load('utils/lingClosure.ts'); const EN = load('utils/executionNavigation.ts');
  const fin = { ...p3, endDate: '2026-12-10', targetValue: 30, status: 'completed' };
  assert.equal(LO.isLingClosed({ ...p3, status: 'completed' }, '2026-12-20'), false, 'objectif atteint avant la fin : pas terminée');
  assert.equal(LO.isLingClosed(fin, '2026-12-10'), false, 'le dernier jour compte encore'); assert.equal(LO.isLingClosed(fin, '2026-12-11'), true);
  assert.equal(LO.isLingClosed({ ...one, endDate: '2027-01-30', status: 'completed' }, '2026-12-11'), true, 'une seule fois, faite'); assert.equal(LO.isLingClosed({ ...p3, engagementState: 'ended' }, '2026-12-11'), true);
  assert.equal(LO.isLingClosed({ ...fin, toolOnly: true, status: 'in_progress' }, '2027-01-01'), false, 'un outil n’a pas de clôture');
  assert.equal(EN.executionRoute({ ...fin, endDate: '2020-01-01' }, { openExecution: true }).pathname, '/LingFinalReportScreen');
  const span10 = Array.from({ length: 10 }, (_, i) => `2026-12-${String(i + 1).padStart(2, '0')}`);
  const er3 = span10.flatMap((d, i) => ['06:00', '12:00', '18:00'].filter((h) => !(h === '12:00' && i % 3 === 0)).map((h) => ({ id: d + h, taskId: 'p3', date: d, plannedTime: h, status: 'done', value: 1, trackingType: 'execution', createdAt: new Date(`${d}T${h}:00`).toISOString() })));
  const cr = CL.buildClosure(fin, er3, R.realisationDays(fin, er3, span10, DS.defaultDayScoreSettings, new Date('2026-12-22T09:00:00')), 'rigoureux', '2026-12-22');
  assert.equal(cr.value, '26/30'); assert.equal(cr.kind, 'average'); assert.equal(cr.gapText, 'Il a manqué 4 fois, surtout à 12:00.');
  assert.deepEqual(cr.detail.lines.map((l) => l.value), ['10/10', '6/10', '10/10']); assert.equal(cr.good, '06:00 : jamais manqué.'); assert.equal(cr.idea, 'Une idée pour la suite : déplacer 12:00 à 13:00.');
  assert.deepEqual(cr.plans.map((x) => x.id), ['same', 'idea', 'more', 'less']);
  assert.deepEqual(CL.relaunchSettings(fin, cr.plans[3], '2026-12-23'), { startDate: '2026-12-23', endDate: '2027-01-01', targetValue: 20, times: ['06:00', '18:00'] });
  const early = { ...p3, targetValue: 93, engagementState: 'ended', closedAt: '2026-12-10T10:00:00.000Z' };
  const ce = CL.buildClosure(early, er3, R.realisationDays(early, er3, span10, DS.defaultDayScoreSettings, new Date('2026-12-22T09:00:00')), 'rigoureux', '2026-12-22');
  assert.equal(ce.early, true); assert.equal(ce.value, '26/93'); assert.equal(ce.kind, 'poor'); assert.equal(ce.end, '2026-12-10');
  const ck = CL.buildClosure({ ...kg, endDate: '2026-12-22' }, wr, [], 'vigilant', '2026-12-23'); assert.equal(ck.say, 'Tu es passé de 75 à 71,6 kg'); assert.equal(ck.percent, 68); assert.equal(ck.gapText, 'Il restait 1,6 kg.');
  // Tableaux propres à chaque type.
  const TF = load('utils/typeFacts.ts'); const AP = load('utils/appreciation.ts');
  const dd = ['2026-12-20', '2026-12-21', '2026-12-22']; const at = new Date('2026-12-22T09:00:00');
  const mk = (type, targetValue, valueConfig = {}) => ({ ...p3, id: 't', trackingType: type, targetValue, executionTime: '', executionTimes: [], startDate: '2026-12-20', endDate: '2027-01-08', followLevel: 'vigilant', valueConfig: { durationDays: 20, ...valueConfig } });
  const row = (type, date, value, more = {}) => ({ id: `${type}${date}${value}`, taskId: 't', date, status: 'done', value, trackingType: type, createdAt: `${date}T07:00:00.000Z`, ...more });
  const board = (t, rs) => TF.typeBoard(t, rs, R.realisationDays(t, rs, dd, DS.defaultDayScoreSettings, at), 'vigilant', '2026-12-22');
  const pick = (b, key) => b.widgets.find((w) => w.key === key)?.value;
  const ch = mk('chronometer', 1800); const chb = board(ch, [row('chronometer', '2026-12-20', 1800, { durationSeconds: 1800 }), row('chronometer', '2026-12-21', 600, { durationSeconds: 600 }), row('chronometer', '2026-12-22', 300, { durationSeconds: 300 })]);
  assert.equal(pick(chb, 'today'), '5/30'); assert.equal(pick(chb, 'short'), '1'); assert.equal(chb.widgets.find((w) => w.key === 'short').facts.list[0].text, '10 min sur 30 min, il a manqué 20 min'); assert.deepEqual(chb.chips, ['30 min par jour']);
  const iv = mk('simple', 10, { intervalMode: 'time' }); const ivr = [row('simple', '2026-12-20', 12, { simpleValue: 12 }), row('simple', '2026-12-21', 4, { simpleValue: 4 })];
  assert.equal(AP.unitOfTask(iv), 'min'); assert.equal(pick(board(iv, ivr), 'total'), '16 min'); assert.equal(pick(board(iv, ivr), 'short'), '1', '10 min par jour, pas 10 min en tout');
  const pt = mk('pointage', 4, { pointageItems: ['A', 'B', 'C', 'D'] }); const ptb = board(pt, [row('pointage', '2026-12-20', 4, { pointedCount: 4, pointedTotal: 4, pointageCheckedItems: ['A', 'B', 'C', 'D'] }), row('pointage', '2026-12-21', 2, { pointedCount: 2, pointedTotal: 4, pointageCheckedItems: ['A', 'B'] })]);
  assert.equal(pick(ptb, 'full'), '1'); assert.equal(pick(ptb, 'lost'), '2'); assert.deepEqual(ptb.detail.lines.map((l) => l.value), ['2/2', '2/2', '1/2', '1/2']);
  assert.deepEqual(TF.reportHead(pt, row('pointage', '2026-12-21', 2, { pointedCount: 2, pointedTotal: 4, pointageItemsSnapshot: ['A', 'B', 'C', 'D'], pointageCheckedItems: ['A', 'B'] })), { title: '2 points sur 4', missing: ['C', 'D'] });
  const rc = mk('rechute', 1); const rcr = [{ ...row('rechute', '2026-12-20', 0), status: 'not_done', relapseEvent: 'relapse' }]; const rcb = board(rc, rcr);
  assert.equal(pick(rcb, 'current'), '2 j'); assert.equal(pick(rcb, 'falls'), '1'); assert.deepEqual(TF.relapseDays(rcr, R.realisationDays(rc, rcr, dd, DS.defaultDayScoreSettings, at)).map((d) => d.mark), ['n', 'y', '']); assert.equal(AP.rowVerdict(rc, rcr[0]).text, 'Rechute');
  const lc = mk('list_calculated', 20000, { listeReference: 'budget', listeDevise: 'FCFA' }); const lcb = board(lc, [row('list_calculated', '2026-12-20', 18500), { ...row('list_calculated', '2026-12-21', 5000), status: 'pending', listIncomplete: true }]);
  assert.equal(pick(lcb, 'left').replace(/\s/g, ''), '1500', 'une liste à compléter ne compte pas encore'); assert.equal(pick(lcb, 'wait'), '1');
  const NAV = load('utils/lingActions.ts'); for (const type of ['chronometer', 'chronocompta', 'pointage', 'pointage_calculation', 'counting_list', 'list_calculated', 'rechute', 'simple']) assert.equal(NAV.dashboardRoute({ ...ch, trackingType: type }).pathname, '/LingDashboardScreen');
  assert.equal(NAV.dashboardRoute({ ...ch, trackingType: 'program' }).pathname, '/ProgramSessionsScreen'); assert.equal(NAV.usesStandardPath({ ...ch, trackingType: 'pointage', toolOnly: true }), false, 'TAF garde son parcours');
  // Des faits, jamais une formule, et la bonne unité.
  const FO = load('utils/trackingFocus.ts');
  const texts = (value) => [value.value, value.explanation, ...(value.children ?? []).flatMap(texts)].filter(Boolean);
  const samples = [[ch, [row('chronometer', '2026-12-21', 4200, { durationSeconds: 4200 })]], [iv, ivr], [pt, [row('pointage', '2026-12-20', 4, { pointedCount: 4, pointedTotal: 4, pointageCheckedItems: ['A', 'B', 'C', 'D'] }), row('pointage', '2026-12-21', 2, { pointedCount: 2, pointedTotal: 4, pointageCheckedItems: ['A', 'B'] })]], [mk('counter', 100, { valueUnit: 'unités' }), [row('counter', '2026-12-21', 5, { counterValue: 5 })]], [lc, [row('list_calculated', '2026-12-20', 18500)]], [mk('counting_list', 40), [row('counting_list', '2026-12-20', 2)]], [p3, er3]];
  for (const [t, rs] of samples) {
    const f = FO.buildFocusSummary(t, rs, '2026-12-22');
    const all = [f.result, f.target, f.rhythm, ...f.highlights, ...(f.movement ? [f.movement] : []), ...f.points.map((x) => x.source)].flatMap(texts).join(' | ');
    assert.doesNotMatch(all, /÷|×|unités|Somme|%|Écart = /, `${t.trackingType} : ${all.slice(0, 400)}`);
  }
  assert.equal(FO.buildFocusSummary(ch, samples[0][1], '2026-12-22').result.value, '1 h 10');
  assert.equal(DS.dailyTargetOf(ch, '2026-12-21'), 30, 'un chrono se dit en minutes'); assert.equal(DS.rhythmScale(ch), 20 / 60); assert.equal(DS.rhythmScale(iv), 20); assert.equal(DS.rhythmScale(pt), 1);
  assert.equal(TF.relapseRun(rc, rcr, '2026-12-22'), 2); assert.equal(TF.relapseRun(rc, [], '2026-12-22'), 3);
  console.log('où j’en suis OK');
}
