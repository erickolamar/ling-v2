import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
    Alert,
    Image,
    ImageBackground,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    StyleSheet,
    Text,
    TextInput,
    View,
    useWindowDimensions,
} from "react-native";
import {
    SafeAreaView,
    useSafeAreaInsets,
} from "react-native-safe-area-context";
import {
    Defs,
    Path,
    Rect,
    Stop,
    Svg,
    LinearGradient as SvgLinearGradient,
} from "react-native-svg";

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

const backgroundImage = require("../assets/images/fond-ling.jpg");
const logoImage = require("../assets/images/logo-ling-crop.png");
const splashImage = require("../assets/images/splash_ling.gif");

function GoogleMark() {
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24">
      <Path
        d="M12 3.5a8.5 8.5 0 0 1 6 2.4l-2.3 2.3A5.2 5.2 0 0 0 12 7.2a4.8 4.8 0 0 0-4.6 3.4H3.8C4.8 6.5 8.1 3.5 12 3.5Z"
        fill={activePalette.danger}/>
      <Path
        d="M7.2 12c0 .5.1 1 .2 1.4H3.8A8.4 8.4 0 0 1 3.5 12c0-.5 0-1 .1-1.4h3.8c-.1.4-.2.9-.2 1.4Z"
        fill={activePalette.gold}/>
      <Path
        d="M7.4 13.4A4.8 4.8 0 0 0 12 16.8a5.2 5.2 0 0 0 3.4-1.3l2.7 2.1A8.5 8.5 0 0 1 12 20.5c-3.9 0-7.2-3-8.2-7.1h3.6Z"
        fill={activePalette.success}/>
      <Path
        d="M21 12.1c0-.7-.1-1.3-.2-1.9H12v3.6h5a4.9 4.9 0 0 1-2.1 2.7l2.7 2.1A8.4 8.4 0 0 0 21 12.1Z"
        fill={activePalette.info}/>
    </Svg>
  );
}

export default function LoginScreen() {
  const router = useRouter();
  const { returnTo } = useLocalSearchParams<{ returnTo?: string }>();
  const { beginPostLoginSplash, endPostLoginSplash, postLoginSplashVisible, user } =
    useAuth();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const passwordInputRef = useRef<TextInput>(null);
  const splashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);

  const horizontalPadding = Math.round(
    Math.min(Math.max(width * 0.08, 34), 46),
  );
  const heroHeight = Math.round(height * 0.32);
  const heroLogoWidth = Math.min(200, Math.round(width * 0.52));
  const heroLogoHeight = Math.round((heroLogoWidth * 345) / 664);
  const heroTopSpacing = width >= 700 ? 18 : 24;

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
      Alert.alert("Configuration manquante", configurationError);
      return;
    }

    if (!email.trim() || !password) {
      Alert.alert(
        "Validation",
        "Renseignez votre adresse e-mail et votre mot de passe.",
      );
      return;
    }

    try {
      beginPostLoginSplash();
      setLoading(true);
      await loginWithEmail(email, password);
    } catch (error) {
      endPostLoginSplash();
      logAppError("LoginScreen.handleLogin", error);
      Alert.alert(
        "Connexion impossible",
        error instanceof Error
          ? error.message
          : "Veuillez verifier vos identifiants.",
      );
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    const configurationError = getFirebaseConfigurationErrorMessage();
    if (configurationError) {
      Alert.alert("Configuration manquante", configurationError);
      return;
    }

    if (!email.trim()) {
      Alert.alert("Validation", "Renseignez votre adresse e-mail.");
      return;
    }

    try {
      setResetLoading(true);
      await sendPasswordResetLink(email.trim());
      Alert.alert(
        "Email envoyé",
        "Si cette adresse existe, un lien de réinitialisation a été envoyé.",
      );
    } catch (error) {
      logAppError("LoginScreen.handleForgotPassword", error);
      Alert.alert(
        "Impossible d'envoyer le lien",
        error instanceof Error ? error.message : "Veuillez reessayer.",
      );
    } finally {
      setResetLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    if (!GOOGLE_LOGIN_AVAILABLE) {
      Alert.alert(
        "Connexion Google",
        "La connexion Google arrive bientôt sur mobile. En attendant, utilisez votre adresse e-mail.",
      );
      return;
    }

    const configurationError = getFirebaseConfigurationErrorMessage();
    if (configurationError) {
      Alert.alert("Configuration manquante", configurationError);
      return;
    }

    try {
      beginPostLoginSplash();
      setLoading(true);
      await loginWithGoogle();
    } catch (error) {
      endPostLoginSplash();
      const message = googleLoginErrorMessage(error);
      if (message) {
        logAppError("LoginScreen.handleGoogleLogin", error);
        Alert.alert("Connexion Google impossible", message);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safeArea}>
      <ImageBackground
        source={backgroundImage}
        resizeMode="cover"
        style={styles.background}
      >
        <View pointerEvents="none" style={styles.premiumOverlay} />
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={styles.keyboardAvoiding}
        >
          <View style={styles.page}>
            <View
              style={[
                styles.heroArea,
                { height: heroHeight, paddingTop: heroTopSpacing },
              ]}
            >
              <Image
                source={logoImage}
                resizeMode="contain"
                style={[styles.heroLogo, { height: heroLogoHeight, width: heroLogoWidth }]}
              />
            </View>

            <View
              style={[
                styles.panel,
                {
                  paddingHorizontal: horizontalPadding,
                  paddingBottom: insets.bottom + 14,
                },
              ]}
            >
              <View style={styles.formBlock}>
                <View style={styles.headingBlock}>
                  <Text style={styles.title}>Bienvenue !</Text>
                  <Text style={styles.subtitle}>
                    Connectez-vous pour continuer
                  </Text>
                </View>

                <View style={styles.fieldsBlock}>
                  <View style={styles.inputField}>
                    <Ionicons
                      name="mail-outline"
                      size={18}
                      color={stylesVars.icon}
                      style={styles.leftIcon}
                    />
                    <TextInput
                      value={email}
                      onChangeText={setEmail}
                      placeholder="Adresse e-mail"
                      placeholderTextColor={stylesVars.placeholder}
                      autoCapitalize="none"
                      autoCorrect={false}
                      keyboardType="email-address"
                      textContentType="emailAddress"
                      autoComplete="email"
                      returnKeyType="next"
                      onSubmitEditing={() => passwordInputRef.current?.focus()}
                      style={styles.textInput}
                    />
                  </View>

                  <View style={styles.inputField}>
                    <Ionicons
                      name="lock-closed-outline"
                      size={18}
                      color={stylesVars.icon}
                      style={styles.leftIcon}
                    />
                    <TextInput
                      ref={passwordInputRef}
                      value={password}
                      onChangeText={setPassword}
                      placeholder="Mot de passe"
                      placeholderTextColor={stylesVars.placeholder}
                      secureTextEntry={!showPassword}
                      textContentType="password"
                      autoComplete="password"
                      returnKeyType="done"
                      onSubmitEditing={handleLogin}
                      style={[styles.textInput, styles.passwordInput]}
                    />
                    <Pressable
                      onPress={() => setShowPassword((current) => !current)}
                      hitSlop={10}
                      style={styles.eyeButton}
                    >
                      <Ionicons
                        name={showPassword ? "eye-off-outline" : "eye-outline"}
                        size={20}
                        color={stylesVars.eye}
                      />
                    </Pressable>
                  </View>
                </View>

                <Pressable
                  onPress={handleForgotPassword}
                  disabled={resetLoading}
                  style={styles.forgotButton}
                >
                  <Text
                    style={[
                      styles.forgotText,
                      resetLoading && styles.disabledText,
                    ]}
                  >
                    Mot de passe oublié ?
                  </Text>
                </Pressable>

                <Pressable
                  onPress={handleLogin}
                  disabled={loading}
                  style={[styles.loginButton, loading && styles.buttonDisabled]}
                >
                  <Svg
                    pointerEvents="none"
                    width="100%"
                    height="100%"
                    viewBox="0 0 100 52"
                    preserveAspectRatio="none"
                    style={styles.loginButtonBackground}
                  >
                    <Defs>
                      <SvgLinearGradient
                        id="login-gradient"
                        x1="0%"
                        y1="50%"
                        x2="100%"
                        y2="50%"
                      >
                        <Stop offset="0%" stopColor="#F8D88E" />
                        <Stop offset="100%" stopColor="#F1C777" />
                      </SvgLinearGradient>
                    </Defs>
                    <Rect
                      x="0"
                      y="0"
                      width="100"
                      height="52"
                      rx="0"
                      fill="url(#login-gradient)"
                    />
                  </Svg>

                  <Text style={styles.loginButtonText}>
                    {loading ? "Connexion..." : "Se connecter"}
                  </Text>
                  <View style={styles.loginArrow}>
                    <Ionicons name="arrow-forward" size={24} color={activePalette.primaryText}/>
                  </View>
                </Pressable>

                <View style={styles.separatorRow}>
                  <View style={styles.separatorLine} />
                  <Text style={styles.separatorText}>ou</Text>
                  <View style={styles.separatorLine} />
                </View>

                <Pressable
                  onPress={handleGoogleLogin}
                  disabled={loading}
                  style={[styles.googleButton, loading && { opacity: 0.6 }]}
                >
                  <View style={styles.googleIconWrap}>
                    <GoogleMark />
                  </View>
                  <Text style={styles.googleButtonText}>
                    Continuer avec Google
                  </Text>
                </Pressable>

                <View style={styles.registerRow}>
                  <Text style={styles.registerText}>
                    Pas encore de compte ?
                  </Text>
                  <Pressable onPress={() => router.push({pathname:'/register',params:{returnTo:authReturnPath(returnTo)}})}>
                    <Text style={styles.registerLink}>Créer un compte</Text>
                  </Pressable>
                </View>
              </View>

              <View style={styles.footerBlock}>
                <View style={styles.footerDivider} />
                <View style={styles.securityRow}>
                  <Ionicons name="shield-checkmark" size={18} color={activePalette.gold}/>
                  <Text style={styles.securityText}>
                    Vos données sont sécurisées
                  </Text>
                </View>
              </View>
            </View>
          </View>
        </KeyboardAvoidingView>
      </ImageBackground>
      </SafeAreaView>
      {postLoginSplashVisible && user ? (
        <View style={styles.splashOverlay}>
          <Image
            source={splashImage}
            resizeMode="cover"
            style={styles.splashImage}
          />
        </View>
      ) : null}
    </View>
  );
}

const stylesVars = {
  background: activePalette.background,
  field: "rgba(12, 32, 48, 0.78)",
  fieldBorder: "rgba(241, 199, 119, 0.24)",
  fieldText: "#F6F5F1",
  placeholder: "rgba(198, 208, 218, 0.62)",
  icon: "#F1C777",
  eye: "rgba(198, 208, 218, 0.78)",
  accent: activePalette.gold,
  secondary: "rgba(198, 208, 218, 0.78)",
  muter: "rgba(198, 208, 218, 0.55)",
};

const styles = StyleSheet.create({
  root: {
    backgroundColor: stylesVars.background,
    flex: 1,
  },
  safeArea: {
    backgroundColor: stylesVars.background,
    flex: 1,
  },
  background: {
    backgroundColor: stylesVars.background,
    flex: 1,
  },
  premiumOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(3, 18, 31, 0.82)",
  },
  keyboardAvoiding: {
    flex: 1,
  },
  page: {
    flex: 1,
  },
  heroArea: {
    alignItems: "center",
    justifyContent: "flex-start",
    overflow: "hidden",
    width: "100%",
  },
  heroLogo: {
    alignSelf: "center",
  },
  panel: {
    flex: 1,
    justifyContent: "space-between",
  },
  formBlock: {
    alignSelf: 'center',
    gap: 12,
    maxWidth: 430,
    width: '100%',
  },
  headingBlock: {
    gap: 3,
    paddingBottom: 0,
  },
  title: {
    color: activePalette.text,
    fontSize: 24,
    fontWeight: "700",
    letterSpacing: -0.3,
  },
  subtitle: {
    color: stylesVars.secondary,
    fontSize: 15,
    fontWeight: "400",
  },
  fieldsBlock: {
    gap: 10,
  },
  inputField: {
    alignItems: "center",
    backgroundColor: stylesVars.field,
    borderColor: stylesVars.fieldBorder,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    minHeight: 50,
    paddingHorizontal: 14,
  },
  leftIcon: {
    marginRight: 12,
  },
  textInput: {
    color: stylesVars.fieldText,
    flex: 1,
    fontSize: 16,
    paddingVertical: 0,
  },
  passwordInput: {
    paddingRight: 10,
  },
  eyeButton: {
    alignItems: "center",
    height: 44,
    justifyContent: "center",
    width: 34,
  },
  forgotButton: {
    alignSelf: "flex-end",
  },
  forgotText: {
    color: stylesVars.accent,
    fontSize: 14,
    fontWeight: "500",
  },
  disabledText: {
    opacity: 0.7,
  },
  loginButton: {
    alignItems: "center",
    borderColor: "rgba(241, 199, 119, 0.58)",
    borderRadius: 14,
    borderWidth: 1,
    height: 52,
    justifyContent: "center",
    backgroundColor: activePalette.gold,
    overflow: "hidden",
    position: "relative",
  },
  loginButtonBackground: {
    ...StyleSheet.absoluteFillObject,
  },
  buttonDisabled: {
    opacity: 0.72,
  },
  loginButtonText: {
    color: activePalette.primaryText,
    fontSize: 17,
    fontWeight: "700",
    letterSpacing: 0.2,
    textAlign: "center",
    zIndex: 1,
  },
  loginArrow: {
    position: "absolute",
    right: 18,
    top: "50%",
    marginTop: -12,
    zIndex: 1,
  },
  splashOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: stylesVars.background,
    zIndex: 20,
  },
  splashImage: {
    height: "100%",
    width: "100%",
  },
  separatorRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
    paddingVertical: 2,
  },
  separatorLine: {
    backgroundColor: "rgba(214, 228, 220, 0.2)",
    flex: 1,
    height: 1,
  },
  separatorText: {
    color: stylesVars.muter,
    fontSize: 14,
    fontWeight: "500",
    letterSpacing: 0.3,
  },
  googleButton: {
    alignItems: "center",
    backgroundColor: "rgba(5, 30, 27, 0.46)",
    borderColor: "rgba(241, 199, 119, 0.42)",
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    gap: 12,
    minHeight: 52,
    paddingHorizontal: 18,
  },
  googleIconWrap: {
    alignItems: "center",
    justifyContent: "center",
    width: 26,
  },
  googleButtonText: {
    color: activePalette.text,
    fontSize: 16,
    fontWeight: "500",
  },
  registerRow: {
    alignItems: "center",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    justifyContent: "center",
    paddingTop: 2,
  },
  registerText: {
    color: stylesVars.muter,
    fontSize: 15,
  },
  registerLink: {
    color: stylesVars.accent,
    fontSize: 15,
    fontWeight: "600",
  },
  footerBlock: {
    gap: 12,
    paddingTop: 12,
  },
  footerDivider: {
    backgroundColor: activePalette.surfaceSecondary,
    height: StyleSheet.hairlineWidth,
    width: "100%",
  },
  securityRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "center",
    gap: 8,
  },
  securityText: {
    color: "rgba(219, 228, 223, 0.74)",
    fontSize: 14,
    fontWeight: "500",
  },
});
