# Mes outils — accès aux exécutions d’origine

## Règle de cette livraison

Mes outils utilise executionRoute, comme la fiche Ling. Une nouvelle utilisation crée une Ling technique marquée toolOnly et ouvre sa fenêtre d’exécution habituelle. Le menu ne possède plus de nouvel éditeur ni de nouveau moteur de calcul. Les anciens brouillons et résultats restent accessibles séparément.

Options ouvre les paramètres existants en mode fenêtre : choix de variante, structure de saisie et unités. Planning, engagement, partage, apparence et réglages généraux du suivi restent accessibles lorsque l’utilisateur choisit « Suivre cette Ling ». Les dates et horaires des séances Programme font partie de son fonctionnement et restent dans son assistant d’origine.

Avant cette activation, l’outil est exclu de Mes Ling, du planning et du score de journée. L’activation conserve le même document et ses exécutions.

## Correspondance des fenêtres

| Type | Fenêtre d’origine | Paramètres et variantes à conserver |
|---|---|---|
| Liste calculée | TaskDetailParamScreen | Unique ou multiple, référence absente/objectif/budget, montant, devise, groupes. Éditeur intelligent et aperçu d’origine. |
| Liste comptage | TaskDetailParamScreen | Colonnes principales et secondaires, libellés, champs requis, formats texte/nombre/oui-non/choix, unité. Saisie séquentielle d’origine. |
| Pointage / Checklist | PointageScreen | Liste unique ou par occurrence, coche ou appréciations, nombre/pourcentage, éléments, rythme et règles de réponse. |
| Pointage calculé | TaskDetailParamScreen | Points valorisés, liste unique/par occurrence, réalisation partielle et unité. Les lignes existantes sont conservées sans conversion à l’ouverture d’Options. |
| Valeur simple | ValeurSimpleScreen | Réalisée, cumul par différence ou total, valeur initiale, unité, direction et bornes. |
| Comptage | TaskDetailParamScreen | Valeur initiale, pas, direction et unité. Saisie de variation ou du total par les commandes d’origine. |
| Fait ou non fait | TaskDetailParamScreen | Déclaration d’origine. Fréquence et heures précises relèvent du suivi, sur demande. |
| Évolution | TaskDetailParamScreen ou ValeurSimpleScreen | Étapes et steppers, ou mesure successive avec les paramètres de Valeur simple. |
| Début–Fin | IntervalExecutionScreen ou TaskDetailParamScreen | Horaire ou bornes numériques, départ et unité. |
| Chronomètre | ChronometerScreen | Démarrage, pause, reprise et rapport d’origine. |
| Chronocompta | ChronocomptaScreenV2 | Palier, départ, cible automatique/manuelle. Rapport Chronocompta d’origine. |
| Rechute | RechuteScreen | Faire le point, événement et observation d’origine. |
| Programme | ProgramSessionsScreen et ProgramCreateScreen | Planification, personnalisation et lancement des séances par l’assistant existant. |

Combinaisons restent hors de ce lot. Todo n’est pas un type autonome d’exécution dans le modèle actuel : aucune nouvelle fenêtre de remplacement n’est créée.

## Corrections limitées aux accès et paramètres

- Synchronisation des deux représentations de l’organisation des listes calculées lors du choix unique/multiple.
- Chargement et sauvegarde des paramètres de référence, devise et groupes.
- Champs manquants du compteur et de la valeur initiale des mesures exposés dans les paramètres existants.
- Formats déjà reconnus par la saisie de Liste comptage rendus configurables dans Options.
- Conservation des lignes brutes du Pointage calculé tant que l’utilisateur ne les modifie pas.
- Accès Options dans les fenêtres modales qui masquent la barre de navigation. Le bouton du Comptage est compact et le contenu reste dans la hauteur du téléphone.
- Libellés accessibles des champs, sans modification visuelle.
- Protection contre le rejet asynchrone de la désactivation de veille Chronocompta quand aucun verrou n’était actif.

## Recette

Le script scripts/test-native-tools-mobile.mjs effectue les gestes de l’interface : Mes outils, nouvelle utilisation, Options, sauvegarde, saisie et rapport. Les données de configuration des deux Pointages sont des fixtures ; les exécutions et rapports sont produits par les clics et saisies de l’interface. Programme est configuré dans son assistant, puis sa séance est lancée et clôturée dans l’interface.

Le contrôle compare les valeurs sauvegardées aux valeurs attendues et vérifie les largeurs 320, 390 et 430 pixels. La variante de recette couvre en plus la liste calculée multiple avec budget, les formats de colonnes et le cumul par différence. Le passage explicite au suivi contrôle la conservation de l’exécution, sans duplication. Les documents créés par le script sont retirés à la fin.

Les captures et le journal se trouvent dans qa/native-mobile. Il s’agit d’une simulation de téléphone sous Edge ; aucun test sur iPhone physique n’est revendiqué.

Recette validée le 13 décembre 2026 : 13/13 parcours communs et 3/3 variantes complémentaires, aux largeurs 320, 390 et 430 pixels. Le rapport de cumul vérifie 10 → 13 = +3 ; la liste calculée produit 100 ; le Pointage calculé conserve ses valeurs et restitue 10 ; la Liste comptage enregistre une ligne avec ses champs typés. Le passage au suivi conserve la même exécution. Les essais temporaires ont été retirés.

La recette commune porte sur le bundle entry-acc0fd2283204b1d43e3ab9f240b28bb.js. La correction finale limitée à la sauvegarde des intitulés de choix est vérifiée par les trois variantes sur entry-9f77c39812f0e8d6f3364f8b70a51b4f.js. Le détail des exports est enregistré dans qa/native-mobile/recette-builds.json.

Lien unique actualisé : https://ling-restructuration-test.vercel.app/login

Déploiement Vercel confirmé : dpl_5SYLni411QWsdUuMovuDYpk64b3R, état READY. L’alias pointe vers ce déploiement. La vérification HTTP de /login renvoie 302 vers vercel.com : la protection Vercel demande une connexion Vercel avant l’accès à Ling. La recette fonctionnelle décrite ci-dessus est celle du navigateur mobile simulé sur l’export local, connecté au vrai compte de démonstration Firebase ; aucun parcours authentifié sur le site distant protégé n’est revendiqué.

## Limites de validation

L’export web est compilé avec Expo. Les tests métier de réforme, de Pointage et de suivi sont exécutés séparément de la recette d’interface. Le contrôle TypeScript global reste en échec sur des erreurs déjà relevées dans le projet (notamment palette Mes Ling, groupes/combinaisons, schémas et types historiques) ; cette livraison ne revendique pas leur correction globale. Les composants de paramètres et d’accès ajoutés ne présentent pas d’erreur dans le contrôle filtré.

Le défilement du Comptage est corrigé dans la fenêtre commune : il ne s’agit pas d’une fenêtre distincte pour Mes outils. Le chemin Paramètres des écrans d’origine applique lui aussi le mode fenêtre lorsque la Ling technique n’a pas encore été activée comme suivi.
