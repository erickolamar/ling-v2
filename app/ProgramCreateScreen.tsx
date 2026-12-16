import { useLocalSearchParams, useRouter } from 'expo-router';

import { ProgramWizard } from '@/components/program-ui/ProgramWizard';

/**
 * Route `/ProgramCreateScreen` — assistant de paramétrage en 10 étapes.
 *
 * Paramètres d'entrée :
 * - `taskId` (facultatif) : absent = création d'un programme ; fourni = paramètres du programme
 *   existant (les séances déjà générées sont conservées, le service createProgramSessions ne les
 *   remplace pas). Le wizard peut aussi être importé directement :
 *   `import { ProgramWizard } from '@/components/program-ui/ProgramWizard'`.
 * - `mode` : `create` | `settings` (par défaut `settings` si `taskId` est fourni, sinon `create`).
 * - `afterSave` : `sessions` (défaut) ouvre `/ProgramSessionsScreen?taskId=…` comme aujourd'hui ;
 *   `back` revient à l'écran précédent (utile pour une fenêtre de paramètres ouverte depuis le suivi,
 *   les paramètres ou la vue détaillée).
 * - `fromPlan=1` ou `returnTo=plan` : équivaut à `afterSave=back` — utilisé par M1 « Paramètres
 *   spécifiques » pour revenir à la modale de confirmation (M1 se rafraîchit via son abonnement)
 *   au lieu d'ouvrir le suivi. Sans ce paramètre, le comportement existant est inchangé
 *   (Mes Ling, création, configuration depuis le suivi → `/ProgramSessionsScreen`).
 * - `returnTo` (facultatif) : nom de route vers laquelle revenir après enregistrement, avec `taskId`
 *   ajouté en paramètre (ex. `returnTo=/TaskDetailParamScreen`).
 */
export default function ProgramCreateScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    taskId?: string;
    mode?: string;
    afterSave?: string;
    returnTo?: string;
    fromPlan?: string;
    presetName?: string;
    presetStart?: string;
    presetDays?: string;
    presetAuto?: string;
  }>();
  const taskId = typeof params.taskId === 'string' && params.taskId ? params.taskId : undefined;
  const modeParam = typeof params.mode === 'string' ? params.mode : undefined;
  const afterSave = typeof params.afterSave === 'string' ? params.afterSave : undefined;
  const returnTo = typeof params.returnTo === 'string' && params.returnTo ? params.returnTo : undefined;
  const fromPlan = params.fromPlan === '1' || params.fromPlan === 'true' || returnTo === 'plan';
  const mode: 'create' | 'settings' = modeParam === 'create' || modeParam === 'settings'
    ? modeParam
    : taskId ? 'settings' : 'create';

  function handleSaved(id: string) {
    // M1 « Paramètres spécifiques » (ou une fenêtre de paramètres) : revenir à l'écran précédent.
    if (fromPlan || afterSave === 'back' || returnTo === 'back') {
      router.back();
      return;
    }
    if (returnTo) {
      router.replace({ pathname: returnTo as never, params: { taskId: id } } as never);
      return;
    }
    router.replace({ pathname: '/ProgramSessionsScreen', params: { taskId: id } } as never);
  }

  return (
    <ProgramWizard
      taskId={taskId}
      mode={mode}
      preset={!taskId ? { name: params.presetName, start: params.presetStart, days: Number(params.presetDays) || undefined, autoCreate: params.presetAuto === '1' } : undefined}
      onClose={() => router.back()}
      onSaved={handleSaved}
    />
  );
}
