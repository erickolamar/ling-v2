import React, { forwardRef, useCallback, useMemo, useRef, useState } from 'react';
import {
  Animated,
  BlurEvent,
  FocusEvent,
  NativeSyntheticEvent,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TextInputKeyPressEventData,
  TextInputProps,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';

import { activePalette as p } from '@/utils/activePalette';
import { EASE, MOTION, dur, motionOff } from '@/utils/motion';
import { isLearned, learnText, normWord, setContext, suggestFor, type Suggestion } from '@/utils/wordSuggest';

/**
 * Le champ de saisie de Ling : vivant au focus, et il propose la suite des mots.
 *
 * Effets (choisis selon la fenêtre) :
 *  - « respiration » : le champ se détache, bordure dorée et léger soulèvement.
 *    Utilisé dans les saisies séquentielles pour montrer le champ en cours.
 *  - « trait » : un trait doré se dessine sous le champ (modales du bas).
 *  - « halo » : un halo doré respire autour du champ principal d'une fenêtre.
 *
 * Tout est coupé si « Effets réduits » est activé.
 */

export type FieldEffect = 'respiration' | 'trait' | 'halo' | 'none';

export type LingTextInputProps = TextInputProps & {
  /** Effet au focus. Par défaut : respiration. */
  effect?: FieldEffect;
  /** Proposer la suite des mots. Par défaut : seulement sur les champs de texte. */
  suggest?: boolean;
  /** Textes déjà saisis dans la fenêtre, pour anticiper (autres champs, lignes). */
  suggestContext?: (string | null | undefined)[];
};

const AnimatedInput = Animated.createAnimatedComponent(TextInput);

/** Clés de style qui décident de la place du champ : elles vont sur l'enveloppe. */
const LAYOUT_KEYS = [
  'flex', 'flexGrow', 'flexShrink', 'flexBasis', 'alignSelf', 'width', 'maxWidth', 'minWidth',
  'margin', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight', 'marginHorizontal', 'marginVertical',
  'position', 'top', 'bottom', 'left', 'right', 'zIndex',
] as const;

/** Clés de style que le texte fantôme doit recopier pour s'aligner sur la saisie. */
const TEXT_KEYS = [
  'fontSize', 'fontWeight', 'fontFamily', 'fontStyle', 'letterSpacing', 'lineHeight', 'textAlign',
  'paddingTop', 'paddingBottom', 'paddingLeft', 'paddingRight', 'paddingHorizontal', 'paddingVertical', 'padding',
] as const;

function splitStyle(style: TextInputProps['style']) {
  const flat = (StyleSheet.flatten(style) ?? {}) as Record<string, unknown>;
  const outer: Record<string, unknown> = {};
  const inner: Record<string, unknown> = {};
  const ghost: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(flat)) {
    if ((LAYOUT_KEYS as readonly string[]).includes(key)) outer[key] = value;
    else inner[key] = value;
    if ((TEXT_KEYS as readonly string[]).includes(key)) ghost[key] = value;
  }
  if (outer.flex !== undefined || outer.width !== undefined) inner.alignSelf = 'stretch';
  return { outer: outer as ViewStyle, inner: inner as TextStyle, ghost: ghost as TextStyle };
}

/** Un champ de texte libre profite des suggestions ; pas un montant ni un mot de passe. */
function suggestsByDefault(props: TextInputProps) {
  if (props.secureTextEntry || props.editable === false) return false;
  const kind = props.keyboardType;
  if (kind && kind !== 'default' && kind !== 'ascii-capable' && kind !== 'visible-password') return false;
  if (props.placeholder === 'AAAA-MM-JJ' || props.placeholder === 'HH:MM') return false;
  return true;
}

export const LingTextInput = forwardRef<TextInput, LingTextInputProps>(function LingTextInput(
  { effect = 'respiration', suggest, suggestContext, style, onChangeText, onFocus, onBlur, onKeyPress, ...props },
  ref,
) {
  const { outer, inner, ghost } = useMemo(() => splitStyle(style), [style]);
  const on = useRef(new Animated.Value(0)).current;
  const halo = useRef(new Animated.Value(0)).current;
  const [focused, setFocused] = useState(false);
  const [hint, setHint] = useState<Suggestion | null>(null);
  const blocked = useRef(new Set<string>()).current;
  const accepted = useRef<{ prefix: string; kind: Suggestion['kind']; word: string; value: string } | null>(null);
  const previous = useRef(String(props.value ?? ''));
  const haloLoop = useRef<Animated.CompositeAnimation | null>(null);

  const wants = suggest ?? suggestsByDefault(props);
  const showHint = wants && focused && !!hint;

  const refresh = useCallback((value: string) => {
    if (!wants) { setHint(null); return; }
    setHint(suggestFor(value, blocked));
  }, [blocked, wants]);

  const emit = useCallback((value: string) => {
    previous.current = value;
    onChangeText?.(value);
  }, [onChangeText]);

  const handleChange = useCallback((next: string) => {
    const before = previous.current;
    if (!wants) { emit(next); return; }

    // Retour arrière juste après une acceptation : on remet le début et on bloque ce mot.
    const last = accepted.current;
    if (last && next.length < last.value.length && last.value.startsWith(next)) {
      const trimmed = last.value.trimEnd();
      const restored = last.kind === 'mot'
        ? trimmed.slice(0, trimmed.lastIndexOf(' ') + 1) + last.prefix
        : trimmed.slice(0, trimmed.length - last.word.length);
      blocked.add(normWord(last.kind === 'mot' ? last.prefix : last.word));
      accepted.current = null;
      emit(restored);
      setHint(null);
      return;
    }

    // Un espace valide la proposition en cours.
    if (next === `${before} ` && next.length > before.length) {
      const found = suggestFor(before, blocked);
      if (found) {
        const value = (found.kind === 'mot' ? before.slice(0, before.lastIndexOf(' ') + 1) : before) + found.word + ' ';
        accepted.current = { prefix: found.kind === 'mot' ? before.slice(before.lastIndexOf(' ') + 1) : '', kind: found.kind, word: found.word, value };
        learnText(value);
        emit(value);
        refresh(value);
        return;
      }
    }

    accepted.current = null;
    const current = next.slice(next.lastIndexOf(' ') + 1);
    blocked.forEach((b) => { if (!normWord(current).startsWith(b)) blocked.delete(b); });
    if (!current) blocked.clear();
    emit(next);
    refresh(next);
  }, [blocked, emit, refresh, wants]);

  const handleKey = useCallback((e: NativeSyntheticEvent<TextInputKeyPressEventData>) => {
    onKeyPress?.(e);
    if (!wants || Platform.OS !== 'web') return;
    const key = e.nativeEvent.key;
    if (key !== 'Tab' && key !== 'ArrowRight') return;
    const value = previous.current;
    const found = suggestFor(value, blocked);
    if (!found) return;
    (e as unknown as { preventDefault?: () => void }).preventDefault?.();
    const filled = (found.kind === 'mot' ? value.slice(0, value.lastIndexOf(' ') + 1) : value) + found.word + ' ';
    accepted.current = { prefix: found.kind === 'mot' ? value.slice(value.lastIndexOf(' ') + 1) : '', kind: found.kind, word: found.word, value: filled };
    learnText(filled);
    emit(filled);
    refresh(filled);
  }, [blocked, emit, onKeyPress, refresh, wants]);

  const handleFocus = useCallback((e: FocusEvent) => {
    setFocused(true);
    previous.current = String(props.value ?? previous.current);
    if (wants) {
      if (suggestContext?.length) setContext(suggestContext);
      refresh(previous.current);
    }
    Animated.timing(on, { toValue: 1, duration: dur(effect === 'trait' ? MOTION.stroke : MOTION.field), easing: EASE.out, useNativeDriver: false }).start();
    if (effect === 'halo' && !motionOff()) {
      haloLoop.current = Animated.loop(Animated.sequence([
        Animated.timing(halo, { toValue: 1, duration: MOTION.breathe / 2, easing: EASE.inOut, useNativeDriver: false }),
        Animated.timing(halo, { toValue: 0, duration: MOTION.breathe / 2, easing: EASE.inOut, useNativeDriver: false }),
      ]));
      haloLoop.current.start();
    }
    onFocus?.(e);
  }, [effect, halo, on, onFocus, props.value, refresh, suggestContext, wants]);

  const handleBlur = useCallback((e: BlurEvent) => {
    setFocused(false);
    setHint(null);
    blocked.clear();
    accepted.current = null;
    if (wants) learnText(String(props.value ?? ''));
    Animated.timing(on, { toValue: 0, duration: dur(MOTION.field), easing: EASE.out, useNativeDriver: false }).start();
    haloLoop.current?.stop();
    halo.setValue(0);
    onBlur?.(e);
  }, [blocked, halo, on, onBlur, props.value, wants]);

  const lifted = effect === 'respiration';
  const animatedInput = {
    borderColor: on.interpolate({ inputRange: [0, 1], outputRange: [String(inner.borderColor ?? p.border), p.gold] }),
    ...(lifted
      ? {
          backgroundColor: on.interpolate({
            inputRange: [0, 1],
            outputRange: [String(inner.backgroundColor ?? p.surface), p.surfaceElevated],
          }),
          transform: [{ translateY: on.interpolate({ inputRange: [0, 1], outputRange: [0, -2] }) }],
        }
      : null),
  };
  // Le champ en cours se détache aussi par son ombre dorée (saisies séquentielles).
  const liftShadow = lifted && focused && !motionOff()
    ? { elevation: 6, shadowColor: p.gold, shadowOffset: { height: 6, width: 0 }, shadowOpacity: 0.35, shadowRadius: 12 }
    : null;

  const field = (
    <AnimatedInput
      ref={ref}
      placeholderTextColor={props.placeholderTextColor ?? p.textMuted}
      {...props}
      onChangeText={handleChange}
      onKeyPress={handleKey}
      onFocus={handleFocus}
      onBlur={handleBlur}
      style={[inner, inner.borderWidth ? animatedInput : null, liftShadow, wants ? null : (outer as TextStyle)]}
    />
  );

  if (!wants) return field;

  const value = String(props.value ?? '');
  return (
    <View style={[styles.wrap, outer]}>
      {field}
      {effect === 'trait' ? (
        <Animated.View
          pointerEvents="none"
          style={[styles.stroke, { backgroundColor: p.gold, transform: [{ scaleX: on }] }]}
        />
      ) : null}
      {effect === 'halo' ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.halo,
            {
              borderColor: p.gold,
              borderRadius: Number(inner.borderRadius ?? 16) + 4,
              opacity: halo.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0] }),
              transform: [{ scale: halo.interpolate({ inputRange: [0, 1], outputRange: [1, 1.035] }) }],
            },
          ]}
        />
      ) : null}
      {showHint && hint ? (
        <View pointerEvents="none" style={[styles.ghostBox, props.multiline ? null : styles.ghostCenter]}>
          <Text numberOfLines={1} style={[ghost, styles.ghostText, { color: p.gold }]}>
            <Text style={styles.ghostHidden}>{value}</Text>
            {hint.add}
          </Text>
        </View>
      ) : null}
      {showHint && hint ? (
        <View pointerEvents="none" style={[styles.tag, { backgroundColor: p.surfaceSecondary, borderColor: p.border }]}>
          <Text style={[styles.tagText, { color: p.textMuted }]} numberOfLines={1}>
            {isLearned(hint.word) ? '★ ' : ''}{hint.word}
          </Text>
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { position: 'relative' },
  stroke: { borderRadius: 2, bottom: 8, height: 2, left: 12, position: 'absolute', right: 12, transformOrigin: 'left' },
  halo: { borderWidth: 2, bottom: -3, left: -3, position: 'absolute', right: -3, top: -3 },
  ghostBox: { bottom: 0, left: 0, position: 'absolute', right: 0, top: 0 },
  ghostCenter: { justifyContent: 'center' },
  ghostText: { paddingBottom: 0, paddingTop: 0 },
  ghostHidden: { opacity: 0 },
  tag: { borderRadius: 8, borderWidth: 1, maxWidth: 150, opacity: 0.9, paddingHorizontal: 7, paddingVertical: 1, position: 'absolute', right: 10, top: -9 },
  tagText: { fontSize: 10.5, fontWeight: '700' },
});

export default LingTextInput;

/** Type de référence pour `useRef<LingTextInputRef>(null)`. */
export type LingTextInputRef = TextInput;
