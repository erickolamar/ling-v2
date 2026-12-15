# Index des spécifications

## PDF fournis

Copiés dans `PDF/` et extraits dans `TEXT/` :

| Document | Sujet |
|---|---|
| `Ling_Checklist_Specifications_Illustrees.pdf` | Check-list / pointage : liste, options, exécution, rapport, recette |
| `Ling_Fiche_Modale_Adaptative_Specifications_Illustrees.pdf` | Fiche Ling : 3 blocs, Infos/Accès, variantes par type, membres, partage |
| `Ling_Pointage_Simple_Specifications_Consolidees.pdf` | Base de conception du pointage |
| `Ling_Programme.pdf` | Programme, séances, bilan |
| `Ling_Reforme_Combinaisons.pdf` | Réforme des combinaisons |
| `Ling_Specification_Combinaisons_DeepSeek_V2.pdf` | Spécification combinaisons V2 |
| `LING_Cahier_des_charges_unifie_Intelligence_Suivi_Groupes.pdf` | Cahier des charges global |
| `Ling_12_Types_Guide_Illustre.pdf` | Les types de Ling |
| `Ling_Ma_Journee.pdf` | Ma Journée |
| `Ling_v2_ecrans_par_ling.pdf` | Écrans par type |
| `Ling_Groupes_Specification_DeepSeek_Harness.pdf` | Groupes |
| `Ling_Dashboards_Groupe_Illustrés (1).pdf` | Dashboards de groupe |
| `Ling_Intelligence_Specifications_Developpeur.pdf` | Intelligence naturelle |
| `Ling_Intelligence_Guide_Developpeur_v1.pdf` | Guide développeur intelligence |

## Textes extraits

`TEXT/` contient une extraction pypdf pour recherche. Les PDF restent la référence visuelle. Certaines illustrations ne sont pas présentes dans le texte.

## Documents internes

```text
docs/PROTOCOLE_INTELLIGENCE_LING.md
docs/Ling_Intelligence_Guide_Developpeur_v1.docx
docs/build_intelligence_guide.py
docs/vercel.json
```

## Correspondance avec l'implémentation

| Spécification | Implémentation principale |
|---|---|
| Check-list | `app/PointageScreen.tsx`, `components/PointageItemsEditor.tsx`, `app/Parameters.tsx` |
| Fiche Ling | `app/(tabs)/mesling.tsx` (QuickLingModal) |
| Exécution | `utils/executionNavigation.ts`, `app/TaskDetailParamScreen.tsx` |
| Programme | `app/ProgramCreateScreen.tsx`, `app/ProgramSessionsScreen.tsx`, `services/programSessionsService.ts` |
| Combinaisons | `services/combinationsV2Service.ts`, `app/CombinationStructureScreen.tsx` |
| Groupes | `services/groupsV2Service.ts`, `app/GroupDetailScreen.tsx` |
| Rapports | `components/reports/StagedExecutionReport.tsx` |
| Migration | `services/legacyProgramMigrationService.ts`, `app/ReformMigrationScreen.tsx` |

## Ancienneté

Certains PDF décrivent une cible plus large que ce qui est livré. Les sections non implémentées sont listées dans `PENDING.md`, notamment :

```text
OCR photo
protocole complet d'invitation
partage de rapport avec périmètre
matrice personne × Ling pour les groupes
contenu intégral Début-Fin / Liste calculée
```
