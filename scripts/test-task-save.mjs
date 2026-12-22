import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

// Enregistrer une Ling sans rien changer ne doit rien perdre, quel que soit son type.
const root = fileURLToPath(new URL('../', import.meta.url));
const native = createRequire(import.meta.url);
const modules = new Map();
const stub = new Proxy(function stub() {}, { get: (target, key) => (key === '__esModule' ? true : key === Symbol.toPrimitive ? () => '' : stub), apply: () => stub, construct: () => stub });
function load(file) {
  if (/^(services|providers|components)\/|firebaseConfig/.test(file)) return stub;
  const absolute = path.join(root, file);
  if (modules.has(absolute)) return modules.get(absolute).exports;
  const module = { exports: {} };
  modules.set(absolute, module);
  const { outputText } = ts.transpileModule(fs.readFileSync(absolute, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  const resolve = (name) => { if (name.startsWith('@/')) return load(name.slice(2) + '.ts');
    if (name.startsWith('.')) { const base = path.join(path.dirname(file), name); for (const e of ['.ts', '/index.ts']) if (fs.existsSync(root + base + e)) return load(base + e); }
    // Modules du téléphone et services en ligne : remplacés, seules les règles sont testées.
    if (/^(react|expo|@react-native|@expo|firebase)/.test(name)) return stub;
    return native(name); };
  new Function('module', 'exports', 'require', outputText)(module, module.exports, resolve);
  return module.exports;
}
const T = load('utils/types.ts');
const F = load('utils/taskForm.ts');
const config = { executionPreciseTimeEnabled: true, executionTimes: ['06:00', '12:00', '18:00'], entryType: 'programmee', entryPresentation: 'timeline', entryOpenMin: 15, entryAmounts: { '06:00': 3 }, simpleDefaultValue: 2, pulseShape: 'rect',
  valueUnit: 'prières', pointageTarget: 3, simpleStartValue: 4, durationDays: 60, objectiveMode: 'avoid', valueEntryMode: 'cumulative_total', valueDirection: 'negative', valueMin: 1, valueMax: 9,
  counterInitialValue: 2, counterStep: 5, counterDirection: 'down', listeOrganisation: 'multiple', listeReference: 'budget', listeReferenceInitiale: 500, listeDevise: 'EUR', listeGroupesAutorises: false, listeRevisions: [{ id: 'r1' }],
  countingColumns: [{ id: 'c1', label: 'Nom, prénom', type: 'text', required: true }], countingPrimary: ['c1'], countingSecondary: [], pointageAllowPartial: false, pointageItems: ['Plan', 'Mails, tri'],
  pointageOptions: [{ id: 'fait', label: 'Fait', countsAsDone: true }], pointageResponseMode: 'options', pointageFollowMode: 'history', intervalMode: 'time', evolutionMode: 'measurement' };
const base = { id: 'x', ownerId: 'd', title: 'Prière', description: 'd', startDate: '2026-11-23', endDate: '2027-01-21', startTime: '05:00', executionTime: '06:00', targetValue: 180, reminders: ['08:00'], subGoals: ['a'], status: 'in_progress', createdAt: '2026-11-23',
  coverImageUri: 'u', category: 'foi', requireJustificationOnLate: true, sharedWithEmails: ['a@b.fr'], sharedWithAccessModes: ['write'], engagementState: 'suspended', suspensions: [{ startDate: '2026-12-01' }],
  scheduleWindows: [{ id: 'w', startTime: '06:00', endTime: '08:00' }], appearance: { mode: 'solid', color: '#123456' },
  reporting: { frequency: 'daily', notes: 'n', extraFields: [], dueTime: '20:00', supervision: 'live' }, valueConfig: config };
for (const trackingType of ['execution', 'simple', 'counter', 'valeur_simple', 'list_calculated', 'pointage', 'pointage_calculation', 'counting_list', 'chronometer', 'chronocompta', 'evolution', 'rechute']) {
  const task = { ...base, trackingType };
  const saved = F.mergeTaskUpdate(task, T.createTaskFromForm(F.taskToEditForm(task)));
  for (const key of Object.keys(config)) {
    if (trackingType === 'chronocompta' && key === 'pointageTarget') continue; // paliers calculés depuis l'objectif
    assert.deepEqual(saved.valueConfig[key], config[key] && key === 'countingColumns' ? saved.valueConfig[key].map((c, i) => ({ ...c, ...config[key][i] })) : config[key], `${trackingType} : ${key} perdu`);
  }
  for (const key of ['title', 'startTime', 'executionTime', 'targetValue', 'reminders', 'subGoals', 'coverImageUri', 'category', 'requireJustificationOnLate', 'sharedWithEmails', 'sharedWithAccessModes', 'engagementState', 'suspensions', 'scheduleWindows', 'appearance', 'reporting', 'createdAt', 'ownerId'])
    assert.deepEqual(saved[key], base[key], `${trackingType} : ${key} perdu`);
}
// Une vraie modification passe ; un changement de type repart d'une configuration propre.
const edited = F.mergeTaskUpdate({ ...base, trackingType: 'execution' }, T.createTaskFromForm({ ...F.taskToEditForm({ ...base, trackingType: 'execution' }), executionTimes: '07:00', valueUnit: 'fois' }));
assert.deepEqual(edited.valueConfig.executionTimes, ['07:00']); assert.equal(edited.valueConfig.valueUnit, 'fois'); assert.equal(edited.valueConfig.entryType, 'programmee');
const other = F.mergeTaskUpdate({ ...base, trackingType: 'execution' }, T.createTaskFromForm({ ...F.taskToEditForm({ ...base, trackingType: 'execution' }), trackingType: 'counter' }));
assert.equal(other.valueConfig.entryType, undefined);
console.log('enregistrement sans perte OK');

{
  const C = load('utils/clockEntry.ts');
  for (const [text, time] of [['6h', '06:00'], ['6h30', '06:30'], ['6 h 30', '06:30'], ['6:05', '06:05'], ['0630', '06:30'], ['18', '18:00'], ['7 heures', '07:00']]) assert.equal(C.parseClock(text), time, text);
  for (const text of ['25h', '6h75', 'abc', '', '123']) assert.equal(C.parseClock(text), null, text);
  assert.deepEqual(C.parseClocks('6h, 12h et 18h30'), { times: ['06:00', '12:00', '18:30'], bad: false });
  assert.deepEqual(C.parseClocks('6 h 30'), { times: ['06:30'], bad: false }); assert.deepEqual(C.parseClocks('6h 12h').times, ['06:00', '12:00']);
  assert.equal(C.parseClocks('6h, midi').bad, true);
  assert.deepEqual(C.parseClockRange('6h - 8h'), { startTime: '06:00', endTime: '08:00' }); assert.deepEqual(C.parseClockRange('de 22h à 5h30'), { startTime: '22:00', endTime: '05:30' });
  assert.equal(C.parseClockRange('6h'), null); assert.equal(C.parseClockRange('6h - 6h'), null);

  const P = load('utils/programmedEntry.ts');
  const priere = { ...base, trackingType: 'execution', suspensions: [], engagementState: 'active', scheduleWindows: [], timeToleranceMin: 0, followLevel: 'rigoureux', valueConfig: { durationDays: 60, pointageTarget: 1 } };
  const patch = P.hoursPatch(priere, ['18:00', '06:00', '12:00']);
  assert.deepEqual(patch.valueConfig.executionTimes, ['06:00', '12:00', '18:00']); assert.equal(patch.valueConfig.entryType, 'programmee'); assert.equal(patch.valueConfig.pointageTarget, 3); assert.equal(patch.targetValue, 180);
  const set = { ...priere, valueConfig: { ...priere.valueConfig, ...patch.valueConfig } };
  assert.equal(P.hoursPatch(set, ['07:00', '12:00', '18:00']).targetValue, undefined, 'même nombre : objectif inchangé');
  assert.equal(P.hoursPatch(set, []).valueConfig.entryType, 'libre');
  assert.equal(P.entryTypeOf({ trackingType: 'execution', valueConfig: { executionPreciseTimeEnabled: true, executionTimes: ['06:00'] } }), 'programmee', 'des heures suffisent');
  assert.equal(P.entryTypeOf({ trackingType: 'execution', valueConfig: { entryType: 'libre', executionPreciseTimeEnabled: true, executionTimes: ['06:00'] } }), 'libre', 'le choix explicite gagne');
  const at = (h, m) => new Date(2026, 11, 22, h, m);
  assert.deepEqual(P.pointStates(['09:32', '09:52'], new Set(), at(9, 40), { toleranceMin: 30 }).map((x) => x.state), ['open', 'open'], 'encore dans le retard permis');
  assert.equal(P.pointStates(['09:32', '09:52'], new Set(), at(10, 5), { toleranceMin: 30 })[0].state, 'missed');

  const R = load('utils/realisations.ts'), V = load('utils/dayValidation.ts'), DS = load('utils/dayScore.ts');
  const now = new Date('2026-12-22T10:00:00');
  const row = (time, late) => ({ id: time, taskId: 'x', date: '2026-12-21', status: 'done', value: 1, trackingType: 'execution', plannedTime: time, createdAt: new Date(`2026-12-21T${time}:00`).toISOString(), executionDelayMinutes: late });
  const dayOf = (task, rows) => R.realisationDays(task, rows, ['2026-12-21'], DS.defaultDayScoreSettings, now);
  const late = [row('06:00', 120), row('12:00', 0), row('18:00', 0)], fine = [row('06:00', 0), row('12:00', 0), row('18:00', 0)];
  assert.equal(dayOf(set, late)[0].mark, 'o', 'Rigoureux : hors de l’heure, pas validé'); assert.equal(V.tallyDays(dayOf(set, late), 80).validated, 0);
  assert.equal(dayOf(set, fine)[0].mark, 'y'); assert.equal(dayOf({ ...set, followLevel: 'vigilant' }, late)[0].mark, 'y');
  const paused = { ...set, suspensions: [{ startDate: '2026-12-20', endDate: '2026-12-22' }] };
  assert.equal(dayOf(paused, [])[0].mark, '', 'pause : ni tenu ni raté'); assert.equal(V.tallyDays(dayOf(paused, []), 80).counted, 0);
  assert.equal(DS.calculateDayScore([paused], [], '2026-12-21', DS.defaultDayScoreSettings, now).entries.length, 0);

  const Z = load('utils/suspensions.ts');
  const opened = Z.suspensionsFor({}, 'suspended', '2026-12-20'); assert.deepEqual(opened, [{ startDate: '2026-12-20' }]);
  assert.deepEqual(Z.suspensionsFor({ suspensions: opened }, 'active', '2026-12-22'), [{ startDate: '2026-12-20', endDate: '2026-12-22' }]);
  const S = load('utils/smartInput.ts'), E = load('utils/engagementDraft.ts');
  const form = (text) => { const p = S.parseSmartInput(text, []); return { p, f: E.formFromDraft(E.draftFromParse(p)) }; };
  const a = form('prier à 6h, 12h et 18h pendant 60 jours sans retard');
  assert.equal(a.p.draftTitle, 'Prier'); assert.equal(a.f.trackingType, 'execution'); assert.equal(a.f.executionTimes, '06:00, 12:00, 18:00'); assert.equal(a.f.targetValue, '180'); assert.equal(a.f.timeToleranceMin, 0); assert.equal(a.f.entryType, 'programmee');
  assert.deepEqual(S.parseMultiSmartInput('prier à 6h, 12h et 18h', []), []);
  const b = form('prier à 6h sans retard'); assert.equal(b.f.trackingType, 'execution'); assert.equal(b.f.executionTimes, '06:00'); assert.equal(b.p.draftTitle, 'Prier');
  const c = form('prier 3 fois par jour pendant 60 jours'); assert.equal(c.f.trackingType, 'execution'); assert.equal(c.f.executionTimes.split(', ').length, 3);
  assert.equal(S.parseSmartInput('arrêter de fumer', []).type, 'rechute'); assert.equal(S.parseSmartInput('boire 2 litres par jour', []).value, 2);
  console.log('heures, retard permis, pause et phrases OK');
}
