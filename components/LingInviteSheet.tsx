import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { ActivityIndicator, Alert, Share, StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';

import { ModalSheet } from '@/components/kit/ModalSheet';
import { createLingShareLink, type ShareRight } from '@/services/lingShareService';
import { inviteTaskMember } from '@/services/tasksService';
import { activePalette as p } from '@/utils/activePalette';
import type { Task } from '@/utils/types';

/** Inviter quelqu'un à une Ling : par lien partageable ou par adresse e-mail, avec le droit choisi. */
export function LingInviteSheet({ task, visible, onClose }: { task: Task; visible: boolean; onClose: () => void }) {
  const [right, setRight] = useState<ShareRight>('participate');
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState('');
  const [inviting, setInviting] = useState(false);

  const makeLink = async () => {
    setBusy(true);
    try {
      const link = await createLingShareLink(task, right);
      setUrl(link.url);
      await Share.share({ message: `${task.title} — rejoignez cette Ling : ${link.url}` }).catch(() => undefined);
    } catch (error) {
      Alert.alert('Lien impossible', error instanceof Error ? error.message : 'Réessayez.');
    } finally {
      setBusy(false);
    }
  };

  const invite = async () => {
    if (inviting || !email.trim()) return;
    setInviting(true);
    try {
      await inviteTaskMember(task.id, email, right === 'participate' ? 'write' : 'read');
      setEmail('');
      Alert.alert('Invitation enregistrée', 'La personne apparaît maintenant dans les membres de cette Ling.');
      onClose();
    } catch (error) {
      Alert.alert('Invitation impossible', error instanceof Error ? error.message : 'Réessayez.');
    } finally {
      setInviting(false);
    }
  };

  return (
    <ModalSheet visible={visible} onClose={onClose}>
      <View style={styles.body}>
        <Text style={styles.title}>Inviter à cette Ling</Text>
        <Text style={styles.hint}>{task.title}</Text>

        <Text style={styles.label}>DROIT DONNÉ</Text>
        <View style={styles.row}>
          {(['participate', 'follow'] as ShareRight[]).map((item) => (
            <Pressable key={item} accessibilityRole="radio" accessibilityState={{ selected: right === item }}
              onPress={() => { setRight(item); setUrl(''); }} style={[styles.choice, right === item && styles.choiceOn]}>
              <Text style={[styles.choiceText, right === item && { color: p.primary }]}>{item === 'participate' ? 'Participer' : 'Suivre seulement'}</Text>
              <Text style={styles.choiceHint}>{item === 'participate' ? 'Exécuter et rapporter' : 'Consulter uniquement'}</Text>
            </Pressable>
          ))}
        </View>

        <Pressable accessibilityRole="button" disabled={busy} onPress={makeLink} style={[styles.primary, busy && { opacity: 0.6 }]}>
          {busy ? <ActivityIndicator color={p.primaryText} /> : (
            <>
              <Ionicons name="link-outline" size={17} color={p.primaryText} />
              <Text style={styles.primaryText}>Créer et partager un lien</Text>
            </>
          )}
        </Pressable>
        {url ? <Text selectable style={styles.link}>{url}</Text> : null}

        <Text style={styles.label}>OU PAR ADRESSE E-MAIL</Text>
        <View style={styles.row}>
          <TextInput effect="trait" accessibilityLabel="Adresse e-mail" value={email} onChangeText={setEmail} placeholder="adresse@exemple.com"
            placeholderTextColor={p.textMuted} autoCapitalize="none" keyboardType="email-address" style={styles.input} />
          <Pressable accessibilityRole="button" disabled={inviting || !email.trim()} onPress={invite}
            style={[styles.send, (inviting || !email.trim()) && { opacity: 0.5 }]}>
            {inviting ? <ActivityIndicator color={p.primaryText} /> : <Text style={styles.primaryText}>Inviter</Text>}
          </Pressable>
        </View>
        <Text style={styles.hint}>Ling n’envoie pas de message : transmettez vous-même le lien. L’invitation par e-mail ajoute la personne aux membres.</Text>
      </View>
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: 10, padding: 18 },
  title: { color: p.text, fontSize: 17, fontWeight: '900' },
  hint: { color: p.textMuted, fontSize: 12, lineHeight: 17 },
  label: { color: p.primary, fontSize: 12, fontWeight: '900', letterSpacing: 0.6, marginTop: 6 },
  row: { flexDirection: 'row', gap: 8 },
  choice: { borderColor: p.border, borderRadius: 14, borderWidth: 1, flex: 1, gap: 2, paddingHorizontal: 12, paddingVertical: 10 },
  choiceOn: { backgroundColor: p.primaryContainer, borderColor: p.primary },
  choiceText: { color: p.text, fontSize: 14, fontWeight: '800' },
  choiceHint: { color: p.textMuted, fontSize: 12 },
  primary: { alignItems: 'center', backgroundColor: p.primary, borderRadius: 14, flexDirection: 'row', gap: 8, justifyContent: 'center', minHeight: 48 },
  primaryText: { color: p.primaryText, fontSize: 14, fontWeight: '800' },
  link: { color: p.textSecondary, fontSize: 12 },
  input: { backgroundColor: p.surface, borderColor: p.border, borderRadius: 12, borderWidth: 1, color: p.text, flex: 1, fontSize: 20, minHeight: 60, minWidth: 0, paddingHorizontal: 12, fontWeight: '700', },
  send: { alignItems: 'center', backgroundColor: p.primary, borderRadius: 12, justifyContent: 'center', minHeight: 46, paddingHorizontal: 14 },
});
