import { useEffect, useRef, useState } from 'react';
import { Animated, Platform, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

import { Logo } from '@/components/kit/Logo';
import { LOADING_LINES } from '@/components/kit/coachLines';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { activePalette as p } from '@/utils/activePalette';

/** Écran de chargement : logo, phrase de coach qui change, barre de progression douce. */
export function SplashScreen() {
  const reduced = useReducedMotion();
  const fade = useRef(new Animated.Value(1)).current;
  const bar = useRef(new Animated.Value(0)).current;
  const [index, setIndex] = useState(() => Math.floor(Math.random() * LOADING_LINES.length));
  const [slow, setSlow] = useState(false);
  const native = Platform.OS !== 'web';

  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 4500);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (reduced) return undefined;
    const loop = Animated.loop(Animated.timing(bar, { toValue: 1, duration: 1600, useNativeDriver: native }));
    loop.start();
    return () => loop.stop();
  }, [bar, native, reduced]);

  useEffect(() => {
    const timer = setInterval(() => {
      if (reduced) { setIndex((value) => (value + 1) % LOADING_LINES.length); return; }
      Animated.timing(fade, { toValue: 0, duration: 260, useNativeDriver: native }).start(() => {
        setIndex((value) => (value + 1) % LOADING_LINES.length);
        Animated.timing(fade, { toValue: 1, duration: 320, useNativeDriver: native }).start();
      });
    }, 3200);
    return () => clearInterval(timer);
  }, [fade, native, reduced]);

  const light = p.scheme === 'light';
  return (
    <View style={styles.root} accessibilityRole="progressbar" accessibilityLabel="Ouverture de votre espace Ling">
      <Svg style={StyleSheet.absoluteFill} preserveAspectRatio="xMidYMid slice" viewBox="0 0 100 100">
        <Defs>
          <RadialGradient id="glow" cx="50%" cy="38%" r="55%">
            <Stop offset="0" stopColor={p.primary} stopOpacity={light ? 0.16 : 0.22} />
            <Stop offset="1" stopColor={p.primary} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx="50" cy="38" r="70" fill="url(#glow)" />
      </Svg>
      <View style={styles.center}>
        <Logo variant="stacked" tone={light ? 'ink' : 'gold'} />
      </View>
      <View style={styles.bottom}>
        <Animated.Text style={[styles.line, { opacity: fade }]} accessibilityLiveRegion="polite">{LOADING_LINES[index]}</Animated.Text>
        <View style={styles.track}>
          <Animated.View style={[styles.fill, { transform: [{ translateX: bar.interpolate({ inputRange: [0, 1], outputRange: [-110, 220] }) }] }]} />
        </View>
        <Text style={styles.caption}>{slow ? 'La connexion prend un peu de temps… votre espace arrive.' : 'Ouverture de votre espace…'}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: p.background },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 40 },
  bottom: { alignItems: 'center', gap: 14, marginBottom: 56, paddingHorizontal: 32 },
  line: { color: p.text, fontSize: 17, fontWeight: '600', letterSpacing: -0.2, lineHeight: 24, textAlign: 'center', minHeight: 48 },
  track: { width: 110, height: 4, borderRadius: 4, backgroundColor: p.surfaceSecondary, overflow: 'hidden' },
  fill: { width: 110, height: 4, borderRadius: 4, backgroundColor: p.primary },
  caption: { color: p.textMuted, fontSize: 13 },
});
