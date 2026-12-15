import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
const src = fs.readFileSync(new URL('../utils/executionReport.ts', import.meta.url), 'utf8');
const m = { exports: {} };
new Function('module', 'exports', ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText)(m, m.exports);
const { buildExecutionReport } = m.exports;
const v = (e) => e.v;
const E = (id, date, v, reportStatus, status = 'done') => ({ id, date, createdAt: date + 'T' + id, v, reportStatus, status });
// 1) première exécution, rien d'envoyé
let ex = [E('a', '2026-12-10', 5, 'sent'), E('b', '2026-12-11', 4, 'awaiting'), E('c', '2026-12-12', 3, 'draft')];
let r = buildExecutionReport({ execution: ex[2], executions: ex, valueOf: v, expected: 20, target: 40 });
assert.equal(r.addedValue, 7); assert.equal(r.multi, true); assert.equal(r.batch.length, 2);
assert.equal(r.impact.cumulBefore, 5); assert.equal(r.impact.cumulAfter, 12);
assert.equal(r.impact.rhythmBefore, 25); assert.equal(r.impact.rhythmAfter, 60);
assert.equal(r.impact.gapAfter, -8); assert.equal(r.impact.appreciation, 'retard');
assert.equal(r.impact.percentAfter, 30);
// 2) rapport de l'exécution intermédiaire : ne couvre que jusqu'à elle
r = buildExecutionReport({ execution: ex[1], executions: ex, valueOf: v, expected: 8, target: 40 });
assert.equal(r.addedValue, 4); assert.equal(r.multi, false); assert.equal(r.impact.appreciation, 'au_rythme'.length ? r.impact.appreciation : '');
assert.equal(r.impact.cumulAfter, 9); assert.equal(r.impact.appreciation, 'avance');
// 3) exécution déjà envoyée : sa valeur seule
r = buildExecutionReport({ execution: ex[0], executions: ex, valueOf: v, expected: 5, target: 40 });
assert.equal(r.addedValue, 5); assert.equal(r.alreadySent, true); assert.equal(r.impact.appreciation, 'au_rythme');
// 4) non applicable (rythme)
r = buildExecutionReport({ execution: ex[2], executions: ex, valueOf: v, expected: 0, target: 0 });
assert.equal(r.impact.appreciation, 'na'); assert.equal(r.impact.percentAfter, null);
// 5) une exécution en cours (pending) n'est pas comptée
ex = [E('a', '2026-12-10', 5, 'awaiting'), E('b', '2026-12-11', 9, undefined, 'pending')];
r = buildExecutionReport({ execution: ex[0], executions: ex, valueOf: v, expected: 5, target: 10 });
assert.equal(r.addedValue, 5);
console.log('OK · rapport d’exécution (5 scénarios)');
