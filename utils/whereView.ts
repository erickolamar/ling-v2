import { useEffect, useState } from 'react';

import { readPref, writePref } from '@/utils/syncPrefs';

/** Présentation du bloc « Où j'en suis », choisie une fois pour tous les tableaux de bord. */
export type WhereView = 'days' | 'ring' | 'strip';
export const WHERE_VIEWS: { id: WhereView; label: string; hint: string }[] = [
  { id: 'days', label: 'Les 3 jours', hint: 'Ce qui s’est passé, jour par jour' },
  { id: 'ring', label: 'L’anneau', hint: 'Un trait par jour, en cercle' },
  { id: 'strip', label: 'La frise', hint: 'Tous les jours alignés' },
];
const KEY = 'ling.whereView.v1';
const isView = (value: unknown): value is WhereView => WHERE_VIEWS.some((view) => view.id === value);
const listeners = new Set<(view: WhereView) => void>();
const stored = (): WhereView => { const value = readPref(KEY); return isView(value) ? value : 'days'; };

export function useWhereView() {
  const [view, setView] = useState<WhereView>('days');
  useEffect(() => { setView(stored()); listeners.add(setView); return () => { listeners.delete(setView); }; }, []);
  return { view, set: (next: WhereView) => { writePref(KEY, next); listeners.forEach((listener) => listener(next)); } };
}
