import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingTextInput as TextInput, type LingTextInputRef } from '@/components/kit/LingTextInput';
import {
    SafeAreaView,
    useSafeAreaInsets,
} from "react-native-safe-area-context";
import { Path, Svg } from "react-native-svg";

import { Logo } from "@/components/kit/Logo";
import { getFirebaseConfigurationErrorMessage } from "@/firebaseConfig";
import { useAuth } from "@/providers/AuthProvider";
import {
    GOOGLE_LOGIN_AVAILABLE,
    googleLoginErrorMessage,
    loginWithEmail,
    loginWithGoogle,
    sendPasswordResetLink,
} from "@/services/authService";
import { activePalette } from "@/utils/activePalette";
import { logAppError } from "@/utils/logger";
import {authReturnPath} from '@/utils/authReturn';

const splashImage = require("../assets/images/splash_ling.gif");
const p = activePalette;
const SERIF = Platform.select({ ios: "Georgia", android: "serif", default: "'Fraunces Variable', Georgia, 'Times New Roman', serif" }) as string;

/** Pastille Google aux couleurs de la marque Google (exigence de ses règles d'usage). */
function GoogleMark() {
  return (
    <Svg width={20} height={20} viewBox="0 0 48 48">
      <Path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
      <Path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z" />
      <Path fill="#FBBC05" d="M10.5 28.7A14.5 14.5 0 0 1 9.5 24c0-1.6.3-3.2.9-4.7l-7.9-6.1A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.9-6.1z" />
      <Path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
    </Svg>
  );
}

/** Messages français pour les erreurs de connexion par e-mail. */
function emailLoginErrorMessage(error: unknown) {
  const code = (error as { code?: string } | null)?.code ?? "";
  if (["auth/invalid-credential", "auth/wrong-password", "auth/user-not-found", "auth/invalid-email"].includes(code)) {
    return "Adresse e-mail ou mot de passe incorrect. Vérifiez puis réessayez.";
  }
  if (code === "auth/too-many-requests") return "Trop de tentatives. Patientez quelques minutes puis réessayez.";
  if (code === "auth/network-request-failed") return "Connexion réseau impossible. Vérifiez votre connexion puis réessayez.";
  if (code === "auth/user-disabled") return "Ce compte est désactivé. Contactez l’administrateur.";
  return error instanceof Error ? error.message : "Connexion impossible. Veuillez réessayer.";
}

type SheetKind = "forgot" | "google" | null;

/** Bottom sheet dans les couleurs de Ling (aucun modal flottant). */
function BottomSheet({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  const slide = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(slide, { toValue: 1, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== "web" }).start();
  }, [slide]);
  return (
    <View style={styles.sheetLayer}>
      <Pressable accessibilityLabel="Fermer" onPress={onClose} style={styles.dim} />
      <Animated.View style={[styles.sheet, { opacity: slide, transform: [{ translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [60, 0] }) }] }]}>
        <View style={styles.grab} />
        {children}
      </Animated.View>
    </View>
  );
}

export default function LoginScreen() {
  const router = useRouter();
  const { returnTo } = useLocalSearchParams<{ returnTo?: string }>();
  const { beginPostLoginSplash, endPostLoginSplash, postLoginSplashVisible, user } =
    useAuth();
  const insets = useSafeAreaInsets();
  const passwordInputRef = useRef<LingTextInputRef>(null);
  const splashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [focus, setFocus] = useState<"email" | "password" | null>(null);
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [resetEmail, setResetEmail] = useState("");
  const [resetLoading, setResetLoading] = useState(false);
  const [resetMessage, setResetMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    return () => {
      if (splashTimerRef.current) {
        clearTimeout(splashTimerRef.current);
        splashTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!postLoginSplashVisible || !user) {
      return undefined;
    }

    if (splashTimerRef.current) {
      clearTimeout(splashTimerRef.current);
    }

    splashTimerRef.current = setTimeout(() => {
      splashTimerRef.current = null;
      router.replace(authReturnPath(returnTo) as never);
    }, 1500);

    return () => {
      if (splashTimerRef.current) {
        clearTimeout(splashTimerRef.current);
        splashTimerRef.current = null;
      }
    };
  }, [postLoginSplashVisible, router, user]);

  const handleLogin = async () => {
    const configurationError = getFirebaseConfigurationErrorMessage();
    if (configurationError) {
      setError(configurationError);
      return;
    }

    if (!email.trim() || !password) {
      setError("Renseignez votre adresse e-mail et votre mot de passe.");
      return;
    }

    try {
      setError(null);
      beginPostLoginSplash();
      setLoading(true);
      await loginWithEmail(email, password);
    } catch (err) {
      endPostLoginSplash();
      logAppError("LoginScreen.handleLogin", err);
      setError(emailLoginErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const openForgot = () => {
    setResetEmail(email.trim());
    setResetMessage(null);
    setSheet("forgot");
  };

  const sendReset = async () => {
    const configurationError = getFirebaseConfigurationErrorMessage();
    if (configurationError) {
      setResetMessage({ ok: false, text: configurationError });
      return;
    }
    if (!resetEmail.trim()) {
      setResetMessage({ ok: false, text: "Renseignez votre adresse e-mail." });
      return;
    }
    try {
      setResetLoading(true);
      await sendPasswordResetLink(resetEmail.trim());
      setResetMessage({ ok: true, text: "Si cette adresse existe, un lien de réinitialisation vient d’être envoyé." });
    } catch (err) {
      logAppError("LoginScreen.sendReset", err);
      setResetMessage({ ok: false, text: err instanceof Error ? err.message : "Impossible d’envoyer le lien. Veuillez réessayer." });
    } finally {
      setResetLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    if (!GOOGLE_LOGIN_AVAILABLE) {
      setSheet("google");
      return;
    }

    const configurationError = getFirebaseConfigurationErrorMessage();
    if (configurationError) {
      setError(configurationError);
      return;
    }

    try {
      setError(null);
      beginPostLoginSplash();
      setLoading(true);
      await loginWithGoogle();
    } catch (err) {
      endPostLoginSplash();
      const message = googleLoginErrorMessage(err);
      if (message) {
        logAppError("LoginScreen.handleGoogleLogin", err);
        setError(message);
      }
    } finally {
      setLoading(false);
    }
  };

  const fieldStyle = (key: "email" | "password") => [
    styles.field,
    focus === key && styles.fieldFocus,
    error && styles.fieldError,
  ];

  const formBlock = (
    <View style={styles.form}>
      <Text accessibilityRole="header" style={styles.title}>Bienvenue !</Text>
      <Text style={styles.subtitle}>Connectez-vous pour continuer</Text>

      {error ? (
        <View accessibilityLiveRegion="polite" style={styles.banner}>
          <Ionicons name="alert-circle" size={18} color={p.danger} />
          <Text style={styles.bannerText}>{error}</Text>
        </View>
      ) : null}

      <View style={fieldStyle("email")}>
        <Ionicons name="mail-outline" size={19} color={p.primary} />
        <TextInput
          value={email}
          onChangeText={(v) => { setEmail(v); if (error) setError(null); }}
          onFocus={() => setFocus("email")}
          onBlur={() => setFocus(null)}
          placeholder="Adresse e-mail"
          placeholderTextColor={p.textMuted}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          textContentType="emailAddress"
          autoComplete="email"
          returnKeyType="next"
          editable={!loading}
          onSubmitEditing={() => passwordInputRef.current?.focus()}
          style={styles.input}
        />
      </View>

      <View style={fieldStyle("password")}>
        <Ionicons name="lock-closed-outline" size={19} color={p.primary} />
        <TextInput
          ref={passwordInputRef}
          value={password}
          onChangeText={(v) => { setPassword(v); if (error) setError(null); }}
          onFocus={() => setFocus("password")}
          onBlur={() => setFocus(null)}
          placeholder="Mot de passe"
          placeholderTextColor={p.textMuted}
          secureTextEntry={!showPassword}
          textContentType="password"
          autoComplete="password"
          returnKeyType="done"
          editable={!loading}
          onSubmitEditing={handleLogin}
          style={styles.input}
        />
        <Pressable accessibilityRole="button" accessibilityLabel={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"} onPress={() => setShowPassword((c) => !c)} hitSlop={10}>
          <Text style={styles.showText}>{showPassword ? "MASQUER" : "AFFICHER"}</Text>
        </Pressable>
      </View>

      <Pressable accessibilityRole="button" onPress={openForgot} style={styles.forgot}>
        <Text style={styles.forgotText}>Mot de passe oublié ?</Text>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        onPress={handleLogin}
        disabled={loading}
        style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.9 }, loading && { opacity: 0.85 }]}
      >
        <Text style={styles.primaryText}>{loading ? "Connexion…" : "Se connecter  →"}</Text>
      </Pressable>

      <View style={styles.sepRow}>
        <View style={styles.sepLine} />
        <Text style={styles.sepText}>ou</Text>
        <View style={styles.sepLine} />
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={handleGoogleLogin}
        disabled={loading}
        style={({ pressed }) => [styles.googleBtn, pressed && { opacity: 0.9 }, loading && { opacity: 0.6 }]}
      >
        <GoogleMark />
        <Text style={styles.googleText}>Continuer avec Google</Text>
      </Pressable>

      <View style={styles.registerRow}>
        <Text style={styles.registerText}>Pas encore de compte ?</Text>
        <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: "/register", params: { returnTo: authReturnPath(returnTo) } })}>
          <Text style={styles.registerLink}>Créer un compte</Text>
        </Pressable>
      </View>
    </View>
  );

  const footer = (
    <View style={styles.footer}>
      <View style={styles.secure}>
        <Ionicons name="shield-checkmark-outline" size={15} color={p.textMuted} />
        <Text style={styles.footText}>Vos données sont sécurisées</Text>
      </View>
      <Text style={styles.footText}>Une app <Text style={styles.footBrand}>bnk+</Text></Text>
    </View>
  );

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safeArea}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.flex}>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.mobile, { paddingBottom: insets.bottom + 14 }]}>
              <View pointerEvents="none" style={styles.glowTop} />
              <View style={styles.brand}>
                <Logo variant="stacked" scale={0.8} tagline tone={p.scheme === "light" ? "ink" : "gold"} />
              </View>
              {formBlock}
              {footer}
            </ScrollView>
        </KeyboardAvoidingView>

        {sheet === "forgot" ? (
          <BottomSheet onClose={() => setSheet(null)}>
            <Text style={styles.sheetTitle}>Mot de passe oublié ?</Text>
            <Text style={styles.sheetText}>Saisissez votre adresse e-mail. Nous vous envoyons un lien pour choisir un nouveau mot de passe.</Text>
            <View style={[styles.field, styles.fieldFocus]}>
              <Ionicons name="mail-outline" size={19} color={p.primary} />
              <TextInput
                value={resetEmail}
                onChangeText={(v) => { setResetEmail(v); setResetMessage(null); }}
                placeholder="Adresse e-mail"
                placeholderTextColor={p.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                autoComplete="email"
                returnKeyType="send"
                onSubmitEditing={sendReset}
                style={styles.input}
              />
            </View>
            {resetMessage ? (
              <Text style={[styles.sheetMessage, { color: resetMessage.ok ? p.success : p.danger }]}>{resetMessage.text}</Text>
            ) : null}
            <Pressable accessibilityRole="button" onPress={sendReset} disabled={resetLoading} style={[styles.primaryBtn, resetLoading && { opacity: 0.8 }]}>
              <Text style={styles.primaryText}>{resetLoading ? "Envoi…" : "Envoyer le lien"}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => setSheet(null)} style={styles.sheetGhost}>
              <Text style={styles.sheetGhostText}>{resetMessage?.ok ? "Fermer" : "Annuler"}</Text>
            </Pressable>
          </BottomSheet>
        ) : null}

        {sheet === "google" ? (
          <BottomSheet onClose={() => setSheet(null)}>
            <Text style={styles.sheetTitle}>Google arrive bientôt</Text>
            <Text style={styles.sheetText}>La connexion Google sera disponible sur mobile dans une prochaine version. En attendant, utilisez votre adresse e-mail.</Text>
            <Pressable accessibilityRole="button" onPress={() => setSheet(null)} style={styles.primaryBtn}>
              <Text style={styles.primaryText}>Compris</Text>
            </Pressable>
          </BottomSheet>
        ) : null}
      </SafeAreaView>
      {postLoginSplashVisible && user ? (
        <View style={styles.splashOverlay}>
          <Image source={splashImage} resizeMode="cover" style={styles.splashImage} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: p.background, flex: 1 },
  safeArea: { backgroundColor: p.background, flex: 1 },
  flex: { flex: 1 },
  mobile: { flexGrow: 1, paddingHorizontal: 26, paddingTop: 12, maxWidth: 560, width: "100%", alignSelf: "center" },
  glowTop: { position: "absolute", top: -120, alignSelf: "center", width: 460, height: 360, borderRadius: 230, backgroundColor: p.primary, opacity: p.scheme === "light" ? 0.07 : 0.08 },
  brand: { alignItems: "center", marginTop: 14, marginBottom: 20 },
  form: { gap: 12 },
  title: { color: p.text, fontFamily: SERIF, fontSize: 32, fontWeight: "400", letterSpacing: -0.5 },
  subtitle: { color: p.textSecondary, fontSize: 15, marginTop: -6, marginBottom: 2 },
  banner: { alignItems: "flex-start", backgroundColor: p.dangerContainer, borderColor: p.danger, borderRadius: 14, borderWidth: 1, flexDirection: "row", gap: 10, padding: 12 },
  bannerText: { color: p.danger, flex: 1, fontSize: 13.5, fontWeight: "600", lineHeight: 19 },
  field: { alignItems: "center", backgroundColor: p.surface, borderColor: p.border, borderRadius: 16, borderWidth: 1.5, flexDirection: "row", gap: 10, minHeight: 54, paddingHorizontal: 14 },
  fieldFocus: { borderColor: p.primary },
  fieldError: { borderColor: p.danger },
  input: { color: p.text, flex: 1, minWidth: 0, fontSize: 16, paddingVertical: 12, ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : null) },
  showText: { color: p.primary, fontSize: 12, fontWeight: "800", letterSpacing: 1 },
  forgot: { alignSelf: "flex-end", paddingVertical: 2 },
  forgotText: { color: p.primary, fontSize: 13.5, fontWeight: "700" },
  primaryBtn: { alignItems: "center", backgroundColor: p.primary, borderRadius: 16, justifyContent: "center", minHeight: 54 },
  primaryText: { color: p.primaryText, fontSize: 16, fontWeight: "800" },
  sepRow: { alignItems: "center", flexDirection: "row", gap: 12 },
  sepLine: { backgroundColor: p.border, flex: 1, height: 1 },
  sepText: { color: p.textMuted, fontSize: 12, letterSpacing: 1.4, textTransform: "uppercase" },
  googleBtn: { alignItems: "center", backgroundColor: p.surface, borderColor: p.border, borderRadius: 16, borderWidth: 1.5, flexDirection: "row", gap: 10, justifyContent: "center", minHeight: 54 },
  googleText: { color: p.text, fontSize: 15.5, fontWeight: "700" },
  registerRow: { alignItems: "center", flexDirection: "row", gap: 6, justifyContent: "center", paddingTop: 4 },
  registerText: { color: p.textSecondary, fontSize: 14 },
  registerLink: { color: p.primary, fontSize: 14, fontWeight: "800" },
  footer: { alignItems: "center", borderTopColor: p.border, borderTopWidth: 1, flexDirection: "row", justifyContent: "space-between", marginTop: "auto", paddingTop: 12, marginBottom: 4 },
  secure: { alignItems: "center", flexDirection: "row", gap: 6 },
  footText: { color: p.textMuted, fontSize: 12 },
  footBrand: { color: p.text, fontWeight: "800" },
  sheetLayer: { ...StyleSheet.absoluteFillObject, justifyContent: "flex-end", zIndex: 10 },
  dim: { ...StyleSheet.absoluteFillObject, backgroundColor: p.scrim },
  sheet: { alignSelf: "center", backgroundColor: p.background, borderColor: p.border, borderTopLeftRadius: 26, borderTopRightRadius: 26, borderTopWidth: 1, gap: 12, maxWidth: 560, paddingBottom: 28, paddingHorizontal: 24, paddingTop: 12, width: "100%" },
  grab: { alignSelf: "center", backgroundColor: p.border, borderRadius: 3, height: 5, marginBottom: 4, width: 44 },
  sheetTitle: { color: p.text, fontFamily: SERIF, fontSize: 23, fontWeight: "400" },
  sheetText: { color: p.textSecondary, fontSize: 14.5, lineHeight: 21 },
  sheetMessage: { fontSize: 13.5, fontWeight: "600", lineHeight: 19 },
  sheetGhost: { alignItems: "center", justifyContent: "center", minHeight: 40 },
  sheetGhostText: { color: p.textSecondary, fontSize: 15, fontWeight: "700" },
  splashOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: p.background, zIndex: 20 },
  splashImage: { height: "100%", width: "100%" },
});
