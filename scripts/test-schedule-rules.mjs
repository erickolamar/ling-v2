import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
const src = fs.readFileSync(new URL('../utils/scheduleRules.ts', import.meta.url), 'utf8');
const m = { exports: {} };
new Function('module', 'exports', ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText)(m, m.exports);
const { resolveDay, resolvedElapsedTarget, resolvedTotalTarget, findOverlaps, addRule, moveRule, validateRule } = m.exports;
const R = (id, kind, startDate, endDate, extra = {}) => ({ id, kind, startDate, endDate, createdAt: '2026-12-01', ...extra });
// Exemple du document : lecture de 20 pages
let rules = [];
rules = addRule(rules, R('e1', 'exception', '2026-12-20', '2026-12-31', { value: 10 }));
rules = addRule(rules, R('e2', 'exception', '2026-12-24', '2026-12-27', { value: 30 }));
rules = addRule(rules, R('e3', 'exception', '2026-12-25', '2026-12-25', { value: 5 }));
const exp = { '2026-12-19': 20, '2026-12-20': 10, '2026-12-23': 10, '2026-12-24': 30, '2026-12-25': 5, '2026-12-26': 30, '2026-12-28': 10, '2027-01-01': 20 };
for (const [d, v] of Object.entries(exp)) assert.equal(resolveDay(rules, d, 20).value, v, d);
assert.equal(resolveDay(rules, '2026-12-25', 20).source, 'exception');
// Exclusion : tous les dimanches (27 déc. 2026 est un dimanche), réactivée le 27 par une exception explicite
const ex = [R('x', 'exclusion', '2026-12-01', '2027-03-01', { weekdays: [0] })];
assert.equal(resolveDay(ex, '2026-12-20', 20).value, 0); assert.equal(resolveDay(ex, '2026-12-20', 20).source, 'exclusion');
assert.equal(resolveDay(ex, '2026-12-21', 20).value, 20);
const ex2 = addRule(ex, R('r', 'exception', '2026-12-27', '2026-12-27', { value: 40, reactivate: true }));
assert.equal(resolveDay(ex2, '2026-12-27', 20).value, 40);
assert.equal(resolveDay(ex2, '2026-12-20', 20).value, 0);
// Exception sans réactivation sur un jour exclu : l'exclusion gagne
const ex3 = addRule(ex, R('n', 'exception', '2026-12-27', '2026-12-27', { value: 40 }));
assert.equal(resolveDay(ex3, '2026-12-27', 20).value, 0);
// Réordonner : e1 passe devant e2 sur le 24 -> 10 au lieu de 30
let ord = moveRule(moveRule(rules, 'e1', -1), 'e1', -1);
assert.equal(ord[0].id, 'e1'); assert.equal(resolveDay(ord, '2026-12-24', 20).value, 10);
// Les exceptions précédentes redeviennent applicables à la fin de la prioritaire
assert.equal(resolveDay(rules, '2026-12-26', 20).value, 30);
// Valeur attendue cumulée : 3 jours, exclusion le 2e
const ex4 = [R('a', 'exclusion', '2026-12-02', '2026-12-02')];
assert.equal(resolvedElapsedTarget(ex4, '2026-12-01', '2026-12-31', 10, new Date(2026, 11, 3, 12, 0)), 10 + 0 + 5);
assert.equal(resolvedElapsedTarget([], '2026-12-01', '2026-12-31', 10, new Date(2026, 11, 3, 12, 0)), 25);
assert.equal(resolvedTotalTarget(ex4, '2026-12-01', '2026-12-03', 10), 20);
// Chevauchements
assert.equal(findOverlaps(rules, { startDate: '2026-12-24', endDate: '2026-12-25' }).length, 3);
assert.equal(findOverlaps(rules, { startDate: '2027-02-01', endDate: '2027-02-02' }).length, 0);
// Protection de l'historique
const now = new Date(2026, 11, 15, 14, 0);
assert.equal(validateRule({ kind: 'exclusion', startDate: '2026-12-10', endDate: '2026-12-12' }, now).ok, false);
assert.equal(validateRule({ kind: 'exclusion', startDate: '2026-12-15', endDate: '2026-12-16' }, now).ok, false);
assert.equal(validateRule({ kind: 'exclusion', startDate: '2026-12-15', endDate: '2026-12-16' }, new Date(2026, 11, 15, 7, 0)).ok, true);
assert.equal(validateRule({ kind: 'exception', startDate: '2026-12-16', endDate: '2026-12-18', value: 12 }, now).ok, true);
assert.equal(validateRule({ kind: 'exception', startDate: '2026-12-16', endDate: '2026-12-18' }, now).ok, false);
console.log('OK · règles de suivi (priorités, exclusions, réactivation, cumul, chevauchements, historique)');
