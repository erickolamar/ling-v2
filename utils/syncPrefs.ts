import { Platform } from 'react-native';

/**
 * Réglages d'apparence lus de façon synchrone au démarrage (le style des cartes
 * et la palette sont figés à l'import des écrans).
 * Web : localStorage. Mobile : petit fichier JSON dans le dossier de l'application.
 */
type Store = Record<string, string>;
let cache: Store | null = null;

function nativeFile() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { File, Paths } = require('expo-file-system') as typeof import('expo-file-system');
  return new File(Paths.document, 'ling-prefs.json');
}

function load(): Store {
  if (cache) return cache;
  cache = {};
  if (Platform.OS === 'web') return cache;
  try {
    const file = nativeFile();
    if (file.exists) cache = JSON.parse(file.textSync()) as Store;
  } catch { cache = {}; }
  return cache;
}

export function readPref(key: string): string | null {
  if (Platform.OS === 'web') {
    try { return typeof window !== 'undefined' ? window.localStorage.getItem(key) : null; } catch { return null; }
  }
  return load()[key] ?? null;
}

export function writePref(key: string, value: string) {
  if (Platform.OS === 'web') {
    try { window.localStorage.setItem(key, value); } catch { /* ignore */ }
    return;
  }
  try {
    const store = { ...load(), [key]: value };
    cache = store;
    const file = nativeFile();
    if (!file.exists) file.create();
    file.write(JSON.stringify(store));
  } catch { /* ignore */ }
}
