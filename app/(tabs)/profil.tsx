import { Ionicons } from '@expo/vector-icons';
import { TRACKING_LEVELS, useTrackingLevel } from '@/utils/trackingLevel';
import { useRouter } from 'expo-router';
import { Linking, Platform, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';
import { DisciplineCard } from '@/components/profile/DisciplineCard';
import type { ComponentProps } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/providers/AuthProvider';
import { logoutCurrentUser } from '@/services/authService';
import { activePalette } from '@/utils/activePalette';
import { colors } from '@/utils/theme';

import { cardLook } from '@/components/kit/elevation';
function Row({ icon, label, hint, onPress, last }: { icon: ComponentProps<typeof Ionicons>['name']; label: string; hint: string; onPress: () => void; last?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[styles.row, last && styles.rowLast]}>
      <View style={styles.rowIcon}>
        <Ionicons name={icon} size={20} color={colors.primary} />
      </View>
      <View style={styles.rowText}>
        <Text style={styles.rowLabel}>{label}</Text>
        <Text style={styles.rowHint} numberOfLines={1}>{hint}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.subtleText} />
    </Pressable>
  );
}

export default function ProfilScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { user } = useAuth();
  const { level: displayLevel } = useTrackingLevel();
  const name = user?.displayName?.trim() || 'Mon profil';
  const email = user?.email ?? '';
  const initials = name
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <View style={[styles.root, { paddingTop: Math.max(insets.top, 12) }]}>
      <View style={styles.header}>
        <Text style={styles.title}>Profil</Text>
      </View>


      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
      <View style={styles.identity}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initials || 'L'}</Text>
        </View>
        <Text style={styles.name} numberOfLines={1}>{name}</Text>
        <Text style={styles.email} numberOfLines={1}>{email}</Text>
      </View>
        <View style={{ marginTop: 20 }}><DisciplineCard width={width - 32} simple={displayLevel === 'simple'} /></View>

        <Text style={styles.section}>Mon espace</Text>
        <View style={styles.card}>
          <Row icon="people-outline" label="Groupes" hint="Suivre et animer vos groupes" onPress={() => router.push('/GroupsScreen' as never)} />
          <Row icon="bar-chart-outline" label="Statistiques" hint="Votre progression dans le temps" onPress={() => router.push('/(tabs)/reporting')} last />
        </View>

        <Text style={styles.section}>Application</Text>
        <View style={styles.card}>
          <Row icon="compass-outline" label="Découvrir Ling" hint="Visite guidée sur données fictives" onPress={() => { const u = '/decouvrir/index.html'; if (Platform.OS === 'web') { (globalThis as any).location.href = u; } else { void Linking.openURL('https://ling-eta.vercel.app' + u); } }} />
          <Row icon="options-outline" label="Niveau d'affichage" hint={TRACKING_LEVELS.find((l) => l.id === displayLevel)?.label ?? ''} onPress={() => router.push('/settings')} />
          <Row icon="settings-outline" label="Paramètres" hint="Apparence, rappels, compte" onPress={() => router.push('/settings')} last />
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Se déconnecter"
          onPress={() => logoutCurrentUser().catch(() => undefined)}
          style={styles.logout}
        >
          <Ionicons name="log-out-outline" size={20} color={activePalette.danger} />
          <Text style={styles.logoutText}>Se déconnecter</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: colors.background, flex: 1, paddingHorizontal: 16 },
  scroll: { paddingBottom: 24 },
  header: { alignItems: 'flex-start', height: 48, justifyContent: 'center' },
  title: { color: colors.text, fontSize: 28, fontWeight: '800' },
  identity: { alignItems: 'center', marginTop: 8 },
  avatar: {
    alignItems: 'center',
    backgroundColor: colors.muted,
    borderColor: activePalette.gold,
    borderRadius: 999,
    borderWidth: 1.5,
    height: 84,
    justifyContent: 'center',
    width: 84,
  },
  avatarText: { color: colors.primary, fontSize: 28, fontWeight: '800' },
  name: { color: colors.text, fontSize: 20, fontWeight: '800', marginTop: 12 },
  email: { color: colors.subtleText, fontSize: 14, marginTop: 4 },
  section: { color: colors.subtleText, fontSize: 13, fontWeight: '700', letterSpacing: 0.4, marginBottom: 8, marginTop: 24, textTransform: 'uppercase' },
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: 16, borderWidth: 1, overflow: 'hidden', ...cardLook(1) },
  row: { alignItems: 'center', borderBottomColor: colors.border, borderBottomWidth: 1, flexDirection: 'row', gap: 12, minHeight: 64, paddingHorizontal: 14 },
  rowLast: { borderBottomWidth: 0 },
  rowIcon: { alignItems: 'center', backgroundColor: colors.muted, borderRadius: 10, height: 36, justifyContent: 'center', width: 36 },
  rowText: { flex: 1 },
  rowLabel: { color: colors.text, fontSize: 16, fontWeight: '600' },
  rowHint: { color: colors.subtleText, fontSize: 13, marginTop: 2 },
  logout: { alignItems: 'center', borderColor: activePalette.danger, borderRadius: 14, borderWidth: 1, flexDirection: 'row', gap: 8, height: 52, justifyContent: 'center', marginTop: 28 },
  logoutText: { color: activePalette.danger, fontSize: 15, fontWeight: '700' },
});
