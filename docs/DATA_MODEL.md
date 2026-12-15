# Modèle de données Firestore

## Collections principales

```text
users/{uid}
tasks/{taskId}
tasks/{taskId}/executions/{executionId}
tasks/{taskId}/programSessions/{sessionId}
tasks/{taskId}/changeLog/{entryId}       (si activé)
combinations/{combinationId}
combinations/{combinationId}/members/{memberId}
combinations/{combinationId}/relations/{relationId}
combinations/{combinationId}/sessions/{sessionId}
groups/{groupId}
groups/{groupId}/members/{memberId}
groups/{groupId}/invites/{inviteId}      (selon service)
folders/{folderId}
```

## Task

Une Ling est un document `tasks`.

Champs structurants :

```text
ownerId
title
description
trackingType
startDate, startTime, endDate, executionTime
targetValue
status, engagementState
category, folderId
groupId
parentTaskId, programId, programName, programRunNumber
lingRole : mother | sub
legacyProgramId, legacyProgramMotherId, legacyProgramMigratedAt
valueConfig
reporting
requireJustificationOnLate
appearance
sharedWithEmails, sharedWithAccessModes
```

`valueConfig` contient selon le type :

```text
valueUnit, valueDirection, objectiveMode
durationDays
counterInitialValue, counterStep, counterDirection
chronocomptaMinutes, chronocomptaStartHours, chronocomptaTargetMode
pointageMode, pointageTarget, pointageItems
pointageResponseMode, pointageOptions, pointageFollowMode
listType, listItems, listeOrganisation, listeReference, ...
evolutionSteps, evolutionSteppers
```

Le document ne doit jamais contenir `undefined` : `stripUndefinedDeep` est appliqué avant écriture.

## Execution

Sous-collection `tasks/{taskId}/executions`.

```text
id, taskId, ownerId, ownerEmail, ownerDisplayName
date, createdAt
status : done | not_done | pending
value
trackingType
sessionId, eventId
note
proofImageUri
justification, justificationAt, justificationRequired
pointedCount, pointedTotal
pointageResponses
pointageLineComments
pointageItemsSnapshot
pointageOptionsSnapshot
pointageResponseMode
pointageComment
durationSeconds
simpleValue, cumulativeValue, counterValue
chronocomptaHits
evolutionStepIndex, evolutionStepLabel
relapseEvent
```

Les rapports utilisent des snapshots pour ne pas réécrire l'histoire quand un libellé ou une option change.

## Combination

```text
ownerId
name, description
memberIds
primaryTaskId
taskId
relationMode : independence | contribution | performance
sessionMode : none | together | successive
schemaVersion
legacyNonDetaille
legacyWarnings
createdAt, updatedAt
```

### Sous-collections

`members/{taskId}` :

```text
id, combinationId, taskId
role : primary | member
required
order
moment
```

`relations/{id}` :

```text
id, combinationId
sourceTaskId
targetTaskId
type : independence | contribution | performance | calculation | fusion | sequence
formula
eventMode
version
```

`session` :

```text
id, combinationId
startedAt, endedAt
status : active | closed | draft | cancelled
actorId, commandId
```

## Program

Un programme est une `Task` avec :

```text
trackingType = 'program'
lingRole = 'mother'
```

Ses séances sont dans `tasks/{programTaskId}/programSessions` :

```text
id, index, title, objective
date, startTime, endTime, durationMinutes
status : planned | ready | in_progress | late | done | reported | cancelled
actualStartAt, actualEndAt, lateMinutes
sourceTaskId
reportId
```

Les anciennes éditions restent des Tasks avec `parentTaskId` et `programId` pointant vers la Ling mère, `lingRole = 'sub'`.

## Group

```text
ownerId
name, description
mode
calculationMode, displayMode
startDate, endDate, groupTarget
sharedTaskId
combinationId
reportDeadline, toleranceMinutes
rankingEnabled
inviteToken, inviteStatus
schemaVersion
personCategory : actor | beneficiary
migrationWarnings
```

Membre :

```text
userId, email, displayName
role : supervisor | member | observer
status : invited | active | ...
identityStatus : provisional | confirmed
```

## Migration

`services/combinationsV2Service.ts` migre une ancienne combinaison :

```text
membres depuis memberIds
relations indépendantes par défaut
legacyNonDetaille depuis les exécutions de la Ling mère
schemaVersion = 2
```

`services/groupsV2Service.ts` :

```text
schemaVersion = 2
personCategory = actor
identityStatus des membres
conversion d'un sharedTaskId en combinaison V2
```

`services/legacyProgramMigrationService.ts` :

```text
regroupe les Tasks par programId
crée une Ling mère programme
crée une séance par édition
marque les éditions comme sous-Ling
est idempotent
```

## Index et règles

```text
firestore.indexes.json
firebase.rules
```

Les règles n'ont pas été modifiées dans cette dernière session. Relire les règles avant une mise en production multi-utilisateur.

## Points d'attention

- Les identifiants de documents sont des IDs Firestore, pas des UUID stables hors base.
- Les anciennes combinaisons peuvent encore avoir des champs historiques.
- Les invitations de Ling ne sont pas des documents `invites` : c'est un partage direct par email.
- `sharedWithAccessModes` est aligné par index avec `sharedWithEmails`.
