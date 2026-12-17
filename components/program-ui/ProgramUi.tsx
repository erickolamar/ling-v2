import { Ionicons } from '@expo/vector-icons';
import { DateInput, TimeInput } from '@/components/kit/DateTimeInput';
import type { ComponentProps, ReactNode } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';

import { activePalette, activePalette as p } from '@/utils/activePalette';

export const gold = p.gold;
export const onGold = p.primaryText;

export const statusColors = {
  ok: '#4FD1A1',
  warn: activePalette.warning,
  soon: '#7FB2FF',
  bad: p.danger,
  gold: p.gold,
  muted: p.textMuted,
} as const;

export type ProgramTone = keyof typeof statusColors;
export type ProgramIconName = ComponentProps<typeof Ionicons>['name'];

export function ProgramIcon({ name, size = 20, color = gold }: { name: ProgramIconName; size?: number; color?: string }) {
  return <Ionicons name={name} size={size} color={color} />;
}

export function ProgramButton({ label, onPress, variant = 'primary', disabled, icon, trailingIcon, full, busy = false, style }: {
  label: string;
  onPress?: () => void;
  variant?: 'primary' | 'line' | 'link';
  disabled?: boolean;
  icon?: ProgramIconName;
  trailingIcon?: ProgramIconName;
  full?: boolean;
  busy?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const isLink = variant === 'link';
  const iconColor = isLink ? gold : variant === 'primary' ? onGold : p.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled || busy, busy }}
      onPress={onPress}
      disabled={disabled || busy}
      style={({ pressed }) => [
        styles.button,
        variant === 'primary' && styles.buttonPrimary,
        variant === 'line' && styles.buttonLine,
        isLink && styles.buttonLink,
        full && styles.buttonFull,
        pressed && !disabled && !busy && styles.pressed,
        (disabled || busy) && styles.disabled,
        style,
      ]}
    >
      {icon ? <ProgramIcon name={icon} size={isLink ? 14 : 18} color={iconColor} /> : null}
      <Text style={[
        styles.buttonText,
        variant === 'primary' && styles.buttonTextPrimary,
        isLink && styles.buttonTextLink,
      ]}>{label}</Text>
      {trailingIcon ? <ProgramIcon name={trailingIcon} size={isLink ? 14 : 18} color={iconColor} /> : null}
    </Pressable>
  );
}

export function ProgramCard({ children, highlight, style, onPress, accessibilityLabel }: {
  children: ReactNode;
  highlight?: boolean;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  accessibilityLabel?: string;
}) {
  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPress={onPress}
        style={({ pressed }) => [styles.card, highlight && styles.cardHighlight, pressed && styles.cardPressed, style]}
      >
        {children}
      </Pressable>
    );
  }
  return <View style={[styles.card, highlight && styles.cardHighlight, style]}>{children}</View>;
}

export function ProgramProgressBar({ value, height = 6 }: { value: number; height?: number }) {
  const percent = Math.max(0, Math.min(100, Math.round(value * 100)));
  return (
    <View style={[styles.progressTrack, { height, borderRadius: height }]}>
      <View style={[styles.progressFill, { width: `${percent}%`, borderRadius: height }]} />
    </View>
  );
}

export function ProgramRing({ fraction, size = 92, big, small, tone = 'gold', bigTone = 'gold' }: {
  fraction: number;
  size?: number;
  big: string;
  small?: string;
  tone?: ProgramTone;
  bigTone?: 'gold' | 'text';
}) {
  const value = Math.max(0, Math.min(1, fraction));
  const radius = 42;
  const strokeWidth = 9;
  const circumference = 2 * Math.PI * radius;
  const bigSize = size >= 88 ? 22 : 11;
  const smallSize = size >= 88 ? 12 : 10;
  return (
    <View accessibilityLabel={`${Math.round(value * 100)} %`} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Circle cx={50} cy={50} r={radius} fill="none" stroke={p.surfaceElevated} strokeWidth={strokeWidth} />
        <Circle
          cx={50}
          cy={50}
          r={radius}
          fill="none"
          stroke={statusColors[tone]}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - value)}
          rotation={-90}
          originX={50}
          originY={50}
        />
      </Svg>
      <View style={styles.ringCenter}>
        <Text style={[styles.ringBig, { fontSize: bigSize, lineHeight: Math.round(bigSize * 1.18) }, bigTone === 'gold' && { color: gold }]}>{big}</Text>
        {small ? <Text style={[styles.ringSmall, { fontSize: smallSize, lineHeight: Math.round(smallSize * 1.3) }]}>{small}</Text> : null}
      </View>
    </View>
  );
}

export function ProgramBadge({ label, tone = 'gold' }: { label: string; tone?: ProgramTone }) {
  const color = statusColors[tone];
  return (
    <View style={[styles.badge, { borderColor: color, backgroundColor: `${color}1F` }]}>
      <Text style={[styles.badgeText, { color }]}>{label}</Text>
    </View>
  );
}

export function ProgramChip({ label, icon }: { label: string; icon?: ProgramIconName }) {
  return (
    <View style={styles.chip}>
      {icon ? <ProgramIcon name={icon} size={13} color={gold} /> : null}
      <Text style={styles.chipText}>{label}</Text>
    </View>
  );
}

export function ProgramStat({ icon, label, first }: { icon: ProgramIconName; label: string; first?: boolean }) {
  return (
    <View style={[styles.stat, !first && styles.statDivider]}>
      <ProgramIcon name={icon} size={20} color={gold} />
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

export type ProgramRowData = { icon: ProgramIconName; label: string; value: string; tone?: 'gold' | 'text' | 'muted' };

export function ProgramRows({ data }: { data: ProgramRowData[] }) {
  return (
    <View style={styles.rows}>
      {data.map((row, index) => (
        <View key={row.label} style={[styles.row, index > 0 && styles.rowDivider]}>
          <ProgramIcon name={row.icon} size={19} color={gold} />
          <Text style={styles.rowLabel}>{row.label}</Text>
          <Text style={[styles.rowValue, row.tone === 'text' && styles.rowValueText, row.tone === 'muted' && styles.rowValueMuted]}>{row.value}</Text>
        </View>
      ))}
    </View>
  );
}

export function ProgramWarning({ children, tone = 'warn' }: { children: ReactNode; tone?: ProgramTone }) {
  return (
    <View style={styles.warning}>
      <ProgramIcon name="warning-outline" size={18} color={statusColors[tone]} />
      <Text style={styles.warningText}>{children}</Text>
    </View>
  );
}

export function ProgramReminderBox({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.reminderBox}>
      <ProgramIcon name="notifications-outline" size={20} color={gold} />
      <View style={styles.flex}>
        <Text style={styles.reminderTitle}>{title}</Text>
        <Text style={styles.reminderText}>{children}</Text>
      </View>
    </View>
  );
}

export function ProgramActionTile({ icon, label, tone, onPress, disabled, style }: {
  icon: ProgramIconName;
  label: string;
  tone: ProgramTone;
  onPress: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const color = statusColors[tone];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.actionTile, pressed && !disabled && styles.pressed, disabled && styles.disabled, style]}
    >
      <View style={[styles.actionIcon, { borderColor: color }]}>
        <ProgramIcon name={icon} size={18} color={color} />
      </View>
      <Text style={styles.actionLabel}>{label}</Text>
    </Pressable>
  );
}

export function ProgramCheckbox({ checked, onChange, label, description, disabled }: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled: !!disabled }}
      onPress={() => onChange(!checked)}
      disabled={disabled}
      style={({ pressed }) => [styles.checkbox, pressed && !disabled && styles.pressed, disabled && styles.disabled]}
    >
      <View style={[styles.checkboxBox, checked && styles.checkboxBoxChecked]}>
        {checked ? <ProgramIcon name="checkmark" size={16} color={onGold} /> : null}
      </View>
      <View style={styles.flex}>
        <Text style={styles.checkboxLabel}>{label}</Text>
        {description ? <Text style={styles.checkboxDescription}>{description}</Text> : null}
      </View>
    </Pressable>
  );
}

export function ProgramSegmented<T extends string>({ options, value, onChange, label }: {
  options: readonly { id: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <View accessibilityLabel={label} style={styles.segmented}>
      {options.map((option) => {
        const active = option.id === value;
        return (
          <Pressable
            key={option.id}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(option.id)}
            style={({ pressed }) => [styles.segment, active && styles.segmentActive, pressed && styles.pressed]}
          >
            <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function ProgramField({ label, value, onChangeText, placeholder, hint, error, multiline, keyboardType, autoCapitalize = 'none', maxLength }: {
  label?: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  hint?: string;
  error?: string;
  multiline?: boolean;
  keyboardType?: TextInputProps['keyboardType'];
  autoCapitalize?: TextInputProps['autoCapitalize'];
  maxLength?: number;
}) {
  return (
    <View style={styles.field}>
      {label ? <Text style={styles.fieldLabel}>{label}</Text> : null}
      {placeholder === 'AAAA-MM-JJ' ? <DateInput accessibilityLabel={label || placeholder} value={value} onChangeText={onChangeText} style={styles.input} />
        : placeholder === 'HH:MM' ? <TimeInput accessibilityLabel={label || placeholder} value={value} onChangeText={onChangeText} style={styles.input} />
        : <TextInput
        accessibilityLabel={label || placeholder}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={p.textMuted}
        style={[styles.input, multiline && styles.inputMultiline]}
        multiline={multiline}
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
        autoCorrect={false}
        maxLength={maxLength}
      />}
      {hint ? <Text style={styles.fieldHint}>{hint}</Text> : null}
      {error ? <Text accessibilityRole="alert" style={styles.fieldError}>{error}</Text> : null}
    </View>
  );
}

export function ProgramModal({ visible, onClose, title, subtitle, icon, floatingIcon, children, footer, error, dismissible = true }: {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle?: ReactNode;
  icon?: ProgramIconName;
  floatingIcon?: ProgramIconName;
  children?: ReactNode;
  footer?: ReactNode;
  error?: string;
  dismissible?: boolean;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.modalBackdrop}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Fermer la modale"
          style={StyleSheet.absoluteFill}
          onPress={dismissible ? onClose : undefined}
        />
        <View style={[styles.sheet, floatingIcon && styles.sheetFloating, { paddingBottom: Math.max(insets.bottom, 14) + 10 }]}>
          {dismissible ? (
            <Pressable onPress={onClose} style={styles.sheetClose} accessibilityRole="button" accessibilityLabel="Fermer">
              <ProgramIcon name="close" size={22} color={p.text} />
            </Pressable>
          ) : null}
          {floatingIcon ? (
            <View style={styles.sheetFloatingWrap} pointerEvents="none">
              <View style={styles.sheetFloatingIcon}>
                <ProgramIcon name={floatingIcon} size={26} color={gold} />
              </View>
            </View>
          ) : null}
          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[styles.sheetContent, floatingIcon && styles.sheetContentFloating]}
          >
            {icon ? (
              <View style={styles.sheetIcon}>
                <ProgramIcon name={icon} size={28} color={gold} />
              </View>
            ) : null}
            <Text accessibilityRole="header" style={styles.sheetTitle}>{title}</Text>
            {subtitle ? <Text style={styles.sheetSubtitle}>{subtitle}</Text> : null}
            {children}
            {error ? <Text accessibilityRole="alert" style={styles.sheetError}>{error}</Text> : null}
          </ScrollView>
          {footer ? <View style={styles.sheetFooter}>{footer}</View> : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.78 },
  disabled: { opacity: 0.45 },
  card: {
    minWidth: 0,
    gap: 10,
    padding: 15,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: p.border,
    backgroundColor: p.surface,
  },
  cardHighlight: {
    borderColor: 'rgba(241,199,119,0.55)',
    backgroundColor: p.surfaceSecondary,
  },
  cardPressed: { opacity: 0.86 },
  button: {
    minHeight: 48,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  buttonPrimary: { backgroundColor: gold, borderColor: gold },
  buttonLine: { backgroundColor: 'transparent', borderColor: p.border },
  buttonLink: { minHeight: 44, paddingHorizontal: 8, backgroundColor: 'transparent', borderColor: 'transparent' },
  buttonFull: { alignSelf: 'stretch' },
  buttonText: { color: p.text, fontSize: 16, fontWeight: '700', textAlign: 'center' },
  buttonTextPrimary: { color: onGold },
  buttonTextLink: { color: gold, fontSize: 15, fontWeight: '600' },
  progressTrack: { backgroundColor: p.surfaceElevated, overflow: 'hidden', flex: 1, minWidth: 20 },
  progressFill: { backgroundColor: gold },
  ringCenter: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
  ringBig: { color: p.text, fontWeight: '800', textAlign: 'center' },
  ringSmall: { color: p.textMuted, textAlign: 'center' },
  badge: { alignSelf: 'flex-start', borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 3 },
  badgeText: { fontSize: 12, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase' },
  chip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(241,199,119,0.10)',
    borderWidth: 1,
    borderColor: 'rgba(241,199,119,0.35)',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  chipText: { color: gold, fontSize: 12 },
  stat: { flex: 1, alignItems: 'center', gap: 6, paddingHorizontal: 4 },
  statDivider: { borderLeftWidth: 1, borderLeftColor: p.border },
  statLabel: { color: p.textMuted, fontSize: 12, lineHeight: 16, textAlign: 'center' },
  rows: { borderWidth: 1, borderColor: p.border, borderRadius: 16, backgroundColor: p.surface, marginBottom: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12 },
  rowDivider: { borderTopWidth: 1, borderTopColor: p.border },
  rowLabel: { color: p.text, fontSize: 14, width: 86 },
  rowValue: { flex: 1, minWidth: 0, color: gold, fontSize: 13.5, fontWeight: '600', lineHeight: 18 },
  rowValueText: { color: p.text },
  rowValueMuted: { color: p.textMuted },
  warning: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingHorizontal: 4, marginBottom: 14 },
  warningText: { flex: 1, color: p.textMuted, fontSize: 14, lineHeight: 20 },
  reminderBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderWidth: 1,
    borderColor: 'rgba(241,199,119,0.35)',
    borderRadius: 16,
    padding: 12,
    marginBottom: 14,
  },
  reminderTitle: { color: gold, fontSize: 16, fontWeight: '700', marginBottom: 2 },
  reminderText: { color: p.textMuted, fontSize: 14, lineHeight: 20 },
  actionTile: {
    minHeight: 88,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: p.border,
    backgroundColor: p.surface,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    padding: 8,
  },
  actionIcon: { width: 36, height: 36, borderRadius: 18, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  actionLabel: { color: p.text, fontSize: 14, fontWeight: '600', textAlign: 'center' },
  checkbox: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, minHeight: 44, paddingVertical: 8 },
  checkboxBox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: p.textMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  checkboxBoxChecked: { backgroundColor: gold, borderColor: gold },
  checkboxLabel: { color: p.text, fontSize: 15, lineHeight: 21 },
  checkboxDescription: { color: p.textMuted, fontSize: 13, lineHeight: 18, marginTop: 2 },
  segmented: { flexDirection: 'row', backgroundColor: p.surfaceElevated, borderRadius: 12, padding: 3, gap: 3 },
  segment: { flex: 1, minHeight: 40, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, paddingVertical: 6 },
  segmentActive: { backgroundColor: gold },
  segmentText: { color: p.textMuted, fontSize: 13, fontWeight: '600', textAlign: 'center', lineHeight: 17 },
  segmentTextActive: { color: onGold },
  field: { gap: 5, minWidth: 0 },
  fieldLabel: { color: p.textSecondary, fontSize: 13, lineHeight: 18 },
  input: {
    backgroundColor: p.surfaceElevated,
    borderWidth: 1,
    borderColor: p.border,
    borderRadius: 12,
    color: p.text,
    minHeight: 60,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 20, fontWeight: '700', },
  inputMultiline: { minHeight: 76, textAlignVertical: 'top', paddingTop: 10, fontSize: 20, fontWeight: '700', },
  fieldHint: { color: p.textMuted, fontSize: 12, lineHeight: 17 },
  fieldError: { color: p.danger, fontSize: 13, lineHeight: 18 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(3,8,16,0.68)',
    justifyContent: 'flex-end',
    padding: 12,
  },
  sheet: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    maxHeight: '88%',
    backgroundColor: p.surfaceSecondary,
    borderWidth: 1,
    borderColor: p.border,
    borderRadius: 26,
    position: 'relative',
  },
  sheetFloating: { marginTop: 34 },
  sheetClose: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 3,
  },
  sheetFloatingWrap: { position: 'absolute', top: -32, left: 0, right: 0, alignItems: 'center', zIndex: 2 },
  sheetFloatingIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 2,
    borderColor: gold,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: p.surfaceSecondary,
  },
  sheetContent: { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 4, gap: 0 },
  sheetContentFloating: { paddingTop: 44 },
  sheetIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 2,
    borderColor: gold,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: 12,
    backgroundColor: p.surfaceSecondary,
  },
  sheetTitle: { color: p.text, fontSize: 24, fontWeight: '700', textAlign: 'center', lineHeight: 29, paddingHorizontal: 28 },
  sheetSubtitle: { color: p.textMuted, fontSize: 14, lineHeight: 20, textAlign: 'center', marginTop: 6, marginBottom: 14 },
  sheetError: { color: p.danger, fontSize: 14, lineHeight: 20, marginTop: 10, marginBottom: 4 },
  sheetFooter: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 10, alignItems: 'stretch' },
});
