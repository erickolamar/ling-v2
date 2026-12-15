# Module 1 · Découvrir Ling (visite guidée)

Démo autonome servie sur `/decouvrir/index.html` (dossier `public/decouvrir/`).
C'est la vraie application Ling exportée avec un Firebase simulé en mémoire et des données fictives
(`seed.ts`) ; le guide (`guide.js` / `guide.css`) est superposé. Aucune donnée réelle n'est lue ni écrite.

Régénérer : exporter le web avec le harnais de capture (non versionné) puis `python3 build_pub.py`
(dossier source `dist3`, sortie `pub/` à copier dans `public/decouvrir/`).
Le harnais de simulation Firebase ne doit jamais être committé.
