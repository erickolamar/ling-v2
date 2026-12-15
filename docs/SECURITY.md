# Sécurité et données

## Secrets

Ne sont pas inclus :

```text
jeton Vercel
clé de compte de service Firebase
mot de passe administrateur Firebase
```

Le fichier `.env` contient uniquement la configuration web publique Firebase :

```text
API key
auth domain
project id
storage bucket
messaging sender id
app id
measurement id
```

Ces valeurs sont visibles dans une application web Firebase par conception, mais les règles Firestore restent la protection réelle.

## Compte de démonstration

```text
demo.ling.3mois@ling-app.test
LingDemo2026!
```

Ce compte contient des données modifiées par les tests. Ne pas réutiliser ce mot de passe pour un compte réel.

## Règles Firestore

Fichiers :

```text
firebase.rules
firestore.indexes.json
firebase.json
```

Les règles n'ont pas été auditées dans la dernière session. Avant une ouverture publique :

```text
vérifier la séparation owner / lecteur / exécutant
vérifier les sous-collections combinations et groups
vérifier les invitations
vérifier les preuves photo
```

## Données de test

```text
invitation test.invite@ling-app.test
```

À retirer ou à assumer avant une démonstration.

```text
valeur Non détaillé de test : 3
combinaison : COMB V2 test relation
```

Elle est volontairement présente pour vérifier l'affichage.

## Bonnes pratiques pour la reprise

```text
ne pas committer .env avec des secrets autres que Firebase web
ne pas committer VERCEL_TOKEN
créer un projet Firebase de staging
séparer les données de démonstration
sauvegarder la base avant toute nouvelle migration
utiliser l'écran de sauvegarde locale avant migration
```

## Sauvegarde avant migration

`services/migrationBackupService.ts` écrit jusqu'à trois instantanés dans AsyncStorage :

```text
Ling
combinaisons
groupes
membres
```

Le bouton est dans `Réforme Ling` : « Sauvegarder l'état actuel ».

Cette sauvegarde est locale à l'appareil et n'a pas été testée en écriture réelle à cause du quota Firestore.
