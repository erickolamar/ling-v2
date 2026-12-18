import '@/utils/largeText';
import { LingFicheHost } from '@/components/LingFicheSheet';
import { NativeToolOptions } from '@/components/NativeToolOptions';
import { AddLingOverlay } from '@/components/AddLingOverlay';
import { FloatingChrono } from '@/components/FloatingChrono';
import { DefaultTheme, ThemeProvider } from "@react-navigation/native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useFonts } from "expo-font";
import { Stack, useGlobalSearchParams, usePathname, useRouter } from "expo-router";
import {authReturnPath,protectedReturnPath} from '@/utils/authReturn';
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { ONBOARDING_KEY } from "./Bienvenue";
import "react-native-reanimated";
import "@/utils/webAlert";

import { ActivityIndicator, Alert, StyleSheet, View } from "react-native";

import { LogoutIconButton } from "@/components/LogoutIconButton";
import { ErrorState } from "@/components/ErrorState";
import { SplashScreen } from "@/components/SplashScreen";
import { ScreenContainer } from "@/components/ScreenContainer";
import { AuthProvider, useAuth } from "@/providers/AuthProvider";
import { ThemeProvider as LingThemeProvider } from "@/providers/ThemeProvider";
import { logoutCurrentUser } from "@/services/authService";
import { logAppError } from "@/utils/logger";
import { activePalette } from "@/utils/activePalette";
import { isAppReady, markAppReady, resetAppReady, subscribeAppReady } from "@/utils/appReady";

const navigationTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: activePalette.background,
    card: activePalette.background,
    border: activePalette.border,
    primary: activePalette.primary,
    text: activePalette.text,
  },
};

export const unstable_settings = {
  initialRouteName: "login",
};

export default function RootLayout() {
  const [fontsLoaded, fontsError] = useFonts(Ionicons.font);

  if (!fontsLoaded && !fontsError) {
    return <SplashScreen />;
  }

  return (
    <AuthProvider>
      <LingThemeProvider>
        <ThemeProvider value={navigationTheme}>
          <StatusBar style={activePalette.scheme === "light" ? "dark" : "light"} />
          <RootNavigator />
        </ThemeProvider>
      </LingThemeProvider>
    </AuthProvider>
  );
}

function RootNavigator() {
  const {
    configurationError,
    endPostLoginSplash,
    loading,
    postLoginSplashVisible,
    user,
  } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams=useGlobalSearchParams();
  const loginDestination=authReturnPath(searchParams.returnTo);
  const requestedDestination=protectedReturnPath(pathname,searchParams);
  const [appReady, setAppReady] = useState(isAppReady());
  const [onboarded, setOnboarded] = useState<boolean | null>(null);

  const handleLogout = async () => {
    try {
      await logoutCurrentUser();
    } catch (error) {
      logAppError("RootLayout.handleLogout", error);
      Alert.alert(
        "Erreur",
        error instanceof Error ? error.message : "Deconnexion impossible.",
      );
    }
  };

  useEffect(() => {
    if (loading || configurationError) return;

    const onAuthScreen = pathname === "/login" || pathname === "/register";

    if (!user && !onAuthScreen && pathname!=="/GroupInviteScreen" && pathname!=="/DevisScreen" && pathname!=="/GroupFollowDemo" && pathname!=="/DesignKit" && pathname!=="/LingDashboardDemo" && pathname!=="/Bienvenue") {
      router.replace({pathname:'/login',params:{returnTo:requestedDestination}});
      return;
    }

    if (user && onAuthScreen && !postLoginSplashVisible) {
      router.replace(loginDestination as never);
    }
  }, [
    configurationError,
    loginDestination,
    requestedDestination,
    endPostLoginSplash,
    loading,
    pathname,
    postLoginSplashVisible,
    router,
    user,
  ]);

  useEffect(() => {
    if (!user) { setOnboarded(null); return undefined; }
    let alive = true;
    AsyncStorage.getItem(ONBOARDING_KEY + ":" + user.uid)
      .then((value) => { if (alive) setOnboarded(value === "done"); })
      .catch(() => { if (alive) setOnboarded(true); });
    return () => { alive = false; };
  }, [user]);

  useEffect(() => {
    if (!user || onboarded !== false || postLoginSplashVisible) return;
    if (pathname === "/Bienvenue" || pathname === "/login" || pathname === "/register" || pathname === "/GroupInviteScreen" || pathname === "/DevisScreen") return;
    // L'écran Bienvenue écrit « done » dans le stockage sans prévenir cet état :
    // on relit le stockage avant de rediriger, sinon l'utilisateur reboucle sur Bienvenue.
    let alive = true;
    AsyncStorage.getItem(ONBOARDING_KEY + ":" + user.uid)
      .then((value) => {
        if (!alive) return;
        if (value === "done") {
          setOnboarded(true);
          return;
        }
        router.replace("/Bienvenue" as never);
      })
      .catch(() => { if (alive) setOnboarded(true); });
    return () => { alive = false; };
  }, [onboarded, pathname, postLoginSplashVisible, router, user]);

  useEffect(() => {
    const unsubscribe = subscribeAppReady(() => setAppReady(isAppReady()));
    return () => {
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    resetAppReady();
    setAppReady(false);
  }, [user?.uid]);

  useEffect(() => {
    if (postLoginSplashVisible && appReady) {
      endPostLoginSplash();
    }
  }, [appReady, endPostLoginSplash, postLoginSplashVisible]);

  useEffect(() => {
    if (!user || appReady) return undefined;
    const timer = setTimeout(() => {
      markAppReady();
      setAppReady(true);
      endPostLoginSplash();
    }, 12000);
    return () => clearTimeout(timer);
  }, [appReady, endPostLoginSplash, user]);

  if (loading) {
    return <SplashScreen />;
  }

  if (configurationError) {
    return (
      <ScreenContainer>
        <ErrorState
          title="Configuration Firebase manquante"
          description={`${configurationError} Ajoutez les variables EXPO_PUBLIC_FIREBASE_* dans l'environnement EAS avant de regenerer l'APK.`}
        />
      </ScreenContainer>
    );
  }

  return (
    <>
    <NativeToolOptions />
    <Stack
      screenOptions={{
        headerTintColor: activePalette.text,
        headerStyle: { backgroundColor: activePalette.background },
        headerShadowVisible: false,
        headerTitleStyle: { color: activePalette.text },
        contentStyle: { backgroundColor: activePalette.background },
        headerRight: () => <LogoutIconButton onPress={handleLogout} />,
      }}
    >
      <Stack.Screen name="login" options={{ headerShown: false }} />
      <Stack.Screen name="register" options={{ headerShown: false }} />
      <Stack.Screen name="Bienvenue" options={{ headerShown: false, gestureEnabled: false }} />
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen
        name="Parameters"
        options={{ title: "Parameters", presentation: "modal" }}
      />
      <Stack.Screen
        name="TaskDetailParamScreen"
        options={{ title: "Detail de la tache" }}
      />
      <Stack.Screen name="RechuteScreen" options={{ headerShown: false }} />
      <Stack.Screen name="LingCalendarScreen" options={{ headerShown: false }} />
      <Stack.Screen name="LingDashboardScreen" options={{ headerShown: false }} />
      <Stack.Screen name="DevisScreen" options={{ headerShown: false }} />
      <Stack.Screen name="QuickDirectScreen" options={{ headerShown: false }} />
      <Stack.Screen name="QuickLegacyScreen" options={{ headerShown: false }} />
      <Stack.Screen name="QuickToolsScreen" options={{ headerShown: false }} />
      <Stack.Screen name="QuickExecutionScreen" options={{ headerShown: false }} />
      <Stack.Screen name="LingWizardScreen" options={{ headerShown: false }} />
      <Stack.Screen name="NiveauAffichage" options={{ headerShown: false, gestureEnabled: false, presentation: 'transparentModal', animation: 'fade' }} />
      <Stack.Screen name="NouvelleLing" options={{ headerShown: false, presentation: 'transparentModal', animation: 'fade' }} />
      <Stack.Screen name="EngagementPlanScreen" options={{ headerShown: false }} />
      <Stack.Screen name="FriendsChallengeScreen" options={{ headerShown: false }} />
      <Stack.Screen name="LingReportsScreen" options={{ headerShown: false }} />
        <Stack.Screen name="ListCalculatedDetailScreen" options={{ headerShown: false }} />
        <Stack.Screen name="ListBudgetRevisionsScreen" options={{ headerShown: false }} />
        <Stack.Screen name="ListQuoteScreen" options={{ headerShown: false }} />
        <Stack.Screen name="CombinationStructureScreen" options={{ headerShown: false }} />
        <Stack.Screen name="ReformMigrationScreen" options={{ headerShown: false }} />
      <Stack.Screen name="ProgramCreateScreen" options={{ headerShown: false }} />
      <Stack.Screen name="ProgramSessionsScreen" options={{ headerShown: false }} />
      <Stack.Screen name="CounterExecutionScreen" options={{ headerShown: false }} />
      <Stack.Screen name="CombinedExecutionScreen" options={{ headerShown: false }} />
      <Stack.Screen name="CombinationWindowScreen" options={{ headerShown: false }} />
      <Stack.Screen name="CombinationHistoryScreen" options={{ headerShown: false }} />
      <Stack.Screen name="CounterSettingsScreen" options={{ headerShown: false }} />
      <Stack.Screen name="CountingListScreen" options={{ headerShown: false }} />
      <Stack.Screen name="CountingListSettingsScreen" options={{ headerShown: false }} />
        <Stack.Screen name="LingFinalReportScreen" options={{ headerShown: false }} />
        <Stack.Screen name="ProgramScreen" options={{ headerShown: false }} />
        <Stack.Screen name="FolderDetailScreen" options={{ headerShown: false }} />
        <Stack.Screen name="MedicationPlanScreen" options={{ headerShown: false }} />
      <Stack.Screen name="CombinationReportsScreen" options={{ headerShown: false }} />
      <Stack.Screen name="GroupsScreen" options={{ headerShown: false }} />
      <Stack.Screen name="GroupDetailScreen" options={{ headerShown: false }} />
      <Stack.Screen name="GroupReportsScreen" options={{ headerShown: false }} />
      <Stack.Screen name="GroupAttentionScreen" options={{ headerShown: false }} />
      <Stack.Screen name="GroupReportScreen" options={{ headerShown: false }} />
      <Stack.Screen name="GroupRankingScreen" options={{ headerShown: false }} />
      <Stack.Screen name="GroupExecutionScreen" options={{ headerShown: false }} />
      <Stack.Screen name="LingGroupScreen" options={{ headerShown: false }} />
      <Stack.Screen name="GroupMemberScreen" options={{ headerShown: false }} />
      <Stack.Screen name="GroupInviteScreen" options={{ headerShown: false }} />
      <Stack.Screen name="CombinationsScreen" options={{ headerShown: false }} />
      <Stack.Screen name="CombinationDetailScreen" options={{ headerShown: false }} />
      <Stack.Screen name="ValeurSimpleScreen" options={{ headerShown: false }} />
      <Stack.Screen name="ProgressList" options={{ title: "Progression" }} />
      <Stack.Screen name="IntervalExecutionScreen" options={{ headerShown: false }} />
      <Stack.Screen
        name="ChronometerScreen"
        options={{ title: "Chronomètre", headerShown: false }}
      />
      <Stack.Screen
        name="ChronocomptaScreen"
        options={{ title: "Chronocompta" }}
      />
      <Stack.Screen
        name="ChronocomptaScreenV2"
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="ChronocomptaReportScreen"
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="settings"
        options={{ headerShown: false }}
      />
      <Stack.Screen name="PointageScreen" options={{ title: "Pointage" }} />
      <Stack.Screen name="reportDetail" options={{ headerShown: false }} />
    </Stack>
    <LingFicheHost />
    <AddLingOverlay />
    <FloatingChrono />
    {user && postLoginSplashVisible && !appReady && (pathname === "/" || pathname.includes("journee")) ? (
      <View style={{ ...StyleSheet.absoluteFillObject, zIndex: 9999 }}>
        <SplashScreen />
      </View>
    ) : null}
    </>
  );
}
