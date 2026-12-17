import { useRouter,useLocalSearchParams } from "expo-router";
import {authReturnPath} from '@/utils/authReturn';
import { useState } from "react";
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { AlivePressable as Pressable } from '@/components/kit/Alive';
import { SafeAreaView } from "react-native-safe-area-context";

import { getFirebaseConfigurationErrorMessage } from "@/firebaseConfig";
import { FormField } from "@/components/FormField";
import { registerWithEmail } from "@/services/authService";
import { logAppError } from "@/utils/logger";
import { radii, shadow, spacing } from "@/utils/theme";

import { activePalette } from '@/utils/activePalette';
export default function RegisterScreen() {
  const router = useRouter();
  const {returnTo}=useLocalSearchParams<{returnTo?:string}>();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleRegister = async () => {
    const configurationError = getFirebaseConfigurationErrorMessage();
    if (configurationError) {
      Alert.alert("Configuration manquante", configurationError);
      return;
    }

    if (!email.trim() || !password || !confirmPassword) {
      Alert.alert("Validation", "Renseignez tous les champs.");
      return;
    }

    if (password !== confirmPassword) {
      Alert.alert("Validation", "Les mots de passe ne correspondent pas.");
      return;
    }

    if (password.length < 6) {
      Alert.alert(
        "Validation",
        "Le mot de passe doit contenir au moins 6 caracteres.",
      );
      return;
    }

    try {
      setLoading(true);
      await registerWithEmail(email, password);
      router.replace(authReturnPath(returnTo) as never);
    } catch (error) {
      logAppError("RegisterScreen.handleRegister", error);
      Alert.alert(
        "Inscription impossible",
        error instanceof Error ? error.message : "Veuillez reessayer.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.background}>
        <View style={styles.topGlow} />
        <View style={styles.bottomGlow} />

        <ScrollView
          automaticallyAdjustKeyboardInsets
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.hero}>
            {/*
            <View style={styles.logoFrame}>
              <Image source={require('@/assets/images/icon.png')} style={styles.logo} resizeMode="contain" />
            </View>
            */}
            <Text style={styles.eyebrow}>Creation de compte</Text>
            <Text style={styles.title}>Creez votre acces prive a Ling.</Text>
            <Text style={styles.subtitle}>
              Votre compte isole automatiquement vos taches, vos executions et
              vos groupes.
            </Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Inscription</Text>
            <FormField
              label="Email"
              placeholder="vous@exemple.com"
              autoCapitalize="none"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
            />
            <FormField
              label="Mot de passe"
              placeholder="Au moins 6 caracteres"
              secureTextEntry
              value={password}
              onChangeText={setPassword}
            />
            <FormField
              label="Confirmer le mot de passe"
              placeholder="Retapez le mot de passe"
              secureTextEntry
              value={confirmPassword}
              onChangeText={setConfirmPassword}
            />
            <Pressable
              onPress={handleRegister}
              disabled={loading}
              style={[styles.button, loading && styles.buttonDisabled]}
            >
              <Text style={styles.buttonText}>
                {loading ? "Creation..." : "Creer un compte"}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => router.replace({pathname:'/login',params:{returnTo:authReturnPath(returnTo)}})}
              style={styles.link}
            >
              <Text style={styles.linkText}>
                Vous avez deja un compte ? Se connecter
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: activePalette.surface, flex: 1 },
  background: { backgroundColor: activePalette.surface, flex: 1, overflow: "hidden" },
  topGlow: {
    backgroundColor: "rgba(224, 186, 92, 0.18)",
    borderRadius: 220,
    height: 320,
    position: "absolute",
    right: -90,
    top: -70,
    width: 320,
  },
  bottomGlow: {
    backgroundColor: "rgba(224, 186, 92, 0.12)",
    borderRadius: 260,
    bottom: -120,
    height: 300,
    left: -80,
    position: "absolute",
    width: 300,
  },
  content: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xl,
  },
  hero: { alignItems: "center", gap: spacing.sm, marginBottom: spacing.xl },
  logoFrame: {
    alignItems: "center",
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: "rgba(228, 193, 103, 0.28)",
    borderRadius: 36,
    borderWidth: 1,
    height: 132,
    justifyContent: "center",
    marginBottom: spacing.sm,
    padding: spacing.md,
    width: 132,
  },
  logo: { height: 104, width: 104 },
  eyebrow: {
    color: activePalette.gold,
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 2.2,
    textTransform: "uppercase",
  },
  title: {
    color: activePalette.text,
    fontSize: 30,
    fontWeight: "900",
    lineHeight: 36,
    textAlign: "center",
  },
  subtitle: {
    color: activePalette.textSecondary,
    fontSize: 16,
    lineHeight: 24,
    textAlign: "center",
  },
  card: {
    backgroundColor: activePalette.surfaceSecondary,
    borderColor: "rgba(228, 193, 103, 0.22)",
    borderRadius: radii.xl,
    borderWidth: 1,
    gap: spacing.md,
    padding: spacing.xl,
    ...shadow.card,
  },
  cardTitle: { color: activePalette.primaryText, fontSize: 21, fontWeight: "800" },
  button: {
    alignItems: "center",
    backgroundColor: activePalette.gold,
    borderRadius: radii.md,
    justifyContent: "center",
    minHeight: 50,
    paddingHorizontal: spacing.md,
  },
  buttonDisabled: { opacity: 0.7 },
  buttonText: { color: activePalette.primaryText, fontSize: 16, fontWeight: "800" },
  link: { alignItems: "center", paddingTop: spacing.xs },
  linkText: { color: activePalette.gold, fontSize: 15, fontWeight: "700" },
});
