import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { activePalette } from '@/utils/activePalette';

export type MetricTarget =
  | { type: 'ling'; taskId: string }
  | { type: 'report'; taskId: string; executionId: string };

export type MetricNode = {
  id: string;
  label: string;
  value?: string;
  hint?: string;
  formula?: string;
  source?: string;
  period?: string;
  children?: MetricNode[];
  target?: MetricTarget;
};

type MetricSheetProps = {
  visible: boolean;
  root: MetricNode | null;
  onClose: () => void;
  onOpenTarget: (target: MetricTarget) => void;
};

const serif = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia',
});

export function MetricSheet({
  visible,
  root,
  onClose,
  onOpenTarget,
}: MetricSheetProps) {
  const insets = useSafeAreaInsets();
  const colors = activePalette;
  const [stack, setStack] = useState<MetricNode[]>([]);

  useEffect(() => {
    if (visible && root) setStack([root]);
    if (!visible) setStack([]);
  }, [visible, root]);

  const current = stack[stack.length - 1] ?? root ?? null;
  const breadcrumb = useMemo(
    () => stack.map((node) => node.label).join(' › '),
    [stack],
  );

  if (!current) return null;

  const openChild = (child: MetricNode) => {
    if (child.children?.length) {
      setStack((items) => [...items, child]);
      return;
    }
    if (child.target) {
      onClose();
      onOpenTarget(child.target);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              paddingBottom: Math.max(insets.bottom, 18),
            },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: colors.textMuted }]} />
          <View style={styles.header}>
            {stack.length > 1 ? (
              <Pressable
                onPress={() => setStack((items) => items.slice(0, -1))}
                style={styles.iconButton}
              >
                <Ionicons name="chevron-back" size={20} color={colors.text} />
              </Pressable>
            ) : (
              <View style={styles.iconButton} />
            )}
            <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
              {current.label}
            </Text>
            <Pressable onPress={onClose} style={styles.iconButton}>
              <Ionicons name="close" size={20} color={colors.textSecondary} />
            </Pressable>
          </View>

          <ScrollView
            style={{ maxHeight: 560 }}
            contentContainerStyle={styles.content}
            showsVerticalScrollIndicator={false}
          >
            {stack.length > 1 ? (
              <Text style={[styles.breadcrumb, { color: colors.textMuted }]} numberOfLines={2}>
                {breadcrumb}
              </Text>
            ) : null}

            <Text style={[styles.hero, { color: colors.text }]}>
              {current.value ?? '—'}
            </Text>
            {current.hint ? (
              <Text style={[styles.hint, { color: colors.textSecondary }]}>
                {current.hint}
              </Text>
            ) : null}

            {current.formula || current.source || current.period ? (
              <View
                style={[
                  styles.formulaCard,
                  {
                    backgroundColor: colors.surfaceSecondary,
                    borderColor: colors.border,
                  },
                ]}
              >
                {current.period ? (
                  <Text style={[styles.formulaLine, { color: colors.textMuted }]}>
                    {current.period}
                  </Text>
                ) : null}
                {current.formula ? (
                  <Text style={[styles.formulaLine, { color: colors.textSecondary }]}>
                    {current.formula}
                  </Text>
                ) : null}
                {current.source ? (
                  <Text style={[styles.formulaLine, { color: colors.textMuted }]}>
                    {current.source}
                  </Text>
                ) : null}
              </View>
            ) : null}

            {current.children?.length ? (
              <View style={[styles.list, { borderColor: colors.border }]}>
                {current.children.map((child) => {
                  const drillable = Boolean(child.children?.length || child.target);
                  return (
                    <Pressable
                      key={child.id}
                      onPress={() => openChild(child)}
                      disabled={!drillable}
                      style={({ pressed }) => [
                        styles.row,
                        { borderBottomColor: colors.border },
                        pressed && { backgroundColor: colors.surfaceSecondary },
                      ]}
                    >
                      <View style={styles.rowCopy}>
                        <Text style={[styles.rowLabel, { color: colors.text }]} numberOfLines={1}>
                          {child.label}
                        </Text>
                        {child.hint ? (
                          <Text style={[styles.rowHint, { color: colors.textSecondary }]} numberOfLines={1}>
                            {child.hint}
                          </Text>
                        ) : null}
                      </View>
                      {child.value ? (
                        <Text style={[styles.rowValue, { color: colors.text }]}>
                          {child.value}
                        </Text>
                      ) : null}
                      {drillable ? (
                        <Ionicons
                          name="chevron-forward"
                          size={14}
                          color={colors.textMuted}
                        />
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            ) : (
              <Text style={[styles.empty, { color: colors.textSecondary }]}>
                Aucun détail supplémentaire.
              </Text>
            )}

            {current.target ? (
              <Pressable
                onPress={() => {
                  onClose();
                  onOpenTarget(current.target!);
                }}
                style={[styles.primary, { backgroundColor: colors.primary }]}
              >
                <Text style={[styles.primaryText, { color: colors.primaryText }]}>
                  {current.target.type === 'ling' ? 'Ouvrir la Ling' : 'Ouvrir le rapport'}
                </Text>
              </Pressable>
            ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  sheet: {
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderTopWidth: 1,
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  handle: {
    alignSelf: 'center',
    borderRadius: 99,
    height: 4,
    marginBottom: 8,
    width: 38,
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  iconButton: {
    alignItems: 'center',
    height: 40,
    justifyContent: 'center',
    width: 40,
  },
  title: {
    flex: 1,
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
  },
  content: { paddingBottom: 10 },
  breadcrumb: {
    fontSize: 12,
    marginTop: 4,
    textAlign: 'center',
  },
  hero: {
    fontFamily: serif,
    fontSize: 52,
    fontWeight: '400',
    letterSpacing: -2,
    marginTop: 10,
  },
  hint: {
    fontSize: 13,
    marginBottom: 10,
  },
  formulaCard: {
    borderRadius: 12,
    borderWidth: 1,
    gap: 4,
    marginVertical: 10,
    padding: 10,
  },
  formulaLine: { fontSize: 12, lineHeight: 16 },
  list: { borderTopWidth: StyleSheet.hairlineWidth, marginTop: 6 },
  row: {
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    gap: 8,
    minHeight: 52,
    paddingHorizontal: 4,
  },
  rowCopy: { flex: 1, minWidth: 0 },
  rowLabel: { fontSize: 14, fontWeight: '600' },
  rowHint: { fontSize: 12, marginTop: 2 },
  rowValue: { fontSize: 14, fontWeight: '700' },
  empty: { fontSize: 12, marginTop: 14 },
  primary: {
    alignItems: 'center',
    borderRadius: 12,
    height: 48,
    justifyContent: 'center',
    marginTop: 14,
  },
  primaryText: { fontSize: 14, fontWeight: '800' },
});
