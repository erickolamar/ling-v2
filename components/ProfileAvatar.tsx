import { useState } from 'react';
import { Image, StyleSheet, Text } from 'react-native';

import { Press } from '@/components/kit/Press';
import { ProfileMenu } from '@/components/ProfileMenu';
import { useAuth } from '@/providers/AuthProvider';
import { activePalette as p } from '@/utils/activePalette';

/** Petite photo (ou initiale) en haut à droite d'un onglet : ouvre le menu du profil. */
export function ProfileAvatar() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const name = user?.displayName?.trim() || user?.email?.trim() || 'Mon profil';
  return (
    <>
      <Press accessibilityRole="button" accessibilityLabel="Ouvrir mon menu" onPress={() => setOpen(true)} hitSlop={6} style={styles.avatar}>
        {user?.photoURL ? <Image source={{ uri: user.photoURL }} style={styles.photo} /> : <Text style={styles.initial}>{name.charAt(0).toUpperCase()}</Text>}
      </Press>
      <ProfileMenu visible={open} onClose={() => setOpen(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  avatar: { width: 32, height: 32, borderRadius: 16, backgroundColor: p.primaryContainer, borderWidth: 1.5, borderColor: p.primary, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', marginLeft: 6 },
  photo: { width: 32, height: 32 },
  initial: { color: p.primary, fontWeight: '800', fontSize: 14 },
});
