# État des lieux — Ling au 12 décembre 2026

## 1. Identité du produit

Ling est une application Expo/React Native/Web de suivi d'engagements personnels, de groupes, de programmes et de rapports.

```text
Framework       Expo SDK 54 / React Native 0.81
Router          expo-router
Langage         TypeScript
Base            Firebase Auth + Firestore
Cible           web statique, Android/iOS via Expo
Thème           Or & Nuit (or #F1C777, fonds bleu nuit)
Largeur shell   560 px sur desktop web
```

## 2. Production

```text
Alias : https://ling-v2-original.vercel.app
Dernier déploiement :
https://ling-v2-original-rfs6u6qs9-arnaudbanaken-7136.vercel.app
dpl_HzXuUoR5sVRdf5cy8PY3zG1WNskV
state : READY
accueil : HTTP 200
```

Le build de production est un export statique Expo dans `dist/`.

## 3. Fonctionnalités livrées

### Socle Ling

```text
14 types de suivi
création guidée
dates, objectifs, unités, fréquences
catégories, dossiers, archivage, suspension
fiche rapide Ling
rapports d'exécution
bilans étagés
```

Types :

```text
simple, execution, valeur_simple, counter, chronometer,
chronocompta, pointage, list_calculated, counting_list,
pointage_calculation, evolution, rechute, combination, program
```

### Ma Journée / Mes Ling

```text
tableau de bord quotidien
progression, rythme, échéances
filtres
recherche
dossiers
fiche rapide
duplication
détachement
```

### Intelligence naturelle

Le parseur local `utils/smartInput.ts` gère notamment :

```text
intention de création sans le mot « créer »
type proposé
titre
objectif / valeur
unité
durée
dates
groupes / combinaisons
brouillon à confirmer
```

Aucun service d'IA externe n'est utilisé.

### Rapports

```text
StagedExecutionReport en 4 étapes
3 points clés
graphique de valeur principale
rapport par type
justification si retard
historique
rapport de fin de Ling
rapport consolidé de combinaison
matrice par valeur, sans total horizontal si unités incompatibles
Non détaillé
```

### Réforme Ling

```text
Ling mère / sous-Ling
badge MÈRE discret
duplication d'une Ling complète
détachement d'une sous-Ling
Programme comme type de Ling mère
séances de programme
bilan et clôture de programme
Combinaison V2
relations : indépendance, contribution, performance, calcul, fusion, déroulement
session commune
Groupes V2 : catégorie personne, identité, ressource liée
migration des anciennes éditions
migration des anciennes combinaisons
migration des groupes
rubrique Non détaillé
```

### Exécution

Depuis la dernière session, `executionNavigation` envoie une Ling `execution` vers :

```text
TaskDetailParamScreen?tab=graphs&openExecution=1
```

et non plus vers `ExecutionDashboardScreen`.

La fiche « Sauvegarder l'exécution » contient :

```text
résumé de saisie
note uniquement
date
note libre
photo preuve
Non fait / Fait
```

### Check-list / Pointage

```text
liste à suivre
ajout ligne par ligne
collage de plusieurs lignes (saisie manuelle)
mode liste unique / occurrence
période quotidienne, hebdomadaire, mensuelle, annuelle
coche simple
options personnalisées
comptage des options marquées « compte comme réalisé »
commentaire par ligne
ajout d'élément pendant le pointage
variation
rapport avec lignes pointées
état liste vide
```

### Fiche Ling

```text
3 blocs : progression / rythme / prochaine échéance
onglets Infos / Accès
libellés adaptés au type
liens spécifiques : liste, séances, occurrences, budget, temps
partage de fiche
membres partagés
invitation d'une adresse email
```

## 4. Fonctionnalités testées réellement

Les tests suivants ont été exécutés dans le navigateur de la session, sur le compte de démonstration :

```text
route Exécuter → Sauvegarder l'exécution       OK
programme 3 séances → 3/3 → Terminé            OK
séance commencée / terminée                     OK
création combinaison V2                         OK
2 membres + 2 relations Contribution            OK
session commune 5 + 10 = 15                     OK
mise à jour de la même occurrence               OK
rapport pointage avec lignes / commentaires     OK
duplication Marche quotidienne                  OK
détachement d'une sous-Ling                     OK
migration ancienne combinaison                  OK
transformation éditions de programme            OK
deuxième transformation → 0 doublon             OK
migration des groupes                           OK
liaison d'un groupe à une combinaison           OK
exécution de groupe liée à une combinaison      OK
invitation d'un membre                          OK
affichage du membre invité                      OK
```

## 5. Fonctionnalités compilées mais non validées en réel

```text
collage de liste depuis l'écran Paramètres
options personnalisées au-delà de trois
occurrence hebdomadaire / mensuelle réelle
liste vide réelle
contenu détaillé Durée / Début-Fin / Liste calculée
acceptation d'invitation et envoi d'email
partage de rapport avec périmètre
```

## 6. Limites structurelles connues

### Firestore REST

Le quota REST de lecture a répondu toute la session :

```text
429 RESOURCE_EXHAUSTED
```

Les opérations d'écriture et les lectures via le SDK de l'application ont continué à fonctionner. L'audit exhaustif document par document n'a donc pas été possible via REST.

Un audit applicatif a été ajouté :

```text
Profil → Réforme Ling → Audit complet des données
```

Résultat au dernier passage :

```text
Ling : 31
Programmes : 2
Combinaisons : 4
Groupes : 3
Programmes : 5 séances · 0 durée à compléter
Combinaisons : 0 sans membre · 2 relations · 4 sessions
Groupes : 3/3 liés · 0 identité provisoire
```

### Groupes et combinaisons

Un groupe peut être lié à une combinaison. L'écran d'exécution de groupe utilise la **première Ling membre** de la combinaison pour la saisie (`GroupExecutionScreen`, `linkedTaskId`). Pour une combinaison à plusieurs Ling, ce n'est pas encore une exécution matrice personne × Ling.

### Invitations

`inviteTaskMember` ajoute l'email à `sharedWithEmails` et un mode d'accès. Il n'envoie pas d'email et ne gère pas l'acceptation. L'interface affiche immédiatement l'invité localement.

### Non détaillé

Le modèle et l'affichage existent :

```text
carte Non détaillé
colonne Non détaillé dans la matrice
```

Un cas de test a été créé avec une valeur historique de 3 sur `COMB V2 test relation`. Le service de fixture `services/legacyNonDetailleFixture.ts` n'est plus exposé dans l'interface.

### Import photo / OCR

Non implémenté. Le collage de texte manuel existe dans l'éditeur de liste, pas l'extraction OCR depuis une photo.

### Séances migrées

Les deux séances de `Marche quotidienne` ont été complétées manuellement à 30 minutes. Le programme migré a été vérifié.

## 7. Données de test à connaître

```text
Programme manuel : Programme test 3 jours
Task ID : cY8Ekuz99MvrIlMGrt9L
État : 3/3 séances terminées

Programme migré : Marche quotidienne
Task ID : E9lFghZJ8Xsh6jXdUv32
2 séances à 30 min

Combinaison migrée : COMB — marcher 3 km + lire 12 pages
Combination ID : wiI7bwGKaSctMxGBWW3k
1 Ling après détachement

Combinaison V2 test : COMB V2 test relation
Combination ID : F0yqNejmmRbyPe3IZJG4
2 Ling, 2 relations, sessions, valeur Non détaillé 3

Ling dupliquée : Marche quotidienne — copie
Task ID : xM4qc3OJykH08HvFU9xa

Groupe Discipline commune : cFSVEoE07CxoVFQVSSX0
Groupe Lecture biblique : X4dbM4KPZeLkUJxyfUhj
Groupe Prière collective : qnBlq6jmqTqPoApxXn04

Pointage Contrôle véhicules : cdZSud16ivh70GWv6EWq
Pointage Fin inventaire : Xb616aEjVMR0s3ncW9mR
Invitation test : test.invite@ling-app.test
```

Ces identifiants sont indicatifs : Firestore reste la source de vérité.

## 8. Décisions de conception

```text
Une Ling mère reste une Ling visible.
Une sous-Ling est une Ling complète.
Programme = Ling mère + séances.
Combinaison = relations + session.
Groupe = combinaison + personne.
Aucun total horizontal entre unités incompatibles.
Les rapports passés conservent leurs valeurs validées.
On ne réécrit pas les rapports historiques lors d'un changement de libellé.
Le thème Or & Nuit est conservé.
Aucun service d'IA externe n'est utilisé.
```

## 9. Conclusion

Le produit est fonctionnel sur les parcours principaux et déployé. Les fonctions avancées listées en section 5 restent des travaux de finition, pas des fondations manquantes.

Voir `PENDING.md` pour le backlog priorisé.
