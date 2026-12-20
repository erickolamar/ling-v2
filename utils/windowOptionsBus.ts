type Listener = (taskId: string) => void;
const listeners = new Set<Listener>();

/** Ouvre la feuille courte « Options de la fenêtre » (montée une seule fois à la racine). */
export function openWindowOptions(taskId: string) {
  listeners.forEach((listener) => listener(taskId));
}
export function onWindowOptions(listener: Listener) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
