# Backlog et points en instance

## P0 — audit de cohérence

### 1. Audit Firestore REST

Statut : bloqué par `429 RESOURCE_EXHAUSTED`.

À faire dès que le quota revient :

```text
compter les tasks, combinations, groups
vérifier les sous-collections members/relations/sessions
vérifier les programSessions
vérifier les groups sans ressource liée
vérifier les doublons de Ling mère de programme
vérifier les documents de migration partielle
```

L'audit applicatif existe déjà :

```text
Profil → Réforme Ling → Audit complet des données
```

### 2. Vérifier les données de test

```text
Programme test 3 jours (cY8Ekuz99MvrIlMGrt9L) : terminé
Programme migré Marche quotidienne (E9lFghZJ8Xsh6jXdUv32) : 2 séances de 30 min
Combinaison migrée wiI7... : 1 Ling
Combinaison V2 F0y... : 2 Ling, relations, sessions, valeur Non détaillé
Invitation test.invite@ling-app.test sur Marche quotidienne
```

Décider quoi conserver pour la démonstration.

## P1 — check-list / pointage

### 3. Import photo avec OCR

Le PDF prévoit :

```text
Photo ou image
Extraire le texte
Afficher un aperçu corrigible
Signaler le texte incertain
Confirmer avant insertion
```

Actuellement :

```text
saisie ligne par ligne
collage manuel de plusieurs lignes
```

Aucun OCR n'est intégré. Il faut soit un service OCR, soit une bibliothèque locale, avec un aperçu corrigible.

Fichier principal : `components/PointageItemsEditor.tsx`.

### 4. Collage depuis Paramètres

Le collage manuel existe dans l'éditeur mais n'a pas été testé dans l'écran Paramètres réel.

Fichier : `app/Parameters.tsx`, `PointageItemsEditor`.

### 5. Occurrence réelle

Le mode `occurrence` et le calcul de période existent. Tester :

```text
fréquence hebdomadaire
fréquence mensuelle
nouvelle période → réponses neuves
même période → reprise
rapport de variation
```

Fichier : `app/PointageScreen.tsx`.

### 6. Rapport détaillé des coches / décoches

Le rapport affiche les lignes et les statuts. Il manque :

```text
liste des coches de cette exécution
liste séparée des décoches
variation nette explicitement calculée
```

Fichier : `components/reports/StagedExecutionReport.tsx`.

## P1 — fiche Ling

### 7. Durée / Début-Fin

La fiche affiche déjà :

```text
Durée réalisée
Dernière session
Temps suivi
```

Il reste à traiter le détail d'une session active, la reprise et les horaires prévus/réels d'un suivi Début-Fin.

### 8. Liste calculée

La fiche affiche le budget restant. Il reste à gérer :

```text
liste unique / listes multiples
liste ouverte à compléter
dernier rapport
devis / export
```

### 9. Invitation complète

Actuellement `inviteTaskMember` :

```text
ajoute l'email dans sharedWithEmails
ajoute un mode d'accès
affiche immédiatement l'invité
```

Il manque :

```text
envoi d'email
jeton d'invitation
acceptation
refus
révocation
distinction propriétaire / gestionnaire / exécutant / lecteur
```

Fichier : `services/tasksService.ts`.

### 10. Partage de rapport avec périmètre

Non implémenté :

```text
choisir le rapport
choisir la période
choisir les données visibles
vérifier les destinataires
envoyer
```

## P2 — qualité

### 11. Tests automatisés d'écran

La session a utilisé un navigateur piloté externe. Il n'y a pas de suite versionnée.

Recommandation :

```text
Playwright
scénarios : login, exécution, pointage, fiche, programme
données de test isolées
```

### 12. Nettoyage

```text
beaucoup de logs de build à la racine (non inclus dans l'archive)
nombreux fichiers de design historiques
services legacy encore présents
HANDOFF.md ancien à remplacer par les docs de cette archive
```

### 13. Git

L'archive n'est pas un dépôt Git. Créer un dépôt, committer ce snapshot, puis travailler par branches.

## Bugs / risques connus

```text
GroupExecutionScreen utilise la première Ling d'une combinaison
  → une combinaison multi-Ling n'est pas encore une matrice personne × Ling

Invitation sans acceptation
  → un email ajouté est directement considéré comme membre partagé

Firestore REST quota
  → audit exhaustif impossible

Données de démonstration modifiées
  → vérifier avant une présentation

Deux lockfiles
  → package-lock.json et pnpm-lock.yaml ; choisir npm pour rester cohérent
```

## Priorité recommandée

```text
1. audit Firestore et nettoyage des données de test
2. test réel check-list / occurrence
3. OCR photo
4. protocole d'invitation complet
5. partage de rapport
6. tests Playwright
```
