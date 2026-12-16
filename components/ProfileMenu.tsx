import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { OptionLink, OptionsSheet } from '@/components/kit/OptionsSheet';
import { useAuth } from '@/providers/AuthProvider';
import { logoutCurrentUser } from '@/services/authService';
import { activePalette as p } from '@/utils/activePalette';
import { TRACKING_LEVELS, useTrackingLevel } from '@/utils/trackingLevel';

/** Menu du profil : s'ouvre en touchant la photo ou le nom (remplace l'onglet Profil). */
export function ProfileMenu({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const router = useRouter();
  const { user } = useAuth();
  const { level } = useTrackingLevel();
  const name = user?.displayName?.trim() || 'Mon profil';
  const go = (href: string) => () => { onClose(); router.push(href as never); };
  return (
    <OptionsSheet visible={visible} onClose={onClose} title={name}>
      <View style={styles.id}>
        <View style={styles.avatar}><Text style={styles.avatarT}>{name.charAt(0).toUpperCase()}</Text></View>
        <View style={{ flex: 1 }}>
          <Text style={styles.name}>{name}</Text>
          <Text numberOfLines={1} style={styles.mail}>{user?.email ?? ''}</Text>
        </View>
      </View>
      <OptionLink icon="person-outline" label="Mon profil" hint="Ma parole, mon espace" onPress={go('/(tabs)/profil')} />
      <OptionLink icon="people-outline" label="Groupes" onPress={go('/GroupsScreen')} />
      <OptionLink icon="bar-chart-outline" label="Statistiques" onPress={go('/(tabs)/reporting')} />
      <OptionLink icon="options-outline" label="Niveau d’affichage" hint={TRACKING_LEVELS.find((l) => l.id === level)?.label} onPress={go('/settings')} />
      <OptionLink icon="settings-outline" label="Paramètres" hint="Apparence, rappels, compte" onPress={go('/settings')} />
      <OptionLink icon="log-out-outline" label="Se déconnecter" onPress={() => { onClose(); logoutCurrentUser().catch(() => undefined); }} />
    </OptionsSheet>
  );
}

const styles = StyleSheet.create({
  id: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 8 },
  avatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: p.primaryContainer, borderWidth: 1.5, borderColor: p.primary, alignItems: 'center', justifyContent: 'center' },
  avatarT: { color: p.primary, fontWeight: '800', fontSize: 20 },
  name: { color: p.text, fontSize: 16, fontWeight: '800' },
  mail: { color: p.textSecondary, fontSize: 12.5 },
});
