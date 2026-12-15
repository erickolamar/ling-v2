# Ling — revue design et expérience mobile

Date : 8 novembre 2026. Revue du code actuel et de la référence visuelle fournie. Aucun écran de l’application n’a été validé dans un simulateur ou sur téléphone pendant cette revue. Les constats de rendu sont donc fondés sur les styles et composants, pas sur des captures de l’application en fonctionnement. Les documents présents servent de contexte, pas d’instructions supplémentaires.

## Direction recommandée

Conserver la richesse du suivi d’objectifs, mais simplifier sa présentation. La référence montre un fond neutre, des groupes de lignes arrondis, des séparateurs discrets, de grands titres et des couleurs réservées aux actions et aux icônes. Ce langage convient particulièrement aux paramètres ; les écrans de suivi ont aussi besoin d’une hiérarchie entre objectif, progression et action.

Objectif : une interface calme et cohérente, inspirée de la sobriété Apple et des couleurs sémantiques Fluent. Éviter de multiplier les palettes, les grandes zones saturées et les effets décoratifs. La qualité perçue viendra surtout de la lisibilité et de la fiabilité des interactions.

## Constats prioritaires vérifiables

| Priorité | Constat et preuve | Conséquence | Correction proposée |
|---|---|---|---|
| P0 | `utils/theme.ts` expose un Proxy sur une variable globale. Des styles sont calculés au chargement du module, par exemple dans `components/LoadingState.tsx` et `app/ProgressList.tsx`. | Ces couleurs restent figées même si le thème global change ; le Proxy ne rend pas ces styles réactifs. | Utiliser `useTheme()` dans chaque composant et calculer les couleurs au rendu ou avec une fabrique de styles dépendant du thème. |
| P0 | `app/(tabs)/journee.tsx` possède sa palette ; `components/CreateTaskBottomSheet.tsx` et `components/CashierListInput.tsx` contiennent de nombreuses couleurs sombres fixes. | Le mode clair ne couvre pas les parcours essentiels ; les écrans n’ont pas la même identité. | Migrer ces trois zones en premier, puis les formulaires et écrans de détail. |
| P0 | `app/_layout.tsx` déclare `name="Settings"` alors que le fichier est `app/settings.tsx`. | La configuration de route ne correspond pas au nom du fichier. | Aligner le nom et vérifier l’accès aux paramètres depuis les onglets. |
| P0 | Dans `app/settings.tsx`, les notifications sont un simple `useState(true)` ; les deux actions de support ont un gestionnaire vide. | L’interface promet des actions qui ne sont pas implémentées. | Relier les rappels à une vraie planification et à une préférence persistante ; fournir une destination réelle pour le support ou retirer les actions. |
| P1 | Les libellés du sélecteur d’apparence dans `app/settings.tsx` n’ont pas de couleur explicite ; son séparateur a une couleur claire fixe. | Lisibilité non garantie selon le thème et l’état sélectionné. | Définir les couleurs du texte, du fond et du séparateur pour chaque état. |
| P1 | La navigation utilise toujours `DefaultTheme`, sans adapter son attribut `dark`. Le provider commence avec `resolved='light'`, puis lit la préférence. | Incohérence possible des composants de navigation et flash clair au démarrage sombre. | Choisir la base de navigation adaptée et résoudre l’apparence avant d’afficher le contenu principal. |
| P1 | `journee.tsx` comporte de nombreux textes de 9,5 à 12 points ; la barre d’onglets utilise 10 points. | Densité élevée et lecture difficile, particulièrement avec une vision réduite. | Augmenter les métadonnées importantes à 13–15 et réduire le contenu secondaire visible. |
| P1 | `utils/theme.ts` et `constants/design-tokens.ts` définissent deux jeux d’espacements, rayons et ombres ; `lg` vaut notamment 18 contre 20. | Alignements et volumes variables selon les composants. | Une seule source de tokens, avec migration progressive. |
| P1 | Le bouton générique ne déclare pas de rôle ni d’état d’accessibilité ; la barre personnalisée n’annonce pas explicitement l’onglet sélectionné. | Les interactions sont moins compréhensibles au lecteur d’écran. | Ajouter rôles, libellés, états sélectionné/désactivé/chargement et tester VoiceOver/TalkBack. |

La barre d’onglets utilise déjà `useTheme()` : il ne faut donc pas la considérer comme entièrement non thématisée. De même, le choix clair/sombre/système et sa persistance existent déjà. L’effort porte sur leur couverture et leur fiabilité.

## Palette proposée

Valeurs de départ conçues pour cette application, et non relevé exact des pixels de la capture ni palette officielle Apple/Microsoft.

| Usage | Clair | Sombre doux |
|---|---|---|
| Fond de page | `#F2F2F7` | `#0C0C0E` |
| Carte / groupe | `#FFFFFF` | `#1C1C1E` |
| Champ / surface secondaire | `#E9E9EF` | `#262628` |
| Surface élevée / menu | `#FFFFFF` | `#2C2C2E` |
| Texte principal | `#1C1C1E` | `#F2F2F7` |
| Texte secondaire | `#63636A` | `#AEAEB6` |
| Séparateur | `#DCDCE2` | `#38383A` |
| Accent / lien | `#0067C0` | `#78B7F5` |
| Texte sur bouton accent | `#FFFFFF` | `#101820` |

Garder le vert pour une réussite, l’orange pour une attention et le rouge pour une erreur ou une suppression. Toujours accompagner un statut d’un texte ou d’une icône. Un mode « soft » doit adoucir les grandes surfaces sans rendre les textes pâles. Vérifier les contrastes sur les combinaisons réellement utilisées, y compris les états pressé, sélectionné et désactivé.

## Règles visuelles communes

- Police système native ; titre de page 30–34, section 20, contenu 16–17, métadonnées 13–15. Réserver le gras aux éléments qui structurent réellement l’écran.
- Marges latérales 20 ; espacements construits autour de 4, 8, 12, 16, 20, 24 et 32.
- Cartes et groupes : rayon 16 ; champs et boutons : rayon 12. Éviter de transformer tous les éléments en pilules.
- Lignes de paramètres : hauteur minimale proposée de 56 ; zones tactiles d’au moins 44 sur iOS et 48 sur Android, à vérifier avec les tailles de texte agrandies.
- Ombres très discrètes en clair ; en sombre, distinguer les niveaux par les surfaces plutôt que par des ombres fortes.
- Une famille d’icônes cohérente, tailles et épaisseurs uniformes ; une action principale évidente par zone.
- Respect des préférences de réduction des animations ; retours haptiques légers uniquement pour les actions utiles.

## Recommandations par écran

| Écran | Proposition |
|---|---|
| Ma journée | Afficher la date, un résumé compact et les objectifs du jour. Donner la priorité à la prochaine action. Retirer les fonds verts décoratifs du parcours principal et limiter les indicateurs simultanés. |
| Mes Ling | Ajouter une recherche visible, des filtres compréhensibles et des groupes repliables. Chaque ligne montre titre, progression avec unité, échéance et action principale. Garder les actions secondaires dans un menu. |
| Création | Commencer par le nom et un type de suivi expliqué en langage simple. Placer répétition, rappels, sous-objectifs et calculs dans des options progressives. Conserver les types avancés existants. |
| Paramètres | Reprendre directement la structure de la référence : compte, apparence, notifications, aide. Petites icônes, lignes alignées, séparateurs internes et sélection explicite Système / Clair / Sombre. Corriger accents et libellés anglais. |
| Rapports / Statistiques | Clarifier la différence entre historique détaillé et synthèse. Ajouter un filtre de période commun, des unités et une légende ; fournir une alternative textuelle aux graphiques. |
| Chronomètre / pointage | Mettre la valeur active et son unité au premier plan ; rendre démarrer, pause, reprendre et enregistrer faciles à distinguer. Utiliser les mêmes surfaces que les listes. |
| Chargement, erreur, vide | Conserver une structure stable pendant le chargement. Proposer une action contextuelle : créer le premier objectif, réessayer, modifier le filtre. |

Navigation proposée : Aujourd’hui, Mes Ling, Rapports, Statistiques. Garder la création bien accessible, mais tester si le gros bouton central flottant apporte réellement un bénéfice sur petit écran. Déplacer la déconnexion dans le compte pour réserver les en-têtes aux actions courantes.

## Fonctionnalités à privilégier

Ces propositions sont une feuille de route ; elles ne sont pas annoncées comme déjà développées ou totalement absentes sans audit fonctionnel complémentaire.

| Ordre | Fonctionnalité | Bénéfice et critère de réussite |
|---|---|---|
| 1 | Apparence fiable : système par défaut, choix manuel conservé | Tous les écrans, modales, claviers configurables et composants restent lisibles après un changement et un redémarrage. |
| 2 | Recherche et filtres sur les objectifs | Retrouver un objectif par nom, groupe et statut ; proposer un état « aucun résultat » avec remise à zéro. |
| 3 | Rappels réellement fonctionnels | Permission demandée au moment utile, horaire enregistré, modification et annulation du rappel, gestion du refus. Choisir notifications locales ou push selon le besoin. |
| 4 | Modèles d’objectifs | Créer rapidement une habitude, une durée de travail ou un objectif chiffré avec des paramètres compréhensibles. |
| 5 | Actions rapides fiables | Saisir une valeur, démarrer un chrono, dupliquer ou archiver ; prévenir les doubles enregistrements et permettre l’annulation quand elle est réalisable. |
| 6 | État de synchronisation et reprise sur erreur | Distinguer « enregistré », « en cours » et « échec ». Étudier la persistance hors ligne et les conflits avant de promettre un mode hors connexion. |
| 7 | Rapports plus utiles | Période cohérente, comparaison semaine précédente, export/partage à harmoniser avec les capacités déjà présentes. |

Reporter les animations décoratives, la personnalisation illimitée et les fonctionnalités d’IA tant que le parcours quotidien et l’apparence ne sont pas stabilisés.

## Ordre de réalisation et validation

1. **Fondations** : route paramètres, thème réactif unique, tokens, navigation et démarrage.
2. **Parcours principal** : Aujourd’hui, Mes Ling, création, puis paramètres ; valider chaque écran dans les deux apparences.
3. **Couverture complète** : détail, pointage, chronomètres, rapports, connexion et états d’erreur.
4. **Fonctionnalités** : recherche, rappels, modèles, puis synchronisation et reporting selon les besoins réels.

Critères d’acceptation : aucun panneau sombre figé en clair ; aucune couleur de texte illisible en sombre ; préférence conservée ; changement du thème système pris en compte ; aucun faux bouton ; clavier et zones sûres sans recouvrement ; texte agrandi sans action inaccessible ; parcours contrôlé avec lecteur d’écran. Vérifier petit et grand téléphone, chargement, absence de données et erreur réseau.

Contrôle effectué : `npx tsc --noEmit` termine avec succès. Aucun test visuel, test natif des notifications ou validation d’accessibilité réalisé. Aucun changement du code applicatif dans cette revue ; les modifications existantes ont été conservées.

## Références

- [Apple — Dark Mode](https://developer.apple.com/design/human-interface-guidelines/dark-mode) : respect de l’apparence système, adaptation des surfaces et lisibilité dans les deux modes.
- [Apple — Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility) : vérifier l’accessibilité, y compris le contraste dans chaque apparence.
- [Microsoft Fluent 2 — Color](https://fluent2.microsoft.design/color) : séparation des couleurs neutres, de marque et sémantiques ; utilisation de tokens pour la cohérence.

La recommandation de garder un choix manuel en plus du mode système répond au besoin exprimé pour Ling ; elle constitue un choix produit, pas une reproduction stricte de toutes les recommandations Apple.
