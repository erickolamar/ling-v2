import { Alert, Platform } from 'react-native';

/**
 * Sur le web, React Native ne fournit pas d'implémentation de Alert :
 * les confirmations et messages sont silencieusement ignorés.
 * Ce shim rétablit les dialogues bloquants du navigateur et exécute
 * le bouton non-annulé lorsque l'utilisateur confirme.
 */
if (Platform.OS === 'web' && typeof window !== 'undefined') {
  const webAlert = (
    title?: string,
    message?: string,
    buttons?: { text?: string; style?: string; onPress?: () => void }[],
  ) => {
    const text = [title, message].filter(Boolean).join('\n\n');
    if (buttons && buttons.length > 0) {
      const confirmed = window.confirm(text);
      const action = confirmed
        ? buttons.find((button) => button.style !== 'cancel') ?? buttons[buttons.length - 1]
        : buttons.find((button) => button.style === 'cancel');
      action?.onPress?.();
      return;
    }
    window.alert(text);
  };

  try {
    (Alert as unknown as { alert: typeof webAlert }).alert = webAlert;
  } catch {
    // certains environnements exposent Alert en lecture seule
  }
}
