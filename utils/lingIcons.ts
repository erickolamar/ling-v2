import type { ComponentProps } from 'react';
import { Ionicons } from '@expo/vector-icons';

import type { Task } from '@/utils/types';

export const lingIconKeys = [
  'finance',
  'people',
  'shopping',
  'drink',
  'book',
  'prayer',
  'sport',
  'health',
  'work',
  'home',
  'study',
  'travel',
  'food',
  'nature',
  'music',
  'art',
  'tech',
  'goal',
] as const;

export type LingIconKey = (typeof lingIconKeys)[number];

export type LingIconDefinition = {
  key: LingIconKey;
  label: string;
  icon: ComponentProps<typeof Ionicons>['name'];
  color: string;
  background: string;
};

export const lingIcons: Record<LingIconKey, LingIconDefinition> = {
  finance: { key: 'finance', label: 'Finance', icon: 'wallet-outline', color: '#F4C542', background: 'rgba(244,197,66,0.17)' },
  people: { key: 'people', label: 'Personnes', icon: 'people-outline', color: '#5AA9FF', background: 'rgba(90,169,255,0.16)' },
  shopping: { key: 'shopping', label: 'Achats', icon: 'cart-outline', color: '#FF9B54', background: 'rgba(255,155,84,0.16)' },
  drink: { key: 'drink', label: 'Boisson', icon: 'cafe-outline', color: '#D68BFF', background: 'rgba(214,139,255,0.16)' },
  book: { key: 'book', label: 'Lecture', icon: 'book-outline', color: '#F4C542', background: 'rgba(244,197,66,0.17)' },
  prayer: { key: 'prayer', label: 'Prière', icon: 'hand-left-outline', color: '#58D9B0', background: 'rgba(88,217,176,0.16)' },
  sport: { key: 'sport', label: 'Sport', icon: 'barbell-outline', color: '#FF7A7A', background: 'rgba(255,122,122,0.16)' },
  health: { key: 'health', label: 'Santé', icon: 'heart-outline', color: '#FF6E9C', background: 'rgba(255,110,156,0.16)' },
  work: { key: 'work', label: 'Travail', icon: 'briefcase-outline', color: '#8FA8FF', background: 'rgba(143,168,255,0.16)' },
  home: { key: 'home', label: 'Maison', icon: 'home-outline', color: '#F4C542', background: 'rgba(244,197,66,0.17)' },
  study: { key: 'study', label: 'Études', icon: 'school-outline', color: '#6FC3FF', background: 'rgba(111,195,255,0.16)' },
  travel: { key: 'travel', label: 'Voyage', icon: 'airplane-outline', color: '#58D9B0', background: 'rgba(88,217,176,0.16)' },
  food: { key: 'food', label: 'Repas', icon: 'restaurant-outline', color: '#FFA45B', background: 'rgba(255,164,91,0.16)' },
  nature: { key: 'nature', label: 'Nature', icon: 'leaf-outline', color: '#6FE08C', background: 'rgba(111,224,140,0.16)' },
  music: { key: 'music', label: 'Musique', icon: 'musical-notes-outline', color: '#D68BFF', background: 'rgba(214,139,255,0.16)' },
  art: { key: 'art', label: 'Création', icon: 'color-palette-outline', color: '#FF8CC8', background: 'rgba(255,140,200,0.16)' },
  tech: { key: 'tech', label: 'Technologie', icon: 'hardware-chip-outline', color: '#7FA8FF', background: 'rgba(127,168,255,0.16)' },
  goal: { key: 'goal', label: 'Objectif', icon: 'flag-outline', color: '#F4C542', background: 'rgba(244,197,66,0.17)' },
};

const keywordIcons: Array<[LingIconKey, string[]]> = [
  ['prayer', ['priere', 'prière', 'pray', 'spirituel']],
  ['finance', ['dette', 'budget', 'argent', 'depense', 'dépense', 'finance', 'cout', 'coût']],
  ['shopping', ['achat', 'course', 'shopping']],
  ['drink', ['coca', 'boisson', 'cafe', 'café', 'eau']],
  ['book', ['lecture', 'livre', 'bible', 'page']],
  ['sport', ['sport', 'marche', 'course', 'gym', 'entrainement', 'entraînement']],
  ['health', ['sante', 'santé', 'medic', 'médic', 'sommeil']],
  ['study', ['etude', 'étude', 'ecole', 'école', 'cours']],
  ['work', ['travail', 'projet', 'client', 'bureau']],
  ['home', ['maison', 'menage', 'ménage', 'chantier']],
  ['food', ['repas', 'manger', 'cuisine']],
  ['nature', ['jardin', 'nature', 'plante']],
  ['music', ['musique', 'piano', 'guitare']],
  ['tech', ['code', 'app', 'ordinateur', 'tech']],
];

export function inferLingIcon(task: Pick<Task, 'title' | 'description' | 'trackingType'>): LingIconKey {
  const text = `${task.title} ${task.description ?? ''}`.toLowerCase();
  for (const [key, words] of keywordIcons) {
    if (words.some((word) => text.includes(word))) return key;
  }
  if (task.trackingType === 'chronocompta') return 'sport';
  if (task.trackingType === 'list_calculated' || task.trackingType === 'pointage_calculation') return 'finance';
  return 'goal';
}

export function getLingIcon(task: Task): LingIconDefinition {
  const stored = task.appearance?.icon as LingIconKey | undefined;
  return (stored && lingIcons[stored]) || lingIcons[inferLingIcon(task)];
}
