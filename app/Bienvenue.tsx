import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  PanResponder,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';

import { Logo } from '@/components/kit/Logo';
import { haptic, prefersReducedMotion } from '@/components/kit/motion';
import { useAuth } from '@/providers/AuthProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { activePaletteName } from '@/utils/activePalette';

export const ONBOARDING_KEY = '@ling_onboarding_v1';
const PALETTE_KEY = '@ling_palette_v2';

/* ---------- Thèmes (Nuit & Or par défaut, Clarté au choix, dès la première fenêtre) ---------- */
const THEMES = {
  nuit: {
    name: 'premium' as const,
    scheme: 'dark' as const,
    bg: '#050E20', bg2: '#0B1A3C', text: '#F4F6FC', muted: '#A3B2D4',
    acc: '#EDBB5A', acc2: '#F8DC91', card: 'rgba(255,255,255,0.07)', line: 'rgba(248,220,145,0.24)',
    btnText: '#14213D', btnBg: '#EDBB5A', dust: '#F8DC91', glow: '#F8DC91',
  },
  clarte: {
    name: 'clarte' as const,
    scheme: 'light' as const,
    bg: '#F7F4EE', bg2: '#F3E7CB', text: '#14213D', muted: '#5B6682',
    acc: '#9A6F08', acc2: '#C98A1B', card: '#FFFFFF', line: '#E2DACA',
    btnText: '#FFFFFF', btnBg: '#9A6F08', dust: '#9A6F08', glow: '#EDBB5A',
  },
};
type ThemeKey = keyof typeof THEMES;
type Th = (typeof THEMES)['nuit'] | (typeof THEMES)['clarte'];

const SERIF = Platform.select({ ios: 'Georgia', android: 'serif', default: "'Fraunces Variable', Georgia, 'Times New Roman', serif" }) as string;
const reduce = () => prefersReducedMotion();

function initialVariant(): ThemeKey {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    try {
      const stored = window.localStorage.getItem(PALETTE_KEY);
      if (stored === 'clarte') return 'clarte';
    } catch { /* ignore */ }
  }
  return 'nuit';
}

/* ---------- Poussière d'or ---------- */
const DUST = Array.from({ length: 22 }, (_, i) => ({
  x: (i * 37) % 100, size: 2 + (i % 3), dur: 7000 + (i % 7) * 1300, delay: (i * 421) % 5000, o: 0.35 + (i % 4) * 0.12,
}));
function Dust({ th, height }: { th: Th; height: number }) {
  const vals = useRef(DUST.map(() => new Animated.Value(0))).current;
  useEffect(() => {
    if (reduce()) return undefined;
    const loops = vals.map((v, i) => {
      const loop = Animated.loop(Animated.timing(v, { toValue: 1, duration: DUST[i].dur, delay: DUST[i].delay, easing: Easing.linear, useNativeDriver: Platform.OS !== 'web' }));
      loop.start();
      return loop;
    });
    return () => loops.forEach((l) => l.stop());
  }, [vals]);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {DUST.map((d, i) => (
        <Animated.View
          key={i}
          style={{
            position: 'absolute', left: `${d.x}%`, top: 0, width: d.size, height: d.size, borderRadius: d.size,
            backgroundColor: th.dust, opacity: vals[i].interpolate({ inputRange: [0, 0.1, 0.9, 1], outputRange: [0, d.o, d.o, 0] }),
            transform: [{ translateY: vals[i].interpolate({ inputRange: [0, 1], outputRange: [height, -20] }) }],
          }}
        />
      ))}
    </View>
  );
}

/* ---------- Page 1 : la lueur ---------- */
const TITLE_WORDS = 'Dans un monde où la discipline devient la chose la plus chère…'.split(' ');
const DRIFT = [
  { t: 'notifications', x: 6, y: 52, dx: -140, dy: -120 }, { t: 'plus tard', x: 54, y: 58, dx: 150, dy: -140 },
  { t: 'demain', x: 8, y: 64, dx: -150, dy: 40 }, { t: 'scroller', x: 58, y: 70, dx: 160, dy: 80 },
  { t: 'encore une vidéo', x: 24, y: 76, dx: -60, dy: 160 }, { t: 'je verrai', x: 50, y: 54, dx: 20, dy: -170 },
  { t: 'lundi, promis', x: 4, y: 72, dx: -170, dy: 120 }, { t: 'après', x: 66, y: 64, dx: 170, dy: -40 },
];
function PageLight({ th, active, scrollShift }: { th: Th; active: boolean; scrollShift: Animated.AnimatedInterpolation<number> }) {
  const lit = useRef(new Animated.Value(0)).current;
  const held = useRef(false);
  const words = useRef(TITLE_WORDS.map(() => new Animated.Value(0))).current;
  const seen = useRef(false);
  const [h, setH] = useState(600);

  const light = useCallback((to: 0 | 1) => {
    Animated.timing(lit, { toValue: to, duration: to ? 900 : 700, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web' }).start();
  }, [lit]);

  useEffect(() => {
    if (!active || seen.current) return;
    seen.current = true;
    Animated.stagger(80, words.map((v) => Animated.timing(v, { toValue: 1, duration: 900, useNativeDriver: Platform.OS !== 'web' }))).start();
  }, [active, words]);

  useEffect(() => {
    if (!active || reduce()) { if (reduce()) light(1); return undefined; }
    let alive = true;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const demo = () => {
      if (!alive || held.current) return;
      light(1);
      timers.push(setTimeout(() => { if (alive && !held.current) light(0); }, 3600));
    };
    timers.push(setTimeout(demo, 4200));
    const iv = setInterval(demo, 10500);
    return () => { alive = false; clearInterval(iv); timers.forEach(clearTimeout); };
  }, [active, light]);

  return (
    <View style={s.page} onLayout={(e) => setH(e.nativeEvent.layout.height)}>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: 0.9 }]}><Dust th={th} height={h} /></View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { transform: [{ translateX: scrollShift }] }]}>
        {DRIFT.map((d) => (
          <Animated.Text
            key={d.t}
            style={{
              position: 'absolute', left: `${d.x}%`, top: `${d.y}%`, color: th.muted, fontFamily: SERIF, fontStyle: 'italic', fontSize: 17,
              opacity: lit.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0] }),
              transform: [{ translateX: lit.interpolate({ inputRange: [0, 1], outputRange: [0, d.dx] }) }, { translateY: lit.interpolate({ inputRange: [0, 1], outputRange: [0, d.dy] }) }],
            }}
          >{d.t}</Animated.Text>
        ))}
      </Animated.View>
      <Text style={[s.eyebrow, { color: th.acc }]}>1 · La discipline</Text>
      <Text accessibilityRole="header" style={[s.h2, { color: th.text, fontFamily: SERIF }]}>
        {TITLE_WORDS.map((w, i) => (
          <Animated.Text key={i} style={{ opacity: words[i], color: th.text }}>{w}{i < TITLE_WORDS.length - 1 ? ' ' : ''}</Animated.Text>
        ))}
      </Text>
      <Animated.View style={{ marginTop: 26, opacity: lit, transform: [{ translateY: lit.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] }}>
        <Text style={{ color: th.acc, fontFamily: SERIF, fontStyle: 'italic', fontSize: 40, lineHeight: 42 }}>{'il reste\nune lueur.'}</Text>
        <Text style={{ color: th.muted, fontSize: 15, marginTop: 12, maxWidth: 280 }}>Ling vous remet dans la course. Pour de bon.</Text>
      </Animated.View>
      <View style={s.orbZone} pointerEvents="box-none">
        {[{ scale: 1.5, op: 0.16 }, { scale: 2.3, op: 0.12 }, { scale: 3.1, op: 0.09 }, { scale: 3.9, op: 0.06 }].map((halo) => (
          <Animated.View key={halo.scale} pointerEvents="none" style={{ position: 'absolute', width: 120, height: 120, borderRadius: 60, backgroundColor: th.glow, opacity: lit.interpolate({ inputRange: [0, 1], outputRange: [halo.op * 0.6, halo.op] }), transform: [{ scale: lit.interpolate({ inputRange: [0, 1], outputRange: [0.8, halo.scale] }) }] }} />
        ))}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Faire la lumière"
          onPressIn={() => { held.current = true; haptic('select'); light(1); }}
          onPressOut={() => { held.current = false; setTimeout(() => { if (!held.current) light(0); }, 4500); }}
          style={s.orb}
        >
          <View style={s.orbCore} />
        </Pressable>
        <Animated.Text style={[s.hint, { color: th.muted, opacity: lit.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }]}>Touchez et maintenez la lumière</Animated.Text>
      </View>
    </View>
  );
}

/* ---------- Avatars dessinés ---------- */
const AVATARS = [
  { skin: '#8D5524', hair: '#1A1210', cloth: '#12285A', bg: '#2A4A96', style: 'afro' },
  { skin: '#5C3A21', hair: '#0E0A08', cloth: '#9A6F08', bg: '#8A5A14', style: 'short' },
  { skin: '#C68642', hair: '#2B1A10', cloth: '#1B6A56', bg: '#1B6A56', style: 'long' },
  { skin: '#E0AC69', hair: '#3A2616', cloth: '#6A2A5A', bg: '#6A2A5A', style: 'bun' },
];
function Avatar({ a, size }: { a: (typeof AVATARS)[number]; size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 200 200">
      <Rect width="200" height="200" fill={a.bg} />
      <Rect width="200" height="200" fill="#050E20" opacity={0.35} />
      <Path d="M30 200 Q36 142 100 138 Q164 142 170 200Z" fill={a.cloth} />
      <Rect x="88" y="112" width="24" height="30" rx="10" fill={a.skin} />
      {a.style === 'afro' ? <><Circle cx="100" cy="62" r="42" fill={a.hair} /><Circle cx="68" cy="80" r="16" fill={a.hair} /><Circle cx="132" cy="80" r="16" fill={a.hair} /></> : null}
      {a.style === 'bun' ? <Circle cx="100" cy="38" r="15" fill={a.hair} /> : null}
      <Ellipse cx="100" cy="86" rx="27" ry="31" fill={a.skin} />
      {a.style === 'short' ? <Path d="M72 80 Q70 50 100 48 Q130 50 128 80 Q118 62 100 62 Q82 62 72 80Z" fill={a.hair} /> : null}
      {a.style === 'bun' ? <Path d="M72 84 Q70 48 100 48 Q130 48 128 84 Q120 62 100 62 Q80 62 72 84Z" fill={a.hair} /> : null}
      {a.style === 'long' ? <><Path d="M72 76 Q74 48 100 48 Q126 48 128 76 Q116 60 100 62 Q84 60 72 76Z" fill={a.hair} /><Path d="M72 76 Q66 100 76 112 L76 82Z" fill={a.hair} /><Path d="M128 76 Q134 100 124 112 L124 82Z" fill={a.hair} /></> : null}
      {a.style === 'afro' ? <Path d="M74 70 Q100 46 126 70 Q126 58 100 52 Q74 58 74 70Z" fill={a.hair} /> : null}
    </Svg>
  );
}

/* ---------- Page 2 : le coach ---------- */
const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const STEPS = [
  { v: 0, m: 'Prêt ? Un geste suffit pour commencer.' },
  { v: 120, m: '+120 ! Vous avez 30 d’avance. Gardez ce rythme.' },
  { v: 210, m: 'Plus que 90 : vous finissez la journée dans le rythme.' },
  { v: 300, m: 'Objectif tenu. Je vous prépare votre bilan du soir.' },
];
const MEMBER_POS = [[-116, -34], [116, -34], [-124, 84], [124, 84]];
function PageCoach({ th, active }: { th: Th; active: boolean }) {
  const R = 54;
  const C = 2 * Math.PI * R;
  const arc = useRef(new Animated.Value(C)).current;
  const group = useRef(new Animated.Value(0)).current;
  const press = useRef(new Animated.Value(1)).current;
  const [value, setValue] = useState(0);
  const [msg, setMsg] = useState('');
  const [mode, setMode] = useState<0 | 1>(0);
  const k = useRef(0);
  const typing = useRef<ReturnType<typeof setInterval> | null>(null);

  const say = useCallback((text: string) => {
    if (typing.current) clearInterval(typing.current);
    let i = 0;
    setMsg('');
    typing.current = setInterval(() => {
      i += 1;
      setMsg(text.slice(0, i));
      if (i >= text.length && typing.current) clearInterval(typing.current);
    }, 22);
  }, []);

  const tap = useCallback(() => {
    const step = STEPS[k.current];
    k.current = (k.current + 1) % STEPS.length;
    haptic('tap');
    Animated.sequence([
      Animated.timing(press, { toValue: 0.86, duration: 90, useNativeDriver: Platform.OS !== 'web' }),
      Animated.timing(press, { toValue: 1, duration: 140, useNativeDriver: Platform.OS !== 'web' }),
    ]).start();
    Animated.timing(arc, { toValue: C * (1 - step.v / 300), duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    setValue(step.v);
    say(step.m);
  }, [arc, C, press, say]);

  useEffect(() => {
    if (!active) return undefined;
    const first = setTimeout(tap, 500);
    const iv = reduce() ? null : setInterval(tap, 3400);
    return () => { clearTimeout(first); if (iv) clearInterval(iv); };
  }, [active, tap]);

  useEffect(() => {
    if (!active || reduce()) return undefined;
    const iv = setInterval(() => setMode((m) => (m === 0 ? 1 : 0)), 7000);
    return () => clearInterval(iv);
  }, [active]);

  useEffect(() => {
    Animated.timing(group, { toValue: mode, duration: 800, easing: Easing.out(Easing.back(1.4)), useNativeDriver: Platform.OS !== 'web' }).start();
  }, [group, mode]);

  useEffect(() => () => { if (typing.current) clearInterval(typing.current); }, []);

  return (
    <View style={s.page}>
      <Text style={[s.eyebrow, { color: th.acc }]}>2 · Un coach, pas un carnet</Text>
      <Text accessibilityRole="header" style={[s.h2, { color: th.text, fontFamily: SERIF, fontSize: 32 }]}>
        Quelque chose qui <Text style={{ color: th.acc, fontStyle: 'italic' }}>vous accompagne.</Text>
      </Text>
      <View style={s.stageBox}>
        <View style={[s.coach, { backgroundColor: th.card, borderColor: th.line }]}>
          <Text style={{ color: th.acc, fontSize: 12, fontWeight: '800', letterSpacing: 2, textTransform: 'uppercase', marginBottom: 3 }}>Votre coach</Text>
          <Text style={{ color: th.text, fontSize: 13.5, lineHeight: 18, minHeight: 36 }}>{msg}<Text style={{ color: th.acc }}>▍</Text></Text>
        </View>
        {AVATARS.map((a, i) => (
          <Animated.View
            key={i}
            style={{
              position: 'absolute', left: '50%', top: '50%', marginLeft: MEMBER_POS[i][0] - 27, marginTop: MEMBER_POS[i][1] - 6, width: 54, height: 54, borderRadius: 27, overflow: 'hidden',
              borderWidth: 3, borderColor: th.acc, opacity: group, transform: [{ scale: group.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }],
            }}
          >
            <Avatar a={a} size={48} />
          </Animated.View>
        ))}
        <View style={s.ring}>
          <Svg width={176} height={176} viewBox="0 0 120 120" style={{ transform: [{ rotate: '-90deg' }] }}>
            <Circle cx="60" cy="60" r={R} fill="none" stroke={th.line} strokeWidth={9} />
            <AnimatedCircle cx="60" cy="60" r={R} fill="none" stroke={th.acc} strokeWidth={9} strokeLinecap="round" strokeDasharray={`${C}`} strokeDashoffset={arc as unknown as number} />
          </Svg>
          <View style={s.ringCenter}>
            <Text style={{ color: th.text, fontFamily: SERIF, fontSize: 42, lineHeight: 44 }}>{value}</Text>
            <Text style={{ color: th.muted, fontSize: 12, letterSpacing: 2, fontWeight: '700' }}>{`${value} / 300`}</Text>
          </View>
        </View>
        <Animated.View style={[s.tapWrap, { transform: [{ scale: press }] }]}>
          <Pressable accessibilityRole="button" accessibilityLabel="Ajouter" onPress={tap} style={[s.tap, { backgroundColor: th.acc }]}>
            <Text style={{ color: th.btnText, fontSize: 32, fontWeight: '300', marginTop: -2 }}>+</Text>
          </Pressable>
        </Animated.View>
      </View>
      <View style={[s.seg, { backgroundColor: th.card, borderColor: th.line }]}>
        {(['En privé', 'En groupe'] as const).map((label, i) => (
          <Pressable key={label} accessibilityRole="button" onPress={() => { haptic('select'); setMode(i as 0 | 1); }} style={[s.segBtn, mode === i && { backgroundColor: th.acc }]}>
            <Text style={{ color: mode === i ? th.btnText : th.muted, fontSize: 12.5, fontWeight: '800' }}>{label}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={{ color: th.muted, textAlign: 'center', fontSize: 14, marginTop: 12, minHeight: 40 }}>
        {mode === 0 ? 'Votre rythme, rien que pour vous.' : 'Chacun voit où le groupe en est. Et où il en est lui-même.'}
      </Text>
    </View>
  );
}

/* ---------- Page 3 : le plaisir ---------- */
const LEVELS = [
  { n: 'Souple', q: ['Quand vous voulez', 'Facultative', 'Aucun'], on: [true, false, false] },
  { n: 'Équilibré', q: ['Un créneau conseillé', 'Une photo si utile', 'Signalé, sans reproche'], on: [true, true, false] },
  { n: 'Rigoureux', q: ['À l’heure précise', 'Obligatoire, horodatée', 'Consigné, minute par minute'], on: [true, true, true] },
];
const RULES = [['◔', 'Quand ?'], ['✓', 'Preuve'], ['⏱', 'Retard']] as const;
function PageChoice({ th }: { th: Th }) {
  const [value, setValue] = useState(25);
  const [w, setW] = useState(240);
  const wRef = useRef(240);
  const level = value < 34 ? 0 : value < 68 ? 1 : 2;
  const set = useCallback((x: number) => setValue(Math.max(0, Math.min(100, (x / wRef.current) * 100))), []);
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (e) => set(e.nativeEvent.locationX),
    onPanResponderMove: (e) => set(e.nativeEvent.locationX),
  }), [set]);
  return (
    <View style={s.page}>
      <Text style={[s.eyebrow, { color: th.acc }]}>3 · À votre manière</Text>
      <Text accessibilityRole="header" style={[s.h2, { color: th.text, fontFamily: SERIF, fontSize: 32 }]}>
        Le plaisir d’être <Text style={{ color: th.acc, fontStyle: 'italic' }}>discipliné.</Text>
      </Text>
      <Text style={{ color: th.muted, fontSize: 14, marginTop: 8 }}>Une façon nouvelle de suivre ses engagements. En privé comme en groupe.</Text>
      <View style={{ flex: 1, justifyContent: 'center' }}>
      <View style={[s.card, { backgroundColor: th.card, borderColor: th.line }]}>
        <View style={s.cardTop}>
          <Text style={{ color: th.text, fontFamily: SERIF, fontSize: 18 }}>Ma Ling</Text>
          <Text style={{ color: th.acc, fontSize: 12, fontWeight: '800', letterSpacing: 1.6, textTransform: 'uppercase', borderColor: th.line, borderWidth: 1, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4 }}>{LEVELS[level].n}</Text>
        </View>
        {RULES.map(([icon, label], i) => (
          <View key={label} style={[s.rule, { borderTopColor: th.line, opacity: LEVELS[level].on[i] ? 1 : 0.28 }]}>
            <View style={[s.ruleIcon, { backgroundColor: th.line }]}><Text style={{ color: th.text, fontSize: 12 }}>{icon}</Text></View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: th.muted, fontSize: 12, letterSpacing: 1.6, fontWeight: '700', textTransform: 'uppercase' }}>{label}</Text>
              <Text style={{ color: th.text, fontSize: 13.5, fontWeight: '600' }}>{LEVELS[level].q[i]}</Text>
            </View>
          </View>
        ))}
        <View style={s.dialEnds}>
          <Text style={[s.dialEnd, { color: th.muted }]}>Souple</Text>
          <Text style={[s.dialEnd, { color: th.muted }]}>Rigoureux</Text>
        </View>
        <View
          accessibilityRole="adjustable"
          accessibilityLabel="Niveau d’exigence"
          accessibilityValue={{ min: 0, max: 100, now: Math.round(value) }}
          onLayout={(e) => { wRef.current = e.nativeEvent.layout.width; setW(e.nativeEvent.layout.width); }}
          style={s.dialHit}
          {...pan.panHandlers}
        >
          <View pointerEvents="none" style={[s.track, { backgroundColor: th.line }]}>
            <View style={{ width: `${value}%`, height: 8, borderRadius: 4, backgroundColor: th.acc }} />
          </View>
          <View pointerEvents="none" style={[s.thumb, { left: (value / 100) * w - 15, backgroundColor: th.acc2 }]} />
        </View>
      </View>
      </View>
    </View>
  );
}

/* ---------- Gerbe de lumière ---------- */
const SPARKS = Array.from({ length: 34 }, (_, i) => {
  const a = (i / 34) * Math.PI * 2 + (i % 3) * 0.2;
  const d = 90 + (i % 5) * 34;
  return { dx: Math.cos(a) * d, dy: Math.sin(a) * d - 60, size: 5 + (i % 4) * 2, c: i % 2 ? '#F8DC91' : '#EDBB5A' };
});
function Burst({ shot, x, y }: { shot: number; x: number; y: number }) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!shot) return;
    t.setValue(0);
    Animated.timing(t, { toValue: 1, duration: 1100, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web' }).start();
  }, [shot, t]);
  if (!shot) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {SPARKS.map((sp, i) => (
        <Animated.View
          key={i}
          style={{
            position: 'absolute', left: x, top: y, width: sp.size, height: sp.size, borderRadius: sp.size, backgroundColor: sp.c,
            opacity: t.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 0.9, 0] }),
            transform: [{ translateX: t.interpolate({ inputRange: [0, 1], outputRange: [0, sp.dx] }) }, { translateY: t.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, sp.dy, sp.dy + 120] }) }, { scale: t.interpolate({ inputRange: [0, 1], outputRange: [1, 0.3] }) }],
          }}
        />
      ))}
    </View>
  );
}

/** Trois fenêtres d'accueil, affichées à la première connexion (et depuis Profil → « Revoir la présentation »). */
export default function Bienvenue() {
  const router = useRouter();
  const { user } = useAuth();
  const { setPalette } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const pageWidth = Math.min(width, 560);
  const scroller = useRef<ScrollView>(null);
  const scrollX = useRef(new Animated.Value(0)).current;
  const [page, setPage] = useState(0);
  const [variant, setVariant] = useState<ThemeKey>(initialVariant);
  const [chosen, setChosen] = useState(false);
  const [shot, setShot] = useState(0);
  const th: Th = THEMES[variant];
  const last = page === 2;

  useEffect(() => {
    if (Platform.OS === 'web') return;
    AsyncStorage.getItem(PALETTE_KEY).then((v) => { if (v === 'clarte') setVariant('clarte'); }).catch(() => {});
  }, []);

  const finish = useCallback(async (target: '/(tabs)/journee' | '/NouvelleLing') => {
    try { await AsyncStorage.setItem(ONBOARDING_KEY + ':' + (user?.uid ?? ''), 'done'); } catch { /* ignore */ }
    router.replace(target as never);
    // Le thème choisi dès l'accueil devient celui de l'application (rechargement sur le web).
    if (chosen && THEMES[variant].name !== activePaletteName) {
      try { await setPalette(THEMES[variant].name); } catch { /* ignore */ }
    }
  }, [chosen, router, setPalette, user, variant]);

  const goTo = (next: number) => {
    haptic('select');
    scroller.current?.scrollTo({ x: next * pageWidth, animated: true });
    setPage(next);
  };
  const onEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.round(event.nativeEvent.contentOffset.x / pageWidth);
    if (next !== page) { setPage(next); haptic('select'); }
  };
  const create = () => {
    haptic('success');
    setShot((n) => n + 1);
    setTimeout(() => void finish('/NouvelleLing'), 900);
  };
  const shift = (i: number) => scrollX.interpolate({ inputRange: [(i - 1) * pageWidth, i * pageWidth, (i + 1) * pageWidth], outputRange: [-36, 0, 36], extrapolate: 'clamp' });
  const progress = scrollX.interpolate({ inputRange: [0, pageWidth * 2], outputRange: ['33.33%', '100%'], extrapolate: 'clamp' });

  return (
    <View style={[s.root, { backgroundColor: th.bg, paddingTop: Math.max(insets.top, 12), paddingBottom: Math.max(insets.bottom, 12) }]}>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: th.bg2, opacity: 0.3, top: '58%', borderTopLeftRadius: 400, borderTopRightRadius: 400 }]} />
      <View style={s.top}>
        <Logo variant="side" scale={0.42} tagline={false} tone={th.scheme === 'light' ? 'ink' : 'gold'} />
        <View style={[s.themeSwitch, { backgroundColor: th.card, borderColor: th.line }]}>
          {(['nuit', 'clarte'] as const).map((key) => (
            <Pressable key={key} accessibilityRole="button" accessibilityLabel={key === 'nuit' ? 'Thème Nuit et Or' : 'Thème Clarté'} onPress={() => { haptic('select'); setVariant(key); setChosen(true); }} style={[s.themeBtn, variant === key && { backgroundColor: th.acc }]}>
              <Text style={{ color: variant === key ? th.btnText : th.muted, fontSize: 12, fontWeight: '800' }}>{key === 'nuit' ? '☾ Nuit & Or' : '☀ Clarté'}</Text>
            </Pressable>
          ))}
        </View>
        {!last ? <Pressable accessibilityRole="button" onPress={() => void finish('/(tabs)/journee')} style={s.skip}><Text style={{ color: th.muted, fontSize: 14, fontWeight: '600' }}>Passer</Text></Pressable> : <View style={s.skip} />}
      </View>
      <Animated.ScrollView
        ref={scroller as never}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onEnd}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], { useNativeDriver: false })}
        scrollEventThrottle={16}
        style={{ flex: 1, alignSelf: 'center', width: pageWidth }}
        decelerationRate="fast"
      >
        <View style={{ width: pageWidth, paddingHorizontal: 24 }}><PageLight th={th} active={page === 0} scrollShift={shift(0)} /></View>
        <View style={{ width: pageWidth, paddingHorizontal: 24 }}><PageCoach th={th} active={page === 1} /></View>
        <View style={{ width: pageWidth, paddingHorizontal: 24 }}><PageChoice th={th} /></View>
      </Animated.ScrollView>
      <View style={s.footer}>
        {last ? (
          <>
            <Pressable accessibilityRole="button" onPress={create} style={[s.cta, { backgroundColor: th.btnBg }]}>
              <Text style={{ color: th.btnText, fontSize: 16.5, fontWeight: '800' }}>Créer ma première Ling</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => void finish('/(tabs)/journee')} style={s.ghost}>
              <Text style={{ color: th.muted, fontSize: 14.5, fontWeight: '700' }}>Découvrir d’abord mon espace</Text>
            </Pressable>
          </>
        ) : null}
        <View style={[s.thread, { backgroundColor: th.line }]}>
          <Animated.View style={{ width: progress as unknown as number, height: 3, borderRadius: 2, backgroundColor: th.acc }} />
        </View>
        <View style={s.nextRow}>
          <Text style={{ color: th.muted, fontSize: 12, fontWeight: '700', letterSpacing: 1.6, textTransform: 'uppercase' }}>{last ? 'Prêt ?' : `Étape ${page + 1} / 3`}</Text>
          {!last ? (
            <Pressable accessibilityRole="button" onPress={() => goTo(page + 1)} hitSlop={12}>
              <Text style={{ color: th.acc, fontSize: 12, fontWeight: '800', letterSpacing: 1.6, textTransform: 'uppercase' }}>Suite →</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
      <Burst shot={shot} x={width / 2} y={height - Math.max(insets.bottom, 12) - 130} />
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1 },
  top: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 20, minHeight: 56, gap: 8 },
  themeSwitch: { flexDirection: 'row', borderRadius: 99, borderWidth: 1, padding: 3 },
  themeBtn: { borderRadius: 99, paddingHorizontal: 10, paddingVertical: 7 },
  skip: { minHeight: 44, minWidth: 56, alignItems: 'flex-end', justifyContent: 'center' },
  page: { flex: 1, paddingTop: 10, paddingBottom: 8, overflow: 'hidden' },
  eyebrow: { fontSize: 12, fontWeight: '800', letterSpacing: 2.6, textTransform: 'uppercase' },
  h2: { fontSize: 34, lineHeight: 39, marginTop: 24, fontWeight: '300', letterSpacing: -0.6 },
  orbZone: { position: 'absolute', left: 0, right: 0, bottom: 14, alignItems: 'center', justifyContent: 'center', height: 150 },
  orb: { width: 96, height: 96, alignItems: 'center', justifyContent: 'center' },
  orbCore: { width: 26, height: 26, borderRadius: 13, backgroundColor: '#FFF3C9', shadowColor: '#FFDC82', shadowOpacity: 0.9, shadowRadius: 18, shadowOffset: { width: 0, height: 0 }, elevation: 8 },
  hint: { position: 'absolute', bottom: -4, fontSize: 12, letterSpacing: 2, textTransform: 'uppercase' },
  stageBox: { flexGrow: 1, minHeight: 372, maxHeight: 460, marginTop: 8, alignItems: 'center', justifyContent: 'center' },
  coach: { position: 'absolute', top: 0, maxWidth: 290, borderWidth: 1, borderRadius: 18, borderBottomLeftRadius: 4, paddingHorizontal: 14, paddingVertical: 11, zIndex: 5 },
  ring: { width: 176, height: 176, marginTop: 44, zIndex: 3 },
  ringCenter: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  tapWrap: { position: 'absolute', bottom: -4, zIndex: 4 },
  tap: { width: 66, height: 66, borderRadius: 33, alignItems: 'center', justifyContent: 'center', shadowColor: '#DFA23C', shadowOpacity: 0.6, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 6 },
  seg: { alignSelf: 'center', flexDirection: 'row', borderWidth: 1, borderRadius: 99, padding: 4, marginTop: 8 },
  segBtn: { borderRadius: 99, paddingHorizontal: 18, paddingVertical: 9 },
  card: { marginTop: 18, borderWidth: 1, borderRadius: 22, paddingHorizontal: 18, paddingVertical: 14 },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  rule: { flexDirection: 'row', alignItems: 'center', gap: 11, borderTopWidth: 1, paddingVertical: 9 },
  ruleIcon: { width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  dialEnds: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 },
  dialEnd: { fontSize: 12, fontWeight: '800', letterSpacing: 1.6, textTransform: 'uppercase' },
  dialHit: { height: 40, justifyContent: 'center', marginTop: 2 },
  track: { height: 8, borderRadius: 4 },
  thumb: { position: 'absolute', top: 5, width: 30, height: 30, borderRadius: 15, borderWidth: 3, borderColor: '#FFFFFF', shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 6, shadowOffset: { width: 0, height: 3 }, elevation: 4 },
  footer: { alignItems: 'stretch', alignSelf: 'center', gap: 10, paddingHorizontal: 28, width: '100%', maxWidth: 560 },
  cta: { alignItems: 'center', justifyContent: 'center', minHeight: 54, borderRadius: 99, shadowColor: '#DFA23C', shadowOpacity: 0.5, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 6 },
  ghost: { alignItems: 'center', justifyContent: 'center', minHeight: 40 },
  thread: { height: 3, borderRadius: 2, marginTop: 4 },
  nextRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 28 },
});
