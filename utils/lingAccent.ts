import type { Task } from '@/utils/types';

/** Couleurs choisies à la main pour une Ling (discrètes, lisibles en clair comme en sombre). */
export const LING_COLORS: { hex: string; label: string }[] = [
  { hex: '#9A6F08', label: 'Or' },
  { hex: '#1B7F5A', label: 'Vert' },
  { hex: '#3E5C9A', label: 'Bleu' },
  { hex: '#8A4FA0', label: 'Violet' },
  { hex: '#C2563B', label: 'Brique' },
  { hex: '#2F8F9D', label: 'Turquoise' },
  { hex: '#6B7A2E', label: 'Olive' },
  { hex: '#B0547A', label: 'Rose' },
  { hex: '#5A6478', label: 'Ardoise' },
];

const HEX = /^#[0-9a-fA-F]{6}$/;

/** Couleur choisie par l'utilisateur pour cette Ling, sinon undefined (couleur automatique). */
export function lingAccent(task: Pick<Task, 'appearance'> | null | undefined): string | undefined {
  const a = task?.appearance;
  return a && a.mode !== 'auto' && a.color && HEX.test(a.color) ? a.color : undefined;
}

/** Nouvelle apparence : couleur choisie (hex) ou automatique (null). Les autres réglages sont conservés. */
export function appearanceWithColor(task: Pick<Task, 'appearance'>, hex: string | null): NonNullable<Task['appearance']> {
  const { color: _c, ...rest } = task.appearance ?? { mode: 'auto' as const };
  void _c;
  return hex ? { ...rest, mode: rest.mode === 'illustrated' ? 'illustrated' : 'solid', color: hex } : { ...rest, mode: 'auto' };
}
