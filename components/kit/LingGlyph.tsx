import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';

import { activePalette as p } from '@/utils/activePalette';

/**
 * Jeu d'icônes Ling : trait fin, une seule teinte d'encre et un petit point doré
 * (le « point d'engagement ») qui sert de signature. Aucune pastille de couleur.
 */
export type GlyphName =
  | 'target' | 'days' | 'time' | 'loop' | 'adapt' | 'level' | 'report' | 'eye' | 'bell' | 'flag'
  | 'drop' | 'walk' | 'read' | 'flame' | 'voice' | 'rule' | 'ling' | 'swap' | 'down'
  | 'x' | 'back' | 'chev' | 'check' | 'go';

type Props = { name: GlyphName; size?: number; color?: string; accent?: string; strokeWidth?: number };

export function LingGlyph({ name, size = 20, color = p.textSecondary, accent = p.primary, strokeWidth }: Props) {
  const sw = strokeWidth ?? (size <= 14 ? 1.7 : 1.4);
  const line = { stroke: color, strokeWidth: sw, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  const dot = (cx: number, cy: number, r = 1.5) => <Circle cx={cx} cy={cy} r={r} fill={accent} />;
  let body: React.ReactNode = null;
  switch (name) {
    case 'target':
      body = (<>
        <Path d="M16.06 5.11A8 8 0 1 1 9.96 4.27" {...line} />
        <Path d="M13.8 8.88A3.6 3.6 0 1 1 11.07 8.52" {...line} />
        {dot(13.1, 4.1, 1.6)}
      </>);
      break;
    case 'days':
      body = (<>
        <Rect x={4} y={5.5} width={16} height={14} rx={3.8} {...line} />
        <Path d="M4 10h16" {...line} />
        <Path d="M8.5 14.5h.01M12 14.5h.01" {...line} strokeWidth={2.2} />
        {dot(15.6, 14.5, 1.3)}
      </>);
      break;
    case 'time':
      body = (<>
        <Path d="M4 16a8 8 0 0 1 16 0" {...line} />
        <Path d="M3 19.5h18" {...line} />
        {dot(17.7, 10.3, 1.6)}
      </>);
      break;
    case 'loop':
      body = (<>
        <Path d="M5 12a7 7 0 0 1 12-4.9" {...line} />
        <Path d="M19 12a7 7 0 0 1-12 4.9" {...line} />
        {dot(17.3, 6.9)}{dot(6.7, 17.1)}
      </>);
      break;
    case 'adapt':
      body = (<>
        <Path d="M4 8h3M11 8h9M4 16h9M17 16h3" {...line} />
        <Circle cx={9} cy={8} r={2} {...line} />
        {dot(15, 16, 2)}
      </>);
      break;
    case 'level':
      body = (<>
        <Path d="M6 19v-4M12 19v-8M18 19V9" {...line} />
        {dot(18, 5.3)}
      </>);
      break;
    case 'report':
      body = (<>
        <Rect x={6} y={4} width={12} height={16} rx={3.2} {...line} />
        <Path d="M9.5 9h5M13 16.5h2" {...line} />
        {dot(10.3, 16.5, 1.2)}
      </>);
      break;
    case 'eye':
      body = (<>
        <Path d="M3 12c2.5-4.2 5.5-6 9-6s6.5 1.8 9 6c-2.5 4.2-5.5 6-9 6s-6.5-1.8-9-6z" {...line} />
        {dot(12, 12, 2.3)}
      </>);
      break;
    case 'bell':
      body = (<>
        <Path d="M6.5 16v-4.5a5.5 5.5 0 0 1 11 0V16" {...line} />
        <Path d="M5 16h14" {...line} />
        {dot(12, 19.6)}
      </>);
      break;
    case 'flag':
      body = (<>
        <Path d="M7 6.5V20" {...line} />
        <Path d="M7 7h9.5l-2.3 3.2L16.5 13.5H7" {...line} />
        {dot(7, 4.2)}
      </>);
      break;
    case 'drop':
      body = (<>
        <Path d="M12 4c3.5 4.2 5.5 7 5.5 9.5a5.5 5.5 0 0 1-11 0C6.5 11 8.5 8.2 12 4z" {...line} />
        {dot(10.2, 14.6, 1.2)}
      </>);
      break;
    case 'walk':
      body = (<>
        <Ellipse cx={9} cy={16} rx={2.3} ry={3.6} rotation={-12} origin="9, 16" {...line} />
        <Ellipse cx={15.5} cy={8.5} rx={2.3} ry={3.6} rotation={12} origin="15.5, 8.5" {...line} stroke={accent} />
      </>);
      break;
    case 'read':
      body = (<>
        <Path d="M12 7c-2-1.5-4.5-2-7-1.5V18c2.5-.5 5 0 7 1.5 2-1.5 4.5-2 7-1.5V5.5C16.5 5 14 5.5 12 7z" {...line} />
        <Path d="M12 7v12.5" {...line} />
        {dot(15.6, 10.2, 1.1)}
      </>);
      break;
    case 'flame':
      body = (<>
        <Path d="M12 4c1 3 4.5 5 4.5 9a4.5 4.5 0 0 1-9 0c0-1.8.9-3 2-4 .2 1.2.8 1.8 1.5 2C11.2 8.5 11.2 6.2 12 4z" {...line} />
        {dot(12, 14.2, 1.3)}
      </>);
      break;
    case 'voice':
      body = (<>
        <Path d="M6 10v4M10 7v10M18 11v2" {...line} />
        <Path d="M14 9v6" {...line} stroke={accent} />
      </>);
      break;
    case 'rule':
      body = (<>
        <Rect x={3.5} y={8} width={17} height={8} rx={2.6} {...line} />
        <Path d="M7.5 8v3M11 8v2M14.5 8v3" {...line} />
        <Path d="M18 8v2" {...line} stroke={accent} />
      </>);
      break;
    case 'ling':
      body = (<>
        <Circle cx={12} cy={12} r={7.5} {...line} />
        {dot(12, 12, 2.4)}
      </>);
      break;
    case 'swap':
      body = (<>
        <Path d="M5 9h13M15 6l3 3-3 3" {...line} />
        <Path d="M19 15H6M9 12l-3 3 3 3" {...line} />
      </>);
      break;
    case 'down': body = <Path d="M7 10l5 5 5-5" {...line} />; break;
    case 'x': body = <Path d="M7 7l10 10M17 7L7 17" {...line} />; break;
    case 'back': body = <Path d="M14.5 6.5L9 12l5.5 5.5" {...line} />; break;
    case 'chev': body = <Path d="M9.5 6.5L15 12l-5.5 5.5" {...line} />; break;
    case 'check': body = <Path d="M5.5 12.5l4.2 4.2L18.5 8" {...line} />; break;
    case 'go': body = <Path d="M5 12h13M13 7l5 5-5 5" {...line} />; break;
  }
  return <Svg width={size} height={size} viewBox="0 0 24 24">{body}</Svg>;
}

/** Glyphe d'un type de Ling ou d'une activité comprise dans la phrase. */
export function glyphForText(text: string): GlyphName {
  const t = text.toLowerCase();
  if (/eau|boire|boisson/.test(t)) return 'drop';
  if (/march|cour|pas|km|sport|rand/.test(t)) return 'walk';
  if (/lire|lectur|livre|page|etud|étud|bible/.test(t)) return 'read';
  if (/pri[eè]r|medit|méd|jeun|jeûn/.test(t)) return 'flame';
  return 'target';
}
