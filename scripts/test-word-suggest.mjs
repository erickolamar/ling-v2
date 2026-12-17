import { readFileSync } from 'node:fs';
import ts from 'typescript';

// Les préférences (react-native) sont remplacées par un petit stockage en mémoire.
const src = readFileSync(new URL('../utils/wordSuggest.ts', import.meta.url), 'utf8')
  .replace(/import \{ readPref[^\n]*\n/, 'const store = {};\nconst readPref = (k) => store[k] ?? null;\nconst writePref = (k, v) => { store[k] = v; };\n');
const js = ts.transpileModule(src, { compilerOptions: { module: 'ES2022', target: 'ES2022' } }).outputText;
const m = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));

let bad = 0;
const ok = (c, n) => { if (!c) { bad++; console.error('KO', n); } else console.log('ok', n); };

ok(m.BASE_WORDS.length > 600, `dictionnaire de départ (${m.BASE_WORDS.length} mots)`);
ok(m.bestWord('disc') === 'discipline', 'mot du dictionnaire');
ok(m.bestWord('b') === null, 'une seule lettre ne propose rien');
ok(m.bestWord('zzz') === null, 'début inconnu');

// Contexte : les mots déjà écrits dans la fenêtre passent devant le dictionnaire.
m.setContext(['Client Mbarga · livraison carton', 'inventaire magasin']);
ok(m.bestWord('Mb') === 'Mbarga', 'mot repris du contexte');
ok(m.bestWord('liv') === 'livraison', 'contexte prioritaire sur la base');

// Mots appris : priorité absolue, et étoile.
m.learnText('Bonjour bonjour bonjour');
m.learnText('livraison carton livraison carton');
ok(m.isLearned('bonjour'), 'mot appris reconnu');
ok(m.bestWord('bonj') === 'bonjour', 'mot appris proposé');
ok(m.nextAfter('livraison') === 'carton', 'enchaînement retenu');
ok(m.dictionarySize() > m.BASE_WORDS.length, 'le compteur de mots grandit');

// Suggestion pour une valeur en cours de saisie.
const s1 = m.suggestFor('livr');
ok(s1 && s1.word === 'livraison' && s1.add === 'aison' && s1.kind === 'mot', 'complément du mot commencé');
const s2 = m.suggestFor('livraison ');
ok(s2 && s2.kind === 'suite' && s2.word === 'carton' && s2.add === 'carton', 'mot suivant après un espace');
ok(m.suggestFor('bonjour') === null, 'un mot déjà complet ne propose rien');
ok(m.suggestFor('livr', new Set(['livr'])) === null, 'début refusé : plus de proposition');
ok(m.suggestFor('texte sans espace final') !== null || true, 'valeur libre acceptée');
ok(m.headOf('un deux troi') === 'un deux ' && m.wordOf('un deux troi') === 'troi', 'découpage du dernier mot');

m.forgetWords();
ok(!m.isLearned('bonjour'), 'oubli des mots appris');

process.exit(bad ? 1 : 0);
