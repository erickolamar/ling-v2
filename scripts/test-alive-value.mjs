/** Découpage de la valeur animée : le nombre monte, l'unité reste. */
const re = /^(-?\d(?:[\d.\u00a0\u202f ]*\d)?)(\s*)(\D.*)?$/;
let bad = 0; const ok = (c, n) => { if (!c) { bad++; console.error('KO', n); } else console.log('ok', n); };
const split = (v) => { const m = re.exec(v.trim()); return m ? { n: Number(m[1].replace(/[^\d-]/g, '')), unit: (m[2] ?? '') + (m[3] ?? '') } : null; };
ok(split('3.000 FCFA').n === 3000 && split('3.000 FCFA').unit === ' FCFA', 'montant avec devise');
ok(split('18 500 FCFA').n === 18500, 'séparateur espace');
ok(split('12 j').unit === ' j', 'unité jour');
ok(split('85 %').n === 85, 'pourcentage');
ok(split('1.000').unit === '', 'sans unité');
ok(split('0 FCFA').unit === ' FCFA', 'zéro garde son unité');
ok(split('Sans cible') === null, 'texte non numérique inchangé');
process.exit(bad ? 1 : 0);
