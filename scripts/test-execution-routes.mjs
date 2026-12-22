import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const source = fs.readFileSync(new URL('../utils/executionNavigation.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const module = { exports: {} };
const outcome = { exports: {} };
new Function('exports', 'require', 'module', ts.transpileModule(fs.readFileSync(new URL('../utils/lingOutcome.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText)(outcome.exports, require, outcome);
new Function('exports', 'require', 'module', compiled)(module.exports, (name) => (name === '@/utils/lingOutcome' ? outcome.exports : require(name)), module);
const { executionRoute } = module.exports;

const cases = [
  ['valeur_simple', { valueConfig: {} }, '/ValeurSimpleScreen'],
  ['execution', { valueConfig: {} }, '/TaskDetailParamScreen'],
  ['chronocompta', { valueConfig: {} }, '/ChronocomptaScreenV2'],
  ['chronometer', { valueConfig: {} }, '/ChronometerScreen'],
  ['program', { valueConfig: {} }, '/ProgramSessionsScreen'],
  ['pointage', { valueConfig: {} }, '/PointageScreen'],
  ['rechute', { valueConfig: {} }, '/RechuteScreen'],
  ['simple', { valueConfig: { intervalMode: 'time' } }, '/IntervalExecutionScreen'],
  ['evolution', { valueConfig: { evolutionMode: 'measurement' } }, '/ValeurSimpleScreen'],
  ['combination', { valueConfig: {}, combinationId: 'combination-1' }, '/CombinationWindowScreen'],
  ['counter', { valueConfig: {} }, '/CounterExecutionScreen'],
  ['list_calculated', { valueConfig: {} }, '/TaskDetailParamScreen'],
  ['counting_list', { valueConfig: {} }, '/CountingListScreen'],
  ['pointage_calculation', { valueConfig: {} }, '/TaskDetailParamScreen'],
];

for (const [trackingType, extra, pathname] of cases) {
  const task = { id: `task-${trackingType}`, trackingType, ...extra };
  const route = executionRoute(task, { openExecution: true });
  assert.equal(route.pathname, pathname, `${trackingType} doit ouvrir ${pathname}`);
}

const execution = executionRoute({ id: 'execution', trackingType: 'execution', valueConfig: {} }, { openExecution: true });
assert.equal(execution.params.openExecution, '1');
assert.equal(execution.params.tab, 'graphs');
assert.equal(execution.params.taskId, 'execution');

console.log(`Execution routes: ${cases.length}/${cases.length} mappings vérifiés`);
