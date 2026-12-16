import { useState, type ComponentProps } from 'react';
import { Alert, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { ScreenContainer } from '@/components/ScreenContainer';
import { ThemeProvider, useTheme } from '@/providers/ThemeProvider';
import { useAuth } from '@/providers/AuthProvider';
import { logoutCurrentUser } from '@/services/authService';
import { logAppError } from '@/utils/logger';
import { appPalettes, themeChoiceOrder } from '@/constants/palettes';
import { activeUiStyle, setUiStyle, uiStyleLabels, uiStyleOrder } from '@/utils/uiStyle';

import { activePalette } from '@/utils/activePalette';
import { TRACKING_LEVELS, useTrackingLevel } from '@/utils/trackingLevel';
import { setComfort, useComfort } from '@/utils/comfort';
import { setEffectsReduced, useEffectsReduced } from '@/utils/effects';
type IconName = ComponentProps<typeof Ionicons>['name'];
function SettingsScreen() {
  const router = useRouter();
  const { colors, themeChoice, setPalette } = useTheme();
  const { user } = useAuth();
  const effectsOff = useEffectsReduced();
  const comfort = useComfort();
  const { level: displayLevel, setLevel: setDisplayLevel } = useTrackingLevel();
  const [chosenStyle, setChosenStyle] = useState(activeUiStyle);
  const askRestart = () => { if (Platform.OS !== 'web') Alert.alert('Redémarrage nécessaire', 'Fermez complètement Ling puis rouvrez-la pour appliquer ce réglage.'); };
  const [query, setQuery] = useState('');
  const [helpVisible, setHelpVisible] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const normalizedQuery = query.trim().toLocaleLowerCase('fr').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const matches = (text: string) => text.toLocaleLowerCase('fr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(normalizedQuery);
  const showAccount = matches(`Compte profil ${user?.displayName ?? ''} ${user?.email ?? ''}`);
  const showAppearance = matches('Apparence thème clair sombre système');
  const showHelp = matches('Aide guide utilisation objectifs Ling');
  const showLogout = matches('Compte déconnexion');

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

        {showAccount && <View style={[styles.account, { backgroundColor: colors.surface }]}>
          <View style={[styles.avatar, { backgroundColor: colors.primaryContainer }]}>
            <Text style={[styles.initial, { color: colors.primary }]}>{(user?.displayName || user?.email || 'L').charAt(0).toUpperCase()}</Text>
          </View>
          <View style={styles.accountCopy}>
            <Text style={[styles.accountName, { color: colors.text }]}>{user?.displayName || 'Mon compte'}</Text>
            <Text style={[styles.secondary, { color: colors.textSecondary }]} selectable>{user?.email || 'Votre espace Ling'}</Text>
          </View>
        </View>}

        {showAppearance && <View style={styles.section}>
          <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>APPARENCE</Text>
          <View style={[styles.group, { backgroundColor: colors.surface }]}>
            {themeChoiceOrder.map((key, index) => {
              const option = key === 'auto'
                ? { label: 'Automatique', description: 'Suit le mode sombre ou clair du téléphone', dot: '#6F7A90' }
                : appPalettes[key];
              const selected = themeChoice === key;
              return <Pressable
                key={key}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                accessibilityLabel={`Thème ${option.label}`}
                onPress={() => { setPalette(key); askRestart(); }}
                style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceSecondary }]}
              >
                <View style={[styles.iconTile, { backgroundColor: `${option.dot}22`, borderColor: `${option.dot}55`, borderWidth: 1 }]}>
                  <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: option.dot }} />
                </View>
                <View style={[styles.rowBody, index < themeChoiceOrder.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.borderLight }]}>
                  <View style={styles.rowCopy}>
                    <Text style={[styles.rowLabel, { color: colors.text }]}>{option.label}</Text>
                    <Text style={[styles.caption, { color: colors.textSecondary }]}>{option.description}</Text>
                  </View>
                  <Ionicons name={selected ? 'checkmark' : 'ellipse-outline'} size={22} color={selected ? option.dot : colors.border} />
                </View>
              </Pressable>;
            })}
          </View>
          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: effectsOff }}
            accessibilityLabel="Effets réduits"
            onPress={() => {
              setEffectsReduced(!effectsOff);
              askRestart();
              if (typeof window !== 'undefined' && Platform.OS === 'web') window.location.reload();
            }}
            style={({ pressed }) => [styles.row, { marginTop: 10, backgroundColor: colors.surface, borderRadius: 14 }, pressed && { backgroundColor: colors.surfaceSecondary }]}
          >
            <View style={[styles.rowBody, { flex: 1 }]}>
              <View style={styles.rowCopy}>
                <Text style={[styles.rowLabel, { color: colors.text }]}>Effets réduits</Text>
                <Text style={[styles.caption, { color: colors.textSecondary }]}>Sans ombres ni animations, pour un affichage plus léger.</Text>
              </View>
              <Ionicons name={effectsOff ? 'toggle' : 'toggle-outline'} size={30} color={effectsOff ? colors.primary : colors.border} />
            </View>
          </Pressable>
          <Text style={[styles.sectionLabel, { color: colors.textSecondary, marginTop: 16 }]}>STYLE DES CARTES</Text>
          <View style={[styles.group, { backgroundColor: colors.surface }]}>
            {uiStyleOrder.map((key, index) => {
              const selected = chosenStyle === key;
              return <Pressable
                key={key}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                accessibilityLabel={`Style ${uiStyleLabels[key].label}`}
                onPress={() => { if (!selected) { setChosenStyle(key); setUiStyle(key); askRestart(); } }}
                style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceSecondary }]}
              >
                <View style={[styles.rowBody, { flex: 1 }, index < uiStyleOrder.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.borderLight }]}>
                  <View style={styles.rowCopy}>
                    <Text style={[styles.rowLabel, { color: colors.text }]}>{uiStyleLabels[key].label}</Text>
                    <Text style={[styles.caption, { color: colors.textSecondary }]}>{uiStyleLabels[key].description}</Text>
                  </View>
                  <Ionicons name={selected ? 'checkmark' : 'ellipse-outline'} size={22} color={selected ? colors.primary : colors.border} />
                </View>
              </Pressable>;
            })}
          </View>
          <Text style={[styles.sectionLabel, { color: colors.textSecondary, marginTop: 16 }]}>AFFICHAGE DU SUIVI</Text>
          <View style={[styles.group, { backgroundColor: colors.surface }]}>
            {TRACKING_LEVELS.map((lvl, index) => {
              const selected = displayLevel === lvl.id;
              return <Pressable
                key={lvl.id}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                accessibilityLabel={`Affichage ${lvl.label}`}
                onPress={() => setDisplayLevel(lvl.id)}
                style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceSecondary }]}
              >
                <View style={[styles.rowBody, { flex: 1 }, index < TRACKING_LEVELS.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.borderLight }]}>
                  <View style={styles.rowCopy}>
                    <Text style={[styles.rowLabel, { color: colors.text }]}>{lvl.label}</Text>
                    <Text style={[styles.caption, { color: colors.textSecondary }]}>{lvl.hint}</Text>
                  </View>
                  <Ionicons name={selected ? 'checkmark' : 'ellipse-outline'} size={22} color={selected ? colors.primary : colors.border} />
                </View>
              </Pressable>;
            })}
          </View>
          <Text style={[styles.footnote, { color: colors.textSecondary }]}>« Simple » s’applique à Ma journée, Accueil, Mes Ling, Rapports et au tableau de bord. Les chiffres restent enregistrés.</Text>
          <Text style={[styles.sectionLabel, { color: colors.textSecondary, marginTop: 16 }]}>CONFORT</Text>
          <View style={[styles.group, { backgroundColor: colors.surface }]}>
            {([
              ['largeText', 'Grands caractères', 'Textes et boutons plus grands', true],
              ['kidMode', 'Mode enfant', 'Mots simples, gros boutons', false],
              ['showNumbers', 'Afficher les chiffres', 'Pourcentages et valeurs', false],
            ] as const).map(([key, label, hint, reload], index, all) => {
              const on = comfort[key];
              return <Pressable
                key={key}
                accessibilityRole="switch"
                accessibilityState={{ checked: on }}
                accessibilityLabel={label}
                onPress={() => {
                  setComfort(key, !on);
                  if (reload) { askRestart(); if (typeof window !== 'undefined' && Platform.OS === 'web') window.location.reload(); }
                }}
                style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceSecondary }]}
              >
                <View style={[styles.rowBody, { flex: 1 }, index < all.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.borderLight }]}>
                  <View style={styles.rowCopy}>
                    <Text style={[styles.rowLabel, { color: colors.text }]}>{label}</Text>
                    <Text style={[styles.caption, { color: colors.textSecondary }]}>{hint}</Text>
                  </View>
                  <Ionicons name={on ? 'toggle' : 'toggle-outline'} size={30} color={on ? colors.primary : colors.border} />
                </View>
              </Pressable>;
            })}
          </View>
          <Text style={[styles.footnote, { color: colors.textSecondary }]}>Clarté et le style Discret sont par défaut. Votre choix est conservé sur cet appareil.</Text>
        </View>}

        {showHelp && <View style={styles.section}>
          <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>À PROPOS</Text>
          <View style={[styles.group, { backgroundColor: colors.surface }]}>
            <Pressable accessibilityRole="button" onPress={() => setHelpVisible(true)} style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceSecondary }]}>
              <View style={[styles.iconTile, { backgroundColor: colors.primary }]}><Ionicons name="help" size={21} color={activePalette.onAccent}/></View>
              <View style={styles.rowBody}>
                <Text style={[styles.rowLabel, styles.rowCopy, { color: colors.text }]}>Bien démarrer avec Ling</Text>
                <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
              </View>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={handleReloadApp} style={({ pressed }) => [styles.row, { borderTopColor: colors.borderLight, borderTopWidth: StyleSheet.hairlineWidth }, pressed && { backgroundColor: colors.surfaceSecondary }]}>
              <View style={[styles.iconTile, { backgroundColor: activePalette.success}]}><Ionicons name="refresh" size={20} color={activePalette.onAccent}/></View>
              <View style={styles.rowBody}>
                <Text style={[styles.rowLabel, styles.rowCopy, { color: colors.text }]}>Recharger l’application</Text>
                <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
              </View>
            </Pressable>
          </View>
        </View>}

        {showLogout && <View style={[styles.group, { backgroundColor: colors.surface }]}>
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: loggingOut, busy: loggingOut }} disabled={loggingOut} onPress={handleLogout} style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceSecondary }]}>
            <View style={[styles.iconTile, { backgroundColor: colors.dangerContainer }]}><Ionicons name="log-out-outline" size={20} color={colors.danger} /></View>
            <Text style={[styles.rowLabel, { color: colors.danger }]}>{loggingOut ? 'Déconnexion…' : 'Se déconnecter'}</Text>
          </Pressable>
        </View>}
        {!showAccount && !showAppearance && !showHelp && !showLogout && <Text style={[styles.empty, { color: colors.textSecondary }]}>Aucun paramètre trouvé.</Text>}
        <Text style={[styles.footer, { color: colors.textSecondary }]}>Ling · Votre progression, simplement.</Text>
        <Text style={[styles.footer, { color: colors.textMuted }]}>Version 24.11.2026</Text>
      </View>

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
  searchInput: { flex: 1, fontSize: 17, minHeight: 46, paddingVertical: 10 },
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
