# Déploiement

## 1. Build web

```bash
npx expo export -p web --output-dir dist --max-workers 1
```

Le résultat est un site statique dans `dist/`.

## 2. Configuration Vercel

Le site est servi par un projet Vercel nommé `ling-v2-original`.

Le build Expo référence des fichiers sous :

```text
/assets/node_modules/...
```

Ces fichiers ne sont pas servis par Vercel dans cette configuration. La préparation copie ces ressources vers :

```text
/assets/vendor_assets/...
```

et écrit `dist/vercel.json` :

```json
{
  "cleanUrls": true,
  "trailingSlash": false,
  "rewrites": [
    {
      "source": "/assets/node_modules/(.*)",
      "destination": "/assets/vendor_assets/$1"
    }
  ]
}
```

Script associé :

```bash
node scripts/prepare-vercel-dist.mjs
```

## 3. Règles Vercel

- le projet doit rester accessible à `https://ling-v2-original.vercel.app` ;
- ne pas changer l'alias sans mettre à jour les documents ;
- le build ne doit pas embarquer de secret ;
- `dist/` est un artefact, pas la source de vérité.

## 4. Jeton

Le déploiement nécessite un jeton Vercel personnel, à fournir par le propriétaire.

```text
VERCEL_TOKEN
```

**Le jeton n'est pas dans cette archive.** Ne pas le committer.

## 5. Déploiement standard

Si `vercel` CLI est disponible :

```bash
vercel --prod
```

Sinon, l'API Vercel peut être utilisée pour téléverser les fichiers de `dist/` puis créer un déploiement de production.

## 6. Quota rencontré

Lors de la dernière session, l'API de téléversement Vercel a renvoyé :

```text
429 Too Many Requests
```

La méthode qui a fonctionné :

```text
1. créer un déploiement avec les références SHA des fichiers
2. lire la liste « missing_files »
3. téléverser uniquement ces fichiers
4. recréer le déploiement
```

Ce n'est pas une méthode à privilégier en temps normal ; c'est un contournement de quota.

## 7. Vérification après déploiement

```bash
curl -I https://ling-v2-original.vercel.app/
```

Attendu :

```text
HTTP 200
```

Dernier déploiement vérifié :

```text
https://ling-v2-original-rfs6u6qs9-arnaudbanaken-7136.vercel.app
dpl_HzXuUoR5sVRdf5cy8PY3zG1WNskV
READY
```

## 8. Firebase

Le projet Firebase est :

```text
ling-eec54
```

Configuration web dans `.env`. Les règles sont dans `firebase.rules`. Les index sont dans `firestore.indexes.json`.

Avant une mise en production sérieuse :

```text
relire les règles Firestore
vérifier les index
séparer les données de démonstration
mettre en place un environnement de staging
```

## 9. Rollback

Les versions Vercel sont conservées. Utiliser le dashboard Vercel pour promouvoir un déploiement antérieur.

Les versions de l'application ne sont pas versionnées dans Git dans cette archive : conserver un dépôt Git avant les prochains travaux.

## Lien fixe de recette mobile

Le lien à communiquer aux testeurs est https://ling-restructuration-test.vercel.app/login.
Après chaque nouvelle prévisualisation de test au statut READY, réattribuer uniquement
l’alias ling-restructuration-test.vercel.app à ce déploiement via l’API Vercel
POST /v2/deployments/{id}/aliases ou vercel alias set. Vérifier l’identifiant
de déploiement associé à l’alias avant d’annoncer la disponibilité.
La connexion Vercel de l’équipe est requise avant la connexion à Ling.
