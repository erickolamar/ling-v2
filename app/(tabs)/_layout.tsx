import { Ionicons } from "@expo/vector-icons";
import { AliveTabIcon } from '@/components/kit/Alive';
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Tabs, useRouter } from "expo-router";
import { LEVEL_CHOSEN_KEY } from "@/utils/trackingLevel";
import { useEffect, useState, type ComponentProps } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAuth } from "@/providers/AuthProvider";
import {
    isReportOpened,
    subscribeLingReports,
    subscribeOpenedReports,
    type LingReportItem,
} from "@/services/reportsInboxService";
import { logAppError } from "@/utils/logger";
import { activePalette } from "@/utils/activePalette";
import { Press } from "@/components/kit/Press";
import { cardLook } from "@/components/kit/elevation";

const colors = {
  background: activePalette.background,
  surface: activePalette.surface,
  text: activePalette.text,
  subtleText: activePalette.textSecondary,
  primary: activePalette.primary,
  border: activePalette.border,
};

type TabRouteName = "accueil" | "journee" | "focus" | "mesling" | "executions" | "reporting" | "profil";

type RouteTabItem = {
  kind: "route";
  name: TabRouteName;
  label: string;
  activeIcon: ComponentProps<typeof Ionicons>["name"];
  inactiveIcon: ComponentProps<typeof Ionicons>["name"];
};

type ActionTabItem = {
  kind: "action";
};

const TAB_ITEMS: readonly RouteTabItem[] = [
  {
    kind: "route",
    name: "accueil",
    label: "Accueil",
    activeIcon: "home",
    inactiveIcon: "home-outline",
  },
  {
    kind: "route",
    name: "journee",
    label: "Ma journée",
    activeIcon: "today",
    inactiveIcon: "today-outline",
  },
  {
    kind: "route",
    name: "mesling",
    label: "Mes Ling",
    activeIcon: "list",
    inactiveIcon: "list-outline",
  },
  {
    kind: "route",
    name: "executions",
    label: "Rapports",
    activeIcon: "document-text",
    inactiveIcon: "document-text-outline",
  },

];

export default function TabLayout() {
  const { loading: authLoading, user } = useAuth();
  const router = useRouter();
  // Une seule fois : « Comment voulez-vous suivre vos engagements ? »
  useEffect(() => {
    if (authLoading || !user) return;
    AsyncStorage.getItem(LEVEL_CHOSEN_KEY).then((v) => { if (!v) router.push("/NiveauAffichage" as never); }).catch(() => undefined);
  }, [authLoading, user, router]);
  const [reportsBadge, setReportsBadge] = useState<number | undefined>(
    undefined,
  );

  useEffect(() => {
    if (authLoading) return undefined;
    if (!user) {
      setReportsBadge(undefined);
      return undefined;
    }

    let reports: LingReportItem[] = [];

    const recomputeBadge = () => {
      const unreadCount = reports.filter(
        (item) => !isReportOpened(item.id),
      ).length;
      setReportsBadge(unreadCount > 0 ? unreadCount : undefined);
    };

    const stopReports = subscribeLingReports(
      (nextReports) => {
        reports = nextReports;
        recomputeBadge();
      },
      (serviceError) =>
        logAppError("TabLayout.subscribeLingReports", serviceError),
    );

    const stopOpenedReports = subscribeOpenedReports(recomputeBadge);

    return () => {
      stopReports();
      stopOpenedReports();
    };
  }, [authLoading, user]);

  return (
    <Tabs
      initialRouteName="accueil"
      tabBar={(props) => <BottomTabBar {...props} />}
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerShadowVisible: false,
        headerTintColor: colors.text,
        headerTitleStyle: { color: colors.text },
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      <Tabs.Screen
        name="mesling"
        options={{
          headerShown: false,
          title: "Mes Ling",
          tabBarIcon: ({ color, size, focused }) => (
            <AliveTabIcon name="list" size={size} color={color} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="accueil"
        options={{
          headerShown: false,
          title: "Accueil",
          tabBarIcon: ({ color, size, focused }) => (
            <AliveTabIcon name="home" size={size} color={color} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="journee"
        options={{
          headerShown: false,
          title: "Ma journée",
          tabBarIcon: ({ color, size, focused }) => (
            <AliveTabIcon name="today" size={size} color={color} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen name="focus" options={{ headerShown: false, title: "Focus" }} />
      <Tabs.Screen
        name="executions"
        options={{
          headerShown: false,
          title: "Rapports",
          tabBarBadge: reportsBadge,
          tabBarIcon: ({ color, size, focused }) => (
            <AliveTabIcon name="document-text" size={size} color={color} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="index"
        options={{
          href: null,
          tabBarIcon: ({ color, size, focused }) => (
            <AliveTabIcon name="people-outline" size={size} color={color} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="reporting"
        options={{
          headerShown: false,
          title: "Statistiques",
          tabBarIcon: ({ color, size, focused }) => (
            <AliveTabIcon name="bar-chart" size={size} color={color} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="profil"
        options={{
          headerShown: false,
          title: "Profil",
          tabBarIcon: ({ color, size, focused }) => (
            <AliveTabIcon name="person-outline" size={size} color={color} focused={focused} />
          ),
        }}
      />
    </Tabs>
  );
}

function BottomTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const currentRouteName = state.routes[state.index]?.name;
  const visibleItems = TAB_ITEMS.filter(
    (item): item is RouteTabItem => item.kind === "route",
  );

  return (
    <View
      style={[
        styles.tabBarContainer,
        { paddingBottom: Math.max(insets.bottom, 8) },
      ]}
    >
      <View style={styles.tabBarShell}>
        {visibleItems.map((item) => (
          <TabBarItem
            key={item.name}
            active={currentRouteName === item.name}
            badge={getTabBadge(descriptors, state.routes, item.name)}
            icon={
              currentRouteName === item.name
                ? item.activeIcon
                : item.inactiveIcon
            }
            label={item.label}
            onPress={() => navigateToTab(navigation, state.routes, item.name)}
          />
        ))}

      </View>
    </View>
  );
}

function TabBarItem({
  active,
  badge,
  icon,
  label,
  onPress,
}: {
  active: boolean;
  badge?: number;
  icon: ComponentProps<typeof Ionicons>["name"];
  label: string;
  onPress: () => void;
}) {
  const badgeText =
    typeof badge === "number" ? (badge > 99 ? "99+" : `${badge}`) : undefined;

  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      feedback="select"
      style={[styles.tabButton, active && styles.tabButtonActive]}
    >
      <View style={[styles.tabIconWrap, active && styles.tabIconWrapActive]}>
        <Ionicons
          name={icon}
          size={22}
          color={active ? colors.primary : colors.subtleText}
        />
        {badgeText ? (
          <View style={styles.badgeWrap}>
            <Text style={styles.badgeText}>{badgeText}</Text>
          </View>
        ) : null}
      </View>
      <Text
        style={[styles.tabLabel, active && styles.tabLabelActive]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Press>
  );
}

function navigateToTab(
  navigation: BottomTabBarProps["navigation"],
  routes: BottomTabBarProps["state"]["routes"],
  name: string,
  params?: Record<string, string>,
) {
  const route = routes.find((candidate) => candidate.name === name);
  if (!route) return;

  const event = navigation.emit({
    canPreventDefault: true,
    target: route.key,
    type: "tabPress",
  });

  if (!event.defaultPrevented) {
    (navigation.navigate as (routeName: string, params?: object) => void)(
      name,
      params,
    );
  }
}

function getTabBadge(
  descriptors: BottomTabBarProps["descriptors"],
  routes: BottomTabBarProps["state"]["routes"],
  name: string,
) {
  const route = routes.find((candidate) => candidate.name === name);
  if (!route) return undefined;

  const badge = descriptors[route.key]?.options.tabBarBadge;
  return typeof badge === "number" && badge > 0 ? badge : undefined;
}

const styles = StyleSheet.create({
  tabBarContainer: {
    backgroundColor: "transparent",
    paddingHorizontal: 12,
    paddingTop: 0,
  },
  tabBarShell: {
    alignItems: "center",
    borderColor: activePalette.border,
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 4,
    backgroundColor: activePalette.surface,
    flexDirection: "row",
    justifyContent: "space-between",
    minHeight: 68,
    overflow: "visible",
    paddingHorizontal: 8,
    paddingTop: 6,
    ...cardLook(2),
  },
  tabButton: {
    alignItems: "center",
    flex: 1,
    gap: 2,
    justifyContent: "center",
    minHeight: 50,
    paddingBottom: 2,
    paddingTop: 2,
  },
  tabButtonActive: {
    opacity: 1,
  },
  tabButtonPressed: {
    opacity: 0.82,
  },
  tabIconWrap: {
    alignItems: "center",
    borderRadius: 999,
    height: 30,
    justifyContent: "center",
    position: "relative",
    width: 48,
  },
  tabIconWrapActive: {
    backgroundColor: activePalette.primaryContainer,
  },
  badgeWrap: {
    alignItems: "center",
    backgroundColor: activePalette.danger,
    borderColor: activePalette.background,
    borderRadius: 999,
    borderWidth: 1.2,
    minHeight: 17,
    minWidth: 17,
    paddingHorizontal: 4,
    position: "absolute",
    right: -2,
    top: -4,
  },
  badgeText: {
    color: activePalette.onAccent,
    fontSize: 12,
    fontWeight: "800",
    lineHeight: 16,
  },
  tabLabel: {
    color: colors.subtleText,
    fontSize: 12,
    fontWeight: "600",
    lineHeight: 16,
  },
  tabLabelActive: {
    color: colors.primary,
  },
});
