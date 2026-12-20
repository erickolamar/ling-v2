import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

import type { Task } from '@/utils/types';

/**
 * Niveau d'affichage (Simple / Détaillé / Complet) : ce que l'utilisateur veut voir.
 * À ne pas confondre avec le niveau de suivi du plan d'engagement (Libre / Vigilant / Rigoureux), qui décide de ce qu'on JUGE.
 * - simple : fait / pas fait (« ai-je fait ce que j'avais dit ? »)
 * - equilibre : progression et rythme (affichage historique)
 * - complet : écarts, tolérance d'heure, justifications, preuves
 * Les données restent complètes ; seul l'affichage change.
 */
export type TrackingLevel = 'simple' | 'equilibre' | 'complet';

export const TRACKING_LEVELS: { id: TrackingLevel; label: string; hint: string }[] = [
  { id: 'simple', label: 'Simple', hint: 'Fait ou pas fait' },
  { id: 'equilibre', label: 'Détaillé', hint: 'Progression et rythme' },
  { id: 'complet', label: 'Complet', hint: 'Écarts, heures, justifications' },
];

export const DEFAULT_TRACKING_LEVEL: TrackingLevel = 'equilibre';
const KEY = 'ling.trackingLevel.v1';
export const LEVEL_CHOSEN_KEY = 'ling.trackingLevelChosen.v1';

let current: TrackingLevel = DEFAULT_TRACKING_LEVEL;
let loaded = false;
let loading: Promise<void> | null = null;
const listeners = new Set<(level: TrackingLevel) => void>();

export function isTrackingLevel(value: unknown): value is TrackingLevel {
  return value === 'simple' || value === 'equilibre' || value === 'complet';
}

/** Anciennes valeurs enregistrées : « rigoureux » désignait l'affichage Complet. Elles restent lues, jamais réécrites d'office. */
export function normalizeTrackingLevel(value: unknown): TrackingLevel | undefined {
  if (value === 'rigoureux') return 'complet';
  return isTrackingLevel(value) ? value : undefined;
}

function load(): Promise<void> {
  if (loaded) return Promise.resolve();
  if (!loading) {
    loading = AsyncStorage.getItem(KEY)
      .then((raw) => { const level = normalizeTrackingLevel(raw); if (level) current = level; })
      .catch(() => undefined)
      .finally(() => { loaded = true; listeners.forEach((fn) => fn(current)); });
  }
  return loading;
}

export function setGlobalTrackingLevel(level: TrackingLevel) {
  current = level;
  loaded = true;
  AsyncStorage.setItem(KEY, level).catch(() => undefined);
  listeners.forEach((fn) => fn(level));
}

/** Niveau effectif d'une Ling : son réglage propre, sinon le niveau global. */
export function trackingLevelOf(task: Pick<Task, 'trackingLevel'> | null | undefined, global: TrackingLevel): TrackingLevel {
  return normalizeTrackingLevel(task?.trackingLevel) ?? global;
}

export function useTrackingLevel() {
  const [level, setLevel] = useState<TrackingLevel>(current);
  const [ready, setReady] = useState(loaded);
  useEffect(() => {
    listeners.add(setLevel);
    void load().then(() => { setLevel(current); setReady(true); });
    return () => { listeners.delete(setLevel); };
  }, []);
  const update = useCallback((next: TrackingLevel) => setGlobalTrackingLevel(next), []);
  return { level, setLevel: update, ready, isSimple: level === 'simple', isComplete: level === 'complet' };
}
