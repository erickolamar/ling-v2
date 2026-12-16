import { StyleSheet, Text } from 'react-native';
import { LARGE_TEXT_SCALE, comfort } from '@/utils/comfort';

/**
 * « Grands caractères » : agrandit tous les textes de l'application d'environ 25 %.
 * Appliqué une fois au démarrage (la web recharge la page après le changement).
 */
type Renderable = { render?: (props: Record<string, unknown>, ref: unknown) => unknown };
const T = Text as unknown as Renderable;
if (comfort().largeText && typeof T.render === 'function' && !(T as { __lingLarge?: boolean }).__lingLarge) {
  const original = T.render;
  (T as { __lingLarge?: boolean }).__lingLarge = true;
  T.render = function render(this: unknown, props: Record<string, unknown>, ref: unknown) {
    const flat = (StyleSheet.flatten(props.style as never) ?? {}) as { fontSize?: number; lineHeight?: number };
    const size = typeof flat.fontSize === 'number' ? flat.fontSize : 14;
    const scaled = { fontSize: Math.round(size * LARGE_TEXT_SCALE * 10) / 10, ...(typeof flat.lineHeight === 'number' ? { lineHeight: Math.round(flat.lineHeight * LARGE_TEXT_SCALE * 10) / 10 } : null) };
    return original.call(this, { ...props, style: [props.style, scaled] }, ref);
  } as typeof original;
}
export {};
