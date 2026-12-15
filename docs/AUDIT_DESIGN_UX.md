# Audit design et UX : 15/12/2026

Méthode : lecture automatisée de tous les écrans et modals (60 écrans, ~50 composants), comptage des couleurs en dur, des anciens composants, des pages jamais appelées, des doublons. Rien n'a été jugé « à l'œil » sur l'application en ligne (Firebase inaccessible ici).

## Constats chiffrés
- 60 écrans dans `app/`. **4 jamais appelés** : `ChronocomptaScreen` (2 299 lignes, 122 couleurs en dur, ancien design), `executionDetails` (2 811 lignes, ancien design), `ExecutionDashboardScreen`, `PreviewCountingScreen`. **Retirés** (dossier `_retired/`, restaurables).
- Le pont `utils/theme.ts` donne déjà la palette Or et Nuit aux anciens composants : il n'y a plus d'écran aux couleurs étrangères, mais **des écrans gardent l'ancienne mise en page** (cartes/boutons génériques `ScreenContainer`, `PrimaryButton`) : PointageScreen, CounterExecutionScreen, CounterSettingsScreen, IntervalExecutionScreen, Parameters, TaskDetailParamScreen, settings, executions, journee, profil, register, ProgressList.
- Couleurs écrites en dur (hors palette) : TaskDetailParamScreen **310**, journee 16, login 16, reportDetail 15, mesling 14, Parameters 13. Elles empêchent un thème cohérent.
- `TaskDetailParamScreen` : 22 008 lignes et 20 modals. C'est la source principale de redondance : il fait à la fois fiche, exécution, graphiques, rapports et paramètres.
- Pages courtes quasi vides à fusionner : QuickLegacyScreen (62), QuickToolsScreen (77), ProgramCreateScreen (63), IntervalExecutionScreen (100), ProgressList (62).

## La fiche de Ling (modal)
Avant : un menu de ~15 boutons dont plusieurs doublons (« Partager la fiche » et « Partage », « Rapports », « Dernier bilan », « Bilan de fin », « Programme et éditions », bannière « Plan V3 », une ligne différente par type). **La fiche maquettée n'existait pas.**
Maintenant (`components/LingFicheBody.tsx`, branché dans « Mes Ling ») : même fenêtre, sans nouvelle page.
- Actions : Exécuter, Rendre compte, Ajuster.
- Six rubriques qui s'ouvrent en place avec « Fiche › » : Progression, Évolution (semaine / mois), Échéances (passées, aujourd'hui, à venir), Reporting (envoyé / à envoyer), Paramètres (récapitulatif + Modifier), Historique.
- Le reste (dupliquer, bilan de fin, dossier, programme, détacher) est replié sous « Plus ». Un seul « Partager ».
- Limites : la cible par échéance est une répartition égale (le plan d'engagement détaillé n'est pas lu) ; l'unité n'existe que pour valeur simple.

## Corrigé dans ce lot
1. 4 pages mortes retirées (-5 100 lignes de code non utilisé).
2. Fiche de Ling selon la maquette, doublons supprimés.
3. Chronomètre, suivi de groupe : refaits selon les maquettes (lot précédent).

## Reste à faire (ordre proposé)
1. **Exécution** (Ling Exécution, TaskDetailParamScreen) : écran dédié, déjà maquetté. Retire le plus de redondance.
2. **Compteur** (CounterExecutionScreen 1 645 lignes) et **Pointage** : mettre dans la mise en page Ling (cartes, anneaux, boutons).
3. **Paramétrage** : un seul assistant (Parameters, LingWizardScreen, EngagementPlanScreen, CounterSettings, CountingListSettings se recouvrent).
4. **Couleurs en dur** : les remplacer par la palette (surtout TaskDetailParamScreen).
5. **Fusion de pages** : QuickLegacy, QuickTools, ProgramCreate, IntervalExecution, ProgressList.
6. **Rapports** : `reportDetail` (1 571 lignes), `reporting`, `LingReportsScreen`, `GroupReport*` : un seul gabarit de rapport.
7. Revue à l'écran de chaque page sur l'application connectée.
