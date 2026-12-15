# Recette et tests

## 1. Test automatisé versionné

```bash
node scripts/test-reform-v2.mjs
```

Attendu :

```text
Legacy program plan: OK
Relation units: OK
Reform V2 pure tests: OK
```

Le script transcompile `utils/reformV2.ts` avec TypeScript puis teste :

```text
12 jours → 12 séances
7 semaines → 7 séances
5 mois → 5 séances
dates manuelles dédupliquées
progression 3/12 → 25 %
cycle de relations
fusion sans événement
unités incompatibles
plan de migration des éditions
```

## 2. Build

```bash
npx expo export -p web --output-dir dist --max-workers 1
```

Vérifier que la commande sort avec le code 0 et que `dist/index.html` existe.

## 3. Connexion

```text
URL : http://localhost:8081 (ou URL Expo)
Email : demo.ling.3mois@ling-app.test
Mot de passe : LingDemo2026!
```

## 4. Recette manuelle

### A. Exécution

```text
1. Mes Ling
2. ouvrir une Ling de type Valeur exécution
3. appuyer sur Exécuter
4. vérifier l'ouverture de « Sauvegarder l'exécution »
5. vérifier : résumé, date, note, photo preuve, Non fait / Fait
6. choisir Fait
```

Critère : aucune ouverture de dashboard à la place de la fiche.

### B. Check-list

```text
1. ouvrir une Ling pointage
2. vérifier « Liste à suivre »
3. ajouter un élément
4. cocher Fait
5. ajouter un commentaire de ligne
6. enregistrer
7. ouvrir le rapport
8. vérifier les lignes, commentaires, statuts
```

Si la liste est vide, vérifier :

```text
Liste à suivre vide
Ajoutez un premier élément…
```

### C. Fiche Ling

```text
1. Mes Ling → ouvrir une Ling
2. vérifier les 3 blocs
3. vérifier « Prochaine échéance » (ou « Prochaine séance »)
4. onglet Infos
5. onglet Accès
6. vérifier Mon accès, Membres, Invitations, Partage
```

### D. Invitation

```text
1. Fiche → Accès
2. Invitations → Inviter
3. saisir une adresse
4. vérifier « Invitation enregistrée »
5. vérifier que l'adresse apparaît dans Membres
```

Ne pas utiliser une adresse réelle sans accord : préférer un email de test.

### E. Programme

```text
1. Mes Ling → programme migré « Marche quotidienne »
2. ouvrir les séances
3. vérifier 2 séances et leurs durées
4. ouvrir une séance
5. terminer
6. vérifier la progression
```

### F. Combinaison

```text
1. ouvrir COMB V2 test relation
2. fiche → Sous-Ling et relations
3. vérifier Structure V2
4. vérifier les relations
5. démarrer une session
6. saisir 2 valeurs
7. terminer et enregistrer
8. vérifier la valeur cumulée
```

### G. Non détaillé

La combinaison `COMB V2 test relation` possède une valeur historique de test. Vérifier dans :

```text
CombinationDetailScreen
CombinationReportsScreen
```

La carte et la colonne `Non détaillé` doivent afficher la valeur sans la répartir entre les sous-Ling.

## 5. Scénarios qui ont réellement été exécutés

```text
programme 3 séances → 3/3 Terminé
session commune 5 + 10 = 15
rapport pointage avec ligne et commentaire
duplication d'une Ling
détachement d'une sous-Ling
migration d'une combinaison
transformation des éditions
migration des groupes
liaison groupe → combinaison
invitation d'un membre
```

Voir `screenshots/` pour les captures.

## 6. Ce qui n'a pas été testé

```text
OCR depuis une photo
collage depuis Paramètres
occurrence hebdomadaire / mensuelle sur plusieurs périodes
acceptation d'une invitation par le destinataire
partage de rapport avec périmètre
combinaison de groupe multi-Ling (la saisie utilise la première Ling)
```

## 7. Limitation Firestore

L'API REST a renvoyé `429 RESOURCE_EXHAUSTED` pendant la session. Les tests d'écriture et les écrans ont fonctionné via le SDK. Pour un audit document par document, utiliser l'émulateur ou attendre le retour du quota.

## 8. Vérification de l'état des lieux

Écran :

```text
Profil → Réforme Ling → Audit complet des données
```

Il affiche les compteurs de Ling, programmes, combinaisons, groupes, relations et sessions.
