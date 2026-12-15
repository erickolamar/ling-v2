import { useRef } from 'react';
import { View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { LOGO_SVG, MARK_SVG } from './logoSvg';

/**
 * Logo Ling — six dispositions officielles, tracées fidèlement d'après la planche d'identité :
 * stacked (1) · side (2) · inline (3) · hero (4) · light (5, fond clair) · framed (6).
 * Les dessins viennent de logoSvg.ts (sources : assets/logo/*.svg).
 */
export type LogoVariant = 'stacked' | 'side' | 'inline' | 'hero' | 'light' | 'framed';

let gradientSeq = 0;
/**
 * Les SVG du logo partagent l'identifiant de dégradé « g ». Sur le web, deux logos montés en même temps
 * (ex. connexion sous l'accueil) se confondent et l'un devient invisible : chaque instance reçoit le sien.
 */
function useUniqueGradient(xml: string) {
  const id = useRef<string>('');
  if (!id.current) {
    gradientSeq += 1;
    id.current = `lg${gradientSeq}`;
  }
  return xml.replace(/id="g"/g, `id="${id.current}"`).replace(/url\(#g\)/g, `url(#${id.current})`);
}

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
  const xml = useUniqueGradient(ink ? inkify(e.xml) : e.xml);
  return <SvgXml accessibilityLabel="Ling" height={size} width={size} xml={xml} />;
}

export function Logo({ variant = 'side', scale = 1, tagline = true, tone = 'gold' }: { variant?: LogoVariant; scale?: number; tagline?: boolean; tone?: 'gold' | 'ink' }) {
  const e = LOGO_SVG[variant];
  let xml = e.xml;
  if (tone === 'ink' && variant !== 'light') xml = inkify(xml);
  if (!tagline) xml = noTagline(xml);
  xml = useUniqueGradient(xml);
  const k = BASE * scale;
  return (
    <View accessibilityLabel="Ling. Réussir tout simplement" accessibilityRole="image">
      <SvgXml height={e.h * k} width={e.w * k} xml={xml} />
    </View>
  );
}
