import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const source = fs.readFileSync(new URL('../utils/engagementPlan.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const module = { exports: {} };
new Function('exports', 'require', 'module', compiled)(module.exports, require, module);
const plan = module.exports;

let checks = 0;
function check(name, fn) {
  fn();
  checks += 1;
  console.log(`OK · ${name}`);
}
function approx(actual, expected, epsilon = 1e-6) {
  assert.ok(Math.abs(actual - expected) <= epsilon, `${actual} ≠ ${expected}`);
}

check('Placement équilibré de 3 occurrences dans une semaine', () => {
  assert.deepEqual(plan.placeOccurrencesEvenly('2026-12-14', '2026-12-20', 3), ['2026-12-15', '2026-12-17', '2026-12-19']);
  assert.deepEqual(plan.placeOccurrencesEvenly('2026-12-14', '2026-12-20', 7), [
    '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20',
  ]);
});

check('Sous-occurrences = créneaux horaires de l’occurrence', () => {
  const slots = plan.buildOccurrenceSlots([{ id: 'jour-1', date: '2026-12-14', times: ['12:00', '18:00'] }]);
  assert.equal(slots.length, 2);
  assert.deepEqual(slots.map((slot) => slot.time), ['12:00', '18:00']);
  assert.deepEqual(slots.map((slot) => slot.occurrenceId), ['jour-1', 'jour-1']);
  assert.throws(() => plan.buildOccurrenceSlots([{ id: 'x', date: '2026-12-14', times: ['12:00', '12:00'] }]), /Heures en double/);
});

check('30 h/semaine, 3 occurrences, 2 sous-occurrences = 5 h par créneau', () => {
  const occurrences = plan.createSimpleOccurrenceTemplates({
    startDate: '2026-12-14',
    endDate: '2026-12-20',
    occurrenceCount: 3,
    times: ['12:00', '18:00'],
  });
  const slots = plan.buildOccurrenceSlots(occurrences);
  assert.equal(slots.length, 6);
  const allocation = plan.allocateTargets({ mode: 'objective_to_targets', objective: 30 * 60, slots, rounding: 'minutes' });
  assert.equal(allocation.plannedTotal, 1800);
  assert.equal(allocation.residual, 0);
  assert.deepEqual(allocation.slots.map((slot) => slot.target), [300, 300, 300, 300, 300, 300]);
  assert.deepEqual(Object.values(allocation.occurrenceTargets), [600, 600, 600]);
});

check('Mode B : 3 × 2 × 2 h = 12 h', () => {
  const slots = plan.buildOccurrenceSlots(plan.createSimpleOccurrenceTemplates({
    startDate: '2026-12-14',
    endDate: '2026-12-20',
    occurrenceCount: 3,
    subOccurrenceCount: 2,
  })).map((slot) => ({ ...slot, target: 120 }));
  const allocation = plan.allocateTargets({ mode: 'targets_to_objective', slots, rounding: 'minutes' });
  assert.equal(allocation.objective, 720);
  assert.equal(allocation.plannedTotal, 720);
});

check('Verrouillage : le reste est réparti sans écraser la cellule verrouillée', () => {
  const slots = plan.buildOccurrenceSlots([
    { id: 'a', date: '2026-12-14', times: ['12:00', '18:00'] },
    { id: 'b', date: '2026-12-15', times: ['12:00', '18:00'] },
    { id: 'c', date: '2026-12-16', times: ['12:00', '18:00'] },
  ]).map((slot, index) => (index === 0 ? { ...slot, target: 600, locked: true } : slot));
  const allocation = plan.allocateTargets({ mode: 'objective_to_targets', objective: 1800, slots, rounding: 'minutes' });
  assert.equal(allocation.slots[0].target, 600);
  assert.equal(allocation.plannedTotal, 1800);
  assert.equal(allocation.lockedTotal, 600);
  assert.deepEqual(allocation.slots.slice(1).map((slot) => slot.target), [240, 240, 240, 240, 240]);
});

check('Arrondis minutes, entiers, devise et décimal', () => {
  const base = plan.buildOccurrenceSlots([{ id: 'o', date: '2026-12-14', subOccurrenceCount: 3 }]);
  const minutes = plan.allocateTargets({ mode: 'objective_to_targets', objective: 5, slots: base, rounding: 'minutes' });
  assert.deepEqual(minutes.slots.map((slot) => slot.target), [2, 2, 1]);
  const integers = plan.allocateTargets({ mode: 'objective_to_targets', objective: 10, slots: base, rounding: 'integer' });
  assert.deepEqual(integers.slots.map((slot) => slot.target), [4, 3, 3]);
  const currency = plan.allocateTargets({ mode: 'objective_to_targets', objective: 1000, slots: base, rounding: 'currency' });
  assert.deepEqual(currency.slots.map((slot) => slot.target), [333.34, 333.33, 333.33]);
  const decimals = plan.allocateTargets({ mode: 'objective_to_targets', objective: 10, slots: base, rounding: 'decimal' });
  assert.deepEqual(decimals.slots.map((slot) => slot.target), [3.34, 3.33, 3.33]);
});

check('Cellules exclues ignorées', () => {
  const slots = plan.buildOccurrenceSlots([{ id: 'o', date: '2026-12-14', subOccurrenceCount: 3 }]).map((slot, index) => (index === 1 ? { ...slot, excluded: true } : slot));
  const allocation = plan.allocateTargets({ mode: 'objective_to_targets', objective: 10, slots, rounding: 'integer' });
  assert.equal(allocation.activeSlotCount, 2);
  assert.equal(allocation.slots[1].target, 0);
  assert.deepEqual(allocation.slots.filter((slot) => !slot.excluded).map((slot) => slot.target), [5, 5]);
  assert.equal(allocation.plannedTotal, 10);
});

check('Atteindre : 25 h programmées sur 30 h, 18 h réalisées', () => {
  const metrics = plan.computeAchieveMetrics({ objective: 30, plannedTotal: 25, realized: 18 });
  assert.equal(metrics.status, 'in_progress');
  approx(metrics.coverage, 25 / 30);
  approx(metrics.progress, 18 / 30);
  assert.equal(metrics.remaining, 12);
  assert.equal(metrics.planningGap, -5);
  assert.equal(metrics.executionGap, -7);
});

check('Atteindre : objectif non défini sans division', () => {
  const metrics = plan.computeAchieveMetrics({ plannedTotal: 25, realized: 18 });
  assert.equal(metrics.status, 'undefined');
  assert.equal(metrics.coverage, null);
  assert.equal(metrics.progress, null);
  assert.match(metrics.warnings.join(' '), /non défini/);
});

check('Plafond : marge, dépassement et respect', () => {
  const under = plan.computeCapMetrics({ limit: 100000, plannedTotal: 100000, realized: 80000 });
  assert.equal(under.status, 'within');
  assert.equal(under.respect, true);
  assert.equal(under.margin, 20000);
  assert.equal(under.overrun, 0);
  approx(under.consumption, 0.8);
  approx(under.coverage, 1);
  const over = plan.computeCapMetrics({ limit: 100000, plannedTotal: 100000, realized: 110000 });
  assert.equal(over.status, 'over');
  assert.equal(over.respect, false);
  assert.equal(over.margin, 0);
  assert.equal(over.overrun, 10000);
  assert.equal(over.planningGap, 0);
});

check('Plafond nul : pas de division par zéro', () => {
  const zero = plan.computeCapMetrics({ limit: 0, plannedTotal: 0, realized: 0 });
  assert.equal(zero.status, 'within');
  assert.equal(zero.consumption, null);
  assert.equal(zero.respect, true);
});

check('Maintenir : bande à ±10 % par défaut, taux et déviation', () => {
  const metrics = plan.computeMaintainMetrics({
    points: [
      { id: 'a', target: 30, realized: 30 },
      { id: 'b', target: 30, realized: 34 },
      { id: 'c', target: 30, realized: 25 },
    ],
  });
  assert.equal(metrics.status, 'partial');
  approx(metrics.maintenanceRate, 1 / 3);
  approx(metrics.deviationAverage, -1 / 3);
  assert.equal(metrics.plannedTotal, 90);
  assert.equal(metrics.realized, 89);
  assert.equal(metrics.shortfall, 1);
});

check('Maintenir : tolérance absolue et mode niveau', () => {
  const metrics = plan.computeMaintainMetrics({
    measureMode: 'level',
    tolerance: { mode: 'absolute', value: 5 },
    points: [
      { id: 'a', target: 30, realized: 30 },
      { id: 'b', target: 30, realized: 34 },
      { id: 'c', target: 30, realized: 25 },
    ],
  });
  assert.equal(metrics.status, 'maintained');
  assert.equal(metrics.maintenanceRate, 1);
  assert.equal(metrics.plannedTotal, null);
  assert.equal(metrics.shortfall, null);
});

check('Réduire : référence 30, cible 20, réalisé 25', () => {
  const metrics = plan.computeReduceMetrics({ baseline: 30, objective: 20, plannedTotal: 25, realized: 25 });
  assert.equal(metrics.status, 'partial');
  assert.equal(metrics.expectedReduction, 10);
  assert.equal(metrics.achievedReduction, 5);
  assert.equal(metrics.remainingReduction, 5);
  assert.equal(metrics.extraReduction, 0);
  assert.equal(metrics.progress, 0.5);
  assert.equal(metrics.planningGap, 5);
  assert.equal(metrics.executionGap, 0);
  const achieved = plan.computeReduceMetrics({ baseline: 30, objective: 20, plannedTotal: 20, realized: 15 });
  assert.equal(achieved.status, 'achieved');
  assert.equal(achieved.remainingReduction, 0);
  assert.equal(achieved.extraReduction, 5);
  const aggravated = plan.computeReduceMetrics({ baseline: 30, objective: 20, plannedTotal: 20, realized: 32 });
  assert.equal(aggravated.status, 'aggravated');
  assert.ok(aggravated.progress < 0);
});

check('Réduire : cible invalide si G >= B', () => {
  const metrics = plan.computeReduceMetrics({ baseline: 30, objective: 30, plannedTotal: 30, realized: 25 });
  assert.equal(metrics.status, 'invalid');
  assert.match(metrics.warnings.join(' '), /inférieure/);
});

check('Discipline à échéance : 4 créneaux = 2 à l’heure, 1 tardif, 1 manqué', () => {
  const result = plan.computeDiscipline({
    mode: 'due',
    level: 'rigoureux',
    resultScore: 80,
    slots: [
      { id: 'a', target: 10, realized: 10, expected: 10, status: 'on_time' },
      { id: 'b', target: 10, realized: 10, expected: 10, status: 'on_time' },
      { id: 'c', target: 10, realized: 10, expected: 10, status: 'late' },
      { id: 'd', target: 10, realized: 0, expected: 10, status: 'missed' },
    ],
  });
  assert.equal(result.applicable, true);
  assert.equal(result.expectedSlots, 4);
  assert.equal(result.punctuality, 62.5);
  assert.equal(result.regularity, 75);
  assert.equal(result.discipline, 67.5);
  assert.equal(result.rhythm, null);
  approx(result.adjustedResultScore, 74.8, 0.001);
  assert.ok(result.alerts.includes('ponctualite_faible'));
});

check('Discipline progressive : 50/30/20 et créneaux exclus', () => {
  const result = plan.computeDiscipline({
    mode: 'progressive',
    level: 'vigilant',
    resultScore: 80,
    slots: [
      { id: 'a', target: 10, realized: 10, expected: 10, status: 'on_time' },
      { id: 'b', target: 10, realized: 5, expected: 10, status: 'late' },
      { id: 'c', target: 10, realized: 0, expected: 10, status: 'missed' },
      { id: 'x', target: 10, realized: 0, expected: 10, status: 'excluded' },
    ],
  });
  assert.equal(result.expectedSlots, 3);
  assert.equal(result.punctuality, 50);
  approx(result.regularity, 66.67, 0.01);
  assert.equal(result.rhythm, 50);
  assert.equal(result.discipline, 55);
  assert.equal(result.adjustedResultScore, 80);
  assert.ok(result.alerts.includes('discipline_faible'));
});

check('Discipline Libre : indicateurs affichables, aucune alerte ni malus', () => {
  const result = plan.computeDiscipline({
    mode: 'due',
    level: 'libre',
    resultScore: 80,
    slots: [
      { id: 'a', target: 10, realized: 10, status: 'on_time' },
      { id: 'b', target: 10, realized: 0, status: 'missed' },
    ],
  });
  assert.equal(result.applicable, false);
  assert.equal(result.adjustedResultScore, 80);
  assert.deepEqual(result.alerts, []);
});

check('Discipline sans créneau : N/A', () => {
  const result = plan.computeDiscipline({
    mode: 'due',
    level: 'rigoureux',
    slots: [{ id: 'x', target: 10, realized: 0, status: 'excluded' }],
  });
  assert.equal(result.applicable, false);
  assert.equal(result.expectedSlots, 0);
  assert.equal(result.discipline, null);
});

console.log(`\nMoteur plan d’engagement : ${checks} groupes de vérifications réussis.`);
