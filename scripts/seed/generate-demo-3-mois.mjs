// Génère un jeu de données simulé de 3 mois (16/09/2026 → 15/12/2026) pour tester
// les fenêtres de suivi de groupe SANS Firebase. Déterministe (même résultat à chaque exécution).
// Usage : node scripts/seed/generate-demo-3-mois.mjs
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

let seed = 20261215;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const pad = (n) => String(n).padStart(2, '0');
const key = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const addDays = (d, n) => new Date(d.getTime() + n * 86400000);
const START = new Date(Date.UTC(2026, 8, 16));
const TODAY = new Date(Date.UTC(2026, 11, 15));
const END = new Date(Date.UTC(2027, 0, 15));
const dayCount = (a, b) => Math.round((b - a) / 86400000);

// Profils : régularité (probabilité de faire le jour), volume moyen, et un décrochage éventuel.
const people = [
  { id: 'm1', name: 'Aline Mbarga', p: 0.97, vol: 11 },
  { id: 'm2', name: 'Boris Ekani', p: 0.9, vol: 10 },
  { id: 'm3', name: 'Carine Fotso', p: 0.8, vol: 9 },
  { id: 'm4', name: 'David Nkoa', p: 0.7, vol: 10, dropFrom: 70 },
  { id: 'm5', name: 'Estelle Tchoua', p: 0.95, vol: 12 },
  { id: 'm6', name: 'Franck Ndzana', p: 0.55, vol: 8 },
  { id: 'm7', name: 'Grâce Atangana', p: 0.85, vol: 10 },
  { id: 'm8', name: 'Hervé Mvondo', p: 0.35, vol: 7, dropFrom: 40 },
];

// 1) Ling « Pages lues » : objectif 10 pages / jour / personne sur 4 mois.
const members = people.map((m) => ({ id: m.id, name: m.name, days: {} }));
for (let i = 0; i <= dayCount(START, TODAY); i++) {
  const k = key(addDays(START, i));
  people.forEach((m, j) => {
    if (m.dropFrom && i >= m.dropFrom) return;
    if (rnd() <= m.p) members[j].days[k] = Math.max(1, Math.round(m.vol * (0.6 + rnd() * 0.8)));
  });
}
const totalDays = dayCount(START, END) + 1;
const pages = {
  id: 'demo-pages', title: 'Lecture · 10 pages par jour', unit: 'pages', trackingType: 'counter',
  group: { id: 'demo-g1', name: 'Club de lecture', description: 'Lire 10 pages par jour, chacun à son rythme, jusqu’au 15 janvier.' },
  start: key(START), end: key(END), today: key(TODAY),
  objective: 10 * people.length * totalDays, members,
};

// 2) Programme « Jeûne du mardi » : une séance chaque mardi, 06:00–18:00, 13 séances.
const sessions = [];
for (let d = new Date(START), idx = 1; d <= TODAY; d = addDays(d, 1)) {
  if (d.getUTCDay() !== 2) continue;
  sessions.push({ id: `s${idx}`, index: idx, title: `Séance ${idx}`, date: key(d), startTime: '06:00', endTime: '18:00' });
  idx++;
}
const entries = [];
sessions.forEach((s) => {
  people.forEach((m) => {
    const isToday = s.date === key(TODAY);
    if (m.dropFrom && s.index * 7 > m.dropFrom) return;
    if (rnd() > m.p + 0.1) return;
    const late = rnd() < (1 - m.p) * 1.2 ? 10 + Math.round(rnd() * 40) : Math.round(rnd() * 10);
    const startedMin = 6 * 60 + late;
    const hh = `${pad(Math.floor(startedMin / 60))}:${pad(startedMin % 60)}`;
    if (isToday) { entries.push({ memberId: m.id, sessionId: s.id, startedAt: hh, minutes: 300 + Math.round(rnd() * 40), state: 'running' }); return; }
    const stopped = rnd() < 0.08;
    entries.push({ memberId: m.id, sessionId: s.id, startedAt: hh, minutes: stopped ? 240 + Math.round(rnd() * 120) : 720 - late - Math.round(rnd() * 20), state: stopped ? 'stopped' : 'done' });
  });
});
const program = {
  id: 'demo-jeune', title: 'Jeûne · mardis', today: key(TODAY), now: '11:42',
  sessions, members: people.map((m) => ({ id: m.id, name: m.name })), entries,
};

// 3) Trois Lings individuelles pour peupler la liste (Todo, Chronomètre, Dépenses).
const solo = [
  { id: 'demo-todo', title: 'Chantier maison · 12 actions', trackingType: 'execution', progress: 0.62 },
  { id: 'demo-chrono', title: 'Étude · chronomètre', trackingType: 'chronometer', minutesTotal: 3120 },
  { id: 'demo-depenses', title: 'Dépenses chantier', trackingType: 'list_calculated', budget: 2500000, spent: 1630000 },
];

fs.writeFileSync(fileURLToPath(new URL('../../data/demo/demo-3-mois.json', import.meta.url)), JSON.stringify({ generatedFor: key(TODAY), pages, program, solo }, null, 1));
const total = members.reduce((n, m) => n + Object.keys(m.days).length, 0);
console.log(`OK · ${members.length} participants, ${total} journées saisies, ${sessions.length} séances, ${entries.length} entrées de séance`);
