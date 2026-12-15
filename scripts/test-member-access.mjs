import fs from 'node:fs';
import ts from 'typescript';
const src = fs.readFileSync(new URL('../utils/lingAccess.ts', import.meta.url), 'utf8');
const m = { exports: {} };
new Function('module', 'exports', ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText)(m, m.exports);
const { lingAccess } = m.exports;
let ok = 0; const eq = (a, b, m) => { if (a !== b) { console.error('FAIL', m, a, b); process.exit(1); } ok++; };
const t = { ownerId: 'u1', sharedWithEmails: ['r@x.com'], sharedWithWriteEmails: ['w@x.com'] };
eq(lingAccess(t, { uid: 'u1' }).level, 'owner', 'owner');
eq(lingAccess(t, { email: 'W@x.com' }).canEdit, true, 'write');
eq(lingAccess(t, { email: 'r@x.com' }).canExecute, false, 'read no exec');
eq(lingAccess(t, { email: 'r@x.com' }).canOpen, true, 'read open');
const sup = [{ group: {}, taskId: 't', linkedTaskIds: ['t'], members: [{ status: 'active', role: 'supervisor', email: 's@x.com' }] }];
eq(lingAccess(t, { email: 's@x.com' }, sup).level, 'group', 'supervisor');
const obs = [{ group: {}, taskId: 't', linkedTaskIds: ['t'], members: [{ status: 'active', role: 'observer', email: 'o@x.com' }] }];
eq(lingAccess(t, { email: 'o@x.com' }, obs).canOpen, false, 'observer no');
eq(typeof lingAccess(t, { email: 'z@x.com' }).reason, 'string', 'reason');
console.log(`OK · droits Ling (${ok} contrôles)`);

// Contribution
const src2 = fs.readFileSync(new URL('../utils/memberContribution.ts', import.meta.url), 'utf8')
  .replace(/import \{[^}]*\} from '@\/utils\/types';/, "const countPlannedOccurrences=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/864e5)+1; const getExecutionEffectiveValue=(e)=>e.value;");
const m2 = { exports: {} };
new Function('module', 'exports', ts.transpileModule(src2, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText)(m2, m2.exports);
const { computeMemberContribution } = m2.exports;
const g = { startDate: '2026-12-01', endDate: '2026-12-10' };
const mem = { id: 'm', userId: 'u9', email: 'a@x.com' };
const tA = { id: 'A', title: 'A', reporting: { frequency: 'daily' } };
const tB = { id: 'B', title: 'B', reporting: { frequency: 'daily' } };
const rows = [];
for (let i = 1; i <= 10; i++) rows.push({ id: 'a' + i, taskId: 'A', ownerId: 'u9', date: `2026-12-${String(i).padStart(2, '0')}`, status: 'done', value: 1 });
for (let i = 1; i <= 5; i++) rows.push({ id: 'b' + i, taskId: 'B', ownerEmail: 'a@x.com', date: `2026-12-${String(i).padStart(2, '0')}`, status: 'done', value: 2, reportStatus: 'sent' });
rows.push({ id: 'z', taskId: 'A', ownerId: 'other', date: '2026-12-02', status: 'done', value: 9 });
const c = computeMemberContribution({ group: g, member: mem, linkedTasks: [tA, tB], executions: rows, today: '2026-12-10' });
eq(c.planned, 20, 'planned'); eq(c.received, 15, 'received'); eq(c.performance, 75, 'perf');
eq(c.lings[0].weight + c.lings[1].weight, 100, 'poids'); eq(c.lings.find((l) => l.task.id === 'B').percent, 50, 'B 50%');
eq(c.recent.length, 5, 'recent 5'); eq(c.lings.find((l) => l.task.id === 'A').value, 10, 'autres membres exclus');
console.log(`OK · contribution membre (${ok} contrôles cumulés)`);
