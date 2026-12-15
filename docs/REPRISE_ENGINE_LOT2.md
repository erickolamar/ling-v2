# Lot 2 — plan d’engagement V3 : modèle, persistance et écran pilote

Date : 14 décembre 2026

## Ce qui est livré

```text
utils/engagementPlan.ts             moteur pur (lot 1)
utils/engagementPlanModel.ts        configuration du plan, adaptation Task
services/engagementPlanService.ts   versions Firestore
app/EngagementPlanScreen.tsx        écran pilote
```

Types pilotes :

```text
valeur_simple
chronocompta
execution
```

## Fonctionnement

- une Ling pilote ouvre son plan V3 depuis la fiche, ligne « Plan d’engagement V3 » ;
- sans plan existant, un plan initial est construit à partir de la Ling ;
- l’utilisateur règle l’objectif, la nature, les occurrences et les heures ;
- les sous-occurrences sont les créneaux horaires de l’occurrence ;
- « Répartir selon l’objectif » recalcule les cellules non verrouillées ;
- modifier une cible la verrouille ;
- « Adapter l’objectif aux cibles » calcule la cible globale depuis les cellules ;
- l’enregistrement crée une version immuable :
  `tasks/{taskId}/engagementPlans/{version}` ;
- la Task contient le pointeur `engagementPlanVersionId` et `engagementPlanVersion`.

## Vérification

```text
test-engagement-plan.mjs           19 groupes OK
test-engagement-plan-model.mjs      6 groupes OK
tsc --noEmit                       0 erreur
```

Test réel d’enregistrement sur une Task temporaire :

```text
Task temporaire plan-pilot-1797263233673
Plan v1 · 7 créneaux · actif
Pointeur Task v1 / 1
Task et plan supprimés après le test
```

## Ce qui reste

```text
fiche V3 3 + 3 + 6
calculs réalisés par rapport aux exécutions réelles
exécution des créneaux et sous-occurrences
fréquences planifiées, exceptions/exclusions, fuseau
reporting périodique, supervision
saisie intelligente de création / ajustement
règles Firebase à publier après audit admin
```

## Sécurité

La règle locale `firebase.rules` a été complétée pour `engagementPlans`.
Elle n’est **pas déployée**. La publication reste bloquée par le défaut de lecture anonyme confirmé.
