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

const pf = load('utils/groupProgramFollow.ts');
let checks = 0;
function check(name, fn) { fn(); checks += 1; console.log(`OK · ${name}`); }
const sessions = [
  { id: 's1', index: 1, title: 'Séance 1', date: '2026-12-14', startTime: '00:00', endTime: '18:00' },
  { id: 's2', index: 2, title: 'Séance 2', date: '2026-12-15', startTime: '00:00', endTime: '18:00' },
  { id: 's3', index: 3, title: 'Séance 3', date: '2026-12-16', startTime: '00:00', endTime: '18:00' },
];
const names = ['Arnaud Mbarga', 'Paul Essomba', 'David Kamga', 'Amina Njoya', 'Patrick Ewane', 'Sarah Ndizi', 'Bruno Talla', 'Esther Ndzié'];
const members = names.map((name, i) => ({ id: `m${i + 1}`, name }));
const j1 = ['00:01', '00:00', '00:03', '00:00', '00:34', '00:12', '00:05', '00:00'];
const j2 = ['00:02', '00:21', '00:05', '00:00', '00:10', null, null, '00:00'];
const entries = [];
members.forEach((m, i) => {
  entries.push({ memberId: m.id, sessionId: 's1', startedAt: j1[i], minutes: i === 6 ? 340 : 1080 - (+j1[i].slice(3)), state: i === 6 ? 'stopped' : 'done' });
  if (j2[i]) entries.push({ memberId: m.id, sessionId: 's2', startedAt: j2[i], minutes: 642 - (+j2[i].slice(3)), state: 'running', ...(i === 7 ? { flag: { at: '08:15', text: 'Fatigue signalée' } } : {}) });
});
const r = pf.computeProgramFollow({ sessions, members, entries, today: '2026-12-15', now: '10:42', toleranceMinutes: 15 });

check('Séance en cours : 59 % écoulé, 7 h 18 restantes', () => {
  assert.equal(r.currentSession.id, 's2'); assert.equal(r.elapsedPct, 59); assert.equal(r.remainingMinutes, 438);
  assert.deepEqual(r.sessionStatus, ['done', 'current', 'upcoming']);
});
check('États : Paul en retard, Patrick à l’heure, Sarah non lancée, Bruno arrêté', () => {
  const by = Object.fromEntries(r.rows.map((x) => [x.name, x.state]));
  assert.equal(by['Paul Essomba'], 'late'); assert.equal(by['Patrick Ewane'], 'run');
  assert.equal(by['Sarah Ndizi'], 'idle'); assert.equal(by['Bruno Talla'], 'stop');
  assert.equal(r.counts.late, 1); assert.equal(r.counts.idle, 1); assert.equal(r.counts.stop, 1);
});
check('Ponctualité, retard cumulé et séances faites', () => {
  assert.equal(r.kpis.done, 7); assert.equal(r.kpis.total, 24);
  assert.equal(r.kpis.launched, 14);
  assert.equal(r.kpis.onTime, 12); // 2 lancements hors tolérance : Patrick S1 (34 min), Paul S2 (21 min)
  assert.equal(r.kpis.punctualityPct, 86);
});
check('À suivre : relance, surveillance, arrêt, information', () => {
  const tags = r.watch.map((w) => w.tag);
  assert.deepEqual(tags, ['Action requise', 'Surveillance', 'À traiter', 'Information']);
});
check('Fil d’activité trié du plus récent au plus ancien', () => {
  const times = r.feed.map((f) => f.time);
  assert.deepEqual(times, [...times].sort().reverse());
  assert.equal(r.feed[r.feed.length - 1].text, 'Séance 2 ouverte pour le groupe');
});
check('Un participant qui n’est pas encore dû reste « en attente »', () => {
  const early = pf.computeProgramFollow({ sessions, members, entries: [], today: '2026-12-15', now: '00:10', toleranceMinutes: 15 });
  assert.equal(early.counts.wait, 8); assert.equal(early.counts.idle, 0);
});
console.log(`${checks} contrôles réussis`);
