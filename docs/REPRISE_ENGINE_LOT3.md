# Reprise — Lot 3 : parcours guidé 1 + 1 + 1

Date : 14 décembre 2026.

## Objectif

Remplacer l’écran unique « Plan d’engagement V3 » par le parcours validé :

- **M1 · Mon engagement** : déclaration, compréhension, confirmation, création immédiate ou poursuite ;
- **M2 · Mon programme** : objectif, fréquence, horaires, séances et cibles ;
- **M3 · Aller plus loin** : niveau de suivi, reporting, supervision, rappels, priorités ;
- retour à **M1 enrichie** après M2/M3 pour confirmer ;
- **Paramètres spécifiques** accessibles à la demande, valeurs par défaut sinon.

## Ce qui a été implémenté

### Écran guidé

- `app/EngagementPlanScreen.tsx` refondu en **demi-écran modal** (66 % de hauteur, en-tête fixe, scroll interne, pied collé).
- **M1 création** : phrase libre, suggestions cliquables, dictée web, analyse, confirmation compacte, `Créer et commencer`, `Continuer le paramétrage`.
- **M1 confirmation** : s’ouvre aussi pour une Ling existante, avec `Confirmer et enregistrer`.
- **M1 enrichie** : réaffiche les réglages de M2/M3 (programme, paramètres spécifiques, niveau/reporting/supervision) avant confirmation.
- **M2** : lignes Objectif / Fréquence / Horaires / Séances ; sous-panneaux internes ; `Vérifier et enregistrer` ramène à M1 enrichie ; `Aller plus loin` ouvre M3.
- **M3** : niveau Libre / Vigilant / Rigoureux, interrupteurs reporting, supervision, rappels, priorités ; le détail d’une fonction n’apparaît qu’après activation ; retour à M2 ou M1.
- **Paramètres spécifiques** :
  - Ling existante : le bouton ouvre l’écran `Parameters` existant en mode fenêtre ;
  - nouvelle Ling : valeurs par défaut appliquées ; personnalisation proposée après création.
- **Création** : M1 crée la Ling puis ouvre sa vraie fenêtre d’exécution via `executionRoute(..., { openExecution: true })`.

### Accès

- `Mes Ling` → bouton ✨ dans l’en-tête → `/EngagementPlanScreen` (déclaration).
- `Mes Ling` → fiche d’une Ling pilote → bandeau doré **Plan d’engagement V3** → M1 de confirmation.
- Les trois types pilotes sont pris en charge : `valeur_simple`, `chronocompta`, `execution`.
- Les autres types continuent d’utiliser la création classique.

### Modèle / service

- `EngagementPlanConfig` accepte les champs optionnels de M3 :
  - `disciplineLevel`, `reportingEnabled`, `reportingCadence`, `reportingRequired`,
    `supervisionEnabled`, `remindersEnabled`, `priority`.
- Valeurs par défaut : `vigilant`, reporting/supervision/rappels désactivés, priorités 3/5 et 3/5.
- `saveEngagementPlanVersion` utilise une lecture simple + `writeBatch` (au lieu d’une transaction)
  pour éviter les `batchGet` 429 rencontrés en test, tout en gardant les trois écritures dans un seul commit.

### Analyse de la déclaration

- Utilise `parseSmartInput`.
- `Boire de l’eau tous les jours` → type `execution`, suivi Fait / Non fait quotidien, sans quantité inventée.
- `Marcher 1 km chaque matin pendant 30 jours` → `valeur_simple`, 1 km par occurrence, objectif global 30 km sur 30 occurrences.
- Sans durée explicite, un horizon interne de **30 jours** est utilisé, sans être affiché dans M1.
- La dictée est disponible sur le web ; sur mobile natif, un message indique qu’elle arrivera dans la version native.

## Vérifications

- `tsc --noEmit` : 0 erreur.
- `eslint` sur les fichiers touchés : 0 erreur.
- `scripts/test-engagement-plan.mjs` : 19 groupes OK.
- `scripts/test-engagement-plan-model.mjs` : 6 groupes OK.
- `scripts/test-execution-routes.mjs` : 14/14 mappings OK.
- Build web : `dist-reprise-guided5`.
- Test navigateur :
  - déclaration → « Boire de l’eau test guide final » → création → `TaskDetailParamScreen?openExecution=1` ;
  - plan v1 enregistré et pointeur vérifié ; Ling temporaire supprimée ;
  - Ling existante « Boire de l’eau » : M2 → M1 enrichie → confirmation → plan v1 actif ;
  - « Marcher 1 km chaque matin pendant 30 jours » : M1 = 1 km / Chaque matin / 30 jours, M2 = objectif 30 km / 30 occurrences, sans création de Ling.

## Limites restantes

1. **Période ouverte** : le modèle actuel exige encore une date de fin. Le parcours utilise un horizon interne de 30 jours quand la phrase n’en donne pas. Une vraie période ouverte reste à implémenter.
2. **Adaptations** : exceptions, exclusions, suspension et report ne sont pas encore exposées dans M2 ; une note l’indique.
3. **Effets de M3** : le niveau, le reporting, la supervision, les rappels et les priorités sont enregistrés dans le plan, mais ne sont pas encore branchés aux moteurs de reporting, de supervision ou de notifications.
4. **Paramètres spécifiques** : le bouton ouvre l’écran existant pour une Ling déjà créée ; pour une nouvelle Ling, les valeurs par défaut s’appliquent et la personnalisation se fait après création.
5. **Types hors pilote** : l’assistant guidé s’arrête avec un message et renvoie vers la création classique.

## Fichiers principaux

- `app/EngagementPlanScreen.tsx`
- `services/engagementPlanService.ts`
- `utils/engagementPlanModel.ts`
- `app/(tabs)/mesling.tsx` (entrée ✨, bandeau V3)
- `app/EngagementPlanScreen.tsx` (route existante)

## Serveur local

```text
http://localhost:8081
http://172.20.10.4:8081
```

Build servi : `dist-reprise-guided5`.
