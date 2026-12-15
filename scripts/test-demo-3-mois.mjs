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
  const abs = path.join(root, file);
  if (modules.has(abs)) return modules.get(abs).exports;
  const m = { exports: {} }; modules.set(abs, m);
  const { outputText } = ts.transpileModule(fs.readFileSync(abs, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  const req = (n) => n.startsWith('@/') ? load(n.slice(2) + '.ts') : n.startsWith('.') ? load(path.join(path.dirname(file), n + '.ts')) : native(n);
  new Function('module', 'exports', 'require', outputText)(m, m.exports, req);
  return m.exports;
}
const demo = JSON.parse(fs.readFileSync(path.join(root, 'data/demo/demo-3-mois.json'), 'utf8'));
const gf = load('utils/groupFollow.ts'), pf = load('utils/groupProgramFollow.ts');
for (const level of ['libre', 'vigilant', 'rigoureux']) {
  for (const view of ['day', 'week', 'month', 'period']) {
    const r = gf.computeGroupFollow({ ...demo.pages, level }, view);
    assert.equal(r.rows.length, 8, `${level}/${view}`);
  }
}
const month = gf.computeGroupFollow({ ...demo.pages, level: 'vigilant' }, 'month');
assert.ok(month.rows.every((r) => r.bubbles.length === 6), '6 mois affichés');
const p = pf.computeProgramFollow(demo.program);
assert.equal(p.rows.length, 8);
assert.equal(p.currentSession.date, demo.program.today);
assert.ok(p.watch.length > 0, 'des alertes existent');
console.log('OK · jeu de 3 mois traité par les deux calculs (3 niveaux × 4 vues, programme, alertes :', p.watch.length + ')');
