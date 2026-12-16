import { computePace, paceDayKey, splitCatchUp } from '../utils/rhythmPace.ts';
const d0 = new Date(2026, 11, 14, 0, 0, 0); // lundi
const expectedAt = (d) => Math.max(0, (d.getTime() - d0.getTime()) / 86400000); // 1 par jour, linéaire
const k = (n) => paceDayKey(new Date(2026, 11, 14 + n));
let fail = 0;
const ok = (c, m) => { if (!c) { fail++; console.error('FAIL', m); } else console.log('ok', m); };
// km, cumul : lun 2, mar 0, mer 3 (à 12h)
const km = new Map([[k(0), 2], [k(2), 3]]);
let p = computePace({ expectedAt, doneByDay: km, startKey: k(0), now: new Date(2026, 11, 16, 12), carry: true });
ok(Math.abs(p.gap - (5 - 2.5)) < 1e-6 && p.state === 'ahead', 'cumul : avance 2,5 mercredi midi');
ok(p.lateCount === 0, 'cumul : jamais en retard (avance de lundi couvre mardi)');
ok(p.minutesLeft !== null && Math.abs(p.minutesLeft - 3600) < 10, 'cumul : 60 h avant retard');
// eau, indépendant : lun 10, puis rien
const eau = new Map([[k(0), 10]]);
p = computePace({ expectedAt, doneByDay: eau, startKey: k(0), now: new Date(2026, 11, 17, 12), carry: false });
ok(p.state === 'behind' && Math.abs(p.gap + 0.5) < 1e-6, 'indépendant : retard 0,5 jeudi midi');
ok(p.lateCount === 3, 'indépendant : mar, mer et jeu comptés (' + p.lateCount + ')');
// cumul, retard puis rattrapé puis retard : 2 chutes
const m = new Map([[k(1), 3]]); // rien lundi, 3 mardi
p = computePace({ expectedAt, doneByDay: m, startKey: k(0), now: new Date(2026, 11, 14, 12), carry: true });
ok(p.state === 'behind' && p.lateCount === 1, 'cumul : retard lundi midi, 1 chute');
ok(p.lateDays.length === 1 && p.lateDays[0] === k(0), 'jours en retard listés');
// aucun attendu
p = computePace({ expectedAt: () => 0, doneByDay: new Map(), startKey: k(0), now: new Date(2026, 11, 14, 12), carry: true });
ok(p.state === 'none', 'aucun attendu');
const sp = splitCatchUp(48, new Date(2026, 11, 14, 14, 10));
ok(sp && sp.count === 3 && sp.each === 16 && sp.times.length === 3 && sp.times[2] === '20h00', 'répartition en 3 séances');
ok(splitCatchUp(10, new Date(2026, 11, 14, 19, 30)) === null, 'trop tard : pas de répartition');
process.exit(fail ? 1 : 0);
