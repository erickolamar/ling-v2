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

const model = load('utils/engagementPlanModel.ts');

const baseTask = {
  id: 'task-test',
  ownerId: 'user-test',
  title: 'Lire 30 chapitres',
  description: '',
  startDate: '2026-12-14',
  endDate: '2026-12-20',
  targetValue: 30,
  reporting: { frequency: 'daily', notes: '' },
  trackingType: 'valeur_simple',
  valueConfig: { valueUnit: 'chapitres' },
};

let checks = 0;
function check(name, fn) {
  fn();
  checks += 1;
  console.log(`OK · ${name}`);
}

check('Pilote : les trois types sont reconnus', () => {
  assert.equal(model.isEngagementPlanPilotType('valeur_simple'), true);
  assert.equal(model.isEngagementPlanPilotType('chronocompta'), true);
  assert.equal(model.isEngagementPlanPilotType('execution'), true);
  assert.equal(model.isEngagementPlanPilotType('pointage'), false);
});

check('Plan par défaut depuis une valeur simple', () => {
  const plan = model.createPlanConfigFromTask(baseTask);
  assert.equal(plan.unit, 'chapitres');
  assert.equal(plan.nature, 'achieve');
  assert.equal(plan.objective, 30);
  assert.equal(model.planOccurrenceCount(plan), 7);
  assert.equal(model.planSubOccurrenceCount(plan), 7);
  assert.equal(model.planCoverage(plan).planningGap, 0);
});

check('Régénération 3 occurrences × 2 créneaux 12:00 / 18:00', () => {
  const plan = model.createPlanConfigFromTask(baseTask);
  const rebuilt = model.rebuildPlanSlotsForTask(plan, baseTask, 3, ['12:00', '18:00']);
  assert.equal(model.planOccurrenceCount(rebuilt), 3);
  assert.equal(model.planSubOccurrenceCount(rebuilt), 6);
  assert.equal(model.planCoverage(rebuilt).coverage, 1);
  assert.deepEqual(rebuilt.slots.map((slot) => slot.time), ['12:00', '18:00', '12:00', '18:00', '12:00', '18:00']);
  assert.deepEqual(rebuilt.slots.map((slot) => slot.target), [5, 5, 5, 5, 5, 5]);
});

check('Objectif → cibles et cibles → objectif', () => {
  const plan = model.createPlanConfigFromTask(baseTask);
  const rebuilt = model.rebuildPlanSlotsForTask(plan, baseTask, 3, ['12:00', '18:00']);
  const changed = model.updatePlanSlotTarget(rebuilt, rebuilt.slots[0].id, 4, true);
  assert.equal(changed.objective, 30);
  assert.equal(model.planCoverage(changed).coverage, 29 / 30);
  assert.equal(changed.slots[0].locked, true);
  const adapted = model.adaptObjectiveToTargets(changed);
  assert.equal(adapted.objective, 29);
  assert.equal(adapted.allocationMode, 'targets_to_objective');
});

check('Chronocomptage : objectif en heures converti en minutes', () => {
  const task = {
    ...baseTask,
    trackingType: 'chronocompta',
    targetValue: 2,
    valueConfig: { Unit: 'minutes', chronocomptaMinutes: 12, chronocomptaStartHours: 0, chronocomptaTargetMode: 'auto' },
  };
  const plan = model.createPlanConfigFromTask(task);
  assert.equal(plan.unit, 'minutes');
  assert.equal(plan.objective, 120);
  assert.equal(plan.rounding, 'integer');
});

check('Fait / non fait : cibles entières', () => {
  const task = {
    ...baseTask,
    trackingType: 'execution',
    targetValue: 3,
    valueConfig: {},
  };
  const plan = model.createPlanConfigFromTask(task);
  assert.equal(plan.unit, 'occurrences');
  assert.equal(plan.rounding, 'integer');
  assert.equal(plan.slots.reduce((sum, slot) => sum + slot.target, 0), 3);
  assert.equal(plan.slots.every((slot) => Number.isInteger(slot.target)), true);
});

console.log(`\nModèle plan d’engagement : ${checks} groupes de vérifications réussis.`);
