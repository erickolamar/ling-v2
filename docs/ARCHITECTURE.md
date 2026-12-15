# Architecture

## Entrée

```text
app/_layout.tsx          pile Expo Router, splash, routes
app/(tabs)/_layout.tsx   onglets du bas
app/login.tsx            connexion
app/register.tsx         inscription
```

Onglets :

```text
(tabs)/index.tsx      Ma Journée
(tabs)/mesling.tsx    Mes Ling
(tabs)/reporting.tsx  Rapports
(tabs)/profil.tsx     Profil
(tabs)/journee.tsx    alias / écran de journée
```

## Écrans majeurs

```text
LingWizardScreen.tsx           création / modification d'une Ling
TaskDetailParamScreen.tsx      détail, paramètres et fiche d'exécution
ValeurSimpleScreen.tsx          saisie d'une valeur simple
ExecutionDashboardScreen.tsx    dashboard Fait / Non fait
PointageScreen.tsx              check-list / pointage
ChronometerScreen.tsx           durée
ChronocomptaScreenV2.tsx        compteur
RechuteScreen.tsx               rechute
ListCalculatedDetailScreen.tsx  liste calculée
CountingListScreen via PreviewCountingScreen
Evolution via TaskDetailParamScreen
ProgramScreen.tsx               anciennes éditions de programme
ProgramCreateScreen.tsx         création d'un programme
ProgramSessionsScreen.tsx       séances, bilan, clôture
CombinationsScreen.tsx          liste et création
CombinationDetailScreen.tsx     lecture consolidée
CombinationReportsScreen.tsx    matrice de valeurs
CombinationStructureScreen.tsx  structure V2, relations, session
GroupsScreen.tsx                groupes
GroupDetailScreen.tsx           membres, identité, ressource liée
GroupExecutionScreen.tsx        exécution collective
ReformMigrationScreen.tsx       migrations et audit
LingFinalReportScreen.tsx       bilan de fin de Ling
reportDetail.tsx                rapport étagé d'une exécution
```

## Navigation d'exécution

`utils/executionNavigation.ts` centralise les routes :

```text
valeur_simple → /ValeurSimpleScreen
execution      → /TaskDetailParamScreen?openExecution=1
chronocompta   → /ChronocomptaScreenV2
chronometer    → /ChronometerScreen
pointage       → /PointageScreen
rechute        → /RechuteScreen
fallback       → /TaskDetailParamScreen
```

Le changement `execution` a été volontaire : le dashboard n'est plus l'écran d'exécution direct.

## Services

```text
authService.ts                 compte, session
tasksService.ts                tâches, exécutions, partage, duplication
combinationsService.ts         combinaisons historiques + V2
combinationsV2Service.ts       membres, relations, sessions V2
groupsService.ts               groupes, membres, invitations
groupsV2Service.ts             migration et combinaison de groupe
programsService.ts             anciennes éditions
programSessionsService.ts      séances, démarrage, clôture, bilan
legacyProgramMigrationService  transformation des éditions
migrationBackupService.ts      sauvegarde locale avant migration
reformAuditService.ts          audit applicatif
legacyNonDetailleFixture.ts    fixture de test Non détaillé
foldersService.ts              dossiers
taskChangeLogService.ts        journal de changements
taskAssetService.ts            images / preuves
```

## Utils

```text
utils/types.ts                 types, conversions, libellés
utils/taskForm.ts              clone d'une Ling en formulaire
utils/reformV2.ts              types V2, génération de séances, validation
utils/taskProgress.ts          progression
utils/date.ts                  dates, durées
utils/smartInput.ts            intelligence naturelle locale
utils/executionNavigation.ts   routes d'exécution
utils/activePalette.ts         thème
utils/dayTheme.ts              couleurs de la journée
utils/valueInfo.ts             provenance des valeurs
```

## Composants de rapport

```text
components/reports/StagedExecutionReport.tsx
components/reports/PrimaryValueChart.tsx
components/reports/EditionCharts.tsx
components/ExecutionReportPanel.tsx
components/values/InfoValue.tsx
```

## Flux de données

```text
Firebase Auth
   ↓
subscribeTasks / subscribeExecutionsForTask
   ↓
écran
   ↓
services (saveExecution, saveTask, ...)
   ↓
Firestore
```

Les abonnements temps réel sont utilisés pour les tâches, exécutions, combinaisons, groupes, séances et dossiers.

## Modèle de formulaire

`utils/types.ts` définit `TaskFormValues`. Le formulaire est converti en `Task` par `createTaskFromForm`, puis sauvegardé.

Un clone complet pour duplication est fourni par `utils/taskForm.ts` (`taskToForm`). Il exclut le parent et l'historique.

## Internationalisation

L'interface est en français. Les textes sont directement dans les composants ; il n'existe pas de catalogue i18n.
