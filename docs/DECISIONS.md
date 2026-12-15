# Décisions produit et techniques

## Ling mère / sous-Ling

**Décision :** une Ling mère reste une Ling visible ; une sous-Ling est une Ling complète.

**Pourquoi :** éviter deux objets incompatibles (un « groupe » et une « Ling ») et permettre de consulter, dupliquer ou détacher une sous-Ling sans la détruire.

**Conséquence :** badge `MÈRE` discret, `parentTaskId`, `lingRole`, duplication et détachement.

## Programme

**Décision :** un programme est une Ling mère de type `program` avec des séances.

**Pourquoi :** le programme doit avoir sa fiche, ses réglages, ses séances, son bilan et ses sous-Ling, comme une Ling.

**Conséquence :** `tasks/{id}/programSessions`, `ProgramSessionsScreen`, clôture `completeProgram`.

## Combinaison V2

**Décision :** une combinaison est un conteneur de relations et de sessions, pas un simple total de valeurs.

**Pourquoi :** deux unités incompatibles ne doivent pas être additionnées ; il faut pouvoir exprimer contribution, performance, calcul, fusion et déroulement.

**Conséquence :** sous-collections `members`, `relations`, `sessions` ; validation des cycles et des unités.

## Groupe

**Décision :** un groupe est une combinaison avec des personnes.

**Pourquoi :** séparer la ressource suivie de l'identité des participants, et permettre les rôles et l'identité confirmée.

**Conséquence :** `personCategory`, `identityStatus`, lien `combinationId` ou `sharedTaskId`.

## Non détaillé

**Décision :** les valeurs historiques d'une Ling mère qui ne peuvent pas être réparties restent dans une rubrique `Non détaillé`.

**Pourquoi :** ne pas inventer une répartition entre sous-Ling et conserver une trace exploitable.

**Conséquence :** carte dans le détail de combinaison, colonne dans la matrice.

## Aucun total horizontal si unités incompatibles

**Décision :** désactiver le total global quand les unités diffèrent.

**Pourquoi :** additionner des kilomètres et des pages produit un chiffre faux.

**Conséquence :** `homogeneous` dans les rapports, message explicite, colonnes séparées.

## Exécution

**Décision :** l'action Exécuter d'une Ling `execution` ouvre la fiche de sauvegarde, pas le dashboard.

**Pourquoi :** l'utilisateur veut confirmer Fait / Non fait avec note et preuve, comme dans la capture de référence ; le dashboard reste accessible par une action distincte.

**Conséquence :** route `openExecution=1` dans `executionNavigation.ts`.

## Check-list

**Décision :** une ligne = une réponse ; les options peuvent compter ou non.

**Pourquoi :** une appréciation « À réparer » ne doit pas être comptée comme réalisée.

**Conséquence :** `countsAsDone`, `pointageResponses`, rapport par ligne.

## Migration

**Décision :** conserver les Ling et leurs exécutions, migrer seulement les schémas de coordination.

**Pourquoi :** ne pas casser l'historique et les rapports passés.

**Conséquence :** migrations idempotentes, snapshots, `legacyNonDetaille`.

## Thème

**Décision :** conserver Or & Nuit.

**Pourquoi :** identité visuelle validée, lisibilité des statuts or / vert / orange / rouge.

**Conséquence :** `activePalette`, `dayColors`, pas de refonte Apple-green.

## Pas d'IA externe

**Décision :** le parseur naturel reste local.

**Pourquoi :** pas de dépendance réseau, pas de coût par requête, contrôle du comportement.

**Conséquence :** `utils/smartInput.ts`, règles déterministes.

## Tests manuels plutôt que suite E2E versionnée

**Décision de la session :** utiliser le navigateur piloté externe pour vérifier les écrans.

**Pourquoi :** rapidité de mise au point sur cette machine.

**Limite :** la suite n'est pas dans l'archive ; à recréer en Playwright.
