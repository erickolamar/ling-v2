# Alignement sur la Vision V1 et fenêtres clés par Ling

Date : 15/12/2026. Base : `Ling_V1_Vision_Perimetre_Validation.pdf` (décembre 2026) comparé au code de l'archive et aux maquettes HTML.
Limite : analyse du code par lecture et par recherche de mots-clés, tests unitaires sur la logique. L'application n'a pas été exécutée de bout en bout (Firebase est inaccessible depuis l'environnement de travail). Les classements « présent / partiel / absent » sont à confirmer à l'écran.

## 1. Ce qu'il faut améliorer pour s'aligner sur la Vision V1

| # | Exigence de la Vision | État constaté | Action proposée | Poids checklist |
|---|---|---|---|---|
| 1 | Partager par lien d'invitation, **sans créer de groupe avant** ; choisir le type : suivi partagé / participation simple / supervision | Il fallait un groupe existant lié à la Ling (`Parameters.tsx`) ; invitation par e-mail seulement dans « Mes Lings » | **Fait dans ce lot** : bouton « Créer un lien d'invitation » dans le partage (`services/lingShareService.ts`). Le groupe technique est créé en coulisse, le lien affiche la description de l'objectif. Même mécanisme pour une Todo/action. Supervision : reste nominative par e-mail (règle existante) | 15 % (partage) |
| 2 | Chaque exécution génère au moins un **point** automatique non envoyé, comparé à la dernière valeur communiquée (80 → 125 pages = +45) | Rapport d'exécution présent (`ExecutionReportPanel`), pas de « point » différentiel persistant partout | Créer l'objet « point » (valeur précédente, valeur actuelle, écart, envoyé ou non) et l'appeler depuis chaque exécution. Déjà maquetté pour la Todo (« Faire le point ») | 01, 05 |
| 3 | Occurrences futures à 3 niveaux (regroupé 15, semi-regroupé 5 par semaine, détaillé) | Génération de séances/occurrences existante (programme, pointage), affichage à 3 niveaux non confirmé | Ajouter le sélecteur de niveau d'affichage sur la fiche d'engagement | 02 |
| 4 | Fiche d'engagement qui s'adapte au statut (avant démarrage / en cours / en retard / suspendu / clôturé) | `EngagementPlanScreen` existe (pilote), statuts non tous gérés | Aligner les 5 statuts sur la fiche ; masquer ce qui ne sert pas | 03 |
| 5 | Reporting journalier (avance / au rythme / retard / non réalisé) sans additionner des unités différentes | Partiel selon les types | Une règle commune de consolidation (à arbitrer, voir §5) | 07, 08 |
| 6 | Fenêtres de groupe : tableau de bord collectif, participants, fiche individuelle, supervision, gestion des accès | `LingGroupScreen`, `GroupDetailScreen`, `GroupMemberScreen`, `GroupRankingScreen` existent | **Fait dans ce lot** : tableau de bord collectif générique (jour/semaine/mois/période, bulles ou barres, Libre/Vigilant/Rigoureux) et tableau de bord de programme de groupe | 06 |
| 7 | Combinaisons : relations, paramètres, valeurs incompatibles non additionnées | Écrans de combinaison présents, pas de tableau de bord propre dans `CombinationDetailScreen` | Fenêtre dashboard + rapport de combinaison | 04 |
| 8 | Programmes et sous-Ling autonomes, échéance relative à la séance | Programme et séances présents (`ProgramSessionsScreen`) | Clôture de programme et « Avant la séance » à finir (déjà maquettés) | 09 |
| 9 | Outils réutilisables (fondamentaux / Mes outils / communauté) et forum | Non trouvé dans le code | Hors lot 1, à planifier | 10–12 |
| 10 | Clôture, renouvellement, séries | `LingFinalReportScreen` existe ; renouvellement/série non confirmés | Ajouter « Renouveler » à la clôture | 13–14 |
| 11 | V2 : affecter une réalisation à une occurrence future | Non fait | Reporté en V2 | — |

Points « à arbitrer » de la Vision restés ouverts : droits précis des invitations, règles de consolidation, pondération.

## 2. Mise en place des fenêtres maquettées dans les Lings

Règle appliquée : on remplace ce qui existe seulement quand la maquette couvre le même besoin, sans ajouter d'étape au paramétrage. Les paramètres déjà validés (fréquence, cible, niveau d'exigence, tolérance, rappels) ne changent pas ; les fenêtres lisent ces paramètres au lieu de les redemander.

| Maquette | Remplace / complète | État |
|---|---|---|
| Suivi de groupe générique | `GroupLingDashboard` dans `LingGroupScreen` | **Branché.** Niveau pris dans le paramètre `level` de la route, « vigilant » par défaut |
| Suivi de groupe « Jeûne 3 jours, Jour 2 » (programme) | Nouveau, pour les Lings Programme en groupe | **Composant créé et testé hors ligne**, pas branché aux données réelles (voir §5) |
| Liste comptage + dashboard | `CountingListScreen` / `CountingListSettingsScreen` | Maquette prête, **pas encore portée** |
| Programme | `ProgramCreateScreen` / `ProgramSessionsScreen` | Maquette prête, **pas encore portée** |
| Exécution, Chronomètre | `ExecutionDashboardScreen`, `ChronometerScreen` | Maquettes prêtes, **pas encore portées** |
| Todo (créer, faire le point, workflow, tableau de bord) | Todo / `QuickToolsScreen` | Maquette prête, **pas encore portée** |

## 3. Les 3 fenêtres clés par type de Ling

Les 3 fenêtres : **exécution**, **rapport d'exécution**, **tableau de bord** (le paramétrage est le 4ᵉ pilier, traité par assistant en 6 étapes pour tous les types).
Légende : ✅ fenêtre dédiée structurée · 🟡 présente mais générique ou partielle · ❌ absente.
Critère : écran dédié, présence de tableau de bord / rapport dans son code, usage du panneau générique `ExecutionReportPanel` et du tableau de bord de `TaskDetailParamScreen`.

| Type de Ling | Paramétrage | Exécution | Rapport d'exécution | Tableau de bord | 3 fenêtres complètes ? |
|---|---|---|---|---|---|
| counter | ✅ `CounterSettingsScreen` | ✅ `CounterExecutionScreen` | 🟡 | 🟡 | Non (rapport, dashboard à structurer) |
| counting_list | ✅ `CountingListSettingsScreen` | ✅ `CountingListScreen` | ✅ (118 mentions) | ❌ pas de dashboard | Non (dashboard manquant) |
| program | ✅ `ProgramCreateScreen` | ✅ `ProgramSessionsScreen` | ✅ | 🟡 | Presque (dashboard programme à porter) |
| chronocompta | 🟡 assistant | ✅ `ChronocomptaScreenV2` | ✅ `ChronocomptaReportScreen` | ✅ `ChronoGroupDashboard` (groupe) | Oui côté groupe ; dashboard individuel à confirmer |
| valeur_simple | 🟡 | ✅ `ValeurSimpleScreen` | 🟡 | ✅ (graphiques dans l'écran) | Presque |
| evolution | 🟡 | 🟡 (mesure → `ValeurSimpleScreen`) | 🟡 | 🟡 générique | Non |
| execution | 🟡 | 🟡 `TaskDetailParamScreen` | ✅ `ExecutionReportPanel` | ✅ `ExecutionDashboardScreen` | Presque |
| simple | 🟡 | 🟡 (ou `IntervalExecutionScreen` en mode horaire) | 🟡 | 🟡 générique | Non |
| chronometer | 🟡 | ✅ `ChronometerScreen` | ❌ (2 mentions) | ❌ (0) | **Non** |
| pointage | 🟡 | ✅ `PointageScreen` | ❌ (4 mentions) | ❌ (0) | **Non** |
| list_calculated | 🟡 | 🟡 `ListCalculatedDetailScreen` | ❌ | 🟡 `ListCalculatedDashboard` | **Non** |
| pointage_calculation | 🟡 | 🟡 écran générique | 🟡 | 🟡 | **Non** |
| rechute | 🟡 | ✅ `RechuteScreen` | ❌ | ❌ | **Non** |
| combination | 🟡 | 🟡 `CombinationDetailScreen` | 🟡 `CombinationReportsScreen` | ❌ | **Non** |

### Lings qui n'ont pas encore leurs 3 fenêtres clés bien structurées

À traiter en priorité (au moins une fenêtre absente) :
1. **Chronomètre** : rapport d'exécution et tableau de bord.
2. **Pointage** : rapport d'exécution et tableau de bord.
3. **Rechute** : rapport d'exécution et tableau de bord.
4. **Combinaison** : tableau de bord (et rapport structuré).
5. **Liste calculée** : rapport d'exécution et tableau de bord structuré.
6. **Pointage avec calcul** : les trois fenêtres reposent sur l'écran générique.
7. **Liste comptage** : tableau de bord (maquette prête).

À compléter ensuite (présentes mais génériques) : compteur, évolution, simple, valeur simple, exécution, programme (dashboard).

Réserve : ce classement vient de la lecture du code et de mots-clés. Un écran qui délègue au panneau générique peut déjà être correct à l'usage ; il faut le confirmer en l'ouvrant.

## 4. Paramétrage : accès aux réglages spécifiques et de suivi, sans alourdir

- Constat : seuls counter, counting_list et program ont un écran de réglages propre ; les autres passent par `Parameters` / `LingWizardScreen`.
- Règle retenue : le paramétrage reste en 3 niveaux (simple, intermédiaire, avancé), rien n'est imposé. Les réglages de suivi (niveau Libre / Vigilant / Rigoureux, tolérance, calcul progressif ou à échéance) restent dans la fiche d'engagement et ne s'ajoutent pas à l'assistant.
- Proposition pour accéder aux réglages spécifiques sans alourdir : un seul point d'entrée « Réglages de cette Ling » depuis le tableau de bord et l'exécution, qui ouvre l'écran dédié s'il existe, sinon l'assistant sur la bonne étape. À faire au lot 1.
- Non fait ici : l'éditeur multi-règles de fréquence (plusieurs règles sans chevauchement) reste à reprendre.

## 5. Points à arbitrer

1. **Tableau de bord de programme en groupe** : les séances d'un programme appartiennent à un seul propriétaire dans le modèle de données actuel. Pour afficher les séances de chaque participant, il faut décider si chaque membre a sa propre copie de séances ou si les séances sont communes avec une saisie par membre. Tant que ce n'est pas tranché, ce tableau de bord n'est branché que sur la page de test.
2. **Chronocompta en groupe** : garder `ChronoGroupDashboard` (actuel) ou le remplacer par le suivi générique.
3. **Source du niveau Libre / Vigilant / Rigoureux** : aujourd'hui lu dans le plan d'engagement (`disciplineLevel`, défaut Vigilant) ; l'écran de groupe prend un paramètre de route, le lien avec le plan réel reste à faire.
4. **Droits des invitations** : « suivre » = observateur, « participer » = membre, « superviser » = nominatif par e-mail. À confirmer.
5. **Règles Firestore** : les règles déployées diffèrent de celles du dépôt (lecture anonyme de `tasks`, `groups`, `users`). Un administrateur doit les corriger avant toute ouverture publique. Les liens d'invitation n'exigent pas de nouvelle règle.

## 6. Ce que contient ce lot

- `utils/groupFollow.ts`, `utils/groupProgramFollow.ts`, `utils/groupFollowAdapter.ts` : calculs (testés).
- `components/GroupFollowDashboard.tsx`, `components/GroupProgramDashboard.tsx`.
- `app/LingGroupScreen.tsx` : utilise le suivi de groupe générique.
- `services/lingShareService.ts` et bouton dans `app/(tabs)/mesling.tsx` : lien d'invitation direct.
- `app/GroupFollowDemo.tsx` (route `/GroupFollowDemo`, sans connexion, données simulées) ; `data/demo/demo-3-mois.json` généré par `scripts/seed/generate-demo-3-mois.mjs` : 8 participants, 3 mois de saisies, 13 séances de programme, 3 Lings individuelles décrites.
- Tests : `node scripts/test-group-follow.mjs`, `test-group-program-follow.mjs`, `test-demo-3-mois.mjs`.
- Le jeu de 3 mois n'est pas importé dans Firebase : il alimente la page de test. Un import réel demanderait des identifiants fournis par vous au moment de l'exécution.
