import { View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { LOGO_SVG, MARK_SVG } from './logoSvg';

/**
 * Logo Ling — six dispositions officielles, tracées fidèlement d'après la planche d'identité :
 * stacked (1) · side (2) · inline (3) · hero (4) · light (5, fond clair) · framed (6).
 * Les dessins viennent de logoSvg.ts (sources : assets/logo/*.svg).
 */
export type LogoVariant = 'stacked' | 'side' | 'inline' | 'hero' | 'light' | 'framed';

const NAVY = '#0A1530';
const BASE = 0.7; // échelle de base : scale=1 ≈ taille d'usage courant

/** Variante « encre » : pour fond clair, dégradé or foncé et signature bleu nuit. */
function inkify(xml: string) {
  return xml
    .replace('#F8DC91', '#C99A1B').replace('#EDBB5A', '#B68312').replace('#DFA23C', '#9A6F08')
    .replace(/fill="#F6DFA6"/g, `fill="${NAVY}"`);
}
const noTagline = (xml: string) => xml.replace(/<path data-t="1"[^>]*\/>/g, '');

export function LingMark({ size = 64, filled = false, ink = false }: { size?: number; filled?: boolean; ink?: boolean }) {
  const e = filled ? MARK_SVG.markFilled : MARK_SVG.mark;
  return <SvgXml accessibilityLabel="Ling" height={size} width={size} xml={ink ? inkify(e.xml) : e.xml} />;
}

export function Logo({ variant = 'side', scale = 1, tagline = true, tone = 'gold' }: { variant?: LogoVariant; scale?: number; tagline?: boolean; tone?: 'gold' | 'ink' }) {
  const e = LOGO_SVG[variant];
  let xml = e.xml;
  if (tone === 'ink' && variant !== 'light') xml = inkify(xml);
  if (!tagline) xml = noTagline(xml);
  const k = BASE * scale;
  return (
    <View accessibilityLabel="Ling. Réussir tout simplement" accessibilityRole="image">
      <SvgXml height={e.h * k} width={e.w * k} xml={xml} />
    </View>
  );
}
