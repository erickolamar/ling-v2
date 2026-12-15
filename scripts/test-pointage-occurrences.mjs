import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
const cache = {};
const load = (name) => {
  if (cache[name]) return cache[name].exports;
  const src = fs.readFileSync(new URL(`../utils/${name}.ts`, import.meta.url), 'utf8');
  const m = { exports: {} }; cache[name] = m;
  const req = (p) => load(p.replace(/^\.\//, ''));
  new Function('module', 'exports', 'require', ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText)(m, m.exports, req);
  return m.exports;
};
const { buildOccurrences, occurrenceRhythm } = load('pointageOccurrences');
const exec = (date, n) => ({ date, trackingType: 'pointage', pointedCount: n, pointageCheckedItems: Array.from({ length: n }, (_, i) => 'i' + i) });
// Semaines : 1er déc 2026 = mardi ; semaines ancrées sur le jour de début (mardi)
const occ = buildOccurrences({ frequency: 'weekly', startDate: '2026-12-01', endDate: '2026-12-31', today: '2026-12-17', rows: [exec('2026-12-02', 4), exec('2026-12-09', 2)], total: 4 });
assert.deepEqual(occ.map((o) => o.start).slice(0, 3), ['2026-12-01', '2026-12-08', '2026-12-15']);
assert.deepEqual(occ.slice(0, 3).map((o) => o.status), ['done', 'late', 'current']);
assert.equal(occ[0].label, 'S1'); assert.equal(occ[0].checked, 4); assert.equal(occ[1].checked, 2);
const r = occurrenceRhythm(occ, 4);
assert.equal(r.expected, 8); assert.equal(r.actual, 6); assert.equal(r.late, 2); assert.equal(r.passed, 2);
// Exclusion d'une semaine entière
const rules = [{ id: 'x', kind: 'exclusion', startDate: '2026-12-08', endDate: '2026-12-14', createdAt: '' }];
const occ2 = buildOccurrences({ frequency: 'weekly', startDate: '2026-12-01', endDate: '2026-12-31', today: '2026-12-17', rules, rows: [exec('2026-12-02', 4)], total: 4 });
assert.equal(occ2[1].status, 'excluded');
const r2 = occurrenceRhythm(occ2, 4);
assert.equal(r2.expected, 4); assert.equal(r2.late, 0); assert.equal(r2.excluded, 1);
// Quotidien, exception sur un jour
const occ3 = buildOccurrences({ frequency: 'daily', startDate: '2026-12-14', today: '2026-12-16', rules: [{ id: 'e', kind: 'exception', startDate: '2026-12-15', endDate: '2026-12-15', value: 2, createdAt: '' }], rows: [exec('2026-12-14', 3), exec('2026-12-15', 1)], total: 3 });
assert.deepEqual(occ3.map((o) => o.status), ['done', 'late', 'current', 'future']);
assert.equal(occ3[1].exception, true); assert.equal(occ3[0].label, 'Lun 14');
// Sans fin de période : pas de plantage
assert.ok(buildOccurrences({ frequency: 'daily', startDate: '2026-12-14', today: '2026-12-15', rows: [], total: 2 }).length >= 2);
assert.deepEqual(buildOccurrences({ frequency: 'daily', startDate: '', today: '2026-12-15', rows: [], total: 2 }), []);
console.log('OK · occurrences de checklist (13 contrôles)');
