import { useEffect, useState } from 'react';
import { readPref, writePref } from '@/utils/syncPrefs';

/**
 * Options de confort (réglages de l'utilisateur, conservés sur l'appareil) :
 *  - largeText : textes et boutons plus grands (appliqué au démarrage suivant) ;
 *  - kidMode : mots simples, gros boutons (Ma journée Simple) ;
 *  - showNumbers : pourcentages et valeurs (désactivé = seulement fait / pas fait).
 */
export type Comfort = { largeText: boolean; kidMode: boolean; showNumbers: boolean };
export const LARGE_TEXT_SCALE = 1.25;

const KEYS = { largeText: 'ling.comfort.largeText.v1', kidMode: 'ling.comfort.kidMode.v1', showNumbers: 'ling.comfort.showNumbers.v1' } as const;
const read = (k: keyof Comfort, fallback: boolean) => {
  try { const v = readPref(KEYS[k]); return v == null ? fallback : v === '1'; } catch { return fallback; }
};

let current: Comfort = { largeText: read('largeText', false), kidMode: read('kidMode', false), showNumbers: read('showNumbers', true) };
const listeners = new Set<(c: Comfort) => void>();

export const comfort = () => current;

export function setComfort(key: keyof Comfort, value: boolean) {
  current = { ...current, [key]: value };
  writePref(KEYS[key], value ? '1' : '0');
  listeners.forEach((fn) => fn(current));
}

export function useComfort(): Comfort {
  const [value, setValue] = useState(current);
  useEffect(() => { listeners.add(setValue); setValue(current); return () => { listeners.delete(setValue); }; }, []);
  return value;
}
