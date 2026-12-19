import { useState, type ComponentProps } from 'react';
import { Alert, Modal, Platform, StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { OptionTab, OptionsSheet } from '@/components/kit/OptionsSheet';
import { ScreenContainer } from '@/components/ScreenContainer';
import { ThemeProvider, useTheme } from '@/providers/ThemeProvider';
import { useAuth } from '@/providers/AuthProvider';
import { logoutCurrentUser } from '@/services/authService';
import { logAppError } from '@/utils/logger';
import { appPalettes, themeChoiceOrder } from '@/constants/palettes';
import { activeUiStyle, setUiStyle, uiStyleLabels, uiStyleOrder } from '@/utils/uiStyle';
import { activeHomeLayout, homeLayoutLabels, homeLayoutOrder, setHomeLayout } from '@/utils/homeLayout';

import { activePalette } from '@/utils/activePalette';
import { TRACKING_LEVELS, useTrackingLevel } from '@/utils/trackingLevel';
import { setComfort, useComfort } from '@/utils/comfort';
import { ClosureLimitSheet } from '@/components/day/ClosureCard';
import { useClosureLimitHour } from '@/utils/closure';
import { setEffectsReduced, useEffectsReduced } from '@/utils/effects';
type IconName = ComponentProps<typeof Ionicons>['name'];
/** Tuile de choix : 3 par ligne (ou 2 si « wide »), la sélection est entourée. */
function Tile({ label, hint, selected, onPress, lead, wide }: { label: string; hint?: string; selected: boolean; onPress: () => void; lead?: React.ReactNode; wide?: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected }} accessibilityLabel={label} onPress={onPress}
      style={[styles.tile, { flexBasis: wide ? '47%' : '30%', backgroundColor: selected ? colors.primaryContainer : colors.surfaceSecondary, borderColor: selected ? colors.primary : colors.borderLight }]}>
      {lead}
      <Text style={[styles.tileLabel, { color: colors.text }]}>{label}</Text>
      {hint ? <Text numberOfLines={2} style={[styles.tileHint, { color: colors.textSecondary }]}>{hint}</Text> : null}
    </Pressable>
  );
}

function SettingsScreen() {
  const router = useRouter();
  const { colors, themeChoice, setPalette } = useTheme();
  const { user } = useAuth();
  const effectsOff = useEffectsReduced();
  const comfort = useComfort();
  const limitHour = useClosureLimitHour();
  const [limitOpen, setLimitOpen] = useState(false);
  const { level: displayLevel, setLevel: setDisplayLevel } = useTrackingLevel();
  const [chosenStyle, setChosenStyle] = useState(activeUiStyle);
  const [chosenLayout, setChosenLayout] = useState(activeHomeLayout);
  const askRestart = () => { if (Platform.OS !== 'web') Alert.alert('Redémarrage nécessaire', 'Fermez complètement Ling puis rouvrez-la pour appliquer ce réglage.'); };
  const [query, setQuery] = useState('');
  const [helpVisible, setHelpVisible] = useState(false);
  const [open, setOpen] = useState<null | 'appearance' | 'tracking' | 'comfort' | 'account' | 'about'>(null);
  const rows: { id: 'appearance' | 'tracking' | 'comfort' | 'account' | 'about'; label: string; value: string; icon: IconName; keywords: string }[] = [
    { id: 'appearance', label: 'Apparence', value: `${themeChoice === 'auto' ? 'Automatique' : appPalettes[themeChoice].label} · ${uiStyleLabels[chosenStyle].label} · ${homeLayoutLabels[chosenLayout].label}`, icon: 'color-palette-outline', keywords: 'Apparence thème clair sombre système style cartes effets' },
    { id: 'tracking', label: 'Affichage du suivi', value: TRACKING_LEVELS.find((l) => l.id === displayLevel)?.label ?? '', icon: 'options-outline', keywords: 'Affichage suivi simple détaillé complet niveau' },
    { id: 'comfort', label: 'Confort', value: [comfort.largeText && 'Grands caractères', comfort.kidMode && 'Mode enfant', !comfort.showNumbers && 'Sans chiffres'].filter(Boolean).join(' · ') || 'Aucune option', icon: 'accessibility-outline', keywords: 'Confort grands caractères mode enfant chiffres' },
    { id: 'account', label: 'Compte', value: user?.email || user?.displayName || 'Mon compte', icon: 'person-outline', keywords: `Compte profil déconnexion ${user?.displayName ?? ''} ${user?.email ?? ''}` },
    { id: 'about', label: 'À propos', value: 'Aide, version', icon: 'information-circle-outline', keywords: 'Aide guide utilisation objectifs Ling propos version recharger' },
  ];
  const [loggingOut, setLoggingOut] = useState(false);
  const normalizedQuery = query.trim().toLocaleLowerCase('fr').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const matches = (text: string) => text.toLocaleLowerCase('fr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(normalizedQuery);

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logoutCurrentUser();
      router.replace('/login');
    } catch (error) {
      logAppError('SettingsScreen.handleLogout', error);
      Alert.alert('Déconnexion impossible', 'Réessayez dans quelques instants.');
    } finally {
      setLoggingOut(false);
    }
  };

  const handleReloadApp = async () => {
    if (typeof window === 'undefined') return;
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((key) => caches.delete(key)));
      }
      if ('serviceWorker' in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations();
        await Promise.all(registrations.map((registration) => registration.unregister()));
      }
    } catch {
      // ignore
    }
    const url = new URL(window.location.href);
    url.searchParams.set('v', Date.now().toString());
    window.location.replace(url.toString());
  };

  return (
    <ScreenContainer>
      <View style={styles.content}>
        <View style={styles.exitRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Fermer les paramètres"
            onPress={() => {
              if (router.canGoBack()) router.back();
              else router.replace('/(tabs)/profil');
            }}
            style={[styles.exitButton, { borderColor: colors.border }]}
          >
            <Ionicons name="chevron-back" size={18} color={colors.text} />
            <Text style={[styles.exitText, { color: colors.text }]}>Fermer</Text>
          </Pressable>
        </View>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>Paramètres</Text>
        <View style={[styles.search, { backgroundColor: colors.surfaceSecondary }]}>
          <Ionicons name="search-outline" size={20} color={colors.textSecondary} />
          <TextInput
            accessibilityLabel="Rechercher dans les paramètres"
            placeholder="Rechercher"
            placeholderTextColor={colors.textSecondary}
            value={query}
            onChangeText={setQuery}
            autoCorrect={false}
            returnKeyType="search"
            style={[styles.searchInput, { color: colors.text }]}
          />
          {query ? <Pressable accessibilityRole="button" accessibilityLabel="Effacer la recherche" onPress={() => setQuery('')} hitSlop={10}>
            <Ionicons name="close-circle" size={20} color={colors.textSecondary} />
          </Pressable> : null}
        </View>

        <View style={[styles.group, { backgroundColor: colors.surface }]}>
          {rows.filter((r) => matches(r.keywords)).map((r, index, all) => (
            <Pressable
              key={r.id}
              accessibilityRole="button"
              accessibilityLabel={`${r.label}, ${r.value}`}
              onPress={() => setOpen(r.id)}
              style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceSecondary }]}
            >
              <View style={[styles.iconTile, { backgroundColor: colors.primaryContainer }]}><Ionicons name={r.icon} size={18} color={colors.primary} /></View>
              <View style={[styles.rowBody, index < all.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.borderLight }]}>
                <View style={styles.rowCopy}>
                  <Text style={[styles.rowLabel, { color: colors.text }]}>{r.label}</Text>
                  <Text numberOfLines={1} style={[styles.caption, { color: colors.textSecondary }]}>{r.value}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
              </View>
            </Pressable>
          ))}
        </View>
        {rows.every((r) => !matches(r.keywords)) && <Text style={[styles.empty, { color: colors.textSecondary }]}>Aucun paramètre trouvé.</Text>}
        <Text style={[styles.footer, { color: colors.textSecondary }]}>Ling · Votre progression, simplement.</Text>
        <Text style={[styles.footer, { color: colors.textMuted }]}>Version 24.11.2026</Text>
      </View>

      <OptionsSheet visible={open === 'appearance'} onClose={() => setOpen(null)} title="Apparence">
        <OptionTab label="Thème">
        <Text style={[styles.sectionLabel, { color: colors.textSecondary, paddingHorizontal: 0 }]}>THÈME</Text>
        <View style={styles.tiles}>
          {themeChoiceOrder.map((key) => {
            const option = key === 'auto' ? { label: 'Automatique', dot: '#6F7A90' } : appPalettes[key];
            return <Tile key={key} selected={themeChoice === key} label={option.label} onPress={() => { setPalette(key); askRestart(); }} lead={<View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: option.dot }} />} />;
          })}
        </View>
        <Pressable accessibilityRole="switch" accessibilityState={{ checked: effectsOff }} accessibilityLabel="Effets réduits"
          onPress={() => { setEffectsReduced(!effectsOff); askRestart(); if (typeof window !== 'undefined' && Platform.OS === 'web') window.location.reload(); }}
          style={styles.switchRow}>
          <View style={styles.rowCopy}>
            <Text style={[styles.rowLabel, { color: colors.text }]}>Effets réduits</Text>
            <Text style={[styles.caption, { color: colors.textSecondary }]}>Sans ombres ni animations</Text>
          </View>
          <Ionicons name={effectsOff ? 'toggle' : 'toggle-outline'} size={30} color={effectsOff ? colors.primary : colors.border} />
        </Pressable>
        </OptionTab>
        <OptionTab label="Affichage">
        <Text style={[styles.sectionLabel, { color: colors.textSecondary, paddingHorizontal: 0 }]}>AFFICHAGE DES ONGLETS</Text>
        <View style={styles.tiles}>
          {homeLayoutOrder.map((key) => (
            <Tile key={key} wide selected={chosenLayout === key} label={homeLayoutLabels[key].label} hint={homeLayoutLabels[key].description}
              onPress={() => { if (chosenLayout !== key) { setChosenLayout(key); setHomeLayout(key); askRestart(); } }} />
          ))}
        </View>
        <Text style={[styles.sectionLabel, { color: colors.textSecondary, paddingHorizontal: 0 }]}>STYLE DES CARTES</Text>
        <View style={styles.tiles}>
          {uiStyleOrder.map((key) => (
            <Tile key={key} wide selected={chosenStyle === key} label={uiStyleLabels[key].label} hint={uiStyleLabels[key].description} onPress={() => { if (chosenStyle !== key) { setChosenStyle(key); setUiStyle(key); askRestart(); } }} />
          ))}
        </View>
        </OptionTab>
      </OptionsSheet>

      <OptionsSheet visible={open === 'tracking'} onClose={() => setOpen(null)} title="Affichage du suivi">
        <View style={styles.tiles}>
          {TRACKING_LEVELS.map((lvl) => (
            <Tile key={lvl.id} selected={displayLevel === lvl.id} label={lvl.label} hint={lvl.hint} onPress={() => setDisplayLevel(lvl.id)} />
          ))}
        </View>
        <Text style={[styles.caption, { color: colors.textSecondary }]}>« Simple » s’applique à Ma journée, Accueil, Mes Ling, Rapports et au tableau de bord. Les chiffres restent enregistrés.</Text>
        {displayLevel === 'rigoureux' ? (
          <View style={{ gap: 6 }}>
            <Text style={[styles.sectionLabel, { color: colors.textSecondary, paddingHorizontal: 0 }]}>NIVEAU COMPLET · CLÔTURE</Text>
            <Text style={[styles.caption, { color: colors.textSecondary }]}>Ling insiste pour que chaque journée soit clôturée et mesure la clôture à temps, avant l’heure limite.</Text>
            <Pressable accessibilityRole="button" onPress={() => setLimitOpen(true)} style={styles.switchRow}>
              <View style={styles.rowCopy}>
                <Text style={[styles.rowLabel, { color: colors.text }]}>Heure limite</Text>
                <Text style={[styles.caption, { color: colors.textSecondary }]}>{limitHour} h 00</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
            </Pressable>
          </View>
        ) : null}
      </OptionsSheet>

      <ClosureLimitSheet visible={limitOpen} onClose={() => setLimitOpen(false)} />

      <OptionsSheet visible={open === 'comfort'} onClose={() => setOpen(null)} title="Confort">
        {([
          ['largeText', 'Grands caractères', 'Textes et boutons plus grands', true],
          ['kidMode', 'Mode enfant', 'Mots simples, gros boutons', false],
          ['showNumbers', 'Afficher les chiffres', 'Pourcentages et valeurs', false],
        ] as const).map(([key, label, hint, reload]) => {
          const on = comfort[key];
          return (
            <Pressable key={key} accessibilityRole="switch" accessibilityState={{ checked: on }} accessibilityLabel={label} style={styles.switchRow}
              onPress={() => { setComfort(key, !on); if (reload) { askRestart(); if (typeof window !== 'undefined' && Platform.OS === 'web') window.location.reload(); } }}>
              <View style={styles.rowCopy}>
                <Text style={[styles.rowLabel, { color: colors.text }]}>{label}</Text>
                <Text style={[styles.caption, { color: colors.textSecondary }]}>{hint}</Text>
              </View>
              <Ionicons name={on ? 'toggle' : 'toggle-outline'} size={30} color={on ? colors.primary : colors.border} />
            </Pressable>
          );
        })}
      </OptionsSheet>

      <OptionsSheet visible={open === 'account'} onClose={() => setOpen(null)} title="Compte">
        <View style={[styles.account, { backgroundColor: colors.surfaceSecondary, padding: 12 }]}>
          <View style={[styles.avatar, { backgroundColor: colors.primaryContainer, height: 46, width: 46, borderRadius: 23 }]}>
            <Text style={[styles.initial, { color: colors.primary, fontSize: 20 }]}>{(user?.displayName || user?.email || 'L').charAt(0).toUpperCase()}</Text>
          </View>
          <View style={styles.accountCopy}>
            <Text style={[styles.accountName, { color: colors.text, fontSize: 17 }]}>{user?.displayName || 'Mon compte'}</Text>
            <Text style={[styles.secondary, { color: colors.textSecondary }]} selectable>{user?.email || 'Votre espace Ling'}</Text>
          </View>
        </View>
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: loggingOut, busy: loggingOut }} disabled={loggingOut} onPress={handleLogout} style={styles.switchRow}>
          <Text style={[styles.rowLabel, styles.rowCopy, { color: colors.danger }]}>{loggingOut ? 'Déconnexion…' : 'Se déconnecter'}</Text>
          <Ionicons name="log-out-outline" size={20} color={colors.danger} />
        </Pressable>
      </OptionsSheet>

      <OptionsSheet visible={open === 'about'} onClose={() => setOpen(null)} title="À propos">
        <Pressable accessibilityRole="button" onPress={() => { setOpen(null); setHelpVisible(true); }} style={styles.switchRow}>
          <Text style={[styles.rowLabel, styles.rowCopy, { color: colors.text }]}>Bien démarrer avec Ling</Text>
          <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
        </Pressable>
        <Pressable accessibilityRole="button" onPress={handleReloadApp} style={styles.switchRow}>
          <Text style={[styles.rowLabel, styles.rowCopy, { color: colors.text }]}>Recharger l’application</Text>
          <Ionicons name="refresh" size={18} color={colors.textMuted} />
        </Pressable>
        <Text style={[styles.caption, { color: colors.textSecondary }]}>Ling · Version 24.11.2026</Text>
      </OptionsSheet>

      <Modal visible={helpVisible} transparent animationType="fade" onRequestClose={() => setHelpVisible(false)}>
        <View style={[styles.modalBackdrop, { backgroundColor: colors.overlay }]}>
          <View accessibilityViewIsModal style={[styles.helpCard, { backgroundColor: colors.surfaceElevated }]}>
            <Text accessibilityRole="header" style={[styles.helpTitle, { color: colors.text }]}>Bienvenue dans Ling</Text>
            <Text style={[styles.helpText, { color: colors.textSecondary }]}>1. Dans Mes Ling, touchez + pour créer un objectif et choisir son type de suivi.</Text>
            <Text style={[styles.helpText, { color: colors.textSecondary }]}>2. Retrouvez vos objectifs dans Ma journée. Ouvrez un objectif pour enregistrer une valeur ou démarrer un chronomètre.</Text>
            <Text style={[styles.helpText, { color: colors.textSecondary }]}>3. Consultez Rapports pour les détails et Statistiques pour votre progression.</Text>
            <Pressable accessibilityRole="button" onPress={() => setHelpVisible(false)} style={[styles.helpButton, { backgroundColor: colors.primary }]}>
              <Text style={[styles.helpButtonText, { color: colors.primaryText }]}>Compris</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  step: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { flexGrow: 1, alignItems: 'center', gap: 6, borderRadius: 14, borderWidth: 1.5, paddingHorizontal: 6, paddingVertical: 12, minHeight: 74, justifyContent: 'center' },
  tileLabel: { fontSize: 13.5, fontWeight: '700', textAlign: 'center' },
  tileHint: { fontSize: 12, lineHeight: 16, textAlign: 'center' },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52 },
  exitRow: {
    alignItems: "flex-start",
    marginBottom: -14,
  },
  exitButton: {
    alignItems: "center",
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: "row",
    gap: 6,
    minHeight: 38,
    paddingHorizontal: 12,
  },
  exitText: {
    fontSize: 13,
    fontWeight: "600",
  },
  content: { gap: 28, paddingTop: 8, paddingBottom: 32 },
  title: { fontSize: 34, fontWeight: '700', letterSpacing: -0.8, marginBottom: -12 },
  search: { flexDirection: 'row', alignItems: 'center', borderRadius: 12, paddingHorizontal: 12, gap: 8, minHeight: 46 },
  searchInput: { flex: 1, fontSize: 20, minHeight: 60, paddingVertical: 10, fontWeight: '700', },
  account: { flexDirection: 'row', alignItems: 'center', borderRadius: 16, padding: 18, gap: 14 },
  avatar: { height: 58, width: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center' },
  initial: { fontSize: 26, fontWeight: '600' },
  accountCopy: { flex: 1, gap: 5 },
  accountName: { fontSize: 20, fontWeight: '600' },
  secondary: { fontSize: 14, lineHeight: 20 },
  section: { gap: 8 },
  sectionLabel: { fontSize: 13, letterSpacing: 0.5, paddingHorizontal: 16 },
  group: { borderRadius: 16, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 62, paddingLeft: 16, gap: 12 },
  iconTile: { width: 30, height: 30, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  rowBody: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 66, paddingVertical: 12, paddingRight: 16, flex: 1 },
  rowCopy: { flex: 1, gap: 4 },
  rowLabel: { fontSize: 17 },
  caption: { fontSize: 12, lineHeight: 17 },
  preview: { height: 38, width: 30, borderRadius: 6, borderWidth: StyleSheet.hairlineWidth, padding: 4, gap: 4 },
  previewLine: { height: 3, width: 14, borderRadius: 2, marginTop: 2 },
  previewCard: { height: 16, borderRadius: 3, borderWidth: StyleSheet.hairlineWidth },
  footnote: { fontSize: 13, lineHeight: 19, paddingHorizontal: 16, marginTop: 2 },
  footer: { fontSize: 12, textAlign: 'center', lineHeight: 18 },
  empty: { textAlign: 'center', paddingVertical: 20, fontSize: 16 },
  modalBackdrop: { flex: 1, justifyContent: 'center', padding: 24 },
  helpCard: { borderRadius: 22, padding: 24, gap: 18, maxWidth: 460, width: '100%', alignSelf: 'center' },
  helpTitle: { fontSize: 24, fontWeight: '700' },
  helpText: { fontSize: 16, lineHeight: 24 },
  helpButton: { minHeight: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  helpButtonText: { fontSize: 17, fontWeight: '600' },
});

export default function SettingsRoute() {
  return (
    <ThemeProvider>
      <SettingsScreen />
    </ThemeProvider>
  );
}
