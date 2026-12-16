import { sessionReport, interReport, historyRows, finalReport, activityTotals } from '../utils/programReports.ts';
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.error('FAIL', m); } else console.log('ok', m); };
const mk = (i, day, start, end, extra = {}) => ({ id: 's' + i, programTaskId: 'p', index: i, title: 'Séance ' + i, objective: '', date: `2026-12-${String(day).padStart(2, '0')}`,
  startTime: '18:00', endTime: '19:20', durationMinutes: 80, status: 'reported', actualStartAt: new Date(2026, 11, day, ...start).toISOString(), actualEndAt: new Date(2026, 11, day, ...end).toISOString(), ...extra });
const all = [mk(1, 8, [18, 0], [19, 20]), mk(2, 11, [18, 5], [19, 25], { lateMinutes: 5 }), mk(3, 15, [18, 10], [19, 35], { lateMinutes: 10 }),
  { ...mk(4, 18, [18, 0], [19, 25]), status: 'planned', actualStartAt: undefined, actualEndAt: undefined }, { ...mk(5, 20, [18, 0], [19, 25]), status: 'planned', actualStartAt: undefined, actualEndAt: undefined }];
const acts = [
  { id: 'a', title: 'Présence effective', phase: 'during', target: 1, unit: '', required: false, fusion: 'attendance', value: 1, complete: true, sources: [] },
  { id: 'b', title: 'Exercices réussis', phase: 'during', target: 5, unit: '', required: false, value: 4, complete: false, sources: [] },
  { id: 'c', title: 'Révision', phase: 'between', target: 100, unit: 'min', required: false, value: 60, complete: false, sources: [] },
  { id: 'd', title: 'Travaux pratiques', phase: 'between', target: 3, unit: '', required: false, value: 2, complete: false, sources: [] }];
const r = sessionReport(all[2], all, acts);
ok(r.cumulDone === 3 && r.total === 5 && r.cumulPercent === 60 && r.added === 20, 'valeur ajoutée 20 % / cumul 60 %');
ok(r.rows.find((x) => x.label === 'Rythme').value.startsWith('100 %'), 'rythme 100 %');
ok(r.rows.find((x) => x.label === 'Durée').value.startsWith('85/80 min'), 'durée 85/80');
ok(r.rows.find((x) => x.label === 'Retard').value === '10 minutes', 'retard 10 minutes');
ok(r.rows.find((x) => x.label === 'Exercices réussis').value.includes('80 %'), 'exercices 80 %');
ok(r.next === 'inter-séance 3 → 4', 'prochaine étape');
const i = interReport(all[1], all[2], acts);
ok(i.performance === 63.3 || i.performance === 63.4, 'performance inter ≈ 63,3 %');
ok(i.remaining.includes('(40 min)'), 'il reste 40 min');
const h = historyRows(all);
ok(h.rows.length === 3 && h.delay === 15 && h.minutes === 80 + 80 + 85, 'historique');
const f = finalReport(all, activityTotals(all, () => acts));
ok(f.total === 5 && f.done === 3 && f.percent === 60, 'final 3/5');
process.exit(fail ? 1 : 0);
