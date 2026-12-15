# Protocole d’intelligence naturelle Ling

Version de réflexion — 11 décembre 2026

## 1. Vision

L’utilisateur ne doit pas apprendre une syntaxe.

Il parle naturellement :

```text
marcher 5 minutes tous les jours
un groupe de 3 personnes pour la lecture de la bible
1 heure de sport jusqu’au 2 janvier
j’ai lu 12 pages hier
```

Ling doit :

```text
comprendre l’intention
déduire le type de Ling
extraire le titre, l’objectif, l’unité, la fréquence, la durée, les dates
proposer une Ling complète
ne demander que ce qui manque
expliquer pourquoi une information est demandée
proposer des choix en cas d’ambiguïté
laisser tout modifier
```

L’application doit comprendre la personne.
La personne ne doit pas apprendre à parler à l’application.

---

## 2. Principes

### 2.1 Une seule zone de parole

L’utilisateur écrit ou dicte.

Aucun champ obligatoire au départ.

### 2.2 Le moins de questions possible

Ling ne demande que :

```text
ce qui n’a pas été dit
ou ce qui est réellement ambigu
```

Tout le reste est déduit et proposé.

### 2.3 Une question à la fois

Le guide ne montre jamais cinq champs à remplir.

Il affiche :

```text
une question
une raison
deux ou trois choix
une réponse proposée
un bouton Modifier
```

### 2.4 L’utilisateur peut toujours changer

Même une proposition « claire » reste modifiable :

```text
type
titre
objectif
unité
fréquence
dates
```

### 2.5 Aucune invention

Si une information n’est pas dite :

```text
ne pas inventer la fréquence
ne pas inventer la durée
ne pas inventer les membres
ne pas inventer un objectif
```

Ling propose une valeur par défaut, mais la signale comme proposition.

---

## 3. Pipeline d’intelligence

```text
1. Normalisation
2. Segmentation de la phrase
3. Détection de l’intention
4. Extraction des entités
5. Classification du type de Ling
6. Remplissage des paramètres
7. Détection des manques
8. Détection des ambiguïtés
9. Guide de complétion
10. Aperçu modifiable
11. Création ou exécution
12. Apprentissage local
```

---

## 4. Détection de l’intention

Intentions :

```text
create
execute
report
consult
modify
organize
collaborate
```

### 4.1 Création

Marqueurs :

```text
verbe d’action à l’infinitif
fréquence
durée
projection dans le futur
« je veux », « j’aimerais »
« chaque », « tous les »
« pendant », « jusqu’au »
```

Exemples :

```text
marcher 5 minutes tous les jours
lire 10 pages par jour
1 heure de sport jusqu’au 2 janvier
je veux arrêter les réseaux sociaux
```

### 4.2 Exécution

Marqueurs :

```text
passé composé
hier, ce matin, avant-hier
j’ai fait, j’ai lu, j’ai marché
quantité déjà réalisée
nom d’une Ling existante
```

Exemples :

```text
j’ai lu 12 pages hier
marcher 3 km
3 km aujourd’hui
prière faite ce matin
```

### 4.3 Rapport

```text
ressenti
difficulté
commentaire
bilan
fatigue
```

### 4.4 Consultation / modification

```text
où j’en suis
combien
progression
change mon objectif
modifie la Ling
```

### 4.5 Groupe / collaboration

```text
groupe
membres
équipe
collectif
superviser
partager
```

---

## 5. Classification du type de Ling

Chaque type a :

```text
des verbes
des unités
des marqueurs
un objectif typique
des paramètres spécifiques
```

### Table de déduction

| Phrase | Type proposé | Pourquoi |
|---|---|---|
| marcher 5 minutes tous les jours | valeur_simple ou chronometer | durée numérique ou chronométrage |
| lire 10 pages par jour | valeur_simple | quantité numérique |
| faire 30 pompes par jour | counter | répétitions cumulées |
| prier 15 minutes chaque matin | chronometer | durée |
| appeler 5 personnes | pointage | liste de points |
| suivre mes dépenses | list_calculated | lignes et montants |
| arrêter les réseaux sociaux | rechute | suivi d’arrêt |
| un groupe de 3 personnes pour la lecture | groupe | collaboration |
| je veux une routine matinale | combinaison ou valeur simple | plusieurs actions |
| 1 heure de sport jusqu’au 2 janvier | chronometer | durée + date de fin |

### Règle

Si deux types sont plausibles :

```text
proposer les deux
expliquer la différence
laisser choisir
```

Exemple :

```text
Je peux suivre cela de deux façons :

1. Valeur simple
   Je saisis 5 minutes après chaque marche.

2. Chronomètre
   Je lance un chronomètre et Ling mesure la durée réelle.

Laquelle correspond à votre pratique ?
```

---

## 6. Extraction des paramètres

### Communs

```text
titre
type
objectif
unité
fréquence
date de début
date de fin
durée
catégorie
```

### Spécifiques

```text
counter : pas, sens, valeur initiale
chronometer : minutes, cumul
chronocompta : paliers, comptage
pointage : liste de points, mode de réponse
list_calculated : organisation, référence, devise, lignes
pointage_calculation : critères, poids
evolution : étapes
rechute : objectif de jours
counting_list : colonnes, personnes
programme : séances, activités
todo_list : tâches, responsables
```

### Chaque paramètre extrait doit porter

```text
valeur
confiance
source : mot exact de la phrase
modifiable : oui
```

---

## 7. Détection des manques

Un manque est une information :

```text
nécessaire au fonctionnement
non dite
non déductible
```

### Exemple : « marcher 5 minutes tous les jours »

Compris :

```text
titre : Marcher 5 minutes
valeur : 5
unité : minutes
fréquence : chaque jour
```

Manque :

```text
date de début
date de fin ou durée totale
```

Question :

```text
Pendant combien de temps voulez-vous suivre cette Ling ?

Sans durée de fin, je ne peux pas calculer votre rythme ni votre progression.

Choix :
30 jours
90 jours
Jusqu’à une date
Sans fin
```

### Exemple : « 1 heure de sport jusqu’au 2 janvier »

Compris :

```text
durée : 60 minutes
date de fin : 2 janvier
```

Manque :

```text
fréquence
date de début
```

Question :

```text
À quelle fréquence faites-vous ce sport ?

Choix :
Chaque jour
3 fois par semaine
Une fois par semaine
Je ne sais pas encore
```

---

## 8. Ambiguïté

Une ambiguïté existe quand plusieurs interprétations sont proches.

Ling doit :

```text
montrer les interprétations
expliquer la différence
ne pas choisir silencieusement
```

### Exemple : « lire 10 pages »

Ambiguïté :

```text
Valeur simple : 10 pages à saisir
Pointage : cocher des chapitres ou des pages
```

Choix :

```text
1. Valeur simple — je saisis le nombre de pages
2. Pointage — je coche les pages ou les chapitres
3. Je ne sais pas — Ling propose la valeur simple
```

### Exemple : « Fer 12 500 »

```text
12 × 500 = 6 000
ou
montant direct = 12 500
```

---

## 9. Guide de complétion

Le guide doit être une conversation, pas un formulaire.

Structure d’une étape :

```text
Ce que j’ai compris
La question
Pourquoi cette question
Les choix
La proposition
Modifier
```

### Exemple complet

```text
J’ai compris :
Marcher 5 minutes, chaque jour.

Il me manque la durée totale.

Pourquoi ?
Sans durée de fin, je ne peux pas calculer votre rythme.

Proposition :
30 jours

Choix :
30 jours · 90 jours · Jusqu’à une date · Sans fin

Modifier
```

---

## 10. Aperçu avant création

Avant de créer :

```text
Titre
Type
Objectif
Unité
Fréquence
Début
Fin
Rappels
```

Chaque ligne est modifiable.

Actions :

```text
Créer la Ling
Modifier une information
Recommencer la phrase
```

---

## 11. Saisie d’exécution

L’utilisateur peut écrire :

```text
au début
ou à la fin
```

le nom ou un début de nom de Ling.

### Exemple

```text
lire 12 pages
```

Ling reconnaît la Ling :

```text
Valeur simple — lire 12 pages
```

Proposition :

```text
Exécuter cette Ling ?
Valeur : 12 pages
Date : aujourd’hui
```

Actions :

```text
Exécuter
Continuer la saisie
Choisir une autre Ling
```

Si l’utilisateur clique Exécuter :

```text
exécution directe
rapport généré
retour au flux habituel
```

S’il continue :

```text
ajout de commentaire
photo
date
validation
```

### Différence création / exécution

| Phrase | Intention |
|---|---|
| marcher 5 minutes tous les jours | créer |
| marcher 3 km | exécuter si Ling existante |
| j’ai marché 3 km | exécuter |
| 3 km hier | exécuter |
| lire 10 pages par jour | créer |
| j’ai lu 10 pages | exécuter |

---

## 12. Protocole technique

### Sortie du parseur

```json
{
  "raw": "marcher 5 minutes tous les jours",
  "intent": "create",
  "confidence": 0.91,
  "draft": {
    "title": "Marcher 5 minutes",
    "type": "valeur_simple",
    "targetValue": 5,
    "unit": "minutes",
    "frequency": "Chaque jour"
  },
  "slots": {
    "title": { "value": "Marcher 5 minutes", "confidence": 0.88, "source": "phrase" },
    "targetValue": { "value": 5, "confidence": 0.98, "source": "5" },
    "unit": { "value": "minutes", "confidence": 0.98, "source": "minutes" },
    "frequency": { "value": "Chaque jour", "confidence": 0.95, "source": "tous les jours" },
    "startDate": { "value": null, "confidence": 0, "source": "missing" },
    "endDate": { "value": null, "confidence": 0, "source": "missing" }
  },
  "missing": [
    {
      "slot": "durationDays",
      "question": "Pendant combien de temps ?",
      "why": "Sans durée de fin, le rythme ne peut pas être calculé.",
      "options": [30, 90, "date", "sans fin"],
      "default": 30
    }
  ],
  "ambiguities": [],
  "needsConfirmation": true
}
```

### Règles de confiance

```text
>= 0.80 : proposition directe, modifiable
0.50–0.79 : proposer avec explication
< 0.50 : demander
```

### Architecture recommandée

```text
utils/intelligence/
  lexicons.ts
  normalize.ts
  intent.ts
  entityExtraction.ts
  lingTypeClassifier.ts
  slotSchemas.ts
  missingSlots.ts
  ambiguity.ts
  guideBuilder.ts
  executionMatcher.ts
  parse.ts
```

Chaque module est testable indépendamment.

---

## 13. Inspiration F4

F4 sait interpréter :

```text
1 heure sport jusqu’au 2 jan
```

Ling doit reprendre :

```text
durée : 60 minutes
date de fin : 2 janvier
type : chronometer
```

Puis proposer :

```text
fréquence manquante
date de début
```

Et demander uniquement ces deux informations.

---

## 14. Apprentissage

Ling peut apprendre localement :

```text
les formulations de l’utilisateur
les types choisis
les unités préférées
les fréquences habituelles
les Ling les plus utilisées
```

Sans envoyer les phrases à un service externe.

---

## 15. Tests de recette

```text
marcher 5 minutes tous les jours
→ création, valeur simple, 5 minutes, chaque jour, durée à demander

1 heure de sport jusqu’au 2 janvier
→ création, chronomètre, 60 minutes, fin 2 janvier, fréquence à demander

un groupe de 3 personnes pour la lecture de la bible
→ groupe, titre Lecture de la bible, 3 membres, objectif et fréquence à demander

lire 10 pages par jour
→ création, valeur simple, 10 pages, chaque jour

j’ai lu 12 pages hier
→ exécution de la Ling correspondante

marcher 3 km
→ exécution si la Ling existe, sinon proposition de création

arrêter les réseaux sociaux
→ rechute, objectif à demander

suivre mes dépenses
→ liste calculée, organisation et référence à demander
```

---

## 16. Plan de mise en œuvre — mardi

```text
1. Lexiques et normalisation
2. Détection d’intention
3. Classification des types
4. Extraction des paramètres
5. Guide des manques
6. Aperçu modifiable
7. Matching d’exécution
8. Tests de recette
```

Le protocole doit rester :

```text
local
explicable
modifiable
extensible
```

Chaque nouvelle règle ajoutée doit être accompagnée d’un exemple de phrase et d’un test.
