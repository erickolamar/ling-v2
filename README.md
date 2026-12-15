# Ling

Application Expo/React Native/Web de suivi d'engagements, de check-lists, de programmes, de groupes et de rapports.

## Reprendre le travail

Lire d'abord :

```text
REPRISE_DEV.md
docs/00_LIRE_EN_PREMIER.md
docs/ETAT_DES_LIEUX.md
docs/PENDING.md
```

## Démarrage

```bash
npm ci
npx expo start --web
```

Build :

```bash
npx expo export -p web --output-dir dist --max-workers 1
```

## Vérification rapide

```bash
node scripts/test-reform-v2.mjs
```

## Production

```text
https://ling-v2-original.vercel.app
```

## Documentation

Tout est dans `docs/` :

```text
00_LIRE_EN_PREMIER.md
ETAT_DES_LIEUX.md
PROJECT_HISTORY.md
ARCHITECTURE.md
DATA_MODEL.md
DECISIONS.md
TESTING.md
DEPLOYMENT.md
PENDING.md
SECURITY.md
SCREENSHOTS_INDEX.md
specifications/
```

Le `README.md` historique est conservé dans `docs/HISTORICAL_README.md`.
