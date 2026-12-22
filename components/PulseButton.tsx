import { useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';
import { activePalette as p } from '@/utils/activePalette';
import { Pulse, type PulseGesture } from '@/utils/pulse';
import type { PulseShape } from '@/utils/programmedEntry';

const fmt = (v: number) => v.toLocaleString('fr-FR');
const SWIPE = 26;
const HOLD_MS = 450;

/**
 * bnk Pulse : un bouton qui propose la valeur. Un clic l'ajoute à la saisie en cours, un balayage ouvre le mode
 * modification (signe, pas ×10 / ÷10), un appui long efface la saisie, restaure la valeur initiale, puis met à zéro.
 * Les quatre flèches font la même chose sans geste (accessibilité).
 */
export function PulseButton({
  initial, min = 0, max = 1000000, minStep = 1, maxStep = 100000, signed = true, shape, entered, onCommit, onClear,
}: {
  initial: number; min?: number; max?: number; minStep?: number; maxStep?: number; signed?: boolean;
  shape: PulseShape; entered: number; onCommit: (value: number) => void; onClear: () => void;
}) {
  const enteredRef = useRef(entered);
  const commitRef = useRef(onCommit);
  const clearRef = useRef(onClear);
  enteredRef.current = entered;
  commitRef.current = onCommit;
  clearRef.current = onClear;
  const [, setTick] = useState(0);
  const redraw = () => setTick((n) => n + 1);
  const engine = useMemo(() => new Pulse({
    initial, min, max, minStep, maxStep, signed,
    onCommit: (v) => commitRef.current(v), getEntered: () => enteredRef.current, onClearEntered: () => clearRef.current(),
  }), [initial, min, max, minStep, maxStep, signed]);

  const timers = useRef<{ hold?: ReturnType<typeof setTimeout>; repeat?: ReturnType<typeof setInterval> }>({});
  const stop = () => { clearTimeout(timers.current.hold); clearInterval(timers.current.repeat); };
  useEffect(() => stop, []);
  const gesture = useRef({ moved: false, held: false, start: 0 });

  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => {
      gesture.current = { moved: false, held: false, start: Date.now() };
      timers.current.hold = setTimeout(() => {
        if (gesture.current.moved) return;
        gesture.current.held = true;
        engine.longPress(); redraw();
        timers.current.repeat = setInterval(() => { engine.longPress(); redraw(); }, engine.edit ? 150 : 1000);
      }, HOLD_MS);
    },
    onPanResponderMove: (_e, g) => {
      if (gesture.current.moved || gesture.current.held) return;
      if (Math.max(Math.abs(g.dx), Math.abs(g.dy)) > SWIPE) {
        gesture.current.moved = true; stop();
        const dir: PulseGesture = Math.abs(g.dx) > Math.abs(g.dy) ? (g.dx > 0 ? 'right' : 'left') : (g.dy < 0 ? 'up' : 'down');
        engine.gesture(dir); redraw();
      }
    },
    onPanResponderRelease: () => {
      stop();
      const s = gesture.current;
      if (!s.moved && !s.held && Date.now() - s.start < HOLD_MS) { engine.tap(); redraw(); }
    },
    onPanResponderTerminate: () => stop(),
  }), [engine]);

  const edit = engine.edit;
  const neg = engine.sign < 0;
  const tone = neg ? p.danger : p.primary;
  const w = shape === 'round' ? 150 : 210;
  const h = shape === 'round' ? 150 : 88;
  const arrow = (g: PulseGesture, glyph: string, sub: string) => (
    <Pressable accessibilityRole="button" accessibilityLabel={g === 'up' ? 'Pas ×10' : g === 'down' ? 'Pas ÷10' : g === 'left' ? 'Signe moins' : 'Signe plus'}
      onPress={() => { engine.gesture(g); redraw(); }} style={st.arrow}>
      <Text style={st.arrowGlyph}>{glyph}</Text><Text style={st.arrowSub}>{sub}</Text>
    </Pressable>
  );
  const big = engine.value >= 100000 ? 28 : engine.value >= 10000 ? 36 : 54;
  return (
    <View style={st.pad}>
      <View style={st.rowC}>{arrow('up', '↑', '×10')}</View>
      <View style={st.rowM}>
        {arrow('left', '←', '−')}
        <View accessibilityRole="button" accessibilityLabel={`Valeur proposée ${fmt(engine.value)}`} {...pan.panHandlers}
          style={[st.face, { width: w, height: h, borderRadius: shape === 'round' ? 999 : 20 },
            edit ? { backgroundColor: p.surfaceSecondary, borderColor: tone } : { backgroundColor: p.primary, borderColor: p.primary }]}>
          <Text style={[{ fontSize: big, fontWeight: '800', paddingBottom: edit ? 14 : 0 }, { color: edit ? tone : p.primaryText }]}>{fmt(engine.value)}</Text>
          {edit ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Terminer la modification" onPress={() => { engine.finish(); redraw(); }} style={st.badge}>
              <Text style={[st.badgeText, { color: tone }]}>{`${neg ? '−' : '+'}${fmt(engine.step)} par clic`}</Text>
            </Pressable>
          ) : null}
        </View>
        {arrow('right', '→', '+')}
      </View>
      <View style={st.rowC}>{arrow('down', '↓', '÷10')}</View>
    </View>
  );
}

const st = StyleSheet.create({
  pad: { alignItems: 'center', gap: 6 },
  rowC: { alignItems: 'center' },
  rowM: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  face: { alignItems: 'center', borderWidth: 2, justifyContent: 'center' },
  arrow: { alignItems: 'center', borderColor: p.border, borderRadius: 15, borderWidth: 1, height: 54, justifyContent: 'center', width: 54 },
  arrowGlyph: { color: p.primary, fontSize: 20, fontWeight: '800', lineHeight: 23 },
  arrowSub: { color: p.textMuted, fontSize: 12, fontWeight: '700' },
  badge: { backgroundColor: p.background, borderRadius: 99, bottom: 14, paddingHorizontal: 9, paddingVertical: 3, position: 'absolute' },
  badgeText: { fontSize: 12, fontWeight: '800' },
});
