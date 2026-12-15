# ling

Application mobile Expo + React Native + TypeScript pour planifier, executer et reporter des objectifs personnels ou d'equipe.

## Stack

- Expo SDK 54
- React Native
- TypeScript
- Expo Router
- Firebase Firestore
- Synchronisation temps reel avec `onSnapshot`

## Fonctionnalites incluses

- Onglets principaux :
  - `Mes lings`
  - `Executions`
  - `Mes groupes`
  - `Reporting`
- Parametrage complet des taches :
  - titre
  - description
  - date de debut / fin
  - valeur cible
  - rappels
  - sous-objectifs
  - liaison parent / sous-Ling
  - frequence et notes de reporting
  - type de suivi `Valeur Debut-Fin`, `Valeur execution`, `Valeur chronometre`, `Valeur chronocompta`, `Valeur pointage`, `Valeur liste calculee`, `Valeur pointage calcul`, `Valeur evolution`
- Execution quotidienne stockee dans :
  - `tasks/{taskId}/executions/{date}`
- Synchronisation temps reel pour :
  - la liste des taches
  - la liste des groupes
  - le feed d'executions
  - le reporting
- Reporting synthetique :
  - nombre total de taches
  - nombre d'executions
  - taux d'achevement
  - progression par tache

## Lancer le projet

```bash
npm install
npm start
```

Commandes utiles :

```bash
npm run android
npm run ios
npm run web
npm run lint
npx tsc --noEmit
```

## Configuration Firebase

Pour activer Firestore, ajoutez les variables d'environnement Expo publiques :

```env
EXPO_PUBLIC_FIREBASE_API_KEY=...
EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN=...
EXPO_PUBLIC_FIREBASE_PROJECT_ID=...
EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET=...
EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=...
EXPO_PUBLIC_FIREBASE_APP_ID=...
```

Le point d'entree Firebase est dans `firebaseConfig.ts`.

Attention pour les builds EAS distants :

- le fichier `.env` est ignore par Git et n'est donc pas envoye au serveur de build ;
- il faut definir les variables `EXPO_PUBLIC_FIREBASE_*` dans l'environnement EAS cible, par exemple `production`, puis regenerer l'APK / AAB ;
- la configuration est aussi recopies dans `expo.extra.firebase` via `app.config.js` pour etre disponible de maniere fiable dans le build final.

## Firestore inclus

Le projet contient deja les fichiers Firebase pour deployer Firestore :

- `firebase.rules`
- `firestore.indexes.json`
- `firebase.json`

Si vous utilisez Firebase CLI :

```bash
npm install -g firebase-tools
firebase login
firebase use ling-v2
firebase deploy --only firestore
```

## Structure principale

```text
app/
  _layout.tsx
  Parameters.tsx
  TaskDetailParamScreen.tsx
  ProgressList.tsx
  ChronometerScreen.tsx
  PointageScreen.tsx
  executionDetails.tsx
  (tabs)/
    _layout.tsx
    index.tsx
    executions.tsx
    mesling.tsx
    reporting.tsx

components/
services/
utils/
firebaseConfig.ts
```

## Notes d'architecture

- Les acces Firestore sont centralises dans `services/`.
- Les modeles et helpers metier sont dans `utils/types.ts` et `utils/date.ts`.
- L'UI repose sur des composants reutilisables dans `components/`.
- L'application lit et ecrit uniquement dans Firestore.
- Les ecrans principaux se mettent a jour automatiquement des qu'une donnee change dans Firestore.
