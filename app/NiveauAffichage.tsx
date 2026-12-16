import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Press } from '@/components/kit/Press';
import { activePalette as p } from '@/utils/activePalette';
import { LEVEL_CHOSEN_KEY, setGlobalTrackingLevel, TRACKING_LEVELS, type TrackingLevel } from '@/utils/trackingLevel';

const TEXT: Record<TrackingLevel, { title: string; body: string; sample: string }> = {
  simple: { title: 'Simple', body: 'Je veux juste savoir : ai-je fait ce que j’avais dit ?', sample: 'Prière du matin · Fait ✓   ·   Étude 14h00 · à faire' },
  equilibre: { title: 'Détaillé', body: 'Un peu de chiffres : progression et rythme.', sample: 'Étude · 0 / 60 min · rythme +8 %' },
  rigoureux: { title: 'Complet', body: 'Je veux tout mesurer : écarts, heures, justifications.', sample: 'Étude · écart −20 min · justification' },
};

/** Question d'entrée : « Comment voulez-vous suivre vos engagements ? » Une seule fois, modifiable à tout moment dans Paramètres. */
export default function NiveauAffichage() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [level, setLevel] = useState<TrackingLevel>('simple');
  const done = async () => {
    setGlobalTrackingLevel(level);
    await AsyncStorage.setItem(LEVEL_CHOSEN_KEY, '1').catch(() => undefined);
    router.replace('/(tabs)/accueil' as never);
  };
  return (
    <View style={[styles.root, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 16 }]}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text accessibilityRole="header" style={styles.title}>Comment voulez-vous suivre vos engagements ?</Text>
        <Text style={styles.sub}>Vous pourrez changer à tout moment, dans Paramètres.</Text>
        {TRACKING_LEVELS.map((l) => {
          const on = level === l.id;
          return (
            <Press key={l.id} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`Affichage ${TEXT[l.id].title}`} onPress={() => setLevel(l.id)} style={[styles.card, on && styles.cardOn]}>
              <Text style={styles.cardTitle}>{TEXT[l.id].title}</Text>
              <Text style={styles.cardBody}>{TEXT[l.id].body}</Text>
              {l.id === 'simple' ? <View style={styles.tag}><Text style={styles.tagText}>Conseillé pour commencer</Text></View> : null}
              <View style={styles.sample}><Text style={styles.sampleText}>{TEXT[l.id].sample}</Text></View>
            </Press>
          );
        })}
      </ScrollView>
      <Press accessibilityRole="button" onPress={done} style={styles.cta}>
        <Text style={styles.ctaText}>Continuer avec {TEXT[level].title}</Text>
      </Press>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: p.background, paddingHorizontal: 16 },
  scroll: { gap: 12, paddingBottom: 16 },
  title: { color: p.text, fontSize: 22, fontWeight: '800', textAlign: 'center' },
  sub: { color: p.textSecondary, fontSize: 13, textAlign: 'center', marginBottom: 4 },
  card: { backgroundColor: p.surface, borderRadius: 18, borderWidth: 2, borderColor: p.border, padding: 14, gap: 8 },
  cardOn: { borderColor: p.primary, backgroundColor: p.primaryContainer },
  cardTitle: { color: p.text, fontSize: 18, fontWeight: '800' },
  cardBody: { color: p.textSecondary, fontSize: 13 },
  tag: { alignSelf: 'flex-start', backgroundColor: p.primaryContainer, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 },
  tagText: { color: p.primary, fontSize: 11, fontWeight: '800' },
  sample: { backgroundColor: p.surfaceSecondary, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 8 },
  sampleText: { color: p.text, fontSize: 12, fontWeight: '700' },
  cta: { backgroundColor: p.primary, borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  ctaText: { color: p.primaryText, fontSize: 15, fontWeight: '800' },
});
