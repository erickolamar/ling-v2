import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
const src = fs.readFileSync(new URL('../utils/chronoDay.ts', import.meta.url), 'utf8');
const m = { exports: {} };
new Function('module', 'exports', ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText)(m, m.exports);
const { chronoDayStat, signedMinutes } = m.exports;
// 42 min 18 s sur 1 h, à midi : attendu 30 min
let s = chronoDayStat(2538, 3600, 43200);
assert.equal(s.expected, 1800); assert.equal(s.rest, 1062); assert.equal(s.pct, 70.5);
assert.equal(s.late, false); assert.equal(s.label, 'En avance ou au rythme');
// même réalisé à 20 h : attendu 50 min → retard
s = chronoDayStat(2538, 3600, 72000);
assert.equal(s.late, true); assert.equal(signedMinutes(s.gap), '−8 min');
// objectif atteint
s = chronoDayStat(3700, 3600, 20000);
assert.equal(s.reached, true); assert.equal(s.pct, 100); assert.equal(s.rest, 0);
// rien fait
assert.equal(chronoDayStat(0, 3600, 50000).label, 'Pas commencé');
console.log('OK · chronoDay (4 contrôles)');
