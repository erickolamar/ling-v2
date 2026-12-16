import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const source = fs.readFileSync(new URL('../utils/chronoStats.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const module = { exports: {} };
new Function('exports', 'require', 'module', compiled)(module.exports, require, module);
const { chronoStats, fmtMin, fmtSignedMin } = module.exports;

assert.equal(fmtMin(25), '25 min');
assert.equal(fmtMin(60), '1 h');
assert.equal(fmtMin(2048), '34 h 08');
assert.equal(fmtSignedMin(-13), '−13 min');
assert.equal(fmtSignedMin(6), '+6 min');

// objectif 1 h par jour, période de 10 jours, on est au jour 4 à midi.
const execs = [
  { date: '2026-12-01', seconds: 3900, startIso: '2026-12-01T09:00:00' },
  { date: '2026-12-02', seconds: 3600, startIso: '2026-12-02T10:00:00' },
  { date: '2026-12-03', seconds: 1200, startIso: '2026-12-03T09:30:00' },
  { date: '2026-12-04', seconds: 1500, startIso: '2026-12-04T11:00:00' },
];
const s = chronoStats({ objectiveSeconds: 3600, startDate: '2026-12-01', endDate: '2026-12-10', today: '2026-12-04', secondsOfDay: 43200, execs });
assert.equal(s.objectiveMin, 60);
assert.equal(s.totalObjectiveMin, 600);
assert.equal(s.doneTodayMin, 25);
assert.equal(s.expectedTodayMin, 30);
assert.equal(s.gapDayMin, -5);
assert.equal(s.expectedGlobalMin, 60 * 3.5);
assert.equal(s.totalMin, 65 + 60 + 20 + 25);
assert.equal(s.rhythmGlobalPct, Math.round((170 / 210) * 100));
assert.equal(s.streak, 0);       // aujourd'hui non atteint, hier (20 min) non atteint
assert.equal(s.bestDayMin, 65);
assert.equal(s.longestMin, 65);
assert.equal(s.slot, '9 h–12 h');
assert.equal(Math.round(s.projectionMin), Math.round((170 / 4) * 10));
assert.equal(s.last12.length, 12);
assert.equal(s.last12[11].date, '2026-12-04');

// série : 2 jours atteints puis aujourd'hui pas encore → la série compte hier
const s2 = chronoStats({ objectiveSeconds: 3600, startDate: '2026-12-01', today: '2026-12-03', secondsOfDay: 3600, execs: execs.slice(0, 2) });
assert.equal(s2.streak, 2);
// objectif nul : pas de division par zéro
const s3 = chronoStats({ objectiveSeconds: 0, today: '2026-12-03', secondsOfDay: 100, execs: [] });
assert.equal(s3.rhythmGlobalPct, null);
assert.equal(s3.projectionMin, null);
console.log('chronoStats OK');
