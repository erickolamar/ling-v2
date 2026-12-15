# Ling — reprise développeur

**Archive :** `Ling_Projet_Complet_2026-12-12.zip`  
**Projet source :** `ling-original-web`  
**Date d'état des lieux :** 12 décembre 2026  
**Application :** https://ling-v2-original.vercel.app  
**Compte de démonstration :**

```text
demo.ling.3mois@ling-app.test
LingDemo2026!
```

## Lire dans cet ordre

1. `docs/00_LIRE_EN_PREMIER.md` — démarrage, commandes, limites de l'archive
2. `docs/ETAT_DES_LIEUX.md` — ce qui est livré, testé, en instance
3. `docs/PROJECT_HISTORY.md` — pourquoi le produit est dans cet état
4. `docs/ARCHITECTURE.md` — routes, services, modèle de données
5. `docs/DATA_MODEL.md` — Firestore, migrations, sous-collections
6. `docs/TESTING.md` — commandes et scénarios de recette
7. `docs/DEPLOYMENT.md` — build Expo, Vercel, quotas
8. `docs/PENDING.md` — backlog priorisé et critères d'acceptation
9. `docs/SECURITY.md` — secrets, comptes, données de test
10. `docs/specifications/INDEX.md` — PDF et textes de référence

## Démarrage rapide

```bash
npm install
npx expo start --web
```

Build statique :

```bash
npx expo export -p web --output-dir dist --max-workers 1
```

Tests purs de la réforme :

```bash
node scripts/test-reform-v2.mjs
```

## Archive

- code source complet ;
- `dist/` : dernier build web exporté ;
- `docs/specifications/PDF/` : toutes les spécifications PDF retrouvées ;
- `docs/specifications/TEXT/` : extraction texte pour recherche ;
- `screenshots/` : captures de recette accumulées ;
- configuration Firebase et règles Firestore ;
- `node_modules/` est **volontairement exclu** (archive légère et reproductible) ;
- aucun jeton Vercel n'est inclus.

## Avertissement

La production est déployée, mais la vérification REST Firestore était bloquée par `429 RESOURCE_EXHAUSTED` lors de la dernière session. Les tests d'interface ont été faits via le SDK Firebase de l'application. Voir `ETAT_DES_LIEUX.md` et `PENDING.md`.
