import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

// Enregistrer une Ling sans rien changer ne doit rien perdre, quel que soit son type.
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
const T = load('utils/types.ts');
const F = load('utils/taskForm.ts');
const config = { executionPreciseTimeEnabled: true, executionTimes: ['06:00', '12:00', '18:00'], entryType: 'programmee', entryPresentation: 'timeline', entryOpenMin: 15, entryAmounts: { '06:00': 3 }, simpleDefaultValue: 2, pulseShape: 'rect',
  valueUnit: 'prières', pointageTarget: 3, simpleStartValue: 4, durationDays: 60, objectiveMode: 'avoid', valueEntryMode: 'cumulative_total', valueDirection: 'negative', valueMin: 1, valueMax: 9,
  counterInitialValue: 2, counterStep: 5, counterDirection: 'down', listeOrganisation: 'multiple', listeReference: 'budget', listeReferenceInitiale: 500, listeDevise: 'EUR', listeGroupesAutorises: false, listeRevisions: [{ id: 'r1' }],
  countingColumns: [{ id: 'c1', label: 'Nom, prénom', type: 'text', required: true }], countingPrimary: ['c1'], countingSecondary: [], pointageAllowPartial: false, pointageItems: ['Plan', 'Mails, tri'],
  pointageOptions: [{ id: 'fait', label: 'Fait', countsAsDone: true }], pointageResponseMode: 'options', pointageFollowMode: 'history', intervalMode: 'time', evolutionMode: 'measurement' };
const base = { id: 'x', ownerId: 'd', title: 'Prière', description: 'd', startDate: '2026-11-23', endDate: '2027-01-21', startTime: '05:00', executionTime: '06:00', targetValue: 180, reminders: ['08:00'], subGoals: ['a'], status: 'in_progress', createdAt: '2026-11-23',
  coverImageUri: 'u', category: 'foi', requireJustificationOnLate: true, sharedWithEmails: ['a@b.fr'], sharedWithAccessModes: ['write'], engagementState: 'suspended', suspensions: [{ startDate: '2026-12-01' }],
  scheduleWindows: [{ id: 'w', startTime: '06:00', endTime: '08:00' }], appearance: { mode: 'solid', color: '#123456' },
  reporting: { frequency: 'daily', notes: 'n', extraFields: [], dueTime: '20:00', supervision: 'live' }, valueConfig: config };
for (const trackingType of ['execution', 'simple', 'counter', 'valeur_simple', 'list_calculated', 'pointage', 'pointage_calculation', 'counting_list', 'chronometer', 'chronocompta', 'evolution', 'rechute']) {
  const task = { ...base, trackingType };
  const saved = F.mergeTaskUpdate(task, T.createTaskFromForm(F.taskToEditForm(task)));
  for (const key of Object.keys(config)) {
    if (trackingType === 'chronocompta' && key === 'pointageTarget') continue; // paliers calculés depuis l'objectif
    assert.deepEqual(saved.valueConfig[key], config[key] && key === 'countingColumns' ? saved.valueConfig[key].map((c, i) => ({ ...c, ...config[key][i] })) : config[key], `${trackingType} : ${key} perdu`);
  }
  for (const key of ['title', 'startTime', 'executionTime', 'targetValue', 'reminders', 'subGoals', 'coverImageUri', 'category', 'requireJustificationOnLate', 'sharedWithEmails', 'sharedWithAccessModes', 'engagementState', 'suspensions', 'scheduleWindows', 'appearance', 'reporting', 'createdAt', 'ownerId'])
    assert.deepEqual(saved[key], base[key], `${trackingType} : ${key} perdu`);
}
// Une vraie modification passe ; un changement de type repart d'une configuration propre.
const edited = F.mergeTaskUpdate({ ...base, trackingType: 'execution' }, T.createTaskFromForm({ ...F.taskToEditForm({ ...base, trackingType: 'execution' }), executionTimes: '07:00', valueUnit: 'fois' }));
assert.deepEqual(edited.valueConfig.executionTimes, ['07:00']); assert.equal(edited.valueConfig.valueUnit, 'fois'); assert.equal(edited.valueConfig.entryType, 'programmee');
const other = F.mergeTaskUpdate({ ...base, trackingType: 'execution' }, T.createTaskFromForm({ ...F.taskToEditForm({ ...base, trackingType: 'execution' }), trackingType: 'counter' }));
assert.equal(other.valueConfig.entryType, undefined);
console.log('enregistrement sans perte OK');
