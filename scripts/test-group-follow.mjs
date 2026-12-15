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
  const resolve = (name) => {
    if (name.startsWith('@/')) return load(name.slice(2) + '.ts');
    if (name.startsWith('.')) return load(path.join(path.dirname(file), name + '.ts'));
    return native(name);
  };
  new Function('module', 'exports', 'require', outputText)(module, module.exports, resolve);
  return module.exports;
}

const gf = load('utils/groupFollow.ts');
let checks = 0;
function check(name, fn) { fn(); checks += 1; console.log(`OK · ${name}`); }
const TODAY = '2026-12-15';
const days = (start, vals) => Object.fromEntries(vals.map((v, i) => [gf.dayKey(gf.dayNumber(start) + i), v]));
const START = '2026-11-26'; // 20 jours écoulés au 15 déc., aujourd'hui compris
const END = '2026-12-20';   // 25 jours au total
const mk = (id, name, total) => { const base = Math.floor(total / 20), extra = total - base * 20; return { id, name, days: days(START, Array.from({ length: 20 }, (_, i) => base + (i < extra ? 1 : 0))) }; };
const members = [mk('a', 'Jean Dupont', 110), mk('b', 'Amina Njoya', 70), mk('c', 'Patrick Ewane', 95), mk('d', 'Sarah Ndizi', 105)];
const input = { members, start: START, end: END, today: TODAY, objective: 500 };

check('Bulles Jour : 7 jours, du lundi 14 au dimanche 20', () => {
  const r = gf.computeGroupFollow(input, 'day');
  assert.equal(r.labels.length, 7);
  assert.equal(r.labels[0].sub, '14');
  assert.equal(r.labels[6].sub, '20');
  const row = r.rows[0];
  assert.equal(row.bubbles[1].current, true);
  assert.equal(row.bubbles[4].tone, 'f'); // vendredi = futur
});
check('Bulles Semaine : règle du jeudi, décembre 2026 = 5 semaines', () => {
  const r = gf.computeGroupFollow(input, 'week');
  assert.deepEqual(r.labels.map((l) => l.sub), ['30/11', '7/12', '14/12', '21/12', '28/12']);
});
check('Bulles Mois : semestre en cours juil. → déc.', () => {
  const r = gf.computeGroupFollow(input, 'month');
  assert.deepEqual(r.labels.map((l) => l.label), ['juil', 'août', 'sept', 'oct', 'nov', 'déc']);
});
check('Bulles Période : 7 jours / 7 semaines / 7 mois selon l’ancienneté', () => {
  const at = (age) => gf.computeGroupFollow({ ...input, start: gf.dayKey(gf.dayNumber(TODAY) - age + 1), end: gf.dayKey(gf.dayNumber(TODAY) + 30) }, 'period').labels.length;
  assert.equal(at(4), 7); assert.equal(at(20), 7); assert.equal(at(42), 7); assert.equal(at(150), 7);
  const lab = (age) => gf.computeGroupFollow({ ...input, start: gf.dayKey(gf.dayNumber(TODAY) - age + 1), end: gf.dayKey(gf.dayNumber(TODAY) + 30) }, 'period').bucketText;
  assert.equal(lab(4), '7 derniers jours'); assert.equal(lab(20), '7 dernières semaines'); assert.equal(lab(150), '7 derniers mois');
});
check('Formules : réalisé 380, attendu 400, rythme 95, écart −20, avancement 76 %', () => {
  const s = gf.computeGroupFollow(input, 'period').summary;
  assert.equal(s.real, 380); assert.equal(s.expected, 400); assert.equal(s.rhythmPct, 95);
  assert.equal(s.gap, -20); assert.equal(s.completionPct, 76); assert.equal(s.remaining, 120); assert.equal(s.daysLeft, 5);
});
check('Niveaux : seuils 20 % / 90 %, jamais rouge en Libre', () => {
  const lv = (level) => gf.computeGroupFollow({ ...input, level }, 'period').summary;
  assert.equal(lv('vigilant').tone, 'y'); assert.equal(lv('vigilant').status, 'En retard');
  assert.equal(lv('rigoureux').tone, 'y'); // 90 % – 99 % = jaune
  assert.equal(lv('libre').tone, 'y'); assert.equal(lv('libre').status, 'En cours');
  const slow = (level) => gf.computeGroupFollow({ ...input, objective: 600, level }, 'period').summary; // rythme 79 %
  assert.equal(slow('rigoureux').tone, 'r'); assert.equal(slow('vigilant').tone, 'y');
  const zero = gf.computeGroupFollow({ ...input, level: 'libre', members: [{ id: 'z', name: 'Zoé', days: {} }] }, 'period');
  assert.equal(zero.rows[0].tone, 'n');
});
check('À échéance : aucun retard avant la clôture, bilan seulement à la fin', () => {
  const open = gf.computeGroupFollow({ ...input, level: 'rigoureux', calc: 'deadline' }, 'period').summary;
  assert.equal(open.tone, 'y'); assert.equal(open.status, 'En cours');
  const closed = gf.computeGroupFollow({ ...input, level: 'rigoureux', calc: 'deadline', today: '2026-12-22' }, 'period').summary;
  assert.equal(closed.open, false);
});
check('Bulle avant le démarrage = hors période', () => {
  const r = gf.computeGroupFollow({ ...input, start: '2026-12-10', end: '2026-12-31' }, 'week');
  assert.equal(r.rows[0].bubbles[0].tone, 'pre');
  assert.equal(r.legend.hasPre, true);
});
check('Initiales', () => { assert.equal(gf.initialsOf('Jean Dupont'), 'JD'); assert.equal(gf.initialsOf('amina@ling.test'), 'AL'); });
console.log(`${checks} contrôles réussis`);
