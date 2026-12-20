import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Press } from '@/components/kit/Press';
import { activePalette as p } from '@/utils/activePalette';
import { LEVEL_CHOSEN_KEY, setGlobalTrackingLevel, TRACKING_LEVELS, type TrackingLevel } from '@/utils/trackingLevel';

const TEXT: Record<TrackingLevel, { title: string; short: string; body: string; sample: string }> = {
  simple: { title: 'Simple', short: 'Fait / à faire', body: 'Je veux juste savoir : ai-je fait ce que j’avais dit ?', sample: 'Prière du matin · Fait ✓   ·   Étude 14h00 · à faire' },
  equilibre: { title: 'Détaillé', short: 'Chiffres et rythme', body: 'Un peu de chiffres : progression et rythme.', sample: 'Étude · 0 / 60 min · rythme +8 %' },
  complet: { title: 'Complet', short: 'Tout mesurer', body: 'Je veux tout mesurer : écarts, heures, justifications.', sample: 'Étude · écart −20 min · justification' },
};

/** Question d'entrée : « Comment voulez-vous voir vos engagements ? » Une seule fois, modifiable à tout moment dans Paramètres. */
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
    <View style={styles.overlay}>
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.grab} />
        <Text accessibilityRole="header" style={styles.title}>Comment voulez-vous voir vos engagements ?</Text>
        <View style={styles.tiles}>
          {TRACKING_LEVELS.map((l) => {
            const on = level === l.id;
            return (
              <Press key={l.id} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`Affichage ${TEXT[l.id].title}, ${TEXT[l.id].body}`} onPress={() => setLevel(l.id)} style={[styles.tile, on && styles.tileOn]}>
                <Text style={styles.tileTitle}>{TEXT[l.id].title}</Text>
                <Text style={styles.tileBody}>{TEXT[l.id].short}</Text>
              </Press>
            );
          })}
        </View>
        <Text style={styles.sub}>{TEXT[level].body}{level === 'simple' ? ' Conseillé pour commencer.' : ''}</Text>
        <Text style={styles.foot}>Modifiable à tout moment dans Paramètres.</Text>
        <Press accessibilityRole="button" onPress={done} style={styles.cta}>
          <Text style={styles.ctaText}>Continuer avec {TEXT[level].title}</Text>
        </Press>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(20,33,61,0.5)' },
  sheet: { backgroundColor: p.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 16, paddingTop: 8, gap: 10, maxWidth: 560, width: '100%', alignSelf: 'center' },
  grab: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: p.border, marginBottom: 4 },
  title: { color: p.text, fontSize: 18, fontWeight: '800', textAlign: 'center' },
  tiles: { flexDirection: 'row', gap: 8 },
  tile: { flex: 1, backgroundColor: p.surface, borderRadius: 16, borderWidth: 2, borderColor: p.border, paddingVertical: 12, paddingHorizontal: 6, alignItems: 'center', gap: 3 },
  tileOn: { borderColor: p.primary, backgroundColor: p.primaryContainer },
  tileTitle: { color: p.text, fontSize: 15, fontWeight: '800' },
  tileBody: { color: p.textSecondary, fontSize: 12, textAlign: 'center' },
  sub: { color: p.text, fontSize: 13, textAlign: 'center' },
  foot: { color: p.textMuted, fontSize: 12, textAlign: 'center' },
  cta: { backgroundColor: p.primary, borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  ctaText: { color: p.primaryText, fontSize: 15, fontWeight: '800' },
});
