# 00 — Lire avant de reprendre

## Ce que contient l'archive

Cette archive est un instantané de travail, pas un dépôt Git. Elle contient :

```text
app/                 écrans Expo Router
components/          composants UI et rapports
services/            accès Firestore et logique métier
utils/               types, calculs, thème, migrations
providers/           authentification
constants/, hooks/   support
assets/              images et polices
public/              ressources web
dist/                dernier build web exporté
docs/                guides, spécifications, état des lieux
screenshots/         captures de recette
firebase.rules       règles Firestore
firestore.indexes.json
.env                 configuration Firebase publique
package.json         dépendances
package-lock.json    verrou npm
pnpm-lock.yaml       verrou pnpm historique
```

`node_modules/` n'est pas inclus. `dist/` est inclus pour pouvoir inspecter le dernier état publié, mais il est régénérable.

## Prérequis

```text
Node.js : version compatible Expo SDK 54
npm      : recommandé avec package-lock.json
Expo     : CLI locale via npx expo
```

## Installation

Depuis la racine du projet :

```bash
npm ci
```

Si `npm ci` échoue à cause d'un lock incohérent, utiliser :

```bash
npm install
```

Le projet contient aussi `pnpm-lock.yaml` ; il ne faut pas mélanger les gestionnaires sans raison. Le chemin le plus sûr est `npm ci`.

## Lancer l'application

```bash
npx expo start --web
```

Puis ouvrir l'URL locale affichée par Expo.

## Construire le site statique

La commande utilisée pour les livraisons :

```bash
npx expo export -p web --output-dir dist --max-workers 1
```

Sous Windows, avec le runtime de cette machine, un lancement direct utilisait :

```text
node node_modules/expo/bin/cli export -p web --output-dir dist --max-workers 1
```

## Tests existants

Le seul test automatisé versionné est :

```bash
node scripts/test-reform-v2.mjs
```

Il vérifie :

- génération des séances de programme ;
- progression ;
- validation des relations ;
- unités incompatibles ;
- plan de migration des anciennes éditions.

Les tests d'écran de la session précédente ont été exécutés avec un navigateur piloté, mais **les scripts de pilotage ne sont pas dans le projet** : ils vivaient dans un dossier d'outillage externe. La recette manuelle est décrite dans `TESTING.md`.

## Variables d'environnement

Le fichier `.env` contient la configuration Firebase web publique :

```text
EXPO_PUBLIC_FIREBASE_API_KEY
EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN
EXPO_PUBLIC_FIREBASE_PROJECT_ID
EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET
EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID
EXPO_PUBLIC_FIREBASE_APP_ID
EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID
```

Ces valeurs sont des identifiants client, pas des secrets d'administration. Ne jamais ajouter de jeton Vercel, de clé de service Firebase ou de mot de passe administrateur dans le dépôt.

## Comptes et données

Compte de démonstration :

```text
demo.ling.3mois@ling-app.test
LingDemo2026!
```

La base Firestore de démonstration contient des données modifiées par les tests. Voir `SECURITY.md` et `ETAT_DES_LIEUX.md` avant de faire une démonstration.

## État de livraison

La production répond :

```text
https://ling-v2-original.vercel.app
HTTP 200
```

Dernier déploiement vérifié dans la session :

```text
https://ling-v2-original-rfs6u6qs9-arnaudbanaken-7136.vercel.app
dpl_HzXuUoR5sVRdf5cy8PY3zG1WNskV
state READY
```

Le détail des fonctions livrées, testées ou seulement compilées est dans `ETAT_DES_LIEUX.md`.

## Ce qu'il ne faut pas supposer

- L'archive ne contient pas `node_modules` ni les scripts de test navigateur externes.
- Le quota REST Firestore a bloqué un audit exhaustif.
- Certaines fonctions avancées des PDF ne sont pas terminées (OCR photo, acceptation d'invitation, partage de rapport avec périmètre).
- Les écrans ne sont pas couverts par une suite de tests automatisés versionnée.

## Prochaine action recommandée

```text
1. npm ci
2. node scripts/test-reform-v2.mjs
3. npx expo start --web
4. ouvrir le compte démo
5. lire PENDING.md et exécuter les scénarios TESTING.md
```
