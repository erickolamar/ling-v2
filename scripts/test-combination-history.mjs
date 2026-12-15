import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
const load = (f, deps = {}) => { const src = fs.readFileSync(new URL(`../utils/${f}.ts`, import.meta.url), 'utf8').replace(/import .*combinationModel';/, ''); const m = { exports: {} }; new Function('module', 'exports', ...Object.keys(deps), ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText)(m, m.exports, ...Object.values(deps)); return m.exports; };
const model = load('combinationModel');
const src = fs.readFileSync(new URL('../utils/combinationHistory.ts', import.meta.url), 'utf8').replace(/import .*;\n/, 'const { formatDuration } = __m;\n');
const mm = { exports: {} };
new Function('module', 'exports', '__m', ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText)(mm, mm.exports, model);
const c = mm.exports;
const cols = [{ id: 'p', title: 'Pompes', isTime: false }, { id: 'c', title: 'Chrono', isTime: true }];
const at = (d, h, m) => new Date(2026, 11, d, h, m).toISOString();
const ex = [
  { taskId: 'p', date: '2026-12-15', createdAt: at(15, 6, 5), value: 15 },
  { taskId: 'c', date: '2026-12-15', createdAt: at(15, 6, 20), value: 0, durationSeconds: 1500 },
  { taskId: 'p', date: '2026-12-13', createdAt: at(13, 7, 0), value: 10 },
  { taskId: 'c', date: '2026-12-13', createdAt: at(13, 18, 0), value: 0, durationSeconds: 1200 },
  { taskId: 'p', date: '2026-11-30', createdAt: at(30, 6, 0), value: 5 },
  { taskId: 'x', date: '2026-12-15', value: 99 },
];
const g = c.buildHistory(cols, ex, 'month');
assert.equal(g.length, 2); assert.equal(g[0].label, 'Décembre 2026');
assert.equal(g[0].rows.length, 3, 'séance 15/12 regroupée (06h), 13/12 07h et 18h séparées');
assert.equal(g[0].rows[0].cells.p, 15); assert.equal(g[0].rows[0].cells.c, 1500);
assert.equal(g[0].rows[1].cells.c, 1200 ); // 13/12 18h
assert.equal(g[0].rows[2].cells.c, null, 'tiret quand absent');
assert.equal(g[0].totals.p, 25); assert.equal(g[0].totals.c, 2700);
assert.equal(c.formatCell(cols[1], 2700), '45 min'); assert.equal(c.formatCell(cols[0], null), '—');
const w = c.withLegacy(cols, ex, { taskId: 'p', before: at(14, 0, 0) });
assert.equal(w.columns[0].title, 'Non détaillé'); assert.equal(w.columns.length, 3);
const gl = c.buildHistory(w.columns, w.execs, 'month');
assert.equal(gl[0].totals.__legacy, 10 + 0, 'séance du 13/12 avant la transformation');
assert.equal(gl[0].totals.p, 15, 'après transformation, colonne Pompes seulement');
assert.equal(c.withLegacy(cols, ex, { taskId: 'p', before: at(1, 0, 0) }).columns.length, 2, 'rien d’ancien : pas de colonne');
console.log('OK · historique de combinaison (13 contrôles)');
