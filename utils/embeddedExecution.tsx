import { useLocalSearchParams } from 'expo-router';
import { createContext, useContext, type ReactNode } from 'react';

const EmbeddedParams = createContext<Record<string, string> | null>(null);

/** Fournit les paramètres d'un écran d'exécution quand il est affiché comme page d'une exécution commune. */
export function EmbeddedExecution({ params, children }: { params: Record<string, string>; children: ReactNode }) {
  return <EmbeddedParams.Provider value={params}>{children}</EmbeddedParams.Provider>;
}

export function useIsEmbeddedExecution() {
  return useContext(EmbeddedParams) !== null;
}

/** Comme useLocalSearchParams, mais prend les paramètres de la page quand l'écran est intégré. */
export function useExecutionParams<T extends Record<string, string | undefined>>() {
  const embedded = useContext(EmbeddedParams);
  const route = useLocalSearchParams() as Record<string, string | undefined>;
  return (embedded ? { ...route, ...embedded } : route) as unknown as T;
}
