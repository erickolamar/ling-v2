import { StyleProp, StyleSheet, Text, TextInputProps, TextStyle, View, ViewStyle } from 'react-native';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';

import { DateInput, TimeInput } from '@/components/kit/DateTimeInput';
import { colors, radii, spacing } from '@/utils/theme';

type FormFieldProps = TextInputProps & {
  label: string;
  containerStyle?: StyleProp<ViewStyle>;
  labelStyle?: StyleProp<TextStyle>;
};

export function FormField({ label, multiline, style, containerStyle, labelStyle, ...props }: FormFieldProps) {
  return (
    <View style={[styles.wrapper, containerStyle]}>
      <Text style={[styles.label, labelStyle]}>{label}</Text>
      {props.placeholder === 'AAAA-MM-JJ' ? <DateInput accessibilityLabel={label} value={props.value ?? ''} onChangeText={props.onChangeText ?? (() => {})} style={[styles.input, style]} />
        : props.placeholder === 'HH:MM' ? <TimeInput accessibilityLabel={label} value={props.value ?? ''} onChangeText={props.onChangeText ?? (() => {})} style={[styles.input, style]} />
        : <TextInput accessibilityLabel={label} {...props} multiline={multiline} placeholderTextColor={colors.subtleText} style={[styles.input, multiline && styles.multiline, style]} />}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: 8 },
  label: { color: colors.text, fontSize: 15, fontWeight: '600' },
  input: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radii.md, borderWidth: 1, color: colors.text, minHeight: 60, paddingHorizontal: spacing.md, paddingVertical: 12, fontSize: 20, fontWeight: '700', },
  multiline: { minHeight: 96, textAlignVertical: 'top', fontSize: 20, fontWeight: '700', },
});
