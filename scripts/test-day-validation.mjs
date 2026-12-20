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
const rowsOf = (t, values) => values.flatMap((v, i) => v == null ? [] : [{ id: 'r' + n++, taskId: t.id, date: dates[i], status: 'done', value: v, trackingType: t.trackingType, createdAt: dates[i] + 'T09:00:00.000Z' }]);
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
const etude = task('etu', 'chronometer', 60);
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
const etude2 = task('etu2', 'chronometer', 60);
const rq = R.realisationDays(etude2, rowsOf(etude2, [60, 50, 30, 10, 75, 20]), dates, undefined, now);
assert.equal(rq[0].countable, false);
assert.equal(R.tallyRealisations(rq, 100).unit, 'jours');
console.log('realisations OK');
