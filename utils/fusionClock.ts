export type FusionCommand = 'start' | 'stop';

const handlers = new Set<(command: FusionCommand) => void>();

/** Chronos liés d'une combinaison : un ordre unique démarre ou arrête tous les chronos affichés. */
export function subscribeFusion(handler: (command: FusionCommand) => void) {
  handlers.add(handler);
  return () => { handlers.delete(handler); };
}

export function emitFusion(command: FusionCommand) {
  handlers.forEach((handler) => handler(command));
}
