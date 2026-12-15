# Déroulement du projet

## Phase 0 — socle

Application Expo/React Native/Web nommée Ling, avec :

```text
authentification Firebase
Ling de plusieurs types
Ma Journée
Mes Ling
rapports
groupes
```

Le thème Or & Nuit et le shell web 560 px sont posés.

## Phase 1 — intelligence naturelle

Le parseur local `utils/smartInput.ts` est construit pour comprendre des phrases sans mot-clé obligatoire :

```text
« 3 km par jour »
« budget chantier de 500 000 FCFA »
« jeûne 12 jours »
« marche et lecture »
```

Il propose un type, un titre, une valeur, une unité, des dates, puis ouvre une revue ou une exécution. Les corrections importantes ont porté sur :

```text
ne pas exécuter une création implicite
distinguer valeur / objectif / budget
ne pas garder la phrase brute comme titre
demander uniquement l'information manquante
```

## Phase 2 — rapports

Le rapport d'exécution devient progressif :

```text
4 étapes
3 points clés
graphique de la valeur principale
contenu adapté au type
justification du retard
rapport de fin de Ling
```

Les rapports passés conservent leurs snapshots (libellés, options, valeurs).

## Phase 3 — dossiers et lisibilité

```text
dossiers
cartes de dossier
lignes Mes Ling plus lisibles
modale riche
programme répétable
rapport de fin
analyse comparative
```

## Phase 4 — réforme Ling

Décisions validées :

```text
Ling mère visible avec badge discret
sous-Ling = Ling complète
sous-Ling détachable et duplicable
Programme = vrai type de Ling mère + séances
Combinaison = relations + session
Groupe = combinaison + personne
```

Schémas V2 ajoutés :

```text
combinations/{id}/members
combinations/{id}/relations
combinations/{id}/sessions
tasks/{id}/programSessions
groups v2 : schemaVersion, personCategory, identityStatus
```

La migration est séparée en étapes :

```text
combinaisons
groupes
éditions de programme
```

Elle est idempotente pour les programmes : un programme mère déjà créé est repris, les séances existantes ne sont pas dupliquées.

## Phase 5 — migrations réelles

Sur le compte de démonstration :

```text
1 ancienne combinaison migrée
5 groupes migrés
1 programme créé depuis les anciennes éditions
deuxième passage : 0 programme créé
```

Un bug de portée `legacyExecutions` a été trouvé au test du détachement et corrigé.

La matrice de combinaison a été ajoutée :

```text
une colonne par valeur
totaux verticaux
aucun total horizontal si unités incompatibles
colonne Non détaillé
```

## Phase 6 — finalisation des groupes

```text
les 3 groupes visibles ont été liés à une combinaison
un groupe a été exécuté et a créé une session de combinaison
les identités ont été confirmées
```

## Phase 7 — alignement sur les trois PDF

### Exécution

`executionNavigation` route désormais une Ling `execution` vers la fiche `Sauvegarder l'exécution` au lieu du dashboard.

### Check-list / Pointage

```text
liste à suivre
options personnalisées
comptage des options
commentaire par ligne
ajout d'élément
collage manuel
occurrence
rapport des lignes
```

### Fiche Ling

```text
onglets Infos / Accès
libellés adaptés au type
liens spécifiques par type
dernière session
budget restant
sous-Ling et relations
invitation d'un membre
```

## Incidents et corrections notables

```text
Firebase « undefined » → stripUndefinedDeep
Vercel /assets/node_modules non servi → vendor_assets + rewrite
splash persistant après login → appReady global
cible de graphique écrasée → chartTarget par période
modal « Modal is not defined » → import corrigé
« user is not defined » → useAuth user ajouté
« mainLabel is not defined » → déplacé dans QuickLingModal
« followMode already declared » → portée corrigée
« pointageVariation is not defined » → défini au bon niveau
```

## Outils de session

Les tests d'écran ont été pilotés avec un Chrome headless et puppeteer-core installé dans un dossier d'outillage externe. Ces scripts ne font pas partie du projet livré. Les captures sont dans `screenshots/`.

## Dernière livraison

Le déploiement Vercel a rencontré un `429` sur l'upload global. La solution a consisté à déployer les références de fichiers puis à n'envoyer que les fichiers manquants. Le dernier déploiement est `READY` et l'alias répond 200.
