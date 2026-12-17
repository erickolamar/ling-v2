import { Ionicons } from "@expo/vector-icons";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingTextInput as TextInput, type LingTextInputRef } from '@/components/kit/LingTextInput';

import {
    buildCashierLineHistoryEntry,
    ensureUniqueCashierItemIds,
    getCashierExecutionTotal,
    formatCashierAmount,
    formatCashierLabel,
    formatCashierProductLabel,
    formatCashierLineDateTime,
    parseCashierPurchase
} from "@/utils/cashier";
import { radii, spacing } from "@/utils/theme";
import type { CashierLineItem } from "@/utils/types";

import { activePalette } from '@/utils/activePalette';
type CashierListInputLegacyProps = {
  items: CashierLineItem[];
  onItemsChange: (items: CashierLineItem[]) => void;
  readOnly?: boolean;
  showAddButton?: boolean;
};

const legacyPalette = {
  background: activePalette.background,
  surface: activePalette.background,
  surfaceSoft: activePalette.background,
  surfaceAlt: "#0A0C16",
  border: "#1A2230",
  divider: "#1A202D",
  text: activePalette.text,
  subtle: activePalette.textMuted,
  primary: "#20C06F",
  primaryDark: "#0E1713",
  secondary: activePalette.violet,
} as const;

export function CashierListInputLegacy({
  items,
  onItemsChange,
  readOnly = false,
  showAddButton = true,
}: CashierListInputLegacyProps) {
  const [input, setInput] = useState("");
  const [activeItemId, setActiveItemId] = useState<string | null>(null);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editInput, setEditInput] = useState("");
  const inputRef = useRef<LingTextInputRef | null>(null);
  const parsedItem = useMemo(() => parseCashierPurchase(input), [input]);
  const parsedEditedItem = useMemo(
    () => parseCashierPurchase(editInput),
    [editInput],
  );
  const normalizedItems = useMemo(
    () => ensureUniqueCashierItemIds(items),
    [items],
  );
  const activeItem = useMemo(
    () =>
      activeItemId
        ? (normalizedItems.find((item) => item.id === activeItemId) ?? null)
        : null,
    [activeItemId, normalizedItems],
  );
  const editingItem = useMemo(
    () =>
      editingItemId
        ? (normalizedItems.find((item) => item.id === editingItemId) ?? null)
        : null,
    [editingItemId, normalizedItems],
  );

  useEffect(() => {
    const hasDuplicateFix = normalizedItems.some(
      (item, index) => item.id !== items[index]?.id,
    );

    if (hasDuplicateFix) {
      onItemsChange(normalizedItems);
    }
  }, [items, normalizedItems, onItemsChange]);

  const handleAdd = () => {
    if (readOnly) return;
    if (!parsedItem) return;
    const createdAt = new Date().toISOString();
    onItemsChange(
      ensureUniqueCashierItemIds([
        ...normalizedItems,
        {
          ...parsedItem,
          createdAt,
        },
      ]),
    );
    setInput("");
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  const handleRemove = (indexToRemove: number) => {
    if (readOnly) return;
    onItemsChange(
      normalizedItems.filter((_, index) => index !== indexToRemove),
    );
  };

  const handleOpenActions = (id: string) => {
    if (readOnly) return;
    setActiveItemId(id);
  };

  const handleCloseActions = () => {
    setActiveItemId(null);
  };

  const handleDeleteActiveItem = () => {
    if (readOnly) return;
    if (!activeItem) return;

    handleRemove(
      normalizedItems.findIndex((item) => item.id === activeItem.id),
    );
    handleCloseActions();
  };

  const handleStartEdit = () => {
    if (readOnly) return;
    if (!activeItem) return;

    setEditInput(activeItem.rawText);
    setEditingItemId(activeItem.id);
    handleCloseActions();
  };

  const handleStartEditForItem = (item: CashierLineItem) => {
    if (readOnly) return;

    setActiveItemId(null);
    setEditInput(item.rawText);
    setEditingItemId(item.id);
  };

  const handleCloseEdit = () => {
    setEditingItemId(null);
    setEditInput("");
  };

  const handleSaveEdit = () => {
    if (readOnly) return;
    if (!editingItem || !parsedEditedItem) return;
    const timestamp = new Date().toISOString();

    onItemsChange(
      ensureUniqueCashierItemIds(
        normalizedItems.map((item) =>
          item.id === editingItem.id
            ? {
                ...parsedEditedItem,
                id: item.id,
                createdAt: item.createdAt ?? new Date().toISOString(),
                executionHistory: [
                  ...(item.executionHistory ?? []),
                  buildCashierLineHistoryEntry(parsedEditedItem, timestamp),
                ],
              }
            : item,
        ),
      ),
    );
    handleCloseEdit();
  };

  return (
    <View style={styles.wrapper}>
      {readOnly || !showAddButton ? null : (
        <>
          <View style={styles.inputRow}>
            <TextInput
              ref={inputRef}
              value={input}
              onChangeText={setInput}
              blurOnSubmit={false}
              onSubmitEditing={handleAdd}
              placeholder="Ex: j ai achete 2 pains de 100 FCFA "
              placeholderTextColor={legacyPalette.subtle}
              returnKeyType="next"
              style={styles.input}
            />
            <Pressable
              accessibilityLabel="Ajouter la ligne"
              disabled={!parsedItem}
              onPress={handleAdd}
              style={[
                styles.addButton,
                !parsedItem && styles.addButtonDisabled,
              ]}
            >
              <Ionicons name="add" size={20} color={legacyPalette.primaryDark} />
            </Pressable>
          </View>

          {parsedItem ? (
            <View style={styles.previewRow}>
              <View style={styles.previewTextBlock}>
                <Text style={styles.previewLabel}>
                  {formatCashierLabel(parsedItem)}
                </Text>
                <Text style={styles.previewSubLabel}>
                  {formatCashierLineDateTime()}
                </Text>
              </View>
              <Text style={styles.previewAmount}>
                {formatCashierAmount(parsedItem.total, parsedItem.currency)}
              </Text>
            </View>
          ) : null}
        </>
      )}
      {items.length ? (
        <View style={styles.lines}>
          {normalizedItems.map((item) => {
            const historyEntries = item.executionHistory ?? [];
            const executedCount = historyEntries.length;
            const executedTotal = getCashierExecutionTotal(item);
            const baseQuantity = Number.isFinite(item.originalQuantity)
              ? (item.originalQuantity as number)
              : item.quantity;
            const baseTotal = Number.isFinite(item.originalTotal)
              ? (item.originalTotal as number)
              : item.total;
            const productLabel = formatCashierProductLabel(item.product);
            const titleLabel =
              baseQuantity === 1
                ? productLabel
                : `${formatCashierAmount(baseQuantity)} ${productLabel}`.trim();
            const traceLabel =
              baseQuantity === 1
                ? null
                : `${executedCount}/${formatCashierAmount(baseQuantity)} ${productLabel}`.trim();

            return (
              <Pressable
                key={item.id}
                accessibilityLabel={`Ouvrir les actions pour la ligne ${item.rawText}`}
                accessibilityHint={
                  readOnly
                    ? "Lecture seule"
                    : "Appuyez pour modifier ou supprimer cette ligne"
                }
                onPress={
                  readOnly ? undefined : () => handleStartEditForItem(item)
                }
                style={styles.lineRow}
              >
                <View style={styles.lineContent}>
                  <View style={styles.lineBullet} />
                  <View style={styles.lineTextBlock}>
                    <Text style={styles.lineLabel}>{titleLabel}</Text>
                    {traceLabel ? (
                      <Text style={styles.lineSubLabel}>{traceLabel}</Text>
                    ) : null}
                  </View>
                </View>
                <View style={styles.lineAmountBlock}>
                  <Text style={styles.lineAmount}>
                    {formatCashierAmount(baseTotal, item.currency)}
                  </Text>
                  <Text style={styles.lineTraceAmount}>
                    {formatCashierAmount(executedTotal || item.total, item.currency)}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ) : null}{" "}
      {readOnly ? null : (
        <Modal
          animationType="fade"
          transparent
          visible={Boolean(activeItem)}
          onRequestClose={handleCloseActions}
        >
          <View style={styles.modalOverlay}>
            <Pressable
              style={styles.modalBackdrop}
              onPress={handleCloseActions}
            />
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>Action sur la ligne</Text>
              {activeItem ? (
                <View style={styles.modalSummary}>
                  <Text style={styles.modalSummaryLabel}>
                    {formatCashierLabel(activeItem)}
                  </Text>
                  <Text style={styles.modalSummaryMeta}>
                    {formatCashierAmount(activeItem.total, activeItem.currency)}
                  </Text>
                </View>
              ) : null}
              <Pressable style={styles.modalAction} onPress={handleStartEdit}>
                <Ionicons
                  name="create-outline"
                  size={18}
                  color={legacyPalette.text}
                />
                <Text style={styles.modalActionText}>Modifier</Text>
              </Pressable>
              <Pressable
                style={[styles.modalAction, styles.modalActionDanger]}
                onPress={handleDeleteActiveItem}
              >
                <Ionicons name="trash-outline" size={18} color={activePalette.danger}/>
                <Text style={styles.modalActionDangerText}>Supprimer</Text>
              </Pressable>
              <Pressable
                style={styles.modalSecondaryButton}
                onPress={handleCloseActions}
              >
                <Text style={styles.modalSecondaryButtonText}>Annuler</Text>
              </Pressable>
            </View>
          </View>
        </Modal>
      )}
      {readOnly ? null : (
        <Modal
          animationType="slide"
          transparent
          visible={Boolean(editingItem)}
          onRequestClose={handleCloseEdit}
        >
          <View style={styles.modalOverlay}>
            <Pressable style={styles.modalBackdrop} onPress={handleCloseEdit} />
            <KeyboardAvoidingView
              behavior={Platform.OS === "ios" ? "padding" : undefined}
              style={styles.modalKeyboardAvoiding}
            >
              <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>Executer</Text>
              <TextInput
                autoFocus
                value={editInput}
                onChangeText={setEditInput}
                placeholder="Ex: j ai achete 2 pains de 100 FCFA"
                placeholderTextColor={legacyPalette.subtle}
                style={styles.modalInput}
              />
              {parsedEditedItem ? (
                <View style={styles.previewRow}>
                  <View style={styles.previewTextBlock}>
                    <Text style={styles.previewLabel}>
                      {formatCashierLabel(parsedEditedItem)}
                    </Text>
                    <Text style={styles.previewSubLabel}>
                      {editingItem?.createdAt
                        ? formatCashierLineDateTime(editingItem.createdAt)
                        : formatCashierLineDateTime()}
                    </Text>
                  </View>
                  <Text style={styles.previewAmount}>
                    {formatCashierAmount(
                      parsedEditedItem.total,
                      parsedEditedItem.currency,
                    )}
                  </Text>
                </View>
              ) : (
                <Text style={styles.helperText}>
                  Saisissez une phrase reconnue pour pouvoir enregistrer la
                  modification.
                </Text>
              )}
              {editingItem?.executionHistory?.length ? (
                <View style={styles.historyCard}>
                  <Text style={styles.historyTitle}>Exécutions réalisées</Text>
                  {editingItem.executionHistory.map((entry) => (
                    <View key={entry.id} style={styles.historyRow}>
                      <View style={styles.historyDot} />
                      <View style={styles.historyCopy}>
                        <Text style={styles.historyLabel}>{entry.label}</Text>
                      </View>
                      <Text style={styles.historyAmount}>
                        {formatCashierAmount(entry.amount, entry.currency)}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}
              <View style={styles.modalButtonRow}>
                <Pressable
                  style={styles.modalSecondaryButton}
                  onPress={handleCloseEdit}
                >
                  <Text style={styles.modalSecondaryButtonText}>Annuler</Text>
                </Pressable>
                <Pressable
                  disabled={!parsedEditedItem}
                  onPress={handleSaveEdit}
                  style={[
                    styles.modalPrimaryButton,
                    !parsedEditedItem && styles.modalPrimaryButtonDisabled,
                  ]}
                >
                  <Text style={styles.modalPrimaryButtonText}>Enregistrer</Text>
                </Pressable>
              </View>
              </View>
            </KeyboardAvoidingView>
          </View>
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: spacing.sm,
  },
  label: {
    color: legacyPalette.text,
    fontSize: 14,
    fontWeight: "700",
  },
  helperText: {
    color: legacyPalette.subtle,
    fontSize: 12,
    lineHeight: 18,
  },
  inputRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
  },
  input: {
    backgroundColor: legacyPalette.surface,
    borderColor: legacyPalette.border,
    borderRadius: radii.md,
    borderWidth: 1,
    color: legacyPalette.text,
    flex: 1,
    minHeight: 60,
    paddingHorizontal: 14,
    paddingVertical: 12, fontSize: 20, fontWeight: '700', },
  addButton: {
    alignItems: "center",
    backgroundColor: legacyPalette.primary,
    borderRadius: radii.md,
    height: 48,
    justifyContent: "center",
    width: 48,
  },
  addButtonDisabled: {
    opacity: 0.45,
  },
  previewRow: {
    alignItems: "flex-start",
    backgroundColor: legacyPalette.surfaceSoft,
    borderColor: legacyPalette.border,
    borderRadius: radii.md,
    borderWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  previewTextBlock: {
    flex: 1,
    gap: 4,
    paddingRight: spacing.sm,
  },
  previewLabel: {
    color: legacyPalette.text,
    fontSize: 13,
    fontWeight: "700",
    lineHeight: 18,
  },
  previewSubLabel: {
    color: legacyPalette.subtle,
    fontSize: 12,
    lineHeight: 16,
  },
  previewAmount: {
    color: legacyPalette.primary,
    fontSize: 13,
    fontWeight: "800",
    lineHeight: 18,
    textAlign: "right",
  },
  lines: {
    backgroundColor: legacyPalette.surface,
    borderColor: legacyPalette.border,
    borderRadius: radii.md,
    borderWidth: 1,
    overflow: "hidden",
  },
  lineRow: {
    alignItems: "center",
    backgroundColor: legacyPalette.surface,
    borderBottomColor: legacyPalette.divider,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  lineContent: {
    alignItems: "flex-start",
    flex: 1,
    flexDirection: "row",
    gap: 10,
  },
  lineBullet: {
    backgroundColor: legacyPalette.primary,
    borderRadius: 999,
    height: 6,
    marginTop: 4,
    width: 6,
  },
  lineTextBlock: {
    flex: 1,
    gap: 2,
    paddingRight: 8,
  },
  lineLabel: {
    color: legacyPalette.text,
    fontSize: 12,
    fontWeight: "700",
    lineHeight: 16,
  },
  lineSubLabel: {
    color: legacyPalette.subtle,
    fontSize: 12,
    lineHeight: 16,
  },
  lineAmount: {
    color: legacyPalette.primary,
    fontSize: 12,
    fontWeight: "800",
    lineHeight: 16,
    textAlign: "right",
  },
  lineAmountBlock: {
    alignItems: "flex-end",
    gap: 2,
  },
  lineTraceAmount: {
    color: legacyPalette.secondary,
    fontSize: 12,
    fontWeight: "800",
    lineHeight: 16,
    textAlign: "right",
  },
  modalOverlay: {
    backgroundColor: "rgba(0, 2, 14, 0.72)",
    flex: 1,
    justifyContent: "flex-end",
  },
  modalKeyboardAvoiding: {
    flex: 1,
    justifyContent: "flex-end",
  },
  modalBackdrop: {
    flex: 1,
  },
  modalCard: {
    backgroundColor: legacyPalette.surface,
    borderColor: legacyPalette.border,
    borderWidth: 1,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    gap: spacing.md,
    padding: spacing.lg,
    paddingBottom: spacing.xl,
  },
  modalTitle: {
    color: legacyPalette.text,
    fontSize: 18,
    fontWeight: "800",
  },
  modalSummary: {
    backgroundColor: legacyPalette.surfaceSoft,
    borderColor: legacyPalette.border,
    borderRadius: radii.md,
    borderWidth: 1,
    gap: 4,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
  },
  modalSummaryLabel: {
    color: legacyPalette.text,
    fontSize: 14,
    fontWeight: "700",
    lineHeight: 18,
  },
  modalSummaryMeta: {
    color: legacyPalette.primary,
    fontSize: 13,
    fontWeight: "800",
  },
  modalAction: {
    alignItems: "center",
    backgroundColor: legacyPalette.surfaceAlt,
    borderColor: legacyPalette.border,
    borderRadius: radii.md,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
  },
  modalActionDanger: {
    backgroundColor: "rgba(255, 122, 122, 0.12)",
    borderColor: "rgba(255, 122, 122, 0.25)",
  },
  modalActionText: {
    color: legacyPalette.text,
    fontSize: 14,
    fontWeight: "700",
  },
  modalActionDangerText: {
    color: activePalette.danger,
    fontSize: 14,
    fontWeight: "700",
  },
  modalInput: {
    backgroundColor: legacyPalette.surfaceAlt,
    borderColor: legacyPalette.border,
    borderRadius: radii.md,
    borderWidth: 1,
    color: legacyPalette.text,
    minHeight: 60,
    paddingHorizontal: spacing.md,
    paddingVertical: 12, fontSize: 20, fontWeight: '700', },
  modalButtonRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  historyCard: {
    backgroundColor: legacyPalette.surfaceSoft,
    borderColor: legacyPalette.border,
    borderRadius: radii.md,
    borderWidth: 1,
    gap: spacing.sm,
    padding: spacing.md,
  },
  historyTitle: {
    color: legacyPalette.text,
    fontSize: 13,
    fontWeight: "800",
  },
  historyRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
  },
  historyDot: {
    backgroundColor: legacyPalette.primary,
    borderRadius: 999,
    height: 6,
    width: 6,
  },
  historyCopy: {
    flex: 1,
    minWidth: 0,
  },
  historyLabel: {
    color: legacyPalette.text,
    fontSize: 12,
    fontWeight: "700",
  },
  historyAmount: {
    color: legacyPalette.primary,
    fontSize: 12,
    fontWeight: "800",
    textAlign: "right",
  },
  modalSecondaryButton: {
    alignItems: "center",
    backgroundColor: legacyPalette.surfaceAlt,
    borderColor: legacyPalette.border,
    borderRadius: radii.md,
    borderWidth: 1,
    flex: 1,
    justifyContent: "center",
    minHeight: 48,
    paddingHorizontal: spacing.md,
  },
  modalSecondaryButtonText: {
    color: legacyPalette.text,
    fontSize: 14,
    fontWeight: "700",
  },
  modalPrimaryButton: {
    alignItems: "center",
    backgroundColor: legacyPalette.primary,
    borderRadius: radii.md,
    flex: 1,
    justifyContent: "center",
    minHeight: 48,
    paddingHorizontal: spacing.md,
  },
  modalPrimaryButtonDisabled: {
    opacity: 0.45,
  },
  modalPrimaryButtonText: {
    color: legacyPalette.primaryDark,
    fontSize: 14,
    fontWeight: "800",
  },
});
