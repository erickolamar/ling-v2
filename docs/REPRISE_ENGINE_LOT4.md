# Reprise — Lot 4 : maquettes comptage, liste comptage et programme

Date : 15 décembre 2026.

## Objectif

Reproduire dans Ling les fenêtres, dashboards et modales de fonctionnement des maquettes :

- `Ling – maquettes comptage.html` → `counter`
- `ling-liste-comptage.html` → `counting_list`
- `Ling Programme – maquettes.html` → `program`

sans casser le parcours validé **1 + 1 + 1** (M1/M2/M3), avec les paramètres spécifiques accessibles par bouton/fenêtre à la demande, et les éléments existants préservés via `Vue détaillée` / `Options avancées` / menu.

## Ce qui a été livré

### Comptage (`counter`)

- `app/CounterExecutionScreen.tsx` : écran « Exécuter le comptage » (grand compteur, `+10` / `−10`, séries, Objectif/Progression/Restant, commentaire, Annuler/Enregistrer, gear, `Vue détaillée`, menu `Plus`).
- `app/CounterSettingsScreen.tsx` : fenêtre `Paramètres du comptage` (objectif, valeur initiale, pas, unité, sens, séries, `Options de la fenêtre`).
- `Execution.counterSets?: number` ajouté ; `updateTaskFields` accepte `targetValue`.

### Liste comptage (`counting_list`)

- `app/CountingListScreen.tsx` : liste et saisie séquentielle (`Entrée` / `↵` / `Retour` / `Ignorer`), `Ma liste` cumulative, KPI, rapport d’exécution, guide de la saisie, menu d’accès.
- `app/CountingListSettingsScreen.tsx` : `Paramétrage — Liste comptage 1/3` exact (nom, objectif, 2 colonnes principales + 3 secondaires, aperçu), `Options avancées de la liste`.
- `components/CountingListSequentialEntry.tsx` et `components/countingListModel.ts` : saisie et formules locales.

### Programme (`program`)

- `app/ProgramSessionsScreen.tsx` recomposé : 3 états (avant lancement, en cours, inter-séance), 3 modales de lancement, `Faire un point`, `Vue détaillée`, menu.
- `components/ProgramLaunchModals.tsx` : les 3 modales.
- `components/program-ui/ProgramWizard.tsx` : assistant 10 étapes réutilisable.
- `app/ProgramCreateScreen.tsx` : wrapper de route avec `mode`, `afterSave`, `returnTo`, `fromPlan`.
- `ProgramSessionV2.reminders` accepte `atStart` / `atEnd` ; `generateProgramSessions` accepte `weekdays` et `every2days`.

### Intégration 1 + 1 + 1

- `EngagementPlanScreen` accepte désormais `counter`, `counting_list`, `program` en plus des 3 types pilotes.
- M1 analyse les phrases (`Faire 30 pompes`, `Liste de prospects`, `Jeûne de 12 jours`), crée par défaut, pose une micro-question inline quand l’objectif manque (comptage/liste).
- M2 devient conscient du type : pour ces 3 types, résumé + ligne `Paramètres spécifiques` ; M3 reste générique.
- `Paramètres spécifiques` de M1 route vers la bonne fenêtre :
  - `program` → `/ProgramCreateScreen?taskId=…&fromPlan=1`
  - `counter` → `/CounterSettingsScreen`
  - `counting_list` → `/CountingListSettingsScreen`
  - autres → `/Parameters?taskId=…&toolMode=window`
- Fiche Ling : bandeau V3 + ligne `Paramètres spécifiques` pour les 3 nouveaux types.

### Routage et accès

- `executionNavigation` :
  - `counter` → `/CounterExecutionScreen`
  - `counting_list` → `/CountingListScreen`
  - `program` → `/ProgramSessionsScreen`
- Nouvelles routes déclarées dans `_layout.tsx`.
- `Vue détaillée` explicite sur les trois écrans → `TaskDetailParamScreen` (écran legacy conservé).
- `Options de la fenêtre` / `Options avancées` → `Parameters` (écran legacy conservé).

## Vérifications

```text
tsc --noEmit                            0 erreur
eslint (fichiers nouveaux/intégration)  0 erreur
test-engagement-plan.mjs                19 groupes OK
test-engagement-plan-model.mjs           6 groupes OK
test-execution-routes.mjs               14/14 OK
test-reform-v2.mjs                      OK (fréquences/reminders/legacy)
build web                               dist-reprise-mockups
```

Smoke test navigateur (390 × 844, build local) :

- Comptage : écran + séries + progression/restant + `Vue détaillée` + `Plus`.
- Liste : KPI, saisie séquentielle, `Ma liste` vide cohérente, paramétrage 1/3, `Options avancées`.
- Programme : état inter-séance + modale de confirmation automatique, assistant 10 étapes, `Options`.
- M1 création : `Faire 30 pompes` → Valeur comptage 30 pompes ; `Liste de prospects` → question inline objectif ; `Jeûne de 12 jours` → 12 séances.

Création bout en bout vérifiée (puis données de test supprimées) :

- `counter` : M1 → `CounterExecutionScreen` (objectif 30, progression 0 %).
- `counting_list` : M1 + objectif inline 100 → `CountingListScreen`.
- `program` : M1 « Jeûne de 12 jours » → `ProgramSessionsScreen` avec 12 séances planifiées et écran « Prêt à commencer ? ».

## Limites restantes

1. **Régénération de masse des séances programme** : le service ne remplace pas des séances déjà générées ; en mode paramètres, seules les métadonnées de la Ling sont mises à jour. La modification/report se fait séance par séance depuis le suivi.
2. **Vue détaillée liste** (`TaskDetailParamScreen`) : son dashboard historique conserve son ancienne formule de « Cible à ce jour » et n’affiche que les lignes de la dernière exécution. Le nouvel écran `CountingListScreen` est la référence ; l’ancien reste accessible volontairement.
3. **Séries comptage** : `counterSets` est stocké par exécution ; pas de champ d’objectif de séries dans la tâche.
4. **Notifications** : les rappels programme sont enregistrés et affichés, mais pas de push natif (services inchangés).
5. **Paramètres spécifiques avant création** : pour une nouvelle Ling, le bouton M1 applique les valeurs par défaut puis permet de personnaliser après création (via la fiche ou l’écran d’exécution). Le brouillon pré-création des fenêtres spécifiques n’a pas été branché dans ce lot.
6. **Dates/heures** : saisie texte `AAAA-MM-JJ` / `HH:MM` dans le wizard programme (comportement conservé).

## Fichiers principaux

- `app/CounterExecutionScreen.tsx`, `app/CounterSettingsScreen.tsx`
- `app/CountingListScreen.tsx`, `app/CountingListSettingsScreen.tsx`
- `components/CountingListSequentialEntry.tsx`, `components/countingListModel.ts`
- `app/ProgramSessionsScreen.tsx`, `app/ProgramCreateScreen.tsx`
- `components/ProgramLaunchModals.tsx`, `components/program-ui/*`
- `app/EngagementPlanScreen.tsx`, `app/(tabs)/mesling.tsx`
- `utils/executionNavigation.ts`, `utils/reformV2.ts`, `utils/types.ts`
- `services/tasksService.ts`

Serveur local : `dist-reprise-mockups` sur `http://localhost:8081`.
