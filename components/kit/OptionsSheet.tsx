import { Ionicons } from '@expo/vector-icons';
import { Children, createContext, isValidElement, useContext, useEffect, useRef, useState, type ComponentProps, type PropsWithChildren, type ReactElement, type ReactNode } from 'react';
import { Animated, Modal, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';
import { activePalette as p } from '@/utils/activePalette';
import { shape } from './elevation';
import { Press } from './Press';
import { motion, prefersReducedMotion } from './motion';

type IconName = ComponentProps<typeof Ionicons>['name'];

/** Règle de l'application : jamais de longue liste. 2 colonnes, 3 lignes au plus (6 tuiles) ; au-delà, des onglets du plus fréquent au plus rare. */
const TILE_THRESHOLD = 2;
const PAGE_SIZE = 6;
const TAB_NAMES = ['Souvent', 'Parfois', 'Rarement'];
const TileContext = createContext(false);

/** Feuille d'options : tout ce qui n'est pas l'essentiel de la fenêtre y est rangé. */
export function OptionsSheet({ visible, onClose, title = 'Options', children }: PropsWithChildren<{ visible: boolean; onClose: () => void; title?: string }>) {
  const [mounted, setMounted] = useState(visible);
  const t = useRef(new Animated.Value(visible ? 1 : 0)).current;
  useEffect(() => {
    if (visible) setMounted(true);
    if (prefersReducedMotion()) { t.setValue(visible ? 1 : 0); if (!visible) setMounted(false); return undefined; }
    const anim = Animated.timing(t, { toValue: visible ? 1 : 0, duration: visible ? motion.base + 60 : motion.quick + 40, easing: motion.easeOut, useNativeDriver: true });
    anim.start(({ finished }) => { if (finished && !visible) setMounted(false); });
    return () => anim.stop();
  }, [visible, t]);
  const [tab, setTab] = useState(0);
  const tabItems = Children.toArray(children).filter((c) => isValidElement(c) && c.type === OptionTab) as ReactElement<{ label: string; children?: ReactNode }>[];
  useEffect(() => { if (!visible) setTab(0); }, [visible]);
  const items = Children.toArray(children);
  const links = items.filter((c) => isValidElement(c) && c.type === OptionLink);
  const tiles = links.length > TILE_THRESHOLD && links.length === items.length;
  return (
    <Modal animationType="none" onRequestClose={onClose} transparent visible={mounted}>
      <Animated.View style={[styles.scrim, { opacity: t }]}>
        <Pressable accessibilityLabel="Fermer les options" onPress={onClose} style={styles.scrimHit} />
      </Animated.View>
      <View pointerEvents="box-none" style={styles.layer}>
        <Animated.View style={[styles.sheet, { transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [420, 0] }) }] }]}>
          <View style={styles.grab} />
          <Text accessibilityRole="header" style={styles.title}>{title}</Text>
          {tabItems.length > 1 ? (
            <View style={styles.tabs}>
              {tabItems.map((t, i) => (
                <Press accessibilityRole="button" accessibilityState={{ selected: tab === i }} key={t.props.label} onPress={() => setTab(i)} style={[styles.tabBtn, tab === i && styles.tabOn]}>
                  <Text style={[styles.tabText, tab === i && styles.tabTextOn]}>{t.props.label}</Text>
                </Press>
              ))}
            </View>
          ) : null}
          {tiles && items.length > PAGE_SIZE ? (
            <View style={styles.tabs}>
              {Array.from({ length: Math.ceil(items.length / PAGE_SIZE) }, (_, i) => (
                <Press accessibilityRole="button" accessibilityState={{ selected: tab === i }} key={i} onPress={() => setTab(i)} style={[styles.tabBtn, tab === i && styles.tabOn]}>
                  <Text style={[styles.tabText, tab === i && styles.tabTextOn]}>{TAB_NAMES[i] ?? `Autres ${i + 1}`}</Text>
                </Press>
              ))}
            </View>
          ) : null}
          <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 460 }} contentContainerStyle={tiles ? styles.grid : { gap: 10, paddingBottom: 4 }}>
            <TileContext.Provider value={tiles}>{tabItems.length > 1 ? <>{tabItems[Math.min(tab, tabItems.length - 1)].props.children}{items.filter((c) => !(isValidElement(c) && c.type === OptionTab))}</> : tiles ? items.slice(tab * PAGE_SIZE, tab * PAGE_SIZE + PAGE_SIZE) : children}</TileContext.Provider>
          </ScrollView>
          <Press accessibilityRole="button" onPress={onClose} style={styles.done}><Text style={styles.doneText}>Terminé</Text></Press>
        </Animated.View>
      </View>
    </Modal>
  );
}

/** Onglet d'une feuille : à utiliser quand il y a plus de 3 lignes de 2 colonnes. Du plus fréquent (1er onglet) au plus rare. */
export function OptionTab({ children }: PropsWithChildren<{ label: string }>) {
  return <>{children}</>;
}

/** Choix d'une valeur parmi quelques-unes (période, tri, affichage…). */
export function OptionGroup<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly { id: T; label: string }[]; onChange: (id: T) => void }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.row}>
        {options.map((option) => (
          <Press accessibilityRole="button" accessibilityState={{ selected: value === option.id }} feedback="select" key={option.id}
            onPress={() => onChange(option.id)} style={[styles.opt, value === option.id && styles.optOn]}>
            <Text style={[styles.optText, value === option.id && styles.optTextOn]}>{option.label}</Text>
          </Press>
        ))}
      </View>
    </View>
  );
}

/** Action rangée dans les options (gérer le groupe, calendrier, outils…). */
export function OptionLink({ icon, label, hint, onPress }: { icon: IconName; label: string; hint?: string; onPress: () => void }) {
  const tile = useContext(TileContext);
  if (tile) {
    return (
      <Press accessibilityRole="button" accessibilityLabel={hint ? `${label}, ${hint}` : label} onPress={onPress} style={styles.tile}>
        <View style={styles.tileIcon}><Ionicons color={p.primary} name={icon} size={20} /></View>
        <Text numberOfLines={2} style={styles.tileText}>{label}</Text>
        {hint ? <Text numberOfLines={1} style={styles.tileHint}>{hint}</Text> : null}
      </Press>
    );
  }
  return (
    <Press accessibilityRole="button" onPress={onPress} style={styles.link}>
      <View style={styles.linkIcon}><Ionicons color={p.primary} name={icon} size={19} /></View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.linkText}>{label}</Text>
        {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      </View>
      <Ionicons color={p.textMuted} name="chevron-forward" size={18} />
    </Press>
  );
}

const styles = StyleSheet.create({
  scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: p.scrim },
  scrimHit: { flex: 1 },
  layer: { ...StyleSheet.absoluteFillObject, justifyContent: 'flex-end' },
  sheet: { alignSelf: 'center', backgroundColor: p.surface, borderTopLeftRadius: shape.sheet, borderTopRightRadius: shape.sheet, gap: 12, maxWidth: 560, padding: 20, paddingBottom: 28, width: '100%' },
  grab: { alignSelf: 'center', backgroundColor: p.border, borderRadius: 3, height: 5, width: 42 },
  title: { color: p.text, fontSize: 20, fontWeight: '800', letterSpacing: -0.4 },
  label: { color: p.textMuted, fontSize: 12.5, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  opt: { alignItems: 'center', backgroundColor: p.surfaceSecondary, borderRadius: 99, justifyContent: 'center', minHeight: 44, paddingHorizontal: 16 },
  optOn: { backgroundColor: p.primary },
  optText: { color: p.text, fontSize: 14.5, fontWeight: '700' },
  optTextOn: { color: p.primaryText },
  tabs: { flexDirection: 'row', gap: 6 },
  tabBtn: { alignItems: 'center', backgroundColor: p.surfaceSecondary, borderRadius: 99, flex: 1, justifyContent: 'center', minHeight: 36 },
  tabOn: { backgroundColor: p.primary },
  tabText: { color: p.text, fontSize: 13, fontWeight: '700' },
  tabTextOn: { color: p.primaryText },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 4 },
  tile: { alignItems: 'center', backgroundColor: p.surfaceSecondary, borderColor: p.border, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, flexBasis: '47%', flexGrow: 1, gap: 5, minHeight: 92, paddingHorizontal: 6, paddingVertical: 10 },
  tileIcon: { alignItems: 'center', backgroundColor: p.primaryContainer, borderRadius: 11, height: 36, justifyContent: 'center', width: 36 },
  tileText: { color: p.text, fontSize: 12, fontWeight: '800', lineHeight: 15, textAlign: 'center' },
  tileHint: { color: p.textMuted, fontSize: 12, textAlign: 'center' },
  link: { alignItems: 'center', flexDirection: 'row', gap: 12, minHeight: 52 },
  linkIcon: { alignItems: 'center', backgroundColor: p.primaryContainer, borderRadius: 14, height: 38, justifyContent: 'center', width: 38 },
  linkText: { color: p.text, fontSize: 15.5, fontWeight: '700' },
  hint: { color: p.textMuted, fontSize: 12.5 },
  done: { alignItems: 'center', backgroundColor: p.primary, borderRadius: shape.control, justifyContent: 'center', minHeight: 50 },
  doneText: { color: p.primaryText, fontSize: 16, fontWeight: '800' },
});
