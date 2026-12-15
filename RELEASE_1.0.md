# Ling 1.0 — notes de livraison (15 déc. 2026)

## Contenu
- Refonte graphique « Clarté » (défaut) et « Nuit & Or », logo officiel vectorisé.
- 12 types de Ling renommés : Exécution, V Simple, Chrono, Nb Chrono, À définir (ex-compteur), Calcul List,
  Check List, Calcul Pointage, Nb list, TAF, Tracking Time, Program. L'Évolution n'est plus proposée à la création
  (les Ling Évolution existantes restent lisibles et modifiables).
- Fenêtres d'exécution revues : Chrono (compte à rebours + concentration), Check List (cercles, dates, occurrences),
  Exécution (retard, calendrier appui long, exécution spontanée), Calcul List (info par ligne), Calcul Pointage,
  Évolution, Tracking Time (démarrage tardif, heures corrigeables).
- Combinaisons : relations multiples, calcul, historique par Ling.

## Avant de publier (à faire par vous)
1. **Règles Firestore** : les règles déployées autorisent la lecture anonyme de `tasks`, `groups`, `users`.
   Déployer `firebase.rules` (local) avant toute ouverture publique.
2. **Compte de démonstration** : changer son mot de passe (il figure en clair dans l'archive d'origine).
3. **Variables d'environnement** : renseigner `EXPO_PUBLIC_FIREBASE_*` dans l'hébergeur (Vercel). Ne jamais livrer `.env.local`.
4. **Protection Vercel** : garder l'authentification tant que 1 et 2 ne sont pas faits.
5. Build web : `npx expo export --platform web --output-dir dist` ; déploiement : `vercel --prod` depuis votre compte.

## À décider
- L'ex-« Valeur comptage » s'appelle « Comptage ».
- Rechute et Combinaison : conservées avec leur nom.

## Contrôles effectués
- `tsc --noEmit` propre ; tests `scripts/test-*.mjs` passent, sauf 2 anciens échecs sans lien
  (`test-access-repairs-mobile`, `test-native-tools-mobile`).
- Export web réussi.

## Parcours nouvel utilisateur (vérifié sur captures)
- Chargement → 3 pages d'accueil → Accueil / Mes Ling / Rapports / Profil / Paramètres.
- Corrigé : « Mes Ling » vide propose « Créer ma première Ling » (au lieu de « modifiez vos filtres »).
- Masqué : « Réforme Ling » dans le Profil (outil de migration interne ; l'écran reste accessible par son adresse).
