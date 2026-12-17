import { useState, type ReactNode } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';
import { SafeAreaView } from 'react-native-safe-area-context';

import { activePalette as palette } from '@/utils/activePalette';
import { Press } from '@/components/kit/Press';
import { elevation, shape } from '@/components/kit/elevation';

export function FocusGrid<T>({ items, itemKey, renderItem, label, columns = 2, rows = 2 }: {
  items: readonly T[];
  itemKey: (item: T) => string;
  renderItem: (item: T) => ReactNode;
  label: string;
  columns?: 2 | 3;
  rows?: 1 | 2 | 3;
}) {
  const [page, setPage] = useState(0);
  const pageSize = columns * rows;
  const pages = Math.max(1, Math.ceil(items.length / pageSize));
  const current = Math.min(page, pages - 1);
  const visible = items.slice(current * pageSize, (current + 1) * pageSize);

  return (
    <View style={styles.grid}>
      {Array.from({ length: Math.ceil(visible.length / columns) }, (_, index) => (
        <View key={index} style={styles.row}>
          {visible.slice(index * columns, (index + 1) * columns).map((item) => (
            <View key={itemKey(item)} style={styles.cell}>{renderItem(item)}</View>
          ))}
          {Array.from({ length: Math.max(0, columns - (visible.length - index * columns)) }, (_, index) => (
            <View key={'empty-' + index} style={styles.cell} />
          ))}
        </View>
      ))}
      <FocusPager current={current} pages={pages} label={label} onPage={setPage} />
    </View>
  );
}

export function FocusPager({ current, pages, label, onPage }: {
  current: number;
  pages: number;
  label: string;
  onPage: (page: number) => void;
}) {
  return (
    <>{pages > 1 ? (
        <View style={styles.pagination} accessibilityLabel={label}>
          <FocusButton label="Précédent" disabled={current === 0} onPress={() => onPage(current - 1)} />
          <Text accessibilityLiveRegion="polite" style={styles.page}>{current + 1} / {pages}</Text>
          <FocusButton label="Suivant" disabled={current === pages - 1} onPress={() => onPage(current + 1)} />
        </View>
      ) : null}</>
  );
}

export function FocusButton({ label, onPress, disabled, primary }: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  primary?: boolean;
}) {
  return (
    <Press
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      onPress={onPress}
      disabled={disabled}
      feedback={disabled ? false : primary ? 'tap' : 'select'}
      style={[styles.button, !primary && elevation(1), primary && styles.primary, primary && elevation(2), disabled && styles.disabled]}
    >
      <Text style={[styles.buttonText, primary && styles.primaryText]}>{label}</Text>
    </Press>
  );
}

export function FocusDetails({ visible, title, onClose, children, compact, closeLabel }: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Petit modal centré (fenêtre presque vide) au lieu d'un plein écran. */
  compact?: boolean;
  /** Texte du bouton qui ferme le petit modal (ex. « Plus tard »). */
  closeLabel?: string;
}) {
  if (compact) {
    return (
      <Modal visible={visible} onRequestClose={onClose} transparent animationType="fade">
        <View style={styles.scrim}>
          <Pressable accessibilityLabel="Fermer" onPress={onClose} style={StyleSheet.absoluteFill} />
          <View style={styles.dialog}>
            <Text accessibilityRole="header" style={styles.dialogTitle}>{title.toUpperCase()}</Text>
            {children}
            <FocusButton label={closeLabel ?? 'Fermer'} onPress={onClose} />
          </View>
        </View>
      </Modal>
    );
  }
  return (
    <Modal visible={visible} onRequestClose={onClose} animationType="slide">
      <SafeAreaView style={styles.details}>
        <View style={styles.header}>
          <Text accessibilityRole="header" style={styles.title}>{title}</Text>
          <FocusButton label="Fermer" onPress={onClose} />
        </View>
        <ScrollView
          bounces={false}
          automaticallyAdjustKeyboardInsets
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.detailsContent}
        >
          {children}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  grid: { gap: 10, minWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'stretch', gap: 10 },
  cell: { flex: 1, minWidth: 0 },
  pagination: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4 },
  page: { color: palette.textSecondary, fontSize: 14, textAlign: 'center' },
  button: {
    borderWidth: 1, borderColor: palette.border, backgroundColor: palette.surface,
    minHeight: 48, justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 10, borderRadius: shape.control,
  },
  buttonText: { color: palette.text, fontSize: 14.5, fontWeight: '700', textAlign: 'center', letterSpacing: -0.1 },
  primary: { backgroundColor: palette.primary, borderColor: palette.primary },
  primaryText: { color: palette.primaryText },
  pressed: { opacity: 0.76 },
  disabled: { opacity: 0.4 },
  details: { flex: 1, backgroundColor: palette.background },
  header: { flexDirection: 'row', gap: 10, alignItems: 'center', padding: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: palette.border, backgroundColor: palette.background },
  title: { flex: 1, minWidth: 0, color: palette.text, fontSize: 24, fontWeight: '800', letterSpacing: -0.6 },
  scrim: { flex: 1, backgroundColor: palette.scrim, alignItems: 'center', justifyContent: 'center', padding: 22 },
  dialog: { width: '100%', maxWidth: 400, backgroundColor: palette.background, borderRadius: 22, padding: 18, gap: 12, ...elevation(2) },
  dialogTitle: { color: palette.textSecondary, fontSize: 12.5, fontWeight: '800', letterSpacing: 1, textAlign: 'center' },
  detailsContent: { alignSelf: 'center', width: '100%', maxWidth: 560, padding: 14, gap: 12 },
});
