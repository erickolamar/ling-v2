import { readFileSync } from 'node:fs';
import ts from 'typescript';

// Les préférences (react-native) sont remplacées par un stockage en mémoire.
const src = readFileSync(new URL('../utils/lingMemory.ts', import.meta.url), 'utf8')
  .replace(/import \{ readPref[^\n]*\n/, 'const store = {};\nconst readPref = (k) => store[k] ?? null;\nconst writePref = (k, v) => { store[k] = v; };\n');
const js = ts.transpileModule(src, { compilerOptions: { module: 'ES2022', target: 'ES2022' } }).outputText;
const m = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));

let bad = 0;
const ok = (c, n) => { if (!c) { bad++; console.error('KO', n); } else console.log('ok', n); };

ok(m.remembered('entryPosition') === 'top', 'la saisie est en haut par défaut');
ok(m.remembered('paper') === 'clair', 'le papier Ling clair est le défaut');
ok(m.remembered('quoteValidityDays') === 15, 'validité de 15 jours par défaut');

m.remember('paper', 'marine');
ok(m.remembered('paper') === 'marine', 'le choix général est retenu');
ok(m.remembered('paper', 'courses') === 'marine', 'une Ling sans dérogation suit le général');

m.remember('paper', 'sobre', 'courses');
ok(m.remembered('paper', 'courses') === 'sobre', 'la dérogation de la Ling prime');
ok(m.remembered('paper') === 'marine', 'le général n’est pas touché par la dérogation');
ok(m.remembered('paper', 'autre') === 'marine', 'une autre Ling garde le général');
ok(m.hasOwnMemory('courses') === true, 'la Ling a ses propres réglages');
ok(m.hasOwnMemory('autre') === false, 'l’autre Ling n’en a pas');

m.forgetOwnMemory('courses');
ok(m.remembered('paper', 'courses') === 'marine', 'après oubli, la Ling revient au général');

m.remember('lastRecipientName', 'Mme Ngono');
m.remember('quoteVatPercent', 19.25);
const all = m.rememberedAll('courses');
ok(all.lastRecipientName === 'Mme Ngono' && all.quoteVatPercent === 19.25, 'tous les réglages se relisent ensemble');
ok(all.entryPosition === 'top', 'les défauts complètent ce qui n’a pas été réglé');

process.exit(bad ? 1 : 0);
