import assert from 'node:assert/strict';
import { ruleMatches, countRuleOccurrences, parseRuleText, ruleLabel } from '../utils/frequencyRules.ts';

// Phrases comprises
assert.equal(parseRuleText('Méditer le premier dimanche du mois'), 'nth:1:dim');
assert.equal(parseRuleText('le dernier vendredi de chaque mois'), 'nth:-1:ven');
assert.equal(parseRuleText('les 3 derniers jours du mois'), 'last:3');
assert.equal(parseRuleText('payer le 15 de chaque mois'), 'dom:15');
assert.equal(parseRuleText('un jour sur deux'), 'every:2');
assert.equal(parseRuleText('boire de l’eau'), undefined);
// Premier dimanche : décembre 2026 → le 6 ; janvier 2027 → le 3
assert.equal(ruleMatches('nth:1:dim', '2026-12-06', '2026-12-01'), true);
assert.equal(ruleMatches('nth:1:dim', '2026-12-13', '2026-12-01'), false);
assert.equal(countRuleOccurrences('nth:1:dim', '2026-12-01', '2027-03-31'), 4);
// Dernier vendredi de décembre 2026 = 25
assert.equal(ruleMatches('nth:-1:ven', '2026-12-25', '2026-12-01'), true);
// 3 derniers jours : février 2027 (28 j) → 26, 27, 28
assert.equal(countRuleOccurrences('last:3', '2027-02-01', '2027-02-28'), 3);
assert.equal(ruleMatches('last:3', '2027-02-25', '2027-02-01'), false);
// Le 31 → dernier jour des mois courts ; le 15 sur 3 mois
assert.equal(ruleMatches('dom:31', '2027-02-28', '2027-02-01'), true);
assert.equal(countRuleOccurrences('dom:15', '2026-12-16', '2027-03-15'), 3);
// Un jour sur deux depuis le 1er sur 10 jours = 5
assert.equal(countRuleOccurrences('every:2', '2026-12-01', '2026-12-10'), 5);
assert.equal(ruleLabel('nth:1:dim'), 'Premier dimanche du mois');
console.log('frequency rules OK');
