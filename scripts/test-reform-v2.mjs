import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const source = fs.readFileSync(new URL('../utils/reformV2.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const module = { exports: {} };
new Function('exports', 'require', 'module', compiled)(module.exports, require, module);
const {
  generateProgramSessions,
  selectProgramFocusSession,
  projectProgramSession,
  programDuration,
  sessionProgress,
  validateRelations,
  planLegacyProgramEditionMigration,
  validateRelationUnits,
} = module.exports;

const daily = generateProgramSessions({
  startDate: '2026-07-19',
  endDate: '2026-07-30',
  frequency: 'daily',
  startTime: '00:00',
  endTime: '18:00',
  namingPrefix: 'Séance',
});
assert.equal(daily.length, 12, '12 jours = 12 séances');
assert.equal(daily[0].title, 'Séance 1');
assert.equal(daily[0].durationMinutes, 1080);

const weekly = generateProgramSessions({
  startDate: '2026-07-19',
  endDate: '2026-08-30',
  frequency: 'weekly',
});
assert.equal(weekly.length, 7, '7 semaines = 7 séances');

const monthly = generateProgramSessions({
  startDate: '2026-01-15',
  endDate: '2026-05-15',
  frequency: 'monthly',
});
assert.equal(monthly.length, 5, '5 mois = 5 séances');

const manual = generateProgramSessions({
  startDate: '2026-07-19',
  endDate: '2026-07-30',
  frequency: 'manual',
  manualDates: ['2026-07-20', '2026-07-22', '2026-07-22'],
});
assert.equal(manual.length, 2, 'dates manuelles dédupliquées');

assert.deepEqual(sessionProgress(daily.map((session, index) => ({
  ...session,
  status: index < 3 ? 'done' : 'planned',
}))), { completed: 3, total: 12, percent: 25 });

const members = ['a', 'b'].map((id, index) => ({
  id: `${id}-member`,
  combinationId: 'c',
  taskId: id,
  role: 'member',
  required: true,
  order: index,
}));
const issues = validateRelations(members, [
  { id: 'r1', combinationId: 'c', sourceTaskId: 'a', targetTaskId: 'b', type: 'calculation', formula: 'a+b', version: 1 },
  { id: 'r2', combinationId: 'c', sourceTaskId: 'b', targetTaskId: 'a', type: 'contribution', version: 1 },
  { id: 'r3', combinationId: 'c', sourceTaskId: 'a', type: 'fusion', version: 1 },
]);
assert.ok(issues.includes('Un cycle de calcul a été détecté.'));
assert.ok(issues.includes('Une fusion doit avoir un événement déclencheur.'));


const legacyPlan = planLegacyProgramEditionMigration([
  { id: 'edition-1', programId: 'program-1', programName: 'Jeûne', title: 'Jeûne — édition 1', startDate: '2026-07-19', endDate: '2026-07-30', startTime: '08:00', status: 'completed', engagementState: 'ended', description: '', valueConfig: {} },
  { id: 'edition-2', programId: 'program-1', programName: 'Jeûne', title: 'Jeûne — édition 2', startDate: '2026-08-01', endDate: '2026-08-12', startTime: '08:00', status: 'in_progress', engagementState: 'active', description: '', valueConfig: {} },
]);
assert.equal(legacyPlan.length, 1, 'un groupe programme');
assert.equal(legacyPlan[0].sessions.length, 2, 'deux éditions transformées');
assert.equal(legacyPlan[0].sessions[0].sourceTaskId, 'edition-1');
assert.equal(legacyPlan[0].sessions[0].status, 'done');
console.log('Legacy program plan: OK');


const unitIssues = validateRelationUnits([
  { id: 'a', trackingType: 'valeur_simple', valueConfig: { valueUnit: 'km' } },
  { id: 'b', trackingType: 'valeur_simple', valueConfig: { valueUnit: 'pages' } },
], [{ id: 'r', combinationId: 'c', sourceTaskId: 'a', targetTaskId: 'b', type: 'contribution', version: 1 }]);
assert.ok(unitIssues.some((issue) => issue.includes('Unités incompatibles')));
console.log('Relation units: OK');

console.log('Reform V2 pure tests: OK');

const yesterday = { ...daily[0], id: 'yesterday', date: '2026-07-18' };
const today = { ...daily[1], id: 'today', date: '2026-07-19' };
const tomorrow = { ...daily[2], id: 'tomorrow', date: '2026-07-20' };
assert.equal(selectProgramFocusSession([tomorrow, yesterday, today], '2026-07-19')?.id, 'today');
assert.equal(selectProgramFocusSession([{ ...yesterday, status: 'late', actualStartAt: '2026-07-18T20:00:00Z' }, today], '2026-07-19')?.id, 'yesterday');
assert.equal(selectProgramFocusSession([{ ...today, status: 'done' }, tomorrow], '2026-07-19')?.id, 'tomorrow');
assert.equal(selectProgramFocusSession([yesterday], '2026-07-19')?.id, 'yesterday');
assert.equal(selectProgramFocusSession([{ ...today, status: 'cancelled' }], '2026-07-19'), undefined);
console.log('Focus Programme : 5 vérifications réussies.');

const custom = generateProgramSessions({ startDate: '2026-07-19', endDate: '2026-07-21',
  frequency: 'manual', manualDates: ['2026-07-20'], launchMode: 'confirmation', toleranceMinutes: 15,
  overrides: { '2026-07-20': { startTime: '22:00', endTime: '01:00', objective: 'Fin de nuit' } } });
assert.equal(custom[0].durationMinutes, 180);
assert.equal(custom[0].objective, 'Fin de nuit');
assert.equal(programDuration('22:00', '01:00'), 180);
const begin = new Date('2026-07-20T22:16:00').toISOString();
const finish = new Date('2026-07-21T01:00:00').toISOString();
const startEvent = { type: 'start', at: begin, actualStartAt: begin };
const finishEvent = { type: 'finish', at: finish, observation: 'OK', justification: 'Trajet' };
const materialized = projectProgramSession({ ...custom[0], timeline: [finishEvent, startEvent, startEvent] });
assert.equal(materialized.status, 'done');
assert.equal(materialized.lateMinutes, 16);
assert.equal(materialized.justification, 'Trajet');
assert.equal(projectProgramSession({ ...custom[0], timeline: [finishEvent] }).status, 'planned');
console.log('Séances à confirmer, horaires personnalisés et clôture idempotente : OK');
