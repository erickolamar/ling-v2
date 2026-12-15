# Lot 1 — moteur pur du plan d’engagement

Date : 14 décembre 2026  
Fichier : `utils/engagementPlan.ts`  
Tests : `scripts/test-engagement-plan.mjs`

## Contenu

Le moteur est pur : il n’importe ni React, ni Expo, ni Firebase.

Il couvre :

```text
placement équilibré des occurrences simples
construction des sous-occurrences horaires (12:00, 18:00)
objectif → cibles, cibles → objectif
verrouillage des cellules
arrondis minutes / entiers / devise / décimal
cellules exclues
Atteindre
Plafond
Maintenir (flux / niveau, tolérance 10 % par défaut)
Réduire
barème disciplinaire (échéance / progressif, Libre / Vigilant / Rigoureux)
```

## Vérification

```text
node scripts/test-engagement-plan.mjs
Moteur plan d’engagement : 19 groupes de vérifications réussis.

node node_modules/typescript/bin/tsc --noEmit --pretty false
0 erreur
```

## Ce qui n’est pas modifié

```text
écrans React
maquette HTML
services Firestore
règles de sécurité
```

Le lot suivant est l’adaptateur de persistance et le branchement du moteur sur les types pilotes `valeur_simple`, `chronocompta` et `execution`, sans remplacer les éditeurs spécifiques.
