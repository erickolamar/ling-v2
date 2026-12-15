import { addDays, todayKey } from '@/utils/date';
import { createEmptyTaskForm, createTaskFromForm } from '@/utils/types';

type Over = Record<string, unknown>;
const today = todayKey();
const N = 30;
const start = addDays(today, -(N - 1));
let _s = 7;
const rnd = () => { _s = (_s * 9301 + 49297) % 233280; return _s / 233280; };
const U = 'u1';
const MEMBERS: [string, string, string, number][] = [
  ['u1', 'Éric', 'eric@ling.demo', 0.9],
  ['m2', 'Awa', 'awa@ling.demo', 0.94],
  ['m3', 'Paul', 'paul@ling.demo', 0.82],
  ['m4', 'Joël', 'joel@ling.demo', 0.64],
  ['m5', 'Estelle', 'estelle@ling.demo', 0.48],
  ['m6', 'Marc', 'marc@ling.demo', 0.22],
];
type Spec = { id: string; title: string; type: string; target: string; over?: Over; val: (i: number) => number; on: (i: number) => boolean; };
const ramp = (a: number, b: number) => (i: number) => Math.round(a + (b - a) * (i / (N - 1)) + (rnd() - 0.5) * 6);
const SPEC: Spec[] = [
  { id: 'eau', title: 'Verres d’eau', type: 'counter', target: '240', over: { counterStep: '1', valueUnit: 'verres' }, val: (i) => (i === N - 1 ? 5 : Math.max(3, Math.round(5 + 3 * i / N + rnd() * 2))), on: (i) => i === N - 1 || rnd() > 0.08 },
  { id: 'pompes', title: 'Pompes', type: 'counter', target: '1500', over: { counterStep: '5', valueUnit: 'pompes' }, val: (i) => (i === N - 1 ? 20 : Math.max(15, ramp(25, 55)(i))), on: (i) => i === N - 1 || rnd() > 0.12 },
  { id: 'priere', title: 'Prière du matin', type: 'execution', target: '1', val: () => 1, on: (i) => i < N - 1 && rnd() > 0.1 },
  { id: 'lecture', title: 'Lecture (minutes)', type: 'counter', target: '900', over: { counterStep: '5', valueUnit: 'min' }, val: (i) => Math.max(10, ramp(15, 35)(i)), on: (i) => i < N - 1 && rnd() > 0.2 },
  { id: 'louange', title: 'Louange (minutes)', type: 'counter', target: '900', over: { counterStep: '5', valueUnit: 'min' }, val: (i) => Math.max(10, ramp(20, 40)(i)), on: (i) => i === N - 1 || rnd() > 0.12 },
  { id: 'medit', title: 'Méditation (minutes)', type: 'counter', target: '600', over: { counterStep: '5', valueUnit: 'min' }, val: (i) => Math.max(5, ramp(10, 25)(i)), on: (i) => i === N - 1 || rnd() > 0.25 },
  { id: 'revue', title: 'Revue du soir', type: 'pointage', target: '1', over: { pointageItems: 'Plan de demain, Mails traités, Rangement, Gratitude' }, val: () => 1, on: (i) => i < N - 1 && rnd() > 0.2 },
  { id: 'poids', title: 'Poids', type: 'valeur_simple', target: '70', over: { valueUnit: 'kg', valueEntryMode: 'realized' }, val: (i) => +(75 - 3.5 * i / N + (rnd() - 0.5) * 0.4).toFixed(1), on: (i) => i % 2 === 0 },
  { id: 'prosp', title: 'Prospection', type: 'counting_list', target: '120', val: () => 1, on: (i) => rnd() > 0.2 },
  { id: 'sieste', title: 'Sieste', type: 'simple', target: '10', over: { intervalMode: 'time' }, val: () => 1, on: () => false },
];
function mkTask(id: string, title: string, type: string, target: string, over: Over = {}, owner = U) {
  const form = { ...createEmptyTaskForm(), title, trackingType: type, targetValue: target, startDate: start, endDate: addDays(start, 59), reportingFrequency: 'daily', reportingFrequencyPreset: 'custom', status: 'active', ...over } as never;
  return { ...createTaskFromForm(form), id, ownerId: owner, createdAt: start } as Record<string, unknown>;
}
export function buildSeed(): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const s of SPEC) {
    out[`tasks/${s.id}`] = mkTask(s.id, s.title, s.type, s.target, s.over);
    for (let i = 0; i < N; i++) {
      if (!s.on(i)) continue;
      const n = s.type === 'counting_list' ? 1 + Math.floor(rnd() * 3) : 1;
      for (let k = 0; k < n; k++) {
        const date = addDays(start, i);
        const id = `e${s.id}${i}_${k}`;
        out[`tasks/${s.id}/executions/${id}`] = { id, taskId: s.id, ownerId: U, ownerEmail: 'eric@ling.demo', date, createdAt: `${date}T${String(7 + k + (i % 5)).padStart(2, '0')}:${10 + (i % 40)}:00.000Z`, value: s.val(i), status: 'done', trackingType: s.type, reportStatus: i < N - 2 ? 'sent' : 'awaiting', note: s.type === 'counting_list' && k === 0 ? 'Mme Ngono · Boutique Akwa' : '' };
      }
    }
  }
  /* Association « Ma vie de prière » */
  const comboIds = ['priere', 'louange', 'medit'];
  const nowIso = `${addDays(start, 3)}T08:00:00.000Z`;
  out['combinations/c1'] = { ownerId: U, name: 'Ma vie de prière', description: 'Prière, louange et méditation', memberIds: comboIds, relationMode: 'independence', relations: ['independence'], sessionMode: 'none', timerMode: 'fusion', hiddenIds: [], schemaVersion: 2, createdAt: nowIso, updatedAt: nowIso };
  out['tasks/ctask1'] = { ...mkTask('ctask1', 'Ma vie de prière', 'combination', '0', {}), trackingType: 'combination', consultationOnly: true, combinationId: 'c1', combinationMemberIds: comboIds, executionTime: '', targetValue: 0, reminders: [] };
  comboIds.forEach((t, index) => {
    out[`combinations/c1/members/${t}`] = { id: t, combinationId: 'c1', taskId: t, role: 'member', required: true, order: index };
    out[`combinations/c1/relations/rel-${t}`] = { id: `rel-${t}`, combinationId: 'c1', sourceTaskId: t, type: 'independence', version: 1 };
  });
  /* Groupe « Les Sentinelles » : Ling partagée « Pages lues » */
  const gStart = addDays(today, -20);
  out['tasks/gshare'] = { ...mkTask('gshare', 'Pages lues', 'counter', '400', { counterStep: '1', valueUnit: 'pages' }), startDate: gStart, endDate: addDays(today, 30), sharedWithEmails: MEMBERS.map((m) => m[2]) };
  out['groups/g1'] = { ownerId: U, name: 'Les Sentinelles', description: 'Lire 20 pages par jour, ensemble', mode: 'shared_ling', calculationMode: 'comparative', displayMode: 'buttons', groupTarget: 400, startDate: gStart, endDate: addDays(today, 30), sharedTaskId: 'gshare', reportDeadline: '21:00', toleranceMinutes: 30, rankingEnabled: true, inviteToken: 'demo-invite', inviteStatus: 'active', memberIds: MEMBERS.map((m) => m[0]), membersCount: MEMBERS.length, createdAt: gStart, updatedAt: gStart };
  MEMBERS.forEach(([uid, name, email, pf], mi) => {
    out[`groups/g1/members/${uid}`] = { groupId: 'g1', userId: uid, email, displayName: name, role: uid === U ? 'supervisor' : 'member', status: 'active', invitedAt: gStart, joinedAt: gStart, identityStatus: 'confirmed' };
    for (let d = 0; d < 21; d++) {
      const date = addDays(gStart, d);
      const trend = uid === 'm6' ? Math.max(0.05, pf - d * 0.0 - (d > 8 ? 0.2 : 0)) : pf;
      if (rnd() > trend) continue;
      const late = rnd() > 0.82;
      const id = `${date}-${uid}`;
      out[`tasks/gshare/executions/${id}`] = { id, taskId: 'gshare', ownerId: uid, ownerEmail: email, ownerDisplayName: name, date, createdAt: `${date}T${late ? '21:50' : String(8 + (mi + d) % 11).padStart(2, '0') + ':15'}:00.000Z`, value: 12 + Math.round(rnd() * 14), status: 'done', trackingType: 'counter', reportStatus: 'sent', note: d % 5 === 0 ? 'Un chapitre passionnant.' : '' };
    }
  });
  Object.keys(out).forEach((k) => {
    const m = k.match(/^tasks\/[^/]+\/executions\/([^/]+)$/);
    if (!m) return;
    const d = (out[k] as { date: string }).date;
    if (d < addDays(today, -1)) out[`users/${U}/reportReads/${m[1]}`] = { reportId: m[1], openedAt: `${d}T22:00:00.000Z`, ownerId: U };
  });
  for (let d = 1; d <= 25; d++) { const date = addDays(today, -d); out[`users/${U}/dailyReports/${date}`] = { comment: '', validated: true, validatedAt: `${date}T21:30:00.000Z` }; }
  return out;
}
