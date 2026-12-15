# Audit de reprise — 14 décembre 2026

## Périmètre

Reprise depuis :

```text
Ling_Reprise_Complete_2026-12-13.zip
01_APPLICATION
```

Aucune publication, aucune migration, aucune suppression de données applicative.

La protection Vercel du lien unique est restée active :

```text
https://ling-restructuration-test.vercel.app/login
HTTP 302 → https://vercel.com/sso-api?...
```

## Installation

Le runtime disponible ne contenait pas `npm`. Un premier essai d'installation a échoué par manque d'espace disque, puis les dépendances ont été réinstallées avec `npm 10.9.4` en respectant le lockfile :

```bash
npm ci --ignore-scripts
```

Résultat :

```text
1009 paquets installés
expo 54.0.34, firebase 12.10.0, react 19.1.0
TypeScript après installation : 0 erreur
```

L'application a bundlé et les recettes ont été rejouées avec ces versions verrouillées.

## Tests métier exécutés

```text
node scripts/test-reform-v2.mjs
Legacy program plan: OK
Relation units: OK
Reform V2 pure tests: OK
Focus Programme : 5 vérifications réussies.
Séances à confirmer, horaires personnalisés et clôture idempotente : OK

node scripts/test-pointage-occurrence.mjs
Pointage : 10 vérifications réussies.
Pointage : ancien libellé, ancien résultat et réponses d'origine conservés.
Checklist · 8/20 → 11/20 avec 4 coches et 1 retrait.
```

Un test statique des routes a été ajouté :

```text
node scripts/test-execution-routes.mjs
Execution routes: 14/14 mappings vérifiés
```

Il vérifie les 14 types, y compris :

```text
execution → TaskDetailParamScreen?openExecution=1
program   → ProgramSessionsScreen
combinaison avec combinationId → CombinationDetailScreen
```

## Mes outils — vérification réelle

Sur le serveur Expo local, avec le compte de démonstration :

```text
QuickToolsScreen
→ Valeur simple
→ Exécuter
→ http://127.0.0.1:8081/ValeurSimpleScreen
   ?taskId=xM4qc3OJykH08HvFU9xa&openExecution=1
```

```text
QuickToolsScreen
→ Valeur simple
→ Options
→ http://127.0.0.1:8081/Parameters
   ?taskId=Uq09KHRICdvQbOUiAsOs&toolMode=window
```

L'écran Options affiche bien :

```text
Options de la fenêtre
Réglages de saisie de cette Ling
Paramètres de la fenêtre
```

Aucun formulaire rapide de remplacement n'a été observé.

## Sécurité Firebase — défaut confirmé

Un test temporaire a créé un document `tasks` et un document `groups` privés avec le compte propriétaire, puis a tenté de les lire avec une application Firebase **sans authentification**.

Résultat :

```text
PUBLIC task read: AUTORISÉ
PUBLIC group read: AUTORISÉ
PUBLIC user read: AUTORISÉ
```

Les fixtures ont été supprimées ensuite :

```text
CLEANUP: OK
```

Conclusion : les règles Firebase **déployées** ne sont pas les règles locales du projet. Le défaut de lecture anonyme est confirmé. Les règles effectives restent inconnues sans accès Admin.

## Adhésion groupe — incident transitoire puis réussite

Un test transactionnel isolé a créé :

```text
groupe propriétaire
membre propriétaire
invitation par lien sans email
compte membre temporaire
```

Puis a exécuté la même transaction que `acceptGroupInvite`.

Résultat du premier essai (vers 01 h) :

```text
MEMBER created
TRANSACTION ERROR code=resource-exhausted
message=8 RESOURCE_EXHAUSTED: Quota exceeded.
CLEANUP: done
```

Nouvel essai vers 11 h, avec le même script et la même transaction :

```text
MEMBER created
TRANSACTION result: true
MEMBER doc exists: true
GROUP membersCount: 2
CLEANUP: done
```

Le parcours UI complet a ensuite été rejoué sur le build corrigé :

```text
VALIDÉ 3/3 · Groupe par lien
Parcours réparés 3/3
```

L'échec `resource-exhausted` était donc transitoire. Il faut néanmoins conserver la transaction et prévoir une gestion claire de ce quota.

## Diagnostic de la cause

Tests complémentaires sur Firestore :

```text
setDoc                         OK
transaction create (sans read) OK
batch write                    OK
getDocFromServer               OK

transaction read only          ERROR resource-exhausted
transaction read+update        ERROR resource-exhausted
```

Un test sur une Task existante, pas seulement sur une fixture fraîche, donne le même résultat.

Conclusion du premier essai :

```text
les écritures simples fonctionnent ;
les transactions avec lecture ont échoué avec RESOURCE_EXHAUSTED à ce moment-là ;
l'adhésion groupe effectue trois lectures dans une transaction ;
le blocage n'était pas causé par une règle métier visible côté client.
```

L'essai ultérieur a montré que les transactions avec lecture réussissent quand le quota est disponible. Le diagnostic de quota reste à confirmer côté administrateur.

Il faut un accès administrateur Firebase/Google Cloud pour vérifier :

```text
le quota de lectures transactionnelles
la facturation et les quotas du projet
les règles réellement déployées
les erreurs de règles éventuelles
```

Ne pas remplacer la transaction par des écritures non garanties.

## TypeScript

```text
tsc --noEmit
0 erreur
```

Le snapshot importé avait 59 erreurs. Elles ont été corrigées sans refonte :

```text
styles manquants
alias de palette dayColors
gardes null dans les écrans groupe
callbacks subscribeTaskById
import updateExecution dans ExecutionReportPanel
doublons de champs de formulaire
types des champs de rapport et dates valueInfo
schéma program
dépendances Expo asset / file-system / keep-awake
styles historiques de Mes Ling
```

## Modification applicative de ce lot

`app/GroupInviteScreen.tsx` et les fichiers TypeScript cités ci-dessus :

- message d'erreur spécifique pour `resource-exhausted` / `Quota exceeded` ;
- indique clairement qu'aucun membre n'a été ajouté et que le groupe n'a pas été modifié ;
- aucun contournement de la transaction.

Scripts de diagnostic ajoutés :

```text
scripts/diagnose-backend.mjs
scripts/diagnose-group-join.mjs
scripts/diagnose-transaction.mjs
scripts/diagnose-task-transaction.mjs
scripts/test-execution-routes.mjs
```

Ils créent et nettoient leurs fixtures. Les relire avant exécution.

## Ce qui n'est pas fait

```text
règles Firebase serveur corrigées
règles déployées exportées
accès Admin Firebase
publication d'une nouvelle version
recette iPhone/Safari et Android physiques
```

## État des parcours

Le dernier état de passation reste :

```text
Accès natifs Mes outils : 13/13 + 3/3 variantes (preuves de passation)
Dernier lot local       : 3/3 (Todo, combinaison simple, groupe par lien)
Groupe par lien         : validé à l'acceptation et au retour au groupe
```

La reprise ajoute, sur le build `dist-reprise-final3` (npm ci) :

```text
routes d'exécution : 14/14 mappings statiques vérifiés
rapports natifs 13 types : 13/13
variantes listes / comptage / valeur : 3/3
Todo / combinaison simple / groupe par lien : 3/3
tracking-focus : 11/11 modèles métier
build web : réussi
TypeScript : 0 erreur
```

Ce n'est pas une validation globale du projet.

## Prochaine action nécessaire

```text
1. Fournir un accès Firebase Admin ou un export des règles/quotas.
2. Corriger les règles effectives et les requêtes d'exécution.
3. Refaire le parcours groupe avec visiteur, deux comptes, refus et doublons.
4. Ne publier qu'après autorisation et vérification du bundle distant.
```
