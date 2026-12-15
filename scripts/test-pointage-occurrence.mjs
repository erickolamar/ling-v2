import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const source = readFileSync(new URL('../utils/pointageOccurrence.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const module = { exports: {} };
new Function('exports', compiled)(module.exports);
const { pointagePeriodStart, latestPointageInPeriod, comparePointageChecks, snapshotPointage, selectPointageRevision } = module.exports;

assert.equal(pointagePeriodStart('weekly', '', '2026-12-13'), '2026-12-07');
assert.equal(pointagePeriodStart('weekly', '', '2026-12-14'), '2026-12-14');
assert.equal(pointagePeriodStart('weekly', '', '2027-01-01'), '2026-12-28');
assert.equal(pointagePeriodStart('monthly', '', '2027-01-01'), '2027-01-01');
const previous = { date: '2026-12-08', trackingType: 'pointage', pointedCount: 1, pointageCheckedItems: ['Feux'] };
const future = { date: '2026-12-14', trackingType: 'pointage' };
assert.equal(latestPointageInPeriod([previous, future], '2026-12-07', '2026-12-12'), previous);
assert.equal(latestPointageInPeriod([previous, future], '2026-12-14', '2026-12-14'), future);
assert.equal(latestPointageInPeriod([previous], '2026-12-14', '2026-12-14'), undefined);
assert.deepEqual(comparePointageChecks(previous, ['Pneus']), { added: ['Pneus'], removed: ['Feux'] });
assert.deepEqual(comparePointageChecks(undefined, []), { added: [], removed: [] });
assert.equal(comparePointageChecks({ pointedCount: 2 }, ['Pneus']), undefined);
console.log('Pointage : 10 vérifications réussies.');

const first = { ...previous, value: 1, status: 'done', pointageItemsSnapshot: ['Feux'], pointageValidatedAt: '2026-12-08T10:00:00Z' };
const current = { ...first, value: 2, pointedCount: 2, pointageItemsSnapshot: ['Éclairage', 'Freins'], pointageResponses: { Freins: 'ok' },
  pointageValidatedAt: '2026-12-08T11:00:00Z', pointageRevisions: [JSON.parse(JSON.stringify(snapshotPointage(first)))] };
const protectedRevision = selectPointageRevision(current, first.pointageValidatedAt);
assert.deepEqual(protectedRevision.pointageItemsSnapshot, ['Feux']);
assert.equal(protectedRevision.pointageResponses, undefined);
assert.equal(protectedRevision.value, 1);
assert.equal(selectPointageRevision(current, undefined).value, 2);
console.log('Pointage : ancien libellé, ancien résultat et réponses d’origine conservés.');


assert.equal(pointagePeriodStart('weekly', '2026-12-09', '2026-12-13', true), '2026-12-09');
assert.equal(pointagePeriodStart('month:1:lun', '', '2027-01-01', true), '2026-12-07');
assert.equal(pointagePeriodStart('month:1:lun', '', '2027-01-04', true), '2027-01-04');

const twenty = Array.from({length:20},(_,i)=>'Point '+(i+1));
const firstEight = twenty.slice(0,8);
const eleven = [...firstEight.slice(1),...twenty.slice(8,12)];
const net = comparePointageChecks({pointageCheckedItems:firstEight,pointedCount:8}, eleven);
assert.equal(net.added.length,4);
assert.equal(net.removed.length,1);
assert.equal(net.added.length-net.removed.length,3);
console.log('Checklist · 8/20 → 11/20 avec 4 coches et 1 retrait.');
