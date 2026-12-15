import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { useAuth } from '@/providers/AuthProvider';
import { useCallback, useRef, useState } from 'react';
import { Animated, Platform, ScrollView, StyleSheet, Text, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';

import { Enter } from '@/components/kit/Enter';
import { Logo, LingMark } from '@/components/kit/Logo';
import { Press } from '@/components/kit/Press';
import { Ring } from '@/components/kit/Ring';
import { elevation, shape } from '@/components/kit/elevation';
import { haptic } from '@/components/kit/motion';
import { activePalette as p } from '@/utils/activePalette';

export const ONBOARDING_KEY = '@ling_onboarding_v1';

type Page = { key: string; eyebrow: string; title: string; body: string; points: string[]; art: 'discipline' | 'ling' | 'coach' };

const PAGES: Page[] = [
  {
    key: 'discipline',
    eyebrow: 'La discipline',
    title: 'La discipline n’est pas un talent.\nC’est un suivi.',
    body: 'Ceux qui réussissent ne sont pas plus motivés que vous : ils savent, chaque jour, où ils en sont. Ling vous donne cette clarté.',
    points: ['Un engagement clair, une échéance, un objectif chiffré', 'Un retour immédiat : avance ou retard, sans jugement', 'Un pas par jour suffit, pourvu qu’il soit tenu'],
    art: 'discipline',
  },
  {
    key: 'ling',
    eyebrow: 'Ce qu’est Ling',
    title: 'Un seul endroit pour\ntenir vos engagements.',
    body: 'Personnels ou collectifs, vos engagements deviennent des Ling : mesurés, rythmés, rapportés. Fini les carnets, les tableurs et les messages perdus.',
    points: ['Ma journée : ce qui compte aujourd’hui, et votre rythme', 'Mes Ling : lecture, sport, épargne, projets, équipes…', 'Rapports : la preuve de ce que vous avez réalisé'],
    art: 'ling',
  },
  {
    key: 'coach',
    eyebrow: 'Le suivi qui change tout',
    title: 'Un coach discret,\ntoujours à vos côtés.',
    body: 'Chaque soir, un bilan honnête. Chaque retard, une solution proposée. Chaque progrès, reconnu. Vous savez quoi faire, au bon moment.',
    points: ['Rythme du jour et rythme global, en un coup d’œil', 'Un conseil adapté à votre journée, jamais d’alerte inutile', 'Seul ou en groupe : chacun voit où il en est'],
    art: 'coach',
  },
];

function Art({ kind }: { kind: Page['art'] }) {
  if (kind === 'discipline') {
    return (
      <View style={styles.art}>
        <Ring value={72} size={150} stroke={13} caption="tenu" />
        <View style={styles.week}>
          {[1, 1, 1, 0.6, 1, 0.4, 0].map((v, i) => (
            <View key={i} style={styles.dayCol}>
              <View style={[styles.dayBar, { height: 10 + v * 34, backgroundColor: v >= 1 ? p.primary : p.surfaceSecondary, opacity: v === 0 ? 0.6 : 1 }]} />
              <Text style={styles.dayLabel}>{'LMMJVSD'[i]}</Text>
            </View>
          ))}
        </View>
      </View>
    );
  }
  if (kind === 'ling') {
    return (
      <View style={styles.art}>
        <View style={[styles.stack, elevation(2)]}>
          {[['Lecture', 80], ['Sport', 55], ['Épargne', 100]].map(([name, pct]) => (
            <View key={String(name)} style={styles.stackRow}>
              <View style={styles.stackDot} />
              <View style={{ flex: 1 }}>
                <Text style={styles.stackName}>{name}</Text>
                <View style={styles.stackTrack}><View style={[styles.stackFill, { width: `${Number(pct)}%` as `${number}%` }]} /></View>
              </View>
              <Text style={styles.stackPct}>{pct} %</Text>
            </View>
          ))}
        </View>
      </View>
    );
  }
  return (
    <View style={styles.art}>
      <Svg width={250} height={120} viewBox="0 0 250 120">
        <Rect x="0" y="0" width="250" height="120" rx="18" fill={p.surface} stroke={p.border} />
        <Line x1="16" y1="92" x2="234" y2="92" stroke={p.border} strokeWidth="1" />
        <Path d="M16 86 C60 80 80 60 120 56 C160 52 190 34 234 22" fill="none" stroke={p.primary} strokeWidth="3.5" strokeLinecap="round" />
        <Path d="M16 90 C70 84 100 78 140 72 C180 66 210 60 234 54" fill="none" stroke={p.textMuted} strokeWidth="2" strokeDasharray="5 5" />
        <Circle cx="234" cy="22" r="6" fill={p.primary} />
      </Svg>
      <View style={[styles.coachBubble, elevation(2)]}>
        <LingMark size={28} ink={p.scheme === 'light'} />
        <Text style={styles.coachText}>« Plus que 2 engagements : vous finissez la journée dans le rythme. »</Text>
      </View>
    </View>
  );
}

/** Trois pages d'accueil, affichées à la première connexion (et depuis Profil → « Revoir la présentation »). */
export default function Bienvenue() {
  const router = useRouter();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const pageWidth = Math.min(width, 560);
  const scroller = useRef<ScrollView>(null);
  const [page, setPage] = useState(0);
  const last = page === PAGES.length - 1;

  const finish = useCallback(async (target: '/(tabs)/journee' | '/LingWizardScreen') => {
    try { await AsyncStorage.setItem(ONBOARDING_KEY + ':' + (user?.uid ?? ''), 'done'); } catch { /* ignore */ }
    router.replace(target as never);
  }, [router, user]);

  const goTo = (next: number) => {
    haptic('select');
    scroller.current?.scrollTo({ x: next * pageWidth, animated: true });
    setPage(next);
  };
  const onEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.round(event.nativeEvent.contentOffset.x / pageWidth);
    if (next !== page) { setPage(next); haptic('select'); }
  };

  return (
    <View style={[styles.root, { paddingTop: Math.max(insets.top, 12), paddingBottom: Math.max(insets.bottom, 12) }]}>
      <View style={styles.top}>
        <Logo variant="side" scale={0.42} tagline={false} tone={p.scheme === 'light' ? 'ink' : 'gold'} />
        {!last ? <Press accessibilityRole="button" onPress={() => void finish('/(tabs)/journee')} style={styles.skip}><Text style={styles.skipText}>Passer</Text></Press> : <View style={styles.skip} />}
      </View>
      <ScrollView
        ref={scroller}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onEnd}
        scrollEventThrottle={16}
        style={{ flex: 1, alignSelf: 'center', width: pageWidth }}
        decelerationRate="fast"
      >
        {PAGES.map((item, index) => (
          <View key={item.key} style={{ width: pageWidth, paddingHorizontal: 24 }}>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.pageContent}>
              {index === page ? <Enter><Art kind={item.art} /></Enter> : <Art kind={item.art} />}
              <Text style={styles.eyebrow}>{item.eyebrow}</Text>
              <Text accessibilityRole="header" style={styles.title}>{item.title}</Text>
              <Text style={styles.body}>{item.body}</Text>
              <View style={styles.points}>
                {item.points.map((point) => (
                  <View key={point} style={styles.pointRow}>
                    <View style={styles.check}><Text style={styles.checkText}>✓</Text></View>
                    <Text style={styles.pointText}>{point}</Text>
                  </View>
                ))}
              </View>
            </ScrollView>
          </View>
        ))}
      </ScrollView>
      <View style={styles.footer}>
        <View style={styles.dots} accessibilityLabel={`Page ${page + 1} sur ${PAGES.length}`}>
          {PAGES.map((item, index) => <View key={item.key} style={[styles.dot, index === page && styles.dotOn]} />)}
        </View>
        {last ? (
          <>
            <Press accessibilityRole="button" onPress={() => void finish('/LingWizardScreen')} style={[styles.cta, elevation(2)]} feedback="success">
              <Text style={styles.ctaText}>Créer ma première Ling</Text>
            </Press>
            <Press accessibilityRole="button" onPress={() => void finish('/(tabs)/journee')} style={styles.ghost}><Text style={styles.ghostText}>Découvrir d’abord mon espace</Text></Press>
          </>
        ) : (
          <Press accessibilityRole="button" onPress={() => goTo(page + 1)} style={[styles.cta, elevation(2)]}><Text style={styles.ctaText}>Continuer</Text></Press>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: p.background },
  top: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 20, minHeight: 56 },
  skip: { minHeight: 44, minWidth: 64, alignItems: 'flex-end', justifyContent: 'center' },
  skipText: { color: p.textSecondary, fontSize: 15, fontWeight: '600' },
  pageContent: { alignItems: 'stretch', gap: 12, paddingBottom: 12, paddingTop: 8 },
  art: { alignItems: 'center', gap: 14, justifyContent: 'center', minHeight: 210, marginBottom: 6 },
  week: { alignItems: 'flex-end', flexDirection: 'row', gap: 10, height: 64 },
  dayCol: { alignItems: 'center', gap: 4, width: 22 },
  dayBar: { borderRadius: 8, width: 18 },
  dayLabel: { color: p.textMuted, fontSize: 11, fontWeight: '600' },
  stack: { backgroundColor: p.surface, borderColor: p.border, borderRadius: shape.card, borderWidth: StyleSheet.hairlineWidth, gap: 14, padding: 16, width: 280 },
  stackRow: { alignItems: 'center', flexDirection: 'row', gap: 10 },
  stackDot: { backgroundColor: p.primary, borderRadius: 99, height: 10, width: 10 },
  stackName: { color: p.text, fontSize: 14, fontWeight: '700', marginBottom: 5 },
  stackTrack: { backgroundColor: p.surfaceSecondary, borderRadius: 6, height: 6 },
  stackFill: { backgroundColor: p.primary, borderRadius: 6, height: 6 },
  stackPct: { color: p.textSecondary, fontSize: 12.5, fontWeight: '700', width: 44, textAlign: 'right' },
  coachBubble: { alignItems: 'center', backgroundColor: p.surface, borderColor: p.border, borderRadius: shape.card, borderWidth: StyleSheet.hairlineWidth, flexDirection: 'row', gap: 10, padding: 12, width: 280 },
  coachText: { color: p.text, flex: 1, fontSize: 13.5, fontStyle: 'italic', fontWeight: '600', lineHeight: 19 },
  eyebrow: { color: p.primary, fontSize: 13, fontWeight: '800', letterSpacing: 1.2, textTransform: 'uppercase' },
  title: { color: p.text, fontSize: 28, fontWeight: '800', letterSpacing: -0.8, lineHeight: 34 },
  body: { color: p.textSecondary, fontSize: 16, lineHeight: 24 },
  points: { gap: 10, marginTop: 6 },
  pointRow: { alignItems: 'flex-start', flexDirection: 'row', gap: 10 },
  check: { alignItems: 'center', backgroundColor: p.primaryContainer, borderRadius: 99, height: 22, justifyContent: 'center', marginTop: 1, width: 22 },
  checkText: { color: p.primary, fontSize: 12, fontWeight: '900' },
  pointText: { color: p.text, flex: 1, fontSize: 15, fontWeight: '600', lineHeight: 21 },
  footer: { alignItems: 'stretch', alignSelf: 'center', gap: 10, paddingHorizontal: 24, width: '100%', maxWidth: 560 },
  dots: { alignItems: 'center', flexDirection: 'row', gap: 7, justifyContent: 'center', paddingVertical: 6 },
  dot: { backgroundColor: p.border, borderRadius: 99, height: 7, width: 7 },
  dotOn: { backgroundColor: p.primary, width: 24 },
  cta: { alignItems: 'center', backgroundColor: p.primary, borderRadius: shape.control, justifyContent: 'center', minHeight: 54 },
  ctaText: { color: p.primaryText, fontSize: 17, fontWeight: '800' },
  ghost: { alignItems: 'center', justifyContent: 'center', minHeight: 46 },
  ghostText: { color: p.textSecondary, fontSize: 15, fontWeight: '700' },
});
