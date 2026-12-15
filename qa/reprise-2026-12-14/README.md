# Reprise 2026-12-14 — preuves

Dernière mise à jour : 14 décembre 2026, après corrections TypeScript et build.

## Contenu

```text
backend-privacy.txt       lecture anonyme de tasks/groups/users (défaut toujours ouvert)
group-join.txt            premier essai transactionnel : resource-exhausted
group-join-success.txt    nouvel essai : transaction réussie, membresCount=2
transactions.txt          comparaison setDoc / batch / transactions
routes.txt                test des 14 routes d'exécution
mes-outils.txt            parcours source Mes outils
typescript-final.txt      TypeScript : 0 erreur après corrections
typescript.txt            baseline : 59 erreurs
npm-ci-dry-run.txt        validation du lockfile npm après ajout des modules Expo
tests-metier.txt          tests reform et pointage
ui-native-final3.log      13/13 rapports natifs sur le build final3 (npm ci)
ui-native-variants-final3.log 3/3 variantes sur le build final3
ui-access-final3.log      3/3 Todo/combinaison/groupe sur le build final3
ui-native-final2b.log     13/13 rapports natifs sur le build final2
ui-native-variants-final2.log 3/3 variantes sur le build final2
ui-access-final2.log      3/3 Todo/combinaison/groupe sur le build final2
ui-native-final.log       13/13 rapports natifs sur le build final1
ui-native-variants-final.log 3/3 variantes sur le build final1
ui-access-final.log       3/3 Todo/combinaison/groupe sur le build final1
test-tracking-focus.log   11/11 modèles métier
```

## Limites

- Les tests Firebase ont utilisé le projet existant `ling-eec54`.
- Aucune règle serveur n'a été modifiée.
- Aucune publication Vercel.
- Le défaut de lecture anonyme reste ouvert ; la protection Vercel doit rester active.
- L'échec transactionnel initial était transitoire ; le parcours groupe a réussi au second essai.
- Les captures de tests UI sont dans `qa/native-mobile` et `qa/acces-todo-combinaison-groupes`.
