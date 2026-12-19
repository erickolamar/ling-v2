import { Redirect, useLocalSearchParams } from 'expo-router';

/**
 * Ancien écran de réglages de la liste à compter : il n'existe plus qu'un seul parcours de paramétrage.
 * Cette route (anciens liens) renvoie vers l'assistant, prérempli par la Ling (colonnes comprises).
 */
export default function CountingListSettingsScreen() {
  const { taskId } = useLocalSearchParams<{ taskId?: string }>();
  return <Redirect href={{ pathname: '/LingWizardScreen', params: { taskId: taskId ?? '', mode: 'settings' } } as never} />;
}
