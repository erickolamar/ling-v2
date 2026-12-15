# Revue de design - Ling App

## État actuel

### Points forts
- Structure claire avec onglets (Ma journée, Mes Ling, Rapports, Statistiques)
- Système de thème avec `ThemeProvider` + `constants/theme.ts` (support light/dark/system)
- Design tokens existants (spacing, radii, typography, shadows)
- Écran Paramètres avec basculement de thème
- Firebase + données temps réel bien structurées
- Fonctionnalités de suivi variées (chronomètre, pointage, listes calculées, etc.)

### Problèmes identifiés

#### Thématisation
- **Double système de thème** : `constants/theme.ts` (moderne, utilisé par ThemeProvider) vs `utils/theme.ts` (ancien, couleurs sombres hardcodées `#15181E` utilisé par certains composants comme `LingRow`, `CreateTaskBottomSheet`)
- **Barre d'onglets non thématisée** : `app/(tabs)/_layout.tsx` utilise des couleurs hardcodées (`#15171B`, `#0A7EA4`...) qui ne s'adaptent pas au mode clair
- **Composants mixtes** : Certains utilisent `useTheme()`, d'autres importent directement depuis `utils/theme.ts`
- **Couleurs trop contrastées** en dark mode (parfois trop dures)

#### Design UI/UX
- **Barre d'onglets** : Design personnalisé mais trop "sombre" et peu fluide, manque de subtilité
- **Cartes et éléments** : Ombres un peu dures, rayons de bordure incohérents
- **Typographie** : Pas d'utilisation systématique des tokens de typographie
- **Espacement** : Incohérent entre composants
- **États vides** : Peu engageants
- **Micro-animations** : Absentes ou minimalistes
- **Accessibilité** : Peut être améliorée

#### Fonctionnalités manquantes (pour un look "pro")
- Meilleur système de thème avec transitions douces
- Unification du design system
- Amélioration des composants clés (boutons, cartes, inputs)
- Meilleurs états vides et feedback
- Possibilité de personnalisation plus poussée

## Recommandations pour un design type Microsoft/Apple

### 1. Palette de couleurs plus douce

**Mode clair (inspiré Fluent Design / Human Interface Guidelines)**
- Background: `#F9F9F9` ou `#FFFFFF` avec surfaces subtiles
- Surfaces: `#FFFFFF` avec bordures très légères `#E5E7EB`/`#F0F2F5`
- Texte: `#1F1F1F` (primaire), `#616161` (secondaire) - plus doux que noir pur
- Accent: Bleu subtil type `#0078D4` (Microsoft) ou `#0066CC` / garder cohérent

**Mode sombre (soft)**
- Background: `#1C1C1E` / `#101010` au lieu de `#0B0E11` trop dur
- Surfaces: `#2C2C2E` / `#252528` avec élévation progressive
- Bordures: `#38383A` très subtiles
- Texte: `#FFFFFF` avec opacité ou `#F2F2F7`

### 2. Améliorations structurelles
- Unifier vers un seul système de thème (constants/theme.ts + ThemeProvider)
- Faire en sorte que TOUS les composants utilisent le thème
- Améliorer la barre d'onglets pour être fluide et s'adapter aux thèmes
- Standardiser ombres, rayons, espacement

### 3. Nouvelles fonctionnalités à ajouter
- **Thème adaptatif amélioré** avec animation fluide
- **Mode "focus" / réductions d'animations** (respecter prefers-reduced-motion)
- **Amélioration des cartes** avec meilleur hiérarchie visuelle
- **Skeleton loaders** plus élégants
- **Meilleurs feedbacks haptiques** (déjà partiellement utilisé)
- **Vue calendrier améliorée**
- **Graphiques plus soignés**
- **Empty states avec illustrations/context**
- **Quick actions** plus accessibles
- **Badges et indicateurs** plus subtils

## Plan d'implémentation

1. **Unifier le système de thème** - Migrer `utils/theme.ts` vers utiliser `constants/theme.ts` ou fusionner
2. **Améliorer la palette** - Rendre plus douce type Microsoft/Apple
3. **Refactoriser la barre d'onglets** - Thématisée, plus fluide, design moderne
4. **Améliorer les composants clés** - Cards, boutons, inputs
5. **Polir l'UI globale** - Espacements, typographie, ombres
6. **Ajouter améliorations UX** - Meilleurs états vides, transitions
