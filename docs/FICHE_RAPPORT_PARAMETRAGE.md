# Lot : navigation, fiche de Ling, rapport d'exécution, paramétrage

## Navigation (décidée avec le client)
- Toucher une Ling (Mes Ling) → **fiche en fenêtre modale**. Toucher **sa valeur** → **exécution directe**.
- Fiche → bouton « Tableau de bord » (`utils/lingActions.ts › dashboardRoute`). L'exécution n'est jamais un tableau de bord.
- Bouton d'action du tableau de bord : verbe propre au type (`actionLabel`).
- Tableaux de bord conservés tels quels : Rechute, Chronocompta, Programme, Todo, Pointage calculé (+ Exécution et Valeur simple, qui gardent leur écran).

## Cinq accès pour toutes les Ling
Tableau de bord · Historique · Calendrier des occurrences · Rapports · Paramétrage.
Écran commun `app/LingDashboardScreen.tsx` (`?taskId=…&page=dashboard|history|calendar|reports|settings`), aperçu sans connexion : `/LingDashboardDemo`.

## Rapport d'exécution harmonisé (`components/ExecutionReportPanel.tsx`, calcul `utils/executionReport.ts`)
1. Valeur ajoutée : dans cette exécution + **depuis le dernier rapport envoyé** (cumul des exécutions enregistrées non envoyées).
2. Impact : valeur globale avant → après, progression, rythme global avant → après, avance/retard et valeur de l'écart.
3. Détail des ajouts.
Enregistrer sans envoyer : `reportStatus` 'awaiting' | 'draft' | 'sent' par exécution.

## Exceptions, exclusions, priorités (`utils/scheduleRules.ts`)
- Données : `Task.scheduleRules` (ordre = priorité) et `Task.scheduleRulesLog` (journal).
- Exclusion prioritaire sur l'exception, sauf exception « réactive ». Exceptions précédentes réapplicables à la fin de la prioritaire.
- Passé inchangé ; jour courant modifiable avant 8 h (**à confirmer** dans les sources originales).
- `getElapsedRhythmTarget` utilise les règles quand elles existent ; sinon calcul linéaire inchangé.
- Limite connue : la cible totale (`targetValue`) n'est pas recalculée par les règles ; seul l'attendu cumulé l'est.
