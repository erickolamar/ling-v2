import { Ionicons } from '@expo/vector-icons';
import { StyleSheet } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { activePalette } from '@/utils/activePalette';
type LogoutIconButtonProps = {
  onPress: () => void | Promise<void>;
  accessibilityLabel?: string;
  disabled?: boolean;
};

export function LogoutIconButton({
  onPress,
  accessibilityLabel = 'Deconnexion',
  disabled = false,
}: LogoutIconButtonProps) {
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        pressed && !disabled && styles.buttonPressed,
        disabled && styles.buttonDisabled,
      ]}
    >
      <Ionicons name="log-out-outline" size={18} color={activePalette.textMuted}/>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    backgroundColor: activePalette.surface,
    borderColor: activePalette.border,
    borderRadius: 16,
    borderWidth: 1,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  buttonPressed: {
    opacity: 0.76,
  },
  buttonDisabled: {
    opacity: 0.45,
  },
});
